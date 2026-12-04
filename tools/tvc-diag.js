const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl']
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message + '\n' + (e.stack || '')));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });

  await page.goto('http://localhost:8000/index.html', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(3000);

  console.log('Errors on load:');
  errors.forEach(e => console.log('  ' + e.split('\n')[0]));

  // Check if the TVC IIFE ran at all: does clicking watchFilm open the modal?
  await page.click('#watchFilm');
  await page.waitForTimeout(500);
  const state = await page.evaluate(() => ({
    tvcHidden: document.getElementById('tvcModal').hidden,
    filmPlaying: document.getElementById('brandFilm').classList.contains('is-playing'),
    soundBtn: !!document.getElementById('soundToggle'),
    pairing: !!document.getElementById('pairing'),
    cartUpsell: !!document.getElementById('cartUpsell'),
    mobileCartBar: !!document.getElementById('mobileCartBar'),
    ingCallout: !!document.getElementById('ingCallout')
  }));
  console.log('State after click:', JSON.stringify(state, null, 2));

  console.log('Errors after click:');
  errors.forEach(e => console.log('  ' + e.split('\n')[0]));
  await browser.close();
})();
