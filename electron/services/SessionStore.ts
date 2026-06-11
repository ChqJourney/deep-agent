import { ipcMain } from 'electron';
import { getDb } from '../utils/db';
import type { Session, Message } from '../preload';

interface SessionRow {
  id: string;
  workspace_id: string | null;
  title: string;
  created_at: number;
  updated_at: number;
  context_json: string;
}

interface MessageRow {
  id: string;
  session_id: string;
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  reasoning_content: string | null;
  tool_calls: string | null;
  tool_call_id: string | null;
  metadata: string | null;
  created_at: number;
}

function mapSessionRow(row: SessionRow): Session {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    contextJson: row.context_json,
  };
}

function mapMessageRow(row: MessageRow): Message {
  return {
    id: row.id,
    role: row.role,
    content: row.content,
    reasoningContent: row.reasoning_content || undefined,
    toolCalls: row.tool_calls || undefined,
    toolCallId: row.tool_call_id || undefined,
    metadata: row.metadata || undefined,
    createdAt: row.created_at,
  };
}

export function registerSessionIPC() {
  ipcMain.handle('session:create', async (_, workspaceId: string | null, title?: string) => {
    const db = getDb();
    const id = crypto.randomUUID();
    const now = Date.now();
    const sessionTitle = title || `Session ${new Date().toLocaleString('zh-CN')}`;
    const normalizedWorkspaceId = workspaceId || null;

    db.prepare(
      'INSERT INTO sessions (id, workspace_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
    ).run(id, normalizedWorkspaceId, sessionTitle, now, now);

    return {
      id,
      workspaceId: normalizedWorkspaceId,
      title: sessionTitle,
      createdAt: now,
      updatedAt: now,
      contextJson: '{}',
    };
  });

  ipcMain.handle('session:list', async (_, workspaceId?: string) => {
    const db = getDb();
    let rows: SessionRow[];
    if (workspaceId) {
      rows = db.prepare('SELECT * FROM sessions WHERE workspace_id = ? ORDER BY updated_at DESC').all(workspaceId) as SessionRow[];
    } else {
      rows = db.prepare('SELECT * FROM sessions ORDER BY updated_at DESC').all() as SessionRow[];
    }
    return rows.map(mapSessionRow);
  });

  ipcMain.handle('session:get', async (_, id: string) => {
    const db = getDb();
    const row = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as SessionRow | undefined;
    if (!row) return null;
    return mapSessionRow(row);
  });

  ipcMain.handle('session:update', async (_, id: string, data: Partial<Session>) => {
    const db = getDb();
    const fields: string[] = [];
    const values: unknown[] = [];

    if (data.title !== undefined) { fields.push('title = ?'); values.push(data.title); }
    if (data.workspaceId !== undefined) { fields.push('workspace_id = ?'); values.push(data.workspaceId); }
    if (data.contextJson !== undefined) { fields.push('context_json = ?'); values.push(data.contextJson); }
    fields.push('updated_at = ?');
    values.push(Date.now());
    values.push(id);

    db.prepare(`UPDATE sessions SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  });

  ipcMain.handle('session:delete', async (_, id: string) => {
    const db = getDb();
    db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
  });

  ipcMain.handle('session:add-message', async (_, sessionId: string, message: Message) => {
    const db = getDb();
    db.prepare(
      'INSERT INTO messages (id, session_id, role, content, reasoning_content, tool_calls, tool_call_id, metadata, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      message.id,
      sessionId,
      message.role,
      message.content,
      message.reasoningContent || null,
      message.toolCalls || null,
      message.toolCallId || null,
      message.metadata || null,
      message.createdAt
    );

    // Update session updated_at
    db.prepare('UPDATE sessions SET updated_at = ? WHERE id = ?').run(Date.now(), sessionId);
  });

  ipcMain.handle('session:get-messages', async (_, sessionId: string) => {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM messages WHERE session_id = ? ORDER BY created_at ASC').all(sessionId) as MessageRow[];
    return rows.map(mapMessageRow);
  });
}
