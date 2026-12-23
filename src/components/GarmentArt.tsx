import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { Item, Shape } from '../types';
import { relayed } from '../lib/ai';
import { outlineFor, shade } from '../lib/colors';
import { inCatalog, useStoreCut } from '../lib/storeCut';

interface Paths {
  body: string;
  details?: string[];
  accent?: string; // filled with a lighter/darker tone
}

const SHAPE_PATHS: Record<Shape, Paths> = {
  tee: {
    body: 'M30 16 L42 12 Q50 19 58 12 L70 16 L88 31 L78 42 L70 35 L70 88 L30 88 L30 35 L22 42 L12 31 Z',
    details: ['M42 12 Q50 22 58 12'],
  },
  shirt: {
    body: 'M32 14 L44 10 L50 17 L56 10 L68 14 L86 72 L76 75 L68 40 L68 90 L32 90 L32 40 L24 75 L14 72 Z',
    details: ['M50 17 L50 90', 'M44 10 L47 22 L50 17 L53 22 L56 10'],
    accent: 'M48.6 30 a1.4 1.4 0 1 0 2.8 0 a1.4 1.4 0 1 0 -2.8 0 M48.6 46 a1.4 1.4 0 1 0 2.8 0 a1.4 1.4 0 1 0 -2.8 0 M48.6 62 a1.4 1.4 0 1 0 2.8 0 a1.4 1.4 0 1 0 -2.8 0 M48.6 78 a1.4 1.4 0 1 0 2.8 0 a1.4 1.4 0 1 0 -2.8 0',
  },
  blouse: {
    body: 'M32 16 L43 12 Q50 20 57 12 L68 16 L84 60 Q80 66 74 64 L68 40 Q70 66 66 90 L34 90 Q30 66 32 40 L26 64 Q20 66 16 60 Z',
    details: ['M43 12 Q50 20 57 12', 'M34 84 Q50 88 66 84', 'M26 30 Q30 36 32 40', 'M74 30 Q70 36 68 40'],
    accent: 'M45 19 L50 23 L55 19 L55 27 L50 23 L45 27 Z',
  },
  cardigan: {
    body: 'M31 15 L43 12 Q50 17 57 12 L69 15 L86 74 L76 77 L68 40 L69 90 L31 90 L32 40 L24 77 L14 74 Z',
    details: ['M43 12 L50 36 L57 12', 'M50 36 L50 90', 'M32 84 L68 84', 'M17 70 L25 72', 'M83 70 L75 72'],
    accent: 'M45.6 44 a1.4 1.4 0 1 0 2.8 0 a1.4 1.4 0 1 0 -2.8 0 M45.6 56 a1.4 1.4 0 1 0 2.8 0 a1.4 1.4 0 1 0 -2.8 0 M45.6 68 a1.4 1.4 0 1 0 2.8 0 a1.4 1.4 0 1 0 -2.8 0',
  },
  jumpsuit: {
    body: 'M38 6 L44 6 Q50 14 56 6 L62 6 L64 32 L66 48 L70 94 L54 94 L50 54 L46 94 L30 94 L34 48 L36 32 Z',
    details: ['M44 6 Q50 14 56 6', 'M35 44 L65 44', 'M50 54 L50 44'],
  },
  heels: {
    body: 'M8 72 Q8 62 22 62 L44 64 Q60 58 72 42 Q78 38 84 42 L84 50 Q82 54 80 56 L78 82 L74 82 L72 60 Q60 72 46 74 L12 76 Q8 75 8 72 Z',
    details: ['M44 64 Q58 66 72 48'],
  },
  flats: {
    body: 'M8 66 Q10 56 24 56 Q40 58 50 62 Q64 58 80 58 Q92 60 92 68 L92 72 L10 72 Q8 70 8 66 Z',
    details: ['M34 58 Q50 66 66 58'],
    accent: 'M10 72 L92 72 L92 76 L10 76 Z M26 56 L31 53 L31 60 Z',
  },
  sandals: {
    body: 'M8 72 Q8 66 16 66 L88 66 Q94 66 94 72 L94 76 L8 76 Z',
    accent: 'M20 66 Q31 46 44 66 L39 66 Q31 54 25 66 Z M50 66 Q63 42 80 66 L75 66 Q63 50 55 66 Z M70 50 Q82 44 86 66 L82 66 Q80 52 72 54 Z',
  },
  belt: {
    body: 'M6 44 L94 44 L94 56 L6 56 Z',
    details: ['M79 50 L81 50', 'M86 50 L88 50'],
    accent: 'M56 39 L72 39 L72 61 L56 61 Z',
  },
  knit: {
    body: 'M31 15 L43 12 Q50 17 57 12 L69 15 L86 74 L76 77 L68 40 L69 90 L31 90 L32 40 L24 77 L14 74 Z',
    details: ['M43 12 Q50 20 57 12', 'M32 84 L68 84', 'M17 70 L25 72', 'M83 70 L75 72'],
  },
  hoodie: {
    body: 'M30 18 Q34 6 50 6 Q66 6 70 18 L86 74 L76 77 L68 42 L69 90 L31 90 L32 42 L24 77 L14 74 Z',
    details: ['M38 16 Q50 30 62 16', 'M46 22 L45 36', 'M54 22 L55 36', 'M38 84 L62 84'],
    accent: 'M38 60 L62 60 L65 76 L35 76 Z',
  },
  jacket: {
    body: 'M30 14 L42 10 L50 20 L58 10 L70 14 L86 74 L76 77 L69 40 L70 86 L30 86 L31 40 L24 77 L14 74 Z',
    details: ['M50 20 L50 86', 'M42 10 L46 28 L50 20 L54 28 L58 10', 'M30 80 L70 80'],
    accent: 'M36 50 L44 50 L44 54 L36 54 Z M56 50 L64 50 L64 54 L56 54 Z',
  },
  blazer: {
    body: 'M30 14 L42 10 L50 40 L58 10 L70 14 L86 76 L76 79 L69 42 L70 90 L30 90 L31 42 L24 79 L14 76 Z',
    details: ['M42 10 L40 26 L46 30 L50 40', 'M58 10 L60 26 L54 30 L50 40', 'M50 40 L50 90', 'M35 66 L43 66', 'M57 66 L65 66'],
    accent: 'M51.5 52 a1.5 1.5 0 1 0 3 0 a1.5 1.5 0 1 0 -3 0 M51.5 62 a1.5 1.5 0 1 0 3 0 a1.5 1.5 0 1 0 -3 0',
  },
  coat: {
    body: 'M32 8 L43 5 L50 30 L57 5 L68 8 L84 70 L75 73 L69 38 L72 96 L28 96 L31 38 L25 73 L16 70 Z',
    details: ['M43 5 L40 22 L46 26 L50 30', 'M57 5 L60 22 L54 26 L50 30', 'M50 30 L50 96', 'M31 54 L69 54'],
    accent: 'M45 44 a1.6 1.6 0 1 0 3.2 0 a1.6 1.6 0 1 0 -3.2 0 M51.8 44 a1.6 1.6 0 1 0 3.2 0 a1.6 1.6 0 1 0 -3.2 0 M45 64 a1.6 1.6 0 1 0 3.2 0 a1.6 1.6 0 1 0 -3.2 0 M51.8 64 a1.6 1.6 0 1 0 3.2 0 a1.6 1.6 0 1 0 -3.2 0',
  },
  jeans: {
    body: 'M30 8 L70 8 L75 94 L56 94 L50 34 L44 94 L25 94 Z',
    details: ['M30 15 L70 15', 'M37 15 Q38 24 31 26', 'M63 15 Q62 24 69 26', 'M50 15 L50 34'],
  },
  trousers: {
    body: 'M31 8 L69 8 L73 94 L55 94 L50 30 L45 94 L27 94 Z',
    details: ['M31 14 L69 14', 'M40 14 L38 94', 'M60 14 L62 94'],
  },
  shorts: {
    body: 'M28 20 L72 20 L79 68 L55 70 L50 42 L45 70 L21 68 Z',
    details: ['M28 27 L72 27', 'M36 27 Q37 35 29 37', 'M64 27 Q63 35 71 37'],
  },
  skirt: {
    body: 'M35 14 L65 14 L82 86 L18 86 Z',
    details: ['M35 21 L65 21', 'M43 21 L36 86', 'M50 21 L50 86', 'M57 21 L64 86'],
  },
  dress: {
    body: 'M38 6 L43 6 Q50 15 57 6 L62 6 L64 30 L59 40 L82 94 L18 94 L41 40 L36 30 Z',
    details: ['M41 40 Q50 44 59 40'],
  },
  sneakers: {
    body: 'M10 62 L13 46 Q20 41 30 44 L46 54 Q62 57 80 57 Q92 59 90 70 L90 72 L10 72 Z',
    details: ['M30 46 L36 56', 'M24 46 L30 56', 'M13 60 L88 62'],
    accent: 'M10 72 L90 72 L90 78 Q50 81 10 78 Z',
  },
  boots: {
    body: 'M30 12 L54 12 L56 56 Q78 58 84 70 L84 78 L28 78 Z',
    details: ['M30 20 L54 20', 'M56 56 L56 70'],
    accent: 'M28 78 L84 78 L84 84 L28 84 Z',
  },
  dressShoes: {
    body: 'M8 66 Q10 54 26 54 L44 56 Q66 50 86 62 Q92 70 86 72 L10 72 Z',
    details: ['M40 56 Q50 64 64 54'],
    accent: 'M10 72 L86 72 L86 76 L26 76 L26 80 L12 80 Z',
  },
  bag: {
    body: 'M20 38 L80 38 L86 90 L14 90 Z',
    details: ['M34 38 Q34 14 50 14 Q66 14 66 38', 'M20 48 L80 48'],
  },
  cap: {
    body: 'M20 60 Q22 26 50 26 Q78 28 78 60 Z',
    details: ['M50 26 L50 60', 'M35 31 Q40 45 40 60'],
    accent: 'M70 56 Q86 58 94 64 Q92 68 84 68 L20 64 L20 60 Z',
  },
  beanie: {
    body: 'M22 66 Q22 22 50 22 Q78 22 78 66 Z',
    details: ['M36 26 L36 66', 'M50 22 L50 66', 'M64 26 L64 66'],
    accent: 'M18 62 L82 62 L82 80 L18 80 Z M44 14 a6 6 0 1 0 12 0 a6 6 0 1 0 -12 0',
  },
  scarf: {
    body: 'M28 10 L72 10 L72 30 L60 30 L60 86 L44 86 L44 30 L28 30 Z',
    details: ['M28 20 L72 20', 'M44 50 L60 50', 'M44 70 L60 70', 'M46 86 L46 94', 'M50 86 L50 94', 'M54 86 L54 94', 'M58 86 L58 94'],
  },
};

const SHOES = new Set<Shape>(['sneakers', 'boots', 'dressShoes', 'heels', 'flats', 'sandals']);

export function GarmentSvg({ shape, color, size = '100%', tight }: { shape: Shape; color: string; size?: string | number; tight?: boolean }) {
  const svg = useRef<SVGSVGElement>(null);
  // Hanging and standing pieces end at their own edge, not at the drawing's empty margin.
  useLayoutEffect(() => {
    const b = tight && svg.current?.getBBox();
    if (b && b.width) svg.current!.setAttribute('viewBox', `${b.x - 1} ${b.y - 1} ${b.width + 2} ${b.height + 2}`);
  }, [shape, tight]);
  const p = SHAPE_PATHS[shape];
  const line = outlineFor(color);
  const accent = shade(color, -0.12);
  return (
    <svg ref={svg} viewBox="0 0 100 100" preserveAspectRatio={tight ? (shape === 'cap' || shape === 'beanie' || shape === 'belt' || SHOES.has(shape) ? 'xMidYMax meet' : 'xMidYMin meet') : undefined} width={size} height={size} role="img" aria-hidden="true">
      <path d={p.body} fill={color} stroke={line} strokeWidth={1.6} strokeLinejoin="round" />
      {p.accent && <path d={p.accent} fill={accent} stroke={line} strokeWidth={1.2} strokeLinejoin="round" />}
      {p.details?.map((d, i) => (
        <path key={i} d={d} fill="none" stroke={line} strokeWidth={1.1} strokeLinecap="round" opacity={0.8} />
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
      {clips && <path className="clip" d="M3 24v10M27 24v10" />}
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
      <GarmentSvg shape={item.shape} color={item.color} tight={!!stored} />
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
