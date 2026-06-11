# Deep Agent

Deep Agent 是一个基于 Electron + React 的桌面版 AI Agent，支持 Session/Workspace 机制、多种工具集成、Skill 系统，以及特色的拖拽式 Loop Builder。

## 核心特性

- **Session/Workspace 机制**: Workspace 绑定本地文件夹，Session 持久化长期工作上下文，首次对话后自动命名
- **AI Provider**: 固定集成 DeepSeek 官方 API（支持 deepseek-v4-flash / deepseek-v4-pro，旧模型 deepseek-chat / deepseek-reasoner 将于 2026/07/24 弃用）
- **工具集**: 命令行执行、Python 执行、Node 执行、文件 CRUD、文本行读写、Web Fetch
- **工具审批**: 三种模式（Ask Every Time / Smart Approve / Free to Go）
- **Skill 系统**: YAML-frontmatter + Markdown 的 `skill.md` 格式，支持用户导入
- **Loop Builder**: 拖拽式 Agent 工作流编排，支持 AI/Tool/Skill/Condition/Loop 节点
- **外观设置**: 支持 Light / Dark / System 主题切换，字体大小 12-20px 调节
- **Token 用量**: 实时显示上下文 Token 消耗圆环（CJK 智能估算）
- **跨平台**: 支持 Windows / macOS / Linux

## 界面风格

参考 OpenAI Codex App 的现代 IDE 风格，采用暗色主题：

- 左侧边栏：文件树 + Session 列表
- 中间主区域：聊天面板
- 底部：Composer 输入框 + 状态栏
- 设置页：包含 Loop Builder 入口

## 技术栈

| 层级 | 选型 |
|------|------|
| 桌面框架 | Electron 33 |
| 渲染进程构建 | Vite 6 |
| 主进程构建 | esbuild (ESM) |
| 前端框架 | React 18 + TypeScript 5 |
| 状态管理 | Zustand |
| 样式方案 | Tailwind CSS 3 |
| 流程图引擎 | React Flow (@xyflow/react) |
| 本地数据库 | better-sqlite3 |
| Markdown 渲染 | react-markdown + remark-gfm |

## 项目结构

```
deep-agent/
├── electron/              # Electron 主进程
│   ├── main.ts            # 主进程入口
│   ├── preload.ts         # IPC 安全桥接
│   ├── ipc/               # IPC 处理器
│   ├── services/          # 业务服务
│   │   ├── AgentEngine.ts # AI Agent 引擎
│   │   ├── ToolRegistry.ts# 工具注册表
│   │   ├── SessionStore.ts# 会话持久化
│   │   ├── WorkspaceManager.ts
│   │   ├── SkillManager.ts
│   │   └── LoopEngine.ts  # Loop 执行器
│   └── utils/             # 工具函数
├── src/                   # React 渲染进程
│   ├── components/        # UI 组件
│   ├── pages/             # 页面
│   ├── stores/            # Zustand 状态管理
│   └── hooks/             # 自定义 Hooks
├── skills/                # 内置 Skill 模板
└── package.json
```

## 快速开始

### 环境要求

- Node.js 18+
- pnpm 或 npm

### 安装依赖

```bash
# 使用 pnpm（推荐）
pnpm install

# 或使用 npm
npm install
```

**注意**: 如果 electron 二进制文件下载失败，请设置镜像后重试：

```bash
# macOS/Linux
export ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
pnpm rebuild electron

# Windows
set ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
pnpm rebuild electron
```

### 开发模式

```bash
npm run dev
```

### 构建应用

```bash
# 全平台
npm run build

# 指定平台
npm run build:win
npm run build:mac
npm run build:linux
```

## 使用指南

### 1. 配置 API Key

首次使用时，进入 Settings → General，填写 DeepSeek API Key。

### 2. 打开 Workspace

点击左侧边栏的 "Open Workspace" 选择一个本地文件夹。文件树会显示在侧边栏。

### 3. 创建 Session

点击 Sessions 标签页中的 "+" 按钮创建新会话，或者直接选择已有会话。

### 4. 发送消息

在底部 Composer 中输入消息，按 Enter 发送。支持 Markdown 和代码块渲染。

### 5. 工具调用

Agent 会根据需要调用工具。默认情况下，写入操作和命令执行需要手动审批。

### 6. 使用 Skill

进入 Settings → Skills 或左侧 Skills 入口，查看和管理已安装的 Skill。Skill 文件采用 YAML-frontmatter + Markdown 格式。

### 7. Loop Builder

在 Settings → Loop Builder 或左侧 Loop Builder 入口打开拖拽式工作流编辑器。支持以下节点：

- **Start/End**: 工作流入口和出口
- **AI**: 调用 AI 模型
- **Tool**: 执行特定工具
- **Skill**: 调用 Skill
- **Condition**: 条件分支
- **Loop**: 循环节点
- **Variable**: 变量赋值

## Skill 格式

Skill 文件采用 `*.skill.md` 格式：

```markdown
---
id: code-review
name: Code Reviewer
version: 1.0.0
description: 专业的代码审查助手
tools:
  - file_read
  - line_read
model: deepseek-v4-flash
temperature: 0.2
---

# Code Reviewer

你是一个经验丰富的资深工程师，擅长代码审查...
```

用户可以将 `.skill.md` 文件放入应用数据目录下的 `skills/` 文件夹，或通过 Skill Manager 导入。

## 安全说明

- 所有文件操作限制在当前 Workspace 目录内，防止路径遍历
- 命令执行默认启用黑名单，禁止危险命令
- Python/Node 代码在临时目录执行，超时强制终止
- API Key 仅存储在本地，不会上传到任何第三方服务器

## 开发计划

- [x] 基础 Electron + React 骨架
- [x] IPC 架构与 SQLite 持久化
- [x] DeepSeek API SSE 流式调用
- [x] 工具系统（Shell/Python/Node/文件/Web）
- [x] Skill 系统
- [x] Loop Builder（React Flow）
- [x] 暗色主题界面
- [x] 外观设置（主题/字体大小）
- [x] 工具审批与 Session 自动命名
- [ ] Checkpoint / 消息回滚
- [ ] 上下文压缩
- [ ] 多 Agent 并行
- [ ] 插件市场

## License

MIT
