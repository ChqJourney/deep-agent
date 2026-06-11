import { useAgentStore } from '../../stores/agentStore';
import { Wrench, Check, X, Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

interface ToolCallCardProps {
  callId: string;
  name: string;
  args: Record<string, unknown>;
}

export default function ToolCallCard({ callId, name, args }: ToolCallCardProps) {
  const { approveTool, currentToolCall } = useAgentStore();
  const isPending = currentToolCall?.callId === callId;

  return (
    <div className={cn(
      'my-3 rounded-lg border overflow-hidden',
      isPending ? 'border-primary/50 bg-primary/5' : 'border-border bg-card'
    )}>
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border bg-muted/30">
        <Wrench className="w-4 h-4 text-primary" />
        <span className="text-sm font-medium">{name}</span>
        {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin text-primary ml-auto" />}
      </div>
      <div className="px-3 py-2">
        <div className="text-xs text-muted-foreground mb-1">Arguments:</div>
        <pre className="text-xs bg-background/50 rounded p-2 overflow-x-auto font-mono">
          {JSON.stringify(args, null, 2)}
        </pre>
      </div>
      {isPending && (
        <div className="flex gap-2 px-3 py-2 border-t border-border">
          <button
            onClick={() => approveTool(true)}
            className="flex items-center gap-1 px-3 py-1 text-xs bg-primary text-primary-foreground rounded hover:bg-primary/90 transition-colors"
          >
            <Check className="w-3 h-3" />
            Approve
          </button>
          <button
            onClick={() => approveTool(false)}
            className="flex items-center gap-1 px-3 py-1 text-xs bg-destructive text-destructive-foreground rounded hover:bg-destructive/90 transition-colors"
          >
            <X className="w-3 h-3" />
            Reject
          </button>
        </div>
      )}
    </div>
  );
}
