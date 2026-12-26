// ════════════════════════════════════════════════════════════════
// PICO · Deep links / SEO de producto (/p/slug/)
// Misma app (sin recargar al cambiar de producto). Stock/precio
// siguen viniendo de Firestore como siempre.
// ════════════════════════════════════════════════════════════════

const PICO_DEFAULT_TITLE = 'PICO Electrónica · Componentes electrónicos en El Salvador';
const PICO_DEFAULT_DESC =
  'Tienda de componentes electrónicos en El Salvador: resistencias, capacitores, sensores, microcontroladores Arduino, LEDs, módulos y más. Compra en línea con entrega a domicilio o retiro en sucursal.';
const PICO_DEFAULT_OG_IMAGE = 'https://picosv.com/og-image.png';

/** Logos y decoraciones de temporada no son foto de producto. */
function isHolidayOrDecorativeAsset(url) {
  const s = String(url || '').toLowerCase();
  if (!s) return true;
  return /\/imagenes\/holiday\//.test(s)
    || /logo-christmas\.png/.test(s)
    || /logo-discount\.png/.test(s);
}

function productOgImage(url) {
  if (!url || isHolidayOrDecorativeAsset(url)) return PICO_DEFAULT_OG_IMAGE;
  return url;
}

let _picoSeoOpening = false;
let _picoSeoOpenedOnce = false;
let _picoSeoDefaultHead = null;

function slugifyProductName(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72) || 'producto';
}

/** Slug estable y único: nombre + prefijo del id de Firestore. */
function productPublicSlug(p) {
  if (!p || !p.id) return '';
  return slugifyProductName(p.name) + '--' + String(p.id).slice(0, 10);
}

function isProductSeoPath(pathname) {
  return /^\/p\/[^/]+\/?$/i.test(pathname || '');
}

function isCatalogSpaPath(pathname) {
  const n = typeof normPath === 'function' ? normPath(pathname || '/') : (pathname || '/');
  return n === '/' || n.startsWith('/p/');
}

function productSlugFromLocation() {
  const path = location.pathname || '';
  const m = path.match(/^\/p\/([^/]+)\/?$/i);
  if (m && m[1]) return decodeURIComponent(m[1]);
  try {
    const q = new URLSearchParams(location.search);
    const p = q.get('p') || q.get('producto');
    if (p) return decodeURIComponent(p);
  } catch (_) {}
  if (typeof window !== 'undefined' && window.__PICO_OPEN_PRODUCT__) {
    return String(window.__PICO_OPEN_PRODUCT__);
  }
  return '';
}

function findProductByPublicSlug(slug) {
  if (!slug || !Array.isArray(products)) return null;
  const want = String(slug).trim();
  if (!want) return null;
  let hit = products.find(p => productPublicSlug(p) === want);
  if (hit) return hit;
  // Compat: ?p=<firestoreId> o slug que termina en --id
  hit = products.find(p => p.id === want);
  if (hit) return hit;
  const m = want.match(/--([a-zA-Z0-9]+)$/);
  if (m) {
    hit = products.find(p => String(p.id).startsWith(m[1]));
    if (hit) return hit;
  }
  return null;
}

function _ensureDefaultHeadSnapshot() {
  if (_picoSeoDefaultHead) return;
  const desc = document.querySelector('meta[name="description"]');
  const canonical = document.querySelector('link[rel="canonical"]');
  const ogTitle = document.querySelector('meta[property="og:title"]');
  const ogDesc = document.querySelector('meta[property="og:description"]');
  const ogUrl = document.querySelector('meta[property="og:url"]');
  const ogImage = document.querySelector('meta[property="og:image"]');
  _picoSeoDefaultHead = {
    title: document.title || PICO_DEFAULT_TITLE,
    description: (desc && desc.getAttribute('content')) || PICO_DEFAULT_DESC,
    canonical: (canonical && canonical.getAttribute('href')) || 'https://picosv.com/',
    ogTitle: (ogTitle && ogTitle.getAttribute('content')) || PICO_DEFAULT_TITLE,
    ogDesc: (ogDesc && ogDesc.getAttribute('content')) || PICO_DEFAULT_DESC,
    ogUrl: (ogUrl && ogUrl.getAttribute('content')) || 'https://picosv.com/',
    ogImage: (ogImage && ogImage.getAttribute('content')) || PICO_DEFAULT_OG_IMAGE
  };
}

function _setMeta(selector, attr, value) {
  const el = document.querySelector(selector);
  if (el) el.setAttribute(attr, value);
}

function updateProductDocumentMeta(p) {
  if (!p) return;
  _ensureDefaultHeadSnapshot();
  const slug = productPublicSlug(p);
  const url = 'https://picosv.com/p/' + encodeURIComponent(slug).replace(/%2F/g, '/') + '/';
  const title = (p.name || 'Producto') + ' · PICO Electrónica';
  const desc = (p.desc && String(p.desc).trim())
    ? String(p.desc).trim().slice(0, 160)
    : ('Compra ' + (p.name || 'este componente') + ' en PICO Electrónica, El Salvador. Retiro o envío a domicilio.');
  const img = productOgImage(p.img);
  document.title = title;
  _setMeta('meta[name="description"]', 'content', desc);
  _setMeta('link[rel="canonical"]', 'href', url);
  _setMeta('meta[property="og:title"]', 'content', title);
  _setMeta('meta[property="og:description"]', 'content', desc);
  _setMeta('meta[property="og:url"]', 'content', url);
  _setMeta('meta[property="og:image"]', 'content', img);
  _setMeta('meta[property="og:type"]', 'content', 'product');
  _setMeta('meta[name="twitter:title"]', 'content', title);
  _setMeta('meta[name="twitter:description"]', 'content', desc);
  _setMeta('meta[name="twitter:image"]', 'content', img);
}

function restoreDefaultDocumentMeta() {
  _ensureDefaultHeadSnapshot();
  const d = _picoSeoDefaultHead;
  document.title = d.title;
  _setMeta('meta[name="description"]', 'content', d.description);
  _setMeta('link[rel="canonical"]', 'href', d.canonical);
  _setMeta('meta[property="og:title"]', 'content', d.ogTitle);
  _setMeta('meta[property="og:description"]', 'content', d.ogDesc);
  _setMeta('meta[property="og:url"]', 'content', d.ogUrl);
  _setMeta('meta[property="og:image"]', 'content', d.ogImage);
  _setMeta('meta[property="og:type"]', 'content', 'website');
  _setMeta('meta[name="twitter:title"]', 'content', d.ogTitle);
  _setMeta('meta[name="twitter:description"]', 'content', d.ogDesc);
  _setMeta('meta[name="twitter:image"]', 'content', d.ogImage);
}

function hideSeoProductBoot() {
  const boot = document.getElementById('seoProductBoot');
  if (boot) boot.setAttribute('hidden', '');
}

/** Actualiza la URL sin recargar. Desde / → push; entre productos → replace. */
function setProductSeoUrl(p) {
  if (!p || !p.id) return;
  const slug = productPublicSlug(p);
  if (!slug) return;
  const path = '/p/' + slug + '/';
  updateProductDocumentMeta(p);
  hideSeoProductBoot();
  const cur = typeof normPath === 'function' ? normPath(location.pathname) : location.pathname;
  const next = typeof normPath === 'function' ? normPath(path) : path;
  if (cur === next) {
    // Limpiar ?p= si venimos de fallback 404
    if (location.search) history.replaceState({ picoProduct: slug }, '', path);
    return;
  }
  const state = { picoProduct: slug };
  if (isProductSeoPath(location.pathname)) {
    history.replaceState(state, '', path);
  } else {
    history.pushState(state, '', path);
  }
}

function clearProductSeoUrl() {
  const onProduct = isProductSeoPath(location.pathname);
  let hasQuery = false;
  try {
    const q = new URLSearchParams(location.search);
    hasQuery = !!(q.get('p') || q.get('producto'));
  } catch (_) {}
  if (!onProduct && !hasQuery) {
    restoreDefaultDocumentMeta();
    return;
  }
  history.pushState({ picoProduct: null }, '', '/');
  restoreDefaultDocumentMeta();
}

function onProductDetailClosed() {
  if (_picoSeoOpening) return;
  clearProductSeoUrl();
}

function tryOpenProductFromUrl(opts) {
  const force = !!(opts && opts.force);
  const slug = productSlugFromLocation();
  if (!slug) {
    _picoSeoOpenedOnce = true;
    return false;
  }
  // Tras abrir desde ?p= (y limpiar a /p/ o /), no reabrir en syncs de fondo
  // salvo que la URL siga siendo /p/...
  if (!force && _picoSeoOpenedOnce && !isProductSeoPath(location.pathname)) {
    return false;
  }
  const p = findProductByPublicSlug(slug);
  if (!p) return false;
  if (!force) {
    const modal = document.getElementById('productDetailModal');
    if (modal && modal.classList.contains('open')) {
      // Si ya está abierto el mismo producto, solo sincronizar URL/meta.
      const curSlug = productPublicSlug(p);
      if (productSlugFromLocation() === curSlug || isProductSeoPath(location.pathname)) {
        setProductSeoUrl(p);
        _picoSeoOpenedOnce = true;
        return true;
      }
    }
  }
  _picoSeoOpening = true;
  try {
    if (typeof openProductDetail === 'function') openProductDetail(p.id);
    setProductSeoUrl(p);
    _picoSeoOpenedOnce = true;
  } finally {
    _picoSeoOpening = false;
  }
  return true;
}

window.addEventListener('popstate', function () {
  if (document.body && document.body.dataset.page && document.body.dataset.page !== 'catalog') return;
  const path = typeof normPath === 'function' ? normPath(location.pathname || '/') : (location.pathname || '/');
  if (path === '/codigo-de-colores-de-resistencias') return;
  if (path === '/reparacion-de-electrodomesticos') return;
  const slug = productSlugFromLocation();
  if (!slug) {
    const modal = document.getElementById('productDetailModal');
    if (modal && modal.classList.contains('open') && typeof closeModal === 'function') {
      _picoSeoOpening = true;
      try { closeModal('productDetailModal'); } finally { _picoSeoOpening = false; }
    }
    restoreDefaultDocumentMeta();
    return;
  }
  tryOpenProductFromUrl({ force: true });
});
