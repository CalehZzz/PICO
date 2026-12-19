// ════════════════════════════════════════════════════════════════
// PICO · Firebase + estado global de la app
// ════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════
//  FIREBASE INIT
// ═══════════════════════════════════════════════════
const firebaseConfig = {
  apiKey: "AIzaSyBrcUAuy-X43Rq8i_RJ7VUy97siQ90_gqQ",
  authDomain: "auth.picosv.com",
  databaseURL: "https://pico-6c040-default-rtdb.firebaseio.com",
  projectId: "pico-6c040",
  storageBucket: "pico-6c040.firebasestorage.app",
  messagingSenderId: "566388158042",
  appId: "1:566388158042:web:0642d5d533a9f59cd2b263",
  measurementId: "G-EN9QFLSHM8"
};
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db   = firebase.firestore();

// ═══════════════════════════════════════════════════
//  APP STATE
// ═══════════════════════════════════════════════════
let currentUser      = null;
let isAdmin          = false;
let products         = [];
let stockMap         = {};
// Grupos multi-doc por valor (o color legado), indexados por groupId.
// Color: un solo producto con `groupColors` (no entra aquí). El stock por color
// vive en groupColors[].stock; el producto sigue siendo uno solo.
// { [groupId]: { id, name, kind:'valor'|'color', cat, e, orden, variants:[product...] } }
let productGroups    = {};
// Ítems del catálogo a renderizar: { type:'product'|'group', ... }
let catalogItems     = [];
// Entrega elegida: por ahora solo 'domicilio' (envío a domicilio).
// El stock mostrado es el unificado (productos.stock, sede Central) y no
// cambia según la entrega. Retiro en UDB/CDB y EXSAL quedan pausados.
const SUCURSAL_KEY   = 'pico_sucursal_v1';
let selectedSucursal = localStorage.getItem(SUCURSAL_KEY) || null;
// Predeterminado: envío a domicilio. UDB/CDB/EXSAL no operan como retiro por ahora.
if (!selectedSucursal || selectedSucursal === 'cdb' || selectedSucursal === 'udb' || selectedSucursal === 'exsal') {
  selectedSucursal = 'domicilio';
  try { localStorage.setItem(SUCURSAL_KEY, 'domicilio'); } catch (_) {}
}
let cart             = {};
let orders           = [];
// Busca un pedido entre los docs actualmente cargados (admin: ambas secciones; cliente: mis pedidos)
function findLoadedOrder(firestoreId) {
  return adminPaging.active.docs.find(o => o.firestoreId === firestoreId)
      || adminPaging.done.docs.find(o => o.firestoreId === firestoreId)
      || (myOrdersPaging.docs || []).find(o => o.firestoreId === firestoreId)
      || (orders || []).find(o => o.firestoreId === firestoreId)
      || (window._qrScanCache || []).find(o => o.firestoreId === firestoreId);
}
let adminUnsubscribe = null;
let currentCat       = 'Todos';
let currentSearch    = '';
let discountMode     = false; // preview admin: catálogo filtrado por descuentoPct
// false = nadie compra a precio de oferta (solo preview admin en UI).
// true  = descuentoPct del inventario aplica en carrito/checkout.
const PRODUCT_DISCOUNTS_LIVE = false;

// Descuentos: lista global (leída de Firestore) y descuentos asignados al usuario
let allDescuentos       = [];   // [{id, nombre, porcentaje}]
let userDiscountIds     = [];   // IDs de descuentos que tiene este usuario (cargados por uid)
// selectedDiscount: { source:'assigned'|'code'|'stamp', id, nombre, porcentaje, code? } | null
let selectedDiscount    = null;
let unsubDescuentos     = null;
let unsubUserDiscount   = null;
// Tarjeta de sellos activa del usuario logueado (listener por email)
let userStampCard       = null; // { code, nombre, sellos, rewardAvailable, ... } | null
let unsubStampCard      = null;
const STAMP_REWARD_PCT  = 40;
const STAMP_TARGET      = 8;
const STAMP_MIN_ORDER   = 1;    // $ mínimo de productos para ganar 1 sello

// Paginación / lazy render
const PAGE_SIZE            = 10;
let currentPage            = 1;
let currentFiltered        = [];

// ═══════════════════════════════════════════════════
//  CACHE ETERNO DE PRODUCTOS  (localStorage, sin expiración)
// ═══════════════════════════════════════════════════
// El catálogo completo se guarda en localStorage y sobrevive a cerrar la
// pestaña / el navegador. NO expira por tiempo. La frescura se mantiene con
// una sincronización incremental: al abrir, solo se releen de Firestore los
// productos cuyo 'updatedAt' es más nuevo que la última sync guardada.
const PROD_CACHE_KEY  = 'pico_prods_v2';        // {data:[...], syncTs:<ms>}
const PROD_SYNC_KEY   = 'pico_prods_sync_v2';   // último updatedAt sincronizado (ms)
// (Se conserva el nombre v1 antiguo solo para limpiarlo si existiera)
const PROD_CACHE_KEY_OLD = 'pico_prods_v1';

// Lee el caché de productos desde localStorage. Devuelve {data, syncTs} o null.
function readProdCache() {
  try {
    const raw = localStorage.getItem(PROD_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.data)) return null;
    return parsed;
  } catch (_) { return null; }
}

// Guarda el caché completo. syncTs = mayor updatedAt visto hasta ahora (ms).
function writeProdCache(data, syncTs) {
  try {
    localStorage.setItem(PROD_CACHE_KEY, JSON.stringify({ data, syncTs: syncTs || 0 }));
  } catch (_) {}
}

// Convierte un valor updatedAt (Timestamp de Firestore o número) a milisegundos.
function updatedAtToMs(v) {
  if (v == null) return 0;
  if (typeof v === 'number') return v;
  if (typeof v.toMillis === 'function') return v.toMillis();
  if (typeof v.seconds === 'number') return v.seconds * 1000;
  const t = new Date(v).getTime();
  return isNaN(t) ? 0 : t;
}

// ═══════════════════════════════════════════════════
//  STOCK UNIFICADO · sede Central
//  Mismo contrato que PICOInventory (PR #27):
//    lectura  → solo productos.stock
//    escritura → solo el campo "stock" (nunca stockCdb / stockExsal)
//    stats    → estadisticas/Central
//    ventas y facturas nuevas → sucursal "central"
//  La migración ya corrió; stockCdb/stockExsal se ignoran.
// ═══════════════════════════════════════════════════
const STOCK_FIELD = 'stock';
const STAT_DOC_CENTRAL = 'Central';
const VENTA_SUCURSAL_CENTRAL = 'central';

function readProductStock(data) {
  if (!data) return 0;
  if (data.stock === undefined || data.stock === null || data.stock === '') return 0;
  const n = Number(data.stock);
  return isNaN(n) ? 0 : n;
}

// delta < 0 descuenta; delta > 0 reintegra. Solo escribe "stock".
function stockWritePatch(delta, FieldValue) {
  const d = Number(delta);
  return {
    [STOCK_FIELD]: FieldValue.increment(isFinite(d) ? d : 0),
    updatedAt: Date.now()
  };
}

function freezeOrderNumber(v) {
  if (typeof v === 'number' && isFinite(v)) return v;
  if (typeof v === 'string' && String(v).trim() !== '') {
    const n = Number(v);
    if (isFinite(n)) return n;
  }
  return 0;
}

// Entrega que la tienda puede operar hoy.
// Retiro en CDB/UDB pausado → mismo flujo de domicilio.
// 'exsal' no se ofrece.
function operativeEntrega(suc) {
  if (suc === 'cdb' || suc === 'udb') return 'domicilio';
  if (suc === 'exsal') return null;
  return suc || null;
}

function currentEntrega() {
  let raw = null;
  try {
    if (typeof getSavedProfile === 'function') {
      const p = getSavedProfile();
      if (p && p.sucursal) raw = p.sucursal;
    }
  } catch (_) {}
  if (!raw && typeof selectedSucursal !== 'undefined') raw = selectedSucursal;
  return operativeEntrega(raw);
}

// Guarda la entrega operativa (cdb → domicilio). No persiste 'exsal'.
function persistOperativeEntrega(raw) {
  const op = operativeEntrega(raw);
  if (!op) return null;
  selectedSucursal = op;
  try { localStorage.setItem(SUCURSAL_KEY, op); } catch (_) {}
  if (typeof updateSucursalBadge === 'function') updateSucursalBadge();
  try {
    if (typeof currentUser !== 'undefined' && currentUser) {
      const key = 'el_profile_' + currentUser.uid;
      const pf = JSON.parse(localStorage.getItem(key) || '{}');
      if (pf.sucursal !== op) {
        pf.sucursal = op;
        localStorage.setItem(key, JSON.stringify(pf));
        if (typeof saveProfileToCloud === 'function') saveProfileToCloud({ sucursal: op });
      }
    }
  } catch (_) {}
  return op;
}

// Reintegro al cancelar: solo suma a "stock".
function stockRestoreUpdates(items) {
  const rows = [];
  const FV = firebase.firestore.FieldValue;
  for (const item of items || []) {
    if (!item || !item.id) continue;
    const qty = Number(item.qty) || 0;
    if (qty <= 0) continue;
    rows.push({ id: item.id, patch: stockWritePatch(qty, FV) });
  }
  return rows;
}

/**
 * Reintegra stock de un pedido. Si el producto tiene stock por color, suma
 * también en groupColors[].stock del color vendido. No clona el producto.
 */
async function restoreStockForOrderItems(items) {
  const byId = {};
  (items || []).forEach(item => {
    if (!item || !item.id) return;
    const qty = Number(item.qty) || 0;
    if (qty <= 0) return;
    if (!byId[item.id]) byId[item.id] = [];
    byId[item.id].push(item);
  });
  const ids = Object.keys(byId);
  for (const id of ids) {
    const ref = db.collection('productos').doc(id);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return;
      const data = snap.data() || {};
      const lines = byId[id];
      const totalQty = lines.reduce((s, it) => s + (Number(it.qty) || 0), 0);
      const cols = Array.isArray(data.groupColors) ? data.groupColors.map(c => Object.assign({}, c)) : [];
      const usesColorStock = cols.some(c => c && c.stock !== undefined && c.stock !== null && c.stock !== '' && isFinite(Number(c.stock)));
      const patch = {
        stock: firebase.firestore.FieldValue.increment(totalQty),
        updatedAt: Date.now()
      };
      if (usesColorStock) {
        lines.forEach(it => {
          const colorId = it.colorId ? String(it.colorId) : '';
          if (!colorId) return;
          const idx = cols.findIndex((c, i) => {
            if (!c) return false;
            const cid = (c.id != null && String(c.id).trim())
              ? String(c.id).trim()
              : ('c' + i + '_' + String(c.label || c.color || '').toLowerCase().replace(/\s+/g, '-'));
            return cid === colorId;
          });
          if (idx < 0) return;
          const cur = Number(cols[idx].stock);
          cols[idx].stock = Math.max(0, (isFinite(cur) ? cur : 0) + (Number(it.qty) || 0));
        });
        patch.groupColors = cols;
      }
      tx.update(ref, patch);
    });
  }
}
