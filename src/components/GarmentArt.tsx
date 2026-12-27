import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { Item, Shape } from '../types';
import { relayed } from '../lib/ai';
import { hexToHsl, shade } from '../lib/colors';
import { DRAWINGS } from './drawings';
import { PrintPattern } from './prints';
import { type Print, printOf } from '../lib/prints';
import { inCatalog, useStoreCut } from '../lib/storeCut';

const SHOES = new Set<Shape>(['sneakers', 'boots', 'dressShoes', 'heels', 'flats', 'sandals']);
const STANDS = (shape: Shape) => shape === 'cap' || shape === 'beanie' || shape === 'belt' || SHOES.has(shape);

/** Only a jean jacket has chest pockets and buttons; every other one closes with a zip. */
const zipped = { ...DRAWINGS.jacket, parts: DRAWINGS.jacket.parts.filter((_, n) => n !== 5), seams: ['M50.7 20 L50.7 84.6', 'M49.3 20 L49.3 84.6', 'M36 58 L41 67', 'M64 58 L59 67'], buttons: [] as [number, number][] };

/** A piece without a photo: drawn in its own color, with light from the front. */
export function GarmentSvg({ shape, color, size = '100%', tight, name = '' }: { shape: Shape; color: string; size?: string | number; tight?: boolean; name?: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const id = useId().replace(/:/g, '');
  // Hanging and standing pieces end at their own edge, not at the drawing's empty margin.
  useLayoutEffect(() => {
    const b = tight && svg.current?.getBBox();
    if (b && b.width) svg.current!.setAttribute('viewBox', `${b.x - 0.5} ${b.y - 0.5} ${b.width + 1} ${b.height + 1}`);
  }, [shape, tight]);
  const { parts, seams = [], folds = [], faded = [], buttons = [] } = shape === 'jacket' && !/denim|jean|trucker/i.test(name) ? zipped : DRAWINGS[shape];
  const print: Print | undefined = printOf(name);
  const { l } = hexToHsl(color);
  // Shadows barely show on black, so there the light does the work; on white it's the other way round.
  const dark = l < 0.3;
  const ink = dark ? '#fff' : '#000';
  const edge = dark ? 0.2 : l > 0.85 ? 0.2 : 0.26;
  return (
    <svg ref={svg} viewBox="0 0 100 100" preserveAspectRatio={tight ? (STANDS(shape) ? 'xMidYMax meet' : 'xMidYMin meet') : undefined} width={size} height={size} role="img" aria-hidden="true">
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
      {print && <PrintPattern id={`${id}p`} print={print} color={color} diamonds={shape === 'bag'} />}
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

/** One piece. `stored` hangs it from a rail or stands it on a shelf, for places that draw one. */
export function ItemArt({ item, className = '', stored }: { item: Item; className?: string; stored?: 'rail' | 'shelf' }) {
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
      <GarmentSvg shape={item.shape} color={item.color} tight={!!stored} name={item.name} />
    );
  return (
    <div ref={box} className={`art ${stored === 'rail' ? 'hung' : stored ? 'stands' : ''} ${className} ${src ? (bare ? 'cut' : 'photo') : 'drawn'}`} style={{ '--item': item.color } as CSSProperties}>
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
