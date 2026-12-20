import { useEffect, useRef } from 'react';
import { gsap, reducedMotion } from '../lib/motion';

/**
 * A number that rolls to its new value instead of jumping, like a counter.
 * Quick (about a fifth to a half of a second) so it reads as feedback, not show.
 */
export function Rolling({ value, className }: { value: number; className?: string }) {
  const el = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    if (reducedMotion() || shown.current === value) {
      shown.current = value;
      node.textContent = String(value);
      return;
    }
    const o = { v: shown.current };
    const tw = gsap.to(o, {
      v: value,
      duration: Math.min(0.5, 0.2 + Math.abs(value - shown.current) * 0.01),
      ease: 'power2.out',
      onUpdate: () => {
        shown.current = Math.round(o.v);
        node.textContent = String(shown.current);
      },
    });
    return () => void tw.kill();
  }, [value]);
  return (
    <span ref={el} className={`rolling ${className ?? ''}`}>
      {shown.current}
    </span>
  );
}
