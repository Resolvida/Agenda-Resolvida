import { useEffect, useRef, useState } from "react";
import { useInView, useReducedMotion } from "framer-motion";

type AnimatedCountProps = {
  value: number;
  duration?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  /** Format number with locale separators (pt-BR). Defaults to true. */
  format?: boolean;
};

/**
 * Animates a number from 0 to `value` when it enters the viewport.
 * Respects prefers-reduced-motion by rendering the final value immediately.
 */
export const AnimatedCount = ({
  value,
  duration = 1.5,
  prefix = "",
  suffix = "",
  className,
  format = true,
}: AnimatedCountProps) => {
  const ref = useRef<HTMLSpanElement | null>(null);
  const isInView = useInView(ref, { once: true, amount: 0.4 });
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!isInView) return;
    if (reduceMotion) {
      setDisplay(value);
      return;
    }

    let frame = 0;
    const start = performance.now();
    const totalMs = Math.max(0.2, duration) * 1000;

    const tick = (now: number) => {
      const progress = Math.min((now - start) / totalMs, 1);
      // easeOutCubic for a smooth, premium finish
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(eased * value));
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      }
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [isInView, value, duration, reduceMotion]);

  const formatted = format ? display.toLocaleString("pt-BR") : String(display);

  return (
    <span ref={ref} className={className}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};

export default AnimatedCount;
