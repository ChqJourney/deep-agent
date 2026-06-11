import fs from 'fs';
import path from 'path';
import { ipcMain } from 'electron';
import chokidar, { type FSWatcher } from 'chokidar';
import { getDb } from '../utils/db';
import { setWorkspaceRoot } from './ToolRegistry';
import type { FileNode, FileChangeEvent } from '../preload';

let watcher: FSWatcher | null = null;

function buildFileTree(dirPath: string, relativePath: string = ''): FileNode[] {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const nodes: FileNode[] = [];

  for (const entry of entries) {
    if (entry.name.startsWith('.') && entry.name !== '.deepignore') continue;

    const entryPath = path.join(relativePath, entry.name);
    const fullPath = path.join(dirPath, entry.name);

    if (entry.isDirectory()) {
      nodes.push({
        name: entry.name,
        path: entryPath,
        type: 'directory',
        children: buildFileTree(fullPath, entryPath),
      });
    } else {
      nodes.push({
        name: entry.name,
        path: entryPath,
        type: 'file',
      });
    }
  }

  return nodes.sort((a, b) => {
    if (a.type === b.type) return a.name.localeCompare(b.name);
    return a.type === 'directory' ? -1 : 1;
  });
}

export function registerWorkspaceIPC() {
  ipcMain.handle('workspace:open', async (_, rootPath: string) => {
    setWorkspaceRoot(rootPath);
    const db = getDb();
    const name = rootPath.split(/[\\/]/).pop() || 'Workspace';
    const now = Date.now();

    // Check if workspace with this root_path already exists
    const existing = db.prepare('SELECT * FROM workspaces WHERE root_path = ?').get(rootPath) as {
      id: string; name: string; root_path: string; created_at: number; updated_at: number;
    } | undefined;

    if (existing) {
      db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').run(now, existing.id);
      return {
        id: existing.id,
        name: existing.name,
        rootPath: existing.root_path,
        createdAt: existing.created_at,
        updatedAt: now,
      };
    }

    const id = crypto.randomUUID();
    db.prepare(
      'INSERT INTO workspaces (id, name, root_path, settings_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, name, rootPath, '{}', now, now);

    return { id, name, rootPath, createdAt: now, updatedAt: now };
  });

  ipcMain.handle('workspace:list', async () => {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM workspaces ORDER BY updated_at DESC').all() as Array<{
      id: string; name: string; root_path: string; created_at: number; updated_at: number;
    }>;
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      rootPath: r.root_path,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  });

  ipcMain.handle('workspace:get', async (_, id: string) => {
    const db = getDb();
    const row = db.prepare('SELECT * FROM workspaces WHERE id = ?').get(id) as {
      id: string; name: string; root_path: string; created_at: number; updated_at: number;
    } | undefined;
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      rootPath: row.root_path,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });

  ipcMain.handle('workspace:get-tree', async (_, rootPath: string) => {
    if (!fs.existsSync(rootPath)) return [];
    return buildFileTree(rootPath);
  });

  ipcMain.handle('workspace:read-file', async (_, filePath: string) => {
    if (!fs.existsSync(filePath)) throw new Error('File not found');
    return fs.promises.readFile(filePath, 'utf-8');
  });

  ipcMain.handle('workspace:write-file', async (_, filePath: string, content: string) => {
    await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
    await fs.promises.writeFile(filePath, content, 'utf-8');
  });

  ipcMain.handle('workspace:watch', async (event, rootPath: string) => {
    if (watcher) {
      await watcher.close();
    }
    watcher = chokidar.watch(rootPath, {
      ignored: /(^|[\/\\])\../,
      persistent: true,
      ignoreInitial: true,
    });

    watcher.on('all', (eventType: string, filePath: string) => {
      const changeEvent: FileChangeEvent = {
        type: eventType as FileChangeEvent['type'],
        path: path.relative(rootPath, filePath),
      };
      event.sender.send('workspace:file-change', changeEvent);
    });
  });

  ipcMain.handle('workspace:unwatch', async () => {
    setWorkspaceRoot(null);
    if (watcher) {
      await watcher.close();
      watcher = null;
    }
  });
}
