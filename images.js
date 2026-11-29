// Images : redimensionnement, compression, vignettes, couleur dominante, affichage.
import * as db from './db.js';
import { COULEURS_HEX } from './format.js';

const TAILLE_VIGNETTE = 300;
const TAILLE_GRANDE = 1000;

// Charge un Blob/File en image (respecte l'orientation EXIF dans Safari)
export function chargerImage(blob) {
  return new Promise((ok, ko) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error("Image illisible. Essaie un autre format (JPEG ou PNG).")); };
    img.src = url;
  });
}

export function redimensionner(source, max) {
  const l = source.naturalWidth || source.width;
  const h = source.naturalHeight || source.height;
  const echelle = Math.min(1, max / Math.max(l, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(l * echelle));
  canvas.height = Math.max(1, Math.round(h * echelle));
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// Vrai si l'image contient des pixels transparents (photo détourée)
function aTransparence(canvas) {
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  const pas = Math.max(4, Math.floor(data.length / 4 / 5000) * 4);
  for (let i = 3; i < data.length; i += pas) if (data[i] < 250) return true;
  return false;
}

function versBlob(canvas, type, qualite) {
  return new Promise((ok) => canvas.toBlob((b) => ok(b), type, qualite));
}

// JPEG pour les photos opaques ; WebP (si vraiment produit) ou PNG pour les détourées
async function encoder(canvas, transparent) {
  if (!transparent) {
    const b = await versBlob(canvas, 'image/jpeg', 0.8);
    return { blob: b, mime: 'image/jpeg' };
  }
  const webp = await versBlob(canvas, 'image/webp', 0.85);
  if (webp && webp.type === 'image/webp') return { blob: webp, mime: 'image/webp' };
  const png = await versBlob(canvas, 'image/png');
  return { blob: png, mime: 'image/png' };
}

// Crée l'enregistrement Photo (non sauvegardé) et propose une couleur
export async function creerPhoto(blob) {
  const img = await chargerImage(blob);
  const grand = redimensionner(img, TAILLE_GRANDE);
  const transparent = aTransparence(grand);
  const petit = redimensionner(grand, TAILLE_VIGNETTE);
  const g = await encoder(grand, transparent);
  const v = await encoder(petit, transparent);
  const photo = {
    id: db.nouvelId(),
    mime: g.mime,
    vignette: await v.blob.arrayBuffer(),
    grande: await g.blob.arrayBuffer(),
    largeur: grand.width,
    hauteur: grand.height,
  };
  return { photo, couleur: couleurDominante(petit) };
}

// ---------- Couleur dominante ----------

const PALETTE = {
  'noir': [29, 29, 31], 'blanc': [250, 250, 250], 'écru': [241, 234, 216], 'beige': [216, 195, 160], 'camel': [193, 154, 107],
  'marron': [111, 74, 47], 'gris': [142, 142, 147], 'bleu marine': [31, 42, 82], 'bleu': [47, 111, 214], 'bleu ciel': [156, 201, 240],
  'vert': [58, 143, 75], 'kaki': [124, 125, 74], 'bordeaux': [109, 26, 43], 'rouge': [210, 58, 50], 'rose': [242, 167, 189],
  'orange': [240, 138, 36], 'jaune': [242, 205, 58], 'violet': [123, 75, 180],
};

// Conversion RVB → Lab pour comparer les couleurs comme l'œil
function versLab([r, g, b]) {
  const lin = (c) => { c /= 255; return c > 0.04045 ? Math.pow((c + 0.055) / 1.055, 2.4) : c / 12.92; };
  const R = lin(r), G = lin(g), B = lin(b);
  let x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  let y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  let z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  x = f(x); y = f(y); z = f(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const PALETTE_LAB = Object.entries(PALETTE).map(([nom, rgb]) => [nom, versLab(rgb)]);

export function couleurProche(rgb) {
  const lab = versLab(rgb);
  let meilleur = null;
  for (const [nom, p] of PALETTE_LAB) {
    const d = (lab[0] - p[0]) ** 2 + (lab[1] - p[1]) ** 2 + (lab[2] - p[2]) ** 2;
    if (!meilleur || d < meilleur.d) meilleur = { nom, d };
  }
  return meilleur.nom;
}

// Ignore les pixels transparents et quasi blancs (fond), regroupe par cases et prend la plus remplie
export function couleurDominante(canvas) {
  const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  const cases = new Map();
  let comptes = 0;
  for (let i = 0; i < data.length; i += 8) {
    const a = data[i + 3];
    if (a < 128) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    if (r > 235 && g > 235 && b > 235) continue;
    const cle = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
    const c = cases.get(cle) || { n: 0, r: 0, g: 0, b: 0 };
    c.n++; c.r += r; c.g += g; c.b += b;
    cases.set(cle, c);
    comptes++;
  }
  if (!comptes) return 'blanc';
  let max = null;
  for (const c of cases.values()) if (!max || c.n > max.n) max = c;
  return couleurProche([max.r / max.n, max.g / max.n, max.b / max.n]);
}

// ---------- Affichage des photos ----------

const cacheUrls = new Map(); // cle → url
const MAX_URLS = 300;

export async function urlPhoto(photoId, taille = 'vignette') {
  if (!photoId) return null;
  const cle = photoId + ':' + taille;
  if (cacheUrls.has(cle)) return cacheUrls.get(cle);
  const p = await db.lire('photos', photoId);
  if (!p) return null;
  const buffer = taille === 'grande' && p.grande ? p.grande : p.vignette;
  const url = URL.createObjectURL(new Blob([buffer], { type: p.mime }));
  cacheUrls.set(cle, url);
  // Libère les plus anciennes
  if (cacheUrls.size > MAX_URLS) {
    const [ancienne] = cacheUrls.keys();
    URL.revokeObjectURL(cacheUrls.get(ancienne));
    cacheUrls.delete(ancienne);
  }
  return url;
}

export function oublierPhoto(photoId) {
  for (const t of ['vignette', 'grande']) {
    const cle = photoId + ':' + t;
    if (cacheUrls.has(cle)) { URL.revokeObjectURL(cacheUrls.get(cle)); cacheUrls.delete(cle); }
  }
}

export function oublierTout() {
  for (const url of cacheUrls.values()) URL.revokeObjectURL(url);
  cacheUrls.clear();
}

// Chargement paresseux : la photo n'est lue que quand l'image approche de l'écran
let observateur = null;
function observer() {
  if (observateur || !('IntersectionObserver' in window)) return observateur;
  observateur = new IntersectionObserver((entrees) => {
    for (const e of entrees) {
      if (!e.isIntersecting) continue;
      observateur.unobserve(e.target);
      remplir(e.target);
    }
  }, { rootMargin: '300px' });
  return observateur;
}

async function remplir(img) {
  const url = await urlPhoto(img.dataset.photo, img.dataset.taille || 'vignette');
  if (url) img.src = url;
}

export function imagePhoto(photoId, { taille = 'vignette', alt = '', classe = '' } = {}) {
  const img = document.createElement('img');
  img.alt = alt;
  img.className = classe;
  img.decoding = 'async';
  img.loading = 'lazy';
  img.dataset.photo = photoId;
  img.dataset.taille = taille;
  const o = observer();
  if (o && taille === 'vignette') o.observe(img);
  else remplir(img);
  return img;
}

// ---------- Vignette composée d'une tenue ----------

async function imageDepuisPhoto(photoId) {
  if (!photoId) return null;
  const p = await db.lire('photos', photoId);
  if (!p) return null;
  try { return await chargerImage(new Blob([p.vignette], { type: p.mime })); } catch (e) { return null; }
}

// Sans photo : une pastille de la couleur de l'article et son nom
function dessinerRemplacement(ctx, article, x, y, l, h) {
  ctx.save();
  const c = COULEURS_HEX[(article.couleurs || [])[0]];
  const r = Math.min(l, h) * 0.28;
  ctx.fillStyle = c && c.startsWith('#') ? c : '#9a9aa0';
  ctx.strokeStyle = 'rgba(128,128,128,.5)';
  ctx.beginPath();
  ctx.arc(x + l / 2, y + h / 2 - 12, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#5b5b60';
  ctx.font = '600 34px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  const nom = article.nom.length > 22 ? article.nom.slice(0, 21) + '…' : article.nom;
  ctx.fillText(nom, x + l / 2, Math.min(y + h - 8, y + h / 2 + r + 26), l - 10);
  ctx.restore();
}

function dessinerContenu(ctx, img, x, y, l, h, article) {
  if (!img) { if (article) dessinerRemplacement(ctx, article, x, y, l, h); return; }
  const e = Math.min(l / img.naturalWidth, h / img.naturalHeight);
  const w = img.naturalWidth * e;
  const hh = img.naturalHeight * e;
  ctx.drawImage(img, x + (l - w) / 2, y + (h - hh) / 2, w, hh);
}

// pieces : { veste, haut, bas, chaussures, accessoires[] } → articles ; renvoie une Photo
export async function composerVignette(pieces, fond = '#F2F2F7') {
  const T = 600;
  const canvas = document.createElement('canvas');
  canvas.width = T;
  canvas.height = T;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = fond;
  ctx.fillRect(0, 0, T, T);
  const img = async (a) => (a ? imageDepuisPhoto(a.photoId) : null);
  const [veste, haut, bas, chaussures] = await Promise.all([img(pieces.veste), img(pieces.haut), img(pieces.bas), img(pieces.chaussures)]);
  const acc = await Promise.all((pieces.accessoires || []).slice(0, 3).map(img));
  const colonne = (pieces.accessoires || []).length ? 440 : T;
  // Haut (et veste à côté)
  if (pieces.veste && pieces.haut) {
    dessinerContenu(ctx, veste, 10, 10, colonne / 2 - 15, 250, pieces.veste);
    dessinerContenu(ctx, haut, colonne / 2 + 5, 10, colonne / 2 - 15, 250, pieces.haut);
  } else dessinerContenu(ctx, veste || haut, 10, 10, colonne - 20, 250, pieces.veste || pieces.haut);
  dessinerContenu(ctx, bas, 10, 265, colonne - 20, 210, pieces.bas);
  dessinerContenu(ctx, chaussures, 10, 480, colonne - 20, 110, pieces.chaussures);
  (pieces.accessoires || []).slice(0, 3).forEach((a, i) => dessinerContenu(ctx, acc[i], colonne, 20 + i * 190, T - colonne - 10, 170, a));
  const blob = await versBlob(canvas, 'image/jpeg', 0.8);
  return {
    id: db.nouvelId(),
    mime: 'image/jpeg',
    vignette: await blob.arrayBuffer(),
    largeur: T,
    hauteur: T,
  };
}
