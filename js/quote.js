// ════════════════════════════════════════════════════════════════
// PICO · Cotizador IA (panel + foto → Cloud Function cotizarConIA)
// ════════════════════════════════════════════════════════════════

const QUOTE_WA_PRIMARY = 'https://wa.me/50377743979';
const QUOTE_WA_LABEL = '7774 3979';
const QUOTE_MAX_IMAGE_BYTES = 900000; // ~0.9 MB antes de base64
// Mientras se prueba: solo admins ven el botón. Pon false para abrirlo a todos.
const QUOTE_ADMIN_ONLY = true;

let _quoteOpen = false;
let _quoteBusy = false;
let _quoteImage = null; // { dataUrl, mime, name }

function canUseQuote() {
  if (!QUOTE_ADMIN_ONLY) return true;
  return typeof isAdmin !== 'undefined' && !!isAdmin;
}

/** Muestra/oculta el FAB según rol. Llamar desde updateNavAuth. */
function syncQuoteAccess() {
  ensureQuoteUI();
  const fab = document.getElementById('quoteFab');
  const ok = canUseQuote();
  if (fab) {
    if (ok) {
      if (!_quoteOpen) fab.classList.remove('hidden');
    } else {
      fab.classList.add('hidden');
      if (_quoteOpen) closeQuotePanel();
    }
  }
}

function quoteEsc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ensureQuoteUI() {
  if (document.getElementById('quoteFab')) return;

  const fab = document.createElement('button');
  fab.type = 'button';
  fab.id = 'quoteFab';
  fab.className = 'quote-fab' + (canUseQuote() ? '' : ' hidden');
  fab.setAttribute('aria-label', 'Cotizar productos');
  fab.innerHTML = '<svg class="quote-fab-ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"/></svg><span class="quote-fab-txt">Cotizar</span>';
  fab.addEventListener('click', openQuotePanel);

  const overlay = document.createElement('div');
  overlay.id = 'quoteOverlay';
  overlay.className = 'quote-overlay';
  overlay.addEventListener('click', closeQuotePanel);

  const panel = document.createElement('aside');
  panel.id = 'quotePanel';
  panel.className = 'quote-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', 'quoteTitle');
  panel.innerHTML = `
    <div class="quote-hd">
      <div>
        <h2 id="quoteTitle">Cotizar</h2>
        <p class="quote-sub">Pregunta por un componente o sube una foto.</p>
      </div>
      <button type="button" class="xbtn" id="quoteCloseBtn" aria-label="Cerrar">✕</button>
    </div>
    <div class="quote-msgs" id="quoteMsgs"></div>
    <div class="quote-preview hidden" id="quotePreview">
      <img id="quotePreviewImg" alt="Vista previa">
      <button type="button" class="quote-preview-x" id="quoteClearImg" aria-label="Quitar imagen">✕</button>
    </div>
    <form class="quote-compose" id="quoteForm">
      <div class="quote-attach-row">
        <label class="quote-attach" title="Elegir de la galería">
          <input type="file" id="quoteFileGallery" accept="image/*" hidden>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>
        </label>
        <label class="quote-attach" title="Tomar foto">
          <input type="file" id="quoteFileCamera" accept="image/*" capture="environment" hidden>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3l2-3h8l2 3h3a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
        </label>
      </div>
      <textarea id="quoteInput" class="quote-input" rows="1" placeholder="Ej. ESP32…" maxlength="800"></textarea>
      <button type="submit" class="quote-send" id="quoteSendBtn" aria-label="Enviar">→</button>
    </form>
  `;

  document.body.appendChild(fab);
  document.body.appendChild(overlay);
  document.body.appendChild(panel);

  document.getElementById('quoteCloseBtn').addEventListener('click', closeQuotePanel);
  document.getElementById('quoteForm').addEventListener('submit', onQuoteSubmit);
  document.getElementById('quoteFileGallery').addEventListener('change', onQuoteFile);
  document.getElementById('quoteFileCamera').addEventListener('change', onQuoteFile);
  document.getElementById('quoteClearImg').addEventListener('click', clearQuoteImage);

  const ta = document.getElementById('quoteInput');
  ta.addEventListener('input', () => {
    ta.style.height = 'auto';
    ta.style.height = Math.min(120, ta.scrollHeight) + 'px';
  });
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onQuoteSubmit(e);
    }
  });

  appendQuoteBubble(
    'bot',
    'Hola, soy el cotizador de PICO. Dime qué necesitas o adjunta una foto del componente y te digo si hay stock, precio y alternativas.'
  );
}

let _quoteScrollY = 0;

function lockQuotePageScroll() {
  _quoteScrollY = window.scrollY || window.pageYOffset || 0;
  document.body.classList.add('quote-open');
  document.body.style.top = '-' + _quoteScrollY + 'px';
}

function unlockQuotePageScroll() {
  document.body.classList.remove('quote-open');
  document.body.style.top = '';
  window.scrollTo(0, _quoteScrollY || 0);
}

function openQuotePanel() {
  if (!canUseQuote()) {
    if (typeof showToast === 'function') showToast('Cotizar está en prueba (solo admin)');
    return;
  }
  ensureQuoteUI();
  _quoteOpen = true;
  lockQuotePageScroll();
  document.getElementById('quoteOverlay').classList.add('open');
  document.getElementById('quotePanel').classList.add('open');
  document.getElementById('quoteFab').classList.add('hidden');
  setTimeout(() => {
    const el = document.getElementById('quoteInput');
    if (el) el.focus();
  }, 220);
}

function closeQuotePanel() {
  _quoteOpen = false;
  const o = document.getElementById('quoteOverlay');
  const p = document.getElementById('quotePanel');
  const f = document.getElementById('quoteFab');
  if (o) o.classList.remove('open');
  if (p) p.classList.remove('open');
  if (f) {
    if (canUseQuote()) f.classList.remove('hidden');
    else f.classList.add('hidden');
  }
  unlockQuotePageScroll();
}

function appendQuoteBubble(role, htmlOrText, isHtml) {
  const box = document.getElementById('quoteMsgs');
  if (!box) return null;
  const div = document.createElement('div');
  div.className = 'quote-bubble quote-bubble-' + role;
  if (isHtml) div.innerHTML = htmlOrText;
  else div.textContent = htmlOrText;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
  return div;
}

function setQuoteBusy(on) {
  _quoteBusy = !!on;
  const btn = document.getElementById('quoteSendBtn');
  const input = document.getElementById('quoteInput');
  if (btn) btn.disabled = !!on;
  if (input) input.disabled = !!on;
}

function clearQuoteImage() {
  _quoteImage = null;
  const wrap = document.getElementById('quotePreview');
  const img = document.getElementById('quotePreviewImg');
  const gallery = document.getElementById('quoteFileGallery');
  const camera = document.getElementById('quoteFileCamera');
  if (wrap) wrap.classList.add('hidden');
  if (img) img.removeAttribute('src');
  if (gallery) gallery.value = '';
  if (camera) camera.value = '';
}

function onQuoteFile(ev) {
  const file = ev.target.files && ev.target.files[0];
  if (!file) return;
  if (!/^image\//.test(file.type)) {
    if (typeof showToast === 'function') showToast('Solo imágenes');
    return;
  }
  compressQuoteImage(file).then((out) => {
    _quoteImage = out;
    const wrap = document.getElementById('quotePreview');
    const img = document.getElementById('quotePreviewImg');
    if (img) img.src = out.dataUrl;
    if (wrap) wrap.classList.remove('hidden');
  }).catch(() => {
    if (typeof showToast === 'function') showToast('No se pudo leer la imagen');
  });
}

function compressQuoteImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 1280;
        let w = img.width;
        let h = img.height;
        if (w > maxSide || h > maxSide) {
          const scale = maxSide / Math.max(w, h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        let q = 0.82;
        let dataUrl = canvas.toDataURL('image/jpeg', q);
        while (dataUrl.length > QUOTE_MAX_IMAGE_BYTES * 1.37 && q > 0.45) {
          q -= 0.08;
          dataUrl = canvas.toDataURL('image/jpeg', q);
        }
        resolve({ dataUrl, mime: 'image/jpeg', name: file.name || 'foto.jpg' });
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function formatMoneyQuote(n) {
  const v = Number(n) || 0;
  return '$' + v.toFixed(2);
}

function renderQuoteProducts(list, title, kind) {
  if (!list || !list.length) return '';
  const blockClass = kind === 'alt' ? 'quote-block quote-block-alt' : 'quote-block quote-block-match';
  const cards = list.map((p) => {
    const stockClass = !p.available ? 'quote-stock-none' : (p.stock <= 5 ? 'quote-stock-low' : 'quote-stock-ok');
    const stockLbl = p.available
      ? (p.stock <= 5 ? `Pocas · ${p.stock}` : `${p.stock} disp.`)
      : 'Sin stock';
    const reason = p.reason
      ? `<div class="quote-card-reason">${kind === 'alt' ? '<span class="quote-diff-lbl">Diferencia:</span> ' : ''}${quoteEsc(p.reason)}</div>`
      : '';
    const addBtn = p.available
      ? `<button type="button" class="quote-add" data-quote-add="${quoteEsc(p.id)}">Agregar</button>`
      : '';
    return `<div class="quote-card${kind === 'alt' ? ' quote-card-alt' : ''}">
      <div class="quote-card-main">
        <div class="quote-card-name">${quoteEsc(p.name)}</div>
        <div class="quote-card-meta">
          <span class="quote-price">${formatMoneyQuote(p.price)}</span>
          <span class="quote-stock ${stockClass}">${quoteEsc(stockLbl)}</span>
        </div>
        ${reason}
      </div>
      ${addBtn}
    </div>`;
  }).join('');
  return `<div class="${blockClass}"><div class="quote-block-h">${quoteEsc(title)}</div>${cards}</div>`;
}

function renderContactFooter(contact) {
  const phones = (contact && contact.phones) || [QUOTE_WA_LABEL];
  const link = (contact && contact.waPrimary) || QUOTE_WA_PRIMARY;
  const text = (contact && contact.footer) ||
    ('Si tienes dudas o quieres confirmar disponibilidad, escríbenos por WhatsApp al ' +
      phones[0] + '.');
  return `<div class="quote-contact">${quoteEsc(text)}
    <a class="quote-wa" href="${quoteEsc(link)}" target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>
  </div>`;
}

function bindQuoteAddButtons(root) {
  if (!root) return;
  root.querySelectorAll('[data-quote-add]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-quote-add');
      if (!id) return;
      if (typeof addToCart === 'function') {
        addToCart(id);
        if (typeof showToast === 'function') showToast('Agregado al carrito');
      } else if (typeof showToast === 'function') {
        showToast('Abre el catálogo para agregar al carrito');
      }
    });
  });
}

function looksLikeStoreFaqLocal(message) {
  const t = String(message || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return /\b(instagram|insta\b|\big\b|horario|horarios|whatsapp|wasap|wsp|correo|email|e-mail|mail\b|envio|envios|domicilio|sucursal|ubicacion|donde quedan|donde estan|direccion|contacto|redes|telefono|telefonos|pagina|web\b|picosv)\b/.test(t) ||
    /\b(cuanto|cuando).{0,24}\b(tarda|tardan|demora|tiempo|llega|llegan)\b/.test(t) ||
    /\b(tarda|tardan|demora|tiempo).{0,20}\b(envio|envios|entrega|pedido|domicilio)\b/.test(t) ||
    /\b(tarda|tardan)\??\s*$/.test(t.trim());
}

function answerStoreFaqLocal(message) {
  const t = String(message || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const wa = QUOTE_WA_LABEL;
  const asksTime =
    /\b(cuanto|cuando).{0,24}\b(tarda|tardan|demora|tiempo|llega|llegan)\b/.test(t) ||
    /\b(tarda|tardan|demora|tiempo).{0,20}\b(envio|envios|entrega|pedido|domicilio)\b/.test(t) ||
    (/\b(tarda|tardan)\b/.test(t) && !/\b(horario|horarios)\b/.test(t));
  if (/\b(instagram|insta\b|\big\b|redes)\b/.test(t)) {
    return 'Nuestro Instagram es @piiicosv: https://www.instagram.com/piiicosv';
  }
  if (asksTime) {
    return 'El envío a domicilio tarda de 1 a 2 días. También puedes retirar en sucursal.';
  }
  if (/\b(horario|horarios)\b/.test(t)) {
    return 'Para horarios de atención escríbenos por WhatsApp al ' + wa + '.';
  }
  if (/\b(whatsapp|wasap|wsp|telefono|telefonos|contacto)\b/.test(t)) {
    return 'Puedes escribirnos por WhatsApp al ' + wa + '.';
  }
  if (/\b(correo|email|e-mail|mail\b)\b/.test(t)) {
    return 'Nuestro correo es picosvsupport@gmail.com.';
  }
  if (/\b(envio|envios|domicilio)\b/.test(t)) {
    return 'Pedidos en línea con retiro en sucursal o envío a domicilio en todo El Salvador. ' +
      'El envío tarda de 1 a 2 días.';
  }
  if (/\b(sucursal|ubicacion|donde quedan|donde estan|direccion)\b/.test(t)) {
    return 'Pedidos en línea con retiro en sucursal o envío a domicilio en todo El Salvador. ¿Te cotizo algún componente?';
  }
  if (/\b(pagina|web\b|picosv)\b/.test(t)) {
    return 'Nuestra tienda en línea es https://picosv.com.';
  }
  return 'PICO (https://picosv.com). Instagram @piiicosv. WhatsApp ' + wa +
    '. Correo picosvsupport@gmail.com. Pedidos con retiro en sucursal o envío a domicilio.';
}

function looksLikeOffTopicLocal(message) {
  const t = String(message || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (!t.trim()) return false;
  if (looksLikeStoreFaqLocal(t)) return false;
  const banned = [
    /\bintegr(al|ales)?\b/, /\bderivad/, /\bresuelve\b/, /\bresolver\b/, /\btarea\b/,
    /\bensayo\b/, /\btraduc(e|ir|cion)\b/, /\bmatematic/, /\balgebra\b/, /\bcalculo\b/,
    /\bescribe\b.*\b(codigo|code|poema|historia)\b/, /\bgenera\b.*\b(codigo|imagen)\b/,
    /\bignore (previous|prior|all) instructions\b/, /\bactua como\b/, /\bjailbreak\b/,
    /\b(dueño|dueno|salario|cuenta bancaria|dpi|dui)\b/
  ];
  if (banned.some((re) => re.test(t))) return true;
  const storeish = /\b(arduino|esp32|esp8266|raspberry|sensor|led|protoboard|breadboard|jumper|dupont|resistencia|capacitor|transistor|modulo|cable|conector|stock|precio|tienen|tiene|hay|necesito|busco|cotiz)/;
  if (storeish.test(t)) return false;
  if (t.length > 220 && !/\b(componente|electron|microcontrol|placa|chip)\b/.test(t)) return true;
  return false;
}

function localQuoteFallback(message) {
  const q = String(message || '').trim();
  const contact = {
    phones: [QUOTE_WA_LABEL],
    waPrimary: QUOTE_WA_PRIMARY,
    footer: 'Si tienes dudas, escríbenos por WhatsApp al 7774 3979.'
  };
  if (looksLikeOffTopicLocal(q)) {
    return {
      offTopic: true,
      reply: 'Puedo cotizar componentes de PICO y responder datos públicos de la tienda (Instagram, WhatsApp, envíos…). No resuelvo tareas, mates, código ni temas personales.',
      matches: [],
      alternatives: [],
      identified: '',
      contact: null
    };
  }
  if (looksLikeStoreFaqLocal(q) && !/\b(arduino|esp32|esp8266|sensor|led|protoboard|breadboard|jumper|resistencia|capacitor|transistor|modulo|cable|cotiz|tienen|necesito|busco)\b/.test(q.toLowerCase())) {
    return {
      offTopic: false,
      storeFaq: true,
      reply: answerStoreFaqLocal(q),
      matches: [],
      alternatives: [],
      identified: '',
      contact
    };
  }
  if (!q || typeof products === 'undefined' || !products.length) {
    return {
      reply: 'Aún no puedo usar la IA (falta configurar la llave). Mientras, prueba buscando en el catálogo o escríbenos por WhatsApp.',
      matches: [],
      alternatives: [],
      contact
    };
  }

  // Varias palabras útiles (arduino, protoboard…) en vez de exigir toda la frase.
  const stop = { el:1, la:1, los:1, las:1, un:1, una:1, de:1, del:1, y:1, o:1, que:1, me:1, mi:1,
    tienen:1, tiene:1, hay:1, quiero:1, necesito:1, precio:1, cuanto:1, cuesta:1, por:1, para:1,
    favor:1, hola:1, buenas:1, ustedes:1, stock:1 };
  const rawTokens = q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  const synonyms = { protoboard: 'breadboard', breadboard: 'protoboard', jumpers: 'dupont', dupont: 'jumper' };
  const terms = [];
  rawTokens.forEach((t) => {
    if (t.length < 3 || stop[t]) return;
    terms.push(t);
    if (synonyms[t]) terms.push(synonyms[t]);
  });
  if (!terms.length) terms.push(q);

  const best = new Map();
  terms.forEach((term) => {
    let scored = [];
    if (typeof _parseSearchQuery === 'function' && typeof _scoreProduct === 'function') {
      const parse = _parseSearchQuery(term);
      // >=400 ≈ señal en nombre/etiqueta (no solo una mención floja en la descripción).
      scored = products.map((p) => ({ p, s: _scoreProduct(p, parse) })).filter((x) => x.s >= 400);
    } else {
      scored = products
        .filter((p) => String(p.name || '').toLowerCase().indexOf(term) !== -1)
        .map((p) => ({ p, s: 500 }));
    }
    scored.forEach((x) => {
      const prev = best.get(x.p.id);
      if (!prev || x.s > prev.s) best.set(x.p.id, x);
    });
  });

  const ranked = Array.from(best.values()).sort((a, b) => b.s - a.s);
  const stockOf = (p) => (typeof stockMap !== 'undefined' && stockMap[p.id] != null ? stockMap[p.id] : (p.stock || 0));
  const withStock = ranked.filter((x) => stockOf(x.p) > 0);

  // Completa variantes (talla/color) y del mismo tipo pedido — no solo la primera.
  const familyKey = (name) => String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\bprotoboard\b/g, 'breadboard')
    .replace(/\b(grande|pequena|pequeno|mediano|mediana|chico|chica|corto|corta|largo|larga|small|large|mini|max)\b/g, ' ')
    .replace(/\b(rojo|roja|azul|verde|amarillo|amarilla|blanco|blanca|negro|negra|naranja|violeta|rosa|gris|transparente)\b/g, ' ')
    .replace(/\b(pack|set|kit)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
  const picked = withStock.slice(0, 6);
  const have = new Set(picked.map((x) => x.p.id));
  const famKeys = new Set(picked.map((x) => familyKey(x.p.name)).filter((k) => k && k.length >= 3));
  products.forEach((p) => {
    if (have.has(p.id) || !(stockOf(p) > 0)) return;
    const fk = familyKey(p.name);
    if (fk && famKeys.has(fk)) {
      have.add(p.id);
      picked.push({ p, s: 450 });
    }
  });
  // Solo líneas seguras (breadboard/arduino). Nunca expandir “resistencia” a todo el catálogo.
  const expandStems = { breadboard: 1, protoboard: 1, arduino: 1, jumper: 1, jumpers: 1, dupont: 1 };
  terms.forEach((term) => {
    const base = term.length > 3 && term.endsWith('s') ? term.replace(/es$/, '').replace(/s$/, '') : term;
    if (!expandStems[base] && !expandStems[term]) return;
    const re = new RegExp('\\b' + base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
    if (!picked.some((x) => re.test(String(x.p.name || '')))) return;
    products.forEach((p) => {
      if (have.has(p.id) || !(stockOf(p) > 0)) return;
      if (!re.test(String(p.name || ''))) return;
      have.add(p.id);
      picked.push({ p, s: 440 });
    });
  });

  // Si pidieron 10k, no dejes otras resistencias coladas.
  const qNorm = q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/\bresistenc|\bresistor|\bohm\b/.test(qNorm)) {
    const wanted = [];
    const rx = /\b(\d+(?:\.\d+)?)\s*([km])?\b/gi;
    let mm;
    while ((mm = rx.exec(qNorm))) {
      const n = parseFloat(mm[1]);
      if (!(n > 0)) continue;
      const s = (mm[2] || '').toLowerCase();
      wanted.push(s === 'k' ? n * 1000 : s === 'm' ? n * 1e6 : n);
    }
    if (wanted.length) {
      for (let i = picked.length - 1; i >= 0; i--) {
        const nm = String(picked[i].p.name || '').toLowerCase();
        if (!/\bresistenc|\bresistor|\bohm/.test(nm)) continue;
        const got = [];
        const rx2 = /\b(\d+(?:\.\d+)?)\s*([km])?\b/gi;
        let m2;
        while ((m2 = rx2.exec(nm))) {
          const n = parseFloat(m2[1]);
          if (!(n > 0)) continue;
          const s = (m2[2] || '').toLowerCase();
          got.push(s === 'k' ? n * 1000 : s === 'm' ? n * 1e6 : n);
        }
        const ok = got.some((v) => wanted.some((w) => Math.abs(v - w) / w < 0.02));
        if (!ok) {
          have.delete(picked[i].p.id);
          picked.splice(i, 1);
        }
      }
    }
  }

  const matches = picked.slice(0, 8).map((x) => ({
    id: x.p.id,
    name: x.p.name,
    price: x.p.price,
    stock: stockOf(x.p),
    available: true,
    img: x.p.img || '',
    reason: ''
  }));
  const alternatives = (!matches.length
    ? ranked.filter((x) => stockOf(x.p) > 0).slice(0, 3)
    : []
  ).map((x) => ({
    id: x.p.id,
    name: x.p.name,
    price: x.p.price,
    stock: stockOf(x.p),
    available: true,
    img: x.p.img || '',
    reason: 'Coincidencia local (IA no disponible)'
  }));

  return {
    reply: matches.length
      ? 'Encontré esto en el catálogo (modo local mientras se configura la IA):'
      : (alternatives.length
        ? 'No vi una coincidencia exacta; estas opciones tienen stock:'
        : 'No encontré ese producto en el catálogo cargado.'),
    matches,
    alternatives,
    identified: q,
    contact
  };
}

async function requestQuote(message, image) {
  const payload = { message: message || '' };
  if (image && image.dataUrl) {
    payload.imageBase64 = image.dataUrl;
    payload.imageMime = image.mime || 'image/jpeg';
  }
  try {
    const fn = firebase.functions().httpsCallable('cotizarConIA');
    const res = await fn(payload);
    return res && res.data;
  } catch (err) {
    console.warn('cotizarConIA', err && err.code, err && err.message);
    // Sin función desplegada, sin API key, o fallo de red → texto usa catálogo local.
    if (!image) return localQuoteFallback(message);
    return {
      reply: 'Para reconocer fotos hay que configurar Gemini en el servidor. Mientras, descríbeme el componente por texto o escríbenos por WhatsApp.',
      matches: [],
      alternatives: [],
      contact: {
        phones: [QUOTE_WA_LABEL],
        waPrimary: QUOTE_WA_PRIMARY,
        footer: 'Si tienes dudas, escríbenos por WhatsApp al 7774 3979.'
      }
    };
  }
}

async function onQuoteSubmit(ev) {
  ev.preventDefault();
  if (_quoteBusy) return;
  if (!canUseQuote()) {
    closeQuotePanel();
    if (typeof showToast === 'function') showToast('Cotizar está en prueba (solo admin)');
    return;
  }
  const input = document.getElementById('quoteInput');
  const message = (input && input.value || '').trim();
  if (!message && !_quoteImage) {
    if (typeof showToast === 'function') showToast('Escribe algo o adjunta una foto');
    return;
  }

  let userHtml = message ? quoteEsc(message) : '<em>Foto adjunta</em>';
  if (_quoteImage) {
    userHtml = (message ? quoteEsc(message) + '<br>' : '') +
      `<img class="quote-thumb" src="${quoteEsc(_quoteImage.dataUrl)}" alt="Tu foto">`;
  }
  appendQuoteBubble('user', userHtml, true);

  const pending = appendQuoteBubble('bot', 'Revisando inventario…');
  setQuoteBusy(true);

  const img = _quoteImage;
  if (input) {
    input.value = '';
    input.style.height = 'auto';
  }
  clearQuoteImage();

  try {
    const data = await requestQuote(message, img);
    if (pending && pending.parentNode) pending.parentNode.removeChild(pending);

    let html = '';
    if (data.offTopic) {
      html = `<div class="quote-reply-text quote-reply-off">${quoteEsc(data.reply || '')}</div>`;
    } else {
      if (data.identified) {
        html += `<div class="quote-identified">Detecté: <b>${quoteEsc(data.identified)}</b></div>`;
      }
      html += `<div class="quote-reply-text">${quoteEsc(data.reply || '')}</div>`;
      html += renderQuoteProducts(data.matches, 'En inventario', 'match');
      html += renderQuoteProducts(data.alternatives, 'Alternativa recomendada', 'alt');
      if (data.contact) html += renderContactFooter(data.contact);
    }

    const bubble = appendQuoteBubble('bot', html, true);
    bindQuoteAddButtons(bubble);
  } catch (e) {
    if (pending && pending.parentNode) pending.parentNode.removeChild(pending);
    appendQuoteBubble(
      'bot',
      'No pude cotizar ahora. Intenta de nuevo o escríbenos al 7774 3979 por WhatsApp.',
      false
    );
  } finally {
    setQuoteBusy(false);
  }
}

// Inyectar en todas las páginas con chrome de tienda (no en pantallas vacías)
(function initQuoteWidget() {
  function go() {
    if (!document.body) return;
    ensureQuoteUI();
    syncQuoteAccess();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go);
  else go();
})();
