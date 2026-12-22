// ════════════════════════════════════════════════════════════════
// PICO · Anuncio de reparación (visible para todos)
// El anuncio abre /reparacion-de-electrodomesticos/.
// "Más información" sigue yendo al WhatsApp del pie: 7774 3979.
// ════════════════════════════════════════════════════════════════

(function (root) {
  'use strict';

  const WA_HREF = 'https://wa.me/50377743979';
  const WA_LABEL = '7774 3979';
  const REPAIR_HREF = '/reparacion-de-electrodomesticos/';
  const REPAIR_LABEL = 'Ver reparación de electrodomésticos y equipos electrónicos';

  function bannerHtml() {
    return (
      '<div class="repair-banner-media" aria-hidden="true"></div>' +
      '<div class="repair-banner-shade" aria-hidden="true"></div>' +
      '<a class="repair-banner-hit" href="' + REPAIR_HREF + '" aria-label="' + REPAIR_LABEL + '"></a>' +
      '<div class="repair-banner-copy">' +
        '<span class="repair-banner-kicker">Servicio PICO</span>' +
        '<h2 class="repair-banner-title">Reparamos electrodomésticos y equipos electrónicos</h2>' +
        '<p class="repair-banner-sub">Llegamos a donde estés.</p>' +
        '<a class="repair-banner-cta" href="' + WA_HREF + '" target="_blank" rel="noopener noreferrer"' +
          ' aria-label="Más información por WhatsApp ' + WA_LABEL + '">Más información</a>' +
      '</div>'
    );
  }

  function onHitClick(e) {
    if (e.defaultPrevented) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (typeof openRepairPublicPage === 'function') {
      e.preventDefault();
      openRepairPublicPage();
    }
  }

  function bindBanner(el) {
    if (!el) return;
    let hit = el.querySelector('.repair-banner-hit');
    if (!hit) {
      hit = document.createElement('a');
      hit.className = 'repair-banner-hit';
      hit.href = REPAIR_HREF;
      hit.setAttribute('aria-label', REPAIR_LABEL);
      const copy = el.querySelector('.repair-banner-copy');
      if (copy) el.insertBefore(hit, copy);
      else el.appendChild(hit);
    }
    if (hit.dataset.repairNav === '1') return;
    hit.dataset.repairNav = '1';
    hit.addEventListener('click', onHitClick);
  }

  function ensureUI() {
    const existing = document.getElementById('repairBanner');
    if (existing) {
      const sub = existing.querySelector('.repair-banner-sub');
      if (sub) sub.textContent = 'Llegamos a donde estés.';
      bindBanner(existing);
      return existing;
    }
    const wrap = document.querySelector('#page-catalog .catalog-wrap');
    if (!wrap) return null;
    const el = document.createElement('aside');
    el.id = 'repairBanner';
    el.className = 'repair-banner';
    el.hidden = false;
    el.setAttribute('aria-hidden', 'false');
    el.setAttribute('aria-label', 'Anuncio de reparación');
    el.innerHTML = bannerHtml();
    const hero = wrap.querySelector('.cat-hero');
    const resistor = document.getElementById('resistorCalc');
    if (resistor) wrap.insertBefore(el, resistor);
    else if (hero && hero.nextSibling) wrap.insertBefore(el, hero.nextSibling);
    else wrap.appendChild(el);
    bindBanner(el);
    return el;
  }

  function syncAccess() {
    const el = ensureUI();
    if (!el) return;
    el.classList.remove('hidden');
    el.hidden = false;
    el.setAttribute('aria-hidden', 'false');
  }

  root.syncRepairBannerAccess = syncAccess;

  function boot() {
    if (!document.getElementById('page-catalog')) return;
    syncAccess();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
