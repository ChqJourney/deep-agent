# Deep Agent — Loop Builder 重新设计草案

> 版本：v0.1  
> 目标：把当前的“可视化占位框架”升级为真正可用的 **Agent Workflow Composer**，让 AI、工具、Skill、条件判断、循环、审批等能力可以在画布上被组合、复用和调试。

---

## 1. 当前实现的诊断

我完整看了 `electron/services/LoopEngine.ts`、`src/pages/LoopEditorPage.tsx` 和 `electron/preload.ts`，当前状态可以概括为：

| 维度 | 现状 | 关键问题 |
|------|------|----------|
| **节点能力** | 有 8 种节点类型 | `ai` / `tool` / `skill` / `loop` 都是 stub，只返回占位字符串，**没有调用真实引擎** |
| **执行引擎** | 单线程深度优先遍历 | 用全局 `visited` 集合防循环，**导致真正的循环/迭代会报错中断** |
| **数据流** | 仅 `ctx[node.id]` 存储结果 | 没有节点输出命名、没有类型、没有数组/对象操作节点 |
| **变量/模板** | `{{key}}` 字符串替换 | 不支持引用上游节点输出、无全局变量面板 |
| **UI** | 默认 React Flow 节点 | 无自定义节点外观、无边标签、属性面板只支持 ai/tool/condition |
| **运行** | Run 按钮只 save 不 execute | `executeLoop()` 没调 `window.electronAPI.loop.execute()`，也没有监听执行事件 |
| **管理** | 硬编码 initialNodes | 没有 loop 列表/打开/重命名/删除 UI |
| **安全** | condition 用 `new Function('ctx', ...)` | 有代码注入风险，需要沙箱化表达式 |

**核心结论**：Loop Builder 现在是一个“有骨架、没肌肉”的功能。只要把它真正接到已有的 `AgentEngine`、`ToolRegistry`、`SkillManager`、`SessionStore` 上，就能立刻产生巨大价值。

---

## 2. 产品定位：Loop Builder 应该是什么？

建议把 Loop Builder 定位为三类东西的交汇点：

1. **可视化 Agent 工作流编排器**  
   把“AI 调用 → 工具执行 → 条件分支 → 循环迭代 → 人类审批”串成可复用的流程。

2. **可分享的自动化单元**  
   一个 Loop 可以导出为 Skill、被聊天窗口调用、绑定到快捷键，甚至作为定时任务。

3. **AI 原生调试器**  
   运行时能看到每个节点的输入/输出、审批状态、token 消耗；失败时可以一键让 AI 诊断并给出修复建议。

---

## 3. 设计原则

1. **不要重造引擎，只编排引擎**。AI 调用复用 `AgentEngine`，工具复用 `ToolRegistry`，Skill 复用 `SkillManager`，会话复用 `SessionStore`。
2. **节点输入即 prompt，输出即变量**。每个节点可以消费和产生命名变量，下游通过 `{{nodeName.output}}` 引用。
3. **显式控制流，隐式数据流**。画布决定执行顺序；变量引用决定数据传递，不需要手动拉“数据线”。
4. **Loop 必须有真正的循环语义**。支持 `foreach`、`while`、`retry`、`parallel`。
5. **安全优先**。条件表达式、动态参数模板必须在沙箱/白名单内求值；危险工具仍需审批。
6. **AI 辅助创建与修复**。用户可以用自然语言描述流程，AI 自动生成初始图；执行失败时 AI 可建议修改。

---

## 4. 运行时引擎重新设计

### 4.1 执行模型

把当前的“单次 DFS + visited 集合”改为 **运行时实例（LoopRun）+ 执行栈**：

```ts
interface LoopRun {
  runId: string;
  loopId: string;
  status: 'running' | 'paused' | 'completed' | 'failed' | 'cancelled';
  context: Record<string, unknown>;
  nodeStates: Map<string, NodeState>;
  stack: ExecutionFrame[]; // 支持子图、循环、并行
  startedAt: number;
  endedAt?: number;
}

interface ExecutionFrame {
  nodeId: string;
  iteration?: number;
  branch?: string;
}
```

- 每个 Loop 实例独立维护运行状态和变量上下文。
- 循环/子图通过栈帧实现，不再用全局 visited。
- 支持暂停（等待审批/人工输入）和恢复。

### 4.2 节点调度规则

| 场景 | 行为 |
|------|------|
| 普通节点 | 执行完成后走第一条出边 |
| `condition` | 根据表达式结果走 `true` / `false` 分支 |
| `foreach` | 对数组逐项创建子帧，逐项执行下游子图 |
| `while` | 条件为真时重复执行下游子图，带最大迭代限制 |
| `parallel` | 多个出边同时调度，等全部完成后再汇聚 |
| `retry` | 包装下游子图，失败时按配置重试 |
| `human` | 暂停运行，等待用户输入后恢复 |

### 4.3 变量与模板

统一模板语法：

```text
{{varName}}
{{ai-1.output}}
{{tool-2.result.files}}
{{loop.items[index]}}
{{__workspaceRoot}}
{{__sessionId}}
```

- 节点配置里的字符串字段默认启用模板替换。
- 复杂对象可以作为变量整体传递。
- 提供 `mapper` / `filter` 节点做轻量 JSON 变换，避免用户写 JS。

### 4.4 条件表达式安全化

替换 `new Function('ctx', ...)`。方案二选一：

- **方案 A（推荐）**：引入安全表达式解析器，如 `expr-eval` 或 `json-logic-js`，只支持比较、逻辑、算术、点路径访问。
- **方案 B**：condition 节点改为可视化规则构建器（左值 + 操作符 + 右值），只允许白名单操作。

### 4.5 审批与取消

- Tool 节点执行时，若需要审批，通过 `agent:tool-call` 事件暂停运行，等待 `agent:approve-tool`。
- AI 节点可取消流式输出。
- Loop 运行整体可取消。

---

## 5. 节点目录（建议）

把当前 8 个节点扩展/改造为以下分类：

### 5.1 流程控制

| 节点 | 作用 |
|------|------|
| `start` | 入口，接收初始 context |
| `end` | 出口，可指定输出变量 |
| `condition` | 分支判断 |
| `foreach` | 遍历数组，逐项执行子图 |
| `while` | 条件循环 |
| `parallel` | 并行执行多个分支 |
| `merge` | 汇聚并行分支结果 |
| `retry` | 失败重试包装器 |
| `human` | 暂停并请求用户输入 |

### 5.2 AI / Skill

| 节点 | 作用 |
|------|------|
| `ai` | 调用 DeepSeek API；可覆盖 model/temperature/maxTokens/systemPrompt/thinking/tools；输出 `content`、`reasoningContent`、`toolCalls` |
| `skill` | 选择已加载的 Skill，注入其 system prompt 与工具白名单 |
| `prompt` | 纯提示词模板节点，用于拼接/格式化提示 |

### 5.3 工具 / 文件

| 节点 | 作用 |
|------|------|
| `tool` | 调用 `ToolRegistry.executeTool`，参数支持模板 |
| `file-read` / `file-write` / `file-list` | 专用文件节点，降低使用门槛 |
| `web-fetch` | 抓取网页 |

### 5.4 数据

| 节点 | 作用 |
|------|------|
| `variable` | 设置变量 |
| `mapper` | JSON 字段映射 / 提取 |
| `filter` | 数组过滤 |
| `memory` | 读写 session 记忆（追加到 session messages） |

---

## 6. 与现有子系统的集成

### 6.1 接入 AgentEngine

在 `LoopEngine.ts` 里为 AI 节点调用现有逻辑：

```ts
// 伪代码
const result = await agentEngine.runAgentNode({
  sessionId: run.sessionId,
  messages: buildMessages(node, ctx),
  model: node.data.model || settings.model,
  temperature: node.data.temperature ?? settings.temperature,
  maxTokens: node.data.maxTokens ?? settings.maxTokens,
  systemPrompt: renderTemplate(node.data.systemPrompt, ctx),
  tools: selectedTools,
  thinking: node.data.enableThinking ? { type: 'enabled' } : undefined,
  reasoningEffort: node.data.reasoningEffort,
});
ctx[node.data.outputName || node.id] = result;
```

关键点：
- 每个 Loop 运行时创建一个临时或关联的 Session，把节点产生的 assistant/tool 消息存进去。
- 复用 `buildApiMessages()` 保证 tool-call 链不丢。
- AI 节点的 tool 调用如果需要审批，通过事件暂停运行。

### 6.2 接入 ToolRegistry

```ts
const args = renderTemplateObject(node.data.arguments, ctx);
const result = await toolRegistry.executeTool(node.data.toolName, args);
ctx[node.data.outputName || node.id] = result;
```

- UI 根据 `tools:list` 返回的 JSON Schema 动态生成参数表单。
- 文件路径默认相对于当前 workspaceRoot。

### 6.3 接入 SkillManager

Skill 节点 = 加载 skill 元数据 + 把它作为 system prompt 的 AI 节点运行，同时限制 tool 白名单。

```ts
const skill = await skillManager.load(skillPath);
const messages = buildMessages(node, ctx);
// 用 skill 的 content 作为 system prompt
// 工具集合取 skill.tools 与节点选择的交集
```

### 6.4 接入 SessionStore

- Loop 启动时可以选择“关联当前 session”或“新建 session”。
- 把用户可见的运行结果写入 session messages，用户回到聊天页也能看到完整 trace。

---

## 7. 数据模型升级

当前 `LoopDefinition` 把所有节点都打平为 `{ type, data }`，建议保留兼容的同时增加更清晰的 schema：

```ts
interface LoopDefinition {
  id: string;
  name: string;
  description: string;
  version: number;           // 用于未来迁移
  nodes: LoopNode[];
  edges: LoopEdge[];
  variables: LoopVariable[]; // 声明式变量：name, type, default, description
  settings: {
    autoApproveTools?: string[];
    timeout?: number;
    maxIterations?: number;
  };
}

interface LoopVariable {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  defaultValue?: unknown;
  description?: string;
}
```

节点 data 也建议按类型给出强类型：

```ts
interface AINodeData {
  label: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
  userPrompt?: string;
  enableThinking?: boolean;
  reasoningEffort?: 'high' | 'max';
  tools?: string[];
  outputName?: string;
}

interface ToolNodeData {
  label: string;
  toolName: string;
  arguments: Record<string, unknown>;
  outputName?: string;
}

interface ConditionNodeData {
  expression: string; // 安全表达式
  trueLabel?: string;
  falseLabel?: string;
}
```

---

## 8. UI/UX 重新设计

### 8.1 自定义节点组件

每种节点使用统一卡片风格，左上角/顶部带颜色标识：

- `Start/End`：胶囊形，绿色/红色。
- `AI`：Bot 图标 + model badge + 可折叠 system prompt 预览。
- `Tool`：Wrench 图标 + tool name badge + 参数摘要。
- `Skill`：Wand2 图标 + skill 选择器 + 版本 badge。
- `Condition`：菱形，两个输出 handle 标注 Yes/No。
- `Loop`：RotateCcw 图标 + 迭代计数显示。
- `Variable/Mapper`：Key/Value 形式。

运行时状态徽章：
- ⏳ idle / 🔄 running / ✅ success / ❌ error / ⏸️ paused。

### 8.2 自定义边

- 普通边带箭头。
- Condition 边标注 `true` / `false`。
- 运行时数据流动的边可做脉冲动画。

### 8.3 三栏布局扩展

```
┌────────────────────────────────────────────────────────────┐
│ Header: Back | Loop Name | Save | Run | Settings            │
├──────────┬───────────────────────────────┬─────────────────┤
│          │                               │                 │
│  Loop    │                               │   Properties    │
│  Manager │       Canvas (React Flow)     │   / Inspector   │
│ + Nodes  │                               │                 │
│ Palette  │                               │                 │
│          │                               │                 │
├──────────┴───────────────────────────────┴─────────────────┤
│  Execution Panel (logs, outputs, variables, errors)        │
└────────────────────────────────────────────────────────────┘
```

### 8.4 Loop Manager 侧栏

类似 `SkillManagerPage` 的列表：

- 显示名称、描述、更新时间。
- 操作：New / Open / Rename / Duplicate / Delete。
- 内置 Templates：
  - “AI → Tool → Review”
  - “Multi-file Code Review”
  - “Web Research & Summarize”
  - “Refactor Loop（审阅→修复→验证）”

### 8.5 属性面板

根据节点类型动态渲染表单：

- AI 节点：model、temperature、maxTokens、systemPrompt、userPrompt、tools 多选、thinking、outputName。
- Tool 节点：tool 下拉、根据 schema 动态参数表单、outputName。
- Skill 节点：skill 下拉、参数映射。
- Condition 节点：表达式编辑器或规则构建器。
- Variable 节点：name、type、value（支持模板）。

### 8.6 执行面板

底部可折叠面板，显示：

- 实时日志：`node_start` / `node_complete` / `node_error` / `log`。
- 每个节点的输入/输出 JSON（只读）。
- 最终输出。
- 失败节点高亮，提供“AI 诊断”按钮。

---

## 9. AI 原生能力

### 9.1 自然语言生成 Loop

用户在 Loop Editor 点击 “Generate from prompt”，输入：

> “帮我做一个工作流：先列出 workspace 下所有 .ts 文件，然后对每个文件做代码审查，如果问题数大于 3 就生成修改建议并写入文件，最后汇总报告。”

后端调用 DeepSeek API，让它输出 `LoopDefinition` JSON，前端直接加载到画布。提示词需要包含当前节点 schema 和工具列表。

### 9.2 Loop 导出为 Skill

把 Loop 打包成 `.skill.md`：

```markdown
---
id: daily-standup-writer
name: Daily Standup Writer
tools: [file_list, file_read, file_write]
model: deepseek-v4-flash
temperature: 0.5
---

# Daily Standup Writer

Execute the `daily-standup-writer` loop. It will:
1. List recent changed files.
2. Summarize with AI.
3. Write standup.md.
```

这样 Loop 可以在聊天窗口被当作 Skill 调用。

### 9.3 运行时 AI 诊断

当节点失败时，把节点输入、输出、错误信息交给 AI，生成修复建议：

- “condition 表达式引用了不存在的变量 `ctx.score`，请改为 `ctx.ai_review.score`。”
- “tool `file_read` 的参数 `path` 为空，请在前面加 variable 节点设置默认文件。”

### 9.4 智能节点推荐

选中某个节点后，AI 根据当前上下文推荐“接下来最可能需要的节点”：

- AI 节点 → 推荐 Tool、Condition、End。
- file_list 节点 → 推荐 foreach、AI。
- web_fetch 节点 → 推荐 AI、file_write。

---

## 10. 典型使用场景

### 10.1 每日站报生成器

```
start → file_list(最近修改文件) → foreach(.ts 文件)
  → file_read → ai(生成摘要) → mapper(收集结果)
→ ai(汇总成 standup) → file_write(standup.md) → end
```

### 10.2 代码审查 + 自动修复

```
start → skill:code-review → condition(score < 6 ?)
  true → ai(生成修复) → line_edit(应用修复) → shell_exec(跑测试) → condition(测试通过?)
    true → end
    false → ai(分析测试失败) → human(确认是否重试)
  false → end
```

### 10.3 多网页调研

```
start → variable(urls) → foreach(url)
  → web_fetch → ai(提取要点) → mapper
→ ai(综合成报告) → file_write(report.md) → end
```

---

## 11. 实施路线图

建议分 4 个阶段，每个阶段都能独立交付可用价值：

### Phase 1：让 Loop 真正跑起来（MVP）

- [ ] 修复 `executeLoop()`，Run 按钮调用 `loop.execute()`。
- [ ] 前端监听 `loop:execution-event`，底部显示执行日志。
- [ ] 实现 `ai` 节点真实调用 `AgentEngine`。
- [ ] 实现 `tool` 节点真实调用 `ToolRegistry`。
- [ ] 实现 `skill` 节点真实调用 `SkillManager`。
- [ ] 把 Loop 运行结果写入一个 Session，方便回看。

**预期收益**：用户可以在画布上搭建简单 AI+Tool 流程并看到结果。

### Phase 2：数据流与循环控制

- [ ] 引入命名输出与 `{{nodeName.output}}` 模板。
- [ ] 替换 `visited` 集合，引入 `LoopRun` + 执行栈。
- [ ] 实现 `foreach`、`while`、`retry` 节点。
- [ ] 新增 `mapper`、`filter`、`variable` 数据节点。
- [ ] 条件表达式安全化。

**预期收益**：支持文件批量处理、循环迭代、错误重试。

### Phase 3：编辑器体验升级

- [ ] 自定义节点组件和边。
- [ ] 完整的属性面板（覆盖所有节点类型）。
- [ ] Loop Manager 侧栏（列表、重命名、删除、复制、模板）。
- [ ] 图验证：必须有 start/end、无孤立节点、condition 分支完整。
- [ ] 自动布局、对齐网格、拖拽添加节点。

**预期收益**：产品化体验，用户愿意长期维护 Loop。

### Phase 4：AI 原生能力

- [ ] “Generate from prompt” 自然语言生成 Loop。
- [ ] Loop 导出为 `.skill.md`。
- [ ] 运行时 AI 诊断与修复建议。
- [ ] 聊天窗口 `/loop <name>` 调用。
- [ ] 节点推荐。

**预期收益**：Loop Builder 从“手动编排”进化为“AI 协作编排”。

---

## 12. 安全与边界

1. **表达式沙箱**：condition、动态模板必须在受限求值器里执行，禁止 `require`、`eval`、网络请求。
2. **工具审批继承 Loop 的审批设置**：Loop 可以指定 autoApproveTools，但黑名单命令仍然被 `security.ts` 拦截。
3. **循环上限**：`while` / `foreach` 必须设置 `maxIterations`，防止无限循环。
4. **超时**：每个 AI/Tool 节点可配超时，整体 Loop 也可配超时。
5. **取消**：任何运行中的 Loop 都可以被用户取消，且正确中断流式输出和子进程。

---

## 13. 总结

当前的 Loop Builder 已经具备：**React Flow 画布、持久化、执行事件总线、节点类型体系**。它最缺的是：

1. **真实执行**：把 `ai` / `tool` / `skill` 接到现有引擎。
2. **循环语义**：让 `loop` 节点真的能循环，而不是被 `visited` 截断。
3. **数据流**：节点输出可命名、可引用、可模板化。
4. **运行可见性**：执行日志、输出、错误要在 UI 上可查看。
5. **AI 原生**：自然语言生成、AI 诊断、Loop 即 Skill。

按 **Phase 1 → Phase 4** 推进，每次都能交付可用的增量，最终让 Loop Builder 成为 Deep Agent 的核心差异化能力之一。
