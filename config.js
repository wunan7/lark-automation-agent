// General Configuration

// List of keywords to search for in Lark Drive
// The agent will find documents matching ANY of these keywords
const SEARCH_KEYWORDS = [
    "大观团队周报",
    // "测试周报", 
    // "项目汇报"
];

// Document title for the generated report
const REPORT_TITLE = "大观周报1228";

// Knowledge Base Configuration
const KB_FOLDER_NAME = "公司战略知识库"; // The folder in Lark Drive to sync
const KB_FOLDER_TOKEN = "XX7hfRUeulTqz6dEE6uctSEsnTc"; // Extracted from user URL
const EMBEDDING_API_KEY = process.env.EMBEDDING_API_KEY || "sk-xpwsmfmitslolcwlaxowtyvczfmvluiwpeuingpnqtaqdqwx";
const EMBEDDING_API_URL = "https://api.siliconflow.cn/v1/embeddings";
const EMBEDDING_MODEL = "Pro/BAAI/bge-m3";
const KB_DB_PATH = "data/knowledge-base"; // Path to store LanceDB

module.exports = {
    SEARCH_KEYWORDS,
    REPORT_TITLE,
    KB_FOLDER_NAME,
    KB_FOLDER_TOKEN,
    EMBEDDING_API_KEY,
    EMBEDDING_API_URL,
    EMBEDDING_MODEL,
    KB_DB_PATH
};
