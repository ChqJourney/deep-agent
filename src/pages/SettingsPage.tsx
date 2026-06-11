import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Key, Shield, Workflow, Wand2, Keyboard, Info, Eye, EyeOff, Palette, Sun, Moon, Monitor } from 'lucide-react';
import { useSettingsStore, type AppSettings } from '../stores/settingsStore';
import { cn } from '../lib/utils';


type TabId = 'general' | 'appearance' | 'approval' | 'skills' | 'loop' | 'shortcuts' | 'about';

interface AppVersions {
  app: string;
  electron: string;
  node: string;
  chrome: string;
}

const tabs = [
  { id: 'general' as TabId, label: 'General', icon: Key },
  { id: 'appearance' as TabId, label: 'Appearance', icon: Palette },
  { id: 'approval' as TabId, label: 'Approval', icon: Shield },
  { id: 'skills' as TabId, label: 'Skills', icon: Wand2 },
  { id: 'loop' as TabId, label: 'Loop Builder', icon: Workflow },
  { id: 'shortcuts' as TabId, label: 'Shortcuts', icon: Keyboard },
  { id: 'about' as TabId, label: 'About', icon: Info },
];

export default function SettingsPage() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<TabId>('general');
  const { settings, setSetting } = useSettingsStore();
  const [showApiKey, setShowApiKey] = useState(false);
  const [versions, setVersions] = useState<AppVersions>({ app: '', electron: '', node: '', chrome: '' });

  useEffect(() => {
    window.electronAPI.getVersions().then(setVersions).catch(() => {});
  }, []);

  return (
    <div className="h-screen flex flex-col bg-background pt-8">
      {/* Header */}
      <div className="h-12 flex items-center px-4 border-b border-border">
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <h1 className="ml-4 text-sm font-semibold">Settings</h1>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <div className="w-48 border-r border-border py-2">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'w-full flex items-center gap-2.5 px-3 py-2 text-sm transition-colors',
                activeTab === tab.id
                  ? 'bg-primary/10 text-primary font-medium'
                  : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
              )}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === 'appearance' && (
            <div className="max-w-xl space-y-6">
              <div>
                <h2 className="text-lg font-semibold mb-1">Appearance</h2>
                <p className="text-sm text-muted-foreground">Customize the look and feel of Deep Agent.</p>
              </div>

              <div className="space-y-6">
                {/* Theme */}
                <div>
                  <label className="block text-sm font-medium mb-3">Theme</label>
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { value: 'light' as const, label: 'Light', icon: Sun },
                      { value: 'dark' as const, label: 'Dark', icon: Moon },
                      { value: 'system' as const, label: 'System', icon: Monitor },
                    ].map((option) => (
                      <button
                        key={option.value}
                        onClick={() => setSetting('theme', option.value)}
                        className={cn(
                          'flex flex-col items-center gap-2 p-4 rounded-lg border text-sm transition-all',
                          settings.theme === option.value
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border bg-card/50 text-muted-foreground hover:bg-accent/50 hover:text-foreground'
                        )}
                      >
                        <option.icon className="w-5 h-5" />
                        <span>{option.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Font Size */}
                <div>
                  <label className="block text-sm font-medium mb-1.5">
                    Font Size ({settings.fontSize}px)
                  </label>
                  <input
                    type="range"
                    min="12"
                    max="20"
                    step="1"
                    value={settings.fontSize}
                    onChange={(e) => setSetting('fontSize', parseInt(e.target.value))}
                    className="w-full"
                  />
                  <div className="flex justify-between text-xs text-muted-foreground mt-1">
                    <span>Small (12px)</span>
                    <span>Default (14px)</span>
                    <span>Large (20px)</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    Adjusts the base font size across the entire application.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'general' && (
            <div className="max-w-xl space-y-6">
              <div>
                <h2 className="text-lg font-semibold mb-1">General</h2>
                <p className="text-sm text-muted-foreground">Configure your DeepSeek API and default preferences.</p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1.5">DeepSeek API Key</label>
                  <div className="relative">
                    <input
                      type={showApiKey ? 'text' : 'password'}
                      value={settings.deepseekApiKey}
                      onChange={(e) => setSetting('deepseekApiKey', e.target.value)}
                      placeholder="sk-..."
                      className="w-full bg-background border border-border rounded-md px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                    <button
                      onClick={() => setShowApiKey(!showApiKey)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Your API key is stored locally and never sent to any server except DeepSeek.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1.5">Default Model</label>
                  <select
                    value={settings.model}
                    onChange={(e) => setSetting('model', e.target.value)}
                    className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="deepseek-v4-flash">DeepSeek V4 Flash</option>
                    <option value="deepseek-v4-pro">DeepSeek V4 Pro</option>
                  </select>
                  <p className="text-xs text-muted-foreground mt-1">
                    deepseek-chat / deepseek-reasoner are deprecated on 2026/07/24.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <input
                    id="enable-thinking"
                    type="checkbox"
                    checked={settings.enableThinking}
                    onChange={(e) => setSetting('enableThinking', e.target.checked)}
                    className="rounded border-border"
                  />
                  <label htmlFor="enable-thinking" className="text-sm font-medium cursor-pointer">
                    Enable Thinking Mode
                  </label>
                </div>

                {settings.enableThinking && (
                  <div>
                    <label className="block text-sm font-medium mb-1.5">Reasoning Effort</label>
                    <select
                      value={settings.reasoningEffort}
                      onChange={(e) => setSetting('reasoningEffort', e.target.value as AppSettings['reasoningEffort'])}
                      className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                    >
                      <option value="high">High - Deeper reasoning</option>
                      <option value="max">Max - Maximum depth</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium mb-1.5">Temperature ({settings.temperature})</label>
                  <input
                    type="range"
                    min="0"
                    max="2"
                    step="0.1"
                    value={settings.temperature}
                    onChange={(e) => setSetting('temperature', parseFloat(e.target.value))}
                    className="w-full"
                  />
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Precise (0)</span>
                    <span>Creative (2)</span>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1.5">Max Tokens</label>
                  <input
                    type="number"
                    value={settings.maxTokens}
                    onChange={(e) => setSetting('maxTokens', parseInt(e.target.value))}
                    min="256"
                    max="8192"
                    className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'approval' && (
            <div className="max-w-xl space-y-6">
              <div>
                <h2 className="text-lg font-semibold mb-1">Approval Settings</h2>
                <p className="text-sm text-muted-foreground">Control how tool executions are approved.</p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1.5">Approval Mode</label>
                  <select
                    value={settings.approvalMode}
                    onChange={(e) => setSetting('approvalMode', e.target.value as AppSettings['approvalMode'])}
                    className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="manual">Ask Every Time</option>
                    <option value="smart">Smart Approve</option>
                    <option value="auto">Free to Go</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1.5">Auto-approve Tools</label>
                  <div className="space-y-2">
                    {['file_read', 'line_read', 'web_fetch', 'file_list'].map((tool) => (
                      <label key={tool} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={settings.autoApproveTools.includes(tool)}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...settings.autoApproveTools, tool]
                              : settings.autoApproveTools.filter((t) => t !== tool);
                            setSetting('autoApproveTools', next);
                          }}
                          className="rounded border-border"
                        />
                        {tool}
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1.5">Command Blacklist</label>
                  <textarea
                    value={settings.commandBlacklist.join('\n')}
                    onChange={(e) => setSetting('commandBlacklist', e.target.value.split('\n').filter(Boolean))}
                    rows={4}
                    placeholder="One command pattern per line"
                    className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'skills' && (
            <div className="max-w-xl space-y-6">
              <div>
                <h2 className="text-lg font-semibold mb-1">Skills</h2>
                <p className="text-sm text-muted-foreground">Manage your agent skills.</p>
              </div>
              <button
                onClick={() => navigate('/skills')}
                className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm hover:bg-primary/90 transition-colors"
              >
                Open Skill Manager
              </button>
            </div>
          )}

          {activeTab === 'loop' && (
            <div className="max-w-xl space-y-6">
              <div>
                <h2 className="text-lg font-semibold mb-1">Loop Builder</h2>
                <p className="text-sm text-muted-foreground">Create custom agent workflows with drag-and-drop.</p>
              </div>
              <button
                onClick={() => navigate('/loop-editor')}
                className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm hover:bg-primary/90 transition-colors"
              >
                Open Loop Builder
              </button>
            </div>
          )}

          {activeTab === 'shortcuts' && (
            <div className="max-w-xl space-y-6">
              <div>
                <h2 className="text-lg font-semibold mb-1">Keyboard Shortcuts</h2>
                <p className="text-sm text-muted-foreground">Available keyboard shortcuts.</p>
              </div>
              <div className="space-y-2">
                {[
                  { key: 'Enter', desc: 'Send message' },
                  { key: 'Shift + Enter', desc: 'New line in composer' },
                  { key: 'Ctrl/Cmd + N', desc: 'New session' },
                  { key: 'Ctrl/Cmd + ,', desc: 'Open settings' },
                ].map((item) => (
                  <div key={item.key} className="flex items-center justify-between py-2 border-b border-border">
                    <span className="text-sm">{item.desc}</span>
                    <kbd className="px-2 py-0.5 bg-muted rounded text-xs font-mono">{item.key}</kbd>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'about' && (
            <div className="max-w-xl space-y-6">
              <div>
                <h2 className="text-lg font-semibold mb-1">About Deep Agent</h2>
                <p className="text-sm text-muted-foreground">Desktop AI Agent powered by DeepSeek.</p>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between py-2 border-b border-border">
                  <span className="text-muted-foreground">Version</span>
                  <span>{versions.app || '0.1.0'}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-border">
                  <span className="text-muted-foreground">Electron</span>
                  <span>{versions.electron || '-'}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-border">
                  <span className="text-muted-foreground">Chrome</span>
                  <span>{versions.chrome || '-'}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-border">
                  <span className="text-muted-foreground">Node.js</span>
                  <span>{versions.node || '-'}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
