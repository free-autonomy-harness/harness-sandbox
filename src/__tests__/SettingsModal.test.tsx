import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SettingsModal } from '@/components/SettingsModal';
import { DEFAULT_MODEL } from '@/constants';

function props(overrides: Partial<Parameters<typeof SettingsModal>[0]> = {}) {
  return {
    open: true,
    onClose: vi.fn(),
    theme: 'system' as const,
    onThemeChange: vi.fn(),
    systemPrompt: '',
    onSystemPromptChange: vi.fn(),
    temperature: 0.7,
    onTemperatureChange: vi.fn(),
    model: DEFAULT_MODEL,
    onModelChange: vi.fn(),
    ...overrides,
  };
}

describe('SettingsModal', () => {
  it('renders nothing while closed', () => {
    const { container } = render(<SettingsModal {...props({ open: false })} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('changes theme, model, prompt and temperature', () => {
    const properties = props();
    render(<SettingsModal {...properties} />);
    expect(screen.getByRole('button', { name: 'System' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Light' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
    expect(properties.onThemeChange).toHaveBeenNthCalledWith(1, 'light');
    expect(properties.onThemeChange).toHaveBeenNthCalledWith(2, 'dark');
    fireEvent.change(screen.getByLabelText('Model'), { target: { value: 'custom' } });
    expect(properties.onModelChange).toHaveBeenCalledWith('custom');
    fireEvent.change(screen.getByLabelText('System prompt'), { target: { value: 'Be brief' } });
    expect(properties.onSystemPromptChange).toHaveBeenCalledWith('Be brief');
    fireEvent.change(screen.getByLabelText('Temperature'), { target: { value: '1.4' } });
    expect(properties.onTemperatureChange).toHaveBeenCalledWith(1.4);
  });

  it('closes from both close controls', () => {
    const properties = props();
    render(<SettingsModal {...properties} />);
    fireEvent.click(screen.getByRole('button', { name: 'Close settings' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(properties.onClose).toHaveBeenCalledTimes(2);
  });
});
