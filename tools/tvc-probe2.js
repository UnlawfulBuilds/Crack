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

  const sections = await page.evaluate(() => ({
    s1_soundToggleExists: !!document.getElementById('soundToggle'),
    s2_metersInjected: document.querySelectorAll('.card .meters').length,
    s3_pairBadge: document.getElementById('pairBadge')?.textContent,
    s4_upsellFilled: document.getElementById('cartUpsell')?.innerHTML?.includes('Complete Your Dawat'),
    s4_mcbHidden: document.getElementById('mobileCartBar')?.hidden,
    s6_ingCalloutExists: !!document.getElementById('ingCallout'),
    tvcModalExists: !!document.getElementById('tvcModal'),
    watchFilmExists: !!document.getElementById('watchFilm')
  }));
  console.log('Section side effects:', JSON.stringify(sections, null, 2));

  // Probe: does a fresh click listener on watchFilm fire?
  await page.evaluate(() => {
    window.__probeFired = false;
    document.getElementById('watchFilm').addEventListener('click', () => { window.__probeFired = true; });
  });
  await page.evaluate(() => document.getElementById('watchFilm').click());
  await page.waitForTimeout(300);
  const probe = await page.evaluate(() => ({
    probeFired: window.__probeFired,
    tvcHidden: document.getElementById('tvcModal').hidden
  }));
  console.log('Probe listener:', JSON.stringify(probe));

  // Probe: manually invoke what playTvc does
  const manual = await page.evaluate(() => {
    const m = document.getElementById('tvcModal');
    m.hidden = false;
    m.classList.remove('is-playing');
    void m.offsetWidth;
    m.classList.add('is-playing');
    return { hidden: m.hidden, playing: m.classList.contains('is-playing') };
  });
  console.log('Manual playTvc replica:', JSON.stringify(manual));

  console.log('Errors:', errors.length ? errors : 'none');
  await browser.close();
})();
