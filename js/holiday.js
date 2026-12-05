// ════════════════════════════════════════════════════════════════
// PICO · Tema navideño (preview solo admins)
// Nieve, logo, trineo-carrito con regalos y decoraciones.
// ════════════════════════════════════════════════════════════════

const HOLIDAY_LOGO_URL = '/logo-christmas.png';
const HOLIDAY_SLEIGH_URL = '/imagenes/holiday/sleigh.png';
const HOLIDAY_GIFT_URLS = [
  '/imagenes/holiday/gift.png',
  '/imagenes/holiday/gift-green.svg',
  '/imagenes/holiday/gift-blue.svg',
  '/imagenes/holiday/gift-gold.svg'
];

try { (new Image()).src = HOLIDAY_LOGO_URL; } catch (_) {}
try { (new Image()).src = HOLIDAY_SLEIGH_URL; } catch (_) {}
HOLIDAY_GIFT_URLS.forEach(u => { try { (new Image()).src = u; } catch (_) {} });

let _holidaySnowRaf = null;
let _holidaySnowCtx = null;
let _holidayFlakes = null;
let _holidayLastCartCount = 0;
let _holidaySavedCartIco = null;

function setHolidayTheme(on) {
  const want = !!on;
  const had = document.body.classList.contains('holiday-theme');
  document.body.classList.toggle('holiday-theme', want);
  if (want) {
    startHolidaySnow();
    ensureHolidayDecor();
    ensureHolidaySleighCart();
    updateHolidaySleighGifts();
  } else {
    stopHolidaySnow();
    removeHolidayDecor();
    restoreHolidaySleighCart();
  }
  if (want !== had || want) {
    if (typeof _syncDiscountBrandLogo === 'function') _syncDiscountBrandLogo();
    else _syncHolidayBrandLogoFallback();
  }
}

function _syncHolidayBrandLogoFallback() {
  const img = document.querySelector('#mainNav .brand-icon');
  if (!img) return;
  const holiday = document.body.classList.contains('holiday-theme');
  const next = holiday ? HOLIDAY_LOGO_URL : '/logo.png';
  if (img.getAttribute('src') === next) return;
  img.src = next;
  img.alt = holiday ? 'PICO Navidad' : 'PICO';
}

// ─── Decoraciones creativas integradas (no “pegar iconos” sueltos) ───
function ensureHolidayDecor() {
  const nav = document.getElementById('mainNav');
  if (nav && !nav.querySelector('.holiday-garland')) {
    const garland = document.createElement('div');
    garland.className = 'holiday-garland';
    garland.setAttribute('aria-hidden', 'true');
    garland.innerHTML = '<img src="/imagenes/holiday/lights.png" alt="">';
    nav.appendChild(garland);

    const left = document.createElement('div');
    left.className = 'holiday-nav-ornament is-left';
    left.setAttribute('aria-hidden', 'true');
    left.innerHTML = '<img src="/imagenes/holiday/ornament.svg" alt="">';
    nav.appendChild(left);

    const right = document.createElement('div');
    right.className = 'holiday-nav-ornament is-right';
    right.setAttribute('aria-hidden', 'true');
    right.innerHTML = '<img src="/imagenes/holiday/bell.svg" alt="">';
    nav.appendChild(right);
  }

  if (!document.querySelector('.holiday-season-bar')) {
    const bar = document.createElement('div');
    bar.className = 'holiday-season-bar';
    bar.setAttribute('aria-hidden', 'true');
    bar.innerHTML =
      '<img src="/imagenes/holiday/star.svg" alt="">' +
      '<span>Temporada navideña · regalos con envío a todo El Salvador</span>' +
      '<span class="dot"></span>' +
      '<img src="/imagenes/holiday/holly.png" alt="">';
    const navEl = document.getElementById('mainNav');
    if (navEl && navEl.parentNode) navEl.insertAdjacentElement('afterend', bar);
    else document.body.insertAdjacentElement('afterbegin', bar);
  }

  const hero = document.querySelector('.cat-hero');
  if (hero && !hero.classList.contains('holiday-hero')) {
    hero.classList.add('holiday-hero');
    const extras = document.createElement('div');
    extras.className = 'holiday-hero-extras';
    extras.setAttribute('aria-hidden', 'true');
    extras.innerHTML =
      '<div class="holiday-hero-bow"><img src="/imagenes/holiday/gift.png" alt=""></div>' +
      '<img class="holiday-hero-corner is-tl" src="/imagenes/holiday/holly.png" alt="">' +
      '<img class="holiday-hero-corner is-br" src="/imagenes/holiday/candy.png" alt="">';
    hero.appendChild(extras);
  }

  const title = document.querySelector('.cat-title');
  if (title && !title.querySelector('.holiday-title-holly')) {
    const img = document.createElement('img');
    img.className = 'holiday-title-holly';
    img.src = '/imagenes/holiday/holly.png';
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    title.appendChild(img);
  }

  const footBrand = document.querySelector('.foot-brand');
  if (footBrand && !footBrand.querySelector('.holiday-foot-wreath')) {
    const wreath = document.createElement('img');
    wreath.className = 'holiday-foot-wreath';
    wreath.src = '/imagenes/holiday/wreath.png';
    wreath.alt = '';
    wreath.setAttribute('aria-hidden', 'true');
    footBrand.insertBefore(wreath, footBrand.firstChild);
  }
}

function removeHolidayDecor() {
  document.querySelectorAll(
    '.holiday-garland, .holiday-nav-ornament, .holiday-season-bar, .holiday-hero-extras, .holiday-title-holly, .holiday-foot-wreath'
  ).forEach(el => el.remove());
  const hero = document.querySelector('.cat-hero.holiday-hero');
  if (hero) hero.classList.remove('holiday-hero');
}

// ─── Trineo en lugar del icono de carrito ───
function ensureHolidaySleighCart() {
  const btn = document.querySelector('.cart-btn');
  if (!btn) return;
  btn.classList.add('holiday-sleigh-btn');
  if (btn.querySelector('.sleigh-wrap')) return;
  const ico = btn.querySelector('.cart-ico');
  if (ico && !_holidaySavedCartIco) {
    _holidaySavedCartIco = ico.cloneNode(true);
    ico.classList.add('cart-ico-holiday-hide');
  } else if (ico) {
    ico.classList.add('cart-ico-holiday-hide');
  }
  const wrap = document.createElement('span');
  wrap.className = 'sleigh-wrap';
  wrap.setAttribute('aria-hidden', 'true');
  wrap.innerHTML =
    '<img class="sleigh-img" src="' + HOLIDAY_SLEIGH_URL + '" alt="">' +
    '<span class="sleigh-gifts" id="sleighGifts"></span>' +
    '<span class="sleigh-fall" id="sleighFall"></span>';
  const label = btn.querySelector('.cart-btn-label');
  if (label) btn.insertBefore(wrap, label);
  else btn.insertBefore(wrap, btn.firstChild);
}

function restoreHolidaySleighCart() {
  const btn = document.querySelector('.cart-btn');
  if (!btn) return;
  btn.classList.remove('holiday-sleigh-btn', 'sleigh-overflow');
  const wrap = btn.querySelector('.sleigh-wrap');
  if (wrap) wrap.remove();
  const hidden = btn.querySelector('.cart-ico-holiday-hide');
  if (hidden) hidden.classList.remove('cart-ico-holiday-hide');
  else if (_holidaySavedCartIco && !btn.querySelector('.cart-ico')) {
    const label = btn.querySelector('.cart-btn-label');
    btn.insertBefore(_holidaySavedCartIco.cloneNode(true), label || btn.firstChild);
  }
}

function getHolidayCartCount() {
  if (typeof cart === 'undefined' || !cart) return 0;
  return Object.values(cart).reduce((s, n) => s + (n || 0), 0);
}

function updateHolidaySleighGifts() {
  if (!document.body.classList.contains('holiday-theme')) return;
  ensureHolidaySleighCart();
  const giftsEl = document.getElementById('sleighGifts');
  const fallEl = document.getElementById('sleighFall');
  const btn = document.querySelector('.cart-btn');
  if (!giftsEl || !fallEl || !btn) return;

  const count = getHolidayCartCount();
  const stacked = Math.min(count, 10);
  const overflow = Math.max(0, count - 10);

  // Slots en el asiento del trineo (encima del PNG, apilados hacia arriba)
  const slots = [
    { l: 42, b: 36, r: -10, s: 0.95, z: 2 },
    { l: 52, b: 37, r: 8, s: 0.92, z: 3 },
    { l: 34, b: 38, r: 12, s: 0.9, z: 2 },
    { l: 46, b: 46, r: -6, s: 0.94, z: 4 },
    { l: 56, b: 45, r: 14, s: 0.88, z: 4 },
    { l: 36, b: 48, r: -14, s: 0.88, z: 3 },
    { l: 48, b: 55, r: 4, s: 0.9, z: 5 },
    { l: 40, b: 56, r: 10, s: 0.86, z: 5 },
    { l: 54, b: 56, r: -8, s: 0.86, z: 5 },
    { l: 46, b: 64, r: -2, s: 0.92, z: 6 }
  ];

  let html = '';
  for (let i = 0; i < stacked; i++) {
    const slot = slots[i];
    const src = HOLIDAY_GIFT_URLS[i % HOLIDAY_GIFT_URLS.length];
    html += '<img class="sleigh-gift" src="' + src + '" alt="" style="' +
      'left:' + slot.l + '%;bottom:' + slot.b + '%;' +
      'transform:translateX(-50%) rotate(' + slot.r + 'deg) scale(' + slot.s + ');' +
      'z-index:' + slot.z + '">';
  }
  giftsEl.innerHTML = html;

  btn.classList.toggle('sleigh-overflow', overflow > 0);

  // Regalos cayendo cuando hay más de 10
  const fallingN = overflow > 0 ? Math.min(5, 2 + Math.min(overflow, 3)) : 0;
  if (fallingN === 0) {
    fallEl.innerHTML = '';
  } else {
    let fhtml = '';
    for (let i = 0; i < fallingN; i++) {
      const src = HOLIDAY_GIFT_URLS[(i + 1) % HOLIDAY_GIFT_URLS.length];
      const delay = (i * 0.35).toFixed(2);
      const left = 28 + (i * 11) + (i % 2) * 4;
      const rot = -20 + i * 12;
      fhtml += '<img class="sleigh-gift-fall" src="' + src + '" alt="" style="' +
        'left:' + left + '%;--fall-delay:' + delay + 's;--fall-rot:' + rot + 'deg">';
    }
    fallEl.innerHTML = fhtml;
  }

  // Pop al añadir
  if (count > _holidayLastCartCount && stacked > 0) {
    const last = giftsEl.querySelector('.sleigh-gift:last-child');
    if (last) {
      last.classList.add('sleigh-gift-pop');
      window.setTimeout(() => last.classList.remove('sleigh-gift-pop'), 450);
    }
  }
  // Si acaba de pasar de 10, un “empujón” de caída extra
  if (_holidayLastCartCount <= 10 && count > 10) {
    spawnHolidayGiftDropBurst(Math.min(3, count - 10));
  }
  _holidayLastCartCount = count;
}

function spawnHolidayGiftDropBurst(n) {
  const btn = document.querySelector('.cart-btn');
  if (!btn) return;
  const rect = btn.getBoundingClientRect();
  for (let i = 0; i < n; i++) {
    const img = document.createElement('img');
    img.className = 'sleigh-gift-burst';
    img.src = HOLIDAY_GIFT_URLS[i % HOLIDAY_GIFT_URLS.length];
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    const x = rect.left + rect.width * (0.35 + Math.random() * 0.3);
    const y = rect.top + rect.height * 0.35;
    img.style.left = x + 'px';
    img.style.top = y + 'px';
    img.style.setProperty('--burst-x', ((Math.random() - 0.5) * 80) + 'px');
    img.style.setProperty('--burst-rot', ((Math.random() - 0.5) * 80) + 'deg');
    document.body.appendChild(img);
    window.setTimeout(() => img.remove(), 1100);
  }
}

// ─── Nieve ───
function startHolidaySnow() {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let canvas = document.getElementById('holidaySnow');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'holidaySnow';
    canvas.className = 'holiday-snow';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
  }
  _holidaySnowCtx = canvas.getContext('2d');
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
    _holidaySnowCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    _seedHolidayFlakes();
  };
  if (!canvas._holidayBound) {
    canvas._holidayBound = true;
    window.addEventListener('resize', resize, { passive: true });
  }
  resize();
  if (_holidaySnowRaf) cancelAnimationFrame(_holidaySnowRaf);
  const tick = () => {
    _drawHolidaySnow();
    _holidaySnowRaf = requestAnimationFrame(tick);
  };
  _holidaySnowRaf = requestAnimationFrame(tick);
}

function stopHolidaySnow() {
  if (_holidaySnowRaf) {
    cancelAnimationFrame(_holidaySnowRaf);
    _holidaySnowRaf = null;
  }
  _holidayFlakes = null;
  _holidaySnowCtx = null;
  const canvas = document.getElementById('holidaySnow');
  if (canvas) canvas.remove();
}

function _seedHolidayFlakes() {
  const count = Math.min(110, Math.max(55, Math.floor(window.innerWidth / 14)));
  _holidayFlakes = Array.from({ length: count }, () => _newHolidayFlake(true));
}

function _newHolidayFlake(anywhere) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const kind = Math.random() < 0.14 ? 'star' : 'dot';
  return {
    x: Math.random() * w,
    y: anywhere ? Math.random() * h : -8 - Math.random() * 40,
    r: kind === 'star' ? 2.2 + Math.random() * 2.4 : 1.8 + Math.random() * 3.4,
    vy: 0.45 + Math.random() * 1.35,
    vx: -0.4 + Math.random() * 0.8,
    phase: Math.random() * Math.PI * 2,
    wobble: 0.25 + Math.random() * 0.65,
    alpha: kind === 'star' ? 0.7 + Math.random() * 0.3 : 0.55 + Math.random() * 0.4,
    kind
  };
}

function _drawHolidaySnow() {
  const canvas = document.getElementById('holidaySnow');
  if (!canvas || !_holidaySnowCtx || !_holidayFlakes) return;
  const ctx = _holidaySnowCtx;
  const w = window.innerWidth;
  const h = window.innerHeight;
  ctx.clearRect(0, 0, w, h);
  for (let i = 0; i < _holidayFlakes.length; i++) {
    const f = _holidayFlakes[i];
    f.phase += 0.02 + f.wobble * 0.01;
    f.y += f.vy;
    f.x += f.vx + Math.sin(f.phase) * f.wobble;
    if (f.y > h + 12 || f.x < -20 || f.x > w + 20) {
      _holidayFlakes[i] = _newHolidayFlake(false);
      continue;
    }
    if (f.kind === 'star') {
      ctx.globalAlpha = f.alpha;
      ctx.fillStyle = '#FFE08A';
      _drawHolidayStar(ctx, f.x, f.y, f.r);
    } else {
      ctx.globalAlpha = Math.min(1, f.alpha * 0.35);
      ctx.fillStyle = 'rgba(180,210,255,.9)';
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = f.alpha;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function _drawHolidayStar(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const a2 = a + Math.PI / 4;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    ctx.lineTo(x + Math.cos(a2) * r * 0.38, y + Math.sin(a2) * r * 0.38);
  }
  ctx.closePath();
  ctx.fill();
}

if (typeof isAdmin !== 'undefined' && isAdmin) setHolidayTheme(true);
