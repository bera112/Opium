import { cropToContent } from './cutout';

/**
 * How far a piece leans in its photo, in degrees, or 0 when it hangs straight or nobody can tell.
 * Clothes are nearly the same left and right, so the lean is the turn that makes both halves match best.
 * `alpha` gives the coverage (0 to 1) of an n × n picture of the piece turned by that many degrees.
 */
export function leanOf(alpha: (turn: number) => ArrayLike<number>, n: number): number {
  const match = (turn: number) => {
    const a = alpha(turn);
    let sum = 0;
    let at = 0;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        sum += a[y * n + x];
        at += a[y * n + x] * x;
      }
    if (!sum) return 0;
    let best = 0;
    // The middle of the piece isn't always the middle of its cloth: try a little to each side.
    for (let s = Math.round((2 * at) / sum) - 4; s <= Math.round((2 * at) / sum) + 4; s++) {
      let both = 0;
      let either = 0;
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const l = a[y * n + x];
          const m = s - x;
          const r = m >= 0 && m < n ? a[y * n + m] : 0;
          both += Math.min(l, r);
          either += Math.max(l, r);
        }
      best = Math.max(best, both / either);
    }
    return best;
  };
  const still = match(0);
  let turn = 0;
  let top = still;
  const tryAt = (t: number) => {
    const m = match(t);
    if (m > top) [top, turn] = [m, t];
  };
  for (let t = -16; t <= 16; t += 2) if (t) tryAt(t);
  const near = turn;
  for (const d of [-1, 1]) tryAt(near + d);
  // A folded sleeve or a bag's strap has no two halves: leave those as they are.
  return top > 0.88 && top - still > 0.02 && Math.abs(turn) >= 2 && Math.abs(turn) < 16 ? turn : 0;
}

/** Turns a cut-out so the piece hangs straight, the way it would on a hanger. */
export function straighten(c: HTMLCanvasElement): HTMLCanvasElement {
  const n = 96;
  const small = document.createElement('canvas');
  small.width = small.height = n;
  const g = small.getContext('2d', { willReadFrequently: true })!;
  const k = (n * 0.86) / Math.hypot(c.width, c.height);
  const lean = leanOf((turn) => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, n, n);
    g.translate(n / 2, n / 2);
    g.rotate((turn * Math.PI) / 180);
    g.drawImage(c, (-c.width * k) / 2, (-c.height * k) / 2, c.width * k, c.height * k);
    const { data } = g.getImageData(0, 0, n, n);
    const a = new Float32Array(n * n);
    for (let i = 0; i < a.length; i++) a[i] = data[i * 4 + 3] / 255;
    return a;
  }, n);
  if (!lean) return c;
  const r = (lean * Math.PI) / 180;
  const out = document.createElement('canvas');
  out.width = Math.ceil(c.width * Math.cos(r) + c.height * Math.abs(Math.sin(r)));
  out.height = Math.ceil(c.height * Math.cos(r) + c.width * Math.abs(Math.sin(r)));
  const o = out.getContext('2d')!;
  o.imageSmoothingQuality = 'high';
  o.translate(out.width / 2, out.height / 2);
  o.rotate(r);
  o.drawImage(c, -c.width / 2, -c.height / 2);
  return cropToContent(out);
}
