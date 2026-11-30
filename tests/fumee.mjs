// Test de fumée dans un navigateur (Playwright), à la taille d'un iPhone XR.
// Usage : node tests/fumee.mjs [dossier-captures]
// Sert le dépôt sous /garde-robe/ (comme GitHub Pages) sur un port local, le temps du test.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

// Playwright est installé globalement : require le trouve depuis n'importe quel dossier
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright');

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const captures = process.argv[2] || null;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.gz': 'application/gzip' };

const serveur = http.createServer(async (req, res) => {
  const chemin = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!chemin.startsWith('/garde-robe/')) { res.writeHead(404); res.end(); return; }
  let fichier = chemin.slice('/garde-robe/'.length) || 'index.html';
  if (fichier.includes('..') || fichier.includes('/')) { res.writeHead(404); res.end(); return; }
  try {
    const contenu = await readFile(join(racine, fichier));
    res.writeHead(200, { 'Content-Type': TYPES[extname(fichier)] || 'application/octet-stream' });
    res.end(contenu);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
const base = `http://localhost:${serveur.address().port}/garde-robe/`;

// WebKit si disponible, sinon Chromium
let navigateur;
let nom = 'webkit';
try { navigateur = await webkit.launch(); } catch { nom = 'chromium'; navigateur = await chromium.launch(); }
const appareil = { ...devices['iPhone XR'] };
if (nom === 'chromium') { delete appareil.defaultBrowserType; appareil.deviceScaleFactor = 1; }
const contexte = await navigateur.newContext({ ...appareil, locale: 'fr-FR' });
const page = await contexte.newPage();
const erreurs = [];
page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
page.on('pageerror', (e) => erreurs.push(e.message));

const etapes = [];
const etape = async (titre, f) => {
  try { await f(); etapes.push('ok  ' + titre); } catch (e) { etapes.push('ÉCHEC ' + titre + ' : ' + e.message.split('\n')[0]); }
  if (captures) await page.screenshot({ path: join(captures, String(etapes.length).padStart(2, '0') + '.png') }).catch(() => {});
};

await etape('ouverture', async () => {
  await page.goto(base);
  await page.waitForSelector('.vue');
  await page.evaluate(() => navigator.serviceWorker.ready);
  // Masque l'invitation à installer (le test tourne dans le navigateur)
  await page.click('.bandeau [aria-label=Masquer]');
});
await etape('import CSV des vêtements (fichier)', async () => {
  await page.goto(base + '#/importer');
  const [choix] = await Promise.all([page.waitForEvent('filechooser'), page.click('text=Importer le fichier CSV >> nth=0')]);
  await choix.setFiles(join(racine, 'tests/csv/vetements.csv'));
  await page.waitForSelector('text=Lignes refusées');
  await page.click('.panneau-pied .bouton');
  await page.waitForFunction(() => document.querySelectorAll('.vue-garde-robe .tuile').length === 4);
});
await etape('photo ajoutée dans la fiche, conservée au rechargement', async () => {
  await page.click('.tuile');
  await page.setInputFiles('.panneau input[type=file]', join(racine, 'icon-512.png'));
  await page.waitForSelector('.photo-apercu img');
  await page.waitForTimeout(300);
  await page.click('.panneau-pied .bouton');
  await page.waitForTimeout(400);
  await page.reload();
  await page.waitForSelector('.tuile img[src^="blob:"]');
});
await etape('réimport collé : rien ne change, photo gardée', async () => {
  await page.goto(base + '#/importer');
  await page.click('text=Coller depuis le Sheet >> nth=0');
  await page.fill('.panneau textarea', await readFile(join(racine, 'tests/csv/vetements-colle.tsv'), 'utf8'));
  await page.click('text=Vérifier');
  await page.waitForSelector('text=Rien à importer');
  await page.click('.panneau [aria-label=Fermer]');
  await page.goto(base + '#/garde-robe');
  await page.waitForSelector('.tuile img[src^="blob:"]');
});
await etape('parfums CSV, tenue et port', async () => {
  await page.goto(base + '#/importer');
  const [choix] = await Promise.all([page.waitForEvent('filechooser'), page.click('text=Importer le fichier CSV >> nth=1')]);
  await choix.setFiles(join(racine, 'tests/csv/parfums.csv'));
  await page.click('.panneau-pied .bouton');
  await page.waitForSelector('.vue-parfums .tuile');
  await page.goto(base + '#/composer');
  await page.waitForSelector('.compositeur');
  await page.selectOption('.compositeur select', 'P001');
  await page.click('text=Je la porte aujourd\'hui');
  await page.waitForSelector('.panneau-pied >> text=Enregistrer');
  await page.click('.panneau-pied >> text=Enregistrer');
  await page.waitForTimeout(500);
  await page.goto(base + '#/parfums');
  const detail = await page.textContent('.vue-parfums .tuile .detail');
  if (!/79,7\s%/.test(detail)) throw new Error('niveau inattendu : ' + detail);
});
await etape('import des tenues collées (vignette générée)', async () => {
  await page.goto(base + '#/importer');
  await page.click('text=Coller depuis le Sheet >> nth=2');
  await page.fill('.panneau textarea', 'id\tnom\thaut\tbas\tparfum\tfavori\nT001\tBureau\tV001\tV002\tP001\toui');
  await page.click('text=Vérifier');
  await page.click('.panneau-pied .bouton');
  await page.waitForSelector('.vue-tenues .tuile img[src^="blob:"]');
});
await etape('tenue du jour : proposée, portée, chemise au sale, lessive', async () => {
  // Repart d'une journée sans port
  await page.evaluate(async () => {
    const db = await import('./db.js');
    const { aujourdhuiISO } = await import('./calculs.js');
    for (const j of await db.tous('journal')) if (j.date === aujourdhuiISO()) await db.supprimer('journal', j.id);
  });
  await page.goto(base + '#/tenues');
  await page.reload();
  // Le seul pantalon des données de test est « au sale » : lessive d'abord
  await page.click('text=Lessive faite');
  await page.click('.panneau-pied >> text=Tout est propre');
  await page.waitForSelector('.carte-du-jour >> text=Je la porte');
  await page.click('.carte-du-jour >> text=Je la porte');
  await page.waitForSelector('.carte-du-jour >> text=Aujourd\'hui ✓');
  const statut = await page.evaluate(async () => (await (await import('./db.js')).lire('articles', 'V001')).statut);
  if (statut !== 'au-sale') throw new Error('chemise V001 (1 port avant lavage) : ' + statut);
  await page.click('text=Lessive faite');
  await page.click('.panneau-pied >> text=Tout est propre');
  await page.waitForTimeout(500);
  const apres = await page.evaluate(async () => (await (await import('./db.js')).lire('articles', 'V001')));
  if (apres.statut !== 'propre' || !apres.laveLe) throw new Error('lessive non appliquée');
});
await etape('météo (Open-Meteo simulé) : ville, prévision affichée, position arrondie', async () => {
  const envoyees = [];
  await contexte.route(/open-meteo\.com/, (route) => {
    const url = route.request().url();
    envoyees.push(url);
    const corps = url.includes('geocoding')
      ? { results: [{ name: 'Lyon', admin1: 'Auvergne-Rhône-Alpes', country: 'France', latitude: 45.75801, longitude: 4.83566 }] }
      : { daily: { time: ['2026-11-30'], temperature_2m_max: [7], temperature_2m_min: [2], precipitation_probability_max: [80], weather_code: [61] } };
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(corps) });
  });
  await page.goto(base + '#/reglages');
  await page.fill('[aria-label=Ville]', 'Lyon');
  await page.click('text=Chercher');
  await page.click('text=Lyon, Auvergne-Rhône-Alpes, France');
  await page.goto(base + '#/tenues');
  await page.reload();
  await page.waitForSelector('.ligne-meteo >> text=Pluie · 2° / 7°');
  const prevision = envoyees.find((u) => u.includes('forecast'));
  if (!/latitude=45\.8&longitude=4\.8&/.test(prevision)) throw new Error('position non arrondie : ' + prevision);
  await contexte.unroute(/open-meteo\.com/);
});
await etape('écrans tenues, journal, bilan, réglages', async () => {
  for (const r of ['tenues', 'journal', 'bilan', 'reglages']) {
    await page.goto(base + '#/' + r);
    await page.waitForSelector('.vue-' + r);
  }
});
await etape('export, tout effacer, import : rien de perdu', async () => {
  const compter = () => page.evaluate(async () => {
    const db = await import('./db.js');
    const r = {};
    for (const t of ['articles', 'parfums', 'tenues', 'journal', 'factures', 'photos']) r[t] = (await db.tous(t)).length;
    return r;
  });
  const avant = await compter();
  await page.goto(base + '#/reglages');
  const [telechargement] = await Promise.all([page.waitForEvent('download'), page.click('text=Exporter une sauvegarde')]);
  const chemin = await telechargement.path();
  await page.click('text=Tout effacer');
  await page.fill('.panneau input', 'EFFACER');
  await page.click('.panneau-pied >> text=Tout effacer');
  await page.waitForSelector('.vue-accueil');
  await page.goto(base + '#/reglages');
  const [choix] = await Promise.all([page.waitForEvent('filechooser'), page.click('text=Importer une sauvegarde')]);
  await choix.setFiles(chemin);
  await page.click('text=Tout remplacer');
  await page.click('.panneau-pied >> text=Continuer');
  await page.click('.panneau-pied >> text=Remplacer définitivement');
  await page.waitForSelector('.vue-garde-robe .tuile');
  const apres = await compter();
  if (JSON.stringify(avant) !== JSON.stringify(apres)) throw new Error(JSON.stringify({ avant, apres }));
});
await etape('hors ligne : rechargement', async () => {
  await contexte.setOffline(true);
  await page.goto(base + '#/garde-robe');
  await page.reload();
  await page.waitForSelector('.tuile .nom');
  await contexte.setOffline(false);
});

console.log(`Navigateur : ${nom}`);
console.log(etapes.join('\n'));
console.log(erreurs.length ? 'Erreurs console :\n' + erreurs.join('\n') : 'Aucune erreur dans la console');
await navigateur.close();
serveur.close();
process.exit(etapes.some((e) => e.startsWith('ÉCHEC')) || erreurs.length ? 1 : 0);
