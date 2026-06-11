import { create } from 'zustand';

export interface AppSettings {
  deepseekApiKey: string;
  theme: 'dark' | 'light' | 'system';
  fontSize: number;
  language: string;
  autoApproveTools: string[];
  commandBlacklist: string[];
  model: string;
  temperature: number;
  maxTokens: number;
  approvalMode: 'manual' | 'smart' | 'auto';
  systemPrompt: string;
  enableThinking: boolean;
  reasoningEffort: 'high' | 'max';
}

interface SettingsState {
  settings: AppSettings;
  isLoaded: boolean;

  loadSettings: () => Promise<void>;
  setSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => Promise<void>;
  applyAppearance: () => void;
}

const defaultSettings: AppSettings = {
  deepseekApiKey: '',
  theme: 'system',
  fontSize: 14,
  language: 'zh-CN',
  autoApproveTools: ['file_read', 'line_read', 'web_fetch', 'file_list'],
  commandBlacklist: ['rm -rf /', 'format', 'mkfs'],
  model: 'deepseek-v4-flash',
  temperature: 0.7,
  maxTokens: 4096,
  approvalMode: 'smart',
  systemPrompt: 'You are a helpful AI assistant. You can use tools to help the user.',
  enableThinking: false,
  reasoningEffort: 'high',
};

function getSystemTheme(): 'dark' | 'light' {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme(theme: AppSettings['theme']) {
  const root = document.documentElement;
  const effective = theme === 'system' ? getSystemTheme() : theme;
  if (effective === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

function applyFontSize(size: number) {
  document.documentElement.style.fontSize = `${size}px`;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: { ...defaultSettings },
  isLoaded: false,

  loadSettings: async () => {
    try {
      const all = await window.electronAPI.settings.getAll();
      const merged = { ...defaultSettings, ...(all as Partial<AppSettings>) };
      set({
        settings: merged,
        isLoaded: true,
      });
      applyTheme(merged.theme);
      applyFontSize(merged.fontSize);
    } catch {
      set({ isLoaded: true });
    }
  },

  setSetting: async (key, value) => {
    await window.electronAPI.settings.set(key, value);
    set((state) => ({
      settings: { ...state.settings, [key]: value },
    }));
    if (key === 'theme') applyTheme(value as AppSettings['theme']);
    if (key === 'fontSize') applyFontSize(value as number);
  },

  applyAppearance: () => {
    const { settings } = get();
    applyTheme(settings.theme);
    applyFontSize(settings.fontSize);
  },
}));
