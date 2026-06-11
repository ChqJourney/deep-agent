import { create } from 'zustand';
import type { Session, Message } from '../../electron/preload';

interface SessionState {
  sessions: Session[];
  currentSession: Session | null;
  messages: Message[];
  isLoading: boolean;

  setSessions: (sessions: Session[]) => void;
  setCurrentSession: (session: Session | null) => void;
  setMessages: (messages: Message[]) => void;
  addMessage: (message: Message) => void;

  createSession: (workspaceId?: string | null) => Promise<void>;
  loadSession: (id: string) => Promise<void>;
  loadSessions: (workspaceId?: string) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;
  sendMessage: (content: string) => Promise<void>;
}

export const useSessionStore = create<SessionState>((set, get) => ({
  sessions: [],
  currentSession: null,
  messages: [],
  isLoading: false,

  setSessions: (sessions) => set({ sessions }),
  setCurrentSession: (session) => set({ currentSession: session }),
  setMessages: (messages) => set({ messages }),
  addMessage: (message) => set((state) => ({ messages: [...state.messages, message] })),

  createSession: async (workspaceId?: string | null) => {
    const session = await window.electronAPI.session.create(workspaceId || null, 'New Session');
    set((state) => ({
      sessions: [session, ...state.sessions],
      currentSession: session,
      messages: [],
    }));
  },

  loadSession: async (id: string) => {
    const session = await window.electronAPI.session.get(id);
    if (!session) return;

    const messages = await window.electronAPI.session.getMessages(id);
    set({ currentSession: session, messages });
  },

  loadSessions: async (workspaceId?: string) => {
    const sessions = await window.electronAPI.session.list(workspaceId);
    set({ sessions });
  },

  deleteSession: async (id: string) => {
    await window.electronAPI.session.delete(id);
    set((state) => ({
      sessions: state.sessions.filter((s) => s.id !== id),
      currentSession: state.currentSession?.id === id ? null : state.currentSession,
      messages: state.currentSession?.id === id ? [] : state.messages,
    }));
  },

  sendMessage: async (content: string) => {
    const { currentSession } = get();
    if (!currentSession) return;

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content,
      createdAt: Date.now(),
    };

    await window.electronAPI.session.addMessage(currentSession.id, userMessage);
    set((state) => ({ messages: [...state.messages, userMessage] }));
  },
}));
