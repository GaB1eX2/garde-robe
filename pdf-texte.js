// Extraction du texte des factures PDF avec pdf.js (copié dans le dépôt, build legacy).
import { reconstruireLignes } from './parser.js';

let pdfjs = null;

async function charger() {
  if (pdfjs) return pdfjs;
  pdfjs = await import('./pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('./pdf.worker.min.mjs', import.meta.url).href;
  return pdfjs;
}

async function ouvrirDocument(buffer) {
  const lib = await charger();
  // Copie : pdf.js transfère le buffer au worker
  return lib.getDocument({ data: new Uint8Array(buffer.slice(0)), isEvalSupported: false, disableFontFace: true, useSystemFonts: false }).promise;
}

// Renvoie { texte, pages, vide } ; vide = PDF scanné sans texte
export async function extraireTextePdf(buffer) {
  const doc = await ouvrirDocument(buffer);
  const morceaux = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const contenu = await page.getTextContent();
    const items = contenu.items
      .filter((it) => typeof it.str === 'string')
      .map((it) => ({ str: it.str, x: it.transform[4], y: it.transform[5], largeur: it.width, hauteur: Math.abs(it.height || it.transform[3]) }));
    morceaux.push(reconstruireLignes(items).join('\n'));
    page.cleanup();
  }
  const texte = morceaux.join('\n');
  const pages = doc.numPages;
  await doc.destroy();
  return { texte, pages, vide: texte.replace(/\s/g, '').length < 20 };
}

// Rend les pages en images (pour l'OCR d'un PDF scanné)
export async function pagesEnImages(buffer, largeur = 1500, maxPages = 3) {
  const doc = await ouvrirDocument(buffer);
  const blobs = [];
  for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
    const page = await doc.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: largeur / base.width });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    blobs.push(await new Promise((ok) => canvas.toBlob(ok, 'image/png')));
    canvas.width = 0;
    page.cleanup();
  }
  await doc.destroy();
  return blobs;
}
