import { ipcMain, BrowserWindow } from 'electron';
import { getDb } from '../utils/db';
import type { LoopDefinition, LoopExecutionEvent, LoopNode } from '../preload';

interface ExecutionContext {
  [key: string]: unknown;
}

function sendLoopEvent(window: BrowserWindow | null, event: LoopExecutionEvent) {
  if (window && !window.isDestroyed()) {
    window.webContents.send('loop:execution-event', event);
  }
}

function buildAdjacencyList(edges: LoopDefinition['edges']): Map<string, Array<{ target: string; label?: string }>> {
  const adj = new Map<string, Array<{ target: string; label?: string }>>();
  for (const edge of edges) {
    if (!adj.has(edge.source)) adj.set(edge.source, []);
    adj.get(edge.source)!.push({ target: edge.target, label: edge.label || edge.sourceHandle });
  }
  return adj;
}

async function executeNode(
  node: LoopNode,
  ctx: ExecutionContext,
  window: BrowserWindow | null
): Promise<unknown> {
  sendLoopEvent(window, { type: 'node_start', nodeId: node.id, message: `Executing ${node.type} node` });

  try {
    let result: unknown;

    switch (node.type) {
      case 'start':
        result = ctx;
        break;

      case 'variable': {
        const name = node.data.name as string;
        const value = node.data.value as string;
        // Simple template substitution
        result = value.replace(/\{\{(.*?)\}\}/g, (_, key) => {
          const keys = key.trim().split('.');
          let val: unknown = ctx;
          for (const k of keys) {
            val = (val as Record<string, unknown>)?.[k];
          }
          return String(val ?? '');
        });
        ctx[name] = result;
        break;
      }

      case 'ai': {
        // In a full implementation, this would call the AgentEngine
        // For now, simulate
        result = `[AI Response: ${node.data.model || 'deepseek-v4-flash'}]`;
        break;
      }

      case 'tool': {
        const toolName = node.data.toolName as string;
        // const args = (node.data.arguments as Record<string, unknown>) || {};
        // Would call ToolRegistry.executeTool
        result = `[Tool: ${toolName} executed]`;
        break;
      }

      case 'skill': {
        const skillId = node.data.skillId as string;
        result = `[Skill: ${skillId} activated]`;
        break;
      }

      case 'condition': {
        const expression = node.data.expression as string;
        // Safe evaluation - in production use a proper expression parser
        try {
          const fn = new Function('ctx', `with(ctx) { return ${expression}; }`);
          result = fn(ctx);
        } catch {
          result = false;
        }
        break;
      }

      case 'loop': {
        const loopType = node.data.loopType as string;
        const maxIterations = (node.data.maxIterations as number) || 10;
        const loopCondition = node.data.condition as string;
        result = { loopType, maxIterations, condition: loopCondition };
        break;
      }

      case 'end':
        result = node.data.output || ctx;
        break;

      default:
        result = null;
    }

    sendLoopEvent(window, { type: 'node_complete', nodeId: node.id, message: `Completed ${node.type}`, data: result });
    return result;
  } catch (error: any) {
    sendLoopEvent(window, { type: 'node_error', nodeId: node.id, message: error.message });
    throw error;
  }
}

export async function executeLoop(
  loop: LoopDefinition,
  initialContext: ExecutionContext,
  window: BrowserWindow | null
): Promise<ExecutionContext> {
  const ctx = { ...initialContext, ...loop.variables };
  const nodeMap = new Map(loop.nodes.map((n) => [n.id, n]));
  const adjList = buildAdjacencyList(loop.edges);

  const startNode = loop.nodes.find((n) => n.type === 'start');
  if (!startNode) {
    sendLoopEvent(window, { type: 'node_error', message: 'No start node found' });
    return ctx;
  }

  let current: LoopNode | null = startNode;
  const visited = new Set<string>();

  while (current && current.type !== 'end') {
    if (visited.has(current.id)) {
      // Prevent infinite loops in simple execution
      sendLoopEvent(window, { type: 'node_error', message: 'Loop detected in execution' });
      break;
    }
    visited.add(current.id);

    const result = await executeNode(current, ctx, window);
    ctx[current.id] = result;

    // Determine next node
    const neighbors: Array<{ target: string; label?: string }> = adjList.get(current.id) || [];

    let nextEdge: { target: string; label?: string } | undefined;
    if (current.type === 'condition') {
      const branch = result ? 'true' : 'false';
      nextEdge = neighbors.find((n) => n.label === branch) || neighbors[0];
    } else {
      nextEdge = neighbors[0];
    }
    current = nextEdge ? nodeMap.get(nextEdge.target) || null : null;
  }

  if (current?.type === 'end') {
    await executeNode(current, ctx, window);
  }

  sendLoopEvent(window, { type: 'done', message: 'Loop execution completed' });
  return ctx;
}

export function registerLoopIPC() {
  ipcMain.handle('loop:save', async (_, loop: LoopDefinition) => {
    const db = getDb();
    const now = Date.now();
    const exists = db.prepare('SELECT 1 FROM loops WHERE id = ?').get(loop.id);

    if (exists) {
      db.prepare(
        'UPDATE loops SET name = ?, description = ?, nodes_json = ?, edges_json = ?, variables_json = ?, updated_at = ? WHERE id = ?'
      ).run(loop.name, loop.description, JSON.stringify(loop.nodes), JSON.stringify(loop.edges), JSON.stringify(loop.variables), now, loop.id);
    } else {
      db.prepare(
        'INSERT INTO loops (id, name, description, nodes_json, edges_json, variables_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(loop.id, loop.name, loop.description, JSON.stringify(loop.nodes), JSON.stringify(loop.edges), JSON.stringify(loop.variables), now, now);
    }
  });

  ipcMain.handle('loop:list', async () => {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM loops ORDER BY updated_at DESC').all() as any[];
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      nodes: JSON.parse(row.nodes_json),
      edges: JSON.parse(row.edges_json),
      variables: JSON.parse(row.variables_json || '{}'),
    }));
  });

  ipcMain.handle('loop:get', async (_, id: string) => {
    const db = getDb();
    const row = db.prepare('SELECT * FROM loops WHERE id = ?').get(id) as any;
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      nodes: JSON.parse(row.nodes_json),
      edges: JSON.parse(row.edges_json),
      variables: JSON.parse(row.variables_json || '{}'),
    };
  });

  ipcMain.handle('loop:delete', async (_, id: string) => {
    const db = getDb();
    db.prepare('DELETE FROM loops WHERE id = ?').run(id);
  });

  ipcMain.handle('loop:execute', async (event, loopId: string, context: Record<string, unknown>) => {
    const db = getDb();
    const row = db.prepare('SELECT * FROM loops WHERE id = ?').get(loopId) as any;
    if (!row) return;

    const loop: LoopDefinition = {
      id: row.id,
      name: row.name,
      description: row.description,
      nodes: JSON.parse(row.nodes_json),
      edges: JSON.parse(row.edges_json),
      variables: JSON.parse(row.variables_json || '{}'),
    };

    const window = BrowserWindow.fromWebContents(event.sender);
    await executeLoop(loop, context, window);
  });
}
