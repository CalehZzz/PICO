// ════════════════════════════════════════════════════════════════
// PICO · Calculadora de resistencias (código de colores IEC)
// Herramienta independiente: no lee ni escribe catálogo, stock ni precios.
// Pública: cualquiera puede usarla en el catálogo y en /codigo-de-colores-de-resistencias/.
// ════════════════════════════════════════════════════════════════

(function (root) {
  'use strict';

  const COLORS = {
    black:  { id: 'black',  name: 'Negro',    hex: '#1c1c1c', ink: '#fff' },
    brown:  { id: 'brown',  name: 'Marrón',   hex: '#6f431f', ink: '#fff' },
    red:    { id: 'red',    name: 'Rojo',     hex: '#c62828', ink: '#fff' },
    orange: { id: 'orange', name: 'Naranja',  hex: '#ef6c00', ink: '#fff' },
    yellow: { id: 'yellow', name: 'Amarillo', hex: '#f0c419', ink: '#1d1d1f' },
    green:  { id: 'green',  name: 'Verde',    hex: '#2e7d32', ink: '#fff' },
    blue:   { id: 'blue',   name: 'Azul',     hex: '#1565c0', ink: '#fff' },
    violet: { id: 'violet', name: 'Violeta',  hex: '#6a1b9a', ink: '#fff' },
    gray:   { id: 'gray',   name: 'Gris',     hex: '#757575', ink: '#fff' },
    white:  { id: 'white',  name: 'Blanco',   hex: '#f3f3f3', ink: '#1d1d1f' },
    gold:   { id: 'gold',   name: 'Oro',      hex: '#c6a035', ink: '#1d1d1f' },
    silver: { id: 'silver', name: 'Plata',    hex: '#b7b7b7', ink: '#1d1d1f' },
    none:   { id: 'none',   name: 'Sin banda', hex: '#d7be93', ink: '#1d1d1f' }
  };

  const DIGIT = {
    black: 0, brown: 1, red: 2, orange: 3, yellow: 4,
    green: 5, blue: 6, violet: 7, gray: 8, white: 9
  };
  const DIGIT_BY_N = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'gray', 'white'];

  const MULT_EXP = {
    black: 0, brown: 1, red: 2, orange: 3, yellow: 4,
    green: 5, blue: 6, violet: 7, gray: 8, white: 9,
    gold: -1, silver: -2
  };
  const MULT_BY_EXP = {
    '-2': 'silver', '-1': 'gold', 0: 'black', 1: 'brown', 2: 'red', 3: 'orange',
    4: 'yellow', 5: 'green', 6: 'blue', 7: 'violet', 8: 'gray', 9: 'white'
  };

  const TOL = {
    brown: 1, red: 2, green: 0.5, blue: 0.25, violet: 0.1, gray: 0.05,
    gold: 5, silver: 10, none: 20
  };
  const TOL_BY_PCT = {
    '0.05': 'gray', '0.1': 'violet', '0.25': 'blue', '0.5': 'green',
    1: 'brown', 2: 'red', 5: 'gold', 10: 'silver', 20: 'none'
  };

  const PPM = {
    black: 250, brown: 100, red: 50, orange: 15, yellow: 25,
    green: 20, blue: 10, violet: 5, gray: 1
  };
  const PPM_BY_N = {
    250: 'black', 100: 'brown', 50: 'red', 15: 'orange', 25: 'yellow',
    20: 'green', 10: 'blue', 5: 'violet', 1: 'gray'
  };

  const DIGIT_IDS = Object.keys(DIGIT);
  const MULT_IDS = Object.keys(MULT_EXP);
  const TOL_IDS_4 = ['brown', 'red', 'green', 'blue', 'violet', 'gray', 'gold', 'silver', 'none'];
  const TOL_IDS_5 = ['brown', 'red', 'green', 'blue', 'violet', 'gray', 'gold', 'silver'];
  const PPM_IDS = Object.keys(PPM);

  function colorOf(id) {
    return COLORS[id] || COLORS.black;
  }

  function formatOhms(ohms) {
    if (!Number.isFinite(ohms)) return '—';
    const abs = Math.abs(ohms);
    let n = ohms;
    let unit = 'Ω';
    if (abs >= 1e6) { n = ohms / 1e6; unit = 'MΩ'; }
    else if (abs >= 1e3) { n = ohms / 1e3; unit = 'kΩ'; }
    else if (abs > 0 && abs < 1) {
      return trimNum(ohms) + ' Ω';
    }
    return trimNum(n) + ' ' + unit;
  }

  function trimNum(n) {
    if (!Number.isFinite(n)) return '—';
    const r = Math.round(n * 1e6) / 1e6;
    return String(r);
  }

  function formatTol(pct) {
    if (pct == null) return '';
    return '±' + trimNum(pct) + '%';
  }

  function formatPpm(ppm) {
    if (ppm == null) return '';
    return trimNum(ppm) + ' ppm/K';
  }

  function digitCount(bands) {
    return bands === 4 ? 2 : 3;
  }

  function defaultBands(count) {
    if (count === 5) return ['yellow', 'violet', 'black', 'brown', 'brown'];
    if (count === 6) return ['yellow', 'violet', 'black', 'brown', 'brown', 'brown'];
    return ['yellow', 'violet', 'red', 'gold'];
  }

  function bandRoles(count) {
    if (count === 4) return ['d1', 'd2', 'mult', 'tol'];
    if (count === 6) return ['d1', 'd2', 'd3', 'mult', 'tol', 'ppm'];
    return ['d1', 'd2', 'd3', 'mult', 'tol'];
  }

  function allowedForRole(role, bands) {
    if (role === 'd1' || role === 'd2' || role === 'd3') return DIGIT_IDS.slice();
    if (role === 'mult') return MULT_IDS.slice();
    if (role === 'tol') return (bands === 4 ? TOL_IDS_4 : TOL_IDS_5).slice();
    if (role === 'ppm') return PPM_IDS.slice();
    return [];
  }

  function decodeBands(count, ids) {
    const roles = bandRoles(count);
    if (!ids || ids.length !== roles.length) {
      return { ok: false, error: 'Faltan bandas de color.' };
    }
    let sig = 0;
    for (let i = 0; i < roles.length; i++) {
      const role = roles[i];
      const id = ids[i];
      const allowed = allowedForRole(role, count);
      if (allowed.indexOf(id) === -1) {
        return { ok: false, error: 'Hay un color que no corresponde a esa banda.' };
      }
      if (role === 'd1' || role === 'd2' || role === 'd3') {
        sig = sig * 10 + DIGIT[id];
      }
    }
    const multId = ids[roles.indexOf('mult')];
    const tolId = ids[roles.indexOf('tol')];
    const ppmId = count === 6 ? ids[roles.indexOf('ppm')] : null;
    const ohms = Math.round(sig * Math.pow(10, MULT_EXP[multId]) * 1e12) / 1e12;
    return {
      ok: true,
      ohms: ohms,
      sig: sig,
      multiplier: Math.pow(10, MULT_EXP[multId]),
      tolerance: TOL[tolId],
      ppm: ppmId ? PPM[ppmId] : null,
      bands: ids.slice(),
      label: formatOhms(ohms),
      tolLabel: formatTol(TOL[tolId]),
      ppmLabel: ppmId ? formatPpm(PPM[ppmId]) : ''
    };
  }

  function encodeValue(ohms, count, tolPct, ppm) {
    const n = Number(ohms);
    if (!Number.isFinite(n) || n < 0) {
      return { ok: false, error: 'Escribe un valor de resistencia válido.' };
    }
    if (n === 0) {
      const zeros = count === 4
        ? ['black', 'black', 'black', tolColor(tolPct, count)]
        : (count === 6
          ? ['black', 'black', 'black', 'black', tolColor(tolPct, count), ppmColor(ppm)]
          : ['black', 'black', 'black', 'black', tolColor(tolPct, count)]);
      return decodeBands(count, zeros);
    }
    const digitsN = digitCount(count);
    const maxSig = Math.pow(10, digitsN);
    const minSig = Math.pow(10, digitsN - 1);
    let exp = 0;
    let scaled = n;
    while (scaled >= maxSig && exp < 9) {
      scaled /= 10;
      exp += 1;
    }
    while (scaled < minSig && exp > -2) {
      scaled *= 10;
      exp -= 1;
    }
    let sig = Math.round(scaled);
    if (sig >= maxSig) {
      sig = Math.round(sig / 10);
      exp += 1;
    }
    if (sig < minSig && n > 0 && exp > -2) {
      while (sig < minSig && exp > -2) {
        sig *= 10;
        exp -= 1;
      }
    }
    const multId = MULT_BY_EXP[String(exp)];
    if (!multId) {
      return { ok: false, error: 'Ese valor queda fuera del código de colores estándar.' };
    }
    const digitIds = String(sig).padStart(digitsN, '0').split('').map(function (ch) {
      return DIGIT_BY_N[Number(ch)];
    });
    const ids = digitIds.concat([multId, tolColor(tolPct, count)]);
    if (count === 6) ids.push(ppmColor(ppm));
    const decoded = decodeBands(count, ids);
    if (!decoded.ok) return decoded;
    decoded.rounded = Math.abs(decoded.ohms - n) > Math.max(n, decoded.ohms) * 1e-9;
    decoded.requested = n;
    return decoded;
  }

  function tolColor(tolPct, count) {
    const id = TOL_BY_PCT[String(tolPct)] || TOL_BY_PCT[tolPct];
    if (id && allowedForRole('tol', count).indexOf(id) !== -1) return id;
    return count === 4 ? 'gold' : 'brown';
  }

  function ppmColor(ppm) {
    return PPM_BY_N[ppm] || PPM_BY_N[String(ppm)] || 'brown';
  }

  function parseValueInput(raw, unit) {
    const txt = String(raw == null ? '' : raw).trim().replace(',', '.');
    if (!txt) return NaN;
    const n = Number(txt);
    if (!Number.isFinite(n) || n < 0) return NaN;
    const u = unit === 'k' ? 1e3 : unit === 'M' ? 1e6 : 1;
    return n * u;
  }

  const api = {
    COLORS: COLORS,
    decodeBands: decodeBands,
    encodeValue: encodeValue,
    formatOhms: formatOhms,
    formatTol: formatTol,
    formatPpm: formatPpm,
    parseValueInput: parseValueInput,
    defaultBands: defaultBands,
    bandRoles: bandRoles,
    allowedForRole: allowedForRole,
    colorOf: colorOf
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.PicoResistorCalc = api;

  if (typeof document === 'undefined') return;

  const state = {
    open: false,
    bands: 4,
    colors: defaultBands(4),
    unit: 'k',
    valueRaw: '4.7',
    tol: 5,
    ppm: 100,
    activeBand: 0,
    pickerOpen: true,
    scrollBeforeOpen: null
  };

  let scrollTimer = 0;
  let valueKeyboardHeld = false;
  let urlSyncing = false;

  const RESISTOR_PATH = '/codigo-de-colores-de-resistencias/';
  const RESISTOR_TITLE = 'Código de colores de resistencias · PICO Electrónica';
  const RESISTOR_DESC = 'Calcula el valor de una resistencia por sus bandas de color, o escribe el valor para ver los colores. 4, 5 y 6 bandas. Herramienta gratuita de PICO Electrónica.';
  const STORE_TITLE = 'PICO Electrónica · Componentes electrónicos en El Salvador';
  const STORE_DESC = 'Tienda de componentes electrónicos en El Salvador: resistencias, capacitores, sensores, microcontroladores Arduino, LEDs, módulos y más. Compra en línea con entrega a domicilio o retiro en sucursal.';
  const STORE_OG_DESC = 'Resistencias, capacitores, sensores, microcontroladores Arduino, LEDs, módulos y más. Compra en línea con entrega a domicilio o retiro.';

  function canUse() {
    return true;
  }

  function isResistorPublicPath() {
    const path = String(location.pathname || '').replace(/index\.html$/i, '').replace(/\/+$/, '') || '/';
    return path === '/codigo-de-colores-de-resistencias';
  }

  function hideResistorBoot() {
    const boot = document.getElementById('seoResistorBoot');
    if (boot) boot.setAttribute('hidden', '');
  }

  function setMeta(selector, attr, value) {
    const el = document.querySelector(selector);
    if (el) el.setAttribute(attr, value);
  }

  function applyResistorMeta() {
    const url = 'https://picosv.com' + RESISTOR_PATH;
    document.title = RESISTOR_TITLE;
    setMeta('meta[name="description"]', 'content', RESISTOR_DESC);
    setMeta('link[rel="canonical"]', 'href', url);
    setMeta('meta[property="og:title"]', 'content', RESISTOR_TITLE);
    setMeta('meta[property="og:description"]', 'content', RESISTOR_DESC);
    setMeta('meta[property="og:url"]', 'content', url);
    setMeta('meta[name="twitter:title"]', 'content', RESISTOR_TITLE);
    setMeta('meta[name="twitter:description"]', 'content', RESISTOR_DESC);
  }

  function applyStoreMeta() {
    document.title = STORE_TITLE;
    setMeta('meta[name="description"]', 'content', STORE_DESC);
    setMeta('link[rel="canonical"]', 'href', 'https://picosv.com/');
    setMeta('meta[property="og:title"]', 'content', STORE_TITLE);
    setMeta('meta[property="og:description"]', 'content', STORE_OG_DESC);
    setMeta('meta[property="og:url"]', 'content', 'https://picosv.com/');
    setMeta('meta[property="og:type"]', 'content', 'website');
    setMeta('meta[name="twitter:title"]', 'content', STORE_TITLE);
    setMeta('meta[name="twitter:description"]', 'content', STORE_OG_DESC);
  }

  function setResistorUrl() {
    applyResistorMeta();
    hideResistorBoot();
    if (isResistorPublicPath()) return;
    history.pushState({ picoResistor: true }, '', RESISTOR_PATH);
  }

  function clearResistorUrl() {
    if (!isResistorPublicPath()) {
      applyStoreMeta();
      return;
    }
    history.pushState({ picoResistor: false }, '', '/');
    applyStoreMeta();
  }

  function roleAria(role) {
    return {
      d1: 'Primera cifra',
      d2: 'Segunda cifra',
      d3: 'Tercera cifra',
      mult: 'Multiplicador',
      tol: 'Tolerancia',
      ppm: 'Coeficiente de temperatura'
    }[role] || role;
  }

  function bandMeaning(role, id) {
    if (role === 'd1' || role === 'd2' || role === 'd3') return String(DIGIT[id]);
    if (role === 'mult') return '×' + formatMult(MULT_EXP[id]);
    if (role === 'tol') return formatTol(TOL[id]);
    if (role === 'ppm') return formatPpm(PPM[id]);
    return '';
  }

  function formatMult(exp) {
    const v = Math.pow(10, exp);
    if (v >= 1e6) return trimNum(v / 1e6) + 'M';
    if (v >= 1e3) return trimNum(v / 1e3) + 'k';
    return trimNum(v);
  }

  function ensureUI() {
    if (document.getElementById('resistorCalc')) return;
    const wrap = document.querySelector('#page-catalog .catalog-wrap');
    if (!wrap) return;
    const section = document.createElement('section');
    section.id = 'resistorCalc';
    section.className = 'resistor-calc hidden';
    section.hidden = true;
    section.setAttribute('aria-hidden', 'true');
    section.innerHTML =
      '<div class="rc-backdrop" id="rcBackdrop" hidden></div>' +
      '<button type="button" class="rc-toggle" id="rcToggle" aria-expanded="false" aria-controls="rcPanel">' +
        '<span class="rc-toggle-ico" aria-hidden="true">' +
          '<svg viewBox="0 0 48 18" width="28" height="12"><path d="M1 9h8" stroke="#8d8d8d" stroke-width="1.6"/><rect x="9" y="3" width="30" height="12" rx="6" fill="#e4c99a"/><path d="M16 3v12M21 3v12M27 3v12M33 3v12" stroke="#c6a035" stroke-width="2"/><path d="M39 9h8" stroke="#8d8d8d" stroke-width="1.6"/></svg>' +
        '</span>' +
        '<span class="rc-toggle-txt">Código de colores de resistencias</span>' +
        '<span class="rc-toggle-go" id="rcToggleGo" aria-hidden="true"></span>' +
      '</button>' +
      '<div class="rc-expand" id="rcPanel">' +
        '<div class="rc-expand-clip">' +
          '<div class="rc-panel" id="rcPanelBody">' +
            '<div class="rc-bar">' +
              '<div class="rc-seg rc-seg-bands" role="group" aria-label="Bandas">' +
                '<button type="button" class="rc-band-btn active" data-bands="4" aria-label="4 bandas">4</button>' +
                '<button type="button" class="rc-band-btn" data-bands="5" aria-label="5 bandas">5</button>' +
                '<button type="button" class="rc-band-btn" data-bands="6" aria-label="6 bandas">6</button>' +
              '</div>' +
            '</div>' +
            '<div class="rc-stage">' +
              '<div class="rc-resistor" id="rcResistor"></div>' +
            '</div>' +
            '<div class="rc-readout" id="rcReadout">' +
              '<div class="rc-type" id="rcValueForm">' +
                '<input id="rcValueInput" class="rc-value-input" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="Valor de resistencia" placeholder="4.7">' +
                '<div class="rc-units" role="group" aria-label="Unidad">' +
                  '<button type="button" class="rc-unit" data-unit="1">Ω</button>' +
                  '<button type="button" class="rc-unit active" data-unit="k">kΩ</button>' +
                  '<button type="button" class="rc-unit" data-unit="M">MΩ</button>' +
                '</div>' +
              '</div>' +
              '<div class="rc-result" id="rcResult" role="status"></div>' +
            '</div>' +
            '<div class="rc-picker" id="rcPicker"></div>' +
          '</div>' +
        '</div>' +
      '</div>';
    const hero = wrap.querySelector('.cat-hero');
    const repair = document.getElementById('repairBanner');
    const anchor = repair || hero;
    if (anchor && anchor.nextSibling) wrap.insertBefore(section, anchor.nextSibling);
    else wrap.insertBefore(section, wrap.firstChild);
    bindUI(section);
    render();
  }

  function pageScrollY() {
    return window.pageYOffset || document.documentElement.scrollTop || 0;
  }

  function scrollBehavior() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'auto';
    return 'smooth';
  }

  function centerOpenPanel() {
    if (!state.open) return;
    const section = document.getElementById('resistorCalc');
    const toggle = document.getElementById('rcToggle');
    const body = document.getElementById('rcPanelBody');
    if (!section || !toggle || !body) return;
    const viewH = window.innerHeight;
    const openH = toggle.offsetHeight + body.offsetHeight;
    const top = section.getBoundingClientRect().top + pageScrollY();
    let target = Math.round(top + openH / 2 - viewH / 2);
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - viewH);
    if (target < 0) target = 0;
    if (target > maxScroll) target = maxScroll;
    window.scrollTo({ top: target, behavior: scrollBehavior() });
  }

  function restoreOpenScroll() {
    if (state.scrollBeforeOpen == null) return;
    const y = state.scrollBeforeOpen;
    window.scrollTo({ top: y, behavior: scrollBehavior() });
    window.clearTimeout(scrollTimer);
    scrollTimer = window.setTimeout(function () {
      if (!state.open) window.scrollTo({ top: y, behavior: 'auto' });
      if (state.scrollBeforeOpen === y) state.scrollBeforeOpen = null;
    }, 480);
  }

  function openTool() {
    window.clearTimeout(scrollTimer);
    state.scrollBeforeOpen = pageScrollY();
    state.open = true;
    state.activeBand = 0;
    state.pickerOpen = true;
    syncValueFromColors();
    render();
    if (!urlSyncing) setResistorUrl();
    else applyResistorMeta();
    requestAnimationFrame(function () {
      centerOpenPanel();
      scrollTimer = window.setTimeout(centerOpenPanel, 420);
    });
  }

  function closeTool() {
    state.open = false;
    state.pickerOpen = false;
    const input = document.getElementById('rcValueInput');
    if (input && document.activeElement === input) input.blur();
    render();
    if (!urlSyncing) clearResistorUrl();
    else if (!/^\/p\//i.test(location.pathname || '')) applyStoreMeta();
    restoreOpenScroll();
  }

  function syncToolToUrl() {
    if (!document.getElementById('page-catalog')) return;
    urlSyncing = true;
    try {
      if (isResistorPublicPath()) {
        if (!state.open) openTool();
        else applyResistorMeta();
        hideResistorBoot();
      } else if (state.open) {
        closeTool();
      }
    } finally {
      urlSyncing = false;
    }
  }

  function bindUI(section) {
    section.querySelector('#rcToggle').addEventListener('click', function () {
      if (state.open) closeTool();
      else openTool();
    });
    section.querySelector('#rcBackdrop').addEventListener('click', closeTool);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && state.open) closeTool();
    });
    section.querySelectorAll('.rc-band-btn').forEach(function (btn) {
      btn.setAttribute('tabindex', '-1');
      btn.addEventListener('click', function () {
        setBandCount(Number(btn.getAttribute('data-bands')));
      });
    });
    const input = section.querySelector('#rcValueInput');
    input.addEventListener('input', function () {
      state.valueRaw = input.value;
      applyValueMode();
      drawResistor();
      renderPicker();
      renderResult();
    });
    section.querySelectorAll('.rc-unit').forEach(function (btn) {
      btn.setAttribute('tabindex', '-1');
      btn.addEventListener('click', function () {
        state.unit = btn.getAttribute('data-unit');
        applyValueMode();
        render();
        keepValueKeyboard();
      });
    });
    section.addEventListener('pointerdown', function (e) {
      const field = document.getElementById('rcValueInput');
      valueKeyboardHeld = !!(field && document.activeElement === field);
      if (!valueKeyboardHeld) return;
      const control = e.target.closest('.rc-unit, .rc-band-btn, .rc-band, .rc-dot');
      if (!control || !section.contains(control)) return;
      e.preventDefault();
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', syncViewport);
      window.visualViewport.addEventListener('scroll', syncViewport);
    }
    window.addEventListener('resize', syncViewport);
  }

  function keepValueKeyboard() {
    if (!valueKeyboardHeld) return;
    const input = document.getElementById('rcValueInput');
    if (!input) return;
    if (document.activeElement !== input) input.focus({ preventScroll: true });
  }

  function setBandCount(count) {
    if (count !== 4 && count !== 5 && count !== 6) return;
    const prev = decodeBands(state.bands, state.colors);
    state.bands = count;
    if (count === 4 && state.tol === 0.05) state.tol = 5;
    if (count !== 4 && state.tol === 20) state.tol = 5;
    if (prev.ok) {
      const enc = encodeValue(prev.ohms, count, state.tol, state.ppm);
      state.colors = enc.ok ? enc.bands : defaultBands(count);
    } else {
      applyValueMode();
      if (!decodeBands(state.bands, state.colors).ok) state.colors = defaultBands(count);
    }
    syncValueFromColors();
    state.activeBand = 0;
    state.pickerOpen = true;
    render();
    keepValueKeyboard();
  }

  function syncValueFromColors() {
    const d = decodeBands(state.bands, state.colors);
    if (!d.ok) return;
    state.tol = d.tolerance;
    if (d.ppm != null) state.ppm = d.ppm;
    if (d.ohms >= 1e6) {
      state.unit = 'M';
      state.valueRaw = trimNum(d.ohms / 1e6);
    } else if (d.ohms >= 1e3) {
      state.unit = 'k';
      state.valueRaw = trimNum(d.ohms / 1e3);
    } else {
      state.unit = '1';
      state.valueRaw = trimNum(d.ohms);
    }
  }

  function applyValueMode() {
    const ohms = parseValueInput(state.valueRaw, state.unit);
    const enc = encodeValue(ohms, state.bands, state.tol, state.ppm);
    if (enc.ok) {
      state.colors = enc.bands;
      state.tol = enc.tolerance;
      if (enc.ppm != null) state.ppm = enc.ppm;
    }
    return enc;
  }

  function currentDecode() {
    const input = document.getElementById('rcValueInput');
    if (input && document.activeElement === input) {
      const ohms = parseValueInput(state.valueRaw, state.unit);
      if (!Number.isFinite(ohms)) return { ok: false, error: 'Escribe un número' };
      return encodeValue(ohms, state.bands, state.tol, state.ppm);
    }
    return decodeBands(state.bands, state.colors);
  }

  function render() {
    const section = document.getElementById('resistorCalc');
    const panel = document.getElementById('rcPanel');
    if (!section || !panel) return;
    const toggle = document.getElementById('rcToggle');
    toggle.setAttribute('aria-expanded', state.open ? 'true' : 'false');
    section.classList.toggle('is-open', state.open);
    panel.setAttribute('aria-hidden', state.open ? 'false' : 'true');
    if (state.open) panel.removeAttribute('inert');
    else panel.setAttribute('inert', '');
    syncBackdrop();

    section.querySelectorAll('.rc-band-btn').forEach(function (btn) {
      btn.classList.toggle('active', Number(btn.getAttribute('data-bands')) === state.bands);
    });
    section.querySelectorAll('.rc-unit').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-unit') === state.unit);
    });

    const input = document.getElementById('rcValueInput');
    if (input.value !== state.valueRaw) input.value = state.valueRaw;

    drawResistor();
    renderResult();
    renderPicker();
    syncViewport();
  }

  function syncBackdrop() {
    const backdrop = document.getElementById('rcBackdrop');
    if (!backdrop) return;
    const show = state.open && canUse();
    if (show) {
      backdrop.hidden = false;
      backdrop.setAttribute('aria-hidden', 'false');
      document.body.classList.add('rc-calc-open');
      requestAnimationFrame(function () {
        backdrop.classList.add('is-open');
      });
    } else {
      backdrop.classList.remove('is-open');
      backdrop.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('rc-calc-open');
      window.setTimeout(function () {
        if (!state.open) backdrop.hidden = true;
      }, 320);
    }
  }

  function renderResult() {
    const box = document.getElementById('rcResult');
    const d = currentDecode();
    if (!d.ok) {
      box.innerHTML = '<p class="rc-err">' + escapeHtml(d.error) + '</p>';
      return;
    }
    const meta = d.tolLabel + (d.ppmLabel ? ' · ' + d.ppmLabel : '');
    box.innerHTML = '<div class="rc-result-meta">' + escapeHtml(meta) +
      (d.rounded ? ' · ' + escapeHtml(d.label) : '') + '</div>';
  }

  function drawResistor() {
    const host = document.getElementById('rcResistor');
    if (!host) return;
    const roles = bandRoles(state.bands);
    const bands = state.colors.map(function (id, i) {
      const gap = (roles[i] === 'tol') ? ' rc-band-gap' : '';
      const on = state.pickerOpen && state.activeBand === i ? ' is-on' : '';
      const none = id === 'none' ? ' is-none' : '';
      return '<button type="button" class="rc-band' + gap + on + none + '" data-band="' + i + '"' +
        ' style="--band:' + colorOf(id).hex + '"' +
        ' aria-label="' + escapeHtml(roleAria(roles[i]) + ', ' + colorOf(id).name) + '"' +
        ' aria-pressed="' + (on ? 'true' : 'false') + '"></button>';
    }).join('');
    host.className = 'rc-resistor rc-n' + state.bands;
    host.innerHTML =
      '<img class="rc-body-img" src="/imagenes/resistor-base.png" alt="" draggable="false">' +
      '<span class="rc-bands">' + bands + '</span>';
    host.querySelectorAll('.rc-band').forEach(function (btn) {
      btn.setAttribute('tabindex', '-1');
      btn.addEventListener('click', function () {
        state.activeBand = Number(btn.getAttribute('data-band'));
        state.pickerOpen = true;
        render();
        keepValueKeyboard();
      });
    });
  }

  function renderPicker() {
    const host = document.getElementById('rcPicker');
    if (!state.pickerOpen || state.activeBand < 0) {
      host.hidden = true;
      host.innerHTML = '';
      return;
    }
    host.hidden = false;
    const roles = bandRoles(state.bands);
    const role = roles[state.activeBand];
    const allowed = allowedForRole(role, state.bands);
    const current = state.colors[state.activeBand];
    host.innerHTML =
      '<div class="rc-picker-now">' + escapeHtml(bandMeaning(role, current)) + '</div>' +
      '<div class="rc-dots" role="listbox" aria-label="Color de la banda"></div>';
    const dots = host.querySelector('.rc-dots');
    allowed.forEach(function (id) {
      const c = colorOf(id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rc-dot' + (current === id ? ' active' : '') + (id === 'white' || id === 'none' || id === 'silver' || id === 'gold' || id === 'yellow' ? ' is-light' : '');
      btn.style.setProperty('--dot', c.hex);
      btn.setAttribute('role', 'option');
      btn.setAttribute('tabindex', '-1');
      btn.setAttribute('aria-label', c.name + ' ' + bandMeaning(role, id));
      btn.setAttribute('aria-selected', current === id ? 'true' : 'false');
      btn.title = c.name;
      btn.addEventListener('click', function () {
        state.colors[state.activeBand] = id;
        const d = decodeBands(state.bands, state.colors);
        if (d.ok) {
          state.tol = d.tolerance;
          if (d.ppm != null) state.ppm = d.ppm;
        }
        syncValueFromColors();
        render();
        keepValueKeyboard();
      });
      dots.appendChild(btn);
    });
  }

  function syncViewport() {
    const backdrop = document.getElementById('rcBackdrop');
    if (!backdrop || backdrop.hidden) return;
    const vv = window.visualViewport;
    if (!vv) {
      backdrop.style.top = '';
      backdrop.style.left = '';
      backdrop.style.width = '';
      backdrop.style.height = '';
      return;
    }
    backdrop.style.top = vv.offsetTop + 'px';
    backdrop.style.left = vv.offsetLeft + 'px';
    backdrop.style.width = vv.width + 'px';
    backdrop.style.height = vv.height + 'px';
    backdrop.style.right = 'auto';
    backdrop.style.bottom = 'auto';
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function syncAccess() {
    ensureUI();
    const el = document.getElementById('resistorCalc');
    if (!el) return;
    const ok = canUse();
    el.classList.toggle('hidden', !ok);
    el.hidden = !ok;
    el.setAttribute('aria-hidden', ok ? 'false' : 'true');
    if (!ok) {
      const wasOpen = state.open;
      state.open = false;
      state.pickerOpen = false;
      syncBackdrop();
      if (wasOpen) restoreOpenScroll();
    }
  }

  root.syncResistorCalcAccess = syncAccess;

  function boot() {
    if (!document.getElementById('page-catalog')) return;
    ensureUI();
    syncAccess();
    if (isResistorPublicPath() && !state.open) {
      urlSyncing = true;
      try {
        openTool();
        hideResistorBoot();
      } finally {
        urlSyncing = false;
      }
    }
  }

  window.addEventListener('popstate', function () {
    if (document.body && document.body.dataset.page && document.body.dataset.page !== 'catalog') return;
    syncToolToUrl();
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
