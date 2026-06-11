import { estimateTokens, MAX_CONTEXT_TOKENS, formatTokenCount } from '../../lib/tokens';
import type { Message } from '../../../electron/preload';
import { cn } from '../../lib/utils';

interface TokenRingProps {
  messages: Message[];
}

export default function TokenRing({ messages }: TokenRingProps) {
  const totalTokens = messages.reduce((sum, m) => {
    const text = m.content + (m.reasoningContent || '');
    return sum + estimateTokens(text);
  }, 0);

  const percentage = Math.min((totalTokens / MAX_CONTEXT_TOKENS) * 100, 100);

  const radius = 14;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  const colorClass =
    percentage < 50
      ? 'text-emerald-500'
      : percentage < 80
      ? 'text-amber-500'
      : 'text-red-500';

  return (
    <div className="relative flex items-center justify-center group">
      <svg width="32" height="32" className="transform -rotate-90">
        {/* Background ring */}
        <circle
          cx="16"
          cy="16"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          className="text-muted/30"
        />
        {/* Progress ring */}
        <circle
          cx="16"
          cy="16"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className={cn('transition-all duration-300', colorClass)}
        />
      </svg>

      {/* Tooltip - positioned to the left to avoid overflow clipping */}
      <div className="absolute right-full mr-2 top-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-md bg-popover border border-border shadow-lg text-xs whitespace-nowrap z-50 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all pointer-events-none">
        <div className="font-medium text-popover-foreground">{percentage.toFixed(2)}% used</div>
        <div className="text-muted-foreground">
          {formatTokenCount(totalTokens)} / {formatTokenCount(MAX_CONTEXT_TOKENS)} tokens
        </div>
      </div>
    </div>
  );
}
