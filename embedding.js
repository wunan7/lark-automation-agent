const axios = require('axios');
const { EMBEDDING_API_KEY, EMBEDDING_API_URL, EMBEDDING_MODEL } = require('./config');

/**
 * Generate embeddings for a given text using SiliconFlow API
 * @param {string} text The input text to embed
 * @returns {Promise<number[]>} The embedding vector
 */
async function getEmbedding(text) {
    try {
        const response = await axios.post(
            EMBEDDING_API_URL,
            {
                model: EMBEDDING_MODEL,
                input: text,
                encoding_format: "float"
            },
            {
                headers: {
                    'Authorization': `Bearer ${EMBEDDING_API_KEY}`,
                    'Content-Type': 'application/json'
                }
            }
        );

        if (response.data && response.data.data && response.data.data.length > 0) {
            return response.data.data[0].embedding;
        } else {
            throw new Error("Invalid response format from Embedding API");
        }
    } catch (error) {
        console.error("Embedding API Error:", error.response ? error.response.data : error.message);
        throw error;
    }
}

module.exports = {
    getEmbedding
};
