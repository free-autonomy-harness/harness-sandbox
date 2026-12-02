import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Menu, Plus, Settings, Square } from 'lucide-react';
import { Button } from '@/components/Button';
import { Composer } from '@/components/Composer';
import { EmptyState } from '@/components/EmptyState';
import { MessageBubble } from '@/components/MessageBubble';
import { ScrollToBottom } from '@/components/ScrollToBottom';
import { SettingsModal } from '@/components/SettingsModal';
import { Sidebar } from '@/components/Sidebar';
import { DEFAULT_MODEL } from '@/constants';
import { useAutoScroll, useKeyboardShortcuts, useMediaQuery } from '@/hooks';
import { copyText, createId } from '@/lib/utils';
import { createAbortController, streamChat } from '@/services/ai';
import { useChat } from '@/store/chatStore';
import type { Chat, Message } from '@/types';

interface ActiveStream {
  chatId: string;
  messageId: string;
  controller: AbortController;
}

function newChat(): Chat {
  const now = Date.now();
  return { id: createId(), title: 'New chat', createdAt: now, updatedAt: now, messages: [] };
}

export function ChatWindow() {
  const {
    state: { chats, activeChatId, preferences, isStreaming, error },
    dispatch,
  } = useChat();
  const { theme, systemPrompt, temperature, model } = preferences;
  const isMobile = useMediaQuery('(max-width: 767px)');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [composerValue, setComposerValue] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const messagesContainerRef = useRef<HTMLElement>(null);
  const activeStreamRef = useRef<ActiveStream | null>(null);

  const activeChat = chats.find((chat) => chat.id === activeChatId) ?? null;
  const sidebarOpen = isMobile ? mobileSidebarOpen : preferences.sidebarOpen;
  const lastMessage = activeChat?.messages[activeChat.messages.length - 1];
  const { userScrolled, scrollToBottom } = useAutoScroll(
    messagesContainerRef,
    isStreaming,
    lastMessage?.content,
    activeChatId,
  );

  const stopActiveStream = useCallback(() => {
    const active = activeStreamRef.current;
    if (!active) return;
    active.controller.abort();
    activeStreamRef.current = null;
    dispatch({
      type: 'STREAM_ABORT',
      payload: { chatId: active.chatId, messageId: active.messageId },
    });
  }, [dispatch]);

  useEffect(() => () => activeStreamRef.current?.controller.abort(), []);

  const closeMobileSidebar = useCallback(() => {
    if (isMobile) setMobileSidebarOpen(false);
  }, [isMobile]);

  const handleToggleSidebar = useCallback(() => {
    if (isMobile) setMobileSidebarOpen((open) => !open);
    else dispatch({ type: 'TOGGLE_SIDEBAR' });
  }, [dispatch, isMobile]);

  const streamAssistant = useCallback((chatId: string, messages: Message[]) => {
    stopActiveStream();
    const controller = createAbortController();
    const assistantMessage: Message = {
      id: createId(),
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
      status: 'streaming',
    };
    activeStreamRef.current = { chatId, messageId: assistantMessage.id, controller };
    dispatch({ type: 'STREAM_START', payload: { chatId, message: assistantMessage } });

    const isCurrent = () => activeStreamRef.current?.messageId === assistantMessage.id;
    void streamChat(messages, {
      model: model.trim() || DEFAULT_MODEL,
      temperature,
      systemPrompt,
      signal: controller.signal,
      onChunk: (content) => {
        if (!isCurrent()) return;
        dispatch({
          type: 'STREAM_CHUNK',
          payload: { chatId, messageId: assistantMessage.id, content },
        });
      },
      onEnd: () => {
        if (!isCurrent()) return;
        activeStreamRef.current = null;
        dispatch({ type: 'STREAM_END', payload: { chatId, messageId: assistantMessage.id } });
        scrollToBottom();
      },
      onError: (message) => {
        if (!isCurrent()) return;
        activeStreamRef.current = null;
        dispatch({ type: 'SET_ERROR', payload: message });
      },
    });
  }, [dispatch, model, scrollToBottom, stopActiveStream, systemPrompt, temperature]);

  const handleNewChat = useCallback(() => {
    stopActiveStream();
    dispatch({ type: 'CREATE_CHAT', payload: newChat() });
    setComposerValue('');
    closeMobileSidebar();
  }, [closeMobileSidebar, dispatch, stopActiveStream]);

  const handleSelect = useCallback((id: string) => {
    if (id !== activeChatId) stopActiveStream();
    dispatch({ type: 'SELECT_CHAT', payload: id });
    closeMobileSidebar();
  }, [activeChatId, closeMobileSidebar, dispatch, stopActiveStream]);

  const handleDelete = useCallback((id: string) => {
    if (activeStreamRef.current?.chatId === id) stopActiveStream();
    dispatch({ type: 'DELETE_CHAT', payload: id });
  }, [dispatch, stopActiveStream]);

  const handleRename = useCallback((id: string, title: string) => {
    dispatch({ type: 'RENAME_CHAT', payload: { id, title } });
  }, [dispatch]);

  const handleSend = useCallback((rawContent: string) => {
    const content = rawContent.trim();
    if (!content || activeStreamRef.current) return;
    const existing = chats.find((chat) => chat.id === activeChatId);
    const chat = existing ?? newChat();
    if (!existing) dispatch({ type: 'CREATE_CHAT', payload: chat });
    const userMessage: Message = {
      id: createId(),
      role: 'user',
      content,
      timestamp: Date.now(),
      status: 'done',
    };
    dispatch({ type: 'ADD_USER_MESSAGE', payload: { chatId: chat.id, message: userMessage } });
    setComposerValue('');
    streamAssistant(chat.id, [...chat.messages, userMessage]);
  }, [activeChatId, chats, dispatch, streamAssistant]);

  const handleRegenerate = useCallback((messageId: string) => {
    if (!activeChat) return;
    const index = activeChat.messages.findIndex((message) =>
      message.id === messageId && message.role === 'assistant');
    if (index < 0) return;
    const messages = activeChat.messages.slice(0, index);
    if (messages[messages.length - 1]?.role !== 'user') return;
    dispatch({ type: 'REGENERATE', payload: { chatId: activeChat.id, messageId } });
    streamAssistant(activeChat.id, messages);
  }, [activeChat, dispatch, streamAssistant]);

  const handleEdit = useCallback((messageId: string, content: string) => {
    if (!activeChat) return;
    const index = activeChat.messages.findIndex((message) =>
      message.id === messageId && message.role === 'user');
    if (index < 0) return;
    const messages = activeChat.messages.slice(0, index + 1);
    messages[index] = { ...messages[index], content, timestamp: Date.now(), status: 'done' };
    dispatch({
      type: 'EDIT_MESSAGE',
      payload: { chatId: activeChat.id, messageId, newContent: content },
    });
    streamAssistant(activeChat.id, messages);
  }, [activeChat, dispatch, streamAssistant]);

  const handleErrorRetry = useCallback(() => {
    if (!activeChat) return;
    const failed = [...activeChat.messages].reverse().find((message) =>
      message.role === 'assistant' && message.status === 'error');
    if (failed) {
      handleRegenerate(failed.id);
      return;
    }
    const lastUserIndex = activeChat.messages.map((message) => message.role).lastIndexOf('user');
    if (lastUserIndex >= 0) {
      dispatch({ type: 'SET_ERROR', payload: null });
      streamAssistant(activeChat.id, activeChat.messages.slice(0, lastUserIndex + 1));
    }
  }, [activeChat, dispatch, handleRegenerate, streamAssistant]);

  const handleCopy = useCallback((_id: string, content: string) => copyText(content), []);
  const openSettings = useCallback(() => {
    closeMobileSidebar();
    setSettingsOpen(true);
  }, [closeMobileSidebar]);

  useKeyboardShortcuts({
    onNewChat: handleNewChat,
    onStop: isStreaming ? stopActiveStream : undefined,
    onFocusComposer: () => document.getElementById('message-input')?.focus(),
  });

  return (
    <div className="flex h-full min-h-0 w-full bg-bg text-text">
      <a
        href="#main-content"
        className="fixed left-3 top-3 z-[60] -translate-y-20 rounded-lg bg-accent-fill px-4 py-2 text-white transition-transform focus:translate-y-0"
      >
        Skip to conversation
      </a>
      <Sidebar
        chats={chats}
        activeChatId={activeChatId}
        sidebarOpen={sidebarOpen}
        onNewChat={handleNewChat}
        onSelect={handleSelect}
        onDelete={handleDelete}
        onRename={handleRename}
        onOpenSettings={openSettings}
        onToggle={handleToggleSidebar}
      />

      <div className="flex h-full min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleToggleSidebar}
              aria-label={sidebarOpen ? 'Hide chat history' : 'Open chat history'}
              aria-expanded={sidebarOpen}
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </Button>
            <h1 className="truncate text-base font-semibold">{activeChat?.title ?? 'New chat'}</h1>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button variant="ghost" size="sm" onClick={handleNewChat} aria-label="New chat">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">New chat</span>
            </Button>
            <Button variant="ghost" size="sm" onClick={openSettings} aria-label="Open settings">
              <Settings className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </header>

        <div className="relative min-h-0 flex-1">
          <main
            id="main-content"
            ref={messagesContainerRef}
            className="h-full overflow-y-auto overscroll-contain px-3 py-4 sm:px-6 sm:py-6"
            tabIndex={-1}
          >
            <div className="mx-auto min-h-full w-full max-w-4xl">
              {!activeChat || activeChat.messages.length === 0 ? (
                <EmptyState onSelectStarter={handleSend} />
              ) : (
                <div role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions">
                  {activeChat.messages.map((message) => (
                    <MessageBubble
                      key={message.id}
                      message={message}
                      onCopy={handleCopy}
                      onRegenerate={handleRegenerate}
                      onEdit={handleEdit}
                    />
                  ))}
                </div>
              )}
              {isStreaming && <p className="sr-only" role="status">Generating a response.</p>}
              {error && (
                <div role="alert" className="mx-auto mb-4 flex max-w-xl items-start gap-3 rounded-lg border border-error bg-error-bg px-4 py-3 text-sm text-error">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-medium">{error}</p>
                    <Button variant="ghost" size="sm" className="mt-2 border-error text-error" onClick={handleErrorRetry}>
                      Retry
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </main>
          <ScrollToBottom visible={userScrolled && Boolean(activeChat?.messages.length)} onClick={scrollToBottom} />
        </div>

        <footer className="composer-shell shrink-0 border-t border-border bg-bg px-3 pt-3 sm:px-5">
          <Composer
            value={composerValue}
            onChange={setComposerValue}
            onSend={handleSend}
            onStop={stopActiveStream}
            disabled={isStreaming}
            streaming={isStreaming}
          />
        </footer>
      </div>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        theme={theme}
        onThemeChange={(value) => dispatch({ type: 'SET_PREFERENCES', payload: { theme: value } })}
        systemPrompt={systemPrompt}
        onSystemPromptChange={(value) => dispatch({ type: 'SET_PREFERENCES', payload: { systemPrompt: value } })}
        temperature={temperature}
        onTemperatureChange={(value) => dispatch({ type: 'SET_PREFERENCES', payload: { temperature: value } })}
        model={model}
        onModelChange={(value) => dispatch({ type: 'SET_PREFERENCES', payload: { model: value } })}
      />
      {isStreaming && (
        <span className="sr-only">
          <Square className="h-3 w-3" aria-hidden="true" /> Stop is available in the message composer.
        </span>
      )}
    </div>
  );
}
