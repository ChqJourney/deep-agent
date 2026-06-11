import { contextBridge, ipcRenderer } from 'electron';

export interface IElectronAPI {
  getVersion: () => Promise<string>;
  getVersions: () => Promise<{ app: string; electron: string; node: string; chrome: string }>;
  openDirectory: () => Promise<string | null>;
  openExternal: (url: string) => Promise<void>;

  // Workspace
  workspace: {
    open: (rootPath: string) => Promise<Workspace>;
    list: () => Promise<Workspace[]>;
    get: (id: string) => Promise<Workspace | null>;
    getTree: (rootPath: string) => Promise<FileNode[]>;
    readFile: (filePath: string) => Promise<string>;
    writeFile: (filePath: string, content: string) => Promise<void>;
    watch: (rootPath: string) => Promise<void>;
    unwatch: () => Promise<void>;
    onFileChange: (callback: (event: FileChangeEvent) => void) => () => void;
  };

  // Session
  session: {
    create: (workspaceId: string | null, title?: string) => Promise<Session>;
    list: (workspaceId?: string) => Promise<Session[]>;
    get: (id: string) => Promise<Session | null>;
    update: (id: string, data: Partial<Session>) => Promise<void>;
    delete: (id: string) => Promise<void>;
    addMessage: (sessionId: string, message: Message) => Promise<void>;
    getMessages: (sessionId: string) => Promise<Message[]>;
  };

  // Agent
  agent: {
    sendMessage: (config: AgentRequest) => Promise<void>;
    onStream: (callback: (chunk: StreamChunk) => void) => () => void;
    onToolCall: (callback: (call: ToolCallRequest) => void) => () => void;
    onSessionRenamed: (callback: (event: { sessionId: string; title: string }) => void) => () => void;
    approveTool: (callId: string, approved: boolean) => Promise<void>;
    cancel: () => Promise<void>;
  };

  // Tools
  tools: {
    execute: (name: string, args: Record<string, unknown>) => Promise<ToolResult>;
    list: () => Promise<ToolDefinition[]>;
  };

  // Skills
  skills: {
    list: () => Promise<Skill[]>;
    load: (path: string) => Promise<Skill>;
    import: () => Promise<Skill | null>;
  };

  // Loop
  loop: {
    save: (loop: LoopDefinition) => Promise<void>;
    list: () => Promise<LoopDefinition[]>;
    get: (id: string) => Promise<LoopDefinition | null>;
    delete: (id: string) => Promise<void>;
    execute: (loopId: string, context: Record<string, unknown>) => Promise<void>;
    onExecutionEvent: (callback: (event: LoopExecutionEvent) => void) => () => void;
  };

  // Settings
  settings: {
    get: (key: string) => Promise<unknown>;
    set: (key: string, value: unknown) => Promise<void>;
    getAll: () => Promise<Record<string, unknown>>;
  };
}

// Type definitions for IPC
export interface FileNode {
  name: string;
  path: string;
  type: 'file' | 'directory';
  children?: FileNode[];
}

export interface FileChangeEvent {
  type: 'add' | 'change' | 'unlink' | 'addDir' | 'unlinkDir';
  path: string;
}

export interface Workspace {
  id: string;
  name: string;
  rootPath: string;
  createdAt: number;
  updatedAt: number;
}

export interface Session {
  id: string;
  workspaceId: string | null;
  title: string;
  createdAt: number;
  updatedAt: number;
  contextJson: string;
}

export interface Message {
  id: string;
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  reasoningContent?: string;
  toolCalls?: string;
  toolCallId?: string;
  metadata?: string;
  createdAt: number;
}

export interface AgentRequest {
  sessionId: string;
  messages: Array<{ role: string; content: string }>;
  model: string;
  temperature: number;
  maxTokens: number;
  tools?: ToolDefinition[];
  systemPrompt?: string;
  thinking?: { type: 'enabled' } | { type: 'disabled' };
  reasoningEffort?: 'high' | 'max';
}

export interface StreamChunk {
  type: 'content' | 'reasoning' | 'tool_call' | 'done' | 'error';
  data: string;
  reasoningContent?: string;
  toolCall?: ToolCall;
}

export interface ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface ToolCallRequest {
  callId: string;
  name: string;
  arguments: Record<string, unknown>;
  autoApproved?: boolean;
}

export interface ToolResult {
  success: boolean;
  output: string;
  error?: string;
}

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export interface Skill {
  id: string;
  name: string;
  version: string;
  description: string;
  tools: string[];
  model?: string;
  temperature?: number;
  content: string;
  resources: Record<string, string>;
  path?: string;
  isBuiltin?: boolean;
}

export interface LoopDefinition {
  id: string;
  name: string;
  description: string;
  nodes: LoopNode[];
  edges: LoopEdge[];
  variables: Record<string, unknown>;
}

export interface LoopNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: Record<string, unknown>;
}

export interface LoopEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  label?: string;
}

export interface LoopExecutionEvent {
  type: 'node_start' | 'node_complete' | 'node_error' | 'log' | 'done';
  nodeId?: string;
  message: string;
  data?: unknown;
}

const api: IElectronAPI = {
  getVersion: () => ipcRenderer.invoke('app:get-version'),
  getVersions: () => ipcRenderer.invoke('app:get-versions'),
  openDirectory: () => ipcRenderer.invoke('dialog:open-directory'),
  openExternal: (url: string) => ipcRenderer.invoke('shell:open-external', url),

  workspace: {
    open: (rootPath: string) => ipcRenderer.invoke('workspace:open', rootPath),
    list: () => ipcRenderer.invoke('workspace:list'),
    get: (id: string) => ipcRenderer.invoke('workspace:get', id),
    getTree: (rootPath: string) => ipcRenderer.invoke('workspace:get-tree', rootPath),
    readFile: (filePath: string) => ipcRenderer.invoke('workspace:read-file', filePath),
    writeFile: (filePath: string, content: string) => ipcRenderer.invoke('workspace:write-file', filePath, content),
    watch: (rootPath: string) => ipcRenderer.invoke('workspace:watch', rootPath),
    unwatch: () => ipcRenderer.invoke('workspace:unwatch'),
    onFileChange: (callback) => {
      const handler = (_: unknown, event: FileChangeEvent) => callback(event);
      ipcRenderer.on('workspace:file-change', handler);
      return () => ipcRenderer.removeListener('workspace:file-change', handler);
    },
  },

  session: {
    create: (workspaceId: string | null, title?: string) => ipcRenderer.invoke('session:create', workspaceId, title),
    list: (workspaceId?: string) => ipcRenderer.invoke('session:list', workspaceId),
    get: (id: string) => ipcRenderer.invoke('session:get', id),
    update: (id: string, data: Partial<Session>) => ipcRenderer.invoke('session:update', id, data),
    delete: (id: string) => ipcRenderer.invoke('session:delete', id),
    addMessage: (sessionId: string, message: Message) => ipcRenderer.invoke('session:add-message', sessionId, message),
    getMessages: (sessionId: string) => ipcRenderer.invoke('session:get-messages', sessionId),
  },

  agent: {
    sendMessage: (config: AgentRequest) => ipcRenderer.invoke('agent:send-message', config),
    onStream: (callback) => {
      const handler = (_: unknown, chunk: StreamChunk) => callback(chunk);
      ipcRenderer.on('agent:stream', handler);
      return () => ipcRenderer.removeListener('agent:stream', handler);
    },
    onToolCall: (callback) => {
      const handler = (_: unknown, call: ToolCallRequest) => callback(call);
      ipcRenderer.on('agent:tool-call', handler);
      return () => ipcRenderer.removeListener('agent:tool-call', handler);
    },
    onSessionRenamed: (callback) => {
      const handler = (_: unknown, event: { sessionId: string; title: string }) => callback(event);
      ipcRenderer.on('agent:session-renamed', handler);
      return () => ipcRenderer.removeListener('agent:session-renamed', handler);
    },
    approveTool: (callId: string, approved: boolean) => ipcRenderer.invoke('agent:approve-tool', callId, approved),
    cancel: () => ipcRenderer.invoke('agent:cancel'),
  },

  tools: {
    execute: (name: string, args: Record<string, unknown>) => ipcRenderer.invoke('tools:execute', name, args),
    list: () => ipcRenderer.invoke('tools:list'),
  },

  skills: {
    list: () => ipcRenderer.invoke('skills:list'),
    load: (path: string) => ipcRenderer.invoke('skills:load', path),
    import: () => ipcRenderer.invoke('skills:import'),
  },

  loop: {
    save: (loop: LoopDefinition) => ipcRenderer.invoke('loop:save', loop),
    list: () => ipcRenderer.invoke('loop:list'),
    get: (id: string) => ipcRenderer.invoke('loop:get', id),
    delete: (id: string) => ipcRenderer.invoke('loop:delete', id),
    execute: (loopId: string, context: Record<string, unknown>) => ipcRenderer.invoke('loop:execute', loopId, context),
    onExecutionEvent: (callback) => {
      const handler = (_: unknown, event: LoopExecutionEvent) => callback(event);
      ipcRenderer.on('loop:execution-event', handler);
      return () => ipcRenderer.removeListener('loop:execution-event', handler);
    },
  },

  settings: {
    get: (key: string) => ipcRenderer.invoke('settings:get', key),
    set: (key: string, value: unknown) => ipcRenderer.invoke('settings:set', key, value),
    getAll: () => ipcRenderer.invoke('settings:get-all'),
  },
};

contextBridge.exposeInMainWorld('electronAPI', api);

export type ElectronAPI = typeof api;
