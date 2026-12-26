#!/usr/bin/env node
/**
 * Genera /p/{slug}/index.html + sitemap.xml desde Firestore (lectura pública).
 * Las páginas son la misma SPA del catálogo con meta SEO del producto.
 * Stock/precio en vivo siguen viniendo de Firestore en el cliente.
 *
 * Uso: node scripts/generate-product-pages.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PROJECT = process.env.PICO_FIRESTORE_PROJECT || 'pico-6c040';
const SITE = 'https://picosv.com';
const OUT_DIR = path.join(ROOT, 'p');
const INDEX_PATH = path.join(ROOT, 'index.html');
const SITEMAP_PATH = path.join(ROOT, 'sitemap.xml');
const CATALOG_JSONLD_BEGIN = '<!-- PICO_CATALOG_JSONLD_BEGIN -->';
const CATALOG_JSONLD_END = '<!-- PICO_CATALOG_JSONLD_END -->';

function slugifyProductName(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72) || 'producto';
}

function productPublicSlug(p) {
  return slugifyProductName(p.name) + '--' + String(p.id).slice(0, 10);
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sval(f) {
  if (!f) return '';
  if (f.stringValue != null) return f.stringValue;
  if (f.integerValue != null) return Number(f.integerValue);
  if (f.doubleValue != null) return Number(f.doubleValue);
  if (f.booleanValue != null) return !!f.booleanValue;
  return '';
}

async function fetchAllProducts() {
  const base = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/productos`;
  const docs = [];
  let token = null;
  for (;;) {
    const url = base + '?pageSize=300' + (token ? `&pageToken=${encodeURIComponent(token)}` : '');
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Firestore HTTP ${res.status}: ${await res.text()}`);
    const data = await res.json();
    for (const doc of data.documents || []) {
      const id = doc.name.split('/').pop();
      const f = doc.fields || {};
      if (f.eliminado && f.eliminado.booleanValue === true) continue;
      const name = String(sval(f.name) || 'Producto');
      const desc = String(sval(f.desc) || '');
      const price = Number(sval(f.price) || 0);
      let imageUrl = String(sval(f.imageUrl) || '');
      docs.push({ id, name, desc, price, imageUrl });
    }
    token = data.nextPageToken || null;
    if (!token) break;
  }
  return docs;
}

function isHolidayOrDecorativeAsset(url) {
  const s = String(url || '').toLowerCase();
  if (!s) return true;
  return /\/imagenes\/holiday\//.test(s)
    || /logo-christmas\.png/.test(s)
    || /logo-discount\.png/.test(s);
}

function absImg(url) {
  if (!url || isHolidayOrDecorativeAsset(url)) return `${SITE}/og-image.png`;
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith('/')) return SITE + url;
  return SITE + '/' + url;
}

function patchHead(html, product, slug) {
  const url = `${SITE}/p/${slug}/`;
  const title = `${product.name} · PICO Electrónica`;
  const desc = (product.desc && product.desc.trim())
    ? product.desc.trim().slice(0, 160)
    : `Compra ${product.name} en PICO Electrónica, El Salvador. Retiro en sucursal o envío a domicilio.`;
  const img = absImg(product.imageUrl);
  const price = Number.isFinite(product.price) ? product.price : 0;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: desc,
    image: [img],
    sku: product.id,
    brand: { '@type': 'Brand', name: 'PICO Electrónica' },
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: 'USD',
      price: price.toFixed(2),
      availability: 'https://schema.org/InStock',
      seller: { '@type': 'Organization', name: 'PICO Electrónica' }
    }
  };

  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(title)}</title>`);
  out = out.replace(
    /<meta name="description" content="[^"]*">/i,
    `<meta name="description" content="${esc(desc)}">`
  );
  out = out.replace(
    /<link rel="canonical" href="[^"]*">/i,
    `<link rel="canonical" href="${esc(url)}">`
  );
  out = out.replace(
    /<meta property="og:type" content="[^"]*">/i,
    `<meta property="og:type" content="product">`
  );
  out = out.replace(
    /<meta property="og:title" content="[^"]*">/i,
    `<meta property="og:title" content="${esc(title)}">`
  );
  out = out.replace(
    /<meta property="og:description" content="[^"]*">/i,
    `<meta property="og:description" content="${esc(desc)}">`
  );
  out = out.replace(
    /<meta property="og:url" content="[^"]*">/i,
    `<meta property="og:url" content="${esc(url)}">`
  );
  out = out.replace(
    /<meta property="og:image" content="[^"]*">/i,
    `<meta property="og:image" content="${esc(img)}">`
  );
  // Las medidas 1200x630 de index.html son de og-image.png, no de la foto del producto.
  out = out.replace(/\n?<meta property="og:image:(width|height)" content="[^"]*">/gi, '');
  out = out.replace(
    /<meta name="twitter:title" content="[^"]*">/i,
    `<meta name="twitter:title" content="${esc(title)}">`
  );
  out = out.replace(
    /<meta name="twitter:description" content="[^"]*">/i,
    `<meta name="twitter:description" content="${esc(desc)}">`
  );
  out = out.replace(
    /<meta name="twitter:image" content="[^"]*">/i,
    `<meta name="twitter:image" content="${esc(img)}">`
  );

  // Sustituir JSON-LD de tienda por Product (+ mantener Store abreviado)
  const ldBlock =
    `<script type="application/ld+json">\n${JSON.stringify(jsonLd, null, 2)}\n</script>`;
  out = out.replace(
    /<script type="application\/ld\+json">[\s\S]*?<\/script>/i,
    ldBlock
  );

  const boot =
    `\n<script>window.__PICO_OPEN_PRODUCT__=${JSON.stringify(slug)};</script>\n` +
    `<article id="seoProductBoot" class="seo-product-boot" style="max-width:720px;margin:24px auto;padding:0 16px;font-family:system-ui,sans-serif">\n` +
    `  <h1 style="font-size:1.4rem;margin:0 0 8px">${esc(product.name)}</h1>\n` +
    `  <p style="margin:0 0 12px;color:#444">$${price.toFixed(2)} USD · PICO Electrónica · El Salvador</p>\n` +
    (product.imageUrl
      ? `  <p><img src="${esc(absImg(product.imageUrl))}" alt="${esc(product.name)}" width="900" height="1200" style="max-width:100%;height:auto;border-radius:12px"></p>\n`
      : '') +
    (product.desc
      ? `  <p style="line-height:1.5;color:#333">${esc(product.desc.slice(0, 800))}</p>\n`
      : '') +
    `  <p><a href="${esc(url)}">Ver en la tienda PICO</a></p>\n` +
    `</article>\n`;

  out = out.replace('<body data-page="catalog">', `<body data-page="catalog">${boot}`);
  return out;
}

const RESISTOR_PATH = '/codigo-de-colores-de-resistencias/';
const RESISTOR_URL = `${SITE}${RESISTOR_PATH}`;
const RESISTOR_TITLE = 'Código de colores de resistencias · PICO Electrónica';
const RESISTOR_DESC = 'Calcula el valor de una resistencia por sus bandas de color, o escribe el valor para ver los colores. 4, 5 y 6 bandas. Herramienta gratuita de PICO Electrónica.';

function patchResistorHead(html) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'Código de colores de resistencias',
    description: RESISTOR_DESC,
    url: RESISTOR_URL,
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Any',
    inLanguage: 'es',
    isAccessibleForFree: true,
    publisher: { '@type': 'Organization', name: 'PICO Electrónica', url: SITE }
  };
  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(RESISTOR_TITLE)}</title>`);
  out = out.replace(
    /<meta name="description" content="[^"]*">/i,
    `<meta name="description" content="${esc(RESISTOR_DESC)}">`
  );
  out = out.replace(
    /<link rel="canonical" href="[^"]*">/i,
    `<link rel="canonical" href="${esc(RESISTOR_URL)}">`
  );
  out = out.replace(
    /<meta property="og:title" content="[^"]*">/i,
    `<meta property="og:title" content="${esc(RESISTOR_TITLE)}">`
  );
  out = out.replace(
    /<meta property="og:description" content="[^"]*">/i,
    `<meta property="og:description" content="${esc(RESISTOR_DESC)}">`
  );
  out = out.replace(
    /<meta property="og:url" content="[^"]*">/i,
    `<meta property="og:url" content="${esc(RESISTOR_URL)}">`
  );
  out = out.replace(
    /<meta name="twitter:title" content="[^"]*">/i,
    `<meta name="twitter:title" content="${esc(RESISTOR_TITLE)}">`
  );
  out = out.replace(
    /<meta name="twitter:description" content="[^"]*">/i,
    `<meta name="twitter:description" content="${esc(RESISTOR_DESC)}">`
  );
  const ldBlock = `<script type="application/ld+json">\n${JSON.stringify(jsonLd, null, 2)}\n</script>`;
  out = out.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/i, ldBlock);
  const boot =
    `\n<article id="seoResistorBoot" class="seo-product-boot" style="max-width:720px;margin:24px auto;padding:0 16px;font-family:system-ui,sans-serif">\n` +
    `  <h1 style="font-size:1.4rem;margin:0 0 8px">Código de colores de resistencias</h1>\n` +
    `  <p style="line-height:1.5;color:#333">${esc(RESISTOR_DESC)}</p>\n` +
    `  <p><a href="${esc(RESISTOR_URL)}">Abrir el código de colores de resistencias</a></p>\n` +
    `</article>\n`;
  out = out.replace('<body data-page="catalog">', `<body data-page="catalog" data-resistor-page="1">${boot}`);
  return out;
}

function writeResistorPage(template) {
  const dir = path.join(ROOT, 'codigo-de-colores-de-resistencias');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), patchResistorHead(template));
}

const REPAIR_PATH = '/reparacion-de-electrodomesticos/';
const REPAIR_URL = `${SITE}${REPAIR_PATH}`;
const REPAIR_TITLE = 'Reparación de electrodomésticos · PICO Electrónica';
const REPAIR_DESC = 'PICO repara electrodomésticos y equipos electrónicos. Llegamos a donde estés en El Salvador. Escríbenos por WhatsApp.';

function patchRepairHead(html) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: 'Reparación de electrodomésticos y equipos electrónicos',
    description: REPAIR_DESC,
    url: REPAIR_URL,
    provider: { '@type': 'Organization', name: 'PICO Electrónica', url: SITE },
    areaServed: { '@type': 'Country', name: 'El Salvador' },
    serviceType: 'Reparación de electrodomésticos y equipos electrónicos'
  };
  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(REPAIR_TITLE)}</title>`);
  out = out.replace(
    /<meta name="description" content="[^"]*">/i,
    `<meta name="description" content="${esc(REPAIR_DESC)}">`
  );
  out = out.replace(
    /<meta name="robots" content="[^"]*">/i,
    `<meta name="robots" content="index, follow">`
  );
  out = out.replace(
    /<link rel="canonical" href="[^"]*">/i,
    `<link rel="canonical" href="${esc(REPAIR_URL)}">`
  );
  out = out.replace(
    /<meta property="og:title" content="[^"]*">/i,
    `<meta property="og:title" content="${esc(REPAIR_TITLE)}">`
  );
  out = out.replace(
    /<meta property="og:description" content="[^"]*">/i,
    `<meta property="og:description" content="${esc(REPAIR_DESC)}">`
  );
  out = out.replace(
    /<meta property="og:url" content="[^"]*">/i,
    `<meta property="og:url" content="${esc(REPAIR_URL)}">`
  );
  out = out.replace(
    /<meta name="twitter:title" content="[^"]*">/i,
    `<meta name="twitter:title" content="${esc(REPAIR_TITLE)}">`
  );
  out = out.replace(
    /<meta name="twitter:description" content="[^"]*">/i,
    `<meta name="twitter:description" content="${esc(REPAIR_DESC)}">`
  );
  const ldBlock = `<script type="application/ld+json">\n${JSON.stringify(jsonLd, null, 2)}\n</script>`;
  out = out.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/i, ldBlock);
  const boot =
    `\n<article id="seoRepairBoot" class="seo-product-boot" style="max-width:720px;margin:24px auto;padding:0 16px;font-family:system-ui,sans-serif">\n` +
    `  <h1 style="font-size:1.4rem;margin:0 0 8px">Reparación de electrodomésticos y equipos electrónicos</h1>\n` +
    `  <p style="line-height:1.5;color:#333">${esc(REPAIR_DESC)}</p>\n` +
    `  <p style="line-height:1.5;color:#333">Servicio express de reparación a domicilio en El Salvador. Atendemos electrodomésticos y equipos electrónicos y coordinamos cada visita por WhatsApp.</p>\n` +
    `  <h2 style="font-size:1.1rem;margin:16px 0 6px">Reparación de electrodomésticos y equipos electrónicos</h2>\n` +
    `  <p style="line-height:1.5;color:#333">Si un electrodoméstico o un equipo electrónico deja de funcionar, PICO se encarga de la reparación. El servicio cubre ambos tipos de equipo, con atención directa y un solo canal para empezar: el chat de WhatsApp.</p>\n` +
    `  <h2 style="font-size:1.1rem;margin:16px 0 6px">Servicio express a domicilio</h2>\n` +
    `  <p style="line-height:1.5;color:#333">Llegamos a donde estés. La reparación se coordina para atenderte en el lugar donde está el equipo, en El Salvador, sin que tengas que llevarlo a otro lado.</p>\n` +
    `  <h2 style="font-size:1.1rem;margin:16px 0 6px">Cómo pedir el servicio</h2>\n` +
    `  <p style="line-height:1.5;color:#333">Escríbenos por WhatsApp al 7774 3979. Cuéntanos qué equipo es, indícanos dónde estás y coordinamos la visita por ese mismo chat.</p>\n` +
    `  <h2 style="font-size:1.1rem;margin:16px 0 6px">Un solo contacto</h2>\n` +
    `  <p style="line-height:1.5;color:#333">Para pedir información o coordinar la reparación, usa el WhatsApp de PICO: 7774 3979. Ahí se acuerda la visita y se da seguimiento al servicio.</p>\n` +
    `  <p><a href="https://wa.me/50377743979">Más información por WhatsApp</a></p>\n` +
    `</article>\n`;
  out = out.replace('<body data-page="catalog">', `<body data-page="catalog" data-repair-page="1">${boot}`);
  return out;
}

function writeRepairPage(template) {
  const dir = path.join(ROOT, 'reparacion-de-electrodomesticos');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), patchRepairHead(template));
}

function writeSitemap(entries) {
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    { loc: `${SITE}/`, priority: '1.0', changefreq: 'daily' },
    { loc: RESISTOR_URL, priority: '0.7', changefreq: 'weekly' },
    { loc: REPAIR_URL, priority: '0.7', changefreq: 'weekly' },
    ...entries.map(e => ({ loc: e.url, priority: '0.8', changefreq: 'daily' }))
  ];
  const body = urls.map(u =>
    `  <url>\n    <loc>${esc(u.loc)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${u.changefreq || 'daily'}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
  ).join('\n');
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    body +
    `\n</urlset>\n`;
  fs.writeFileSync(SITEMAP_PATH, xml);
}

/** JSON-LD ItemList en el home: invisible para personas, útil para Google/IA. */
function patchHomeCatalogJsonLd(entries) {
  let html = fs.readFileSync(INDEX_PATH, 'utf8');
  const sorted = [...entries].sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''), 'es', { sensitivity: 'base' })
  );
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Catálogo de productos PICO Electrónica',
    description: 'Componentes electrónicos disponibles en PICO Electrónica, El Salvador',
    numberOfItems: sorted.length,
    itemListElement: sorted.map((e, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: e.name,
      url: e.url
    }))
  };
  const block =
    `${CATALOG_JSONLD_BEGIN}\n` +
    `<script type="application/ld+json">\n${JSON.stringify(jsonLd, null, 2)}\n</script>\n` +
    `${CATALOG_JSONLD_END}`;

  if (html.includes(CATALOG_JSONLD_BEGIN) && html.includes(CATALOG_JSONLD_END)) {
    html = html.replace(
      new RegExp(`${CATALOG_JSONLD_BEGIN}[\\s\\S]*?${CATALOG_JSONLD_END}`),
      block
    );
  } else {
    html = html.replace(
      '</script>\n\n<link rel="preconnect"',
      `</script>\n\n${block}\n\n<link rel="preconnect"`
    );
  }

  // Quitar enlace viejo a /productos/ si quedó de una versión anterior.
  html = html.replace(
    /\n?<a class="sr-only" href="\/productos\/">Índice de productos PICO Electrónica<\/a>/g,
    ''
  );

  fs.writeFileSync(INDEX_PATH, html);
}

function rmDirRecursive(dir) {
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) rmDirRecursive(p);
    else fs.unlinkSync(p);
  }
  fs.rmdirSync(dir);
}

async function main() {
  const template = fs.readFileSync(INDEX_PATH, 'utf8');
  if (!template.includes('/js/product-seo.js')) {
    throw new Error('index.html no incluye product-seo.js; abortando');
  }

  console.log('Leyendo productos de Firestore…');
  const products = await fetchAllProducts();
  console.log(`Productos: ${products.length}`);

  // Limpiar páginas viejas (slugs que ya no existen)
  if (fs.existsSync(OUT_DIR)) {
    for (const ent of fs.readdirSync(OUT_DIR, { withFileTypes: true })) {
      if (ent.isDirectory()) rmDirRecursive(path.join(OUT_DIR, ent.name));
    }
  } else {
    fs.mkdirSync(OUT_DIR, { recursive: true });
  }

  const entries = [];
  for (const product of products) {
    const slug = productPublicSlug(product);
    const dir = path.join(OUT_DIR, slug);
    fs.mkdirSync(dir, { recursive: true });
    const html = patchHead(template, product, slug);
    fs.writeFileSync(path.join(dir, 'index.html'), html);
    entries.push({ slug, url: `${SITE}/p/${slug}/`, name: product.name });
  }

  writeResistorPage(template);
  writeRepairPage(template);
  writeSitemap(entries);
  patchHomeCatalogJsonLd(entries);
  console.log(`Generadas ${entries.length} páginas en /p/, la calculadora pública, la página de reparación y sitemap.xml`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
