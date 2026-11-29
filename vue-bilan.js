// Écran Bilan : dépenses, coût par port, dormants, parfums. Graphiques en SVG faits main.
import * as db from './db.js';
import { h, icone, vignette, etatVide } from './ui.js';
import { LIBELLES, euros, dateFr, pourcent, pluriel } from './format.js';
import * as C from './calculs.js';
import { remplacementArticle, ouvrirFicheArticle } from './vue-garde-robe.js';
import { ouvrirFicheParfum } from './vue-parfums.js';

const SVG = 'http://www.w3.org/2000/svg';
function s(tag, attrs = {}, ...enfants) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  for (const e of enfants) el.append(e instanceof Node ? e : document.createTextNode(String(e)));
  return el;
}

const exclus = (n, quoi = 'article') => (n ? h('p', { class: 'exclus' }, `${pluriel(n, quoi)} exclu${n > 1 ? 's' : ''} faute de prix ou de date connus.`) : null);

// Barres verticales des 12 derniers mois ; toucher une barre affiche son montant
function graphiqueMois(mois) {
  const L = 340, H = 170, bas = 150, haut = 18;
  const max = Math.max(1, ...mois.map((m) => m.total));
  const pas = L / mois.length;
  const largeur = Math.min(18, pas - 6);
  const legende = h('p', { class: 'aide', 'aria-live': 'polite', style: { minHeight: '20px', margin: '4px 0 0' } }, 'Touche une barre pour voir le montant.');
  const svg = s('svg', { viewBox: `0 0 ${L} ${H}`, class: 'graphique', role: 'img', 'aria-label': 'Dépenses par mois sur 12 mois' });
  svg.append(s('line', { x1: 0, x2: L, y1: bas + 0.5, y2: bas + 0.5, stroke: 'currentColor', 'stroke-opacity': '.25' }));
  const iMax = mois.reduce((im, m, i) => (m.total > mois[im].total ? i : im), 0);
  mois.forEach((m, i) => {
    const x = i * pas + (pas - largeur) / 2;
    const hBarre = m.total > 0 ? Math.max(4, ((bas - haut) * m.total) / max) : 0;
    const g = s('g', { tabindex: '0', role: 'button', 'aria-label': `${m.libelle} : ${euros(m.total)}` });
    // Zone de toucher plus large que la barre
    g.append(s('rect', { x: i * pas, y: 0, width: pas, height: H, fill: 'transparent' }));
    if (hBarre) {
      const r = Math.min(4, largeur / 2, hBarre);
      const y = bas - hBarre;
      g.append(s('path', { d: `M${x},${bas} V${y + r} Q${x},${y} ${x + r},${y} H${x + largeur - r} Q${x + largeur},${y} ${x + largeur},${y + r} V${bas} Z`, fill: 'currentColor' }));
    }
    g.append(s('text', { x: i * pas + pas / 2, y: H - 4, 'text-anchor': 'middle' }, m.libelle.replace('.', '')));
    if (i === iMax && m.total > 0) g.append(s('text', { x: i * pas + pas / 2, y: bas - hBarre - 5, 'text-anchor': 'middle', class: 'valeur-barre' }, Math.round(m.total) + ' €'));
    const montrer = () => { legende.textContent = `${m.libelle} ${m.cle.slice(0, 4)} : ${euros(m.total)}${m.parfums ? ' (dont parfums ' + euros(m.parfums) + ')' : ''}`; };
    g.addEventListener('click', montrer);
    g.addEventListener('focus', montrer);
    svg.append(g);
  });
  // Vue tableau pour l'accessibilité
  const tableau = h('details', {}, h('summary', { class: 'bouton lien' }, 'Voir en tableau'),
    h('ul', { class: 'liste' }, mois.map((m) => h('li', {}, h('div', { class: 'ligne-liste' }, h('span', { class: 'texte' }, `${m.libelle} ${m.cle.slice(0, 4)}`), h('span', { class: 'valeur' }, euros(m.total)))))));
  return h('div', {}, svg, legende, tableau);
}

function barresHorizontales(lignes, libelle) {
  const max = Math.max(1, ...lignes.map((l) => l.total));
  return h('div', {}, lignes.map((l) => h('div', { class: 'barre-h' },
    h('span', {}, libelle(l)),
    h('span', { class: 'piste', 'aria-hidden': 'true' }, h('span', { style: { width: (100 * l.total) / max + '%' } })),
    h('span', { class: 'montant' }, euros(l.total)))));
}

function ligneArticle(a, valeur) {
  return h('li', {}, h('button', { type: 'button', class: 'ligne-liste', onclick: () => ouvrirFicheArticle(a.id) },
    vignette(a.photoId, { alt: a.nom, remplacement: remplacementArticle(a) }),
    h('span', { class: 'texte' }, h('strong', {}, a.nom), h('small', {}, LIBELLES.categorie[a.categorie])),
    h('span', { class: 'valeur' }, valeur)));
}

export async function afficher(conteneur) {
  const { articles, parfums, journal, reglages } = await db.toutCharger();
  const aujourdhui = C.aujourdhuiISO();
  const annee = aujourdhui.slice(0, 4);

  conteneur.append(h('header', { class: 'entete' }, h('h1', {}, 'Bilan'),
    h('a', { class: 'bouton-icone', href: '#/reglages', 'aria-label': 'Réglages et sauvegarde', title: 'Réglages' }, icone('reglages'))));

  // Rappel de sauvegarde (plus de 30 jours)
  const aDesDonnees = articles.length + parfums.length > 0;
  const dernier = reglages.derniereSauvegarde;
  if (aDesDonnees && (!dernier || C.joursEntre(dernier, aujourdhui) > 30)) {
    conteneur.append(h('a', { class: 'encart attention', href: '#/reglages', style: { display: 'block', textDecoration: 'none' } },
      h('strong', {}, 'Pense à sauvegarder'),
      dernier ? `Dernière sauvegarde le ${dateFr(dernier)}. ` : 'Tu n\'as encore jamais exporté de sauvegarde. ',
      'Touche ici pour l\'exporter vers iCloud Drive.'));
  }

  if (!aDesDonnees) {
    conteneur.append(etatVide('Rien à analyser pour l\'instant', 'Ajoute des vêtements et des parfums avec leur prix : tes dépenses et tes coûts par port apparaîtront ici.',
      h('a', { class: 'bouton principal', href: '#/importer' }, 'Importer une facture')));
    return;
  }

  // Dépenses
  const an = C.depensesAnnee(articles, parfums, annee);
  const mois = C.depensesParMois(articles, parfums, aujourdhui);
  const cats = C.repartitionCategories(articles);
  const marques = C.topMarques(articles, parfums);
  conteneur.append(h('section', { class: 'section' }, h('h2', {}, 'Dépenses'),
    h('div', { class: 'chiffres' },
      h('div', { class: 'chiffre' }, h('strong', {}, euros(an.total)), h('span', {}, 'en ' + annee)),
      h('div', { class: 'chiffre' }, h('strong', {}, euros(an.vetements) + ' / ' + euros(an.parfums)), h('span', {}, 'vêtements / parfums'))),
    exclus(an.exclus),
    h('div', { class: 'carte' }, h('h3', {}, 'Par mois, sur 12 mois'), graphiqueMois(mois.mois), exclus(mois.exclus)),
    cats.lignes.length ? h('div', { class: 'carte' }, h('h3', {}, 'Vêtements par catégorie'), barresHorizontales(cats.lignes, (l) => LIBELLES.categorie[l.categorie] || l.categorie), exclus(cats.exclus)) : null,
    marques.lignes.length ? h('div', { class: 'carte' }, h('h3', {}, 'Top 5 des marques'), barresHorizontales(marques.lignes, (l) => l.marque), exclus(marques.exclus, 'article sans prix ou marque, ')) : null));

  // Coût par port
  const r = C.rentabilite(articles, journal);
  const jamais = C.jamaisPortes(articles, journal);
  conteneur.append(h('section', { class: 'section' }, h('h2', {}, 'Coût par port'),
    r.meilleurs.length ? h('div', { class: 'carte' }, h('h3', {}, 'Les plus rentabilisées'),
      h('ul', { class: 'liste' }, r.meilleurs.map((c) => ligneArticle(c.article, euros(c.valeur) + ' · ' + pluriel(c.ports, 'port'))))) : h('p', { class: 'aide' }, 'Note tes tenues dans le journal pour voir le coût par port.'),
    r.moins.length ? h('div', { class: 'carte' }, h('h3', {}, 'Les moins rentabilisées'),
      h('ul', { class: 'liste' }, r.moins.map((c) => ligneArticle(c.article, c.jamaisPorte ? 'jamais porté · ' + euros(c.valeur) : euros(c.valeur) + ' / port'))), exclus(r.exclus)) : null,
    h('div', { class: 'carte' }, h('h3', {}, `Jamais portés (${jamais.liste.length})`),
      jamais.liste.length ? [h('p', {}, 'Prix cumulé : ', h('strong', {}, euros(jamais.total))),
        h('ul', { class: 'liste' }, jamais.liste.slice(0, 30).map((a) => ligneArticle(a, a.prix != null ? euros(a.prix) : 'prix inconnu'))),
        exclus(jamais.exclus)] : h('p', { class: 'aide' }, 'Tout a été porté au moins une fois. Bravo !'))));

  // Dormants
  const dormants = C.articlesDormants(articles, journal, reglages, aujourdhui);
  const parfumsDormants = C.parfumsDormants(parfums, journal, aujourdhui);
  conteneur.append(h('section', { class: 'section' }, h('h2', {}, 'Dormants'),
    h('div', { class: 'carte' }, h('h3', {}, `Vêtements non portés depuis ${reglages.joursDormant} jours`),
      dormants.length ? h('ul', { class: 'liste' }, dormants.map((a) => { const d = C.dernierPort(a.id, journal); return ligneArticle(a, d ? dateFr(d) : 'jamais'); })) : h('p', { class: 'aide' }, 'Aucun.')),
    h('div', { class: 'carte' }, h('h3', {}, 'Parfums non portés depuis 60 jours'),
      parfumsDormants.length ? h('ul', { class: 'liste' }, parfumsDormants.map((p) => ligneParfum(p, C.dernierPort(p.id, journal, 'parfumId') ? dateFr(C.dernierPort(p.id, journal, 'parfumId')) : 'jamais'))) : h('p', { class: 'aide' }, 'Aucun.'))));

  // Parfums
  if (parfums.length) {
    const sansCout = parfums.filter((p) => C.coutParSpray(p, reglages) === null).length;
    const sous = C.parfumsSousSeuil(parfums, journal, reglages);
    conteneur.append(h('section', { class: 'section' }, h('h2', {}, 'Parfums'),
      h('div', { class: 'carte' }, h('h3', {}, 'Coût par spray'),
        h('ul', { class: 'liste' }, parfums.map((p) => ligneParfum(p, C.coutParSpray(p, reglages) === null ? '—' : euros(C.coutParSpray(p, reglages)) + ' · ' + pourcent(C.niveauEstime(p, journal, reglages))))),
        sansCout ? h('p', { class: 'exclus' }, `${pluriel(sansCout, 'parfum')} sans prix ou contenance : coût non calculé.`) : null),
      h('div', { class: 'carte' }, h('h3', {}, `Sous le seuil d'alerte (${reglages.seuilAlerteParfum} %)`),
        sous.length ? h('ul', { class: 'liste' }, sous.map((p) => ligneParfum(p, pourcent(C.niveauEstime(p, journal, reglages))))) : h('p', { class: 'aide' }, 'Aucun flacon presque vide.'))));
  }
}

function ligneParfum(p, valeur) {
  return h('li', {}, h('button', { type: 'button', class: 'ligne-liste', onclick: () => ouvrirFicheParfum(p.id) },
    vignette(p.photoId, { alt: p.nom }),
    h('span', { class: 'texte' }, h('strong', {}, p.nom), h('small', {}, p.marque || '')),
    h('span', { class: 'valeur' }, valeur)));
}
