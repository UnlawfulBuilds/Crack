const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve('/home/user/index.html');

const W = Number(process.argv[2] || 1440);
const H = Number(process.argv[3] || 900);
const OUT = process.argv[4] || '/home/user/tools/shots';
const only = process.argv[5] ? process.argv[5].split(',') : null;

(async () => {
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl']
  });
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR ' + (e.stack || e.message)));
  page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => document.body.classList.contains('is-ready'), null, { timeout: 30000 });
  await page.waitForTimeout(2600);

  const M = await page.evaluate(() => {
    const y = window.scrollY, vh = window.innerHeight;
    const box = id => { const el = document.getElementById(id); const r = el.getBoundingClientRect(); return { top: r.top + y, h: r.height }; };
    const m = {};
    ['hero', 'crack', 'flavours', 'products', 'story', 'bundles', 'reviews'].forEach(id => { m[id] = box(id); });
    m.vh = vh;
    m.crack.pin = Math.max(1, m.crack.h - vh);
    m.flavours.pin = Math.max(1, m.flavours.h - vh);
    return m;
  });

  const stops = [
    ['01-hero', 0],
    ['03-crack-spin', M.crack.top + M.crack.pin * 0.30],
    ['04-crack-open', M.crack.top + M.crack.pin * 0.78],
    ['05-crack-copy', M.crack.top + M.crack.pin * 0.92],
    ['06-flav0', M.flavours.top + M.flavours.pin * (0.9 / 4)],
    ['08-flav1', M.flavours.top + M.flavours.pin * (1.9 / 4)],
    ['10-flav3', M.flavours.top + M.flavours.pin * (3.9 / 4)],
    ['11-products', M.products.top - 60],
    ['13-process', M.story.top - 60],
    ['14-deal', M.bundles.top + 10],
    ['15-reviews', M.reviews.top - 60]
  ];

  for (const [name, y] of stops) {
    if (only && !only.some(o => name.includes(o))) continue;
    await page.evaluate(v => window.scrollTo(0, v), Math.round(y));
    await page.waitForTimeout(2600);
    await page.screenshot({ path: path.join(OUT, name + '.png') });
    console.log('shot', name, Math.round(y));
  }
  console.log(errs.length ? 'ERRORS: ' + errs.slice(0, 6).join(' | ') : 'no console errors');
  await browser.close();
})();
