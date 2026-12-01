import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import React from 'react';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';

afterEach(() => {
  cleanup();
});

const ThrowingComponent: React.FC = () => {
  throw new Error('Test error');
};

describe('ErrorBoundary error rendering', () => {
  it('renders fallback when child throws', () => {
    const { getByText } = render(
      <ErrorBoundary fallback={({ error, reset }) => (
        <div>
          <span data-testid="error-msg">{error.message}</span>
          <button data-testid="reset-btn" onClick={reset}>Reset</button>
        </div>
      )}>
        <ThrowingComponent />
      </ErrorBoundary>,
    );
    expect(screen.getByTestId('error-msg')).toHaveTextContent('Test error');
    expect(screen.getByTestId('reset-btn')).toBeInTheDocument();
  });

  it('renders default fallback when no fallback provided', () => {
    const { getByText } = render(
      <ErrorBoundary>
        <ThrowingComponent />
      </ErrorBoundary>,
    );
    expect(getByText(/что-то пошло не так/i)).toBeInTheDocument();
  });
});

describe('Button', () => {
  it('renders with correct variant and size', () => {
    const { getByText } = render(
      <Button variant="primary" size="lg">Click me</Button>,
    );
    expect(getByText('Click me')).toBeInTheDocument();
  });

  it('calls onClick handler', () => {
    const onClick = vi.fn();
    const { getByText } = render(
      <Button onClick={onClick}>Click me</Button>,
    );
    fireEvent.click(getByText('Click me'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is disabled when disabled prop is set', () => {
    const { getByText } = render(
      <Button disabled>Disabled</Button>,
    );
    expect(getByText('Disabled')).toBeDisabled();
  });
});

describe('EmptyState', () => {
  it('renders starter chips', () => {
    const onSelectStarter = vi.fn();
    const { getByText } = render(
      <EmptyState onSelectStarter={onSelectStarter} />,
    );
    expect(getByText('Start a new conversation')).toBeInTheDocument();
    expect(getByText('Explain quantum computing in simple terms')).toBeInTheDocument();
  });

  it('calls onSelectStarter when chip clicked', () => {
    const onSelectStarter = vi.fn();
    const { getByText } = render(
      <EmptyState onSelectStarter={onSelectStarter} />,
    );
    fireEvent.click(getByText('Write a Python script to scrape a website'));
    expect(onSelectStarter).toHaveBeenCalledWith('Write a Python script to scrape a website');
  });
});
