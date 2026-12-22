import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useLight } from '../lib/aura';

/** Two slow lights behind the whole app, crossfading whenever their colors change. */
export function Aura() {
  const light = useLight();
  const [pair, setPair] = useState({ on: 0, a: light, b: light });
  const last = useRef(light);
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--light-1', light[0]);
    root.setProperty('--light-2', light[1]);
    if (last.current === light) return;
    last.current = light;
    setPair((p) => (p.on ? { on: 0, a: light, b: p.b } : { on: 1, a: p.a, b: light }));
  }, [light]);
  useEffect(() => {
    // Bars are see-through at the top of a page and turn solid once content slides under them.
    const read = () => document.documentElement.classList.toggle('scrolled', scrollY > 8);
    read();
    window.addEventListener('scroll', read, { passive: true });
    return () => window.removeEventListener('scroll', read);
  }, []);
  return (
    <div className="aura" aria-hidden="true">
      {[0, 1].map((n) => (
        <div key={n} className={`aura-${n}`}>
          <i className={pair.on === 0 ? 'on' : ''} style={{ '--c': pair.a[n] } as CSSProperties} />
          <i className={pair.on === 1 ? 'on' : ''} style={{ '--c': pair.b[n] } as CSSProperties} />
        </div>
      ))}
    </div>
  );
}
