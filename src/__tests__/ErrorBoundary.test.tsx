import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '@/components/ErrorBoundary';

let shouldThrow = false;
function Child() {
  if (shouldThrow) throw new Error('Render failed');
  return <p>Recovered child</p>;
}

beforeEach(() => {
  shouldThrow = false;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('ErrorBoundary', () => {
  it('renders children when no error occurs', () => {
    render(<ErrorBoundary><Child /></ErrorBoundary>);
    expect(screen.getByText('Recovered child')).toBeInTheDocument();
  });

  it('renders the default accessible fallback', () => {
    shouldThrow = true;
    render(<ErrorBoundary><Child /></ErrorBoundary>);
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    expect(screen.getByText('Render failed')).toBeInTheDocument();
  });

  it('supports a custom fallback and resets', () => {
    shouldThrow = true;
    render(
      <ErrorBoundary fallback={({ error, reset }) => (
        <div>
          <p>{error.message}</p>
          <button onClick={() => { shouldThrow = false; reset(); }}>Reset</button>
        </div>
      )}>
        <Child />
      </ErrorBoundary>,
    );
    expect(screen.getByText('Render failed')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Reset'));
    expect(screen.getByText('Recovered child')).toBeInTheDocument();
  });
});
