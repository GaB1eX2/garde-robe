// Écran Importer : garde-robe et parfums depuis un CSV (export d'un Google Sheet) ou des cellules collées.
import * as db from './db.js';
import { h, ouvrirPanneau, toast, erreur, choisirFichier, partagerFichier, rafraichir } from './ui.js';
import { preparerImportVetements, preparerImportParfums, preparerImportTenues, modeleCSV, COLONNES_VETEMENTS, COLONNES_PARFUMS, COLONNES_TENUES } from './csv.js';
import { composerVignette, oublierPhoto } from './images.js';
import { dateFr, pluriel } from './format.js';

const TYPES = {
  vetements: { titre: 'Vêtements', store: 'articles', colonnes: COLONNES_VETEMENTS, preparer: preparerImportVetements, modele: 'modele-vetements.csv', route: '#/garde-robe', reglage: 'dernierImportVetements' },
  parfums: { titre: 'Parfums', store: 'parfums', colonnes: COLONNES_PARFUMS, preparer: preparerImportParfums, modele: 'modele-parfums.csv', route: '#/parfums', reglage: 'dernierImportParfums' },
  tenues: { titre: 'Tenues', store: 'tenues', colonnes: COLONNES_TENUES, preparer: preparerImportTenues, modele: 'modele-tenues.csv', route: '#/tenues', reglage: 'dernierImportTenues', aide: 'À importer après les vêtements et les parfums : les tenues désignent les pièces par leur id.' },
};

export async function afficher(conteneur) {
  const r = await db.reglages();
  const bloc = (cle) => {
    const t = TYPES[cle];
    return h('section', { class: 'carte' },
      h('h3', {}, t.titre),
      h('p', { class: 'aide' }, (t.aide ? t.aide + ' ' : '') + (r[t.reglage] ? 'Dernier import le ' + dateFr(r[t.reglage]) + '.' : 'Jamais importé.')),
      h('div', { class: 'pile-boutons' },
        h('button', { type: 'button', class: 'bouton principal', onclick: () => depuisFichier(cle) }, 'Importer le fichier CSV'),
        h('button', { type: 'button', class: 'bouton secondaire', onclick: () => depuisCollage(cle) }, 'Coller depuis le Sheet'),
        h('button', { type: 'button', class: 'bouton lien', onclick: () => partagerFichier(t.modele, modeleCSV(t.colonnes), 'text/csv') }, 'Télécharger le modèle')));
  };
  conteneur.append(
    h('header', { class: 'entete' }, h('h1', {}, 'Importer')),
    h('p', { class: 'aide' }, 'Ta garde-robe et tes parfums viennent de ton Google Sheet : un onglet par fichier, la première ligne contient les noms des colonnes du modèle.'),
    bloc('vetements'),
    bloc('parfums'),
    bloc('tenues'),
    h('div', { class: 'encart' }, h('strong', {}, 'Réimporter sans risque'),
      'Chaque ligne est reconnue par sa colonne « id » : un nouvel id crée une fiche, un id connu la met à jour. Une cellule vide ne change rien. Les photos, le journal et les tenues sont conservés. Une ligne retirée du Sheet n\'est pas supprimée de l\'app.'),
    h('details', { class: 'carte' }, h('summary', { class: 'bouton lien' }, 'Comment obtenir le fichier CSV ?'),
      h('ol', { class: 'aide' },
        h('li', {}, 'Depuis Safari (version ordinateur du site) : Fichier › Télécharger › Valeurs séparées par des virgules (.csv), puis « Importer le fichier CSV ».'),
        h('li', {}, 'Plus simple sur iPhone : dans l\'app Google Sheets, sélectionne tout l\'onglet (en-têtes compris), Copier, puis « Coller depuis le Sheet ».'))));
}

async function depuisFichier(cle) {
  const [fichier] = await choisirFichier({ accept: '.csv,text/csv,text/plain,text/tab-separated-values' });
  if (!fichier) return;
  try { analyser(cle, await fichier.text()); } catch (e) { erreur(e); }
}

function depuisCollage(cle) {
  const zone = h('textarea', { rows: 12, placeholder: 'Colle ici les cellules copiées (avec la ligne des en-têtes)…', 'aria-label': 'Cellules collées', autocapitalize: 'off', spellcheck: false });
  const p = ouvrirPanneau({
    titre: 'Coller — ' + TYPES[cle].titre,
    plein: true,
    contenu: [h('p', { class: 'aide' }, 'Dans Google Sheets, sélectionne les colonnes de l\'onglet, ligne des en-têtes comprise, touche Copier, puis colle ici.'), zone],
    pied: [h('button', { type: 'button', class: 'bouton principal', onclick: () => {
      if (!zone.value.trim()) { toast('Colle d\'abord les cellules.'); return; }
      p.fermer();
      analyser(cle, zone.value);
    } }, 'Vérifier')],
  });
}

async function analyser(cle, texte) {
  const t = TYPES[cle];
  const existants = await db.tous(t.store);
  const references = cle === 'tenues' ? { articles: await db.tous('articles'), parfums: await db.tous('parfums') } : undefined;
  const res = t.preparer(texte, existants, references);
  if (res.erreur) { toast(res.erreur, 6000); return; }
  const liste = (titre, elements, classe) => (elements.length ? h('div', { class: 'carte' }, h('h3', {}, titre),
    h('ul', { class: 'aide ' + (classe || '') }, elements.slice(0, 50).map((e) => h('li', {}, typeof e === 'string' ? e : `Ligne ${e.ligne} : ${e.message}`)),
      elements.length > 50 ? h('li', {}, `… et ${elements.length - 50} autres`) : null)) : null);
  const total = res.aEcrire.length;
  const p = ouvrirPanneau({
    titre: 'Vérifier l\'import — ' + t.titre,
    plein: true,
    contenu: [
      h('div', { class: 'chiffres' },
        h('div', { class: 'chiffre' }, h('strong', {}, String(res.nouveaux)), h('span', {}, 'nouvelles fiches')),
        h('div', { class: 'chiffre' }, h('strong', {}, String(res.misAJour)), h('span', {}, 'mises à jour')),
        h('div', { class: 'chiffre' }, h('strong', {}, String(res.inchanges)), h('span', {}, 'inchangées')),
        h('div', { class: 'chiffre' }, h('strong', {}, String(res.erreurs.length)), h('span', {}, 'lignes refusées'))),
      liste('Lignes refusées', res.erreurs),
      liste('À vérifier', res.avertissements),
      res.colonnesInconnues.length ? liste('Colonnes ignorées', [res.colonnesInconnues.join(', ') + ' (absentes du modèle)']) : null,
      liste('Fiches importées', res.aEcrire.map((x) => `${x.id} — ${x.marque ? x.marque + ' ' : ''}${x.nom}`)),
    ],
    pied: [h('button', { type: 'button', class: 'bouton principal', disabled: !total, onclick: async () => {
      try {
        if (total) await db.ecrireLot(res.aEcrire.map((objet) => ({ store: t.store, objet })));
        if (total && cle === 'tenues') await vignettesTenues(res.aEcrire, references.articles);
        await db.majReglages({ [t.reglage]: new Date().toISOString().slice(0, 10) });
        p.fermer();
        toast(pluriel(total, 'fiche importée', 'fiches importées'));
        if (location.hash === t.route) rafraichir(); else location.hash = t.route;
      } catch (e) { erreur(e); }
    } }, total ? `Importer ${pluriel(total, 'fiche')}` : 'Rien à importer')],
  });
}

// Image composée de chaque tenue importée (comme dans le compositeur)
async function vignettesTenues(tenues, articles) {
  const parId = new Map(articles.map((a) => [a.id, a]));
  const fond = getComputedStyle(document.documentElement).getPropertyValue('--vignette').trim() || '#F2F2F7';
  for (const tenue of tenues) {
    const p = tenue.pieces || {};
    const photo = await composerVignette({
      veste: parId.get(p.veste), haut: parId.get(p.haut), bas: parId.get(p.bas), chaussures: parId.get(p.chaussures),
      accessoires: (p.accessoires || []).map((id) => parId.get(id)).filter(Boolean),
    }, fond);
    const ops = [{ store: 'photos', objet: photo }];
    if (tenue.vignetteId) { ops.push({ store: 'photos', supprimer: tenue.vignetteId }); oublierPhoto(tenue.vignetteId); }
    const actuelle = await db.lire('tenues', tenue.id);
    ops.push({ store: 'tenues', objet: { ...actuelle, vignetteId: photo.id } });
    await db.ecrireLot(ops);
  }
}
