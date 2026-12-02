import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  ChatProvider,
  chatReducer,
  createInitialState,
  emptyChatState,
  initialPreferences,
  loadStorage,
  saveStorage,
  useChat,
  type ChatAction,
  type ChatState,
} from '@/store/chatStore';
import { DEFAULT_MODEL } from '@/constants';
import { STORAGE_KEY, STORAGE_VERSION } from '@/types';
import type { Chat, Message, UserPreferences } from '@/types';

function makeMessage(overrides: Partial<Message> = {}): Message {
  return {
    id: 'user-1',
    role: 'user',
    content: 'Hello',
    timestamp: 100,
    status: 'done',
    ...overrides,
  };
}

function makeChat(overrides: Partial<Chat> = {}): Chat {
  return {
    id: 'chat-1',
    title: 'New chat',
    createdAt: 100,
    updatedAt: 100,
    messages: [],
    ...overrides,
  };
}

function makeState(overrides: Partial<ChatState> = {}): ChatState {
  const chat = makeChat();
  return {
    ...emptyChatState,
    chats: [chat],
    activeChatId: chat.id,
    preferences: { ...initialPreferences },
    ...overrides,
  };
}

function storageData(chats: Chat[], preferences: UserPreferences = initialPreferences) {
  return { version: STORAGE_VERSION, chats, preferences };
}

describe('chatReducer', () => {
  it('creates, selects and clears errors', () => {
    const second = makeChat({ id: 'chat-2' });
    const created = chatReducer(makeState({ error: 'failed' }), { type: 'CREATE_CHAT', payload: second });
    expect(created.chats.map((chat) => chat.id)).toEqual(['chat-2', 'chat-1']);
    expect(created.activeChatId).toBe('chat-2');
    expect(created.error).toBeNull();
    const selected = chatReducer(created, { type: 'SELECT_CHAT', payload: 'chat-1' });
    expect(selected.activeChatId).toBe('chat-1');
  });

  it('initializes from storage data', () => {
    const chat = makeChat({ title: 'Stored' });
    const state = chatReducer(emptyChatState, { type: 'INIT', payload: storageData([chat]) });
    expect(state.activeChatId).toBe('chat-1');
    expect(state.chats[0]?.title).toBe('Stored');
    expect(state.isStreaming).toBe(false);
  });

  it('deletes the active chat and chooses the next one', () => {
    const state = makeState({
      chats: [makeChat(), makeChat({ id: 'chat-2' })],
      isStreaming: true,
      error: 'failed',
    });
    const next = chatReducer(state, { type: 'DELETE_CHAT', payload: 'chat-1' });
    expect(next.activeChatId).toBe('chat-2');
    expect(next.isStreaming).toBe(false);
    expect(next.error).toBeNull();
  });

  it('preserves the active chat when deleting another chat', () => {
    const state = makeState({ chats: [makeChat(), makeChat({ id: 'chat-2' })], isStreaming: true });
    const next = chatReducer(state, { type: 'DELETE_CHAT', payload: 'chat-2' });
    expect(next.activeChatId).toBe('chat-1');
    expect(next.isStreaming).toBe(true);
    expect(next.chats).toHaveLength(1);
  });

  it('renames chats and falls back for a blank title', () => {
    const renamed = chatReducer(makeState(), {
      type: 'RENAME_CHAT',
      payload: { id: 'chat-1', title: ' Renamed ' },
    });
    expect(renamed.chats[0]?.title).toBe('Renamed');
    const blank = chatReducer(renamed, {
      type: 'RENAME_CHAT',
      payload: { id: 'chat-1', title: '  ' },
    });
    expect(blank.chats[0]?.title).toBe('New chat');
    const missing = chatReducer(blank, {
      type: 'RENAME_CHAT',
      payload: { id: 'missing', title: 'Noop' },
    });
    expect(missing.chats[0]).toEqual(blank.chats[0]);
  });

  it.each([
    ['Hello world', 'Hello world'],
    ['  Multiple\n lines  ', 'Multiple lines'],
    ['x'.repeat(60), `${'x'.repeat(50)}…`],
    ['   ', 'New chat'],
  ])('adds a user message and creates title from %j', (content, title) => {
    const state = makeState();
    const next = chatReducer(state, {
      type: 'ADD_USER_MESSAGE',
      payload: { chatId: 'chat-1', message: makeMessage({ content }) },
    });
    expect(next.chats[0]?.title).toBe(title);
    expect(next.chats[0]?.messages).toHaveLength(1);
    expect(next.chats[0]?.updatedAt).toBeGreaterThan(100);
  });

  it('keeps a custom title when adding messages', () => {
    const state = makeState({ chats: [makeChat({ title: 'Custom' })] });
    const next = chatReducer(state, {
      type: 'ADD_USER_MESSAGE',
      payload: { chatId: 'chat-1', message: makeMessage() },
    });
    expect(next.chats[0]?.title).toBe('Custom');
  });

  it('runs a stream immutably from start through chunks to end', () => {
    const user = makeMessage();
    const assistant = makeMessage({ id: 'assistant-1', role: 'assistant', content: '', status: 'streaming' });
    const state = makeState({ chats: [makeChat({ messages: [user] })] });
    const started = chatReducer(state, { type: 'STREAM_START', payload: { chatId: 'chat-1', message: assistant } });
    expect(started.isStreaming).toBe(true);
    expect(started.chats[0]?.messages).toHaveLength(2);

    const chunk = chatReducer(started, {
      type: 'STREAM_CHUNK',
      payload: { chatId: 'chat-1', messageId: 'assistant-1', content: 'Hello' },
    });
    const more = chatReducer(chunk, {
      type: 'STREAM_CHUNK',
      payload: { chatId: 'chat-1', messageId: 'assistant-1', content: ' world' },
    });
    expect(more.chats[0]?.messages[1]?.content).toBe('Hello world');
    expect(started.chats[0]?.messages[1]?.content).toBe('');

    const ended = chatReducer(more, {
      type: 'STREAM_END',
      payload: { chatId: 'chat-1', messageId: 'assistant-1' },
    });
    expect(ended.isStreaming).toBe(false);
    expect(ended.chats[0]?.messages[1]?.status).toBe('done');
  });

  it('ignores chunks for unknown messages and non-assistant messages', () => {
    const user = makeMessage();
    const state = makeState({ chats: [makeChat({ messages: [user] })] });
    const unknown = chatReducer(state, {
      type: 'STREAM_CHUNK',
      payload: { chatId: 'chat-1', messageId: 'missing', content: 'no' },
    });
    expect(unknown.chats[0]).toBe(state.chats[0]);
    const wrongRole = chatReducer(state, {
      type: 'STREAM_CHUNK',
      payload: { chatId: 'chat-1', messageId: 'user-1', content: 'no' },
    });
    expect(wrongRole.chats[0]).toBe(state.chats[0]);
  });

  it('aborts the targeted assistant and ignores missing targets', () => {
    const assistant = makeMessage({ id: 'assistant-1', role: 'assistant', status: 'streaming' });
    const state = makeState({ chats: [makeChat({ messages: [assistant] })], isStreaming: true });
    const missing = chatReducer(state, {
      type: 'STREAM_ABORT',
      payload: { chatId: 'chat-1', messageId: 'missing' },
    });
    expect(missing.chats[0]).toBe(state.chats[0]);
    const aborted = chatReducer(state, {
      type: 'STREAM_ABORT',
      payload: { chatId: 'chat-1', messageId: 'assistant-1' },
    });
    expect(aborted.chats[0]?.messages[0]?.status).toBe('done');
    expect(aborted.isStreaming).toBe(false);
  });

  it('marks interrupted messages as errors and clears errors without changing chats', () => {
    const assistant = makeMessage({ id: 'assistant-1', role: 'assistant', status: 'streaming' });
    const state = makeState({ chats: [makeChat({ messages: [assistant] })], isStreaming: true });
    const failed = chatReducer(state, { type: 'SET_ERROR', payload: 'Offline' });
    expect(failed.error).toBe('Offline');
    expect(failed.isStreaming).toBe(false);
    expect(failed.chats[0]?.messages[0]?.status).toBe('error');
    const cleared = chatReducer(failed, { type: 'SET_ERROR', payload: null });
    expect(cleared.chats).toBe(failed.chats);
    expect(cleared.error).toBeNull();
  });

  it('branches regeneration at the selected assistant', () => {
    const messages = [
      makeMessage({ id: 'user-1' }),
      makeMessage({ id: 'assistant-1', role: 'assistant' }),
      makeMessage({ id: 'user-2', content: 'Later' }),
      makeMessage({ id: 'assistant-2', role: 'assistant' }),
    ];
    const state = makeState({ chats: [makeChat({ messages })], error: 'failed' });
    const next = chatReducer(state, {
      type: 'REGENERATE',
      payload: { chatId: 'chat-1', messageId: 'assistant-1' },
    });
    expect(next.chats[0]?.messages.map((message) => message.id)).toEqual(['user-1']);
    expect(next.error).toBeNull();
    const missing = chatReducer(state, {
      type: 'REGENERATE',
      payload: { chatId: 'chat-1', messageId: 'missing' },
    });
    expect(missing.chats[0]).toBe(state.chats[0]);
    const wrongRole = chatReducer(state, {
      type: 'REGENERATE',
      payload: { chatId: 'chat-1', messageId: 'user-1' },
    });
    expect(wrongRole.chats[0]).toBe(state.chats[0]);
  });

  it('edits a user message and removes the following branch', () => {
    const messages = [makeMessage(), makeMessage({ id: 'assistant-1', role: 'assistant' })];
    const state = makeState({ chats: [makeChat({ messages })] });
    const next = chatReducer(state, {
      type: 'EDIT_MESSAGE',
      payload: { chatId: 'chat-1', messageId: 'user-1', newContent: 'Edited' },
    });
    expect(next.chats[0]?.messages).toHaveLength(1);
    expect(next.chats[0]?.messages[0]?.content).toBe('Edited');
    const missing = chatReducer(state, {
      type: 'EDIT_MESSAGE',
      payload: { chatId: 'chat-1', messageId: 'assistant-1', newContent: 'Noop' },
    });
    expect(missing.chats[0]).toBe(state.chats[0]);
  });

  it('updates preferences and toggles the sidebar', () => {
    const state = makeState();
    const updated = chatReducer(state, {
      type: 'SET_PREFERENCES',
      payload: { theme: 'dark', temperature: 1.2, model: 'custom' },
    });
    expect(updated.preferences).toMatchObject({ theme: 'dark', temperature: 1.2, model: 'custom' });
    const toggled = chatReducer(updated, { type: 'TOGGLE_SIDEBAR' });
    expect(toggled.preferences.sidebarOpen).toBe(false);
  });

  it('returns state for an unknown action', () => {
    const state = makeState();
    const action = { type: 'UNKNOWN' } as unknown as ChatAction;
    expect(chatReducer(state, action)).toBe(state);
  });
});

describe('storage', () => {
  it('starts empty when storage has no data', () => {
    expect(loadStorage()).toBeNull();
    expect(createInitialState()).toEqual(emptyChatState);
  });

  it('loads valid data and resets interrupted message statuses', () => {
    const chat = makeChat({
      messages: [
        makeMessage({ status: 'streaming' }),
        makeMessage({ id: 'pending', status: 'pending' }),
        makeMessage({ id: 'failed', status: 'error' }),
      ],
    });
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(storageData([chat])));
    const state = createInitialState();
    expect(state.chats[0]?.messages.map((message) => message.status)).toEqual(['done', 'done', 'error']);
    expect(state.activeChatId).toBe('chat-1');
  });

  it.each(['{', 'null', '[]', JSON.stringify({ version: 999 }), JSON.stringify({ version: STORAGE_VERSION, chats: 'bad' })])(
    'rejects malformed storage %s',
    (raw) => {
      window.localStorage.setItem(STORAGE_KEY, raw);
      if (raw.includes('"chats":"bad"')) expect(loadStorage()?.chats).toEqual([]);
      else expect(loadStorage()).toBeNull();
    },
  );

  it('filters malformed chats and messages', () => {
    const valid = {
      ...makeChat(),
      messages: [makeMessage(), null, makeMessage({ timestamp: Number.NaN })],
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
      version: STORAGE_VERSION,
      chats: [null, { id: 4 }, valid],
      preferences: null,
    }));
    const data = loadStorage();
    expect(data?.chats).toHaveLength(1);
    expect(data?.chats[0]?.messages).toHaveLength(1);
    expect(data?.preferences).toEqual(initialPreferences);
  });

  it('normalizes invalid and out-of-range preferences', () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
      version: STORAGE_VERSION,
      chats: [],
      preferences: {
        theme: 'invalid',
        sidebarOpen: 'yes',
        systemPrompt: 4,
        temperature: 9,
        model: ' ',
      },
    }));
    expect(loadStorage()?.preferences).toEqual({ ...initialPreferences, temperature: 2 });
  });

  it('loads valid custom preferences and clamps low temperature', () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
      version: STORAGE_VERSION,
      chats: [],
      preferences: {
        theme: 'dark',
        sidebarOpen: false,
        systemPrompt: 'Brief',
        temperature: -2,
        model: 'custom-model',
      },
    }));
    expect(loadStorage()?.preferences).toEqual({
      theme: 'dark',
      sidebarOpen: false,
      systemPrompt: 'Brief',
      temperature: 0,
      model: 'custom-model',
    });
  });

  it('saves versioned data and handles quota errors', () => {
    const chat = makeChat();
    expect(saveStorage([chat], initialPreferences)).toBe(true);
    const saved: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null');
    expect(saved).toMatchObject({ version: STORAGE_VERSION });
    vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => { throw new DOMException('Full', 'QuotaExceededError'); });
    expect(saveStorage([chat], initialPreferences)).toBe(false);
  });
});

function Probe() {
  const { state, dispatch } = useChat();
  return (
    <div>
      <output data-testid="chat-count">{state.chats.length}</output>
      <output data-testid="theme">{state.preferences.theme}</output>
      <button onClick={() => dispatch({ type: 'SET_PREFERENCES', payload: { theme: 'dark' } })}>Dark</button>
      <button onClick={() => dispatch({ type: 'SET_PREFERENCES', payload: { theme: 'system' } })}>System</button>
      <button onClick={() => dispatch({ type: 'CREATE_CHAT', payload: makeChat() })}>Create</button>
    </div>
  );
}

describe('ChatProvider', () => {
  it('provides state, applies theme and persists changes', () => {
    render(<ChatProvider><Probe /></ChatProvider>);
    fireEvent.click(screen.getByText('Dark'));
    expect(screen.getByTestId('theme')).toHaveTextContent('dark');
    expect(document.documentElement).toHaveClass('dark');
    fireEvent.click(screen.getByText('Create'));
    expect(screen.getByTestId('chat-count')).toHaveTextContent('1');
    expect(window.localStorage.getItem(STORAGE_KEY)).toContain('chat-1');
    fireEvent.click(screen.getByText('System'));
    expect(document.documentElement).toHaveClass('light');
  });

  it('reacts to system theme changes only in system mode', () => {
    let listener: ((event: MediaQueryListEvent) => void) | undefined;
    const media = {
      matches: true,
      media: '(prefers-color-scheme: dark)',
      addEventListener: vi.fn((_type: string, callback: (event: MediaQueryListEvent) => void) => { listener = callback; }),
      removeEventListener: vi.fn(),
    } as unknown as MediaQueryList;
    vi.mocked(window.matchMedia).mockReturnValue(media);
    const { unmount } = render(<ChatProvider><Probe /></ChatProvider>);
    expect(document.documentElement).toHaveClass('dark');
    fireEvent.click(screen.getByText('Dark'));
    act(() => listener?.({ matches: false } as MediaQueryListEvent));
    expect(document.documentElement).toHaveClass('dark');
    fireEvent.click(screen.getByText('System'));
    Object.defineProperty(media, 'matches', { configurable: true, value: false });
    act(() => listener?.({ matches: false } as MediaQueryListEvent));
    expect(document.documentElement).toHaveClass('light');
    unmount();
    expect(media.removeEventListener).toHaveBeenCalled();
  });

  it('synchronizes storage events and handles reset and unrelated events', () => {
    render(<ChatProvider><Probe /></ChatProvider>);
    const data = JSON.stringify(storageData([makeChat()]));
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY, newValue: data })));
    expect(screen.getByTestId('chat-count')).toHaveTextContent('1');
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'other', newValue: null })));
    expect(screen.getByTestId('chat-count')).toHaveTextContent('1');
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY, newValue: '{bad' })));
    expect(screen.getByTestId('chat-count')).toHaveTextContent('1');
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY, newValue: null })));
    expect(screen.getByTestId('chat-count')).toHaveTextContent('0');
  });

  it('throws a helpful error outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Probe />)).toThrow('useChat must be used within a ChatProvider');
  });
});

it('uses the NVIDIA model by default', () => {
  expect(initialPreferences.model).toBe(DEFAULT_MODEL);
});
