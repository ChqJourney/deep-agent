import { ipcMain } from 'electron';
import { exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { isDangerousCommand, resolveWorkspacePath } from '../utils/security';
import type { ToolDefinition, ToolResult } from '../preload';

const execAsync = promisify(exec);

const tools: ToolDefinition[] = [
  {
    name: 'shell_exec',
    description: 'Execute shell command. On Windows uses cmd/powershell, on macOS/Linux uses bash.',
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'Command to execute' },
        cwd: { type: 'string', description: 'Working directory (defaults to workspace root)' },
        timeout: { type: 'number', description: 'Timeout in ms (default 30000)' },
      },
      required: ['command'],
    },
  },
  {
    name: 'python_exec',
    description: 'Execute Python code',
    parameters: {
      type: 'object',
      properties: {
        code: { type: 'string', description: 'Python code to execute' },
      },
      required: ['code'],
    },
  },
  {
    name: 'node_exec',
    description: 'Execute Node.js code',
    parameters: {
      type: 'object',
      properties: {
        code: { type: 'string', description: 'Node.js code to execute' },
      },
      required: ['code'],
    },
  },
  {
    name: 'file_read',
    description: 'Read file content',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path from workspace root' },
      },
      required: ['path'],
    },
  },
  {
    name: 'file_write',
    description: 'Write or overwrite a file',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path from workspace root' },
        content: { type: 'string', description: 'File content' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'file_list',
    description: 'List files in a directory',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Directory path (relative to workspace root, empty for root)' },
      },
      required: ['path'],
    },
  },
  {
    name: 'line_read',
    description: 'Read specific lines from a file',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path from workspace root' },
        startLine: { type: 'number', description: 'Start line number (1-based)' },
        endLine: { type: 'number', description: 'End line number (inclusive)' },
      },
      required: ['path', 'startLine'],
    },
  },
  {
    name: 'line_edit',
    description: 'Edit specific lines in a file',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path from workspace root' },
        startLine: { type: 'number', description: 'Start line number (1-based)' },
        endLine: { type: 'number', description: 'End line number (inclusive)' },
        newContent: { type: 'string', description: 'New content to replace the lines' },
      },
      required: ['path', 'startLine', 'endLine', 'newContent'],
    },
  },
  {
    name: 'web_fetch',
    description: 'Fetch content from a URL',
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'URL to fetch' },
        method: { type: 'string', enum: ['GET', 'POST'], default: 'GET' },
        headers: { type: 'object', description: 'HTTP headers' },
        body: { type: 'string', description: 'Request body for POST' },
      },
      required: ['url'],
    },
  },
];

let workspaceRoot: string | null = null;

export function setWorkspaceRoot(root: string | null) {
  workspaceRoot = root;
}

async function executeShell(command: string, cwd?: string, timeout = 30000): Promise<ToolResult> {
  if (isDangerousCommand(command)) {
    return { success: false, output: '', error: 'Dangerous command blocked by security policy' };
  }

  try {
    const execCwd = cwd || workspaceRoot || process.cwd();
    const shell = process.platform === 'win32' ? 'powershell.exe' : '/bin/bash';
    const { stdout, stderr } = await execAsync(command, {
      cwd: execCwd,
      timeout,
      shell,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
    });
    return { success: true, output: stdout || stderr };
  } catch (error: any) {
    return { success: false, output: error.stdout || '', error: error.stderr || error.message };
  }
}

async function executePython(code: string): Promise<ToolResult> {
  const tempDir = os.tmpdir();
  const tempFile = path.join(tempDir, `deep_agent_${Date.now()}.py`);

  try {
    await fs.promises.writeFile(tempFile, code, 'utf-8');
    const { stdout, stderr } = await execAsync(`python "${tempFile}"`, { timeout: 30000 });
    return { success: !stderr, output: stdout || stderr };
  } catch (error: any) {
    return { success: false, output: error.stdout || '', error: error.stderr || error.message };
  } finally {
    try { await fs.promises.unlink(tempFile); } catch { /* ignore */ }
  }
}

async function executeNode(code: string): Promise<ToolResult> {
  const tempDir = os.tmpdir();
  const tempFile = path.join(tempDir, `deep_agent_${Date.now()}.js`);

  try {
    await fs.promises.writeFile(tempFile, code, 'utf-8');
    const { stdout, stderr } = await execAsync(`node "${tempFile}"`, { timeout: 30000 });
    return { success: !stderr, output: stdout || stderr };
  } catch (error: any) {
    return { success: false, output: error.stdout || '', error: error.stderr || error.message };
  } finally {
    try { await fs.promises.unlink(tempFile); } catch { /* ignore */ }
  }
}

async function readFile(filePath: string): Promise<ToolResult> {
  if (!workspaceRoot) return { success: false, output: '', error: 'No workspace open' };
  try {
    const resolved = resolveWorkspacePath(filePath, workspaceRoot);
    const content = await fs.promises.readFile(resolved, 'utf-8');
    return { success: true, output: content };
  } catch (error: any) {
    return { success: false, output: '', error: error.message };
  }
}

async function writeFile(filePath: string, content: string): Promise<ToolResult> {
  if (!workspaceRoot) return { success: false, output: '', error: 'No workspace open' };
  try {
    const resolved = resolveWorkspacePath(filePath, workspaceRoot);
    await fs.promises.mkdir(path.dirname(resolved), { recursive: true });
    await fs.promises.writeFile(resolved, content, 'utf-8');
    return { success: true, output: `File written: ${filePath}` };
  } catch (error: any) {
    return { success: false, output: '', error: error.message };
  }
}

async function listFiles(dirPath: string): Promise<ToolResult> {
  if (!workspaceRoot) return { success: false, output: '', error: 'No workspace open' };
  try {
    const resolved = resolveWorkspacePath(dirPath || '.', workspaceRoot);
    const entries = await fs.promises.readdir(resolved, { withFileTypes: true });
    const lines = entries.map((e) => `${e.isDirectory() ? '[D]' : '[F]'} ${e.name}`);
    return { success: true, output: lines.join('\n') };
  } catch (error: any) {
    return { success: false, output: '', error: error.message };
  }
}

async function readLines(filePath: string, startLine: number, endLine?: number): Promise<ToolResult> {
  if (!workspaceRoot) return { success: false, output: '', error: 'No workspace open' };
  try {
    const resolved = resolveWorkspacePath(filePath, workspaceRoot);
    const content = await fs.promises.readFile(resolved, 'utf-8');
    const lines = content.split('\n');
    const start = Math.max(0, startLine - 1);
    const end = endLine ? Math.min(lines.length, endLine) : start + 50;
    const selected = lines.slice(start, end);
    return { success: true, output: selected.join('\n') };
  } catch (error: any) {
    return { success: false, output: '', error: error.message };
  }
}

async function editLines(filePath: string, startLine: number, endLine: number, newContent: string): Promise<ToolResult> {
  if (!workspaceRoot) return { success: false, output: '', error: 'No workspace open' };
  try {
    const resolved = resolveWorkspacePath(filePath, workspaceRoot);
    const content = await fs.promises.readFile(resolved, 'utf-8');
    const lines = content.split('\n');
    const start = Math.max(0, startLine - 1);
    const end = Math.min(lines.length, endLine);
    lines.splice(start, end - start, newContent);
    await fs.promises.writeFile(resolved, lines.join('\n'), 'utf-8');
    return { success: true, output: `Lines ${startLine}-${endLine} updated in ${filePath}` };
  } catch (error: any) {
    return { success: false, output: '', error: error.message };
  }
}

async function webFetch(url: string, method = 'GET', headers?: Record<string, string>, body?: string): Promise<ToolResult> {
  try {
    const response = await fetch(url, {
      method,
      headers: { 'User-Agent': 'Deep-Agent/1.0', ...headers },
      body: method === 'POST' ? body : undefined,
    });

    const contentType = response.headers.get('content-type') || '';
    let output: string;

    if (contentType.includes('application/json')) {
      const json = await response.json();
      output = JSON.stringify(json, null, 2);
    } else {
      output = await response.text();
    }

    return { success: response.ok, output };
  } catch (error: any) {
    return { success: false, output: '', error: error.message };
  }
}

export async function executeTool(name: string, args: Record<string, unknown>): Promise<ToolResult> {
  switch (name) {
    case 'shell_exec':
      return executeShell(args.command as string, args.cwd as string, (args.timeout as number) || 30000);
    case 'python_exec':
      return executePython(args.code as string);
    case 'node_exec':
      return executeNode(args.code as string);
    case 'file_read':
      return readFile(args.path as string);
    case 'file_write':
      return writeFile(args.path as string, args.content as string);
    case 'file_list':
      return listFiles(args.path as string);
    case 'line_read':
      return readLines(args.path as string, args.startLine as number, args.endLine as number);
    case 'line_edit':
      return editLines(args.path as string, args.startLine as number, args.endLine as number, args.newContent as string);
    case 'web_fetch':
      return webFetch(args.url as string, args.method as string, args.headers as Record<string, string>, args.body as string);
    default:
      return { success: false, output: '', error: `Unknown tool: ${name}` };
  }
}

export function registerToolsIPC() {
  ipcMain.handle('tools:list', async () => tools);
  ipcMain.handle('tools:execute', async (_, name: string, args: Record<string, unknown>) => {
    return executeTool(name, args);
  });
}
