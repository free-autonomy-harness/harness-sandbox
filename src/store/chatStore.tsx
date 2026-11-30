import { createContext, useContext, useCallback, useEffect, useReducer, type ReactNode } from 'react';
import type {
  Chat,
  Message,
  MessageStatus,
  Role,
  StorageData,
  UserPreferences,
  Theme,
} from '@/types';
import { STORAGE_KEY, STORAGE_VERSION } from '@/types';

export interface ChatState {
  chats: Chat[];
  activeChatId: string | null;
  preferences: UserPreferences;
  isStreaming: boolean;
  error: string | null;
}

export type ChatAction =
  | { type: 'INIT'; payload: StorageData }
  | { type: 'CREATE_CHAT'; payload: Chat }
  | { type: 'SELECT_CHAT'; payload: string }
  | { type: 'DELETE_CHAT'; payload: string }
  | { type: 'RENAME_CHAT'; payload: { id: string; title: string } }
  | { type: 'ADD_USER_MESSAGE'; payload: { chatId: string; message: Message } }
  | { type: 'STREAM_START'; payload: { chatId: string; message: Message } }
  | { type: 'STREAM_CHUNK'; payload: { chatId: string; content: string } }
  | { type: 'STREAM_END'; payload: { chatId: string } }
  | { type: 'STREAM_ABORT'; payload: { chatId: string } }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'REGENERATE'; payload: { chatId: string } }
  | { type: 'EDIT_MESSAGE'; payload: { chatId: string; messageId: string; newContent: string } }
  | { type: 'SET_PREFERENCES'; payload: Partial<UserPreferences> }
  | { type: 'TOGGLE_SIDEBAR' };

export const initialPreferences: UserPreferences = {
  theme: 'system',
  sidebarOpen: true,
  systemPrompt: '',
  temperature: 0.7,
};

const ChatContext = createContext<{
  state: ChatState;
  dispatch: React.Dispatch<ChatAction>;
} | null>(null);

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return ctx;
}

function generateId(): string {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function newMessage(role: Role, content = '', status: MessageStatus = 'done'): Message {
  return { id: generateId(), role, content, timestamp: Date.now(), status };
}

function newChat(title = 'New chat'): Chat {
  return {
    id: generateId(),
    title,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    messages: [],
  };
}

function autoTitle(firstUserContent: string): string {
  const text = firstUserContent.trim().replace(/\s+/g, ' ');
  if (!text) return 'New chat';
  return text.length > 50 ? text.slice(0, 50).trimEnd() + '…' : text;
}

function loadStorage(): StorageData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data.version !== 'number') return null;
    return data as StorageData;
  } catch {
    return null;
  }
}

function saveStorage(chats: Chat[], preferences: UserPreferences): void {
  try {
    const data: StorageData = { version: STORAGE_VERSION, chats, preferences };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    // QuotaExceededError / private-mode: persist best-effort, never crash the app.
    if (err instanceof DOMException && err.name === 'QuotaExceededError') {
      // Intentionally ignore; history stays in memory for this session.
    }
  }
}

function reducer(state: ChatState, action: ChatAction): ChatState {
  const now = Date.now();

  switch (action.type) {
    case 'INIT': {
      return {
        chats: action.payload.chats ?? [],
        preferences: action.payload.preferences ?? initialPreferences,
        activeChatId: action.payload.chats?.[0]?.id ?? null,
        isStreaming: false,
        error: null,
      };
    }
    case 'CREATE_CHAT': {
      const chat = action.payload;
      return {
        ...state,
        chats: [chat, ...state.chats],
        activeChatId: chat.id,
      };
    }
    case 'SELECT_CHAT':
      return { ...state, activeChatId: action.payload };
    case 'DELETE_CHAT': {
      const id = action.payload;
      const next = state.chats.filter((c) => c.id !== id);
      return {
        ...state,
        chats: next,
        activeChatId: state.activeChatId === id ? (next[0]?.id ?? null) : state.activeChatId,
      };
    }
    case 'RENAME_CHAT': {
      const next = state.chats.map((c) =>
        c.id === action.payload.id ? { ...c, title: action.payload.title, updatedAt: now } : c,
      );
      return { ...state, chats: next };
    }
    case 'ADD_USER_MESSAGE': {
      const { chatId, message } = action.payload;
      const next = state.chats.map((c) => {
        if (c.id !== chatId) return c;
        return {
          ...c,
          messages: [...c.messages, message],
          updatedAt: now,
          title: c.title === 'New chat' ? autoTitle(message.content) : c.title,
        };
      });
      return { ...state, chats: next };
    }
    case 'STREAM_START': {
      const { chatId, message } = action.payload;
      const next = state.chats.map((c) => {
        if (c.id !== chatId) return c;
        return { ...c, messages: [...c.messages, message], updatedAt: now };
      });
      return { ...state, chats: next, isStreaming: true, error: null };
    }
    case 'STREAM_CHUNK': {
      const { chatId, content } = action.payload;
      const next = state.chats.map((c) => {
        if (c.id !== chatId) return c;
        const messages = [...c.messages];
        const last = messages[messages.length - 1];
        if (last && last.role === 'assistant') {
          last.content = last.content + content;
          last.status = 'streaming';
          last.timestamp = now;
        }
        return { ...c, messages, updatedAt: now };
      });
      return { ...state, chats: next, isStreaming: true };
    }
    case 'STREAM_END': {
      const { chatId } = action.payload;
      const next = state.chats.map((c) => {
        if (c.id !== chatId) return c;
        const messages = [...c.messages];
        const last = messages[messages.length - 1];
        if (last && last.role === 'assistant' && last.status === 'streaming') {
          last.status = 'done';
          last.timestamp = now;
        }
        return { ...c, messages, updatedAt: now };
      });
      return { ...state, chats: next, isStreaming: false };
    }
    case 'STREAM_ABORT': {
      const { chatId } = action.payload;
      const next = state.chats.map((c) => {
        if (c.id !== chatId) return c;
        const messages = [...c.messages];
        const last = messages[messages.length - 1];
        if (last && last.role === 'assistant' && last.status === 'streaming') {
          last.status = 'done';
          last.timestamp = now;
        }
        return { ...c, messages, updatedAt: now };
      });
      return { ...state, chats: next, isStreaming: false };
    }
    case 'SET_ERROR':
      return { ...state, error: action.payload, isStreaming: false };
    case 'REGENERATE': {
      const { chatId } = action.payload;
      const next = state.chats.map((c) => {
        if (c.id !== chatId) return c;
        const messages = [...c.messages];
        let cut = messages.length;
        while (cut > 0 && messages[cut - 1].role === 'assistant') cut--;
        return { ...c, messages: messages.slice(0, cut), updatedAt: now };
      });
      return { ...state, chats: next };
    }
    case 'EDIT_MESSAGE': {
      const { chatId, messageId, newContent } = action.payload;
      const next = state.chats.map((c) => {
        if (c.id !== chatId) return c;
        const messages = [...c.messages];
        const idx = messages.findIndex((m) => m.id === messageId);
        if (idx === -1) return c;
        messages[idx] = { ...messages[idx], content: newContent, timestamp: now, status: 'done' };
        return { ...c, messages: messages.slice(0, idx + 1), updatedAt: now };
      });
      return { ...state, chats: next };
    }
    case 'SET_PREFERENCES':
      return { ...state, preferences: { ...state.preferences, ...action.payload } };
    case 'TOGGLE_SIDEBAR':
      return {
        ...state,
        preferences: { ...state.preferences, sidebarOpen: !state.preferences.sidebarOpen },
      };
    default:
      return state;
  }
}

export function ChatProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, {
    chats: [],
    activeChatId: null,
    preferences: initialPreferences,
    isStreaming: false,
    error: null,
  });

  useEffect(() => {
    const data = loadStorage();
    if (data) dispatch({ type: 'INIT', payload: data });
  }, []);

  useEffect(() => {
    if (state.chats.length > 0 || state.activeChatId !== null) {
      saveStorage(state.chats, state.preferences);
    }
  }, [state.chats, state.preferences]);

  useEffect(() => {
    const root = document.documentElement;
    const apply = (t: Theme) => {
      root.classList.remove('light', 'dark');
      if (t === 'dark') {
        root.classList.add('dark');
      } else if (t === 'light') {
        root.classList.add('light');
      } else {
        const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        root.classList.add(systemDark ? 'dark' : 'light');
      }
    };
    apply(state.preferences.theme);

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => {
      if (state.preferences.theme === 'system') apply('system');
    };
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [state.preferences.theme]);

  return (
    <ChatContext.Provider value={{ state, dispatch }}>{children}</ChatContext.Provider>
  );
}
