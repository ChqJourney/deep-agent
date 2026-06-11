import { useEffect, useRef, useState, useMemo } from 'react';
import {
  FolderOpen,
  MessageSquare,
  Plus,
  Trash2,
  Settings,
  Workflow,
  Wand2,
  ChevronRight,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { useSessionStore } from '../../stores/sessionStore';
import { cn } from '../../lib/utils';
import { useNavigate } from 'react-router-dom';

const MIN_WIDTH = 180;
const MAX_WIDTH = 500;
const DEFAULT_WIDTH = 256;
const COLLAPSED_WIDTH = 48;

export default function Sidebar() {
  const navigate = useNavigate();
  const {
    workspaces,
    currentWorkspace,
    loadWorkspaces,
    openWorkspace,
  } = useWorkspaceStore();
  const {
    sessions,
    currentSession,
    loadSessions,
    loadSession,
    createSession,
    deleteSession,
  } = useSessionStore();

  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('sidebar-collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const [width, setWidth] = useState(() => {
    try {
      const saved = localStorage.getItem('sidebar-width');
      return saved ? Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, parseInt(saved, 10))) : DEFAULT_WIDTH;
    } catch {
      return DEFAULT_WIDTH;
    }
  });
  const [isDragging, setIsDragging] = useState(false);
  const sidebarRef = useRef<HTMLDivElement>(null);

  const [independentExpanded, setIndependentExpanded] = useState(true);
  const [workspaceExpanded, setWorkspaceExpanded] = useState<Record<string, boolean>>(() => {
    if (currentWorkspace) return { [currentWorkspace.id]: true };
    return {};
  });

  useEffect(() => {
    localStorage.setItem('sidebar-collapsed', String(collapsed));
  }, [collapsed]);

  useEffect(() => {
    if (!isDragging || collapsed) return;
    const handleMouseMove = (e: MouseEvent) => {
      const newWidth = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, e.clientX));
      setWidth(newWidth);
    };
    const handleMouseUp = () => {
      setIsDragging(false);
      localStorage.setItem('sidebar-width', String(width));
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isDragging, width, collapsed]);

  useEffect(() => {
    const init = async () => {
      await loadWorkspaces();
      await loadSessions();
      const state = useSessionStore.getState();
      if (state.sessions.length === 0 && !state.isLoading) {
        await state.createSession(null);
      }
    };
    init();
  }, [loadWorkspaces, loadSessions, createSession]);

  useEffect(() => {
    if (currentWorkspace) {
      setWorkspaceExpanded((prev) => ({ ...prev, [currentWorkspace.id]: true }));
    }
  }, [currentWorkspace?.id]);

  useEffect(() => {
    const wsId = currentSession?.workspaceId;
    if (wsId) {
      setWorkspaceExpanded((prev) => ({ ...prev, [wsId]: true }));
    }
  }, [currentSession?.workspaceId]);

  const independentSessions = useMemo(
    () => sessions.filter((s) => !s.workspaceId).sort((a, b) => b.updatedAt - a.updatedAt),
    [sessions]
  );

  const workspaceSessionsMap = useMemo(() => {
    const map: Record<string, typeof sessions> = {};
    for (const ws of workspaces) {
      map[ws.id] = sessions
        .filter((s) => s.workspaceId === ws.id)
        .sort((a, b) => b.updatedAt - a.updatedAt);
    }
    return map;
  }, [workspaces, sessions]);

  const toggleWorkspace = (id: string) => {
    setWorkspaceExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const SessionItem = ({ session }: { session: (typeof sessions)[0] }) => (
    <div
      key={session.id}
      onClick={() => loadSession(session.id)}
      className={cn(
        'group flex items-center gap-2 px-2 py-1.5 text-sm rounded cursor-pointer transition-colors',
        currentSession?.id === session.id
          ? 'bg-primary/10 text-primary'
          : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
      )}
    >
      <MessageSquare className="w-3.5 h-3.5 shrink-0" />
      <span className="truncate flex-1">{session.title}</span>
      <button
        onClick={(e) => {
          e.stopPropagation();
          deleteSession(session.id);
        }}
        className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-destructive/20 text-destructive transition-opacity"
      >
        <Trash2 className="w-3 h-3" />
      </button>
    </div>
  );

  // Collapsed sidebar
  if (collapsed) {
    return (
      <div
        ref={sidebarRef}
        style={{ width: COLLAPSED_WIDTH }}
        className="flex flex-col border-r border-border bg-card/50 h-full relative"
      >
        {/* Header */}
        <div className="flex items-center justify-center h-10 border-b border-border">
          <button
            onClick={() => setCollapsed(false)}
            className="p-1.5 rounded hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
            title="Expand sidebar"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        </div>

        {/* Content - show minimal icons */}
        <div className="flex-1 overflow-y-auto py-2 space-y-1">
          {/* New Session */}
          <button
            onClick={() => createSession(null)}
            className="w-full flex items-center justify-center py-2 text-muted-foreground hover:bg-accent/50 hover:text-foreground rounded transition-colors"
            title="New Session"
          >
            <Plus className="w-4 h-4" />
          </button>

          {/* Sessions indicator */}
          {sessions.length > 0 && (
            <div className="mx-auto w-6 border-b border-border my-1" />
          )}
          {sessions.slice(0, 8).map((session) => (
            <button
              key={session.id}
              onClick={() => loadSession(session.id)}
              className={cn(
                'w-full flex items-center justify-center py-1.5 rounded transition-colors',
                currentSession?.id === session.id
                  ? 'text-primary bg-primary/10'
                  : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground'
              )}
              title={session.title}
            >
              <MessageSquare className="w-3.5 h-3.5" />
            </button>
          ))}
          {sessions.length > 8 && (
            <div className="text-center text-[10px] text-muted-foreground">+{sessions.length - 8}</div>
          )}
        </div>

        {/* Bottom actions */}
        <div className="border-t border-border p-1.5 space-y-1">
          <button
            onClick={() => navigate('/settings')}
            className="w-full flex items-center justify-center py-1.5 text-muted-foreground hover:bg-accent/50 hover:text-foreground rounded transition-colors"
            title="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            onClick={() => navigate('/loop-editor')}
            className="w-full flex items-center justify-center py-1.5 text-muted-foreground hover:bg-accent/50 hover:text-foreground rounded transition-colors"
            title="Loop Builder"
          >
            <Workflow className="w-4 h-4" />
          </button>
          <button
            onClick={() => navigate('/skills')}
            className="w-full flex items-center justify-center py-1.5 text-muted-foreground hover:bg-accent/50 hover:text-foreground rounded transition-colors"
            title="Skills"
          >
            <Wand2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  // Expanded sidebar
  return (
    <div
      ref={sidebarRef}
      style={{ width }}
      className="flex flex-col border-r border-border bg-card/50 h-full relative"
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border">
        <div className="flex-1 text-sm font-semibold text-foreground truncate">Deep Agent</div>
        <button
          onClick={() => setCollapsed(true)}
          className="p-1.5 rounded hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
          title="Collapse sidebar"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
        <button
          onClick={() => navigate('/settings')}
          className="p-1.5 rounded hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {/* Open Workspace button */}
        {workspaces.length === 0 && (
          <div className="p-3">
            <button
              onClick={openWorkspace}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-sm bg-primary text-primary-foreground rounded hover:bg-primary/90 transition-colors"
            >
              <FolderOpen className="w-4 h-4" />
              Open Workspace
            </button>
          </div>
        )}

        {/* Independent Sessions */}
        <div className="border-b border-border">
          <button
            onClick={() => setIndependentExpanded(!independentExpanded)}
            className="w-full flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-muted-foreground uppercase tracking-wider hover:bg-accent/30 transition-colors"
          >
            {independentExpanded ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
            <span className="flex-1 text-left">Independent Sessions</span>
            <span
              onClick={(e) => {
                e.stopPropagation();
                createSession(null);
              }}
              className="p-0.5 rounded hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </span>
          </button>
          {independentExpanded && (
            <div className="px-1 pb-1 space-y-0.5">
              {independentSessions.length === 0 ? (
                <div className="px-2 py-1 text-xs text-muted-foreground">No sessions</div>
              ) : (
                independentSessions.map((session) => <SessionItem key={session.id} session={session} />)
              )}
            </div>
          )}
        </div>

        {/* Workspace Groups */}
        {workspaces.map((ws) => {
          const expanded = workspaceExpanded[ws.id];
          const wsSessions = workspaceSessionsMap[ws.id] || [];
          return (
            <div key={ws.id} className="border-b border-border">
              <button
                onClick={() => toggleWorkspace(ws.id)}
                className={cn(
                  'w-full flex items-center gap-1.5 px-3 py-2 text-xs font-medium uppercase tracking-wider hover:bg-accent/30 transition-colors',
                  currentWorkspace?.id === ws.id ? 'text-primary' : 'text-muted-foreground'
                )}
              >
                {expanded ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
                <span className="flex-1 text-left truncate">{ws.name}</span>
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    createSession(ws.id);
                  }}
                  className="p-0.5 rounded hover:bg-accent text-muted-foreground hover:text-foreground transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                </span>
              </button>
              {expanded && (
                <div className="px-1 pb-1 space-y-0.5">
                  {wsSessions.length === 0 ? (
                    <div className="px-2 py-1 text-xs text-muted-foreground">No sessions</div>
                  ) : (
                    wsSessions.map((session) => <SessionItem key={session.id} session={session} />)
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom actions */}
      <div className="border-t border-border p-2 space-y-1">
        {workspaces.length > 0 && (
          <button
            onClick={openWorkspace}
            className="w-full flex items-center gap-2 px-2 py-1.5 text-sm text-muted-foreground hover:bg-accent/50 hover:text-foreground rounded transition-colors"
          >
            <FolderOpen className="w-4 h-4" />
            Open Workspace
          </button>
        )}
        <button
          onClick={() => navigate('/loop-editor')}
          className="w-full flex items-center gap-2 px-2 py-1.5 text-sm text-muted-foreground hover:bg-accent/50 hover:text-foreground rounded transition-colors"
        >
          <Workflow className="w-4 h-4" />
          Loop Builder
        </button>
        <button
          onClick={() => navigate('/skills')}
          className="w-full flex items-center gap-2 px-2 py-1.5 text-sm text-muted-foreground hover:bg-accent/50 hover:text-foreground rounded transition-colors"
        >
          <Wand2 className="w-4 h-4" />
          Skills
        </button>
      </div>

      {/* Resize handle */}
      <div
        onMouseDown={() => setIsDragging(true)}
        className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-primary/50 transition-colors z-10"
      />
    </div>
  );
}
