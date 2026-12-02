// ════════════════════════════════════════════════════════════════
// PICO · Firebase + estado global de la app
// ════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════
//  FIREBASE INIT
// ═══════════════════════════════════════════════════
const firebaseConfig = {
  apiKey: "AIzaSyBrcUAuy-X43Rq8i_RJ7VUy97siQ90_gqQ",
  authDomain: "pico-6c040.firebaseapp.com",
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
// Color nuevo: un solo producto con `groupColors` (no entra aquí).
// { [groupId]: { id, name, kind:'valor'|'color', cat, e, orden, variants:[product...] } }
let productGroups    = {};
// Ítems del catálogo a renderizar: { type:'product'|'group', ... }
let catalogItems     = [];
// Entrega elegida: 'domicilio' | 'udb' (retiro en Universidad Don Bosco).
// El stock mostrado es el unificado (productos.stock, sede Central) y no
// cambia según la entrega. 'cdb' y 'exsal' ya no operan como retiro.
const SUCURSAL_KEY   = 'pico_sucursal_v1';
let selectedSucursal = localStorage.getItem(SUCURSAL_KEY) || null;
// CDB físico aún no abre: un retiro guardado como 'cdb' pasa al flujo de domicilio.
// EXSAL no se ofrece: se limpia para volver a pedir la entrega.
if (selectedSucursal === 'cdb') {
  selectedSucursal = 'domicilio';
  try { localStorage.setItem(SUCURSAL_KEY, 'domicilio'); } catch (_) {}
} else if (selectedSucursal === 'exsal') {
  selectedSucursal = null;
  try { localStorage.removeItem(SUCURSAL_KEY); } catch (_) {}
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
//    lectura  → productos.stock, y si aún no migró: stock ?? stockCdb ?? 0
//    escritura → solo el campo "stock" (nunca stockCdb / stockExsal)
//    stats    → estadisticas/Central
//    ventas y facturas nuevas → sucursal "central"
//  No borra campos ni documentos legacy. La migración la hace el inventario.
// ═══════════════════════════════════════════════════
const STOCK_FIELD = 'stock';
const STAT_DOC_CENTRAL = 'Central';
const VENTA_SUCURSAL_CENTRAL = 'central';

function readProductStock(data) {
  if (!data) return 0;
  if (data.stock !== undefined && data.stock !== null && data.stock !== '') {
    const n = Number(data.stock);
    if (!isNaN(n)) return n;
  }
  const legacy = Number(data.stockCdb);
  return isNaN(legacy) ? 0 : legacy;
}

function productHasUnifiedStock(data) {
  return !!(data && typeof data.stock === 'number' && isFinite(data.stock));
}

// delta < 0 descuenta; delta > 0 reintegra.
// Si "stock" ya es numérico, FieldValue.increment (atómico).
// Si el doc aún no migró, materializa "stock" = lectura(fallback) + delta
// sin tocar stockCdb/stockExsal. Un increment sobre un campo ausente lo
// crearía desde 0 y la migración del inventario conservaría ese valor.
function stockWritePatch(data, delta, FieldValue) {
  const patch = { updatedAt: Date.now() };
  const d = Number(delta);
  const deltaN = isFinite(d) ? d : 0;
  if (productHasUnifiedStock(data)) {
    patch[STOCK_FIELD] = FieldValue.increment(deltaN);
  } else {
    patch[STOCK_FIELD] = readProductStock(data) + deltaN;
  }
  return patch;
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
// 'cdb' (retiro en Colegio Don Bosco) → mismo flujo de domicilio.
// 'exsal' no se ofrece.
// 'udb' sigue siendo retiro, sin envío, y descuenta stock/stats de Central.
function operativeEntrega(suc) {
  if (suc === 'cdb') return 'domicilio';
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

// Lecturas previas al batch de cancelación. Escritura solo en "stock".
async function readStockRestoreUpdates(items) {
  const rows = [];
  const FV = firebase.firestore.FieldValue;
  for (const item of items || []) {
    if (!item || !item.id) continue;
    const qty = Number(item.qty) || 0;
    if (qty <= 0) continue;
    const snap = await db.collection('productos').doc(item.id).get();
    if (!snap.exists) continue;
    rows.push({
      id: item.id,
      patch: stockWritePatch(snap.data() || {}, qty, FV)
    });
  }
  return rows;
}
