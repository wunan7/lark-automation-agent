const knowledgeBase = require('./knowledge_base');

async function inspectKnowledgeBase() {
    console.log("=== Inspecting Knowledge Base ===");
    
    try {
        await knowledgeBase.init();
        
        // Count rows
        const count = await knowledgeBase.table.countRows();
        console.log(`\nTotal Chunks: ${count}`);
        
        if (count === 0) {
            console.log("Database is empty.");
            return;
        }

        // Fetch top 5 rows to preview
        // Workaround for older SDK: Use vector search with a dummy zero vector to get results
        const dummyVector = new Array(1024).fill(0.0);
        const results = await knowledgeBase.table.search(dummyVector)
            .limit(5)
            .execute();

        console.log("\n--- Previewing Top 5 Chunks (via Vector Search) ---");
        
        results.forEach((row, index) => {
            console.log(`\n[Chunk #${index + 1}]`);
            console.log(`ID: ${row.id}`);
            console.log(`Source: ${row.doc_name}`);
            console.log(`Text Preview: ${row.text.substring(0, 100).replace(/\n/g, ' ')}...`);
            
            // Check vector
            if (row.vector) {
                console.log(`Vector Dimension: ${row.vector.length}`);
                console.log(`Vector Sample: [${row.vector.slice(0, 5).map(n => n.toFixed(4)).join(', ')}, ...]`);
            } else {
                console.log("Vector: null");
            }
        });

    } catch (e) {
        console.error("Inspection Error:", e);
    }
}

inspectKnowledgeBase();
