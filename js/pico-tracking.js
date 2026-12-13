// ════════════════════════════════════════════════════════════════
// PICO · Rastreo interno (Boxful vs PICO) + correos al cliente
//
// Firestore (consola), colección picoTrackings:
//   match /picoTrackings/{id} {
//     allow get: if true;
//     allow list, create, update, delete:
//       if request.auth != null && request.auth.token.admin == true;
//   }
// ════════════════════════════════════════════════════════════════

const PICO_TRACK_STEPS = [
  { id: 'preparando', label: 'Preparando' },
  { id: 'recogiendo', label: 'Recogiendo' },
  { id: 'en_camino',  label: 'En camino' },
  { id: 'entregado',  label: 'Entregado' }
];

const PICO_TRACKINGS = 'picoTrackings';

function picoPublicOrigin() {
  return 'https://picosv.com';
}

function picoTrackingPageUrl(code) {
  return picoPublicOrigin() + '/seguimiento/?id=' + encodeURIComponent(String(code || '').trim());
}

function picoRateOrderUrl(orderId) {
  return picoPublicOrigin() + '/mis-pedidos/?calificar=' + encodeURIComponent(String(orderId || '').trim());
}

function picoTrackLabel(id) {
  const step = PICO_TRACK_STEPS.find(s => s.id === id);
  return step ? step.label : (id || '—');
}

function picoTrackEsc(str) {
  if (typeof _pdEsc === 'function') return _pdEsc(str);
  if (typeof _trackEsc === 'function') return _trackEsc(str);
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function picoFirstName(name) {
  const n = String(name || '').trim();
  return n.split(/\s+/)[0] || 'cliente';
}

function picoIsProvider(o, kind) {
  return String((o && o.trackingProvider) || '').toLowerCase() === kind;
}

function picoCustomerTrackingUrl(o) {
  if (!o) return '';
  if (picoIsProvider(o, 'pico') && o.trackingId) return picoTrackingPageUrl(o.trackingId);
  if (typeof normalizeTrackingUrl === 'function') return normalizeTrackingUrl(o.trackingUrl);
  return o.trackingUrl || '';
}

async function enqueueCustomerMail(payload, opts) {
  const force = !!(opts && opts.force);
  const docId = opts && opts.docId;
  if (force || !docId) return db.collection('mail').add(payload);
  const ref = db.collection('mail').doc(docId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) return { already: true };
    tx.set(ref, payload);
    return { already: false };
  }).catch(async (e) => {
    const code = String((e && (e.code || e.message)) || '');
    if (code.indexOf('permission') === -1 && code.indexOf('PERMISSION') === -1) throw e;
    return db.collection('mail').add(payload);
  });
}

function trackingAssignedEmailHtml(d) {
  const name = picoTrackEsc(picoFirstName(d.name));
  const code = picoTrackEsc(d.code || d.trackingId || '');
  const tid = picoTrackEsc(d.trackingId || d.code || '');
  const status = picoIsProvider(d, 'pico')
    ? picoTrackLabel(d.picoTrackingStatus || 'preparando')
    : 'Confirmado';
  const url = picoTrackEsc(d.followUrl || '');
  return `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #c7d2e0;color:#0f172a">
      <div style="background:#0071e3;color:#fff;padding:18px 22px;font-weight:700">PICO Electrónica</div>
      <div style="padding:22px">
        <h1 style="margin:0 0 8px;font-size:20px">Tu pedido ya va en camino</h1>
        <p style="margin:0 0 12px;color:#475569;font-size:14px;line-height:1.55">Hola ${name}, confirmamos tu pedido <b>${code}</b> y ya tiene número de rastreo.</p>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px;margin:16px 0">
          <div style="display:flex;justify-content:space-between;gap:10px;font-size:13px;padding:6px 0;border-bottom:1px solid #eef2f7">
            <span style="color:#64748b">ID de rastreo</span>
            <span style="font-family:Consolas,ui-monospace,monospace;font-size:16px;font-weight:700;color:#0071e3">${tid}</span>
          </div>
          <div style="display:flex;justify-content:space-between;gap:10px;font-size:13px;padding:6px 0">
            <span style="color:#64748b">Estado actual</span>
            <span style="font-weight:700">${picoTrackEsc(status)}</span>
          </div>
        </div>
        <p style="margin:0 0 12px;color:#475569;font-size:14px">Podés seguir el estado cuando quieras desde este enlace:</p>
        <a href="${url}" style="display:inline-block;background:#0071e3;color:#fff;text-decoration:none;padding:12px 18px;border-radius:10px;font-weight:700;font-size:14px">Ver seguimiento</a>
      </div>
      <div style="padding:0 22px 20px;color:#94a3b8;font-size:12px">Este es un correo automático de PICO Electrónica · El Salvador</div>
    </div>`;
}

function deliveredRateEmailHtml(d) {
  const name = picoTrackEsc(picoFirstName(d.name));
  const code = picoTrackEsc(d.code || '');
  const rateUrl = picoTrackEsc(d.rateUrl || '');
  const ordersUrl = picoTrackEsc(picoPublicOrigin() + '/mis-pedidos/');
  return `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:auto;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #c7d2e0;color:#0f172a">
      <div style="background:#0f172a;color:#fff;padding:18px 22px;font-weight:700">PICO Electrónica</div>
      <div style="padding:22px">
        <div style="display:inline-block;background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;border-radius:999px;padding:5px 10px;font-size:12px;font-weight:700;margin-bottom:12px">Entregado</div>
        <h1 style="margin:0 0 8px;font-size:20px">¿Qué te pareció tu pedido?</h1>
        <p style="margin:0 0 12px;color:#475569;font-size:14px;line-height:1.55">Hola ${name}, marcamos <b>${code}</b> como entregado. Gracias por comprar en PICO.</p>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin:16px 0">
          <p style="margin:0 0 6px;color:#0f172a;font-weight:700">Calificá producto y envío</p>
          <div style="letter-spacing:2px;color:#cbd5e1;font-size:22px;margin:4px 0 10px">☆ ☆ ☆ ☆ ☆</div>
          <p style="margin:0;font-size:13px;color:#475569">Solo te toma unos segundos y nos ayuda a mejorar.</p>
        </div>
        <a href="${rateUrl}" style="display:inline-block;background:#0071e3;color:#fff;text-decoration:none;padding:12px 18px;border-radius:10px;font-weight:700;font-size:14px">Calificar pedido</a>
        <a href="${ordersUrl}" style="display:inline-block;margin-left:8px;background:#fff;color:#0f172a;text-decoration:none;padding:11px 16px;border-radius:10px;font-weight:700;font-size:14px;border:1.5px solid #cbd5e1">Ver mis pedidos</a>
      </div>
      <div style="padding:0 22px 20px;color:#94a3b8;font-size:12px">Este es un correo automático de PICO Electrónica · El Salvador</div>
    </div>`;
}

async function sendTrackingAssignedEmail(orderId, d, opts) {
  d = d || {};
  const to = String(d.email || '').trim();
  if (!to) throw new Error('El pedido no tiene correo del cliente');
  const force = !!(opts && opts.force);
  const followUrl = picoIsProvider(d, 'pico')
    ? picoTrackingPageUrl(d.trackingId || d.code)
    : ((typeof normalizeTrackingUrl === 'function' ? normalizeTrackingUrl(d.trackingUrl) : d.trackingUrl) || picoTrackingPageUrl(d.trackingId || d.code));
  const html = trackingAssignedEmailHtml({ ...d, followUrl });
  const prefix = force ? 'Reenvío · ' : '';
  const payload = {
    to,
    message: {
      subject: `${prefix}Tu pedido ${d.code || ''} ya tiene rastreo`,
      html,
      text: `${prefix}Hola ${picoFirstName(d.name)}, tu pedido ${d.code || ''} tiene rastreo ${d.trackingId || ''}. Seguimiento: ${followUrl}`
    }
  };
  const result = await enqueueCustomerMail(payload, { force, docId: 'tracking-notify-' + orderId });
  if (!(result && result.already)) {
    await db.collection('pedidos').doc(orderId).update({
      mailTrackingSent: true,
      mailTrackingSentAt: firebase.firestore.FieldValue.serverTimestamp()
    }).catch(() => {});
  }
  return result;
}

async function sendDeliveredRateEmail(orderId, d, opts) {
  d = d || {};
  const to = String(d.email || '').trim();
  if (!to) throw new Error('El pedido no tiene correo del cliente');
  const force = !!(opts && opts.force);
  const rateUrl = picoRateOrderUrl(orderId);
  const html = deliveredRateEmailHtml({ ...d, rateUrl });
  const prefix = force ? 'Reenvío · ' : '';
  const payload = {
    to,
    message: {
      subject: `${prefix}Tu pedido ${d.code || ''} fue entregado · calificalo`,
      html,
      text: `${prefix}Hola ${picoFirstName(d.name)}, tu pedido ${d.code || ''} fue entregado. Calificá aquí: ${rateUrl}`
    }
  };
  const result = await enqueueCustomerMail(payload, { force, docId: 'delivered-rate-' + orderId });
  if (!(result && result.already)) {
    await db.collection('pedidos').doc(orderId).update({
      mailDeliveredSent: true,
      mailDeliveredSentAt: firebase.firestore.FieldValue.serverTimestamp()
    }).catch(() => {});
  }
  return result;
}

async function resendTrackingAssignedEmail(orderId) {
  try {
    const snap = await db.collection('pedidos').doc(orderId).get();
    if (!snap.exists) { showToast('Pedido no encontrado'); return; }
    const o = snap.data() || {};
    if (!o.trackingId) { showToast('Este pedido aún no tiene rastreo'); return; }
    await sendTrackingAssignedEmail(orderId, o, { force: true });
    const cached = (typeof findLoadedOrder === 'function') ? findLoadedOrder(orderId) : null;
    if (cached) cached.mailTrackingSent = true;
    showToast('Correo de rastreo enviado al cliente');
    if (typeof showOrderDetail === 'function' && cached) showOrderDetail(orderId);
  } catch (e) {
    showToast('No se pudo enviar el correo de rastreo: ' + ((e && e.message) || 'error'));
  }
}

async function resendDeliveredRateEmail(orderId) {
  try {
    const snap = await db.collection('pedidos').doc(orderId).get();
    if (!snap.exists) { showToast('Pedido no encontrado'); return; }
    const o = snap.data() || {};
    if (o.status !== 'delivered' && o.status !== 'sold') {
      showToast('El pedido aún no está entregado');
      return;
    }
    await sendDeliveredRateEmail(orderId, o, { force: true });
    const cached = (typeof findLoadedOrder === 'function') ? findLoadedOrder(orderId) : null;
    if (cached) cached.mailDeliveredSent = true;
    showToast('Correo para calificar enviado al cliente');
    if (typeof showOrderDetail === 'function' && cached) showOrderDetail(orderId);
  } catch (e) {
    showToast('No se pudo enviar el correo de calificación: ' + ((e && e.message) || 'error'));
  }
}

function picoTrackingDocRef(code) {
  return db.collection(PICO_TRACKINGS).doc(String(code || '').trim());
}

async function createPicoTrackingDoc(orderId, o) {
  const code = String(o.code || o.trackingId || '').trim();
  if (!code) return;
  const envio = o.envio || {};
  try {
    await picoTrackingDocRef(code).set({
      orderId,
      code,
      status: 'preparando',
      customerName: o.name || '',
      municipio: envio.municipio || '',
      departamento: envio.departamento || '',
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      history: [{ status: 'preparando', at: Date.now() }]
    });
  } catch (e) {
    console.warn('No se pudo crear picoTrackings:', e);
  }
}

async function deletePicoTrackingDoc(code) {
  const id = String(code || '').trim();
  if (!id) return;
  try {
    await picoTrackingDocRef(id).delete();
  } catch (e) {
    console.warn('No se pudo borrar picoTrackings:', e);
  }
}

async function onPicoOrderDelivered(orderId, o) {
  o = o || {};
  const code = o.trackingId || o.code;
  if (picoIsProvider(o, 'pico')) {
    await deletePicoTrackingDoc(code);
    try {
      await db.collection('pedidos').doc(orderId).update({
        picoTrackingStatus: 'entregado',
        picoTrackingUpdatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    } catch (_) {}
  }
  if (o.tipoEntrega === 'domicilio' && o.email) {
    try {
      await sendDeliveredRateEmail(orderId, { ...o, status: 'delivered' });
    } catch (e) {
      console.warn('Correo de entrega no se encoló:', e);
      showToast('Entregado. El correo para calificar no se encoló — envialo desde el detalle del pedido.');
    }
  }
}

function selectTrackingType(type) {
  const boxful = document.getElementById('trackBoxfulFields');
  const pico = document.getElementById('trackPicoFields');
  document.querySelectorAll('.track-type-opt').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-type') === type);
  });
  if (boxful) boxful.hidden = type !== 'boxful';
  if (pico) pico.hidden = type !== 'pico';
}

function currentTrackingType() {
  const active = document.querySelector('.track-type-opt.active');
  return (active && active.getAttribute('data-type')) || 'boxful';
}

function picoAdminMailRow(label, sent, onclick) {
  return `<div class="odetail-track-hint" style="margin:8px 0 0;display:flex;flex-wrap:wrap;align-items:center;gap:8px">
    ${label}: <b>${sent ? 'encolado' : 'no se encoló'}</b>
    <button type="button" class="odetail-confirm-btn" style="width:auto;padding:6px 12px;font-size:.75rem" onclick="${onclick}">${sent ? 'Reenviar correo' : 'Enviar correo'}</button>
  </div>`;
}

async function savePicoTrackingStatus(orderId, code) {
  const sel = document.getElementById('picoStatusSel-' + orderId);
  const next = sel ? sel.value : '';
  if (!PICO_TRACK_STEPS.some(s => s.id === next)) {
    showToast('Estado inválido');
    return;
  }
  try {
    if (next === 'entregado') {
      if (!confirm('¿Marcar este pedido como entregado? Se borra el tracking PICO de Firestore y se envía el correo para calificar.')) return;
      await changeStatus(orderId, 'delivered');
      await loadPicoTrackings();
      return;
    }
    const now = Date.now();
    const pedRef = db.collection('pedidos').doc(orderId);
    const pedSnap = await pedRef.get();
    const o = pedSnap.data() || {};
    const history = Array.isArray(o.picoTrackingHistory) ? o.picoTrackingHistory.slice() : [];
    history.push({ status: next, at: now });
    await pedRef.update({
      picoTrackingStatus: next,
      picoTrackingUpdatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      picoTrackingHistory: history
    });
    const tref = picoTrackingDocRef(code || o.code);
    try {
      const tsnap = await tref.get();
      const prev = tsnap.exists ? (tsnap.data() || {}) : {};
      const thist = Array.isArray(prev.history) ? prev.history.slice() : [];
      thist.push({ status: next, at: now });
      await tref.set({
        orderId,
        code: String(code || o.code || '').trim(),
        status: next,
        customerName: o.name || prev.customerName || '',
        municipio: (o.envio && o.envio.municipio) || prev.municipio || '',
        departamento: (o.envio && o.envio.departamento) || prev.departamento || '',
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        history: thist
      }, { merge: true });
    } catch (e) {
      console.warn('picoTrackings update:', e);
    }
    showToast('Estado actualizado: ' + picoTrackLabel(next));
    await loadPicoTrackings();
  } catch (e) {
    showToast('No se pudo actualizar: ' + ((e && e.message) || 'error'));
  }
}

const picoTrackPaging = { docs: [], loading: false };

async function loadPicoTrackings() {
  const tb = document.getElementById('adminPicoTrackBody');
  if (!tb) return;
  if (picoTrackPaging.loading) return;
  picoTrackPaging.loading = true;
  tb.innerHTML = `<tr><td colspan="4" style="text-align:center;padding:24px;color:var(--g300)">Cargando...</td></tr>`;
  try {
    let rows = [];
    try {
      const snap = await db.collection(PICO_TRACKINGS).get();
      rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    } catch (e) {
      console.warn('Listar picoTrackings:', e);
    }
    if (!rows.length) {
      try {
        const qsnap = await db.collection('pedidos').where('trackingProvider', '==', 'pico').get();
        rows = qsnap.docs
          .map(d => ({ firestoreId: d.id, ...d.data() }))
          .filter(o => o.status === 'confirmado')
          .map(o => ({
            id: o.code,
            orderId: o.firestoreId,
            code: o.code,
            status: o.picoTrackingStatus || 'preparando',
            customerName: o.name,
            municipio: (o.envio && o.envio.municipio) || '',
            createdAt: o.confirmedAt || o.createdAt,
            updatedAt: o.picoTrackingUpdatedAt
          }));
      } catch (e) {
        console.warn('Fallback pedidos trackingProvider:', e);
      }
    }
    if (!rows.length) {
      const fromOrders = (typeof adminPaging !== 'undefined' && adminPaging.active && adminPaging.active.docs)
        ? adminPaging.active.docs.filter(o => picoIsProvider(o, 'pico') && o.status === 'confirmado')
        : [];
      rows = fromOrders.map(o => ({
        id: o.code,
        orderId: o.firestoreId,
        code: o.code,
        status: o.picoTrackingStatus || 'preparando',
        customerName: o.name,
        municipio: (o.envio && o.envio.municipio) || '',
        createdAt: o.confirmedAt || o.createdAt,
        updatedAt: o.picoTrackingUpdatedAt
      }));
    }
    rows.sort((a, b) => {
      const ta = (a.updatedAt && a.updatedAt.toMillis && a.updatedAt.toMillis()) || a.updatedAt || 0;
      const tbv = (b.updatedAt && b.updatedAt.toMillis && b.updatedAt.toMillis()) || b.updatedAt || 0;
      return tbv - ta;
    });
    picoTrackPaging.docs = rows;
    renderPicoTrackings();
  } catch (e) {
    tb.innerHTML = `<tr><td colspan="4" style="text-align:center;padding:24px;color:var(--red)">No se pudieron cargar los rastreos PICO. ${picoTrackEsc(e.message || '')}</td></tr>`;
  } finally {
    picoTrackPaging.loading = false;
  }
}

function picoFmtWhen(ts) {
  if (!ts) return '';
  if (typeof fmtDate === 'function') return fmtDate(ts);
  try {
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleString('es-SV');
  } catch (_) {
    return '';
  }
}

function renderPicoTrackings() {
  const tb = document.getElementById('adminPicoTrackBody');
  const countEl = document.getElementById('picoTrackCount');
  if (!tb) return;
  const rows = picoTrackPaging.docs || [];
  if (countEl) countEl.textContent = String(rows.length);
  if (!rows.length) {
    tb.innerHTML = `<tr><td colspan="4" style="text-align:center;padding:32px;color:var(--g300)">No hay envíos PICO en tránsito.</td></tr>`;
    return;
  }
  tb.innerHTML = rows.map(r => {
    const status = r.status || 'preparando';
    const stClass = status === 'preparando' ? 'prep' : status === 'recogiendo' ? 'pick' : status === 'en_camino' ? 'route' : 'done';
    const orderId = r.orderId || '';
    const code = r.code || r.id || '';
    const opts = PICO_TRACK_STEPS.map(s =>
      `<option value="${s.id}" ${s.id === status ? 'selected' : ''}>${s.label}</option>`
    ).join('');
    const verPedido = status === 'preparando'
      ? `<button type="button" class="btn-sec pico-track-view" onclick="openScannedOrder('${picoTrackEsc(orderId)}')">Ver pedido</button>`
      : '';
    return `<tr>
      <td>
        <div style="font-weight:800;font-family:ui-monospace,monospace;color:var(--b600)">${picoTrackEsc(code)}</div>
        <div style="font-size:.75rem;color:var(--g500)">${picoFmtWhen(r.createdAt || r.updatedAt)}</div>
      </td>
      <td>${picoTrackEsc(r.customerName || '—')}<br><span style="font-size:.75rem;color:var(--g500)">${picoTrackEsc(r.municipio || '')}</span></td>
      <td><span class="pico-st pico-st-${stClass}">● ${picoTrackEsc(picoTrackLabel(status))}</span></td>
      <td>
        <div class="pico-track-actions">
          <select id="picoStatusSel-${picoTrackEsc(orderId)}" class="stsel">${opts}</select>
          <button type="button" class="odetail-confirm-btn" style="width:auto;padding:7px 12px;font-size:.75rem" onclick="savePicoTrackingStatus('${picoTrackEsc(orderId)}','${picoTrackEsc(code)}')">Guardar</button>
          ${verPedido}
        </div>
      </td>
    </tr>`;
  }).join('');
}

function picoTimelineHtml(current, history) {
  const hist = Array.isArray(history) ? history : [];
  const idx = Math.max(0, PICO_TRACK_STEPS.findIndex(s => s.id === current));
  return `<div class="pico-tl">${PICO_TRACK_STEPS.map((s, i) => {
    const hit = hist.filter(h => h.status === s.id).pop();
    let cls = '';
    if (i < idx) cls = 'done';
    else if (i === idx) cls = current === 'entregado' ? 'done' : 'active';
    let detail = 'Pendiente';
    if (hit && hit.at) {
      const d = new Date(hit.at);
      detail = isNaN(d.getTime()) ? picoFmtWhen(hit.at) : d.toLocaleString('es-SV', { dateStyle: 'short', timeStyle: 'short' });
    } else if (cls) {
      detail = i === idx ? 'Actual' : 'Completado';
    }
    return `<div class="pico-tl-step ${cls}">
      <div class="pico-tl-dot"></div>
      <div>
        <div class="pico-tl-t">${s.label}</div>
        <div class="pico-tl-d">${picoTrackEsc(detail)}</div>
      </div>
    </div>`;
  }).join('')}</div>`;
}

async function initPicoSeguimientoPage() {
  const root = document.getElementById('picoSeguimientoRoot');
  if (!root) return;
  const params = new URLSearchParams(location.search);
  let code = (params.get('id') || params.get('codigo') || '').trim().toUpperCase();
  const input = document.getElementById('trackInput');
  if (input && code) input.value = code;
  if (!code && input) code = (input.value || '').trim().toUpperCase();
  if (!code) {
    root.innerHTML = '<p class="pico-seg-empty">Ingresá tu ID de rastreo (es el mismo código del pedido, por ejemplo PICO-4821).</p>';
    return;
  }
  root.innerHTML = '<p class="pico-seg-empty">Buscando...</p>';
  try {
    let live = null;
    try {
      const tsnap = await picoTrackingDocRef(code).get();
      if (tsnap.exists) live = tsnap.data();
    } catch (_) {}

    let order = null;
    try {
      const osnap = await db.collection('pedidos').where('code', '==', code).limit(1).get();
      if (!osnap.empty) order = { firestoreId: osnap.docs[0].id, ...osnap.docs[0].data() };
    } catch (_) {}

    if (!live && !order) {
      root.innerHTML = '<div class="pico-seg-card"><p>No encontramos ese rastreo.</p></div>';
      return;
    }

    if (order && order.trackingProvider === 'boxful') {
      const url = (typeof normalizeTrackingUrl === 'function') ? normalizeTrackingUrl(order.trackingUrl) : order.trackingUrl;
      root.innerHTML = `<div class="pico-seg-card">
        <div class="pico-seg-brand">PICO · Seguimiento</div>
        <h1>Tu envío</h1>
        <p class="pico-seg-sub">Pedido ${picoTrackEsc(code)}</p>
        <p>Este pedido se rastrea con Boxful.</p>
        ${url ? `<p><a class="btn-pri" href="${picoTrackEsc(url)}" target="_blank" rel="noopener noreferrer">Abrir rastreo Boxful</a></p>` : ''}
      </div>`;
      return;
    }

    const status = (live && live.status)
      || (order && order.picoTrackingStatus)
      || ((order && (order.status === 'delivered' || order.status === 'sold')) ? 'entregado' : 'preparando');
    const history = (live && live.history)
      || (order && order.picoTrackingHistory)
      || [{ status, at: Date.now() }];

    root.innerHTML = `<div class="pico-seg-card">
      <div class="pico-seg-brand">PICO · Seguimiento</div>
      <h1>Tu envío</h1>
      <p class="pico-seg-sub">Pedido ${picoTrackEsc(code)}</p>
      <div class="pico-seg-id">${picoTrackEsc(code)}</div>
      ${picoTimelineHtml(status, history)}
      ${status === 'entregado' ? `<p class="pico-seg-sub" style="margin-top:8px">Si ya te llegó, podés calificarlo desde <a href="/mis-pedidos/?calificar=${picoTrackEsc((order && order.firestoreId) || '')}">Mis pedidos</a>.</p>` : ''}
    </div>`;
  } catch (e) {
    root.innerHTML = `<div class="pico-seg-card"><p>Error al buscar el rastreo. ${picoTrackEsc(e.message || '')}</p></div>`;
  }
}

function maybeOpenRateFromQuery() {
  try {
    const id = new URLSearchParams(location.search).get('calificar');
    if (!id) return;
    if (!currentUser) {
      showToast('Inicia sesión para calificar tu pedido');
      if (typeof toggleAuth === 'function') toggleAuth();
      return;
    }
    history.replaceState({}, '', location.pathname);
    db.collection('pedidos').doc(id).get().then(snap => {
      const code = snap.exists ? ((snap.data() || {}).code || '') : '';
      if (typeof openRateOrderModal === 'function') openRateOrderModal(id, code);
    }).catch(() => {
      if (typeof openRateOrderModal === 'function') openRateOrderModal(id, '');
    });
  } catch (_) {}
}
