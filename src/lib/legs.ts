/** Middle value of each channel over the given pixels. */
const middle = (data: Uint8ClampedArray, at: number[]): [number, number, number] => [0, 1, 2].map((k) => at.map((i) => data[i * 4 + k]).sort((a, b) => a - b)[at.length >> 1]) as [number, number, number];

/** Distance to a color, letting it sit in shade down to `dark`: a floor between two legs is darker than the floor around them. */
const shaded = (p: readonly number[], c: readonly number[], dark: number) => {
  const s = Math.min(1.08, Math.max(dark, (p[0] * c[0] + p[1] * c[1] + p[2] * c[2]) / (c[0] ** 2 + c[1] ** 2 + c[2] ** 2 || 1)));
  return Math.hypot(p[0] - c[0] * s, p[1] - c[1] * s, p[2] - c[2] * s);
};

/** The usual color of what's around the piece, from the photo and its 0-to-255 garment mask. */
export function around(photo: ImageData, mask: Uint8ClampedArray, size: number): [number, number, number] | undefined {
  const at: number[] = [];
  for (let i = 0; i < mask.length; i += 5) if (mask[i] < 4) at.push(Math.floor((Math.floor(i / size) * photo.height) / size) * photo.width + Math.floor(((i % size) * photo.width) / size));
  return at.length > 200 ? middle(photo.data, at) : undefined;
}

/**
 * Trousers laid on a floor often keep a wedge of it between the legs, because the mask bridges the gap.
 * Clears patches there that look like the floor and not like the trousers. Returns whether anything went.
 */
export function clearLegGap(px: ImageData, floor: readonly [number, number, number]): boolean {
  const { data, width, height } = px;
  const solid: number[] = [];
  for (let i = 0; i < width * height; i += 11) if (data[i * 4 + 3] > 245) solid.push(i);
  if (solid.length < 200) return false;
  const cloth = middle(data, solid);
  // Cream chinos on a cream wall: nobody could say where one ends.
  if (shaded(cloth, floor, 0.6) < 9) return false;
  // Small blocks instead of single pixels, so carpet and wood grain average out.
  const B = Math.max(2, Math.round(width / 110));
  const w = Math.floor(width / B);
  const h = Math.floor(height / B);
  const like = new Uint8Array(w * h);
  for (let y = Math.round(h * 0.25); y < h; y++)
    for (let x = Math.round(w * 0.25); x < w * 0.75; x++) {
      const p = [0, 0, 0];
      let n = 0;
      for (let v = 0; v < B; v++)
        for (let u = 0; u < B; u++) {
          const i = ((y * B + v) * width + x * B + u) * 4;
          if (data[i + 3] > 40) (n++, (p[0] += data[i]), (p[1] += data[i + 1]), (p[2] += data[i + 2]));
        }
      if (n < (B * B) / 2) continue;
      const c = p.map((v) => v / n);
      const f = shaded(c, floor, 0.6);
      if (f < 30 && f + 6 < shaded(c, cloth, 0.86)) like[y * w + x] = 1;
    }
  let any = false;
  const seen = new Uint8Array(w * h);
  let gone = new Float32Array(w * h);
  for (let s = 0; s < like.length; s++) {
    if (!like[s] || seen[s]) continue;
    const patch = [s];
    seen[s] = 1;
    for (let n = 0; n < patch.length; n++) {
      const i = patch[n];
      for (const k of [i - 1, i + 1, i - w, i + w]) if (like[k] && !seen[k]) (seen[k] = 1), patch.push(k);
    }
    // A gap between legs is tall, thin and in the middle. A worn knee, a pocket or a stripe isn't.
    const xs = patch.map((i) => i % w);
    const ys = patch.map((i) => Math.floor(i / w));
    const mid = xs.reduce((a, b) => a + b, 0) / patch.length / w;
    const tall = Math.max(...ys) - Math.min(...ys) + 1;
    const wide = Math.max(...xs) - Math.min(...xs) + 1;
    if (Math.abs(mid - 0.5) > 0.09 || tall < h * 0.2 || tall < wide * 1.6 || patch.length > w * h * 0.25) continue;
    any = true;
    for (const i of patch) gone[i] = 1;
  }
  if (!any) return false;
  // Round off the corners of the blocks, twice.
  for (let t = 0; t < 2; t++)
    gone = gone.map((_, i) => {
      let sum = 0;
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) sum += gone[Math.min(h - 1, Math.max(0, Math.floor(i / w) + v)) * w + Math.min(w - 1, Math.max(0, (i % w) + u))];
      return sum / 9;
    });
  // Blend between blocks, so the new edge is smooth and not a staircase.
  const near = (x: number, y: number) => gone[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const [fx, fy] = [(x + 0.5) / B - 0.5, (y + 0.5) / B - 0.5];
      const [bx, by] = [Math.floor(fx), Math.floor(fy)];
      const [a, b, c, d] = [near(bx, by), near(bx + 1, by), near(bx, by + 1), near(bx + 1, by + 1)];
      if (!a && !b && !c && !d) continue;
      const [u, v] = [fx - bx, fy - by];
      const out = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
      const at = (y * width + x) * 4 + 3;
      data[at] *= Math.min(1, Math.max(0, (0.46 - out) / 0.14));
    }
  return true;
}
