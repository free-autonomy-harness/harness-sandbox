import {
  createContext,
  useContext,
  useEffect,
  useReducer,
  type ReactNode,
} from 'react';
import { DEFAULT_MODEL } from '@/constants';
import { STORAGE_KEY, STORAGE_VERSION } from '@/types';
import type {
  Chat,
  Message,
  MessageStatus,
  Role,
  StorageData,
  Theme,
  UserPreferences,
} from '@/types';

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
  | { type: 'STREAM_CHUNK'; payload: { chatId: string; messageId: string; content: string } }
  | { type: 'STREAM_END' | 'STREAM_ABORT'; payload: { chatId: string; messageId: string } }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'REGENERATE'; payload: { chatId: string; messageId: string } }
  | { type: 'EDIT_MESSAGE'; payload: { chatId: string; messageId: string; newContent: string } }
  | { type: 'SET_PREFERENCES'; payload: Partial<UserPreferences> }
  | { type: 'TOGGLE_SIDEBAR' };

export const initialPreferences: UserPreferences = {
  theme: 'system',
  sidebarOpen: true,
  systemPrompt: '',
  temperature: 0.7,
  model: DEFAULT_MODEL,
};

export const emptyChatState: ChatState = {
  chats: [],
  activeChatId: null,
  preferences: initialPreferences,
  isStreaming: false,
  error: null,
};

const ChatContext = createContext<{
  state: ChatState;
  dispatch: React.Dispatch<ChatAction>;
} | null>(null);

export function useChat() {
  const context = useContext(ChatContext);
  if (!context) throw new Error('useChat must be used within a ChatProvider');
  return context;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isRole(value: unknown): value is Role {
  return value === 'user' || value === 'assistant' || value === 'system';
}

function isStatus(value: unknown): value is MessageStatus {
  return value === 'pending' || value === 'streaming' || value === 'done' || value === 'error';
}

function isTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function parseMessage(value: unknown): Message | null {
  if (!isRecord(value) || typeof value.id !== 'string' || !isRole(value.role)) return null;
  if (typeof value.content !== 'string' || !isTimestamp(value.timestamp) || !isStatus(value.status)) {
    return null;
  }
  return {
    id: value.id,
    role: value.role,
    content: value.content,
    timestamp: value.timestamp,
    status: value.status === 'streaming' || value.status === 'pending' ? 'done' : value.status,
  };
}

function parseChat(value: unknown): Chat | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.title !== 'string') {
    return null;
  }
  if (!isTimestamp(value.createdAt) || !isTimestamp(value.updatedAt) || !Array.isArray(value.messages)) {
    return null;
  }
  const messages = value.messages
    .map(parseMessage)
    .filter((message): message is Message => message !== null);
  return {
    id: value.id,
    title: value.title,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    messages,
  };
}

function parsePreferences(value: unknown): UserPreferences {
  if (!isRecord(value)) return initialPreferences;
  const theme: Theme = value.theme === 'dark' || value.theme === 'light' || value.theme === 'system'
    ? value.theme
    : initialPreferences.theme;
  return {
    theme,
    sidebarOpen: typeof value.sidebarOpen === 'boolean'
      ? value.sidebarOpen
      : initialPreferences.sidebarOpen,
    systemPrompt: typeof value.systemPrompt === 'string' ? value.systemPrompt : '',
    temperature: typeof value.temperature === 'number' && Number.isFinite(value.temperature)
      ? Math.min(2, Math.max(0, value.temperature))
      : initialPreferences.temperature,
    model: typeof value.model === 'string' && value.model.trim()
      ? value.model
      : initialPreferences.model,
  };
}

function parseStorage(raw: string | null): StorageData | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value) || value.version !== STORAGE_VERSION) return null;
    const chats = Array.isArray(value.chats)
      ? value.chats.map(parseChat).filter((chat): chat is Chat => chat !== null)
      : [];
    return {
      version: STORAGE_VERSION,
      chats,
      preferences: parsePreferences(value.preferences),
    };
  } catch {
    return null;
  }
}

function browserStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function loadStorage(): StorageData | null {
  try {
    return parseStorage(browserStorage()?.getItem(STORAGE_KEY) ?? null);
  } catch {
    return null;
  }
}

export function saveStorage(chats: Chat[], preferences: UserPreferences): boolean {
  try {
    const storage = browserStorage();
    if (!storage) return false;
    const data: StorageData = { version: STORAGE_VERSION, chats, preferences };
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    // Quota and privacy-mode errors leave history available in memory.
    return false;
  }
}

function stateFromStorage(data: StorageData): ChatState {
  return {
    chats: data.chats,
    activeChatId: data.chats[0]?.id ?? null,
    preferences: { ...initialPreferences, ...data.preferences },
    isStreaming: false,
    error: null,
  };
}

export function createInitialState(): ChatState {
  const data = loadStorage();
  return data ? stateFromStorage(data) : emptyChatState;
}

function updateChat(state: ChatState, chatId: string, update: (chat: Chat) => Chat): Chat[] {
  return state.chats.map((chat) => chat.id === chatId ? update(chat) : chat);
}

function autoTitle(content: string): string {
  const text = content.trim().replace(/\s+/g, ' ');
  if (!text) return 'New chat';
  return text.length > 50 ? `${text.slice(0, 50).trimEnd()}…` : text;
}

function setMessageStatus(chat: Chat, messageId: string, status: MessageStatus): Chat {
  let found = false;
  const messages = chat.messages.map((message) => {
    if (message.id !== messageId || message.role !== 'assistant') return message;
    found = true;
    return { ...message, status, timestamp: Date.now() };
  });
  return found ? { ...chat, messages, updatedAt: Date.now() } : chat;
}

export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case 'INIT':
      return stateFromStorage(action.payload);
    case 'CREATE_CHAT':
      return {
        ...state,
        chats: [action.payload, ...state.chats],
        activeChatId: action.payload.id,
        error: null,
      };
    case 'SELECT_CHAT':
      return { ...state, activeChatId: action.payload, error: null };
    case 'DELETE_CHAT': {
      const chats = state.chats.filter((chat) => chat.id !== action.payload);
      const deletedActive = state.activeChatId === action.payload;
      return {
        ...state,
        chats,
        activeChatId: deletedActive ? chats[0]?.id ?? null : state.activeChatId,
        isStreaming: deletedActive ? false : state.isStreaming,
        error: deletedActive ? null : state.error,
      };
    }
    case 'RENAME_CHAT':
      return {
        ...state,
        chats: updateChat(state, action.payload.id, (chat) => ({
          ...chat,
          title: action.payload.title.trim() || 'New chat',
          updatedAt: Date.now(),
        })),
      };
    case 'ADD_USER_MESSAGE':
      return {
        ...state,
        error: null,
        chats: updateChat(state, action.payload.chatId, (chat) => ({
          ...chat,
          messages: [...chat.messages, action.payload.message],
          updatedAt: Date.now(),
          title: chat.title === 'New chat' ? autoTitle(action.payload.message.content) : chat.title,
        })),
      };
    case 'STREAM_START':
      return {
        ...state,
        chats: updateChat(state, action.payload.chatId, (chat) => ({
          ...chat,
          messages: [...chat.messages, action.payload.message],
          updatedAt: Date.now(),
        })),
        isStreaming: true,
        error: null,
      };
    case 'STREAM_CHUNK':
      return {
        ...state,
        chats: updateChat(state, action.payload.chatId, (chat) => {
          let found = false;
          const messages = chat.messages.map((message) => {
            if (message.id !== action.payload.messageId || message.role !== 'assistant') return message;
            found = true;
            return {
              ...message,
              content: message.content + action.payload.content,
              status: 'streaming' as const,
              timestamp: Date.now(),
            };
          });
          return found ? { ...chat, messages, updatedAt: Date.now() } : chat;
        }),
      };
    case 'STREAM_END':
    case 'STREAM_ABORT':
      return {
        ...state,
        chats: updateChat(state, action.payload.chatId, (chat) =>
          setMessageStatus(chat, action.payload.messageId, 'done')),
        isStreaming: false,
      };
    case 'SET_ERROR':
      return {
        ...state,
        chats: action.payload === null ? state.chats : state.chats.map((chat) => ({
          ...chat,
          messages: chat.messages.map((message) => message.status === 'streaming'
            ? { ...message, status: 'error' as const }
            : message),
        })),
        error: action.payload,
        isStreaming: false,
      };
    case 'REGENERATE':
      return {
        ...state,
        error: null,
        chats: updateChat(state, action.payload.chatId, (chat) => {
          const index = chat.messages.findIndex((message) =>
            message.id === action.payload.messageId && message.role === 'assistant');
          return index < 0 ? chat : { ...chat, messages: chat.messages.slice(0, index), updatedAt: Date.now() };
        }),
      };
    case 'EDIT_MESSAGE':
      return {
        ...state,
        error: null,
        chats: updateChat(state, action.payload.chatId, (chat) => {
          const index = chat.messages.findIndex((message) =>
            message.id === action.payload.messageId && message.role === 'user');
          if (index < 0) return chat;
          const messages = chat.messages.slice(0, index + 1);
          messages[index] = {
            ...messages[index],
            content: action.payload.newContent,
            timestamp: Date.now(),
            status: 'done',
          };
          return { ...chat, messages, updatedAt: Date.now() };
        }),
      };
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
  const [state, dispatch] = useReducer(chatReducer, undefined, createInitialState);

  useEffect(() => {
    saveStorage(state.chats, state.preferences);
  }, [state.chats, state.preferences]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      const data = parseStorage(event.newValue);
      if (data) dispatch({ type: 'INIT', payload: data });
      if (event.newValue === null) {
        dispatch({
          type: 'INIT',
          payload: { version: STORAGE_VERSION, chats: [], preferences: initialPreferences },
        });
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = (theme: Theme) => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches);
      root.classList.toggle('dark', dark);
      root.classList.toggle('light', !dark);
    };
    apply(state.preferences.theme);
    const onChange = () => {
      if (state.preferences.theme === 'system') apply('system');
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [state.preferences.theme]);

  return <ChatContext.Provider value={{ state, dispatch }}>{children}</ChatContext.Provider>;
}
