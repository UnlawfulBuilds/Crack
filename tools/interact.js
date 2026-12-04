const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve('/home/user/index.html');

let pass = 0, fail = 0;
const ok = (name, cond, info) => {
  if (cond) { pass++; console.log('PASS', name, ' -> ', info === undefined ? '' : info); }
  else { fail++; console.log('FAIL', name, ' -> ', info === undefined ? '' : info); }
};

(async () => {
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl']
  });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('PAGEERROR ' + (e.stack || e.message)));
  page.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => document.body.classList.contains('is-ready'), null, { timeout: 30000 });
  await page.waitForTimeout(2000);

  // filters
  await page.click('#filters .chip[data-filter="spicy"]');
  await page.waitForTimeout(400);
  const spicy = await page.evaluate(() => Array.from(document.querySelectorAll('#productGrid .card:not(.hide) h3')).map(h => h.textContent));
  ok('spicy filter', spicy.length === 3 && spicy.includes('Santy Hot Chilli'), spicy.join(','));
  await page.click('#filters .chip[data-filter="all"]');
  await page.waitForTimeout(300);
  ok('all filter restores', (await page.$$('#productGrid .card:not(.hide)')).length === 8);

  // cart
  await page.click('#productGrid .card .add-btn');
  await page.waitForTimeout(400);
  ok('badge shows 1', (await page.textContent('#cartCount')).trim() === '1');
  await page.click('#cartBtn');
  await page.waitForTimeout(700);
  ok('cart opens', await page.evaluate(() => document.getElementById('cart').classList.contains('open')));
  ok('subtotal', (await page.textContent('#cartTotal')).includes('260'), await page.textContent('#cartTotal'));
  await page.click('#cartItems .ci-qty button[data-act="inc"]');
  await page.waitForTimeout(300);
  ok('qty + doubles subtotal', (await page.textContent('#cartTotal')).includes('520'), await page.textContent('#cartTotal'));

  // checkout sheet
  await page.click('#checkoutBtn');
  await page.waitForTimeout(900);
  const ckOpen = await page.evaluate(() => ({
    sheet: document.getElementById('checkout').classList.contains('open'),
    cart: document.getElementById('cart').classList.contains('open'),
    total: document.getElementById('ckTotal').textContent,
    free: document.getElementById('ckFree').textContent
  }));
  ok('checkout sheet opens (cart closes)', ckOpen.sheet && !ckOpen.cart, JSON.stringify(ckOpen));
  ok('checkout total includes delivery', ckOpen.total.includes('670'), ckOpen.total);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  ok('escape closes checkout', await page.evaluate(() => !document.getElementById('checkout').classList.contains('open')));
  ok('body scroll restored', (await page.evaluate(() => document.body.style.overflow)) === '');

  // persistence
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => document.body.classList.contains('is-ready'), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  ok('cart persists', (await page.textContent('#cartCount')).trim() === '2');
  await page.click('#cartBtn');
  await page.waitForTimeout(600);
  await page.click('#clearCart');
  await page.waitForTimeout(400);
  ok('clear cart', (await page.textContent('#cartCount')).trim() === '0');
  await page.click('#closeCart');
  await page.waitForTimeout(500);

  // sound toggle
  await page.click('#soundBtn');
  await page.waitForTimeout(300);
  ok('sound on', await page.evaluate(() => document.getElementById('soundBtn').classList.contains('is-on') && document.getElementById('soundBtn').getAttribute('aria-pressed') === 'true'));
  await page.click('#soundBtn');
  await page.waitForTimeout(200);
  ok('sound off', await page.evaluate(() => !document.getElementById('soundBtn').classList.contains('is-on')));

  // newsletter
  await page.fill('#signupForm input', '12345');
  await page.click('#signupForm button');
  await page.waitForTimeout(300);
  ok('newsletter rejects bad number', (await page.textContent('#formMsg')).includes('valid Pakistani mobile'));
  await page.fill('#signupForm input', '03001234567');
  await page.click('#signupForm button');
  await page.waitForTimeout(300);
  ok('newsletter accepts good number', (await page.textContent('#formMsg')).includes('discount code'), await page.textContent('#formMsg'));

  // flavour dots
  await page.click('#flavDots button[data-i="2"]');
  await page.waitForFunction(() => document.getElementById('flavNum').textContent === '03', null, { timeout: 15000 }).catch(() => {});
  ok('flavour dot 3', (await page.textContent('#flavNum')) === '03', await page.textContent('#flavNum'));

  // CTA scroll
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(800);
  await page.click('#crackCta');
  await page.waitForFunction(() => document.getElementById('crackStage').classList.contains('is-cracked'), null, { timeout: 20000 }).catch(() => {});
  const cta = await page.evaluate(() => ({ cracked: document.getElementById('crackStage').classList.contains('is-cracked'), y: Math.round(scrollY) }));
  ok('CTA scrolls to the crack', cta.cracked && cta.y > 500, JSON.stringify(cta));

  ok('desktop: no console/page errors', errs.length === 0, errs.slice(0, 4).join(' | '));

  // ---- mobile
  const mp = await ctx.newPage();
  await mp.setViewportSize({ width: 390, height: 844 });
  const merrs = [];
  mp.on('pageerror', e => merrs.push('PAGEERROR ' + (e.stack || e.message)));
  mp.on('console', m => { if (m.type() === 'error') merrs.push('CONSOLE ' + m.text()); });
  await mp.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await mp.waitForFunction(() => document.body.classList.contains('is-ready'), null, { timeout: 30000 });
  await mp.waitForTimeout(1500);
  const ov = await mp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok('mobile: no horizontal overflow', ov === 0, ov + 'px');
  await mp.click('#burger');
  await mp.waitForTimeout(500);
  ok('mobile: burger opens menu', await mp.evaluate(() => document.getElementById('mobileMenu').classList.contains('open')));
  await mp.click('#mobileMenu a');
  await mp.waitForTimeout(800);
  ok('mobile: menu link closes menu', await mp.evaluate(() => !document.getElementById('mobileMenu').classList.contains('open')));
  ok('mobile: no console/page errors', merrs.length === 0, merrs.slice(0, 4).join(' | '));

  // ---- reduced motion
  const rp = await ctx.newPage();
  await rp.emulateMedia({ reducedMotion: 'reduce' });
  await rp.goto(URL, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await rp.waitForFunction(() => document.body.classList.contains('is-ready'), null, { timeout: 30000 });
  await rp.waitForTimeout(1500);
  const rev = await rp.evaluate(() => {
    const all = Array.from(document.querySelectorAll('.reveal'));
    const vis = all.filter(e => parseFloat(getComputedStyle(e).opacity) > 0.9).length;
    return { total: all.length, visible: vis };
  });
  ok('reduced motion: content visible', rev.visible === rev.total, JSON.stringify(rev));

  console.log('\n' + pass + '/' + (pass + fail) + ' passed');
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
