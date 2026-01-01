# Lark Automation Agent (RAG-Enhanced CEO Weekly Report)

这是一个基于飞书开放平台（Lark Open Platform）和 LLM 的自动化 Agent。它不仅能自动搜索团队周报并生成总结，还引入了 **RAG（检索增强生成）** 技术，能够根据公司的**战略文档知识库**，生成具备战略视角的 CEO 汇报。

## 核心功能

1.  **自动搜索与汇总**：
    *   根据关键词（如“大观团队周报”）自动搜索飞书云空间文档。
    *   支持多文件处理，自动去重。
2.  **战略知识库 (RAG)**：
    *   **本地向量库**：基于 LanceDB 构建本地知识库，无需外部数据库服务。
    *   **智能同步**：自动从飞书指定文件夹（如“公司战略知识库”）同步战略文档。
    *   **语义检索**：使用 SiliconFlow (bge-m3) 模型进行高精度语义检索。
    *   **上下文增强**：LLM 在总结周报时，会自动参考相关的战略背景和运营指标。
3.  **自动归档**：
    *   自动创建新的汇报文档（如“大观周报1228”）。
    *   将生成的带有战略视角的总结写入其中。

## 环境要求

- Node.js (v14+)
- 飞书企业自建应用 (Custom App)
- SiliconFlow API Key (用于 Embedding 和 LLM，或兼容 OpenAI 格式的其他服务)

## 安装与配置

1.  **安装依赖**
    ```bash
    npm install
    ```

2.  **配置文件 (`config.js`)**
    在项目根目录修改 `config.js`，配置您的关键词和 Token：
    ```javascript
    // 搜索关键词
    const SEARCH_KEYWORDS = ["大观团队周报"];
    
    // 生成报告的标题
    const REPORT_TITLE = "大观周报1228";

    // 知识库配置
    const KB_FOLDER_TOKEN = "您的飞书文件夹Token"; // 从浏览器URL获取
    const EMBEDDING_API_KEY = "您的SiliconFlow密钥";
    ```

3.  **飞书后台配置**
    *   **权限**：开启 `drive:drive` (云空间), `docx:document` (文档) 等权限。
    *   **重定向 URL**：设置为 `http://127.0.0.1:3002/callback`。

4.  **应用凭证**
    在 `agent.js` 或环境变量中配置 `APP_ID` 和 `APP_SECRET`。

## 使用指南

### 1. 启动服务
```bash
node agent.js
```
服务将启动在 `http://127.0.0.1:3002`。

### 2. 同步知识库 (按需执行)
当您在飞书的“公司战略知识库”文件夹中更新了文档后，访问以下链接进行同步：
👉 **[http://127.0.0.1:3002/sync-kb](http://127.0.0.1:3002/sync-kb)**

*   系统会自动拉取文档、切片、向量化并存入本地 LanceDB。
*   **注意**：不需要每次生成周报都跑，只有战略文档更新时才需要跑。

### 3. 生成周报 (每周执行)
访问以下链接开始工作：
👉 **[http://127.0.0.1:3002/login](http://127.0.0.1:3002/login)**

*   Agent 会自动搜索周报。
*   检索本地知识库中的相关战略信息。
*   生成并写入新的汇报文档。

### 4. 查看知识库数据 (调试用)
如果您想看看数据库里存了什么，可以运行：
```bash
node inspect_kb.js
```

## 文件结构

*   `agent.js`: 核心 Web 服务，处理登录和任务调度。
*   `sync_kb.js`: 知识库同步逻辑，负责文档切片和入库。
*   `knowledge_base.js`: LanceDB 数据库操作封装。
*   `embedding.js`: Embedding API 调用封装。
*   `config.js`: 项目配置文件。
*   `prompts.js`: LLM 提示词模板。
