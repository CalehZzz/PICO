// ════════════════════════════════════════════════════════════════
// PICO · Calculadora de resistencias (código de colores IEC)
// Herramienta independiente: no lee ni escribe catálogo, stock ni precios.
// Visible solo para admins (claim admin === true) hasta que se publique.
// ════════════════════════════════════════════════════════════════

(function (root) {
  'use strict';

  const COLORS = {
    black:  { id: 'black',  name: 'Negro',    hex: '#1a1a1a', ink: '#fff' },
    brown:  { id: 'brown',  name: 'Marrón',   hex: '#7a4a22', ink: '#fff' },
    red:    { id: 'red',    name: 'Rojo',     hex: '#d32f2f', ink: '#fff' },
    orange: { id: 'orange', name: 'Naranja',  hex: '#ef6c00', ink: '#fff' },
    yellow: { id: 'yellow', name: 'Amarillo', hex: '#f5c518', ink: '#1d1d1f' },
    green:  { id: 'green',  name: 'Verde',    hex: '#2e7d32', ink: '#fff' },
    blue:   { id: 'blue',   name: 'Azul',     hex: '#1565c0', ink: '#fff' },
    violet: { id: 'violet', name: 'Violeta',  hex: '#6a1b9a', ink: '#fff' },
    gray:   { id: 'gray',   name: 'Gris',     hex: '#757575', ink: '#fff' },
    white:  { id: 'white',  name: 'Blanco',   hex: '#f4f4f4', ink: '#1d1d1f' },
    gold:   { id: 'gold',   name: 'Oro',      hex: '#c9a227', ink: '#1d1d1f' },
    silver: { id: 'silver', name: 'Plata',    hex: '#b8b8b8', ink: '#1d1d1f' },
    none:   { id: 'none',   name: 'Sin banda', hex: '#d8c3a0', ink: '#1d1d1f' }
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
      const s = trimNum(ohms);
      return s + ' Ω';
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
    if (roles[0] === 'd1' && DIGIT[ids[0]] === 0 && count !== 4) {
      // 5/6 bandas pueden empezar en 0 solo si el valor es 0; se permite igual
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
      // valores muy pequeños: usar multiplicador oro/plata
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
    mode: 'colors',
    bands: 4,
    colors: defaultBands(4),
    unit: 'k',
    valueRaw: '4.7',
    tol: 5,
    ppm: 100,
    activeBand: 0
  };

  function canUse() {
    return typeof isAdmin !== 'undefined' && !!isAdmin;
  }

  function roleLabel(role) {
    return {
      d1: '1.ª cifra',
      d2: '2.ª cifra',
      d3: '3.ª cifra',
      mult: 'Multiplicador',
      tol: 'Tolerancia',
      ppm: 'Temp. (ppm/K)'
    }[role] || role;
  }

  function colorCaption(role, id) {
    const c = colorOf(id);
    if (role === 'd1' || role === 'd2' || role === 'd3') return c.name + ' · ' + DIGIT[id];
    if (role === 'mult') return c.name + ' · ×' + formatMult(MULT_EXP[id]);
    if (role === 'tol') return c.name + ' · ' + formatTol(TOL[id]);
    if (role === 'ppm') return c.name + ' · ' + formatPpm(PPM[id]);
    return c.name;
  }

  function formatMult(exp) {
    const v = Math.pow(10, exp);
    if (v >= 1e6) return trimNum(v / 1e6) + ' M';
    if (v >= 1e3) return trimNum(v / 1e3) + ' k';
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
      '<button type="button" class="rc-toggle" id="rcToggle" aria-expanded="false" aria-controls="rcPanel">' +
        '<span class="rc-toggle-ico" aria-hidden="true">' +
          '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="9" width="18" height="6" rx="3"/><path d="M7 9v6M10 9v6M13 9v6M16 9v6"/></svg>' +
        '</span>' +
        '<span class="rc-toggle-txt">' +
          '<strong>Calculadora de resistencias</strong>' +
          '<span>Código de colores IEC · 4, 5 y 6 bandas</span>' +
        '</span>' +
        '<span class="rc-toggle-go" id="rcToggleGo">Abrir</span>' +
      '</button>' +
      '<div class="rc-panel" id="rcPanel" hidden>' +
        '<div class="rc-modes" role="tablist" aria-label="Modo de la calculadora">' +
          '<button type="button" class="rc-mode active" data-mode="colors" role="tab" aria-selected="true">Colores a valor</button>' +
          '<button type="button" class="rc-mode" data-mode="value" role="tab" aria-selected="false">Valor a colores</button>' +
        '</div>' +
        '<div class="rc-bands-row" role="group" aria-label="Cantidad de bandas">' +
          '<button type="button" class="rc-band-btn active" data-bands="4">4 bandas</button>' +
          '<button type="button" class="rc-band-btn" data-bands="5">5 bandas</button>' +
          '<button type="button" class="rc-band-btn" data-bands="6">6 bandas</button>' +
        '</div>' +
        '<div class="rc-resistor" id="rcResistor" aria-hidden="true"></div>' +
        '<div class="rc-result" id="rcResult" role="status"></div>' +
        '<div class="rc-value-form" id="rcValueForm" hidden>' +
          '<label class="flabel" for="rcValueInput">Valor de resistencia</label>' +
          '<div class="rc-value-row">' +
            '<input id="rcValueInput" class="finput rc-value-input" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Ej. 4.7">' +
            '<select id="rcUnit" class="fselect rc-unit" aria-label="Unidad">' +
              '<option value="1">Ω</option>' +
              '<option value="k" selected>kΩ</option>' +
              '<option value="M">MΩ</option>' +
            '</select>' +
          '</div>' +
          '<div class="rc-extra-row">' +
            '<div>' +
              '<label class="flabel" for="rcTol">Tolerancia</label>' +
              '<select id="rcTol" class="fselect"></select>' +
            '</div>' +
            '<div id="rcPpmWrap" hidden>' +
              '<label class="flabel" for="rcPpm">Coef. de temperatura</label>' +
              '<select id="rcPpm" class="fselect"></select>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="rc-color-form" id="rcColorForm">' +
          '<p class="rc-hint" id="rcBandHint">Toca una banda y elige su color.</p>' +
          '<div class="rc-band-tabs" id="rcBandTabs"></div>' +
          '<div class="rc-palette" id="rcPalette" role="listbox" aria-label="Colores disponibles"></div>' +
        '</div>' +
      '</div>';
    const hero = wrap.querySelector('.cat-hero');
    if (hero && hero.nextSibling) wrap.insertBefore(section, hero.nextSibling);
    else wrap.insertBefore(section, wrap.firstChild);
    bindUI(section);
    fillTolPpmSelects();
    render();
  }

  function fillTolPpmSelects() {
    const tol = document.getElementById('rcTol');
    const ppm = document.getElementById('rcPpm');
    if (tol && !tol.options.length) {
      [
        [0.05, '±0.05%'], [0.1, '±0.1%'], [0.25, '±0.25%'], [0.5, '±0.5%'],
        [1, '±1%'], [2, '±2%'], [5, '±5%'], [10, '±10%'], [20, '±20%']
      ].forEach(function (pair) {
        const opt = document.createElement('option');
        opt.value = String(pair[0]);
        opt.textContent = pair[1];
        if (pair[0] === 5) opt.selected = true;
        tol.appendChild(opt);
      });
    }
    if (ppm && !ppm.options.length) {
      [1, 5, 10, 15, 20, 25, 50, 100, 250].forEach(function (n) {
        const opt = document.createElement('option');
        opt.value = String(n);
        opt.textContent = n + ' ppm/K';
        if (n === 100) opt.selected = true;
        ppm.appendChild(opt);
      });
    }
  }

  function bindUI(section) {
    section.querySelector('#rcToggle').addEventListener('click', function () {
      state.open = !state.open;
      render();
    });
    section.querySelectorAll('.rc-mode').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.mode = btn.getAttribute('data-mode');
        if (state.mode === 'value') syncValueFromColors();
        render();
      });
    });
    section.querySelectorAll('.rc-band-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setBandCount(Number(btn.getAttribute('data-bands')));
      });
    });
    const input = section.querySelector('#rcValueInput');
    input.addEventListener('input', function () {
      state.valueRaw = input.value;
      applyValueMode();
      renderResultAndResistor();
    });
    section.querySelector('#rcUnit').addEventListener('change', function (e) {
      state.unit = e.target.value;
      applyValueMode();
      renderResultAndResistor();
    });
    section.querySelector('#rcTol').addEventListener('change', function (e) {
      state.tol = Number(e.target.value);
      applyValueMode();
      renderResultAndResistor();
    });
    section.querySelector('#rcPpm').addEventListener('change', function (e) {
      state.ppm = Number(e.target.value);
      applyValueMode();
      renderResultAndResistor();
    });
  }

  function setBandCount(count) {
    if (count !== 4 && count !== 5 && count !== 6) return;
    const prev = decodeBands(state.bands, state.colors);
    state.bands = count;
    if (count === 4 && state.tol === 0.05) state.tol = 5;
    if (count !== 4 && state.tol === 20) state.tol = 5;
    if (state.mode === 'value') {
      applyValueMode();
    } else if (prev.ok) {
      const enc = encodeValue(prev.ohms, count, state.tol, state.ppm);
      state.colors = enc.ok ? enc.bands : defaultBands(count);
    } else {
      state.colors = defaultBands(count);
    }
    state.activeBand = 0;
    render();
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
    if (enc.ok) state.colors = enc.bands;
    return enc;
  }

  function currentDecode() {
    if (state.mode === 'value') {
      const ohms = parseValueInput(state.valueRaw, state.unit);
      if (!Number.isFinite(ohms)) return { ok: false, error: 'Escribe un valor numérico, por ejemplo 4.7' };
      return encodeValue(ohms, state.bands, state.tol, state.ppm);
    }
    return decodeBands(state.bands, state.colors);
  }

  function render() {
    const section = document.getElementById('resistorCalc');
    if (!section) return;
    const panel = document.getElementById('rcPanel');
    const toggle = document.getElementById('rcToggle');
    const go = document.getElementById('rcToggleGo');
    panel.hidden = !state.open;
    toggle.setAttribute('aria-expanded', state.open ? 'true' : 'false');
    go.textContent = state.open ? 'Cerrar' : 'Abrir';
    section.classList.toggle('is-open', state.open);

    section.querySelectorAll('.rc-mode').forEach(function (btn) {
      const on = btn.getAttribute('data-mode') === state.mode;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    section.querySelectorAll('.rc-band-btn').forEach(function (btn) {
      btn.classList.toggle('active', Number(btn.getAttribute('data-bands')) === state.bands);
    });

    const valueForm = document.getElementById('rcValueForm');
    const colorForm = document.getElementById('rcColorForm');
    valueForm.hidden = state.mode !== 'value';
    colorForm.hidden = state.mode !== 'colors';
    document.getElementById('rcPpmWrap').hidden = state.bands !== 6;

    const input = document.getElementById('rcValueInput');
    const unit = document.getElementById('rcUnit');
    const tol = document.getElementById('rcTol');
    const ppm = document.getElementById('rcPpm');
    if (document.activeElement !== input) input.value = state.valueRaw;
    unit.value = state.unit;
    syncTolOptions();
    tol.value = String(state.tol);
    ppm.value = String(state.ppm);

    renderBandTabs();
    renderPalette();
    renderResultAndResistor();
  }

  function syncTolOptions() {
    const tol = document.getElementById('rcTol');
    Array.prototype.forEach.call(tol.options, function (opt) {
      const v = Number(opt.value);
      const hide = (state.bands !== 4 && v === 20);
      opt.hidden = hide;
      opt.disabled = hide;
    });
    if (state.bands !== 4 && state.tol === 20) state.tol = 5;
  }

  function renderBandTabs() {
    const host = document.getElementById('rcBandTabs');
    const roles = bandRoles(state.bands);
    host.innerHTML = '';
    roles.forEach(function (role, i) {
      const id = state.colors[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rc-band-tab' + (state.activeBand === i ? ' active' : '');
      btn.setAttribute('aria-pressed', state.activeBand === i ? 'true' : 'false');
      btn.innerHTML =
        '<span class="rc-swatch" style="background:' + colorOf(id).hex + '"></span>' +
        '<span class="rc-band-tab-lbl">' + roleLabel(role) + '</span>' +
        '<span class="rc-band-tab-col">' + colorOf(id).name + '</span>';
      btn.addEventListener('click', function () {
        state.activeBand = i;
        renderBandTabs();
        renderPalette();
      });
      host.appendChild(btn);
    });
    const hint = document.getElementById('rcBandHint');
    if (hint) hint.textContent = 'Banda seleccionada: ' + roleLabel(roles[state.activeBand]) + '. Elige un color.';
  }

  function renderPalette() {
    const host = document.getElementById('rcPalette');
    const roles = bandRoles(state.bands);
    const role = roles[state.activeBand] || roles[0];
    const allowed = allowedForRole(role, state.bands);
    host.innerHTML = '';
    allowed.forEach(function (id) {
      const c = colorOf(id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rc-color' + (state.colors[state.activeBand] === id ? ' active' : '');
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', state.colors[state.activeBand] === id ? 'true' : 'false');
      btn.title = colorCaption(role, id);
      btn.innerHTML =
        '<span class="rc-color-dot" style="background:' + c.hex + ';color:' + c.ink + '"></span>' +
        '<span>' + c.name + '</span>';
      btn.addEventListener('click', function () {
        state.colors[state.activeBand] = id;
        const d = decodeBands(state.bands, state.colors);
        if (d.ok) {
          state.tol = d.tolerance;
          if (d.ppm != null) state.ppm = d.ppm;
        }
        renderBandTabs();
        renderPalette();
        renderResultAndResistor();
      });
      host.appendChild(btn);
    });
  }

  function renderResultAndResistor() {
    drawResistor();
    const box = document.getElementById('rcResult');
    const d = currentDecode();
    if (!d.ok) {
      box.innerHTML = '<p class="rc-err">' + escapeHtml(d.error) + '</p>';
      return;
    }
    const roles = bandRoles(state.bands);
    const chips = d.bands.map(function (id, i) {
      return '<span class="rc-chip"><i style="background:' + colorOf(id).hex + '"></i>' +
        escapeHtml(roleLabel(roles[i]) + ': ' + colorOf(id).name) + '</span>';
    }).join('');
    let extra = '';
    if (d.rounded) {
      extra = '<p class="rc-note">Con ' + state.bands + ' bandas el código queda en ' +
        escapeHtml(d.label) + '.</p>';
    }
    box.innerHTML =
      '<div class="rc-result-main">' +
        '<div class="rc-result-val">' + escapeHtml(d.label) + '</div>' +
        '<div class="rc-result-meta">' +
          escapeHtml(d.tolLabel) +
          (d.ppmLabel ? ' · ' + escapeHtml(d.ppmLabel) : '') +
        '</div>' +
      '</div>' +
      extra +
      '<div class="rc-chips">' + chips + '</div>';
  }

  function drawResistor() {
    const host = document.getElementById('rcResistor');
    if (!host) return;
    const roles = bandRoles(state.bands);
    const stripes = state.colors.map(function (id, i) {
      const gap = (i === roles.length - 1) ? ' rc-stripe-gap' : '';
      return '<span class="rc-stripe' + gap + '" style="background:' + colorOf(id).hex + '"></span>';
    }).join('');
    host.innerHTML =
      '<span class="rc-lead"></span>' +
      '<span class="rc-body">' + stripes + '</span>' +
      '<span class="rc-lead"></span>';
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
      state.open = false;
      const panel = document.getElementById('rcPanel');
      if (panel) panel.hidden = true;
    }
  }

  root.syncResistorCalcAccess = syncAccess;

  function boot() {
    if (!document.getElementById('page-catalog')) return;
    ensureUI();
    syncAccess();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
