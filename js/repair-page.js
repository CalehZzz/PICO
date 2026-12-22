// ════════════════════════════════════════════════════════════════
// PICO · Página pública de reparación
// URL propia: /reparacion-de-electrodomesticos/
// Cerrar o atrás vuelve a la tienda, como las páginas de producto.
// ════════════════════════════════════════════════════════════════

(function (root) {
  'use strict';

  const REPAIR_PATH = '/reparacion-de-electrodomesticos/';
  const REPAIR_TITLE = 'Reparación de electrodomésticos · PICO Electrónica';
  const REPAIR_DESC = 'PICO repara electrodomésticos y equipos electrónicos. Llegamos a donde estés en El Salvador. Escríbenos por WhatsApp.';
  const STORE_TITLE = 'PICO Electrónica · Componentes electrónicos en El Salvador';
  const STORE_DESC = 'Tienda de componentes electrónicos en El Salvador: resistencias, capacitores, sensores, microcontroladores Arduino, LEDs, módulos y más. Compra en línea con entrega a domicilio o retiro en sucursal.';
  const STORE_OG_DESC = 'Resistencias, capacitores, sensores, microcontroladores Arduino, LEDs, módulos y más. Compra en línea con entrega a domicilio o retiro.';
  const WA_HREF = 'https://wa.me/50377743979';
  const WA_LABEL = '7774 3979';

  let urlSyncing = false;

  function norm(path) {
    return String(path || '').replace(/index\.html$/i, '').replace(/\/+$/, '') || '/';
  }

  function isRepairPublicPath() {
    return norm(location.pathname) === '/reparacion-de-electrodomesticos';
  }

  function setMeta(selector, attr, value) {
    const el = document.querySelector(selector);
    if (el) el.setAttribute(attr, value);
  }

  function applyRepairMeta() {
    const url = 'https://picosv.com' + REPAIR_PATH;
    document.title = REPAIR_TITLE;
    setMeta('meta[name="description"]', 'content', REPAIR_DESC);
    setMeta('meta[name="robots"]', 'content', 'index, follow');
    setMeta('link[rel="canonical"]', 'href', url);
    setMeta('meta[property="og:title"]', 'content', REPAIR_TITLE);
    setMeta('meta[property="og:description"]', 'content', REPAIR_DESC);
    setMeta('meta[property="og:url"]', 'content', url);
    setMeta('meta[name="twitter:title"]', 'content', REPAIR_TITLE);
    setMeta('meta[name="twitter:description"]', 'content', REPAIR_DESC);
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

  function hideRepairBoot() {
    const boot = document.getElementById('seoRepairBoot');
    if (boot) boot.setAttribute('hidden', '');
  }

  function ensureUI() {
    if (document.getElementById('repairPublicPage')) return document.getElementById('repairPublicPage');
    const page = document.getElementById('page-catalog');
    if (!page) return null;
    const el = document.createElement('section');
    el.id = 'repairPublicPage';
    el.className = 'repair-public hidden';
    el.hidden = true;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML =
      '<div class="repair-public-card">' +
        '<div class="repair-public-hero">' +
          '<div class="repair-banner-media" aria-hidden="true"></div>' +
          '<div class="repair-banner-shade" aria-hidden="true"></div>' +
          '<div class="repair-public-copy">' +
            '<button type="button" class="repair-public-close" id="repairPublicClose">Volver a la tienda</button>' +
            '<span class="repair-banner-kicker">Servicio PICO</span>' +
            '<h1 class="repair-public-title">Reparamos electrodomésticos y equipos electrónicos</h1>' +
            '<p class="repair-public-lead">Llegamos a donde estés.</p>' +
          '</div>' +
        '</div>' +
        '<div class="repair-public-body">' +
          '<p class="repair-public-intro">Servicio express de reparación a domicilio en El Salvador. Atendemos electrodomésticos y equipos electrónicos y coordinamos cada visita por WhatsApp.</p>' +
          '<ul class="repair-public-points">' +
            '<li>Servicio express</li>' +
            '<li>Reparación a domicilio</li>' +
            '<li>Atención por WhatsApp</li>' +
            '<li>En todo El Salvador</li>' +
          '</ul>' +
          '<section class="repair-public-section">' +
            '<h2>Reparación de electrodomésticos y equipos electrónicos</h2>' +
            '<p>Si un electrodoméstico o un equipo electrónico deja de funcionar, PICO se encarga de la reparación. El servicio cubre ambos tipos de equipo, con atención directa y un solo canal para empezar: el chat de WhatsApp.</p>' +
          '</section>' +
          '<section class="repair-public-section">' +
            '<h2>Servicio express a domicilio</h2>' +
            '<p>Llegamos a donde estés. La reparación se coordina para atenderte en el lugar donde está el equipo, en El Salvador, sin que tengas que llevarlo a otro lado.</p>' +
          '</section>' +
          '<section class="repair-public-section">' +
            '<h2>Cómo pedir el servicio</h2>' +
            '<ol class="repair-public-steps">' +
              '<li>Escríbenos por WhatsApp al ' + WA_LABEL + '.</li>' +
              '<li>Cuéntanos qué equipo es.</li>' +
              '<li>Indícanos dónde estás.</li>' +
              '<li>Coordinamos la visita por ese mismo chat.</li>' +
            '</ol>' +
          '</section>' +
          '<section class="repair-public-section">' +
            '<h2>Un solo contacto</h2>' +
            '<p>Para pedir información o coordinar la reparación, usa el WhatsApp de PICO: ' + WA_LABEL + '. Ahí se acuerda la visita y se da seguimiento al servicio.</p>' +
          '</section>' +
          '<a class="repair-public-cta" href="' + WA_HREF + '" target="_blank" rel="noopener noreferrer"' +
            ' aria-label="Más información por WhatsApp ' + WA_LABEL + '">Más información</a>' +
        '</div>' +
      '</div>';
    page.insertBefore(el, page.firstChild);
    el.querySelector('#repairPublicClose').addEventListener('click', closePage);
    return el;
  }

  function showPage() {
    const el = ensureUI();
    if (!el) return;
    el.classList.remove('hidden');
    el.hidden = false;
    el.setAttribute('aria-hidden', 'false');
    document.body.classList.add('repair-page-open');
    applyRepairMeta();
    hideRepairBoot();
  }

  function hidePage() {
    const el = document.getElementById('repairPublicPage');
    if (el) {
      el.classList.add('hidden');
      el.hidden = true;
      el.setAttribute('aria-hidden', 'true');
    }
    document.body.classList.remove('repair-page-open');
  }

  function openPage() {
    showPage();
    if (urlSyncing) return;
    if (!isRepairPublicPath()) history.pushState({ picoRepair: true }, '', REPAIR_PATH);
  }

  function closePage() {
    hidePage();
    if (urlSyncing) {
      applyStoreMeta();
      return;
    }
    if (isRepairPublicPath()) history.pushState({ picoRepair: false }, '', '/');
    applyStoreMeta();
  }

  function syncToUrl() {
    if (!document.getElementById('page-catalog')) return;
    urlSyncing = true;
    try {
      if (isRepairPublicPath()) showPage();
      else {
        hidePage();
        if (!/^\/p\//i.test(location.pathname || '') &&
            norm(location.pathname) !== '/codigo-de-colores-de-resistencias') {
          applyStoreMeta();
        }
      }
    } finally {
      urlSyncing = false;
    }
  }

  function boot() {
    if (!document.getElementById('page-catalog')) return;
    ensureUI();
    if (isRepairPublicPath()) {
      urlSyncing = true;
      try { showPage(); } finally { urlSyncing = false; }
    }
  }

  root.openRepairPublicPage = openPage;
  root.closeRepairPublicPage = closePage;

  window.addEventListener('popstate', function () {
    if (document.body && document.body.dataset.page && document.body.dataset.page !== 'catalog') return;
    syncToUrl();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && document.body.classList.contains('repair-page-open')) closePage();
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
