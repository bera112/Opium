import { afterEach, describe, expect, it } from 'vitest';
import { affiliate, goPath, searchLink, sign, verify } from './affiliate';
import { goHandler } from './go';

const run = (url: string) => {
  const res = { statusCode: 0, headers: {} as Record<string, string>, setHeader(k: string, v: string) { this.headers[k] = v; }, end() {} };
  goHandler({ url } as never, res as never);
  return res;
};

describe('commission links', () => {
  afterEach(() => {
    delete process.env.SKIMLINKS_ID;
    delete process.env.AMAZON_TAG;
  });
  it('signs links so /api/go is not an open redirect', () => {
    const u = 'https://www.example-store.com/p/1';
    expect(verify(u, sign(u))).toBe(true);
    expect(verify('https://evil.example/', sign(u))).toBe(false);
    expect(run('/api/go?u=https%3A%2F%2Fevil.example%2F&s=nope').statusCode).toBe(400);
    const ok = run(goPath(u));
    expect(ok.statusCode).toBe(302);
    expect(ok.headers.Location).toBe(u);
  });
  it('wraps links with the configured programme', () => {
    process.env.SKIMLINKS_ID = '123X456';
    expect(affiliate('https://www.example-store.com/p/1')).toContain('go.skimresources.com/?id=123X456');
    process.env.AMAZON_TAG = 'hanger-20';
    expect(affiliate('https://www.amazon.com/dp/B000')).toBe('https://www.amazon.com/dp/B000?tag=hanger-20');
    expect(searchLink('black loafers')).toContain('tag=hanger-20');
  });
});
