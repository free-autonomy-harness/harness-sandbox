import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { ErrorBoundary } from '@/components/ErrorBoundary';

describe('ErrorBoundary', () => {
  it('renders children when no error occurs', () => {
    const { getByText } = render(
      React.createElement(ErrorBoundary, null,
        React.createElement('h1', null, 'Hello world'),
      ),
    );
    expect(getByText('Hello world')).toBeInTheDocument();
  });
});
