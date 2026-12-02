export type Role = 'user' | 'assistant' | 'system';
export type MessageStatus = 'pending' | 'streaming' | 'done' | 'error';
export type Theme = 'light' | 'dark' | 'system';

export interface Message {
  id: string;
  role: Role;
  content: string;
  timestamp: number;
  status: MessageStatus;
}

export interface Chat {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: Message[];
}

export interface UserPreferences {
  theme: Theme;
  sidebarOpen: boolean;
  systemPrompt: string;
  temperature: number;
  model: string;
}

export interface StorageData {
  version: number;
  chats: Chat[];
  preferences: UserPreferences;
}

export const STORAGE_VERSION = 1;
export const STORAGE_KEY = 'nim_chat_v1';
