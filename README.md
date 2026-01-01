# Lark Automation Agent (CEO Weekly Report Generator)

这是一个基于飞书开放平台（Lark Open Platform）和 LLM 的自动化 Agent。它的主要功能是自动搜索指定的团队周报文档，利用大模型进行智能总结，生成一份面向 CEO 的汇报摘要，并自动归档到新的飞书文档中。

## 功能特性

1.  **自动搜索**：自动在飞书云空间中搜索名为 “大观团队周报” 的文档。
2.  **智能总结**：读取周报内容，使用 LLM（DeepSeek/OpenAI 等）生成精炼的 CEO 汇报摘要。
3.  **自动归档**：自动创建一个名为 “ceo周报” 的新文档，并将生成的总结写入其中。
4.  **权限管理**：实现了完整的 OAuth2 用户授权流程，支持文件读写权限。

## 环境要求

- Node.js (v14+)
- 飞书企业自建应用 (Custom App)

## 安装与配置

1.  **安装依赖**
    ```bash
    npm install
    ```

2.  **配置飞书应用信息**
    在 `agent.js` 中配置您的飞书应用凭证：
    ```javascript
    const APP_ID = process.env.LARK_APP_ID || "您的AppID";
    const APP_SECRET = process.env.LARK_APP_SECRET || "您的AppSecret";
    ```

3.  **配置飞书后台权限**
    请确保在飞书开发者后台开启以下权限，并**发布版本**：
    *   `drive:drive` (管理云空间文件)
    *   `docx:document` (创建/编辑文档)
    *   `docx:document:create` (创建文档)
    *   `contact:user.id:readonly` (获取用户ID)

4.  **配置安全设置**
    在飞书开发者后台 -> 安全设置 -> 重定向 URL 中添加：
    `http://127.0.0.1:3001/callback`

## 运行

1.  **启动服务**
    ```bash
    node agent.js
    ```

2.  **触发任务**
    在浏览器中访问：
    [http://127.0.0.1:3001/login](http://127.0.0.1:3001/login)

    登录并授权后，Agent 将自动执行搜索、总结和写入流程。

## 文件结构

- `agent.js`: 核心逻辑代码，包含 Express 服务器、OAuth 流程、飞书 API 调用和 LLM 处理逻辑。
