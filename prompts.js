// LLM Prompts Configuration
// You can modify the prompts here to change the behavior of the AI agent.

const SYSTEM_PROMPT = "你是一个专业的商业助手，擅长总结汇报。";

// Function to generate the user prompt with dynamic content
const CEO_REPORT_USER_PROMPT = (content) => `
请阅读以下周报内容，并为我总结一份向公司CEO汇报的总结性周报。
总结应包含以下几部分内容：
1. 关键信息
2. 决策事项
3. 详细内容
4. 下一步计划

周报内容：
${content}
`;

module.exports = {
    SYSTEM_PROMPT,
    CEO_REPORT_USER_PROMPT
};
