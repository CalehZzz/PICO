// ════════════════════════════════════════════════════════════════
// PICO · Tema navideño (preview solo admins)
// Activa nieve, logo y clase body.holiday-theme cuando isAdmin.
// ════════════════════════════════════════════════════════════════

const HOLIDAY_LOGO_URL = '/logo-christmas.png';
try { (new Image()).src = HOLIDAY_LOGO_URL; } catch (_) {}

let _holidaySnowRaf = null;
let _holidaySnowCtx = null;
let _holidayFlakes = null;

function setHolidayTheme(on) {
  const want = !!on;
  const had = document.body.classList.contains('holiday-theme');
  document.body.classList.toggle('holiday-theme', want);
  if (want) startHolidaySnow();
  else stopHolidaySnow();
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
      // Halo suave para que la nieve se lea sobre fondos claros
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

// Si auth ya resolvió antes de cargar este script (raro), sincronizar.
if (typeof isAdmin !== 'undefined' && isAdmin) setHolidayTheme(true);
