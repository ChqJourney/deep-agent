import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron';
import path from 'path';
import { registerWorkspaceIPC } from './services/WorkspaceManager';
import { registerSessionIPC } from './services/SessionStore';
import { registerAgentIPC } from './services/AgentEngine';
import { registerToolsIPC } from './services/ToolRegistry';
import { registerSkillsIPC } from './services/SkillManager';
import { registerLoopIPC } from './services/LoopEngine';
import { registerSettingsIPC } from './ipc/settings';
import { closeDb } from './utils/db';

// In native ESM, __dirname is not defined. Node 20+ provides import.meta.dirname,
// which esbuild preserves in the bundled output.
const __dirname = import.meta.dirname;

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  const preloadPath = path.join(__dirname, 'preload.mjs');
  console.log('[Main] __dirname:', __dirname);
  console.log('[Main] preload path:', preloadPath);
  console.log('[Main] VITE_DEV_SERVER_URL:', process.env.VITE_DEV_SERVER_URL);

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      // Sandboxing must be disabled for preload scripts that need Node APIs
      // (e.g. chokidar, better-sqlite3). ESM preload scripts require either
      // unsandboxed + context-isolated or non-context-isolated contexts.
      sandbox: false,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription) => {
    console.error('[Main] did-fail-load', errorCode, errorDescription);
  });

  mainWindow.webContents.on('preload-error', (_event, preloadPath, error) => {
    console.error('[Main] preload-error', preloadPath, error);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  closeDb();
});

// Register all IPC handlers
ipcMain.handle('app:get-version', () => app.getVersion());
ipcMain.handle('app:get-versions', () => ({
  app: app.getVersion(),
  electron: process.versions.electron,
  node: process.versions.node,
  chrome: process.versions.chrome,
}));

ipcMain.handle('dialog:open-directory', async () => {
  const result = await dialog.showOpenDialog({
    properties: ['openDirectory'],
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('shell:open-external', async (_, url: string) => {
  await shell.openExternal(url);
});

registerWorkspaceIPC();
registerSessionIPC();
registerAgentIPC();
registerToolsIPC();
registerSkillsIPC();
registerLoopIPC();
registerSettingsIPC();
