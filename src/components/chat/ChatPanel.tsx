import { useEffect, useRef, useMemo } from 'react';
import { useSessionStore } from '../../stores/sessionStore';
import { useAgentStore } from '../../stores/agentStore';
import { useSettingsStore } from '../../stores/settingsStore';
import MessageBubble from './MessageBubble';
import AssistantTurn from './AssistantTurn';
import Composer from './Composer';
import { Bot, AlertCircle } from 'lucide-react';
import TokenRing from './TokenRing';
import type { Message } from '../../../electron/preload';

type RenderItem =
  | { type: 'user'; message: Message }
  | { type: 'assistant-turn'; assistantMessage: Message; toolMessages: Message[] };

function groupMessages(messages: Message[]): RenderItem[] {
  const items: RenderItem[] = [];
  let i = 0;
  while (i < messages.length) {
    const msg = messages[i];
    if (msg.role === 'user') {
      items.push({ type: 'user', message: msg });
      i++;
    } else if (msg.role === 'assistant') {
      const toolMessages: Message[] = [];
      let j = i + 1;
      while (j < messages.length && messages[j].role === 'tool') {
        toolMessages.push(messages[j]);
        j++;
      }
      items.push({ type: 'assistant-turn', assistantMessage: msg, toolMessages });
      i = j;
    } else {
      // Orphaned tool messages - skip them (shouldn't happen with proper grouping)
      i++;
    }
  }
  return items;
}

export default function ChatPanel() {
  const { currentSession, messages, sendMessage, setMessages } = useSessionStore();
  const {
    isStreaming,
    streamContent,
    streamReasoning,
    error,
    currentToolCall,
    sendMessage: sendAgentMessage,
    clearStreamContent,
    appendStreamContent,
    appendStreamReasoning,
    clearStreamReasoning,
    setStreaming,
    setError,
    setCurrentToolCall,
    approveTool,
  } = useAgentStore();
  const { settings } = useSettingsStore();
  const scrollRef = useRef<HTMLDivElement>(null);

  const renderItems = useMemo(() => groupMessages(messages), [messages]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, streamContent, streamReasoning, currentToolCall]);

  useEffect(() => {
    const unsubStream = window.electronAPI.agent.onStream(async (chunk) => {
      if (chunk.type === 'content') {
        appendStreamContent(chunk.data);
      } else if (chunk.type === 'reasoning') {
        appendStreamReasoning(chunk.data);
      } else if (chunk.type === 'done') {
        setStreaming(false);
        clearStreamContent();
        clearStreamReasoning();
        if (currentSession) {
          const updated = await window.electronAPI.session.getMessages(currentSession.id);
          setMessages(updated);
        }
      } else if (chunk.type === 'error') {
        setError(chunk.data);
        setStreaming(false);
      }
    });

    const unsubTool = window.electronAPI.agent.onToolCall((call) => {
      setCurrentToolCall(call);
    });

    const unsubRename = window.electronAPI.agent.onSessionRenamed((event) => {
      const state = useSessionStore.getState();
      // Update sessions list
      state.setSessions(
        state.sessions.map((s) =>
          s.id === event.sessionId ? { ...s, title: event.title } : s
        )
      );
      // Update currentSession if it's the renamed one
      if (state.currentSession?.id === event.sessionId) {
        state.setCurrentSession({ ...state.currentSession, title: event.title });
      }
    });

    return () => {
      unsubStream();
      unsubTool();
      unsubRename();
    };
  }, [currentSession, appendStreamContent, appendStreamReasoning, setStreaming, setError, setCurrentToolCall, clearStreamContent, clearStreamReasoning, setMessages]);

  const handleSend = async (content: string) => {
    if (!currentSession) return;

    await sendMessage(content);
    clearStreamContent();
    clearStreamReasoning();

    const { messages: currentMessages } = useSessionStore.getState();
    const history = currentMessages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const allTools = await window.electronAPI.tools.list();
    const tools = settings.autoApproveTools.length > 0
      ? allTools.filter((t) => !settings.autoApproveTools.includes(t.name))
      : allTools;

    sendAgentMessage(currentSession.id, history, tools);
  };

  if (!currentSession) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <Bot className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
          <h2 className="text-lg font-medium text-muted-foreground mb-2">Welcome to Deep Agent</h2>
          <p className="text-sm text-muted-foreground/60 max-w-sm">
            Create a new session or select an existing one to start chatting.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full">
      {/* Session title bar */}
      <div className="h-10 flex items-center px-4 border-b border-border bg-card/30 shrink-0">
        <div className="flex-1 min-w-0">
          <h2 className="text-sm font-medium text-foreground truncate">{currentSession.title}</h2>
          <p className="text-[10px] text-muted-foreground">
            {new Date(currentSession.createdAt).toLocaleDateString()}
          </p>
        </div>
        <TokenRing messages={messages} />
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        {renderItems.map((item) => {
          if (item.type === 'user') {
            return <MessageBubble key={item.message.id} message={item.message} />;
          }
          return (
            <AssistantTurn
              key={item.assistantMessage.id}
              assistantMessage={item.assistantMessage}
              toolMessages={item.toolMessages}
            />
          );
        })}

        {isStreaming && (
          <AssistantTurn
            assistantMessage={{
              id: 'streaming',
              role: 'assistant',
              content: streamContent,
              reasoningContent: streamReasoning || undefined,
              createdAt: Date.now(),
            }}
            toolMessages={[]}
            isStreaming
            streamContent={streamContent}
            streamReasoning={streamReasoning}
            currentToolCall={currentToolCall}
            onApproveTool={approveTool}
          />
        )}

        {error && (
          <div className="mx-4 my-2 p-3 rounded-lg bg-destructive/10 border border-destructive/20 flex items-center gap-2 text-sm text-destructive">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}
      </div>

      <Composer
        onSend={handleSend}
        isLoading={isStreaming}
        disabled={!settings.deepseekApiKey}
      />
    </div>
  );
}
