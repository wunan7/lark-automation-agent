const express = require('express');
const lark = require('@larksuiteoapi/node-sdk');
const OpenAI = require('openai');
const { SYSTEM_PROMPT, CEO_REPORT_USER_PROMPT } = require('./prompts');
const { SEARCH_KEYWORDS, REPORT_TITLE } = require('./config');
const knowledgeBase = require('./knowledge_base'); // Import KB
const { syncKnowledgeBase } = require('./sync_kb'); // Import Sync Logic
const app = express();
const port = 3002;

// Configuration
const APP_ID = process.env.LARK_APP_ID || "cli_a9dfb93a58389bc7";
const APP_SECRET = process.env.LARK_APP_SECRET || "HBusSGdwPAejP02UYttTsg8dw5XYVaZr";
// Try 127.0.0.1 instead of localhost
const REDIRECT_URI = "http://127.0.0.1:3002/callback";

// LLM Configuration
const openai = new OpenAI({
    baseURL: "http://35.164.11.19:3887/v1",
    apiKey: "sk-xEJlFQnWrkZjxVXEvOyjPwczSe3DZJbqcKghAcZmlLD9YVxD"
});

// Create Lark Client
const client = new lark.Client({
    appId: APP_ID,
    appSecret: APP_SECRET,
    appType: lark.AppType.SelfBuild,
    domain: lark.Domain.Feishu,
});

app.get('/login', (req, res) => {
    // Redirect user to Lark authorization page
    // Using comprehensive scopes based on user's provided list to ensure permission
    const authUrl = `https://accounts.feishu.cn/open-apis/authen/v1/authorize?client_id=${APP_ID}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&response_type=code&scope=drive:drive%20docx:document%20docx:document:create%20contact:user.id:readonly`;
    res.redirect(authUrl);
});

// Route for Syncing Knowledge Base
app.get('/sync-kb', (req, res) => {
    // Redirect user to Lark authorization page, but with a state param to indicate sync action
    // We reuse the same callback but will handle state if needed, or just create a separate callback.
    // Simpler way: just use a query param on the callback URL? Lark auth doesn't support dynamic redirect URI query params easily.
    // Let's use the 'state' parameter in OAuth.
    const authUrl = `https://accounts.feishu.cn/open-apis/authen/v1/authorize?client_id=${APP_ID}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&response_type=code&scope=drive:drive%20docx:document%20docx:document:create%20contact:user.id:readonly&state=SYNC_KB`;
    res.redirect(authUrl);
});

app.get('/callback', async (req, res) => {
    const code = req.query.code;
    const state = req.query.state; // Check state to see if this is for Sync or Agent

    if (!code) {
        return res.send("Error: No code received");
    }

    try {
        // Exchange code for user_access_token
        const tokenResp = await client.authen.oidcAccessToken.create({
            data: {
                grant_type: "authorization_code",
                code: code,
            }
        });

        if (tokenResp.code !== 0) {
            return res.send(`Token Error: ${JSON.stringify(tokenResp)}`);
        }

        const userAccessToken = tokenResp.data.access_token;
        
        if (state === 'SYNC_KB') {
             res.send("<h1>Knowledge Base Sync Started! Check terminal logs.</h1>");
             // Run sync logic
             syncKnowledgeBase(userAccessToken);
        } else {
             // Start the agent task
             res.send("<h1>Login Successful! Agent is running... Check your terminal for output.</h1>");
             // Run agent logic asynchronously
             runAgent(userAccessToken);
        }

    } catch (e) {
        console.error(e);
        res.send(`Error: ${e.message}`);
    }
});

async function runAgent(userAccessToken) {
    console.log("\n[Agent] Starting task...");
    
    // Create a user-scoped client
    const userClient = new lark.Client({
        appId: APP_ID,
        appSecret: APP_SECRET,
        domain: lark.Domain.Feishu,
    });

    try {
        // 0. Who am I?
        console.log("[Agent] Verifying user identity...");
        try {
            const userInfoResp = await userClient.authen.userInfo.get({}, lark.withUserAccessToken(userAccessToken));
            if (userInfoResp.code === 0) {
                console.log(`[Agent] Logged in as: ${userInfoResp.data.name} (OpenID: ${userInfoResp.data.open_id})`);
            } else {
                console.log(`[Agent] Failed to get user info: ${userInfoResp.msg}`);
            }
        } catch (e) {
            console.log(`[Agent] Failed to get user info (Auth Error): ${e.message}`);
        }

        // 1. Search for documents based on keywords
        console.log(`[Agent] Searching for documents with keywords: ${SEARCH_KEYWORDS.join(', ')}...`);
        
        let allFoundFiles = [];
        const processedTokens = new Set();

        // Helper function to add unique files
        const addFiles = (files) => {
            files.forEach(f => {
                if (!processedTokens.has(f.token)) {
                    processedTokens.add(f.token);
                    allFoundFiles.push(f);
                }
            });
        };

        // Method A: Try Search API for each keyword
        for (const keyword of SEARCH_KEYWORDS) {
            console.log(`[Agent] Searching for '${keyword}'...`);
            const searchResp = await userClient.request({
                method: 'POST',
                url: '/open-apis/drive/v1/files/search',
                data: {
                    search_key: keyword 
                },
                params: {},
            }, lark.withUserAccessToken(userAccessToken));

            if (searchResp.code === 0 && searchResp.data.files) {
                addFiles(searchResp.data.files);
            } else {
                console.warn(`[Agent] Search for '${keyword}' failed or empty.`);
            }
        }
        
        // Method B: Fallback List Root if nothing found yet
        if (allFoundFiles.length === 0) {
            console.log("[Agent] Search API returned 0 results. Trying to list root folder files...");
            
            const listResp = await userClient.drive.file.list({
                params: {
                    page_size: 50
                }
            }, lark.withUserAccessToken(userAccessToken));
            
            if (listResp.code === 0 && listResp.data.files) {
                 console.log(`[Agent] List Root Success! Found ${listResp.data.files.length} files.`);
                 // Filter using ALL keywords
                 const rootFiles = listResp.data.files.filter(f => 
                    SEARCH_KEYWORDS.some(k => f.name.includes(k))
                 );
                 console.log(`[Agent] Filtered ${rootFiles.length} files matching keywords from root list.`);
                 addFiles(rootFiles);
            } else {
                 console.error(`[Agent] List Root Failed: ${JSON.stringify(listResp)}`);
            }
        }

        if (allFoundFiles.length === 0) {
            console.log("[Agent] No matching documents found.");
            return;
        }

        console.log(`[Agent] Found ${allFoundFiles.length} unique matching files.`);
        
        // 2. Prepare the Report Document
        console.log(`[Agent] Creating new document '${REPORT_TITLE}'...`);
        let reportDocToken = "";
        try {
            const createResp = await userClient.docx.document.create({
                data: {
                    folder_token: "", // Root
                    title: REPORT_TITLE
                }
            }, lark.withUserAccessToken(userAccessToken));

            if (createResp.code === 0) {
                const newDoc = createResp.data.document;
                reportDocToken = newDoc.document_id;
                console.log(`[Agent] Created '${REPORT_TITLE}' (Token: ${reportDocToken}).`);
            } else {
                console.error(`[Agent] Failed to create report doc: ${JSON.stringify(createResp)}`);
                return;
            }
        } catch (e) {
             console.error(`[Agent] Create Doc Exception: ${e.message}`);
             return;
        }

        // 3. Process each file and append summary
        for (const file of allFoundFiles) {
            // Filter for docx only (or try doc if you want, but rawContent needs docx)
            if (file.type !== 'docx') {
                console.log(`[Agent] Skipping ${file.name} (Type: ${file.type}) - Only docx supported for now.`);
                continue;
            }

            console.log(`\n[Agent] Processing: ${file.name} (${file.token})`);
            
            // Get Content
            const contentResp = await userClient.docx.document.rawContent({
                path: { document_id: file.token }
            }, lark.withUserAccessToken(userAccessToken));

            if (contentResp.code !== 0) {
                console.error(`[Agent] Failed to read content: ${JSON.stringify(contentResp)}`);
                continue;
            }

            const content = contentResp.data.content;
            
            // --- KB Integration Start ---
            console.log("[Agent] Retrieving relevant knowledge from Knowledge Base...");
            // Extract top 50 chars as query or use specific keywords from content
            // For better results, you could ask LLM to extract keywords first.
            // Here we just use the first paragraph or file name as context query.
            const queryText = `Weekly Report Context: ${file.name} ${content.substring(0, 200)}`;
            
            let contextInfo = "";
            try {
                const kbResults = await knowledgeBase.search(queryText, 3);
                if (kbResults.length > 0) {
                    console.log(`[Agent] Found ${kbResults.length} relevant strategic points.`);
                    contextInfo = kbResults.map(r => `[Strategy - ${r.doc_name}]: ${r.text}`).join("\n\n");
                } else {
                    console.log("[Agent] No relevant strategic info found.");
                }
            } catch (e) {
                console.warn(`[Agent] KB Search failed (maybe KB empty): ${e.message}`);
            }
            // --- KB Integration End ---

            // Summarize
            console.log("[Agent] Generating summary with Strategic Context...");
            // Pass context to summarize function
            const summary = await summarizeWithLLM(content, contextInfo);
            
            // Append to Report Doc
            console.log(`[Agent] Writing summary for '${file.name}' to report...`);
            
            const blocks = [
                {
                    block_type: 3, // Heading 1
                    heading1: {
                        elements: [{ text_run: { content: `Summary: ${file.name}` } }]
                    }
                },
                {
                    block_type: 2, // Text
                    text: {
                        elements: [{ text_run: { content: summary } }]
                    }
                },
                {
                    block_type: 2, // Text (Dividerish)
                    text: {
                         elements: [{ text_run: { content: "----------------------------------------" } }]
                    }
                }
            ];

            const writeResp = await userClient.request({
                method: 'POST',
                url: `/open-apis/docx/v1/documents/${reportDocToken}/blocks/${reportDocToken}/children`,
                data: {
                    children: blocks
                },
                params: {},
            }, lark.withUserAccessToken(userAccessToken));
             
            if (writeResp.code !== 0) {
                 console.error(`[Agent] Failed to write block: ${JSON.stringify(writeResp)}`);
            }
        }
        
        console.log("\n[Agent] All tasks completed!");


    } catch (e) {
        console.error("[Agent] Error running task:", e);
    }
}

async function summarizeWithLLM(content, contextInfo = "") {
    try {
        // Append context to prompt if available
        let fullContent = content;
        if (contextInfo) {
            fullContent = `
【公司战略背景参考】：
${contextInfo}

【员工周报正文】：
${content}
            `;
        }

        const prompt = CEO_REPORT_USER_PROMPT(fullContent);

        const completion = await openai.chat.completions.create({
            messages: [
                { role: "system", content: SYSTEM_PROMPT },
                { role: "user", content: prompt }
            ],
            model: "gpt-5.2",
        });

        return completion.choices[0].message.content;
    } catch (e) {
        return `LLM Error: ${e.message}`;
    }
}

app.listen(port, () => {
    console.log(`\n[Server] Agent server listening at http://localhost:${port}`);
    console.log(`[Server] Please open http://localhost:${port}/login in your browser to authorize.`);
});
