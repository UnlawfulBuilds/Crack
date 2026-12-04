const { chromium } = require('playwright');
const fs = require('fs');

const URL = 'http://localhost:8000/index.html';
const OUT = '/home/user/.cache/shots/tvc';
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--autoplay-policy=no-user-gesture-required']
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => document.body.classList.contains('is-ready'), null, { timeout: 30000 }).catch(() => {});

  // 1. Click the "Watch the commercial" button
  await page.click('#tvcBtn');
  await page.waitForTimeout(400);

  const state1 = await page.evaluate(() => {
    const m = document.getElementById('tvcModal');
    const f = document.getElementById('brandFilm');
    return {
      tvcHidden: m.hidden,
      tvcPlaying: m.classList.contains('is-playing'),
      filmPlaying: f.classList.contains('is-playing')
    };
  });
  console.log('After tvcBtn click:', JSON.stringify(state1));

  // 2. Screenshot mid-animation
  await page.waitForTimeout(700);
  await page.screenshot({ path: OUT + '/01-pack-drop.png' });

  // 3. Screenshot after chips burst + tagline
  await page.waitForTimeout(3000);
  await page.screenshot({ path: OUT + '/02-chips-tagline.png' });

  // 4. Verify no overlap between tagline and pack
  const overlap = await page.evaluate(() => {
    const pack = document.querySelector('.tvc-pack').getBoundingClientRect();
    const tag = document.getElementById('tvcTagline').getBoundingClientRect();
    return { packBottom: Math.round(pack.bottom), tagTop: Math.round(tag.top), overlaps: tag.top < pack.bottom };
  });
  console.log('Overlap check:', JSON.stringify(overlap));

  // 5. Verify animation states
  const state2 = await page.evaluate(() => {
    const pack = getComputedStyle(document.querySelector('.tvc-pack'));
    const tag = getComputedStyle(document.getElementById('tvcTagline'));
    const chips = [...document.querySelectorAll('.tvc-chip')].map(c => getComputedStyle(c).opacity);
    return { packOpacity: pack.opacity, tagOpacity: tag.opacity, chipOpacities: chips };
  });
  console.log('Animation state:', JSON.stringify(state2));

  // 6. Test close button
  await page.click('#tvcClose');
  await page.waitForTimeout(300);
  const closed = await page.evaluate(() => document.getElementById('tvcModal').hidden);
  console.log('Close works:', closed);

  // 7. Reopen via replay
  await page.click('#tvcBtn');
  await page.waitForTimeout(400);
  await page.click('#tvcReplay');
  await page.waitForTimeout(400);
  const replayed = await page.evaluate(() => !document.getElementById('tvcModal').hidden && document.getElementById('tvcModal').classList.contains('is-playing'));
  console.log('Replay works:', replayed);

  // 8. Verify watchFilm now ONLY plays the launch film (no TVC conflict)
  await page.click('#tvcClose');
  await page.waitForTimeout(200);
  await page.click('#watchFilm');
  await page.waitForTimeout(400);
  const filmOnly = await page.evaluate(() => ({
    filmPlaying: document.getElementById('brandFilm').classList.contains('is-playing'),
    tvcHidden: document.getElementById('tvcModal').hidden
  }));
  console.log('watchFilm plays film only:', JSON.stringify(filmOnly));

  console.log('Errors:', errors.length ? errors : 'none');
  await browser.close();
})();
