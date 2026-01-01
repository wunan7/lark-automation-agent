const express = require('express');
const lark = require('@larksuiteoapi/node-sdk');
const OpenAI = require('openai');
const app = express();
const port = 3001;

// Configuration
const APP_ID = process.env.LARK_APP_ID || "cli_a9dfb93a58389bc7";
const APP_SECRET = process.env.LARK_APP_SECRET || "HBusSGdwPAejP02UYttTsg8dw5XYVaZr";
// Try 127.0.0.1 instead of localhost
const REDIRECT_URI = "http://127.0.0.1:3001/callback";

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

app.get('/callback', async (req, res) => {
    const code = req.query.code;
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
        
        // Start the agent task
        res.send("<h1>Login Successful! Agent is running... Check your terminal for output.</h1>");
        
        // Run agent logic asynchronously
        runAgent(userAccessToken);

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

        // 1. Search for "大观团队周报"
        console.log("[Agent] Searching for '大观团队周报'...");
        
        const searchResp = await userClient.request({
            method: 'POST',
            url: '/open-apis/drive/v1/files/search',
            data: {
                search_key: "大观团队周报" 
            },
            params: {},
        }, lark.withUserAccessToken(userAccessToken));

        if (searchResp.code !== 0) {
            console.error(`[Agent] Search failed: ${JSON.stringify(searchResp)}`);
            return;
        }

        let files = searchResp.data.files || [];
        
        // Fallback: List root folder if search is empty
        if (files.length === 0) {
            console.log("[Agent] Search returned 0 results. Trying to list root folder files...");
            
            const listResp = await userClient.drive.file.list({
                params: {
                    page_size: 50
                }
            }, lark.withUserAccessToken(userAccessToken));
            
            if (listResp.code === 0 && listResp.data.files) {
                 console.log(`[Agent] List Root Success! Found ${listResp.data.files.length} files.`);
                 // Filter for "大观团队周报"
                 const rootFiles = listResp.data.files.filter(f => f.name.includes("大观团队周报"));
                 console.log(`[Agent] Filtered ${rootFiles.length} files containing '大观团队周报' from root list.`);
                 files = rootFiles;
            } else {
                 console.error(`[Agent] List Root Failed: ${JSON.stringify(listResp)}`);
            }
        }

        if (!files || files.length === 0) {
            console.log("[Agent] No documents found named '大观团队周报'.");
            return;
        }

        // Only process the first matching file
        const targetFile = files[0];
        console.log(`\n[Agent] Found Target: ${targetFile.name} (${targetFile.token})`);
        
        // 2. Get Content
        const contentResp = await userClient.docx.document.rawContent({
            path: { document_id: targetFile.token }
        }, lark.withUserAccessToken(userAccessToken));

        if (contentResp.code !== 0) {
            console.error(`[Agent] Failed to read content: ${JSON.stringify(contentResp)}`);
            return;
        }

        const content = contentResp.data.content;
        
        // 3. Summarize with LLM
        console.log("[Agent] Generating CEO summary...");
        const summary = await summarizeWithLLM(content);
        
        console.log("\n" + "=".repeat(50));
        console.log(`GENERATED CEO SUMMARY`);
        console.log("=".repeat(50));
        console.log(summary);
        console.log("=".repeat(50) + "\n");

        // 4. Create "ceo周报" and write summary
        console.log("[Agent] Creating new document 'ceo周报'...");
        try {
            const createResp = await userClient.docx.document.create({
                data: {
                    folder_token: "", // Root
                    title: "ceo周报"
                }
            }, lark.withUserAccessToken(userAccessToken));

            if (createResp.code === 0) {
                const newDoc = createResp.data.document;
                console.log(`[Agent] Created 'ceo周报' (Token: ${newDoc.document_id}). Writing content...`);

                // Write summary to the new document
                // We need to construct blocks. For simplicity, we put the whole summary in one text block
                // or split by newlines if needed. Let's do simple text block.
                const blocks = [{
                    block_type: 2, // Text
                    text: {
                        elements: [{
                            text_run: {
                                content: summary
                            }
                        }]
                    }
                }];

                const writeResp = await userClient.request({
                    method: 'POST',
                    url: `/open-apis/docx/v1/documents/${newDoc.document_id}/blocks/${newDoc.document_id}/children`,
                    data: {
                        children: blocks
                    },
                    params: {},
                }, lark.withUserAccessToken(userAccessToken));

                if (writeResp.code === 0) {
                    console.log("[Agent] Successfully wrote summary to 'ceo周报'!");
                } else {
                    console.error(`[Agent] Failed to write content: ${JSON.stringify(writeResp)}`);
                }

            } else {
                console.error(`[Agent] Failed to create 'ceo周报': ${JSON.stringify(createResp)}`);
            }
        } catch (e) {
            console.error(`[Agent] Write Exception: ${e.message}`);
        }


    } catch (e) {
        console.error("[Agent] Error running task:", e);
    }
}

async function summarizeWithLLM(content) {
    try {
        const prompt = `
        请阅读以下周报内容，并为我总结一份向公司CEO汇报的总结性周报。
        总结应包含以下几部分内容：
        1. 关键信息
        2. 决策事项
        3. 详细内容
        4. 下一步计划

        周报内容：
        ${content}
        `;

        const completion = await openai.chat.completions.create({
            messages: [
                { role: "system", content: "你是一个专业的商业助手，擅长总结汇报。" },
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
