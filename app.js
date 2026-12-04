/* =========================================================
   CRACK SANTY — UI + scroll choreography
   ========================================================= */
(function () {
  'use strict';

  const DATA = window.CS_DATA;
  const STORE = DATA.STORE || {};
  const Scene = window.CrackSantyScene || null;
  const $ = (s, c) => (c || document).querySelector(s);
  const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b === undefined ? 1 : b, Math.max(a === undefined ? 0 : a, v));
  const smooth = t => t * t * (3 - 2 * t);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ---------- element cache ---------- */
  const els = {};
  (function cache() {
    ['progressBar', 'nav', 'bdBurst', 'gBadge', 'gCrack', 'gFlav', 'gProc', 'gDeal', 'crackStage', 'crackHint',
      'flavStage', 'flavNum', 'flavDots', 'hero', 'crack', 'flavours', 'products', 'story', 'bundles', 'reviews',
      'preloader', 'heroStage', 'cursor'].forEach(id => { els[id] = document.getElementById(id); });
    els.ghost = $('.ghost');
    els.foot = $('footer');
    els.panels = $$('.flav');
    els.dots = $$('#flavDots button');
    els.curF = $$('.curtain').slice(0, 4);
    els.curProc = $('.c-proc');
    els.curDeal = $('.c-deal');
  })();

  /* ---------- product grid ---------- */
  const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.6l2.9 6 6.5.9-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.1 1.1-6.5L2.6 9.5l6.5-.9L12 2.6z" fill="currentColor"/></svg>';
  const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  const stars = r => STAR.repeat(Math.round(r)) + STAR.repeat(5 - Math.round(r));

  function cardHTML(p, i) {
    const f = DATA.FLAV[p.label] || DATA.FLAV.classic;
    const swatch = 'linear-gradient(160deg,' + f.c1 + ',' + f.c2 + ')';
    const heat = p.cat.includes('spicy') ? 3 : p.cat.includes('sweet') ? 0 : p.cat.includes('bundle') ? 2 : 1;
    const media = p.photo
      ? '<img class="card-photo" src="' + p.photo + '" data-id="' + p.id + '" alt="' + p.name + '" loading="lazy">'
      : '<div class="photo-slot" aria-hidden="true">' +
          '<span class="ps-corner tl"></span><span class="ps-corner tr"></span><span class="ps-corner bl"></span><span class="ps-corner br"></span>' +
        '</div>';
    const heatHTML = '<span class="heat" title="Heat level">' + [0,1,2].map(k => '<i class="' + (k < heat ? 'on' : '') + '"></i>').join('') + '</span>';
    return (
      '<article class="card reveal" data-reveal="spin" data-cat="' + p.cat.join(' ') + '" style="--d:' + ((i % 4) * 70) + 'ms;--c1:' + f.c1 + ';--c2:' + f.c2 + '">' +
        '<div class="card-inner tilt">' +
          '<div class="card-visual">' +
            (p.tag ? '<span class="tag ' + (p.tag === 'HOT' ? 'hot' : p.tag === 'SALE' ? 'sale' : '') + '">' + p.tag + '</span>' : '') +
            media +
          '</div>' +
          '<div class="card-body">' +
            '<div class="card-meta"><span class="flav-pill">' + (f.tag || '') + '</span>' + heatHTML + '</div>' +
            '<h3>' + p.name + '</h3>' +
            '<p class="desc">' + p.desc + '</p>' +
            '<div class="rating"><span class="stars-sm">' + stars(p.rating) + '</span><span>' + p.rating.toFixed(1) + ' · ' + p.reviews + ' reviews</span></div>' +
            '<div class="card-foot">' +
              '<div class="price"><span class="now">Rs. ' + p.price.toLocaleString() + '</span>' +
              (p.was ? '<span class="was">Rs. ' + p.was.toLocaleString() + '</span>' : '') + '</div>' +
              '<button class="add-btn" data-name="' + p.name + '" data-price="' + p.price + '" data-swatch="' + swatch + '">Add</button>' +
            '</div>' +
          '</div>' +
          '<span class="glare"></span>' +
        '</div>' +
      '</article>'
    );
  }
  const grid = $('#productGrid');
  grid.innerHTML = DATA.PRODUCTS.map(cardHTML).join('');

  // 3D pack renders arrive from the scene once it is ready
  function applyThumbs(thumbs) {
    $$('img[data-id]').forEach(img => {
      const src = thumbs[img.dataset.id];
      if (src) { img.src = src; img.classList.add('has-img'); }
    });
  }
  document.addEventListener('cs:thumbs', e => applyThumbs(e.detail || {}));
  if (window.CrackSantyThumbs) applyThumbs(window.CrackSantyThumbs);
  // if a supplied photo cannot be loaded, fall back to the 3D pack render
  document.addEventListener('error', e => {
    const img = e.target;
    if (!img || img.tagName !== 'IMG' || !img.classList.contains('card-photo')) return;
    const t = (window.CrackSantyThumbs || {})[img.dataset.id];
    if (t && img.src !== t) { img.src = t; img.classList.add('has-img'); }
  }, true);

  /* ---------- filters ---------- */
  const chips = $$('#filters .chip');
  chips.forEach(c => c.addEventListener('click', () => {
    chips.forEach(x => x.classList.remove('is-active'));
    c.classList.add('is-active');
    const f = c.dataset.filter;
    $$('#productGrid .card').forEach(card => {
      card.classList.toggle('hide', !(f === 'all' || card.dataset.cat.split(' ').includes(f)));
    });
    observeReveals();
    revealVisible();
  }));

  /* ---------- cart ---------- */
  let cart = [];
  let panel = null;                 // 'cart' | 'checkout' | null
  const cartEl = $('#cart'), overlay = $('#overlay'), cartItems = $('#cartItems');
  const cartTotal = $('#cartTotal'), cartCount = $('#cartCount'), toast = $('#toast');
  const money = n => 'Rs. ' + n.toLocaleString();

  function syncOverlay() {
    const any = panel !== null;
    overlay.classList.toggle('open', any);
    document.body.style.overflow = any ? 'hidden' : '';
  }

  function saveCart() { try { localStorage.setItem('cracksanty_cart', JSON.stringify(cart)); } catch (e) { /* private mode */ } }
  function loadCart() { try { cart = JSON.parse(localStorage.getItem('cracksanty_cart')) || []; } catch (e) { cart = []; } }

  function renderCart() {
    if (!cart.length) {
      cartItems.innerHTML = '<div class="cart-empty"><span>🥨</span>Your cart is empty.<br/>Add some Santy crunch!</div>';
    } else {
      cartItems.innerHTML = cart.map((it, i) => (
        '<div class="ci">' +
          '<div class="ci-swatch" style="background:' + (it.swatch || 'linear-gradient(160deg,#FF5B2E,#D4110C)') + '">S</div>' +
          '<div class="ci-info"><strong>' + it.name + '</strong><small>' + money(it.price) + ' each</small></div>' +
          '<div class="ci-qty">' +
            '<button data-act="dec" data-i="' + i + '" aria-label="Decrease">−</button>' +
            '<span>' + it.qty + '</span>' +
            '<button data-act="inc" data-i="' + i + '" aria-label="Increase">+</button>' +
          '</div>' +
          '<strong class="ci-total">' + money(it.price * it.qty) + '</strong>' +
        '</div>'
      )).join('');
    }
    cartTotal.textContent = money(cart.reduce((s, it) => s + it.price * it.qty, 0));
    cartCount.textContent = cart.reduce((s, it) => s + it.qty, 0);
    cartCount.classList.toggle('show', cart.length > 0);
    saveCart();
  }

  function addToCart(name, price, swatch) {
    const existing = cart.find(it => it.name === name);
    if (existing) existing.qty++; else cart.push({ name: name, price: price, qty: 1, swatch: swatch });
    renderCart();
    showToast(name + ' added to cart');
  }

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toast.classList.remove('show'), 2200);
  }

  document.addEventListener('click', e => {
    const btn = e.target.closest('.add-btn');
    if (btn) {
      addToCart(btn.dataset.name, Number(btn.dataset.price), btn.dataset.swatch);
      const label = btn.dataset.label || btn.textContent;
      btn.dataset.label = label;
      btn.classList.add('added');
      btn.textContent = 'Added ✓';
      setTimeout(() => { btn.classList.remove('added'); btn.textContent = label; }, 1400);
      return;
    }
    const q = e.target.closest('[data-act]');
    if (q) {
      const i = Number(q.dataset.i);
      if (q.dataset.act === 'inc') cart[i].qty++;
      if (q.dataset.act === 'dec') { cart[i].qty--; if (cart[i].qty <= 0) cart.splice(i, 1); }
      renderCart();
    }
  });

  function openCart() { cartEl.classList.add('open'); panel = 'cart'; syncOverlay(); }
  function closeCart() { cartEl.classList.remove('open'); if (panel === 'cart') panel = null; syncOverlay(); }
  $('#cartBtn').addEventListener('click', openCart);
  $('#closeCart').addEventListener('click', closeCart);
  overlay.addEventListener('click', () => { closeCart(); closeCheckout(); });
  $('#clearCart').addEventListener('click', () => { cart = []; renderCart(); showToast('Cart cleared'); });
  $('#checkoutBtn').addEventListener('click', openCheckout);

  /* ---------- checkout: WhatsApp order + cash on delivery ---------- */
  const ck = {
    sheet: $('#checkout'), items: $('#ckItems'), sub: $('#ckSubtotal'), del: $('#ckDelivery'),
    total: $('#ckTotal'), free: $('#ckFree'), form: $('#ckForm'), err: $('#ckErr'),
    name: $('#ckName'), phone: $('#ckPhone'), addr: $('#ckAddr'), city: $('#ckCity'),
    done: $('#ckDone'), doneMsg: $('#ckDoneMsg')
  };
  const FREE_OVER = STORE.freeDeliveryOver || 2000;
  const DELIVERY_FEE = STORE.deliveryFee || 150;

  function totals() {
    const sub = cart.reduce((s, it) => s + it.price * it.qty, 0);
    const fee = (sub === 0 || sub >= FREE_OVER) ? 0 : DELIVERY_FEE;
    return { sub: sub, fee: fee, total: sub + fee };
  }

  function renderCheckout() {
    const t = totals();
    ck.items.innerHTML = cart.length
      ? cart.map(it => '<li><span>' + it.name + ' × ' + it.qty + '</span><b>' + money(it.price * it.qty) + '</b></li>').join('')
      : '<li><span>Your cart is empty</span><b>Rs. 0</b></li>';
    ck.sub.textContent = money(t.sub);
    ck.del.textContent = t.fee ? money(t.fee) : 'Free';
    ck.total.textContent = money(t.total);
    ck.free.textContent = t.sub === 0 ? ''
      : (t.fee ? 'Add ' + money(FREE_OVER - t.sub) + ' more for free delivery.' : 'Free delivery applied to this order.');
  }

  function openCheckout() {
    if (!cart.length) { showToast('Your cart is empty — add some Santy!'); return; }
    renderCheckout();
    ck.err.textContent = '';
    ck.sheet.classList.remove('is-done');
    ck.sheet.classList.add('open');
    ck.sheet.setAttribute('aria-hidden', 'false');
    cartEl.classList.remove('open');
    panel = 'checkout';
    syncOverlay();
  }
  function closeCheckout() {
    if (!ck.sheet.classList.contains('open')) return;
    ck.sheet.classList.remove('open');
    ck.sheet.setAttribute('aria-hidden', 'true');
    if (panel === 'checkout') panel = null;
    syncOverlay();
  }
  $('#closeCheckout').addEventListener('click', closeCheckout);
  $('#ckDoneClose').addEventListener('click', closeCheckout);

  function payMethod() {
    const r = ck.form.querySelector('input[name="pay"]:checked');
    return r ? r.value : 'cod';
  }
  function orderMessage() {
    const t = totals();
    const lines = cart.map(it => '• ' + it.name + ' × ' + it.qty + ' — ' + money(it.price * it.qty));
    return [
      'Assalam-o-Alaikum! I would like to order from Crack Santy.',
      '',
      lines.join('\n'),
      '',
      'Subtotal: ' + money(t.sub),
      'Delivery: ' + (t.fee ? money(t.fee) : 'Free'),
      'Total: ' + money(t.total),
      '',
      'Name: ' + ck.name.value.trim(),
      'Phone: ' + ck.phone.value.trim(),
      'Address: ' + ck.addr.value.trim() + ', ' + ck.city.value.trim(),
      'Payment: ' + (payMethod() === 'cod' ? 'Cash on Delivery' : 'Advance payment'),
      '',
      'Please confirm my order. Jazak Allah khair!'
    ].join('\n');
  }
  function validateCheckout() {
    const phone = ck.phone.value.trim().replace(/[\s-]/g, '');
    if (!ck.name.value.trim()) return 'Please enter your name.';
    if (!/^03\d{9}$/.test(phone)) return 'Please enter a valid Pakistani mobile number (03XX XXXXXXX).';
    if (!ck.addr.value.trim()) return 'Please enter your delivery address.';
    if (!ck.city.value.trim()) return 'Please enter your city.';
    return '';
  }
  function copyText(txt) {
    const fallback = () => {
      const ta = document.createElement('textarea');
      ta.value = txt;
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e) { /* clipboard unavailable */ }
      document.body.removeChild(ta);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).catch(fallback);
    else fallback();
  }
  function saveCustomer() {
    try {
      localStorage.setItem('cracksanty_customer', JSON.stringify({
        name: ck.name.value.trim(), phone: ck.phone.value.trim(),
        addr: ck.addr.value.trim(), city: ck.city.value.trim()
      }));
    } catch (e) { /* private mode */ }
  }
  function loadCustomer() {
    try {
      const c = JSON.parse(localStorage.getItem('cracksanty_customer') || 'null');
      if (c) {
        ck.name.value = c.name || '';
        ck.phone.value = c.phone || '';
        ck.addr.value = c.addr || '';
        ck.city.value = c.city || '';
      }
      const p = localStorage.getItem('cracksanty_phone');
      if (p && !ck.phone.value) ck.phone.value = p;
    } catch (e) { /* ignore */ }
  }

  $('#ckSend').addEventListener('click', () => {
    const err = validateCheckout();
    if (err) { ck.err.textContent = err; return; }
    ck.err.textContent = '';
    const t = totals();
    const msg = orderMessage();
    saveCustomer();
    const num = String(STORE.whatsapp || '').replace(/\D/g, '');
    const ref = 'CS-' + String(Date.now()).slice(-6);
    let opened = false;
    if (num) {
      const win = window.open('https://wa.me/' + num + '?text=' + encodeURIComponent(msg), '_blank', 'noopener');
      opened = !!win;
    }
    if (!opened) { copyText(msg); showToast('Order details copied — send them to our WhatsApp.'); }
    ck.doneMsg.textContent = 'Order ' + ref + ' · ' + money(t.total) + ' · ' + ck.name.value.trim() +
      '. We have your details on ' + ck.phone.value.trim() + ' and will confirm before dispatch.';
    ck.sheet.classList.add('is-done');
    cart = [];
    renderCart();
  });
  $('#ckCopy').addEventListener('click', () => {
    if (!cart.length) { showToast('Your cart is empty — add some Santy!'); return; }
    copyText(orderMessage());
    showToast('Order details copied to your clipboard.');
  });
  ck.form.addEventListener('submit', e => { e.preventDefault(); $('#ckSend').click(); });
  loadCustomer();

  /* ---------- mobile menu ---------- */
  const burger = $('#burger'), mobileMenu = $('#mobileMenu');
  function setMenu(open) {
    burger.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', String(open));
    mobileMenu.classList.toggle('open', open);
    document.body.style.overflow = open ? 'hidden' : '';
  }
  burger.addEventListener('click', () => setMenu(!mobileMenu.classList.contains('open')));
  $$('#mobileMenu a').forEach(a => a.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeCart(); closeCheckout(); setMenu(false); }
  });

  /* ---------- scroll choreography ---------- */
  let m = null, prev = performance.now(), curFlav = -1, lastFi = -9, counted = false, crackOpen = false;
  const lastCurtain = {};

  function measure() {
    const y = window.scrollY, vh = window.innerHeight;
    const box = el => { const r = el.getBoundingClientRect(); return { top: r.top + y, h: r.height }; };
    m = { vh: vh, max: Math.max(1, document.documentElement.scrollHeight - vh) };
    m.hero = box(els.hero); m.crack = box(els.crack); m.flavours = box(els.flavours);
    m.products = box(els.products); m.story = box(els.story); m.bundles = box(els.bundles);
    m.reviews = box(els.reviews); m.foot = box(els.foot);
    m.crack.pin = Math.max(1, m.crack.h - vh);
    m.flavours.pin = Math.max(1, m.flavours.h - vh);
    if (Scene) Scene.setMetrics(m);
    if (els.heroStage) {
      const r = els.heroStage.getBoundingClientRect();
      els.gBadge.style.setProperty('--hx', (r.left + r.width / 2).toFixed(1) + 'px');
      els.gBadge.style.setProperty('--hy', (r.top + y + r.height / 2).toFixed(1) + 'px');
    }
  }

  function setCurtain(el, state) {
    if (lastCurtain[el.className] === state) return;
    lastCurtain[el.className] = state;
    el.classList.toggle('is-active', state === 0);
    el.classList.toggle('is-above', state === 1);
  }

  function runCounters() {
    $$('[data-count]').forEach(el => {
      const target = Number(el.dataset.count), suffix = el.dataset.suffix || '';
      if (reduced) { el.textContent = target + suffix; return; }
      const t0 = performance.now(), dur = 1100;
      (function tick(now) {
        const p = clamp((now - t0) / dur);
        el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))) + suffix;
        if (p < 1) requestAnimationFrame(tick);
      })(t0);
    });
  }

  function frame(now) {
    const dt = Math.min(0.1, Math.max(0.001, (now - prev) / 1000));
    prev = now;
    const y = window.scrollY, vh = m.vh;

    els.progressBar.style.transform = 'scaleX(' + clamp(y / m.max).toFixed(4) + ')';
    els.nav.classList.toggle('stuck', y > 44);

    // hero badge fades and grows as you leave the hero
    const heroP = clamp(y / Math.max(1, m.crack.top * 0.6));
    els.gBadge.style.opacity = (1 - smooth(heroP)).toFixed(3);
    els.gBadge.style.transform = 'translate(-50%,-50%) scale(' + (1 + heroP * 0.35).toFixed(3) + ')';

    // ---- the crack
    const cp = clamp((y - m.crack.top) / m.crack.pin);
    const inCrack = y > m.crack.top - vh * 0.2 && y < m.crack.top + m.crack.h;
    els.crackStage.classList.toggle('is-cracked', cp > 0.48);
    const open = cp > 0.62;
    els.crackStage.classList.toggle('is-open', open);
    els.crackHint.classList.toggle('is-hidden', cp > 0.34);
    if (open && !counted) { counted = true; runCounters(); }
    if (!open && counted && cp < 0.45) counted = false;
    const burst = inCrack ? smooth(clamp((cp - 0.56) / 0.12)) * (1 - smooth(clamp((cp - 0.82) / 0.12))) : 0;
    els.bdBurst.style.opacity = burst.toFixed(3);
    const gO = inCrack ? smooth(clamp((cp - 0.36) / 0.12)) * (1 - smooth(clamp((cp - 0.60) / 0.12))) : 0;
    els.gCrack.style.opacity = gO.toFixed(3);
    els.gCrack.style.setProperty('--s', (0.6 + cp * 0.75).toFixed(3));

    // ---- flavours (the panel swaps while the pack is mid-flip)
    const u = clamp((y - m.flavours.top) / m.flavours.pin, 0, 1) * 4;
    const idx = clamp(Math.floor(u - 0.45), 0, 3);
    if (idx !== curFlav) {
      curFlav = idx;
      els.flavStage.dataset.flav = idx;
      els.ghost.dataset.flav = idx;
      els.panels.forEach((p, i) => p.classList.toggle('is-active', i === idx));
      els.dots.forEach((d, i) => d.classList.toggle('is-active', i === idx));
      els.flavNum.textContent = '0' + (idx + 1);
      els.gFlav.textContent = DATA.FLAVOURS[idx].ghost;
    }
    const fIn = smooth(clamp((y - (m.flavours.top - vh * 0.45)) / (vh * 0.4)));
    const fOut = 1 - smooth(clamp((y - (m.flavours.top + m.flavours.pin + vh * 0.05)) / (vh * 0.4)));
    const fO = y > m.flavours.top - vh * 0.6 && y < m.flavours.top + m.flavours.h ? fIn * fOut : 0;
    els.gFlav.style.opacity = fO.toFixed(3);
    els.gFlav.style.transform = 'translate3d(calc(-50% + ' + ((0.5 - (u - idx)) * 16).toFixed(2) + 'vw),-50%,0) scale(' + (0.92 + clamp(u - idx) * 0.1).toFixed(3) + ')';

    // ---- colour curtains
    let fi = -1;
    if (y >= m.flavours.top - vh * 0.55) fi = 0;
    if (y >= m.flavours.top) fi = idx;
    if (y >= m.flavours.top + m.flavours.pin + vh * 0.1) fi = 4;
    if (fi !== lastFi) {
      lastFi = fi;
      els.curF.forEach((c, i) => { c.classList.toggle('is-active', i === fi); c.classList.toggle('is-above', i < fi); });
    }
    const procOn = y >= m.story.top - vh * 0.55;
    const dealOn = y >= m.bundles.top - vh * 0.55;
    const dealGone = y >= m.reviews.top - vh * 0.45;
    setCurtain(els.curProc, dealOn ? 1 : procOn ? 0 : -1);
    setCurtain(els.curDeal, dealGone ? 1 : dealOn ? 0 : -1);

    // ---- process + deal ghost words
    const procP = clamp((y - (m.story.top - vh * 0.5)) / (m.story.h + vh));
    const pO = y > m.story.top - vh * 0.5 && y < m.bundles.top
      ? smooth(clamp((y - (m.story.top - vh * 0.3)) / (vh * 0.4))) * (1 - smooth(clamp((y - (m.bundles.top - vh * 0.7)) / (vh * 0.4))))
      : 0;
    els.gProc.style.opacity = pO.toFixed(3);
    els.gProc.style.transform = 'translate3d(calc(-50% + ' + ((0.5 - procP) * 12).toFixed(2) + 'vw),-50%,0)';

    const dealP = clamp((y - (m.bundles.top - vh * 0.5)) / (m.bundles.h + vh));
    const dO = y > m.bundles.top - vh * 0.5 && y < m.reviews.top
      ? smooth(clamp((y - (m.bundles.top - vh * 0.3)) / (vh * 0.4))) * (1 - smooth(clamp((y - (m.reviews.top - vh * 0.6)) / (vh * 0.4))))
      : 0;
    els.gDeal.style.opacity = dO.toFixed(3);
    els.gDeal.style.transform = 'translate3d(calc(-50% + ' + ((0.5 - dealP) * 12).toFixed(2) + 'vw),-50%,0)';

    if (Scene) Scene.update(y, dt);
    requestAnimationFrame(frame);
  }

  /* ---------- reveal on scroll ---------- */
  let io = null;
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(entries => {
      entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
  }
  function observeReveals() {
    $$('.reveal:not(.in)').forEach(el => { if (io) io.observe(el); else el.classList.add('in'); });
  }
  function revealVisible() {
    $$('.reveal:not(.in)').forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * 1.1) el.classList.add('in');
    });
  }

  /* ---------- 3D tilt, magnetic buttons, cursor ---------- */
  function initTilt() {
    if (!fine || reduced) return;
    $$('.tilt').forEach(el => {
      el.addEventListener('pointermove', e => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        el.style.setProperty('--rx', ((0.5 - py) * 14).toFixed(2) + 'deg');
        el.style.setProperty('--ry', ((px - 0.5) * 16).toFixed(2) + 'deg');
        el.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
        el.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
        el.classList.add('is-tilting');
      });
      el.addEventListener('pointerleave', () => {
        el.classList.remove('is-tilting');
        el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg');
      });
    });
  }
  function initMagnetic() {
    if (!fine || reduced) return;
    $$('.magnetic').forEach(el => {
      el.addEventListener('pointermove', e => {
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        el.style.translate = (dx * 0.22).toFixed(1) + 'px ' + (dy * 0.28).toFixed(1) + 'px';
      });
      el.addEventListener('pointerleave', () => { el.style.translate = '0px 0px'; });
    });
  }
  function initCursor() {
    const c = els.cursor;
    if (!c || !fine || reduced) return;
    let x = window.innerWidth / 2, y = window.innerHeight / 2, tx = x, ty = y;
    window.addEventListener('pointermove', e => { tx = e.clientX; ty = e.clientY; c.classList.add('is-on'); }, { passive: true });
    document.addEventListener('mouseover', e => { c.classList.toggle('is-hover', !!e.target.closest('a,button,.tilt,input')); });
    (function loop() {
      x += (tx - x) * 0.22; y += (ty - y) * 0.22;
      c.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      requestAnimationFrame(loop);
    })();
  }

  /* ---------- newsletter ---------- */
  const signupForm = $('#signupForm'), formMsg = $('#formMsg');
  signupForm.addEventListener('submit', e => {
    e.preventDefault();
    const input = signupForm.querySelector('input');
    const phone = input.value.trim();
    if (!/^03\d{9}$/.test(phone.replace(/[\s-]/g, ''))) {
      formMsg.style.color = '#FF8A6B';
      formMsg.textContent = 'Please enter a valid Pakistani mobile number (03XX XXXXXXX).';
      return;
    }
    formMsg.style.color = '';
    formMsg.textContent = '🎉 Done! Your Rs. 100 discount code is on its way.';
    try { localStorage.setItem('cracksanty_phone', phone.replace(/[\s-]/g, '')); } catch (e) { /* private mode */ }
    if (ck && ck.phone && !ck.phone.value) ck.phone.value = phone.replace(/[\s-]/g, '');
    input.value = '';
  });

  /* ---------- jump links into the pinned stages ---------- */
  $$('a[href="#crack"]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    window.scrollTo({ top: m.crack.top + m.crack.pin * 0.66, behavior: reduced ? 'auto' : 'smooth' });
  }));
  els.dots.forEach(d => d.addEventListener('click', () => {
    const i = Number(d.dataset.i);
    window.scrollTo({ top: m.flavours.top + m.flavours.pin * ((i + 0.9) / 4), behavior: reduced ? 'auto' : 'smooth' });
  }));

  /* ---------- launch film ---------- */
  const film = $('#brandFilm');
  const filmSkip = $('#filmSkip');
  const watchFilm = $('#watchFilm');
  let filmTimer = 0;
  function closeFilm() {
    clearTimeout(filmTimer);
    film.classList.remove('is-playing');
    film.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('film-open');
  }
  function playFilm() {
    clearTimeout(filmTimer);
    film.classList.remove('is-playing');
    // force a clean animation timeline when the film is replayed
    void film.offsetWidth;
    film.setAttribute('aria-hidden', 'false');
    film.classList.add('is-playing');
    document.body.classList.add('film-open');
    filmTimer = setTimeout(closeFilm, reduced ? 1800 : 8500);
  }
  filmSkip.addEventListener('click', closeFilm);
  watchFilm.addEventListener('click', playFilm);
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && film.classList.contains('is-playing')) closeFilm(); });

  /* ---------- boot ---------- */
  let revealed = false;
  function reveal() {
    if (revealed) return;
    revealed = true;
    document.body.classList.remove('is-loading');
    document.body.classList.add('is-ready');
    els.preloader.classList.add('done');
    let seen = false;
    try { seen = sessionStorage.getItem('cracksanty_film_seen') === '1'; } catch (e) { /* private mode */ }
    if (!seen && !reduced) {
      try { sessionStorage.setItem('cracksanty_film_seen', '1'); } catch (e) { /* private mode */ }
      setTimeout(playFilm, 420);
    }
  }

  loadCart();
  renderCart();
  measure();
  observeReveals();
  initTilt();
  initMagnetic();
  initCursor();
  requestAnimationFrame(frame);

  document.addEventListener('cs:ready', () => setTimeout(reveal, 150));
  setTimeout(reveal, 2600);
  window.addEventListener('load', () => { measure(); setTimeout(revealVisible, 500); });
  let rz = 0;
  window.addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => { if (Scene) Scene.resize(); measure(); }, 120);
  });
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(() => { revealVisible(); ticking = false; }); }
  }, { passive: true });
})();

/* ---------- Enhanced Brand Features: SFX, Haptics, Spice-O-Meter, Pairing, Upsell, TVC, Swipe, Inspection ---------- */
(function () {
  // 1. Web Audio Crunch & Tear SFX + Mute Toggle
  let soundOn = false, audioCtx = null;
  const soundBtn = document.getElementById('soundToggle');
  function ensureAudio() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  }
  function playNoise(dur, freq, q, gainVal) {
    if (!soundOn) return;
    try {
      ensureAudio();
      const len = Math.floor(audioCtx.sampleRate * dur);
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
      const src = audioCtx.createBufferSource(); src.buffer = buf;
      const filt = audioCtx.createBiquadFilter(); filt.type = 'bandpass'; filt.frequency.value = freq; filt.Q.value = q;
      const g = audioCtx.createGain(); g.gain.value = gainVal;
      src.connect(filt); filt.connect(g); g.connect(audioCtx.destination);
      src.start();
    } catch (_) {}
  }
  if (soundBtn) {
    soundBtn.addEventListener('click', () => {
      soundOn = !soundOn;
      soundBtn.querySelector('.sound-ico').textContent = soundOn ? '🔊' : '🔇';
      soundBtn.title = soundOn ? 'Sound: On' : 'Sound: Off';
      if (soundOn) playNoise(0.09, 1800, 1.4, 0.25);
    });
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('.add-btn, #pairAddBtn, .upsell-btn')) {
      playNoise(0.11, 2200, 1.6, 0.3);
      if (navigator.vibrate) navigator.vibrate(12);
    }
  });

  // 2. Inject Spice-O-Meter into product cards
  const grid = document.getElementById('productGrid');
  if (grid && window.CS_DATA && CS_DATA.PRODUCTS) {
    const byId = Object.fromEntries(CS_DATA.PRODUCTS.map(p => [p.id, p]));
    grid.querySelectorAll('.card[data-id]').forEach(card => {
      const p = byId[card.dataset.id];
      if (!p || !p.meters || card.querySelector('.meters')) return;
      const div = document.createElement('div');
      div.className = 'meters';
      div.innerHTML =
        `<div class="meter"><span>Crunch</span><div class="meter-bar"><i style="width:${p.meters.crunch * 10}%"></i></div></div>` +
        `<div class="meter"><span>Heat</span><div class="meter-bar"><i style="width:${p.meters.heat * 10}%"></i></div></div>` +
        `<div class="meter"><span>Tang</span><div class="meter-bar"><i style="width:${p.meters.tang * 10}%"></i></div></div>`;
      const desc = card.querySelector('.card-body p');
      if (desc) desc.after(div);
    });
  }

  // 3. Chai-Time Pairing Guide
  const PAIRS = {
    karak: { id: 'classic', name: 'Santy Classic Mix', price: 260, badge: 'Best for Karak Chai', desc: 'Rich, milky karak chai needs the balanced roasted peanuts, crisp dal sev and warm masala of Classic Mix.' },
    green: { id: 'mint', name: 'Santy Mint Masala', price: 250, badge: 'Best for Kahwa / Green Tea', desc: 'Cool pudina and green chilli lift delicate kahwa without overpowering it.' },
    cold: { id: 'chilli', name: 'Santy Hot Chilli', price: 280, badge: 'Best for Cold Drinks', desc: 'Bold red-chilli heat pairs with an ice-cold fizz for maximum contrast.' }
  };
  const pairTabs = document.getElementById('pairTabs');
  const pairAddBtn = document.getElementById('pairAddBtn');
  let activePair = 'karak';
  if (pairTabs && pairAddBtn) {
    pairTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('.pair-tab');
      if (!btn) return;
      activePair = btn.dataset.pair;
      pairTabs.querySelectorAll('.pair-tab').forEach(b => b.classList.toggle('is-active', b === btn));
      const d = PAIRS[activePair];
      document.getElementById('pairBadge').textContent = d.badge;
      document.getElementById('pairTitle').textContent = d.name;
      document.getElementById('pairDesc').textContent = d.desc;
      pairAddBtn.textContent = `Add ${d.name.replace('Santy ', '')} · Rs. ${d.price}`;
    });
    pairAddBtn.addEventListener('click', () => {
      const d = PAIRS[activePair];
      const realBtn = document.querySelector(`.card[data-id="${d.id}"] .add-btn`);
      if (realBtn) realBtn.click();
    });
  }

  // 4. Sticky Mobile Cart Bar + Cart Upsell + WhatsApp Checkout
  const mcb = document.getElementById('mobileCartBar');
  const mcbCount = document.getElementById('mcbCount');
  const mcbTotal = document.getElementById('mcbTotal');
  const mcbBtn = document.getElementById('mcbBtn');
  const upsellEl = document.getElementById('cartUpsell');
  function syncCartExtras() {
    let cart = [];
    try { cart = JSON.parse(localStorage.getItem('cracksanty_cart') || '[]'); } catch (_) {}
    const qty = cart.reduce((s, i) => s + (i.qty || 1), 0);
    const total = cart.reduce((s, i) => s + (i.price || 0) * (i.qty || 1), 0);
    if (mcb) {
      mcb.hidden = qty === 0;
      if (mcbCount) mcbCount.textContent = `${qty} item${qty === 1 ? '' : 's'}`;
      if (mcbTotal) mcbTotal.textContent = `Rs. ${total.toLocaleString()}`;
    }
    if (upsellEl) {
      const hasChilli = cart.some(i => i.name && i.name.includes('Hot Chilli'));
      const pick = hasChilli
        ? { id: 'family', label: 'Family Tandoor Pack', price: 1400 }
        : { id: 'chilli', label: 'Santy Hot Chilli', price: 280 };
      upsellEl.innerHTML = `<div class="cart-upsell-title">Complete Your Dawat</div><div class="upsell-row"><span>${pick.label} · Rs. ${pick.price}</span><button type="button" class="upsell-btn" data-up="${pick.id}">+ Add</button></div>`;
    }
  }
  if (mcbBtn) mcbBtn.addEventListener('click', () => document.getElementById('cartBtn')?.click());
  if (upsellEl) {
    upsellEl.addEventListener('click', (e) => {
      const b = e.target.closest('.upsell-btn');
      if (!b) return;
      document.querySelector(`.card[data-id="${b.dataset.up}"] .add-btn`)?.click();
      setTimeout(syncCartExtras, 50);
    });
  }
  syncCartExtras();

  // 5. Swipeable Flavour Cards on Mobile
  const flavStage = document.getElementById('flavStage');
  if (flavStage) {
    let sx = 0;
    flavStage.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
    flavStage.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - sx;
      if (Math.abs(dx) < 42) return;
      const dots = [...document.querySelectorAll('#flavDots button')];
      const cur = dots.findIndex(d => d.classList.contains('is-active'));
      const next = Math.max(0, Math.min(dots.length - 1, cur + (dx < 0 ? 1 : -1)));
      dots[next]?.click();
    }, { passive: true });
  }

  // 6. Ingredient Macro Inspection in Crack Section
  const INGS = [
    { tag: 'Fried Dough', name: 'Blistered Papri', desc: 'Stone-rolled gram & wheat discs flash-fried until crisp and golden.' },
    { tag: 'Besan Crunch', name: 'Golden Sev', desc: 'Fine extruded chickpea noodles seasoned with turmeric and ajwain.' },
    { tag: 'Whole Roast', name: 'Roasted Peanuts', desc: 'Crunchy Pakistani peanuts roasted in small batches for nutty depth.' },
    { tag: 'Split Lentils', name: 'Crispy Chana Dal', desc: 'Soaked and fried split chickpeas dusted with red chilli and kala namak.' }
  ];
  let ingIdx = 0, ingTimer = null;
  const crackStage = document.getElementById('crackStage');
  const ingCallout = document.getElementById('ingCallout');
  if (crackStage && ingCallout) {
    crackStage.addEventListener('click', () => {
      const item = INGS[ingIdx++ % INGS.length];
      document.getElementById('ingTag').textContent = item.tag;
      document.getElementById('ingName').textContent = item.name;
      document.getElementById('ingDesc').textContent = item.desc;
      ingCallout.hidden = false;
      clearTimeout(ingTimer);
      ingTimer = setTimeout(() => { ingCallout.hidden = true; }, 3500);
    });
  }

  // 7. Full-Screen TVC Commercial Mode
  const tvcModal = document.getElementById('tvcModal');
  const tvcClose = document.getElementById('tvcClose');
  const tvcReplay = document.getElementById('tvcReplay');
  function playTvc() {
    if (!tvcModal) return;
    tvcModal.hidden = false;
    tvcModal.classList.remove('is-playing');
    void tvcModal.offsetWidth;
    tvcModal.classList.add('is-playing');
    if (tvcReplay) tvcReplay.hidden = false;
    if (soundOn) { playNoise(0.14, 1500, 1.2, 0.3); setTimeout(() => playNoise(0.12, 2400, 1.6, 0.25), 1100); }
  }
  document.getElementById('tvcBtn')?.addEventListener('click', playTvc);
  tvcReplay?.addEventListener('click', playTvc);
  tvcClose?.addEventListener('click', () => { if (tvcModal) { tvcModal.hidden = true; tvcModal.classList.remove('is-playing'); } });
})();
