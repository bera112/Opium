// Generates App Store screenshots (6.9" iPhone and 13" iPad) from the running app.
// Usage: npm run build && npx vite preview --port 4173 &  then  node scripts/screenshots.cjs
// Needs Playwright with Chromium. The AI answers shown are sample content for the store images.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const OUT = path.resolve(__dirname, '../appstore/screenshots');
const URL = process.env.APP_URL || 'http://localhost:4173/';

const SHOTS = [
  { id: '1-today', title: 'Know what to wear', sub: 'Your daily outfit, picked for the weather', go: async (p) => {} },
  { id: '2-mix', title: 'Mix & match', sub: 'Swipe each layer, then shuffle the rest', go: async (p) => { await p.click('nav >> text=Outfits'); await p.waitForTimeout(900); } },
  { id: '3-tryon', title: 'Try it on first', sub: 'See any outfit on you or on an avatar', go: async (p) => { await p.click('nav >> text=Outfits'); await p.click('.scroll-seg >> text=Ideas'); await p.click('.outfit >> nth=0 >> text=Try on'); await p.waitForTimeout(2200); } },
  { id: '4-stylist', title: 'Your own stylist', sub: 'Ask anything about your wardrobe', go: async (p) => {
      await p.click('nav >> text=Stylist'); await p.waitForTimeout(400);
      await p.fill('.chat-input input', 'What should I wear to a garden wedding in May?'); await p.click('.chat-input .btn'); await p.waitForTimeout(900);
      await p.evaluate(() => document.querySelector('.chat').scrollIntoView({ block: 'start' })); await p.evaluate(() => window.scrollBy(0, -90)); } },
  { id: '5-shop', title: 'Shop smarter', sub: 'Know what a piece adds before you buy it', go: async (p) => { await p.click('nav >> text=Shop'); } },
  { id: '6-planner', title: 'Plan your week', sub: 'Plan ahead and look back at what you wore', go: async (p) => { await p.click('nav >> text=Outfits'); await p.click('.scroll-seg >> text=Planner'); } },
];

async function capture(device, suffix, frameW, frameH, scale) {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: device.viewport, deviceScaleFactor: scale, isMobile: device.mobile, hasTouch: device.mobile, colorScheme: 'light' });
  const files = [];
  for (const s of SHOTS) {
    const p = await ctx.newPage();
    // Sample weather for the store images.
    await p.route('**/api.open-meteo.com/**', (r) => r.fulfill({ json: { daily: { weather_code: [2], temperature_2m_max: [18], temperature_2m_min: [11], precipitation_probability_max: [10] } } }));
    await p.route('**/api/health', (r) => r.fulfill({ json: { stylist: true, describe: true, finds: true, tryon: false } }));
    await p.route('**/api/chat', (r) => r.fulfill({ json: {
      reply: 'Go light and polished: your sky oxford with the beige chinos feels right for a garden, and the loafers keep it smart. Add the camel coat if the evening gets cool.',
      outfits: [{ title: 'Garden wedding', itemIds: ['own-oxford', 'own-chinos', 'own-loafers'] }, { title: 'If it’s chilly', itemIds: ['own-camel-coat', 'own-grey-knit', 'own-black-trousers', 'own-loafers'] }],
      picks: [{ itemId: 'shop-navy-blazer', reason: 'Dresses up every smart outfit you own.' }] } }));
    await p.goto(URL);
    await p.evaluate(() => {
      const KEY = 'opium.v1';
      const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      const base = raw || {};
      const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
      localStorage.removeItem('hanger.weather');
      localStorage.setItem(KEY, JSON.stringify({ ...base, weatherPlace: { name: 'London, England, United Kingdom', lat: 51.51, lon: -0.13 }, welcomed: true, sampleNoticeHidden: true, aiConsent: 'granted', wearLog: [{ day: day(1), itemIds: ['own-oxford', 'own-chinos', 'own-loafers'] }, { day: day(2), itemIds: ['own-black-tee', 'own-jeans', 'own-white-sneakers'] }, { day: day(4), itemIds: ['own-grey-knit', 'own-black-trousers', 'own-loafers', 'own-camel-coat'] }], plans: { [day(-1)]: ['own-denim-jacket', 'own-white-tee', 'own-chinos', 'own-white-sneakers'], [day(-3)]: ['own-hoodie', 'own-jeans', 'own-brown-boots'] } }));
    });
    await p.reload();
    await p.waitForTimeout(900);
    await s.go(p);
    await p.waitForTimeout(700);
    const raw = path.join(OUT, `raw-${suffix}-${s.id}.png`);
    await p.screenshot({ path: raw });
    files.push({ ...s, raw });
    await p.close();
  }
  // Frame each screenshot with a headline.
  const fp = await (await b.newContext({ viewport: { width: frameW, height: frameH }, deviceScaleFactor: 1 })).newPage();
  for (const [i, s] of files.entries()) {
    const img = fs.readFileSync(s.raw).toString('base64');
    const dark = i % 2 === 1;
    const k = frameW / 1320;
    await fp.setContent(`<html><body style="margin:0">
      <div style="width:${frameW}px;height:${frameH}px;background:${dark ? '#191512' : '#efe6d8'};display:flex;flex-direction:column;align-items:center;overflow:hidden;font-family:-apple-system,'Helvetica Neue',sans-serif">
        <div style="padding:${150 * k}px ${90 * k}px ${60 * k}px;text-align:center">
          <div style="font:600 ${118 * k}px/1.05 'Iowan Old Style',Palatino,Georgia,serif;color:${dark ? '#f6eee0' : '#191714'};letter-spacing:-1px">${s.title}</div>
          <div style="margin-top:${28 * k}px;font-size:${48 * k}px;line-height:1.3;color:${dark ? '#cdbfae' : '#5b534a'}">${s.sub}</div>
        </div>
        <img src="data:image/png;base64,${img}" style="width:${frameW * (suffix === 'iphone' ? 0.8 : 0.84)}px;border-radius:${58 * k}px;box-shadow:0 ${40 * k}px ${110 * k}px rgba(0,0,0,${dark ? 0.55 : 0.22}), 0 0 0 ${10 * k}px ${dark ? '#2b2622' : '#ffffff'}">
      </div></body></html>`);
    await fp.screenshot({ path: path.join(OUT, `${suffix}-${s.id}.png`) });
    fs.unlinkSync(s.raw);
  }
  await b.close();
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await capture({ viewport: { width: 440, height: 956 }, mobile: true }, 'iphone', 1320, 2868, 3); // 6.9" iPhone
  await capture({ viewport: { width: 1032, height: 1376 }, mobile: true }, 'ipad', 2064, 2752, 2); // 13" iPad
  console.log('Screenshots written to', OUT);
})();
