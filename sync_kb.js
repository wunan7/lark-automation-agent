const lark = require('@larksuiteoapi/node-sdk');
const { KB_FOLDER_NAME, KB_FOLDER_TOKEN } = require('./config');
const knowledgeBase = require('./knowledge_base');

// Config
const APP_ID = process.env.LARK_APP_ID || "cli_a9dfb93a58389bc7";
const APP_SECRET = process.env.LARK_APP_SECRET || "HBusSGdwPAejP02UYttTsg8dw5XYVaZr";

/**
 * Sync Knowledge Base using User Access Token
 * @param {string} userAccessToken 
 */
async function syncKnowledgeBase(userAccessToken) {
    console.log("=== Starting Knowledge Base Sync ===");
    
    // Create user-scoped client
    const client = new lark.Client({
        appId: APP_ID,
        appSecret: APP_SECRET,
        domain: lark.Domain.Feishu,
    });

    await knowledgeBase.init();

    try {
        let folderToken = KB_FOLDER_TOKEN;

        // 1. Find the KB Folder
        if (!folderToken) {
            console.log(`Searching for folder: ${KB_FOLDER_NAME}...`);
            // Use generic request instead of SDK method to avoid version issues
            const searchResp = await client.request({
                method: 'POST',
                url: '/open-apis/drive/v1/files/search',
                data: {
                    search_key: KB_FOLDER_NAME,
                    type: "folder"
                },
                params: {}
            }, lark.withUserAccessToken(userAccessToken));

            if (searchResp.code !== 0 || !searchResp.data.files || searchResp.data.files.length === 0) {
                console.error(`Folder '${KB_FOLDER_NAME}' not found. Please create it in Lark Drive.`);
                return;
            }

            folderToken = searchResp.data.files[0].token;
        } else {
            console.log(`Using configured folder token: ${folderToken}`);
        }
        
        console.log(`Found folder: ${folderToken}`);

        // 2. List files in folder
        const listResp = await client.drive.file.list({
            params: {
                folder_token: folderToken,
                page_size: 50
            }
        }, lark.withUserAccessToken(userAccessToken));

        if (listResp.code !== 0) {
            console.error("Failed to list files:", listResp.msg);
            return;
        }

        const files = listResp.data.files || [];
        console.log(`Found ${files.length} files in knowledge base folder.`);

        // 3. Process each file
        for (const file of files) {
            if (file.type !== 'docx') {
                console.log(`Skipping ${file.name} (type: ${file.type})`);
                continue;
            }

            console.log(`\nSyncing: ${file.name} (${file.token})`);

            // Clear old chunks for this doc
            await knowledgeBase.removeDoc(file.token);

            // Get Content
            const contentResp = await client.docx.document.rawContent({
                path: { document_id: file.token }
            }, lark.withUserAccessToken(userAccessToken));

            if (contentResp.code === 0) {
                const content = contentResp.data.content;
                // Simple chunking strategy: Split by double newlines or max chars
                const chunks = splitContent(content, 500); 
                
                const chunkData = chunks.map(text => ({
                    text,
                    doc_name: file.name,
                    doc_token: file.token
                }));

                await knowledgeBase.addChunks(chunkData);
            } else {
                console.error(`Failed to read content: ${contentResp.msg}`);
            }
        }

        console.log("\n=== Sync Completed Successfully ===");

    } catch (e) {
        console.error("Sync Error:", e);
    }
}

function splitContent(text, maxChars) {
    // Basic splitting logic. Can be improved with semantic splitting.
    // 1. Split by paragraphs
    const paragraphs = text.split(/\n\s*\n/);
    const chunks = [];
    
    let currentChunk = "";
    
    for (const para of paragraphs) {
        if (currentChunk.length + para.length > maxChars) {
            if (currentChunk) chunks.push(currentChunk.trim());
            currentChunk = para;
        } else {
            currentChunk += (currentChunk ? "\n\n" : "") + para;
        }
    }
    
    if (currentChunk) chunks.push(currentChunk.trim());
    
    // Filter empty
    return chunks.filter(c => c.length > 10);
}

module.exports = { syncKnowledgeBase };
