import { useEffect } from 'react';
import { HashRouter, Routes, Route } from 'react-router-dom';
import { useSettingsStore } from './stores/settingsStore';
import WindowDragArea from './components/layout/WindowDragArea';
import ChatPage from './pages/ChatPage';
import SettingsPage from './pages/SettingsPage';
import LoopEditorPage from './pages/LoopEditorPage';
import SkillManagerPage from './pages/SkillManagerPage';

function App() {
  const loadSettings = useSettingsStore((s) => s.loadSettings);
  const applyAppearance = useSettingsStore((s) => s.applyAppearance);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  // Re-apply appearance when system color scheme changes
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => applyAppearance();
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [applyAppearance]);

  return (
    <HashRouter>
      <WindowDragArea />
      <Routes>
        <Route path="/" element={<ChatPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/loop-editor" element={<LoopEditorPage />} />
        <Route path="/skills" element={<SkillManagerPage />} />
      </Routes>
    </HashRouter>
  );
}

export default App;
