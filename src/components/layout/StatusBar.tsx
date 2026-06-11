import { useMemo } from 'react';
import { useAgentStore } from '../../stores/agentStore';
import { useSessionStore } from '../../stores/sessionStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { estimateTokens, formatTokenCount } from '../../lib/tokens';
import { Bot, Flame, Shield } from 'lucide-react';

export default function StatusBar() {
  const { isStreaming } = useAgentStore();
  const { messages } = useSessionStore();
  const { settings } = useSettingsStore();

  const tokenCount = useMemo(() => {
    return messages.reduce((sum, m) => {
      const text = m.content + (m.reasoningContent || '');
      return sum + estimateTokens(text);
    }, 0);
  }, [messages]);

  return (
    <div className="h-7 flex items-center px-3 gap-4 text-xs border-t border-border bg-card/30 text-muted-foreground">
      <div className="flex items-center gap-1.5">
        <Bot className="w-3 h-3" />
        <span className={isStreaming ? 'text-primary animate-pulse' : ''}>
          {settings.model}
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        <Flame className="w-3 h-3" />
        <span>{formatTokenCount(tokenCount)} tokens</span>
      </div>
      <div className="flex items-center gap-1.5">
        <Shield className="w-3 h-3" />
        <span>
          {settings.approvalMode === 'manual' && 'Ask Every Time'}
          {settings.approvalMode === 'smart' && 'Smart Approve'}
          {settings.approvalMode === 'auto' && 'Free to Go'}
        </span>
      </div>
      <div className="flex-1" />
      <div className="text-muted-foreground/60">Deep Agent v0.1.0</div>
    </div>
  );
}
