import { ipcMain, BrowserWindow } from 'electron';
import Store from 'electron-store';
import { getDb } from '../utils/db';
import { executeTool } from './ToolRegistry';
import type { AgentRequest, ToolCall } from '../preload';

const store = new Store();

interface PendingToolCall {
  callId: string;
  name: string;
  args: Record<string, unknown>;
  resolve: (approved: boolean) => void;
}

let currentAbortController: AbortController | null = null;
let pendingToolCall: PendingToolCall | null = null;

function getApiKey(): string {
  return (store.get('deepseekApiKey') as string) || '';
}

function getApprovalMode(): 'manual' | 'smart' | 'auto' {
  return (store.get('approvalMode') as 'manual' | 'smart' | 'auto') || 'manual';
}

function getAutoApproveTools(): string[] {
  return (store.get('autoApproveTools') as string[]) || [];
}

function shouldAutoApprove(toolName: string): boolean {
  const mode = getApprovalMode();
  if (mode === 'auto') return true;
  if (mode === 'smart') return getAutoApproveTools().includes(toolName);
  return false;
}

function sendToRenderer(window: BrowserWindow | null, channel: string, data: unknown) {
  if (window && !window.isDestroyed()) {
    window.webContents.send(channel, data);
  }
}

interface ChatMessage {
  role: string;
  content: string;
  reasoning_content?: string;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }>;
  tool_call_id?: string;
}

async function saveMessage(sessionId: string, message: ChatMessage, metadata?: Record<string, unknown>) {
  const db = getDb();
  db.prepare(
    'INSERT INTO messages (id, session_id, role, content, reasoning_content, tool_calls, tool_call_id, metadata, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    crypto.randomUUID(),
    sessionId,
    message.role,
    message.content,
    message.reasoning_content || null,
    message.tool_calls ? JSON.stringify(message.tool_calls) : null,
    message.tool_call_id || null,
    metadata ? JSON.stringify(metadata) : null,
    Date.now()
  );
}

async function maybeAutoRenameSession(sessionId: string, window: BrowserWindow | null) {
  const db = getDb();

  // Count assistant messages in this session
  const assistantCount = db.prepare(
    'SELECT COUNT(*) as count FROM messages WHERE session_id = ? AND role = ?'
  ).get(sessionId, 'assistant') as { count: number };

  // Only rename on the very first assistant response
  if (assistantCount.count !== 1) return;

  // Find the first user message to use as title source
  const firstUser = db.prepare(
    'SELECT content FROM messages WHERE session_id = ? AND role = ? ORDER BY created_at ASC LIMIT 1'
  ).get(sessionId, 'user') as { content: string } | undefined;

  if (!firstUser) return;

  let title = firstUser.content.trim().slice(0, 30);
  if (firstUser.content.trim().length > 30) title += '...';
  if (!title) title = 'New Session';

  db.prepare('UPDATE sessions SET title = ?, updated_at = ? WHERE id = ?').run(
    title,
    Date.now(),
    sessionId
  );

  sendToRenderer(window, 'agent:session-renamed', { sessionId, title });
}

function buildApiMessages(sessionId: string, systemPrompt?: string): Array<Record<string, unknown>> {
  const db = getDb();
  const rows = db
    .prepare('SELECT role, content, reasoning_content, tool_calls, tool_call_id FROM messages WHERE session_id = ? ORDER BY created_at ASC')
    .all(sessionId) as Array<{
      role: string;
      content: string;
      reasoning_content: string | null;
      tool_calls: string | null;
      tool_call_id: string | null;
    }>;

  const messages: Array<Record<string, unknown>> = [];
  if (systemPrompt) {
    messages.push({ role: 'system', content: systemPrompt });
  }

  for (const row of rows) {
    if (row.role === 'assistant') {
      const msg: Record<string, unknown> = {
        role: row.role,
        content: row.content,
      };
      if (row.reasoning_content) {
        msg.reasoning_content = row.reasoning_content;
      }
      if (row.tool_calls) {
        msg.tool_calls = JSON.parse(row.tool_calls);
      }
      messages.push(msg);
    } else if (row.role === 'tool' && row.tool_call_id) {
      messages.push({
        role: row.role,
        content: row.content,
        tool_call_id: row.tool_call_id,
      });
    } else {
      messages.push({ role: row.role, content: row.content });
    }
  }

  return messages;
}

async function streamChatCompletion(
  request: AgentRequest,
  window: BrowserWindow | null
): Promise<void> {
  const apiKey = getApiKey();
  if (!apiKey) {
    sendToRenderer(window, 'agent:stream', {
      type: 'error',
      data: 'DeepSeek API Key not configured. Please set it in Settings.',
    });
    return;
  }

  const thisController = new AbortController();
  currentAbortController = thisController;

  // Build messages from DB so that tool_call_id and tool_calls are always preserved.
  const messages = buildApiMessages(request.sessionId, request.systemPrompt);

  const body: Record<string, unknown> = {
    model: request.model,
    messages,
    stream: true,
    temperature: request.temperature,
    max_tokens: request.maxTokens,
  };

  if (request.thinking?.type === 'enabled') {
    body.thinking = request.thinking;
    body.reasoning_effort = request.reasoningEffort || 'high';
    console.log('[AgentEngine] Thinking enabled, reasoning_effort:', body.reasoning_effort);
  }

  if (request.tools && request.tools.length > 0) {
    body.tools = request.tools.map((t) => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      },
    }));
  }

  try {
    const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: thisController.signal,
    });

    if (!response.ok) {
      const error = await response.text();
      sendToRenderer(window, 'agent:stream', { type: 'error', data: `API Error: ${error}` });
      return;
    }

    const reader = response.body?.getReader();
    if (!reader) {
      sendToRenderer(window, 'agent:stream', { type: 'error', data: 'No response body' });
      return;
    }

    const decoder = new TextDecoder();
    let buffer = '';
    let accumulatedContent = '';
    let accumulatedReasoning = '';
    const accumulatedToolCalls: Map<number, ToolCall> = new Map();
    let finishReason: string | null = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data: ')) continue;

        const data = trimmed.slice(6);
        if (data === '[DONE]') continue;

        try {
          const chunk = JSON.parse(data);
          const delta = chunk.choices?.[0]?.delta;
          finishReason = chunk.choices?.[0]?.finish_reason || finishReason;

          if (delta?.content) {
            accumulatedContent += delta.content;
            sendToRenderer(window, 'agent:stream', {
              type: 'content',
              data: delta.content,
            });
          }

          if (delta?.reasoning_content) {
            accumulatedReasoning += delta.reasoning_content;
            sendToRenderer(window, 'agent:stream', {
              type: 'reasoning',
              data: delta.reasoning_content,
            });
          }

          // Debug: log any unexpected delta fields that might contain reasoning
          if (delta && !delta.content && !delta.reasoning_content && !delta.tool_calls) {
            const keys = Object.keys(delta).filter((k) => k !== 'role');
            if (keys.length > 0) {
              console.log('[AgentEngine] Unparsed delta fields:', keys, JSON.stringify(delta));
            }
          }

          if (delta?.tool_calls) {
            for (const tc of delta.tool_calls) {
              const existing = accumulatedToolCalls.get(tc.index);
              if (existing) {
                if (tc.function?.name) existing.function.name += tc.function.name;
                if (tc.function?.arguments) existing.function.arguments += tc.function.arguments;
                if (tc.id) existing.id = tc.id;
              } else {
                accumulatedToolCalls.set(tc.index, {
                  id: tc.id || `call_${Date.now()}_${tc.index}`,
                  type: 'function',
                  function: {
                    name: tc.function?.name || '',
                    arguments: tc.function?.arguments || '',
                  },
                });
              }
            }
          }
        } catch (e) {
          // Ignore parse errors for malformed lines
        }
      }
    }

    // Process result based on finish reason
    if (finishReason === 'tool_calls' && accumulatedToolCalls.size > 0) {
      const toolCallsArray = Array.from(accumulatedToolCalls.values()).filter((tc) => tc.function.name);

      // Save assistant message with tool_calls
      await saveMessage(request.sessionId, {
        role: 'assistant',
        content: accumulatedContent || '',
        reasoning_content: accumulatedReasoning || undefined,
        tool_calls: toolCallsArray.map((tc) => ({
          id: tc.id,
          type: 'function',
          function: { name: tc.function.name, arguments: tc.function.arguments },
        })),
      });
      if (accumulatedReasoning) {
        console.log('[AgentEngine] Saved tool-call assistant message with reasoning:', accumulatedReasoning.slice(0, 100) + '...');
      }
      await maybeAutoRenameSession(request.sessionId, window);

      // Execute each tool call
      const toolResults: ChatMessage[] = [];
      for (const tc of toolCallsArray) {
        let args: Record<string, unknown> = {};
        try {
          args = JSON.parse(tc.function.arguments);
        } catch {
          args = {};
        }

        sendToRenderer(window, 'agent:tool-call', {
          callId: tc.id,
          name: tc.function.name,
          arguments: args,
          autoApproved: shouldAutoApprove(tc.function.name),
        });

        // Wait for approval, or auto-approve based on settings
        let approved = shouldAutoApprove(tc.function.name);
        if (!approved) {
          approved = await new Promise<boolean>((resolve) => {
            pendingToolCall = { callId: tc.id, name: tc.function.name, args, resolve };
          });
          pendingToolCall = null;
        }

        if (!approved) {
          sendToRenderer(window, 'agent:stream', {
            type: 'content',
            data: '\n[Tool execution was rejected by user]',
          });
          sendToRenderer(window, 'agent:stream', { type: 'done', data: '' });
          currentAbortController = null;
          return;
        }

        const result = await executeTool(tc.function.name, args);
        const toolContent = result.success ? result.output : `Error: ${result.error}`;

        await saveMessage(request.sessionId, {
          role: 'tool',
          content: toolContent,
          tool_call_id: tc.id,
        }, { toolName: tc.function.name, success: result.success });

        toolResults.push({
          role: 'tool',
          content: toolContent,
          tool_call_id: tc.id,
        });
      }

      // Continue conversation with tool results.
      // All assistant/tool messages have already been saved to the DB,
      // so the next call will pick them up via buildApiMessages().
      currentAbortController = null;
      await streamChatCompletion(request, window);
      return;
    }

    // Normal response - save to database
    if (accumulatedContent || accumulatedReasoning) {
      await saveMessage(request.sessionId, {
        role: 'assistant',
        content: accumulatedContent,
        reasoning_content: accumulatedReasoning || undefined,
      }, { model: request.model });
      if (accumulatedReasoning) {
        console.log('[AgentEngine] Saved assistant message with reasoning:', accumulatedReasoning.slice(0, 100) + '...');
      }
      await maybeAutoRenameSession(request.sessionId, window);
    }

    sendToRenderer(window, 'agent:stream', { type: 'done', data: '' });
  } catch (error: any) {
    if (error.name === 'AbortError') {
      sendToRenderer(window, 'agent:stream', { type: 'done', data: '' });
    } else {
      sendToRenderer(window, 'agent:stream', { type: 'error', data: error.message });
    }
  } finally {
    if (currentAbortController === thisController) {
      currentAbortController = null;
    }
  }
}

export function registerAgentIPC() {
  ipcMain.handle('agent:send-message', async (event, request: AgentRequest) => {
    const window = BrowserWindow.fromWebContents(event.sender);
    await streamChatCompletion(request, window);
  });

  ipcMain.handle('agent:approve-tool', async (_, callId: string, approved: boolean) => {
    if (pendingToolCall && pendingToolCall.callId === callId) {
      pendingToolCall.resolve(approved);
    }
  });

  ipcMain.handle('agent:cancel', async () => {
    if (currentAbortController) {
      currentAbortController.abort();
    }
    if (pendingToolCall) {
      pendingToolCall.resolve(false);
    }
  });
}
