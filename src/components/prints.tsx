import type { ReactNode } from 'react';
import { hexToHsl, shade } from '../lib/colors';
import type { Shape } from '../types';
import type { Print } from '../lib/prints';

/** The repeating part of a print, in ink that shows up on the cloth. */
export function PrintPattern({ id, print, color, shape }: { id: string; print: Print; color: string; shape: Shape }) {
  const { l } = hexToHsl(color);
  const ink = l > 0.62 ? '#22304f' : '#f6f1e6';
  const box = (w: number, h: number, body: ReactNode, turn?: number) => (
    <pattern id={id} width={w} height={h} patternUnits="userSpaceOnUse" patternTransform={turn ? `rotate(${turn})` : undefined}>
      {body}
    </pattern>
  );
  switch (print) {
    case 'stripes':
      return box(10, 6.4, <rect width="10" height="2.2" y="2" fill={ink} fillOpacity="0.88" />, shape === 'tie' ? -38 : 0);
    case 'pinstripes':
      return box(4, 10, <rect width="0.45" height="10" x="1.8" fill={ink} fillOpacity="0.55" />);
    case 'checks':
      return box(
        11,
        11,
        // Light cloth gets navy, bright cloth black (a red flannel is red and black), dark cloth cream.
        <g fill={l > 0.62 ? '#22304f' : l > 0.27 ? '#0d0d0d' : ink}>
          <rect width="4.2" height="11" x="1" fillOpacity="0.3" />
          <rect width="11" height="4.2" y="1" fillOpacity="0.32" />
          <rect width="0.6" height="11" x="8" fillOpacity="0.6" />
          <rect width="11" height="0.6" y="8" fillOpacity="0.6" />
        </g>,
      );
    case 'dots':
      return box(
        8,
        8,
        <g fill={ink} fillOpacity="0.9">
          <circle cx="2" cy="2" r="1.15" />
          <circle cx="6" cy="6" r="1.15" />
        </g>,
      );
    case 'flowers': {
      const bloom = (x: number, y: number, r: number, fill: string) => (
        <g key={`${x}`} transform={`translate(${x} ${y}) rotate(${x * 23})`}>
          {[0, 72, 144, 216, 288].map((a) => (
            <circle key={a} cx={r * Math.cos((a * Math.PI) / 180)} cy={r * Math.sin((a * Math.PI) / 180)} r={r * 0.68} fill={fill} />
          ))}
          <circle r={r * 0.5} fill="#e3b23c" />
        </g>
      );
      const leaf = shade('#4f7a4a', l > 0.62 ? -0.05 : 0.12);
      return box(
        18,
        18,
        <>
          <path d="M8.4 7.4q2.2-1.6 3.6.2-2 1.4-3.6-.2M1.6 14.6q1.6-2 3.4-.4-1.6 1.8-3.4.4M13 3.4q.4-2.2 2.6-2-.2 2.2-2.6 2" fill={leaf} />
          {bloom(5, 5, 1.75, l > 0.62 ? '#c8506a' : '#fbf6ec')}
          {bloom(14, 11.5, 1.45, l > 0.62 ? '#5878a0' : '#f3d3da')}
          {bloom(6.6, 15.4, 0.95, l > 0.62 ? '#c8506a' : '#fbf6ec')}
        </>,
      );
    }
    case 'spots':
      return box(
        13,
        12,
        <g fill="none" stroke={l > 0.35 ? '#2a1c12' : '#b98a55'} strokeWidth="1.2" strokeLinecap="round">
          <path d="M2 3.4q.2-2 2-2M5.6 2.6q.6 1.8-1.2 2.4M8.4 9.6q0-2.2 2-2.2M11.9 8.8q.4 1.8-1.6 2.2M9.4 2.4l.9.3M3.2 9.4l.8-.5" />
        </g>,
        12,
      );
    case 'quilt':
      if (shape === 'bag')
        return box(
          7,
          7,
          <>
            <path d="M0 0H7M0 0V7" stroke="#000" strokeOpacity="0.4" strokeWidth="0.7" />
            <path d="M0 0.8H7M0.8 0V7" stroke="#fff" strokeOpacity="0.2" strokeWidth="0.6" />
          </>,
          45,
        );
      return box(
        10,
        9,
        <>
          <rect width="10" height="0.8" fill="#000" fillOpacity="0.32" />
          <rect width="10" height="2" y="0.8" fill="#000" fillOpacity="0.1" />
          <rect width="10" height="2.4" y="3.4" fill="#fff" fillOpacity={l < 0.27 ? 0.09 : 0.14} />
          <rect width="10" height="1.6" y="7.4" fill="#000" fillOpacity="0.12" />
        </>,
      );
  }
}
