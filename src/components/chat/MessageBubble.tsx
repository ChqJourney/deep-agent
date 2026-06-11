import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { useState } from 'react';
import { User, Bot, BrainCircuit } from 'lucide-react';
import { cn } from '../../lib/utils';
import CodeBlock from './CodeBlock';
import type { Message } from '../../../electron/preload';

interface MessageBubbleProps {
  message: Message;
}

export default function MessageBubble({ message }: MessageBubbleProps) {
  const isUser = message.role === 'user';
  const isTool = message.role === 'tool';
  const [showReasoning, setShowReasoning] = useState(false);
  const hasReasoning = !!message.reasoningContent;

  return (
    <div className={cn('flex gap-3 px-4 py-3', isUser ? 'flex-row-reverse' : 'flex-row')}>
      <div className={cn(
        'w-7 h-7 rounded-full flex items-center justify-center shrink-0',
        isUser ? 'bg-primary/20 text-primary' : isTool ? 'bg-amber-500/20 text-amber-500' : 'bg-secondary text-secondary-foreground'
      )}>
        {isUser ? <User className="w-4 h-4" /> : isTool ? <span className="text-xs font-mono">T</span> : <Bot className="w-4 h-4" />}
      </div>
      <div className={cn(
        'max-w-[85%] rounded-2xl px-4 py-2.5 space-y-2',
        isUser
          ? 'bg-primary/10 text-foreground'
          : isTool
          ? 'bg-amber-500/10 border border-amber-500/20 text-foreground'
          : 'bg-card border border-border'
      )}>
        {hasReasoning && (
          <button
            onClick={() => setShowReasoning(!showReasoning)}
            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <BrainCircuit className="w-3.5 h-3.5" />
            <span>{showReasoning ? 'Hide reasoning' : 'Show reasoning'}</span>
          </button>
        )}
        {hasReasoning && showReasoning && (
          <div className="text-sm text-muted-foreground bg-muted/50 rounded-lg px-3 py-2 border border-border/50 whitespace-pre-wrap">
            {message.reasoningContent}
          </div>
        )}
        {isTool ? (
          <div className="text-sm font-mono whitespace-pre-wrap">{message.content}</div>
        ) : message.content.trim() === '' ? (
          <div className="text-sm text-muted-foreground italic">
            {message.toolCalls ? 'Calling tools...' : 'Thinking...'}
          </div>
        ) : (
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
              {message.content}
            </ReactMarkdown>
          </div>
        )}
      </div>
    </div>
  );
}
