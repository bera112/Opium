import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { png8, quantize } from './png8';

describe('compact cut-outs', () => {
  const w = 64;
  const h = 48;
  const px = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const x = i % w;
    px.set([x * 4, 90 + (i % 7), 200 - x, x < 8 ? 0 : x < 12 ? 120 : 255], i * 4);
  }
  it('stay close to the original, with clear and solid parts exact', () => {
    const { palette, index } = quantize(px);
    let worst = 0;
    for (let i = 0; i < w * h; i++) {
      const e = index[i] * 4;
      const a = px[i * 4 + 3];
      if (a === 0) expect(palette[e + 3]).toBe(0);
      else {
        if (a === 255) expect(palette[e + 3]).toBe(255);
        for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(palette[e + c] - px[i * 4 + c]));
      }
    }
    expect(worst).toBeLessThan(12);
  });
  it('are valid PNG files', async () => {
    const b = Buffer.from(await png8(px, w, h));
    expect(b.subarray(1, 4).toString()).toBe('PNG');
    expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual([w, h]);
    const at = b.indexOf('IDAT');
    expect(inflateSync(b.subarray(at + 4, at + 4 + b.readUInt32BE(at - 4)))).toHaveLength((w + 1) * h);
  });
  it('handle an empty picture', async () => {
    expect((await png8(new Uint8ClampedArray(16), 2, 2)).length).toBeGreaterThan(40);
  });
});
