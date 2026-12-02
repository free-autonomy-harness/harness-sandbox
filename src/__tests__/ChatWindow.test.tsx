import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatWindow } from '@/components/ChatWindow';
import { ChatProvider, initialPreferences } from '@/store/chatStore';
import { streamChat, type ChatOptions } from '@/services/ai';
import { STORAGE_KEY, STORAGE_VERSION, type Chat, type Message, type UserPreferences } from '@/types';

vi.mock('@/services/ai', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/ai')>();
  return { ...actual, streamChat: vi.fn() };
});

const streamMock = vi.mocked(streamChat);
let latestOptions: ChatOptions | undefined;

function makeMessage(overrides: Partial<Message>): Message {
  return {
    id: 'message-1',
    role: 'user',
    content: 'Question',
    timestamp: 1,
    status: 'done',
    ...overrides,
  };
}

function makeChat(overrides: Partial<Chat> = {}): Chat {
  return {
    id: 'chat-1',
    title: 'Question',
    createdAt: 1,
    updatedAt: 1,
    messages: [makeMessage({})],
    ...overrides,
  };
}

function seed(chats: Chat[], preferences: Partial<UserPreferences> = {}) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
    version: STORAGE_VERSION,
    chats,
    preferences: { ...initialPreferences, ...preferences },
  }));
}

function renderChat() {
  return render(<ChatProvider><ChatWindow /></ChatProvider>);
}

function captureOptions() {
  latestOptions = undefined;
  streamMock.mockImplementation((_messages, options) => {
    latestOptions = options;
    return Promise.resolve();
  });
}

function mobileMedia() {
  vi.mocked(window.matchMedia).mockImplementation((query: string) => ({
    matches: query.includes('max-width'),
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

beforeEach(() => {
  streamMock.mockReset();
  captureOptions();
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
  });
});

describe('ChatWindow', () => {
  it('renders a usable empty state without whitescreen', () => {
    renderChat();
    expect(screen.getByRole('heading', { level: 1, name: 'New chat' })).toBeInTheDocument();
    expect(screen.getByText('Start a new conversation')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Message' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Send message' })).toBeDisabled();
  });

  it('creates a chat and applies real stream callbacks', () => {
    renderChat();
    fireEvent.change(screen.getByRole('textbox', { name: 'Message' }), { target: { value: ' Hello world ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(streamMock).toHaveBeenCalledOnce();
    expect(latestOptions).toBeDefined();
    const [messages] = streamMock.mock.calls[0] ?? [];
    expect(messages?.map((message) => message.content)).toEqual(['Hello world']);
    expect(screen.getByRole('heading', { level: 1, name: 'Hello world' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop generating' })).toBeInTheDocument();

    act(() => latestOptions?.onChunk(' streamed'));
    act(() => latestOptions?.onChunk(' answer'));
    expect(screen.getByText('streamed answer')).toBeInTheDocument();
    act(() => latestOptions?.onEnd());
    expect(screen.getByRole('textbox', { name: 'Message' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Send message' })).toBeInTheDocument();
  });

  it('sends starter prompts immediately', () => {
    renderChat();
    fireEvent.click(screen.getByRole('button', { name: /Explain quantum computing/ }));
    expect(streamMock).toHaveBeenCalledOnce();
    expect(streamMock.mock.calls[0]?.[0][0]?.content).toContain('quantum computing');
  });

  it('aborts generation and ignores late callbacks', () => {
    renderChat();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Question' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    const options = latestOptions;
    fireEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
    expect(options?.signal?.aborted).toBe(true);
    expect(screen.getByRole('textbox')).toBeEnabled();
    act(() => options?.onChunk('late'));
    act(() => options?.onEnd());
    expect(screen.queryByText('late')).not.toBeInTheDocument();
  });

  it('aborts the active request on unmount', () => {
    const { unmount } = renderChat();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Question' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    const signal = latestOptions?.signal;
    unmount();
    expect(signal?.aborted).toBe(true);
  });

  it('shows network errors and retries without a duplicate failed message', () => {
    renderChat();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Question' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    act(() => latestOptions?.onError('Network unavailable'));
    expect(screen.getByRole('alert')).toHaveTextContent('Network unavailable');
    expect(screen.getByText(/Response interrupted/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(streamMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(streamMock.mock.calls[1]?.[0].map((message) => message.role)).toEqual(['user']);
  });

  it('regenerates from the selected branch without sending the old answer', () => {
    seed([makeChat({
      messages: [
        makeMessage({ id: 'user-1', content: 'First' }),
        makeMessage({ id: 'answer-1', role: 'assistant', content: 'Old answer' }),
        makeMessage({ id: 'user-2', content: 'Later' }),
        makeMessage({ id: 'answer-2', role: 'assistant', content: 'Later answer' }),
      ],
    })]);
    renderChat();
    fireEvent.click(screen.getAllByRole('button', { name: 'Regenerate response' })[0] as HTMLElement);
    expect(streamMock).toHaveBeenCalledOnce();
    expect(streamMock.mock.calls[0]?.[0].map((message) => message.content)).toEqual(['First']);
    expect(screen.queryByText('Later')).not.toBeInTheDocument();
    act(() => latestOptions?.onChunk('New answer'));
    expect(screen.getByText('New answer')).toBeInTheDocument();
  });

  it('edits a user message and regenerates the truncated branch', () => {
    seed([makeChat({
      messages: [
        makeMessage({ id: 'user-1', content: 'Original' }),
        makeMessage({ id: 'answer-1', role: 'assistant', content: 'Answer' }),
      ],
    })]);
    renderChat();
    fireEvent.click(screen.getByRole('button', { name: 'Edit message' }));
    fireEvent.change(screen.getByLabelText('Edit message content'), { target: { value: 'Edited' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save and regenerate' }));
    expect(streamMock.mock.calls[0]?.[0].map((message) => message.content)).toEqual(['Edited']);
    expect(screen.getByText('Edited')).toBeInTheDocument();
  });

  it('copies assistant responses', async () => {
    seed([makeChat({
      messages: [makeMessage({ id: 'answer-1', role: 'assistant', content: 'Copy me' })],
    })]);
    renderChat();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy response' }));
      await Promise.resolve();
    });
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('Copy me');
  });

  it('updates provider settings used by subsequent streams', () => {
    renderChat();
    fireEvent.click(screen.getByRole('button', { name: 'Open settings' }));
    fireEvent.change(screen.getByLabelText('Model'), { target: { value: 'custom-model' } });
    fireEvent.change(screen.getByLabelText('System prompt'), { target: { value: 'Be concise' } });
    fireEvent.change(screen.getByLabelText('Temperature'), { target: { value: '1.3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(document.documentElement).toHaveClass('dark');

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Question' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(latestOptions).toMatchObject({ model: 'custom-model', systemPrompt: 'Be concise', temperature: 1.3 });
  });

  it('creates and deletes chats through the unified layout', () => {
    seed([makeChat()]);
    renderChat();
    fireEvent.click(screen.getByRole('button', { name: 'New chat' }));
    expect(screen.getByText('Start a new conversation')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Question' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Question' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.queryByRole('button', { name: 'Question' })).not.toBeInTheDocument();
  });

  it('opens and closes the mobile drawer and focuses the composer with slash', () => {
    mobileMedia();
    seed([makeChat()]);
    renderChat();
    expect(screen.getByRole('complementary', { hidden: true })).toHaveClass('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Open chat history' }));
    expect(screen.getByRole('complementary')).toHaveClass('flex');
    fireEvent.click(screen.getByRole('button', { name: 'Close chat history' }));
    expect(screen.getByRole('complementary', { hidden: true })).toHaveClass('hidden');
    fireEvent.keyDown(document, { key: '/' });
    expect(screen.getByRole('textbox', { name: 'Message' })).toHaveFocus();
  });

  it('starts a fresh chat with the keyboard shortcut and aborts its stream', () => {
    seed([makeChat()]);
    renderChat();
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    expect(screen.getByText('Start a new conversation')).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'New question' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    const signal = latestOptions?.signal;
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(signal?.aborted).toBe(true);
  });
});
