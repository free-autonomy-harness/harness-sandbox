import { act, fireEvent, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useAutoScroll } from '@/hooks/useAutoScroll';
import { useComposerScroll } from '@/hooks/useComposerScroll';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { useMediaQuery } from '@/hooks/useMediaQuery';

function mediaList(matches: boolean, onListener?: (listener: (event: MediaQueryListEvent) => void) => void) {
  return {
    matches,
    media: '(max-width: 767px)',
    addEventListener: vi.fn((_type: string, listener: (event: MediaQueryListEvent) => void) => onListener?.(listener)),
    removeEventListener: vi.fn(),
  } as unknown as MediaQueryList;
}

describe('useMediaQuery', () => {
  it('tracks media changes and query replacement', () => {
    let mobileListener: ((event: MediaQueryListEvent) => void) | undefined;
    let desktopListener: ((event: MediaQueryListEvent) => void) | undefined;
    const mobile = mediaList(true, (listener) => { mobileListener = listener; });
    const desktop = mediaList(false, (listener) => { desktopListener = listener; });
    vi.mocked(window.matchMedia).mockImplementation((query) => query.includes('767') ? mobile : desktop);
    const { result, rerender, unmount } = renderHook(({ query }) => useMediaQuery(query), {
      initialProps: { query: '(max-width: 767px)' },
    });
    expect(result.current).toBe(true);
    act(() => mobileListener?.({ matches: false } as MediaQueryListEvent));
    expect(result.current).toBe(false);
    rerender({ query: '(min-width: 1024px)' });
    expect(result.current).toBe(false);
    expect(mobile.removeEventListener).toHaveBeenCalled();
    act(() => desktopListener?.({ matches: true } as MediaQueryListEvent));
    expect(result.current).toBe(true);
    unmount();
    expect(desktop.removeEventListener).toHaveBeenCalled();
  });
});

describe('useKeyboardShortcuts', () => {
  it('handles new chat, stop and composer focus shortcuts', () => {
    const onNewChat = vi.fn();
    const onStop = vi.fn();
    const onFocusComposer = vi.fn();
    const { unmount } = renderHook(() => useKeyboardShortcuts({ onNewChat, onStop, onFocusComposer }));
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.keyDown(document, { key: '/' });
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true, shiftKey: true });
    expect(onNewChat).toHaveBeenCalledOnce();
    expect(onStop).toHaveBeenCalledOnce();
    expect(onFocusComposer).toHaveBeenCalledOnce();
    unmount();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onStop).toHaveBeenCalledOnce();
  });

  it('uses the latest handlers and ignores editing targets or disabled mode', () => {
    const first = vi.fn();
    const latest = vi.fn();
    const onFocusComposer = vi.fn();
    const { rerender } = renderHook(({ onNewChat, enabled }) =>
      useKeyboardShortcuts({ onNewChat, onFocusComposer }, enabled), {
      initialProps: { onNewChat: first, enabled: true },
    });
    rerender({ onNewChat: latest, enabled: true });
    fireEvent.keyDown(document, { key: 'K', metaKey: true });
    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledOnce();
    const input = document.createElement('textarea');
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: '/' });
    expect(onFocusComposer).not.toHaveBeenCalled();
    input.remove();
    rerender({ onNewChat: latest, enabled: false });
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    expect(latest).toHaveBeenCalledOnce();
  });
});

describe('useComposerScroll', () => {
  it('adjusts on input, caps rows and cleans up', () => {
    const textarea = document.createElement('textarea');
    Object.defineProperty(textarea, 'scrollHeight', { configurable: true, value: 100 });
    const remove = vi.spyOn(textarea, 'removeEventListener');
    const ref = { current: textarea };
    const { result, unmount } = renderHook(() => useComposerScroll(ref, 2));
    expect(textarea.style.height).toBe('60px');
    result.current.adjust();
    fireEvent.input(textarea);
    expect(textarea.style.height).toBe('60px');
    unmount();
    expect(remove).toHaveBeenCalledWith('input', expect.any(Function));
  });

  it('handles an empty ref and a separate measurement element', () => {
    const empty = { current: null };
    const { result } = renderHook(() => useComposerScroll(empty));
    expect(() => result.current.adjust()).not.toThrow();

    const textarea = document.createElement('textarea');
    Object.defineProperty(textarea, 'scrollHeight', { configurable: true, value: 40 });
    const ref = { current: textarea };
    const withMeasure = renderHook(() => useComposerScroll(ref));
    const measure = document.createElement('textarea');
    withMeasure.result.current.measureRef.current = measure;
    withMeasure.result.current.adjust();
    expect(measure.style.height).toBe('40px');
    expect(textarea.style.height).toBe('40px');
  });
});

describe('useAutoScroll', () => {
  function scrollingElement() {
    const element = document.createElement('div');
    Object.defineProperty(element, 'scrollHeight', { configurable: true, value: 200 });
    Object.defineProperty(element, 'clientHeight', { configurable: true, value: 50 });
    return element;
  }

  it('tracks user scrolling and follows content only while at the bottom', () => {
    const element = scrollingElement();
    const ref = { current: element };
    const { result, rerender } = renderHook(({ content, reset }) => useAutoScroll(ref, true, content, reset), {
      initialProps: { content: 'a', reset: 'one' },
    });
    expect(element.scrollTop).toBe(200);
    element.scrollTop = 150;
    fireEvent.scroll(element);
    expect(result.current.userScrolled).toBe(false);
    element.scrollTop = 0;
    fireEvent.scroll(element);
    expect(result.current.userScrolled).toBe(true);
    rerender({ content: 'ab', reset: 'one' });
    expect(element.scrollTop).toBe(0);
    act(() => result.current.scrollToBottom());
    expect(result.current.userScrolled).toBe(false);
    rerender({ content: 'abc', reset: 'one' });
    expect(element.scrollTop).toBe(200);
    rerender({ content: 'abc', reset: 'two' });
    expect(result.current.userScrolled).toBe(false);
  });

  it('does not auto-follow when streaming stops and handles missing elements', () => {
    const element = scrollingElement();
    element.scrollTop = 0;
    const ref = { current: element };
    const { result, rerender } = renderHook(({ streaming, content }) =>
      useAutoScroll(ref, streaming, content), {
      initialProps: { streaming: false, content: 'a' },
    });
    element.scrollTop = 0;
    fireEvent.scroll(element);
    rerender({ streaming: false, content: 'b' });
    expect(element.scrollTop).toBe(0);
    expect(result.current.userScrolled).toBe(true);
    const empty = renderHook(() => useAutoScroll({ current: null }, true, 'a'));
    expect(() => empty.result.current.scrollToBottom()).not.toThrow();
  });
});
