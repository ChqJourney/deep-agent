import { create } from 'zustand';
import type { ToolCallRequest, ToolDefinition } from '../../electron/preload';
import { useSettingsStore } from './settingsStore';

interface AgentState {
  isStreaming: boolean;
  streamContent: string;
  streamReasoning: string;
  currentToolCall: ToolCallRequest | null;
  error: string | null;

  setStreaming: (streaming: boolean) => void;
  appendStreamContent: (content: string) => void;
  clearStreamContent: () => void;
  appendStreamReasoning: (content: string) => void;
  clearStreamReasoning: () => void;
  setCurrentToolCall: (call: ToolCallRequest | null) => void;
  setError: (error: string | null) => void;

  sendMessage: (sessionId: string, messages: Array<{ role: string; content: string }>, tools?: ToolDefinition[]) => Promise<void>;
  approveTool: (approved: boolean) => Promise<void>;
  cancel: () => Promise<void>;
}

export const useAgentStore = create<AgentState>((set) => ({
  isStreaming: false,
  streamContent: '',
  streamReasoning: '',
  currentToolCall: null,
  error: null,

  setStreaming: (streaming) => set({ isStreaming: streaming }),
  appendStreamContent: (content) => set((state) => ({ streamContent: state.streamContent + content })),
  clearStreamContent: () => set({ streamContent: '' }),
  appendStreamReasoning: (content) => set((state) => ({ streamReasoning: state.streamReasoning + content })),
  clearStreamReasoning: () => set({ streamReasoning: '' }),
  setCurrentToolCall: (call) => set({ currentToolCall: call }),
  setError: (error) => set({ error }),

  sendMessage: async (sessionId, messages, tools) => {
    // Agent runtime settings are sourced from the persistent settings store.
    const { settings } = useSettingsStore.getState();
    set({ isStreaming: true, streamContent: '', streamReasoning: '', error: null });

    try {
      await window.electronAPI.agent.sendMessage({
        sessionId,
        messages,
        model: settings.model,
        temperature: settings.temperature,
        maxTokens: settings.maxTokens,
        tools,
        systemPrompt: settings.systemPrompt,
        thinking: settings.enableThinking ? { type: 'enabled' } : undefined,
        reasoningEffort: settings.enableThinking ? settings.reasoningEffort : undefined,
      });
    } catch (error: any) {
      set({ error: error.message, isStreaming: false });
    }
  },

  approveTool: async (approved) => {
    const { currentToolCall } = useAgentStore.getState();
    if (!currentToolCall) return;
    await window.electronAPI.agent.approveTool(currentToolCall.callId, approved);
    set({ currentToolCall: null });
  },

  cancel: async () => {
    await window.electronAPI.agent.cancel();
    set({ isStreaming: false, currentToolCall: null });
  },
}));
