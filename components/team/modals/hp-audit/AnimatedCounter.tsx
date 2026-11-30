import React, { useEffect, useRef, useState } from 'react';
import { animate } from 'framer-motion';

interface AnimatedCounterProps {
  value: number;
  triggerKey?: string;
  prefix?: string;
  suffix?: string;
  showPlusSign?: boolean;
  duration?: number;
  className?: string;
}

/**
 * Smooth numeric count-up / interpolation component powered by Framer Motion's `animate()`.
 * Automatically replays from 0 -> target whenever `triggerKey` (e.g., selectedMember.id) changes,
 * and smoothly interpolates when `value` updates asynchronously after data fetch.
 */
const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  triggerKey,
  prefix = '',
  suffix = '',
  showPlusSign = false,
  duration = 0.55,
  className = ''
}) => {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const prevTriggerKeyRef = useRef<string | undefined>(triggerKey);
  const currentValRef = useRef<number>(0);

  useEffect(() => {
    const isNewMember = prevTriggerKeyRef.current !== triggerKey;
    prevTriggerKeyRef.current = triggerKey;

    const startFrom = isNewMember ? 0 : currentValRef.current;

    if (startFrom === value) {
      setDisplayValue(value);
      currentValRef.current = value;
      return;
    }

    const controls = animate(startFrom, value, {
      duration,
      ease: [0.16, 1, 0.3, 1] as const,
      onUpdate: (latest) => {
        const rounded = Math.round(latest);
        currentValRef.current = rounded;
        setDisplayValue(rounded);
      },
      onComplete: () => {
        currentValRef.current = value;
        setDisplayValue(value);
      }
    });

    return () => controls.stop();
  }, [value, triggerKey, duration]);

  const signPrefix = showPlusSign && displayValue > 0 ? '+' : '';

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {signPrefix}
      {displayValue}
      {suffix}
    </span>
  );
};

export default AnimatedCounter;
