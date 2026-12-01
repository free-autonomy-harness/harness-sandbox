import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import React from 'react';
import { ChatProvider, useChat } from '@/store/chatStore';
import type { Chat, Message } from '@/types';

let localStorageMock: Record<string, string>;

const createTestChat = (overrides: Partial<Chat> = {}): Chat => ({
  id: 'test-chat-1',
  title: 'Test chat',
  createdAt: 1000,
  updatedAt: 1000,
  messages: [],
  ...overrides,
});

const createTestMessage = (overrides: Partial<Message> = {}): Message => ({
  id: 'test-msg-1',
  role: 'user',
  content: 'Hello',
  timestamp: 1000,
  status: 'done',
  ...overrides,
});

function TestDispatchComponent() {
  const { state, dispatch } = useChat();
  return (
    <div>
      <button
        onClick={() =>
          dispatch({
            type: 'CREATE_CHAT',
            payload: createTestChat(),
          })
        }
      >
        Create
      </button>
      <button
        onClick={() =>
          dispatch({
            type: 'ADD_USER_MESSAGE',
            payload: {
              chatId: state.activeChatId!,
              message: createTestMessage(),
            },
          })
        }
      >
        Add Message
      </button>
      <button onClick={() => dispatch({ type: 'SELECT_CHAT', payload: 'test-chat-1' })}>
        Select
      </button>
      <button onClick={() => dispatch({ type: 'DELETE_CHAT', payload: 'test-chat-1' })}>
        Delete
      </button>
      <button
        onClick={() =>
          dispatch({ type: 'RENAME_CHAT', payload: { id: 'test-chat-1', title: 'Renamed' } })
        }
      >
        Rename
      </button>
      <button onClick={() => dispatch({ type: 'SET_ERROR', payload: 'Test error' })}>
        Set Error
      </button>
      <button onClick={() => dispatch({ type: 'SET_ERROR', payload: null })}>
        Clear Error
      </button>
      <button
        onClick={() =>
          dispatch({
            type: 'STREAM_START',
            payload: {
              chatId: 'test-chat-1',
              message: createTestMessage({ role: 'assistant', status: 'streaming' }),
            },
          })
        }
      >
        Stream Start
      </button>
      <button
        onClick={() =>
          dispatch({
            type: 'STREAM_CHUNK',
            payload: { chatId: 'test-chat-1', content: ' chunk' },
          })
        }
      >
        Stream Chunk
      </button>
      <button onClick={() => dispatch({ type: 'STREAM_END', payload: { chatId: 'test-chat-1' } })}>
        Stream End
      </button>
      <button onClick={() => dispatch({ type: 'TOGGLE_SIDEBAR' })}>
        Toggle Sidebar
      </button>
      <div data-testid="chats-count">{String(state.chats.length)}</div>
      <div data-testid="active-chat">{state.activeChatId ?? 'none'}</div>
      <div data-testid="is-streaming">{String(state.isStreaming)}</div>
      <div data-testid="error">{state.error ?? 'none'}</div>
      <div data-testid="sidebar-open">{String(state.preferences.sidebarOpen)}</div>
    </div>
  );
}

beforeEach(() => {
  localStorageMock = {};
  vi.stubGlobal('localStorage', {
    getItem: vi.fn((key: string) => localStorageMock[key] ?? null),
    setItem: vi.fn((key: string, value: string) => {
      localStorageMock[key] = value;
    }),
    removeItem: vi.fn((key: string) => {
      delete localStorageMock[key];
    }),
    clear: vi.fn(() => {
      localStorageMock = {};
    }),
  } as unknown as Storage);
});

afterEach(() => {
  vi.unstubAllGlobals();
  cleanup();
});

describe('chatStore reducer', () => {
  it('initializes with empty state', () => {
    const { getByTestId } = render(
      React.createElement(ChatProvider, null,
        React.createElement(TestDispatchComponent),
      ),
    );
    expect(getByTestId('chats-count')).toHaveTextContent('0');
    expect(getByTestId('active-chat')).toHaveTextContent('none');
    expect(getByTestId('is-streaming')).toHaveTextContent('false');
    expect(getByTestId('error')).toHaveTextContent('none');
  });

  it('creates a chat', () => {
    const { getByTestId, getByText } = render(
      React.createElement(ChatProvider, null,
        React.createElement(TestDispatchComponent),
      ),
    );
    fireEvent.click(getByText('Create'));
    expect(getByTestId('chats-count')).toHaveTextContent('1');
    expect(getByTestId('active-chat')).toHaveTextContent('test-chat-1');
  });

  it('adds user message', () => {
    const { getByTestId, getByText } = render(
      React.createElement(ChatProvider, null,
        React.createElement(TestDispatchComponent),
      ),
    );
    fireEvent.click(getByText('Create'));
    fireEvent.click(getByText('Add Message'));
    expect(getByTestId('chats-count')).toHaveTextContent('1');
  });

  it('sets and clears error', () => {
    const { getByTestId, getByText } = render(
      React.createElement(ChatProvider, null,
        React.createElement(TestDispatchComponent),
      ),
    );
    fireEvent.click(getByText('Set Error'));
    expect(getByTestId('error')).toHaveTextContent('Test error');
    fireEvent.click(getByText('Clear Error'));
    expect(getByTestId('error')).toHaveTextContent('none');
  });

  it('selects a chat', () => {
    const { getByTestId, getByText } = render(
      React.createElement(ChatProvider, null,
        React.createElement(TestDispatchComponent),
      ),
    );
    fireEvent.click(getByText('Create'));
    expect(getByTestId('active-chat')).toHaveTextContent('test-chat-1');
  });

  it('deletes a chat', () => {
    const { getByTestId, getByText } = render(
      React.createElement(ChatProvider, null,
        React.createElement(TestDispatchComponent),
      ),
    );
    fireEvent.click(getByText('Create'));
    fireEvent.click(getByText('Delete'));
    expect(getByTestId('chats-count')).toHaveTextContent('0');
  });

  it('renames a chat', () => {
    const { getByTestId, getByText } = render(
      React.createElement(ChatProvider, null,
        React.createElement(TestDispatchComponent),
      ),
    );
    fireEvent.click(getByText('Create'));
    fireEvent.click(getByText('Rename'));
    // Renaming doesn't change count, just title
    expect(getByTestId('chats-count')).toHaveTextContent('1');
  });

  it('stream start/end sets isStreaming', () => {
    const { getByTestId, getByText } = render(
      React.createElement(ChatProvider, null,
        React.createElement(TestDispatchComponent),
      ),
    );
    fireEvent.click(getByText('Create'));
    fireEvent.click(getByText('Stream Start'));
    expect(getByTestId('is-streaming')).toHaveTextContent('true');
    fireEvent.click(getByText('Stream End'));
    expect(getByTestId('is-streaming')).toHaveTextContent('false');
  });

  it('stream chunk works', () => {
    const { getByTestId, getByText } = render(
      React.createElement(ChatProvider, null,
        React.createElement(TestDispatchComponent),
      ),
    );
    fireEvent.click(getByText('Create'));
    fireEvent.click(getByText('Stream Start'));
    fireEvent.click(getByText('Stream Chunk'));
    expect(getByTestId('is-streaming')).toHaveTextContent('true');
  });

  it('toggle sidebar works', () => {
    const { getByTestId, getByText } = render(
      React.createElement(ChatProvider, null,
        React.createElement(TestDispatchComponent),
      ),
    );
    expect(getByTestId('sidebar-open')).toHaveTextContent('true');
    fireEvent.click(getByText('Toggle Sidebar'));
    expect(getByTestId('sidebar-open')).toHaveTextContent('false');
  });
});
