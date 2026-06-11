import { create } from 'zustand';
import type { FileNode, Workspace } from '../../electron/preload';

interface WorkspaceState {
  workspaces: Workspace[];
  currentWorkspace: Workspace | null;
  fileTree: FileNode[];
  isLoading: boolean;
  setWorkspaces: (workspaces: Workspace[]) => void;
  setWorkspace: (workspace: Workspace | null) => void;
  setFileTree: (tree: FileNode[]) => void;
  loadWorkspaces: () => Promise<void>;
  openWorkspace: () => Promise<void>;
  refreshFileTree: () => Promise<void>;
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  workspaces: [],
  currentWorkspace: null,
  fileTree: [],
  isLoading: false,

  setWorkspaces: (workspaces) => set({ workspaces }),
  setWorkspace: (workspace) => set({ currentWorkspace: workspace }),
  setFileTree: (tree) => set({ fileTree: tree }),

  loadWorkspaces: async () => {
    const list = await window.electronAPI.workspace.list();
    set({ workspaces: list });
  },

  openWorkspace: async () => {
    const path = await window.electronAPI.openDirectory();
    if (!path) return;

    set({ isLoading: true });
    try {
      const workspace = await window.electronAPI.workspace.open(path);
      set({ currentWorkspace: workspace });

      const tree = await window.electronAPI.workspace.getTree(path);
      set({ fileTree: tree });

      await window.electronAPI.workspace.watch(path);

      // Refresh workspace list so the new one appears in sidebar
      const list = await window.electronAPI.workspace.list();
      set({ workspaces: list });
    } finally {
      set({ isLoading: false });
    }
  },

  refreshFileTree: async () => {
    const { currentWorkspace } = get();
    if (!currentWorkspace) return;
    const tree = await window.electronAPI.workspace.getTree(currentWorkspace.rootPath);
    set({ fileTree: tree });
  },
}));
