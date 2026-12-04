const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl']
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));

  await page.goto('http://localhost:8000/index.html', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(2500);

  // Probe 1: does the sound toggle (same IIFE, section 1) work?
  const soundBefore = await page.evaluate(() => document.querySelector('#soundToggle .sound-ico')?.textContent);
  await page.click('#soundToggle');
  await page.waitForTimeout(300);
  const soundAfter = await page.evaluate(() => document.querySelector('#soundToggle .sound-ico')?.textContent);
  console.log('Sound toggle:', JSON.stringify(soundBefore), '->', JSON.stringify(soundAfter), '(IIFE section 1 ran:', soundBefore !== soundAfter, ')');

  // Probe 2: dispatch click via JS directly on watchFilm
  await page.evaluate(() => document.getElementById('watchFilm').click());
  await page.waitForTimeout(400);
  const afterJsClick = await page.evaluate(() => ({
    tvcHidden: document.getElementById('tvcModal').hidden,
    tvcPlaying: document.getElementById('tvcModal').classList.contains('is-playing'),
    filmPlaying: document.getElementById('brandFilm').classList.contains('is-playing')
  }));
  console.log('After JS .click():', JSON.stringify(afterJsClick));

  // Probe 3: manually unhide modal and check computed display
  const manual = await page.evaluate(() => {
    const m = document.getElementById('tvcModal');
    m.hidden = false;
    m.classList.add('is-playing');
    const cs = getComputedStyle(m);
    return { display: cs.display, zIndex: cs.zIndex, position: cs.position };
  });
  console.log('Manual unhide:', JSON.stringify(manual));

  console.log('Errors:', errors.length ? errors : 'none');
  await browser.close();
})();
