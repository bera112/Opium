import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Page title. On a phone, once the big title scrolls away a small copy settles into
 * a bar at the top, so you always know where you are. The copy is hidden from
 * screen readers: the real heading stays the h1.
 */
export function PageHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  const h1 = useRef<HTMLHeadingElement>(null);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const el = h1.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setGone(!e.isIntersecting && e.boundingClientRect.top < 0), { rootMargin: '-56px 0px 0px 0px' });
    io.observe(el);
    return () => {
      io.disconnect();
      document.documentElement.classList.remove('titled');
    };
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('titled', gone);
  }, [gone]);
  return (
    <div className="page-head">
      <div>
        <h1 ref={h1}>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className="page-actions">{children}</div>}
      <div className={`mini-title ${gone ? 'show' : ''}`} aria-hidden="true">
        {title}
      </div>
    </div>
  );
}
