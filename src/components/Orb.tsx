import { useId } from 'react';

export type OrbMood = 'hello' | 'happy' | 'thinking' | 'sleepy' | 'wink';

interface Props {
  size?: number;
  mood?: OrbMood;
  /** Gentle float and blink. Off for tiny marks. */
  alive?: boolean;
  className?: string;
}

/** Hanger's mascot: a glowing lime orb whose face changes with its mood. */
export function Orb({ size = 40, mood = 'hello', alive = false, className = '' }: Props) {
  const id = useId().replace(/:/g, '');
  const core = `orb-core-${id}`;
  const glow = `orb-glow-${id}`;
  const soft = `orb-soft-${id}`;
  const shine = `orb-shine-${id}`;
  const eye = `orb-eye-${id}`;
  const lid = { stroke: '#fff', strokeWidth: 3.4, fill: 'none', strokeLinecap: 'round' as const };

  let face;
  switch (mood) {
    case 'happy':
      face = (
        <>
          <ellipse cx="44" cy="45" rx="5.4" ry="7.4" fill={`url(#${eye})`} />
          <ellipse cx="58" cy="45" rx="5.4" ry="7.4" fill={`url(#${eye})`} />
          <path d="M44 58 Q51 64 58 58" {...lid} strokeWidth={3} />
          <ellipse cx="36" cy="56" rx="5" ry="2.8" fill="#ff8fb8" opacity="0.65" />
          <ellipse cx="66" cy="56" rx="5" ry="2.8" fill="#ff8fb8" opacity="0.65" />
        </>
      );
      break;
    case 'thinking':
      face = (
        <g className="orb-eyes look">
          <ellipse cx="50" cy="44" rx="5.4" ry="7.4" fill={`url(#${eye})`} transform="rotate(-6 50 44)" />
          <ellipse cx="63" cy="42" rx="5.4" ry="7.4" fill={`url(#${eye})`} transform="rotate(-6 63 42)" />
        </g>
      );
      break;
    case 'sleepy':
      face = <path d="M37 50 Q42 55 47 50 M53 50 Q58 55 63 50" {...lid} />;
      break;
    case 'wink':
      face = (
        <>
          <ellipse cx="42" cy="48" rx="5.4" ry="7.4" fill={`url(#${eye})`} transform="rotate(-6 42 48)" />
          <path d="M53 49 Q58 54 63 49" {...lid} />
        </>
      );
      break;
    default:
      face = (
        <g className="orb-eyes">
          <ellipse cx="43" cy="48" rx="5.4" ry="7.4" fill={`url(#${eye})`} transform="rotate(-6 43 48)" />
          <ellipse cx="57" cy="46" rx="5.4" ry="7.4" fill={`url(#${eye})`} transform="rotate(-6 57 46)" />
        </g>
      );
  }

  return (
    <svg
      className={`orb ${alive ? 'alive' : ''} mood-${mood} ${className}`}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={core} cx="50" cy="47" r="34" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#8fd12c" />
          <stop offset="0.45" stopColor="#8fd12c" stopOpacity="0.88" />
          <stop offset="0.82" stopColor="#ffffff" stopOpacity="0.96" />
          <stop offset="1" stopColor="#ffffff" />
        </radialGradient>
        <radialGradient id={shine} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={eye} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#f2ffd8" />
        </linearGradient>
        <filter id={glow} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3.6" />
        </filter>
        <filter id={soft} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="0.6" />
        </filter>
      </defs>
      <g className="orb-body">
        <circle cx="50" cy="50" r="33" fill="#fff" opacity="0.85" filter={`url(#${glow})`} />
        <circle cx="50" cy="50" r="33" fill={`url(#${core})`} filter={`url(#${soft})`} />
        <ellipse cx="37.5" cy="33.5" rx="7" ry="4" transform="rotate(-35 37.5 33.5)" fill={`url(#${shine})`} />
        {face}
      </g>
    </svg>
  );
}
