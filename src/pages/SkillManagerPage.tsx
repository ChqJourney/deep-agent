import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Wand2, FileCode, Upload, Eye } from 'lucide-react';
import type { Skill } from '../../electron/preload';
import { cn } from '../lib/utils';

export default function SkillManagerPage() {
  const navigate = useNavigate();
  const [skills, setSkills] = useState<Skill[]>([]);
  const [selectedSkill, setSelectedSkill] = useState<Skill | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadSkills();
  }, []);

  const loadSkills = async () => {
    setIsLoading(true);
    try {
      const list = await window.electronAPI.skills.list();
      setSkills(list);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="h-screen flex flex-col bg-background pt-8">
      {/* Header */}
      <div className="h-12 flex items-center px-4 border-b border-border gap-4">
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <h1 className="text-sm font-semibold">Skill Manager</h1>
        <div className="flex-1" />
        <button
          onClick={() => {}}
          className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-primary text-primary-foreground rounded hover:bg-primary/90 transition-colors"
        >
          <Upload className="w-3.5 h-3.5" />
          Import
        </button>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Skill List */}
        <div className="w-72 border-r border-border overflow-y-auto">
          {isLoading ? (
            <div className="p-4 text-sm text-muted-foreground text-center">Loading...</div>
          ) : skills.length === 0 ? (
            <div className="p-4 text-sm text-muted-foreground text-center">No skills found</div>
          ) : (
            <div className="p-2 space-y-1">
              {skills.map((skill) => (
                <button
                  key={skill.id}
                  onClick={() => setSelectedSkill(skill)}
                  className={cn(
                    'w-full text-left px-3 py-2.5 rounded transition-colors',
                    selectedSkill?.id === skill.id
                      ? 'bg-primary/10 border border-primary/20'
                      : 'hover:bg-accent/50 border border-transparent'
                  )}
                >
                  <div className="flex items-center gap-2">
                    <Wand2 className="w-4 h-4 text-primary shrink-0" />
                    <span className="text-sm font-medium truncate">{skill.name}</span>
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5 truncate">{skill.description}</div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded">v{skill.version}</span>
                    {skill.model && (
                      <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded">{skill.model}</span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Skill Detail */}
        <div className="flex-1 overflow-y-auto p-6">
          {selectedSkill ? (
            <div className="max-w-2xl space-y-6">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <FileCode className="w-6 h-6 text-primary" />
                  <h2 className="text-xl font-semibold">{selectedSkill.name}</h2>
                </div>
                <p className="text-sm text-muted-foreground">{selectedSkill.description}</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-card border border-border rounded-lg p-3">
                  <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Version</div>
                  <div className="text-sm font-mono">{selectedSkill.version}</div>
                </div>
                <div className="bg-card border border-border rounded-lg p-3">
                  <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Model</div>
                  <div className="text-sm font-mono">{selectedSkill.model || 'Default'}</div>
                </div>
                <div className="bg-card border border-border rounded-lg p-3">
                  <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Temperature</div>
                  <div className="text-sm font-mono">{selectedSkill.temperature ?? 'Default'}</div>
                </div>
                <div className="bg-card border border-border rounded-lg p-3">
                  <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Tools</div>
                  <div className="text-sm">{selectedSkill.tools.join(', ') || 'None'}</div>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold mb-2">Content</h3>
                <div className="bg-card border border-border rounded-lg p-4">
                  <pre className="text-sm whitespace-pre-wrap font-mono leading-relaxed">{selectedSkill.content}</pre>
                </div>
              </div>

              {Object.keys(selectedSkill.resources).length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold mb-2">Resources</h3>
                  <div className="space-y-1">
                    {Object.entries(selectedSkill.resources).map(([key, value]) => (
                      <div key={key} className="flex items-center gap-2 text-sm">
                        <Eye className="w-3.5 h-3.5 text-muted-foreground" />
                        <span className="font-mono">{key}:</span>
                        <span className="text-muted-foreground">{value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="h-full flex items-center justify-center">
              <div className="text-center">
                <Wand2 className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
                <p className="text-sm text-muted-foreground">Select a skill to view details</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
