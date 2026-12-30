import { useState, useEffect } from 'react';
import CounterStyles from './Counter.module.css';

/**
 * Counter UI component.
 *
 * @param {object} props
 * @param {number} [props.initialValue=0]   – Starting count.
 * @param {number} [props.step=1]           – Increment/decrement step size.
 * @param {number} [props.min]              – Optional lower bound (inclusive).
 * @param {number} [props.max]              – Optional upper bound (inclusive).
 * @param {function} [props.onChange]       – Callback invoked with the new value after each change.
 * @throws {RangeError} if `step` is not a positive integer or `min > max`.
 */
function Counter({
  initialValue = 0,
  step = 1,
  min,
  max,
  onChange,
}) {
  const [value, setValue] = useState(initialValue);

  // Validate props at mount time
  useEffect(() => {
    if (typeof step !== 'number' || !Number.isInteger(step) || step <= 0) {
      throw new RangeError('step must be a positive integer');
    }
    if (min !== undefined && max !== undefined && min > max) {
      throw new RangeError('min must be less than or equal to max');
    }
  }, [step, min, max]);

  // Check bounds
  const isAtMin = min !== undefined && value <= min;
  const isAtMax = max !== undefined && value >= max;

  // Handle increment
  const handleIncrement = () => {
    if (isAtMax) return;
    const newValue = value + step;
    setValue(newValue);
    onChange?.(newValue);
  };

  // Handle decrement
  const handleDecrement = () => {
    if (isAtMin) return;
    const newValue = value - step;
    setValue(newValue);
    onChange?.(newValue);
  };

  // Handle reset
  const handleReset = () => {
    const newValue = initialValue;
    setValue(newValue);
    onChange?.(newValue);
  };

  return (
    <div className={CounterStyles.wrapper} role="group" aria-label="Counter">
      <button
        type="button"
        className={CounterStyles.button}
        onClick={handleDecrement}
        disabled={isAtMin}
        aria-label="Decrement"
      >
        {isAtMin ? '−' : '−'}
      </button>

      <output className={CounterStyles.value} aria-live="polite">
        {value}
      </output>

      <button
        type="button"
        className={CounterStyles.button}
        onClick={handleIncrement}
        disabled={isAtMax}
        aria-label="Increment"
      >
        +
      </button>

      <button
        type="button"
        className={CounterStyles.reset}
        onClick={handleReset}
        disabled={value === initialValue}
        aria-label="Reset"
      >
        Reset
      </button>
    </div>
  );
}

export default Counter;
