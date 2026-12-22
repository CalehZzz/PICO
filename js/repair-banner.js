// ════════════════════════════════════════════════════════════════
// PICO · Anuncio de reparación (solo admins)
// Usa el mismo WhatsApp del pie de página: 7774 3979.
// ════════════════════════════════════════════════════════════════

(function (root) {
  'use strict';

  const WA_HREF = 'https://wa.me/50377743979';
  const WA_LABEL = '7774 3979';

  function canSee() {
    return typeof isAdmin !== 'undefined' && !!isAdmin;
  }

  function bannerHtml() {
    return (
      '<div class="repair-banner-media" aria-hidden="true"></div>' +
      '<div class="repair-banner-shade" aria-hidden="true"></div>' +
      '<div class="repair-banner-copy">' +
        '<span class="repair-banner-kicker">Servicio PICO</span>' +
        '<h2 class="repair-banner-title">Reparamos electrodomésticos y equipos electrónicos</h2>' +
        '<p class="repair-banner-sub">Llegamos a donde estés.</p>' +
        '<a class="repair-banner-cta" href="' + WA_HREF + '" target="_blank" rel="noopener noreferrer"' +
          ' aria-label="Más información por WhatsApp ' + WA_LABEL + '">Más información</a>' +
      '</div>'
    );
  }

  function ensureUI() {
    const existing = document.getElementById('repairBanner');
    if (existing) {
      const sub = existing.querySelector('.repair-banner-sub');
      if (sub) sub.textContent = 'Llegamos a donde estés.';
      return existing;
    }
    const wrap = document.querySelector('#page-catalog .catalog-wrap');
    if (!wrap) return null;
    const el = document.createElement('aside');
    el.id = 'repairBanner';
    el.className = 'repair-banner hidden';
    el.hidden = true;
    el.setAttribute('aria-hidden', 'true');
    el.setAttribute('aria-label', 'Anuncio de reparación');
    el.innerHTML = bannerHtml();
    const hero = wrap.querySelector('.cat-hero');
    const resistor = document.getElementById('resistorCalc');
    if (resistor) wrap.insertBefore(el, resistor);
    else if (hero && hero.nextSibling) wrap.insertBefore(el, hero.nextSibling);
    else wrap.appendChild(el);
    return el;
  }

  function syncAccess() {
    const el = ensureUI();
    if (!el) return;
    const ok = canSee();
    el.classList.toggle('hidden', !ok);
    el.hidden = !ok;
    el.setAttribute('aria-hidden', ok ? 'false' : 'true');
  }

  root.syncRepairBannerAccess = syncAccess;

  function boot() {
    if (!document.getElementById('page-catalog')) return;
    syncAccess();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : globalThis);
