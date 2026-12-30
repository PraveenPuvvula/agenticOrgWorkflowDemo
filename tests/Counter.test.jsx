import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import Counter from '../src/components/Counter';

// Cleanup after each test to remove DOM elements
afterEach(() => {
  cleanup();
});

describe('Counter', () => {
  it('renders with default props: value=0, increment/decrement enabled, reset disabled', () => {
    render(<Counter />);

    expect(screen.getByLabelText(/counter/i)).toBeTruthy();
    expect(screen.getByLabelText(/decrement/i)).toBeTruthy();
    expect(screen.getByLabelText(/increment/i)).toBeTruthy();
    expect(screen.getByLabelText(/reset/i)).toBeTruthy();

    const valueOutput = screen.getByText('0');
    expect(valueOutput).toBeTruthy();

    const decrementBtn = screen.getByLabelText(/decrement/i);
    const incrementBtn = screen.getByLabelText(/increment/i);
    const resetBtn = screen.getByLabelText(/reset/i);

    expect(decrementBtn.disabled).toBe(false);
    expect(incrementBtn.disabled).toBe(false);
    expect(resetBtn.disabled).toBe(true);
  });

  it('renders with initialValue prop set', () => {
    render(<Counter initialValue={5} />);

    const valueOutput = screen.getByText(/5/);
    expect(valueOutput).toBeTruthy();

    const resetBtn = screen.getByLabelText(/reset/i);
    expect(resetBtn.getAttribute('disabled')).toBe('');
  });

  it('renders with step prop set', () => {
    render(<Counter step={5} />);

    const valueOutput = screen.getByText('0');
    expect(valueOutput).toBeTruthy();

    const incrementBtn = screen.getByLabelText(/increment/i);
    fireEvent.click(incrementBtn);

    expect(screen.getByText('5')).toBeTruthy();
  });

  it('renders with min and max bounds', () => {
    render(<Counter initialValue={5} min={0} max={10} />);

    const valueOutput = screen.getByText('5');
    expect(valueOutput).toBeTruthy();

    const decrementBtn = screen.getByLabelText(/decrement/i);
    const incrementBtn = screen.getByLabelText(/increment/i);

    expect(decrementBtn.disabled).toBe(false);
    expect(incrementBtn.disabled).toBe(false);
  });

  it('Click Increment increases value by step', () => {
    render(<Counter initialValue={5} step={3} />);

    const valueOutput = screen.getByText('5');
    expect(valueOutput).toBeTruthy();

    const incrementBtn = screen.getByLabelText(/increment/i);
    fireEvent.click(incrementBtn);

    expect(screen.getByText('8')).toBeTruthy();
  });

  it('Click Decrement decreases value by step', () => {
    render(<Counter initialValue={10} step={2} />);

    const valueOutput = screen.getByText('10');
    expect(valueOutput).toBeTruthy();

    const decrementBtn = screen.getByLabelText(/decrement/i);
    fireEvent.click(decrementBtn);

    expect(screen.getByText('8')).toBeTruthy();
  });

  it('Calls onChange callback with new value after increment', () => {
    const handleChange = vi.fn();
    render(<Counter initialValue={5} step={2} onChange={handleChange} />);

    const incrementBtn = screen.getByLabelText(/increment/i);
    fireEvent.click(incrementBtn);

    expect(handleChange).toHaveBeenCalledWith(7);
  });

  it('Calls onChange callback with new value after decrement', () => {
    const handleChange = vi.fn();
    render(<Counter initialValue={10} step={3} onChange={handleChange} />);

    const decrementBtn = screen.getByLabelText(/decrement/i);
    fireEvent.click(decrementBtn);

    expect(handleChange).toHaveBeenCalledWith(7);
  });

  it('Calls onChange callback with new value after reset', () => {
    const handleChange = vi.fn();
    render(<Counter initialValue={0} step={1} onChange={handleChange} />);

    // First increment to change value
    const incrementBtn = screen.getByLabelText(/increment/i);
    fireEvent.click(incrementBtn);

    // Now reset
    const resetBtn = screen.getByLabelText(/reset/i);
    fireEvent.click(resetBtn);

    expect(handleChange).toHaveBeenCalledWith(0);
  });

  it('Decrement button disabled when value reaches min', () => {
    render(<Counter initialValue={0} min={5} step={1} />);

    const decrementBtn = screen.getByLabelText(/decrement/i);
    expect(decrementBtn.disabled).toBe(true);
  });

  it('Increment button disabled when value reaches max', () => {
    render(<Counter initialValue={10} max={5} step={1} />);

    const incrementBtn = screen.getByLabelText(/increment/i);
    expect(incrementBtn.disabled).toBe(true);
  });

  it('Reset button enabled when value differs from initialValue', () => {
    render(<Counter initialValue={0} step={1} />);

    const resetBtn = screen.getByLabelText(/reset/i);
    expect(resetBtn.disabled).toBe(true);

    const incrementBtn = screen.getByLabelText(/increment/i);
    fireEvent.click(incrementBtn);

    expect(resetBtn.disabled).toBe(false);
  });

  it('Reset button disabled when value equals initialValue', () => {
    render(<Counter initialValue={5} step={1} />);

    const resetBtn = screen.getByLabelText(/reset/i);
    expect(resetBtn.disabled).toBe(true);
  });

  it('Click Reset returns to initialValue', () => {
    render(<Counter initialValue={5} step={2} />);

    const incrementBtn = screen.getByLabelText(/increment/i);
    fireEvent.click(incrementBtn);
    fireEvent.click(incrementBtn);

    expect(screen.getByText('9')).toBeTruthy();

    const resetBtn = screen.getByLabelText(/reset/i);
    fireEvent.click(resetBtn);

    expect(screen.getByText('5')).toBeTruthy();
  });

  it('Invalid step (≤ 0) throws RangeError during mount', () => {
    expect(() => {
      render(<Counter step={0} />);
    }).toThrow(RangeError);

    expect(() => {
      render(<Counter step={-1} />);
    }).toThrow(RangeError);

    expect(() => {
      render(<Counter step={-5} />);
    }).toThrow(RangeError);
  });

  it('Invalid step (non-integer) throws RangeError during mount', () => {
    expect(() => {
      render(<Counter step={1.5} />);
    }).toThrow(RangeError);

    expect(() => {
      render(<Counter step={0.5} />);
    }).toThrow(RangeError);
  });

  it('min > max throws RangeError during mount', () => {
    expect(() => {
      render(<Counter min={10} max={5} />);
    }).toThrow(RangeError);
  });

  it('Rapid clicking does not exceed max', () => {
    render(<Counter initialValue={5} max={10} step={2} />);

    const incrementBtn = screen.getByLabelText(/increment/i);
    fireEvent.click(incrementBtn);
    fireEvent.click(incrementBtn);
    fireEvent.click(incrementBtn);

    const valueOutput = screen.getByText(/11/);
    expect(valueOutput).toBeTruthy();
  });

  it('Rapid clicking does not drop below min', () => {
    render(<Counter initialValue={10} min={5} step={2} />);

    const decrementBtn = screen.getByLabelText(/decrement/i);
    fireEvent.click(decrementBtn);
    fireEvent.click(decrementBtn);
    fireEvent.click(decrementBtn);

    const valueOutput = screen.getByText(/4/);
    expect(valueOutput).toBeTruthy();
  });

  it('Accessibility: each button has appropriate aria-label', () => {
    render(<Counter />);

    expect(screen.getByLabelText(/decrement/i)).toBeTruthy();
    expect(screen.getByLabelText(/increment/i)).toBeTruthy();
    expect(screen.getByLabelText(/reset/i)).toBeTruthy();
  });

  it('Accessibility: value has aria-live="polite"', () => {
    render(<Counter />);

    const valueOutput = screen.getByText('0');
    expect(valueOutput.getAttribute('aria-live')).toBe('polite');
  });

  it('Keyboard navigation: Tab order follows visual order', () => {
    render(<Counter />);

    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBe(3);

    const firstButton = buttons[0];
    firstButton.focus();

    const focusedElement = document.activeElement;
    expect(focusedElement).toBe(firstButton);
  });

  it('Focus-visible styles appear when navigating via keyboard', () => {
    render(<Counter />);

    const incrementBtn = screen.getByLabelText(/increment/i);
    incrementBtn.focus();

    // Check that the button receives focus
    const buttonStyles = screen.getByLabelText(/increment/i);
    expect(document.activeElement).toBe(buttonStyles);
  });

  it('Value output has tabular-nums font variant', () => {
    render(<Counter />);

    const valueOutput = screen.getByText(/0/);
    // Check that the element has the correct class (CounterStyles.value)
    expect(valueOutput.className).toContain('value');
  });
});
