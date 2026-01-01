const lancedb = require('vectordb');
const fs = require('fs');
const path = require('path');
const { KB_DB_PATH } = require('./config');
const { getEmbedding } = require('./embedding');

const TABLE_NAME = 'strategic_chunks';

// Ensure data directory exists
if (!fs.existsSync(KB_DB_PATH)) {
    fs.mkdirSync(KB_DB_PATH, { recursive: true });
}

class KnowledgeBase {
    constructor() {
        this.db = null;
        this.table = null;
    }

    async init() {
        this.db = await lancedb.connect(KB_DB_PATH);
        
        try {
            this.table = await this.db.openTable(TABLE_NAME);
        } catch (e) {
            // Table doesn't exist, create it with a dummy row to define schema
            // We need 1024 dim vector for bge-m3
            console.log("Creating new Knowledge Base table...");
            const dummyVector = new Array(1024).fill(0.0);
            
            this.table = await this.db.createTable(TABLE_NAME, [
                {
                    id: "init",
                    vector: dummyVector,
                    text: "initialization",
                    doc_name: "system",
                    doc_token: "system",
                    updated_at: Date.now()
                }
            ]);
            // Delete the dummy row
            await this.table.delete("id = 'init'");
        }
    }

    /**
     * Add chunks to the knowledge base
     * @param {Array<{text: string, doc_name: string, doc_token: string}>} chunks 
     */
    async addChunks(chunks) {
        if (!this.table) await this.init();

        const data = [];
        console.log(`[KB] Generating embeddings for ${chunks.length} chunks...`);

        for (const chunk of chunks) {
            try {
                const vector = await getEmbedding(chunk.text);
                data.push({
                    id: `${chunk.doc_token}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                    vector: vector,
                    text: chunk.text,
                    doc_name: chunk.doc_name,
                    doc_token: chunk.doc_token,
                    updated_at: Date.now()
                });
            } catch (e) {
                console.error(`[KB] Failed to embed chunk: ${chunk.text.substring(0, 50)}...`);
            }
        }

        if (data.length > 0) {
            await this.table.add(data);
            console.log(`[KB] Added ${data.length} chunks to database.`);
        }
    }

    /**
     * Remove all chunks belonging to a specific document (for re-sync)
     * @param {string} docToken 
     */
    async removeDoc(docToken) {
        if (!this.table) await this.init();
        try {
            await this.table.delete(`doc_token = '${docToken}'`);
            console.log(`[KB] Removed chunks for doc: ${docToken}`);
        } catch (e) {
            // Ignore if not found or delete not supported in this version
            console.log(`[KB] Delete note: ${e.message}`);
        }
    }

    /**
     * Search for relevant chunks
     * @param {string} queryText 
     * @param {number} limit 
     */
    async search(queryText, limit = 3) {
        if (!this.table) await this.init();

        console.log(`[KB] Searching for: "${queryText}"`);
        const vector = await getEmbedding(queryText);
        
        const results = await this.table.search(vector)
            .limit(limit)
            .execute();
            
        return results.map(r => ({
            text: r.text,
            doc_name: r.doc_name,
            score: r._distance // LanceDB returns distance (lower is better usually, or similarity depending on metric)
        }));
    }
}

module.exports = new KnowledgeBase();
