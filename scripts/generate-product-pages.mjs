#!/usr/bin/env node
/**
 * Genera /p/{slug}/index.html + sitemap.xml desde Firestore (lectura pública).
 * Las páginas son la misma SPA del catálogo con meta SEO del producto.
 * Stock/precio en vivo siguen viniendo de Firestore en el cliente.
 * El link de cada producto es su campo "slug" si existe (fijo aunque se
 * renombre); si no, nombre + prefijo del id.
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

function slugifyProductName(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72) || 'producto';
}

// Mismo criterio que js/product-seo.js y functions/index.js: si el producto
// tiene "slug" guardado se usa ese, para que renombrarlo no cambie el link.
function storedProductSlug(p) {
  const s = typeof p.slug === 'string' ? p.slug.trim() : '';
  if (!s || !/^[a-z0-9-]{1,80}--[A-Za-z0-9]{1,10}$/.test(s)) return '';
  return s.endsWith('--' + String(p.id).slice(0, 10)) ? s : '';
}

function productPublicSlug(p) {
  return storedProductSlug(p) || (slugifyProductName(p.name) + '--' + String(p.id).slice(0, 10));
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
      const slug = String(sval(f.slug) || '');
      docs.push({ id, name, desc, price, imageUrl, slug });
    }
    token = data.nextPageToken || null;
    if (!token) break;
  }
  return docs;
}

function absImg(url) {
  if (!url) return `${SITE}/og-image.png`;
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
      ? `  <p><img src="${esc(absImg(product.imageUrl))}" alt="${esc(product.name)}" width="480" height="320" style="max-width:100%;height:auto;border-radius:12px"></p>\n`
      : '') +
    (product.desc
      ? `  <p style="line-height:1.5;color:#333">${esc(product.desc.slice(0, 800))}</p>\n`
      : '') +
    `  <p><a href="${esc(url)}">Ver en la tienda PICO</a></p>\n` +
    `</article>\n`;

  out = out.replace('<body data-page="catalog">', `<body data-page="catalog">${boot}`);
  return out;
}

function writeSitemap(entries) {
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    { loc: `${SITE}/`, priority: '1.0' },
    ...entries.map(e => ({ loc: e.url, priority: '0.8' }))
  ];
  const body = urls.map(u =>
    `  <url>\n    <loc>${esc(u.loc)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
  ).join('\n');
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    body +
    `\n</urlset>\n`;
  fs.writeFileSync(SITEMAP_PATH, xml);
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

  writeSitemap(entries);
  console.log(`Generadas ${entries.length} páginas en /p/ y sitemap.xml`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
