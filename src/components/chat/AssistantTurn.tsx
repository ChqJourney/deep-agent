import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { Bot, ChevronUp, ChevronDown, BrainCircuit, Wrench, Check, X, Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';
import CodeBlock from './CodeBlock';
import type { Message, ToolCallRequest } from '../../../electron/preload';

interface AssistantTurnProps {
  assistantMessage: Message;
  toolMessages: Message[];
  isStreaming?: boolean;
  streamContent?: string;
  streamReasoning?: string;
  currentToolCall?: ToolCallRequest | null;
  onApproveTool?: (approved: boolean) => void;
}

export default function AssistantTurn({
  assistantMessage,
  toolMessages,
  isStreaming,
  streamContent,
  streamReasoning,
  currentToolCall,
  onApproveTool,
}: AssistantTurnProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [showReasoning, setShowReasoning] = useState(() => !!isStreaming);

  const displayContent = (isStreaming ? streamContent : assistantMessage.content) || '';
  const displayReasoning = (isStreaming
    ? streamReasoning
    : assistantMessage.reasoningContent) || '';
  const hasReasoning = !!displayReasoning && displayReasoning.trim().length > 0;
  const hasToolCalls = !!assistantMessage.toolCalls || !!currentToolCall;
  const isPendingApproval = !!currentToolCall && !!onApproveTool;

  const summaryText = (() => {
    if (displayContent.trim()) return displayContent.slice(0, 60) + (displayContent.length > 60 ? '...' : '');
    if (hasToolCalls) return 'Calling tools...';
    return 'Thinking...';
  })();

  return (
    <div className="mx-4 my-2 rounded-xl border border-border bg-card overflow-hidden">
      {/* Header */}
      <button
        onClick={() => setCollapsed(!collapsed)}
        className={cn(
          'w-full flex items-center gap-3 px-4 py-2.5 hover:bg-accent/30 transition-colors',
          isPendingApproval && 'bg-primary/5'
        )}
      >
        <div className="w-7 h-7 rounded-full bg-secondary flex items-center justify-center shrink-0">
          <Bot className="w-4 h-4 text-secondary-foreground" />
        </div>
        <span className="text-sm font-medium">Assistant</span>
        {hasToolCalls && <Wrench className="w-3.5 h-3.5 text-muted-foreground" />}
        {isPendingApproval && <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />}
        <div className="flex-1" />
        {collapsed ? (
          <span className="text-xs text-muted-foreground truncate max-w-[120px]">{summaryText}</span>
        ) : null}
        {collapsed ? (
          <ChevronDown className="w-4 h-4 text-muted-foreground" />
        ) : (
          <ChevronUp className="w-4 h-4 text-muted-foreground" />
        )}
      </button>

      {/* Content */}
      {!collapsed && (
        <div className="px-4 pb-4 space-y-3">
          {/* Reasoning */}
          {hasReasoning && (
            <div>
              <button
                onClick={() => setShowReasoning(!showReasoning)}
                className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors mb-1"
              >
                <BrainCircuit className="w-3.5 h-3.5" />
                <span>{showReasoning ? 'Hide reasoning' : 'Show reasoning'}</span>
              </button>
              {showReasoning && (
                <div className="text-sm text-muted-foreground bg-muted/50 rounded-lg px-3 py-2 border border-border/50 whitespace-pre-wrap">
                  {displayReasoning}
                </div>
              )}
            </div>
          )}

          {/* Main content */}
          {displayContent.trim() ? (
            <div className="prose prose-invert prose-sm max-w-none">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                rehypePlugins={[rehypeHighlight]}
                components={{
                  code({ className, children, ...props }: any) {
                    const match = /language-(\w+)/.exec(className || '');
                    const language = match ? match[1] : undefined;
                    const code = String(children).replace(/\n$/, '');
                    if (language) {
                      return <CodeBlock language={language} code={code} />;
                    }
                    return <code className="bg-muted px-1 py-0.5 rounded text-sm font-mono" {...props}>{children}</code>;
                  },
                  pre({ children }: any) {
                    return <>{children}</>;
                  },
                }}
              >
                {displayContent}
              </ReactMarkdown>
            </div>
          ) : hasToolCalls ? (
            <div className="text-sm text-muted-foreground italic">Calling tools...</div>
          ) : isStreaming ? (
            <div className="text-sm text-muted-foreground italic">Thinking...</div>
          ) : null}

          {/* Current tool call (streaming / pending approval) */}
          {currentToolCall && (
            <div className={cn(
              'rounded-lg border overflow-hidden',
              isPendingApproval ? 'border-primary/50 bg-primary/5' : 'border-border bg-muted/30'
            )}>
              <div className="flex items-center gap-2 px-3 py-2 border-b border-border bg-muted/30">
                <Wrench className="w-4 h-4 text-primary" />
                <span className="text-sm font-medium">{currentToolCall.name}</span>
                {isPendingApproval && <Loader2 className="w-3.5 h-3.5 animate-spin text-primary ml-auto" />}
              </div>
              <div className="px-3 py-2">
                <div className="text-xs text-muted-foreground mb-1">Arguments:</div>
                <pre className="text-xs bg-background/50 rounded p-2 overflow-x-auto font-mono">
                  {JSON.stringify(currentToolCall.arguments, null, 2)}
                </pre>
              </div>
              {isPendingApproval && onApproveTool && (
                <div className="flex gap-2 px-3 py-2 border-t border-border">
                  <button
                    onClick={() => onApproveTool(true)}
                    className="flex items-center gap-1 px-3 py-1 text-xs bg-primary text-primary-foreground rounded hover:bg-primary/90 transition-colors"
                  >
                    <Check className="w-3 h-3" />
                    Approve
                  </button>
                  <button
                    onClick={() => onApproveTool(false)}
                    className="flex items-center gap-1 px-3 py-1 text-xs bg-destructive text-destructive-foreground rounded hover:bg-destructive/90 transition-colors"
                  >
                    <X className="w-3 h-3" />
                    Reject
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Tool results */}
          {toolMessages.map((toolMsg) => (
            <div
              key={toolMsg.id}
              className="ml-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20"
            >
              <div className="text-xs font-mono text-amber-500 mb-1">
                Tool Result{toolMsg.toolCallId ? ` · ${toolMsg.toolCallId.slice(-6)}` : ''}
              </div>
              <div className="text-sm font-mono whitespace-pre-wrap">{toolMsg.content}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
