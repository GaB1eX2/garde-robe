// OCR sur l'appareil avec Tesseract.js, chargé seulement à la première utilisation.
// Les fichiers du moteur sont dans le dépôt ; le service worker les garde ensuite en cache.
import { chargerImage } from './images.js';

let promesseWorker = null;
let rapporteur = null;

const url = (f) => new URL('./' + f, import.meta.url).href;

// Détection du SIMD WebAssembly (même test que wasm-feature-detect)
function simdDisponible() {
  try {
    return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
  } catch (e) { return false; }
}

function chargerScript(src) {
  return new Promise((ok, ko) => {
    if (window.Tesseract) { ok(); return; }
    const s = document.createElement('script');
    s.src = src;
    s.onload = ok;
    s.onerror = () => ko(new Error('Impossible de télécharger le moteur de lecture. Vérifie ta connexion (nécessaire la première fois).'));
    document.head.append(s);
  });
}

async function obtenirWorker() {
  if (promesseWorker) return promesseWorker;
  promesseWorker = (async () => {
    await chargerScript(url('tesseract.min.js'));
    const coeur = simdDisponible() ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js';
    return window.Tesseract.createWorker(['fra', 'eng'], 1, {
      workerPath: url('tesseract-worker.min.js'),
      corePath: url(coeur),
      langPath: new URL('./', import.meta.url).href.replace(/\/$/, ''),
      workerBlobURL: false,
      logger: (m) => { if (rapporteur) rapporteur(m); },
    });
  })();
  promesseWorker.catch(() => { promesseWorker = null; });
  return promesseWorker;
}

// Prépare l'image : niveaux de gris, contraste renforcé, largeur cible
async function preparer(blob, { largeur = 1500, contraste = true, agrandir = 1 } = {}) {
  const img = await chargerImage(blob);
  const l0 = img.naturalWidth;
  const h0 = img.naturalHeight;
  const cible = agrandir !== 1 ? Math.min(2200, l0 * agrandir) : largeur;
  const echelle = cible / l0;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(l0 * echelle);
  canvas.height = Math.round(h0 * echelle);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const donnees = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = donnees.data;
  let min = 255;
  let max = 0;
  for (let i = 0; i < d.length; i += 4) {
    const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    d[i] = g;
    if (g < min) min = g;
    if (g > max) max = g;
  }
  const etendue = Math.max(1, max - min);
  for (let i = 0; i < d.length; i += 4) {
    let g = d[i];
    if (contraste) g = ((g - min) / etendue) * 255;
    d[i] = d[i + 1] = d[i + 2] = g;
  }
  ctx.putImageData(donnees, 0, 0);
  return canvas;
}

// Lit le texte d'une image. mode : 'ticket' (photo de ticket) ou 'capture' (capture d'écran nette)
export async function lireImage(blob, { mode = 'ticket', onProgress } = {}) {
  rapporteur = (m) => {
    if (!onProgress) return;
    if (m.status === 'recognizing text') onProgress({ etape: 'lecture', progression: m.progress });
    else onProgress({ etape: 'chargement', progression: m.progress || 0, statut: m.status });
  };
  try {
    const worker = await obtenirWorker();
    const canvas = mode === 'capture' ? await preparer(blob, { agrandir: 1.5, contraste: false }) : await preparer(blob, { largeur: 1500 });
    const { data } = await worker.recognize(canvas);
    canvas.width = 0;
    return data.text || '';
  } finally {
    rapporteur = null;
  }
}

export async function arreterOCR() {
  if (!promesseWorker) return;
  try { (await promesseWorker).terminate(); } catch (e) { /* déjà arrêté */ }
  promesseWorker = null;
}
