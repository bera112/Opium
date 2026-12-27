import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { SHAPES, type Item, type Shape } from '../types';
import { relayed } from '../lib/ai';
import { hexToHsl, shade } from '../lib/colors';
import { drawingOf } from './variants';
import { PrintPattern } from './prints';
import { type Print, printOf } from '../lib/prints';
import { sits } from '../lib/board';
import { inCatalog, useStoreCut } from '../lib/storeCut';


/** A piece without a photo: drawn in its own color, with light from the front. */
export function GarmentSvg({ shape, color, size = '100%', tight, name = '' }: { shape: Shape; color: string; size?: string | number; tight?: 'hung' | 'laid'; name?: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const id = useId().replace(/:/g, '');
  // Hanging and standing pieces end at their own edge, not at the drawing's empty margin.
  useLayoutEffect(() => {
    const b = tight && svg.current?.getBBox();
    if (!b || !b.width) return;
    const span = drawingOf(shape, name).span ?? 0;
    const w = Math.max(b.width + 1, span);
    const h = Math.max(b.height + 1, span);
    // Room is left at the sides and on top, so it still stands on the shelf.
    svg.current!.setAttribute('viewBox', `${b.x + b.width / 2 - w / 2} ${b.y + b.height + 0.5 - h} ${w} ${h}`);
  }, [shape, tight, name]);
  const { parts, seams = [], folds = [], faded = [], buttons = [], tall } = drawingOf(shape, name);
  const pair = SHAPES[shape].category === 'shoes';
  const print: Print | undefined = printOf(name);
  const { l } = hexToHsl(color);
  // Shadows barely show on black, so there the light does the work; on white it's the other way round.
  const dark = l < 0.3;
  const ink = dark ? '#fff' : '#000';
  const edge = dark ? 0.2 : l > 0.85 ? 0.2 : 0.26;
  return (
    <svg ref={svg} viewBox="0 0 100 100" preserveAspectRatio={tight === 'hung' ? (sits({ shape, name, category: SHAPES[shape].category }) ? 'xMidYMax meet' : 'xMidYMin meet') : undefined} width={size} height={size} role="img" aria-hidden="true">
      <linearGradient id={`${id}s`}>
        <stop offset="0" stopColor="#000" stopOpacity={dark ? 0.3 : 0.17} />
        <stop offset="0.24" stopColor="#000" stopOpacity="0.02" />
        <stop offset="0.42" stopColor="#fff" stopOpacity={dark ? 0.09 : 0.14} />
        <stop offset="0.72" stopColor="#000" stopOpacity="0.03" />
        <stop offset="1" stopColor="#000" stopOpacity={dark ? 0.34 : 0.21} />
      </linearGradient>
      <linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0.35" stopColor="#000" stopOpacity="0" />
        <stop offset="1" stopColor="#000" stopOpacity="0.1" />
      </linearGradient>
      {print && <PrintPattern id={`${id}p`} print={print} color={color} shape={shape} />}
      {/* Shoes come in pairs: the other one stands a little behind. */}
      {pair && <use href={`#${id}o`} transform="translate(9 -7.5)" />}
      {pair && parts.flatMap((p, n) => [4.5, 2.6].map((w) => <path key={`b${n}-${w}`} d={p.d} fill="none" stroke="#000" strokeOpacity={0.07} strokeWidth={w} />))}
      <g id={`${id}o`} transform={tall ? `translate(0 ${50 * (1 - tall)}) scale(1 ${tall})` : undefined}>
      {parts.map((p, n) => {
        const fill = p.fill ?? (p.tone ? shade(color, dark && p.tone > 0 ? p.tone * 1.4 : p.tone) : color);
        const one = (
          <>
            <path d={p.d} fill={fill} fillRule="evenodd" stroke={ink} strokeOpacity={edge} strokeWidth={0.55} strokeLinejoin="round" />
            {print && !p.fill && !p.flat && <path d={p.d} fill={`url(#${id}p)`} fillRule="evenodd" />}
            {!p.flat && <path d={p.d} fill={`url(#${id}s)`} fillRule="evenodd" />}
            {!p.flat && <path d={p.d} fill={`url(#${id}f)`} fillRule="evenodd" />}
          </>
        );
        return (
          <g key={n}>
            {one}
            {p.both && <g transform="matrix(-1 0 0 1 100 0)">{one}</g>}
          </g>
        );
      })}
      <g fill="none" strokeLinecap="round">
        {folds.flatMap((d, n) => [5, 3.6, 2.2, 1].map((w) => <path key={`${n}-${w}`} d={d} stroke="#000" strokeOpacity={dark ? 0.06 : 0.026} strokeWidth={w} />))}
        {faded.flatMap((d, n) => [9, 6.4, 4, 2].map((w) => <path key={`l${n}-${w}`} d={d} stroke="#fff" strokeOpacity={0.04} strokeWidth={w} />))}
        {seams.map((d, n) => (
          <path key={n} d={d} stroke={ink} strokeOpacity={dark ? 0.24 : 0.3} strokeWidth={0.5} />
        ))}
      </g>
      {buttons.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={1.05} fill={shade(color, l > 0.5 ? -0.22 : 0.24)} stroke="#000" strokeOpacity={0.25} strokeWidth={0.3} />
      ))}
      </g>
    </svg>
  );
}

/** The hook over the rail; trousers and skirts get a bar with two clips. */
function Hook({ clips }: { clips: boolean }) {
  return (
    <svg className={`hook ${clips ? 'clips' : ''}`} viewBox="0 0 30 34" aria-hidden="true">
      <path d={`M15 ${clips ? 25 : 34}V21c0-3.5 6-4 6-10a6 6 0 0 0-12 0`} />
      {clips && <path d="M0 25h30" />}
      {clips && <path className="clip" d="M3 24v12M27 24v12" />}
    </svg>
  );
}

/** One piece. `stored` hangs it from a rail or stands it on a shelf, for places that draw one; `laid` fills its box edge to edge. */
export function ItemArt({ item, className = '', stored, laid }: { item: Item; className?: string; stored?: 'rail' | 'shelf'; laid?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  // Store photos show with their background removed; until that's ready only the glow shows.
  const cut = useStoreCut(item.image, box);
  const waited = useRef(false);
  if (cut === null) waited.current = true;
  // No cut-out: the shop's own link first, then Hanger's image relay (some shops block
  // their photos on other sites), then the drawing.
  const [attempt, setAttempt] = useState(0);
  const sources = item.image && !(cut === undefined && relayed(item.image) && inCatalog(item.image)) ? [item.image, relayed(item.image)].filter((s, i, a): s is string => !!s && a.indexOf(s) === i) : [];
  const src = cut ?? sources[attempt];
  const bare = cut !== undefined || (!!src && /^(data:image\/(png|webp)|cutouts\/)/.test(src));
  const piece =
    cut === null ? null : src ? (
      <img key={src} src={src} alt={item.name} className={waited.current ? 'arrives' : undefined} loading={cut ? undefined : 'lazy'} draggable={false} referrerPolicy="no-referrer" onError={() => setAttempt(attempt + 1)} />
    ) : (
      <GarmentSvg shape={item.shape} color={item.color} tight={stored ? 'hung' : laid ? 'laid' : undefined} name={item.name} />
    );
  return (
    <div ref={box} className={`art ${stored === 'rail' ? `hung ${item.shape === 'shorts' || (item.shape === 'skirt' && /\bmini\b|\bshort\b/i.test(item.name)) ? 'brief' : ''}` : stored ? 'stands' : ''} ${className} ${src ? (bare ? 'cut' : 'photo') : 'drawn'}`} style={{ '--item': item.color } as CSSProperties}>
      {stored ? (
        <span className="sway">
          {piece}
          {stored === 'rail' && <Hook clips={item.category === 'bottom'} />}
        </span>
      ) : (
        piece
      )}
    </div>
  );
}
