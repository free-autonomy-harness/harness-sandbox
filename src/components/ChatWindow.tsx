'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useChat } from '@/store/chatStore';
import { Sidebar } from '@/components/Sidebar';
import { Composer } from '@/components/Composer';
import { MessageBubble } from '@/components/MessageBubble';
import { EmptyState } from '@/components/EmptyState';
import { ScrollToBottom } from '@/components/ScrollToBottom';
import { SettingsModal } from '@/components/SettingsModal';
import { useAutoScroll, useKeyboardShortcuts, useMediaQuery } from '@/hooks';
import { Menu, StopCircle, Settings } from 'lucide-react';
import { Button } from '@/components/Button';
import type { Message, Chat } from '@/types';
import { createAbortController, streamChat } from '@/services/ai';

export function ChatWindow() {
  const {
    state: { chats, activeChatId, preferences, isStreaming, error },
    dispatch,
  } = useChat();

  const { theme, sidebarOpen, systemPrompt, temperature } = preferences;
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [composerValue, setComposerValue] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);

  const isMobile = useMediaQuery('(max-width: 767px)');

  const activeChat: Chat | null = chats.find((c) => c.id === activeChatId) ?? null;

  const { userScrolled, scrollToBottom } = useAutoScroll(messagesContainerRef, isStreaming);

  const handleNewChat = useCallback(() => {
    const chat: Chat = {
      id: crypto.randomUUID?.() ?? `${Date.now()}`,
      title: 'New chat',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
    };
    dispatch({ type: 'CREATE_CHAT', payload: chat });
    setComposerValue('');
  }, [dispatch]);

  const handleSelect = useCallback((id: string) => {
    dispatch({ type: 'SELECT_CHAT', payload: id });
  }, [dispatch]);

  const handleDelete = useCallback((id: string) => {
    if (window.confirm('Delete this chat? This cannot be undone.')) {
      dispatch({ type: 'DELETE_CHAT', payload: id });
    }
  }, [dispatch]);

  const handleRename = useCallback((id: string, title: string) => {
    dispatch({ type: 'RENAME_CHAT', payload: { id, title } });
  }, [dispatch]);

  const handleSend = useCallback(
    (content: string) => {
      let chatId = activeChatId;
      if (!chatId) {
        const chat: Chat = {
          id: crypto.randomUUID?.() ?? `${Date.now()}`,
          title: 'New chat',
          createdAt: Date.now(),
          updatedAt: Date.now(),
          messages: [],
        };
        dispatch({ type: 'CREATE_CHAT', payload: chat });
        chatId = chat.id;
      }
      const userMessage: Message = {
        id: crypto.randomUUID?.() ?? `${Date.now()}`,
        role: 'user',
        content,
        timestamp: Date.now(),
        status: 'done',
      };
      dispatch({
        type: 'ADD_USER_MESSAGE',
        payload: { chatId: chatId!, message: userMessage },
      });
      setComposerValue('');
      const chat = chats.find((c) => c.id === chatId) ?? { messages: [] };
      streamAssistant(chatId!, [...(chat.messages ?? []), userMessage]);
    },
    [activeChatId, chats, dispatch],
  );

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    dispatch({ type: 'STREAM_ABORT', payload: { chatId: activeChatId ?? '' } });
  }, [activeChatId, dispatch]);

  const handleRegenerate = useCallback(() => {
    if (!activeChatId) return;
    dispatch({ type: 'REGENERATE', payload: { chatId: activeChatId } });
    const chat = chats.find((c) => c.id === activeChatId);
    const lastUser = chat?.messages.slice().reverse().find((m) => m.role === 'user');
    if (lastUser) {
      streamAssistant(activeChatId, chat?.messages ?? []);
    }
  }, [activeChatId, chats, dispatch]);

  const handleEdit = useCallback((id: string, content: string) => {
    if (!activeChatId) return;
    dispatch({
      type: 'EDIT_MESSAGE',
      payload: { chatId: activeChatId, messageId: id, newContent: content },
    });
    setComposerValue(content);
    const chat = chats.find((c) => c.id === activeChatId);
    streamAssistant(activeChatId, chat?.messages ?? []);
  }, [activeChatId, chats, dispatch]);

  const streamAssistant = useCallback(
    (chatId: string, messages: Message[]) => {
      if (abortRef.current) abortRef.current.abort();
      const controller = createAbortController();
      abortRef.current = controller;

      const assistantMessage: Message = {
        id: crypto.randomUUID?.() ?? `${Date.now()}-a`,
        role: 'assistant',
        content: '',
        timestamp: Date.now(),
        status: 'streaming',
      };
      dispatch({
        type: 'STREAM_START',
        payload: { chatId, message: assistantMessage },
      });

      streamChat(messages, {
        temperature,
        systemPrompt,
        onChunk: (text) => {
          dispatch({
            type: 'STREAM_CHUNK',
            payload: { chatId, content: text },
          });
        },
        onEnd: () => {
          dispatch({ type: 'STREAM_END', payload: { chatId } });
          abortRef.current = null;
          scrollToBottom();
        },
        onError: (msg) => {
          dispatch({ type: 'SET_ERROR', payload: msg });
          abortRef.current = null;
        },
        signal: controller.signal,
      });
    },
    [dispatch, temperature, systemPrompt, scrollToBottom],
  );

  const handleErrorRetry = useCallback(() => {
    dispatch({ type: 'SET_ERROR', payload: null });
    if (activeChat) {
      const lastUser = activeChat.messages.slice().reverse().find((m) => m.role === 'user');
      if (lastUser) streamAssistant(activeChatId!, activeChat.messages);
    }
  }, [activeChatId, activeChat, dispatch, streamAssistant]);

  useKeyboardShortcuts({
    onNewChat: handleNewChat,
    onStop: handleStop,
    onFocusComposer: () => {
      const el = document.querySelector('textarea');
      el?.focus();
    },
  });

  const handleThemeChange = useCallback((t: 'light' | 'dark' | 'system') => {
    dispatch({ type: 'SET_PREFERENCES', payload: { theme: t } });
  }, [dispatch]);

  const handleToggleSidebar = useCallback(() => {
    dispatch({ type: 'TOGGLE_SIDEBAR' });
  }, [dispatch]);

  if (!activeChat) {
    return (
      <div className="flex flex-col h-full">
        <SettingsModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          theme={theme}
          onThemeChange={handleThemeChange}
          systemPrompt={systemPrompt}
          onSystemPromptChange={(v) =>
            dispatch({ type: 'SET_PREFERENCES', payload: { systemPrompt: v } })
          }
          temperature={temperature}
          onTemperatureChange={(v) =>
            dispatch({ type: 'SET_PREFERENCES', payload: { temperature: v } })
          }
        />
        {isMobile ? (
          <>
            <header className="sticky top-0 z-20 h-12 items-center justify-between px-3 border-b border-border bg-surface/95 backdrop-blur">
              <Button variant="ghost" size="sm" onClick={handleToggleSidebar} aria-label="Open chat history">
                <Menu className="w-5 h-5" />
              </Button>
              <span className="text-sm font-semibold text-text">New chat</span>
              <Button variant="ghost" size="sm" onClick={() => setSettingsOpen(true)} aria-label="Settings">
                <Settings className="w-4 h-4" />
              </Button>
            </header>

            {sidebarOpen && (
              <div className="fixed inset-0 z-30 bg-black/40 backdrop-blur-sm" onClick={handleToggleSidebar} />
            )}

            <Sidebar
              chats={chats}
              activeChatId={activeChatId}
              sidebarOpen={sidebarOpen}
              onNewChat={handleNewChat}
              onSelect={handleSelect}
              onDelete={handleDelete}
              onRename={handleRename}
              onOpenSettings={() => setSettingsOpen(true)}
              onToggle={handleToggleSidebar}
            />

            <main className="flex-1 flex items-center justify-center px-6">
              <EmptyState onSelectStarter={handleSend} />
            </main>

            <Composer
              value={composerValue}
              onChange={setComposerValue}
              onSend={handleSend}
              onStop={handleStop}
              disabled={isStreaming}
              streaming={isStreaming}
            />
          </>
        ) : (
          <>
            <div className="flex h-full">
              <Sidebar
                chats={chats}
                activeChatId={activeChatId}
                sidebarOpen={sidebarOpen}
                onNewChat={handleNewChat}
                onSelect={handleSelect}
                onDelete={handleDelete}
                onRename={handleRename}
                onOpenSettings={() => setSettingsOpen(true)}
                onToggle={handleToggleSidebar}
              />
              <main className="flex-1 flex flex-col min-w-0">
                <header className="h-14 border-b border-border bg-surface/80 backdrop-blur px-6 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Button variant="ghost" size="sm" onClick={handleToggleSidebar} aria-label="Toggle sidebar">
                      <span className="sr-only">Toggle sidebar</span>
                    </Button>
                    <h1 className="text-base font-semibold text-text text-balance">New chat</h1>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setSettingsOpen(true)} aria-label="Settings">
                      <Settings className="w-4 h-4" />
                    </Button>
                  </div>
                </header>

                <div className="flex-1 flex items-center justify-center px-4 sm:px-6 py-6">
                  <EmptyState onSelectStarter={handleSend} />
                </div>
              </main>
            </div>

            <Composer
              value={composerValue}
              onChange={setComposerValue}
              onSend={handleSend}
              onStop={handleStop}
              disabled={isStreaming}
              streaming={isStreaming}
            />
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        theme={theme}
        onThemeChange={handleThemeChange}
        systemPrompt={systemPrompt}
        onSystemPromptChange={(v) =>
          dispatch({ type: 'SET_PREFERENCES', payload: { systemPrompt: v } })
        }
        temperature={temperature}
        onTemperatureChange={(v) =>
          dispatch({ type: 'SET_PREFERENCES', payload: { temperature: v } })
        }
      />

      {isMobile ? (
        <>
          <header className="sticky top-0 z-20 h-12 items-center justify-between px-3 border-b border-border bg-surface/95 backdrop-blur">
            <Button variant="ghost" size="sm" onClick={handleToggleSidebar} aria-label="Open chat history">
              <Menu className="w-5 h-5" />
            </Button>
            <span className="text-sm font-semibold text-text">{activeChat.title}</span>
            <Button variant="ghost" size="sm" onClick={() => setSettingsOpen(true)} aria-label="Settings">
              <Settings className="w-4 h-4" />
            </Button>
          </header>

          {sidebarOpen && (
            <div className="fixed inset-0 z-30 bg-black/40 backdrop-blur-sm" onClick={handleToggleSidebar} />
          )}

          <Sidebar
            chats={chats}
            activeChatId={activeChatId}
            sidebarOpen={sidebarOpen}
            onNewChat={handleNewChat}
            onSelect={handleSelect}
            onDelete={handleDelete}
            onRename={handleRename}
            onOpenSettings={() => setSettingsOpen(true)}
            onToggle={handleToggleSidebar}
          />

          <main className="flex-1 overflow-y-auto p-4 sm:p-6">
            <MessagesList />
          </main>

          <Composer
            value={composerValue}
            onChange={setComposerValue}
            onSend={handleSend}
            onStop={handleStop}
            disabled={isStreaming}
            streaming={isStreaming}
          />
        </>
      ) : (
        <>
          <div className="flex h-full">
            <Sidebar
              chats={chats}
              activeChatId={activeChatId}
              sidebarOpen={sidebarOpen}
              onNewChat={handleNewChat}
              onSelect={handleSelect}
              onDelete={handleDelete}
              onRename={handleRename}
              onOpenSettings={() => setSettingsOpen(true)}
              onToggle={handleToggleSidebar}
            />
            <main className="flex-1 flex flex-col min-w-0">
              <header className="h-14 border-b border-border bg-surface/80 backdrop-blur px-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Button variant="ghost" size="sm" onClick={handleToggleSidebar} aria-label="Toggle sidebar">
                    <span className="sr-only">Toggle sidebar</span>
                  </Button>
                  <h1 className="text-base font-semibold text-text text-balance">{activeChat.title}</h1>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setSettingsOpen(true)} aria-label="Settings">
                    <Settings className="w-4 h-4" />
                  </Button>
                </div>
              </header>

              <MessagesList />
            </main>
          </div>

          <Composer
            value={composerValue}
            onChange={setComposerValue}
            onSend={handleSend}
            onStop={handleStop}
            disabled={isStreaming}
            streaming={isStreaming}
          />
        </>
      )}
    </div>
  );

  function MessagesList() {
    const messages = activeChat?.messages ?? [];
    const hasError = !!error;

    return (
      <div
        ref={messagesContainerRef}
        className="flex-1 overflow-y-auto px-4 sm:px-6 py-6"
      >
        {messages.length === 0 && !isStreaming && !hasError ? (
          <EmptyState onSelectStarter={handleSend} />
        ) : (
          <>
            {messages.map((m) => (
              <MessageBubble
                key={m.id}
                message={m}
                chatId={activeChatId ?? ''}
                onCopy={(id, content) => {
                  navigator.clipboard.writeText(content);
                }}
                onRegenerate={handleRegenerate}
                onEdit={handleEdit}
              />
            ))}
            {hasError && (
              <div className="flex w-full justify-center mb-4">
                <div className="flex items-center gap-2 rounded-lg border border-error bg-error-bg px-4 py-3 text-sm text-error">
                  <span className="w-5 h-5 flex items-center justify-center rounded-full bg-error text-white">
                    <StopCircle className="w-3 h-3" />
                  </span>
                  <div>
                    <div className="font-medium">{error}</div>
                    <button
                      type="button"
                      onClick={handleErrorRetry}
                      className="mt-1 text-xs underline underline-offset-4 hover:text-error"
                    >
                      Retry
                    </button>
                  </div>
                </div>
              </div>
            )}
            {isStreaming && !hasError && (
              <div className="h-12" />
            )}
            {userScrolled && (
              <ScrollToBottom visible onClick={scrollToBottom} />
            )}
          </>
        )}
      </div>
    );
  }
}
