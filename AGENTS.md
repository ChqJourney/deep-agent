# Deep Agent — Agent Development Guide

> This file contains everything an AI coding agent needs to know to work effectively on the Deep Agent codebase. Read this before making any non-trivial changes.

---

## 1. Project Overview

**Deep Agent** is a desktop AI agent application built with **Electron 33 + React 18 + TypeScript 5**. It provides a ChatGPT/Codex-style interface for interacting with the DeepSeek API, with persistent sessions, workspace file access, a tool system, skill prompts, and a visual loop builder.

- **Language**: English UI, Chinese user-facing content is acceptable
- **Package manager**: pnpm
- **Node version**: 18+ (dev on Node 26)
- **OS focus**: macOS (primary), Windows/Linux supported

---

## 2. Tech Stack

| Layer | Technology |
|-------|------------|
| Desktop framework | Electron 33 (`titleBarStyle: 'hiddenInset'`) |
| Renderer bundler | Vite 6 |
| Main/preload bundler | esbuild (ESM output, `.mjs`) |
| Frontend framework | React 18 + TypeScript 5 |
| Routing | `react-router-dom` (HashRouter) |
| State management | Zustand |
| Styling | Tailwind CSS 3 (`darkMode: ['class']`) |
| Flow editor | `@xyflow/react` (React Flow) |
| Markdown rendering | `react-markdown` + `remark-gfm` + `rehype-highlight` |
| Database | SQLite via `better-sqlite3` |
| Settings storage | `electron-store` 11 (ESM-only) |
| Skill parser | `gray-matter` (YAML frontmatter) |

---

## 3. Architecture

### 3.1 Process Model

```
┌─────────────────────────────────────────┐
│           Electron Main Process          │
│  ┌──────────┐  ┌──────────┐  ┌────────┐ │
│  │main.ts   │  │preload.ts│  │SQLite  │ │
│  │(window)  │  │(bridge)  │  │(db)    │ │
│  └────┬─────┘  └────┬─────┘  └────────┘ │
│       │             │                    │
│  ┌────▼─────────────▼────────────────┐  │
│  │  IPC Handlers (services/*.ts)     │  │
│  │  AgentEngine | ToolRegistry       │  │
│  │  SessionStore | WorkspaceManager  │  │
│  │  SkillManager | LoopEngine        │  │
│  └───────────────────────────────────┘  │
└─────────────────────────────────────────┘
                    │
         contextBridge / ipcRenderer
                    │
┌─────────────────────────────────────────┐
│         React Renderer Process           │
│  ┌────────────┐  ┌──────────────────┐  │
│  │ App.tsx    │  │ Zustand Stores   │  │
│  │ (router)   │  │ settings|session │  │
│  └────────────┘  │ agent|workspace  │  │
│                  └──────────────────┘  │
│  ┌────────────┐  ┌──────────────────┐  │
│  │ Pages      │  │ Components       │  │
│  │ ChatPage   │  │ Sidebar|ChatPanel│  │
│  │ Settings   │  │ Composer|Tokens  │  │
│  │ LoopEditor │  │ WindowDragArea   │  │
│  └────────────┘  └──────────────────┘  │
└─────────────────────────────────────────┘
```

### 3.2 Key Architectural Decisions

1. **All types live in `electron/preload.ts`**. There is no separate `src/types/` directory. The preload file is the single source of truth for interfaces shared between main and renderer.
2. **IPC is the ONLY contract** between main and renderer. Never import Node/Electron APIs into renderer code.
3. **SQLite for persistence**, `electron-store` for settings, Zustand for UI state.
4. **ESM everywhere**: `package.json` has `"type": "module"`. Electron main and preload are bundled to `.mjs`.
5. **Sandbox is disabled** for preload (`sandbox: false`) because preload needs Node APIs (`better-sqlite3`, `chokidar`). This is intentional and documented.
6. **Security is layered**: `security.ts` handles path traversal, `ToolRegistry.ts` blocks dangerous commands.

---

## 4. File Structure

```
.
├── electron/                    # Main process
│   ├── main.ts                  # Entry: BrowserWindow, IPC registration
│   ├── preload.ts               # IPC bridge + ALL shared type definitions
│   ├── ipc/
│   │   └── settings.ts          # Settings IPC handlers (electron-store)
│   ├── services/
│   │   ├── AgentEngine.ts       # Core AI: DeepSeek API, streaming, tool approval, session auto-naming
│   │   ├── ToolRegistry.ts      # Tool definitions, execution, sandboxing
│   │   ├── SessionStore.ts      # Session/message CRUD via SQLite
│   │   ├── WorkspaceManager.ts  # Workspace CRUD, file tree, chokidar watch
│   │   ├── SkillManager.ts      # Load/parse .skill.md files
│   │   └── LoopEngine.ts        # Loop graph execution engine
│   └── utils/
│       ├── db.ts                # SQLite init, schema, WAL mode
│       └── security.ts          # Dangerous command filter, path resolver
├── src/                         # Renderer process
│   ├── main.tsx                 # React root entry
│   ├── App.tsx                  # HashRouter + WindowDragArea + routes
│   ├── index.css                # Tailwind directives + CSS vars for light/dark
│   ├── pages/
│   │   ├── ChatPage.tsx         # Main layout: Sidebar + ChatPanel + StatusBar
│   │   ├── SettingsPage.tsx     # 7-tab settings (General, Appearance, Approval, ...)
│   │   ├── LoopEditorPage.tsx   # React Flow visual editor
│   │   └── SkillManagerPage.tsx # Skill browser
│   ├── components/
│   │   ├── layout/
│   │   │   ├── Sidebar.tsx      # Resizable (180-500px), collapsible (48px), drag-handle
│   │   │   ├── StatusBar.tsx    # Bottom bar: model, tokens, approval mode
│   │   │   └── WindowDragArea.tsx  # -webkit-app-region: drag for frameless window
│   │   └── chat/
│   │       ├── ChatPanel.tsx    # Message grouping, streaming, tool approval
│   │       ├── Composer.tsx     # Textarea input with auto-resize
│   │       ├── AssistantTurn.tsx# Collapsible assistant card + reasoning + tools
│   │       ├── MessageBubble.tsx# User/tool message rendering
│   │       ├── TokenRing.tsx    # SVG token usage ring (tooltip on left)
│   │       ├── CodeBlock.tsx    # Syntax highlighted code with copy button
│   │       └── ToolCallCard.tsx # Standalone tool approval card
│   ├── stores/
│   │   ├── settingsStore.ts     # AppSettings, theme/fontSize application
│   │   ├── sessionStore.ts      # Sessions, messages, currentSession
│   │   ├── agentStore.ts        # Streaming state, tool call approval
│   │   └── workspaceStore.ts    # Workspaces, fileTree, currentWorkspace
│   └── lib/
│       ├── tokens.ts            # Token estimator (CJK 1.5/char, ASCII 0.3/char)
│       └── utils.ts             # cn(), generateId(), formatDate(), truncate()
├── skills/                      # Built-in skill templates (.skill.md)
│   ├── code-review.skill.md
│   ├── file-organizer.skill.md
│   └── web-search.skill.md
├── scripts/
│   ├── build-electron.js        # esbuild for main.mjs + preload.mjs
│   └── start-electron.js        # Spawn electron with env vars
├── package.json                 # type: module, main: dist-electron/main.mjs
├── vite.config.ts               # Vite renderer build
├── tailwind.config.js           # darkMode: ['class'], Shadcn-style tokens
├── electron-builder.yml         # Packaging config
└── index.html                   # No default dark class (set dynamically)
```

---

## 5. IPC API Reference

All IPC is exposed via `window.electronAPI` (defined in `electron/preload.ts`).

### TypeScript Types (from `preload.ts`)

```ts
// Core entities
interface Workspace { id, name, rootPath, createdAt, updatedAt }
interface Session { id, workspaceId: string|null, title, createdAt, updatedAt, contextJson }
interface Message {
  id, role: 'system'|'user'|'assistant'|'tool',
  content, reasoningContent?, toolCalls?, toolCallId?, metadata?, createdAt
}

// Agent request
interface AgentRequest {
  sessionId, messages: Array<{role, content}>,
  model, temperature, maxTokens, tools?, systemPrompt?,
  thinking?: {type: 'enabled'}, reasoningEffort?: 'high'|'max'
}

// Streaming
interface StreamChunk {
  type: 'content'|'reasoning'|'tool_call'|'done'|'error',
  data: string, reasoningContent?, toolCall?
}
interface ToolCallRequest { callId, name, arguments, autoApproved? }
```

### API Namespaces

| Namespace | Methods / Events |
|-----------|------------------|
| `getVersion()` / `getVersions()` / `openDirectory()` / `openExternal(url)` | Base utilities |
| `workspace.open/list/get/getTree/readFile/writeFile/watch/unwatch/onFileChange` | Workspace & files |
| `session.create/list/get/update/delete/addMessage/getMessages` | Session & messages |
| `agent.sendMessage/approveTool/cancel` + `onStream/onToolCall/onSessionRenamed` | AI agent |
| `tools.execute/list` | Tool registry |
| `skills.list/load/import` | Skills |
| `loop.save/list/get/delete/execute` + `onExecutionEvent` | Loop builder |
| `settings.get/set/getAll` | App settings (electron-store) |

---

## 6. Database Schema

SQLite file: `{userData}/data/deep-agent.db` with WAL mode.

```sql
-- Workspaces
workspaces(id PK, name, root_path UNIQUE, settings_json DEFAULT '{}', created_at, updated_at)

-- Sessions (FK workspaces.id ON DELETE SET NULL)
sessions(id PK, workspace_id, title, created_at, updated_at, context_json DEFAULT '{}')

-- Messages (FK sessions.id ON DELETE CASCADE)
messages(id PK, session_id, role CHECK('system','user','assistant','tool'),
  content, reasoning_content, tool_calls, tool_call_id, metadata, created_at)

-- Checkpoints (unused but schema exists)
checkpoints(id PK, session_id, message_index, file_state, created_at)

-- Loops
loops(id PK, name, description, nodes_json, edges_json, variables_json DEFAULT '{}', created_at, updated_at)

-- Skills (populated from .skill.md files)
skills(id PK, name, version, description, tools_json, model, temperature, content, resources_json, file_path, is_builtin DEFAULT 0, created_at)

-- Indexes
idx_messages_session ON messages(session_id)
idx_sessions_workspace ON sessions(workspace_id)
```

**Important**: DB columns use `snake_case`. The `SessionStore.ts` uses explicit `SessionRow`/`MessageRow` interfaces and `mapSessionRow`/`mapMessageRow` functions to convert to camelCase. **Never cast raw DB rows directly to domain types.**

---

## 7. Settings System

Settings are stored in `electron-store` and synced with a Zustand store.

### `AppSettings` Interface

```ts
interface AppSettings {
  deepseekApiKey: string;          // DeepSeek API key
  theme: 'dark' | 'light' | 'system';  // Default: 'system'
  fontSize: number;                // 12-20, default 14 (px)
  language: string;                // 'zh-CN'
  autoApproveTools: string[];      // ['file_read', 'line_read', 'web_fetch', 'file_list']
  commandBlacklist: string[];      // ['rm -rf /', 'format', 'mkfs']
  model: string;                   // 'deepseek-v4-flash' | 'deepseek-v4-pro'
  temperature: number;             // 0.0 - 2.0, default 0.7
  maxTokens: number;               // 256 - 8192, default 4096
  approvalMode: 'manual' | 'smart' | 'auto';  // Default: 'smart'
  systemPrompt: string;
  enableThinking: boolean;         // DeepSeek thinking mode
  reasoningEffort: 'high' | 'max'; // Only when enableThinking=true
}
```

### Theme / Font Size Application

- **Theme**: Applied by adding/removing `dark` class on `<html>`. `system` mode follows `prefers-color-scheme`. Handled in `settingsStore.ts` via `applyTheme()` and `applyFontSize()`.
- **Font size**: Applied by setting `document.documentElement.style.fontSize`. Tailwind rem units scale accordingly.

---

## 8. Tool System

### Available Tools

| Tool | Params | Notes |
|------|--------|-------|
| `shell_exec` | `command`, `cwd?`, `timeout?` | Dangerous commands blocked by `security.ts` |
| `python_exec` | `code` | Writes to temp file, executes `python` |
| `node_exec` | `code` | Writes to temp file, executes `node` |
| `file_read` | `path` | Relative to workspace root |
| `file_write` | `path`, `content` | Overwrites existing files |
| `file_list` | `path` | Lists directory contents |
| `line_read` | `path`, `startLine`, `endLine` | 1-based line numbers |
| `line_edit` | `path`, `startLine`, `endLine`, `newContent` | Replace line range |
| `web_fetch` | `url`, `method?`, `headers?`, `body?` | HTTP fetch |

### Tool Approval

- **manual** (`Ask Every Time`): Every tool call requires user approval
- **smart** (`Smart Approve`): Tools in `autoApproveTools` array run automatically
- **auto** (`Free to Go`): All tools run automatically

Approval flow: `AgentEngine` detects tool call → sends `agent:tool-call` event → renderer shows approve/reject UI → `agent:approve-tool` IPC → engine executes or skips.

### Workspace Root

`ToolRegistry.ts` uses a module-level `workspaceRoot` variable set by `WorkspaceManager.ts` via `setWorkspaceRoot(path)`. **If this is not called, file tools return "No workspace open".** This was a previous bug.

---

## 9. UI Conventions

### 9.1 Tailwind & Colors

- `darkMode: ['class']` — dark mode controlled by `html.dark` class
- Custom Shadcn-style color tokens: `background`, `foreground`, `primary`, `secondary`, `muted`, `accent`, `popover`, `card`, `destructive`, `border`, `input`, `ring`
- All tokens use `hsl(var(--token))` format
- **Light mode CSS vars** are in `:root`, **dark mode vars** are in `.dark`

### 9.2 Layout Rules

- **All pages have `pt-8`** (32px top padding) to clear macOS traffic lights with `titleBarStyle: 'hiddenInset'`
- **WindowDragArea**: Fixed `h-8` bar at top with `WebkitAppRegion: 'drag'` and `pl-20` to avoid traffic lights. Added in `App.tsx` globally.
- **Sidebar**: `w-48` default (256px), resizable 180-500px via drag handle, collapsible to 48px. Persisted in localStorage.

### 9.3 Component Patterns

- Use `cn()` from `lib/utils.ts` for conditional classes (clsx + tailwind-merge)
- Icons from `lucide-react`
- Loading states: disabled buttons with opacity
- Tooltips: use pure CSS `group-hover` with `opacity-0 invisible` → `opacity-100 visible` transitions

### 9.4 Responsive / Accessibility

- Not fully mobile-responsive (desktop-first app)
- `titleBarStyle: 'hiddenInset'` means no native title bar on macOS

---

## 10. Build System

### Development

```bash
pnpm dev
# Runs in parallel:
# 1. esbuild --watch for electron main + preload
# 2. vite dev server on port 5188
# 3. electron dist-electron/main.mjs
```

### Production Build

```bash
pnpm run build:electron   # esbuild main.mjs + preload.mjs + dist-electron/package.json {"type":"module"}
vite build                # Renderer → dist/
electron-builder          # Package → release/
```

### esbuild Config (`scripts/build-electron.js`)

```js
{
  platform: 'node',
  target: 'node20',
  format: 'esm',
  bundle: true,
  sourcemap: true,
  external: ['electron', 'better-sqlite3', 'chokidar', 'electron-store', 'gray-matter']
}
```

**Critical**: Preload MUST use `.mjs` extension for Electron ESM support.

---

## 11. Known Gotchas & Historical Bugs

1. **ESM preload extension**: Preload must be `.mjs`, not `.js`. Electron 28+ ESM requires this.
2. **Session creation FK violation**: `workspaceId` must be `null` (not `''`) when creating independent sessions, otherwise SQLite FK constraint fails.
3. **DB column mapping**: DB uses `snake_case`, TypeScript interfaces use `camelCase`. `SessionStore.ts` has explicit mapping functions. Always use them.
4. **Workspace root not set**: `setWorkspaceRoot()` must be called when a workspace opens, or file tools fail silently with "No workspace open".
5. **SettingsPage versions crash**: `process.versions` is not available in renderer. Use `app:get-versions` IPC instead.
6. **Tool call ID missing**: When building API messages for DeepSeek, must preserve `tool_calls` (assistant) and `tool_call_id` (tool) from full DB messages. `buildApiMessages()` reads complete messages.
7. **Reasoning effort values**: DeepSeek V4 accepts `'high'` and `'max'` (not `'low'`/`'medium'`).
8. **Token ring tooltip clipping**: The ChatPanel container has `overflow-hidden`, so tooltips must be positioned to the side (left/right), not above/below.
9. **No `src/types/` directory**: All shared types are in `electron/preload.ts`. Import from there in renderer code (`../../electron/preload` or `@electron/preload` if configured).

---

## 12. Recent Features (as of last update)

- ✅ ESM build migration (esbuild for main/preload)
- ✅ electron-store 11 upgrade (ESM-only)
- ✅ DeepSeek V4 support (`deepseek-v4-flash`, `deepseek-v4-pro`)
- ✅ Thinking / reasoning mode (`reasoning_content`, `reasoning_effort`)
- ✅ Sidebar drag-to-resize + collapsible toggle
- ✅ Session auto-naming (first assistant message → first user message snippet)
- ✅ Approval mode rename (Ask Every Time / Smart Approve / Free to Go)
- ✅ Token ring context usage display (CJK-aware estimation)
- ✅ Appearance settings (Light/Dark/System theme + font size 12-20px)
- ✅ Window drag area for frameless macOS window

---

## 13. How to Add a New Feature

### Adding a new setting

1. Add field to `AppSettings` in `src/stores/settingsStore.ts`
2. Add default value in `defaultSettings`
3. Add UI control in `src/pages/SettingsPage.tsx` (in appropriate tab)
4. Use `setSetting('fieldName', value)` to persist

### Adding a new IPC channel

1. Add type/interface to `electron/preload.ts`
2. Implement handler in appropriate `electron/services/*.ts` or `electron/ipc/*.ts`
3. Register handler with `ipcMain.handle()` in that file
4. Expose via `contextBridge` in `electron/preload.ts`
5. Use in renderer via `window.electronAPI.namespace.method()`

### Adding a new tool

1. Define `ToolDefinition` in `electron/services/ToolRegistry.ts` `tools` array
2. Implement execution in `executeTool()` switch statement
3. Add security checks if needed (path traversal, dangerous commands)

### Adding a new page

1. Create component in `src/pages/*.tsx`
2. Add route in `src/App.tsx` inside `<HashRouter><Routes>`
3. Ensure top-level element has `className="... pt-8"` for traffic light clearance
4. Add navigation link in `Sidebar.tsx` if needed

---

## 14. Code Style

- **TypeScript strict mode enabled**
- **Semicolons**: Yes
- **Quotes**: Single quotes for strings
- **Trailing commas**: Yes (ESLint handles this)
- **File naming**: PascalCase for components, camelCase for utilities
- **Imports**: Group external deps, then internal (`lucide-react` → `../../stores/*` → `../lib/*`)
- **No `any`**: Avoid `any` types; use proper interfaces from `preload.ts`
