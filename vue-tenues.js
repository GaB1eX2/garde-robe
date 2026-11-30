// Écran Tenues : liste, filtres, tri, détail d'une tenue.
import * as db from './db.js';
import { h, vider, icone, ouvrirPanneau, confirmer, toast, puces, vignette, etatVide, rafraichir } from './ui.js';
import { LIBELLES, pluriel } from './format.js';
import { aujourdhuiISO } from './calculs.js';
import { remplacementArticle } from './vue-garde-robe.js';
import { ouvrirEditeurPort, enregistrerPort } from './vue-journal.js';
import { proposerTenue, disponibilite, inadaptee } from './suggestion.js';
import { chargerPrevision, conditions, resumeMeteo } from './meteo.js';
import { spraysParPort } from './calculs.js';
import { oublierPhoto } from './images.js';

const etat = { saison: null, occasion: null, tri: 'date' };

export async function afficher(conteneur) {
  const [tenues, journal, articles, parfums] = await Promise.all([db.tous('tenues'), db.tous('journal'), db.tous('articles'), db.tous('parfums')]);
  const ports = (id) => journal.filter((j) => j.tenueId === id).length;
  const parfumParId = new Map(parfums.map((p) => [p.id, p]));

  conteneur.append(h('header', { class: 'entete' },
    h('h1', {}, 'Tenues'),
    h('a', { class: 'bouton-icone', href: '#/journal', 'aria-label': 'Journal', title: 'Journal' }, icone('calendrier')),
    h('a', { class: 'bouton-icone rond', href: '#/composer', 'aria-label': 'Composer une tenue', title: 'Composer une tenue' }, icone('plus'))));

  conteneur.append(await carteDuJour({ tenues, journal, articles, parfums }));

  if (!tenues.length) {
    conteneur.append(etatVide('Aucune tenue',
      articles.length ? 'Compose ta première tenue : choisis un haut, un bas, des chaussures, et un parfum si tu veux.' : 'Ajoute d\'abord des vêtements dans ta garde-robe, puis compose tes tenues ici.',
      h('a', { class: 'bouton principal', href: articles.length ? '#/composer' : '#/garde-robe' }, articles.length ? 'Composer une tenue' : 'Aller à la garde-robe')));
    return;
  }

  const grille = h('div', { class: 'grille-tenues' });
  const pSaison = puces(Object.entries(LIBELLES.saison), etat.saison, { multiple: false, onChange: (v) => { etat.saison = v; dessiner(); } });
  const pOccasion = puces(Object.entries(LIBELLES.occasion), etat.occasion, { multiple: false, onChange: (v) => { etat.occasion = v; dessiner(); } });
  const pTri = puces([['date', 'Récentes'], ['ports', 'Plus portées']], etat.tri, { multiple: false, onChange: (v) => { etat.tri = v || 'date'; pTri.definir(etat.tri); dessiner(); } });
  conteneur.append(
    h('div', { class: 'puces' }, ...pTri.element.childNodes, h('span', { class: 'puces-sep' }), ...pSaison.element.childNodes),
    pOccasion.element,
    grille);

  function dessiner() {
    vider(grille);
    const liste = tenues
      .filter((t) => (!etat.saison || (t.saisons || []).includes(etat.saison)) && (!etat.occasion || (t.occasions || []).includes(etat.occasion)))
      .sort((a, b) => (etat.tri === 'ports' ? ports(b.id) - ports(a.id) : 0) || Number(!!b.favori) - Number(!!a.favori) || (b.modifieLe || '').localeCompare(a.modifieLe || ''));
    if (!liste.length) grille.append(h('p', { class: 'aide', style: { gridColumn: '1 / -1' } }, 'Aucune tenue ne correspond à ces filtres.'));
    for (const t of liste) {
      const parfum = parfumParId.get(t.parfumId);
      const v = vignette(t.vignetteId, { alt: t.nom });
      if (t.favori) v.append(h('span', { class: 'favori', 'aria-label': 'Favori' }, icone('coeur', 16)));
      grille.append(h('button', { type: 'button', class: 'tuile', onclick: () => ouvrirTenue(t, { articles, parfum, ports: ports(t.id) }) },
        v, h('span', { class: 'nom' }, t.nom),
        h('span', { class: 'detail' }, [parfum ? parfum.nom : null, pluriel(ports(t.id), 'port')].filter(Boolean).join(' · '))));
    }
  }
  dessiner();
}

function ouvrirTenue(t, { articles, parfum, ports }) {
  const parId = new Map(articles.map((a) => [a.id, a]));
  const p = t.pieces || {};
  const pieces = [p.veste, p.haut, p.bas, p.chaussures, p.chaussettes, ...(p.accessoires || [])].map((id) => parId.get(id)).filter(Boolean);
  const panneau = ouvrirPanneau({
    titre: t.nom,
    plein: true,
    contenu: [
      vignette(t.vignetteId, { alt: t.nom }),
      h('div', { class: 'chiffres' },
        h('div', { class: 'chiffre' }, h('strong', {}, String(ports)), h('span', {}, 'ports')),
        h('div', { class: 'chiffre' }, h('strong', {}, parfum ? parfum.nom : '—'), h('span', {}, 'parfum'))),
      h('ul', { class: 'liste' }, pieces.map((a) => h('li', {}, h('div', { class: 'ligne-liste' },
        vignette(a.photoId, { alt: a.nom, remplacement: remplacementArticle(a) }),
        h('span', { class: 'texte' }, h('strong', {}, a.nom), h('small', {}, LIBELLES.categorie[a.categorie] + (a.statut !== 'propre' ? ' · ' + LIBELLES.statut[a.statut] : ''))))))),
      h('div', { class: 'ligne-boutons', style: { marginTop: '12px' } },
        h('button', { type: 'button', class: 'bouton secondaire', onclick: async () => {
          await db.ecrire('tenues', { ...t, favori: !t.favori });
          panneau.fermer();
          toast(t.favori ? 'Retirée des favoris' : 'Ajoutée aux favoris');
          rafraichir();
        } }, t.favori ? 'Retirer des favoris' : 'Favori'),
        h('a', { class: 'bouton secondaire', href: '#/composer/' + encodeURIComponent(t.id) }, 'Modifier')),
      h('button', { type: 'button', class: 'bouton danger plein', style: { marginTop: '10px' }, onclick: async () => {
        const ok = await confirmer({ titre: 'Supprimer cette tenue ?', message: 'Les vêtements restent dans ta garde-robe et les ports passés restent dans le journal.', bouton: 'Supprimer', danger: true });
        if (!ok) return;
        const ops = [{ store: 'tenues', supprimer: t.id }];
        if (t.vignetteId) { ops.push({ store: 'photos', supprimer: t.vignetteId }); oublierPhoto(t.vignetteId); }
        await db.ecrireLot(ops);
        panneau.fermer();
        toast('Tenue supprimée');
        rafraichir();
      } }, 'Supprimer'),
    ],
    pied: [h('button', { type: 'button', class: 'bouton principal', onclick: () => {
      ouvrirEditeurPort({ date: aujourdhuiISO(), tenueId: t.id, articleIds: pieces.map((a) => a.id), parfumId: t.parfumId });
    } }, 'Je la porte aujourd\'hui')],
  });
}


// ---------- Aujourd'hui : tenue proposée automatiquement ----------

const EMPL = ['veste', 'haut', 'bas', 'chaussures', 'chaussettes'];
const idsDe = (pieces) => [...EMPL.map((e) => pieces[e]).filter(Boolean), ...(pieces.accessoires || [])];

async function carteDuJour({ tenues, journal, articles, parfums }) {
  const reglages = await db.reglages();
  const aujourdhui = aujourdhuiISO();
  const parId = new Map(articles.map((a) => [a.id, a]));
  const parfumParId = new Map(parfums.map((p) => [p.id, p]));
  const carte = h('section', { class: 'carte carte-du-jour' });
  // append tolérant (ignore null), comme le conteneur des vues
  carte.append = (...e) => Element.prototype.append.apply(carte, e.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  const sales = articles.filter((a) => a.statut === 'au-sale');
  const lessive = sales.length ? h('div', { class: 'ligne-lessive' },
    h('span', { class: 'aide' }, `${pluriel(sales.length, 'pièce')} au sale`),
    h('button', { type: 'button', class: 'bouton secondaire', onclick: () => faireLessive(sales) }, 'Lessive faite')) : '';
  const miniatures = (ids) => h('div', { class: 'mini-vignettes' }, ids.map((id) => parId.get(id)).filter(Boolean)
    .map((a) => vignette(a.photoId, { alt: a.nom, remplacement: remplacementArticle(a) })));

  // Météo du jour (si une ville est réglée) : en cache pour la journée, chargée en arrière-plan sinon
  const lieu = reglages.meteoLieu;
  let meteo = null;
  let ligneMeteo = null;
  if (lieu) {
    const cache = reglages.meteoDuJour;
    if (cache && cache.date === aujourdhui && cache.lieu === lieu.nom) meteo = cache;
    else chargerMeteoDuJour(lieu, aujourdhui);
    ligneMeteo = h('p', { class: 'ligne-meteo' }, meteo ? `${resumeMeteo(meteo)} · ${lieu.nom.split(',')[0]}` : (etatMeteo.erreur === aujourdhui + lieu.nom ? 'Météo indisponible (hors ligne ?) : choix selon la saison' : 'Chargement de la météo…'));
  }

  // Déjà noté aujourd'hui
  const duJour = journal.filter((j) => j.date === aujourdhui);
  if (duJour.length) {
    const port = duJour[duJour.length - 1];
    const parfum = parfumParId.get(port.parfumId);
    carte.append(h('h2', {}, 'Aujourd\'hui ✓'), ligneMeteo, miniatures(port.articleIds || []),
      h('p', { class: 'aide' }, (port.articleIds || []).map((id) => (parId.get(id) || {}).nom).filter(Boolean).join(', ') + (parfum ? ' · ' + parfum.nom : '')),
      h('div', { class: 'ligne-boutons' }, h('button', { type: 'button', class: 'bouton secondaire', onclick: () => ouvrirEditeurPort(port) }, 'Modifier')), lessive);
    return carte;
  }
  if (!articles.length) return h('div');

  const cleMeteo = meteo ? `${meteo.date}:${Math.round(meteo.tmin)}:${Math.round(meteo.tmax)}:${meteo.pluie}` : '';
  const cond = conditions(meteo);

  // Proposition du jour : gardée toute la journée, recalculée si une pièce n'est plus disponible ou si la météo arrive
  let prop = reglages.tenueDuJour && reglages.tenueDuJour.date === aujourdhui ? reglages.tenueDuJour : null;
  const valide = prop && prop.pieces && prop.cleMeteo === cleMeteo
    && idsDe(prop.pieces).every((id) => parId.has(id) && disponibilite(parId.get(id), journal, reglages, aujourdhui).ok && !inadaptee(parId.get(id), cond));
  if (!valide) {
    const exclues = prop ? prop.exclues || [] : [];
    const p = proposerTenue({ articles, tenues, parfums, journal, reglages, aujourdhui, meteo, exclure: exclues });
    prop = { ...p, date: aujourdhui, exclues, cleMeteo };
    await db.majReglages({ tenueDuJour: prop });
  }

  if (!prop.pieces) {
    const noms = { haut: 'haut', bas: 'bas', chaussures: 'chaussures' };
    carte.append(h('h2', {}, 'Aujourd\'hui'), ligneMeteo,
      h('p', {}, `Pas de tenue possible : aucun ${prop.manque.map((m) => noms[m] || m).join(' ni ')} propre et disponible.`),
      h('p', { class: 'aide' }, 'Les pièces au sale, portées hier ou qui ont atteint leur nombre de ports reviennent après la lessive.'), lessive);
    return carte;
  }

  const ids = idsDe(prop.pieces);
  const parfum = parfumParId.get(prop.parfumId);
  const autre = async () => {
    await db.majReglages({ tenueDuJour: { ...prop, pieces: null, exclues: [...(prop.exclues || []), prop.cle] } });
    rafraichir();
  };
  const porter = async () => {
    await enregistrerPort({
      date: aujourdhui, tenueId: prop.tenueId, articleIds: ids,
      parfumId: parfum ? parfum.id : undefined, sprays: parfum ? spraysParPort(parfum) : undefined,
    });
    rafraichir();
  };
  carte.append(
    h('h2', {}, 'Aujourd\'hui'),
    ligneMeteo,
    h('p', { class: 'aide' }, prop.source === 'tenue' ? 'Tenue proposée : ' + prop.nom : 'Tenue composée avec tes pièces les plus reposées'),
    miniatures(ids),
    h('p', {}, ids.map((id) => parId.get(id).nom).join(', ')),
    (prop.notes || []).length ? h('p', { class: 'aide' }, prop.notes.join(' · ')) : null,
    parfum ? h('p', { class: 'aide' }, 'Parfum : ' + (parfum.marque ? parfum.marque + ' ' : '') + parfum.nom) : null,
    prop.manque && prop.manque.length ? h('p', { class: 'aide' }, 'Manque : ' + prop.manque.join(', ') + ' (rien de propre et disponible).') : null,
    h('div', { class: 'pile-boutons' },
      h('button', { type: 'button', class: 'bouton principal', onclick: porter }, 'Je la porte'),
      h('div', { class: 'ligne-boutons' },
        h('button', { type: 'button', class: 'bouton secondaire', onclick: autre }, 'Autre proposition'),
        h('button', { type: 'button', class: 'bouton secondaire', onclick: () => ouvrirEditeurPort({ date: aujourdhui, tenueId: prop.tenueId, articleIds: ids, parfumId: prop.parfumId || undefined }) }, 'Ajuster'))),
    lessive);
  return carte;
}

async function faireLessive(sales) {
  const ok = await confirmer({ titre: 'Lessive faite ?', message: `${pluriel(sales.length, 'pièce')} au sale ${sales.length > 1 ? 'redeviennent propres' : 'redevient propre'}, et leur compteur de ports repart à zéro.`, bouton: 'Tout est propre' });
  if (!ok) return;
  const maintenant = new Date().toISOString();
  await db.ecrireLot(sales.map((a) => ({ store: 'articles', objet: { ...a, statut: 'propre', laveLe: maintenant } })));
  toast('Tout est propre');
  rafraichir();
}

// Chargement de la météo en arrière-plan (une tentative par jour et par lieu), puis nouvel affichage
const etatMeteo = { enCours: false, erreur: null };
async function chargerMeteoDuJour(lieu, aujourdhui) {
  if (etatMeteo.enCours || etatMeteo.erreur === aujourdhui + lieu.nom) return;
  etatMeteo.enCours = true;
  try {
    const meteo = await chargerPrevision(lieu);
    await db.majReglages({ meteoDuJour: { ...meteo, date: aujourdhui, lieu: lieu.nom } });
    etatMeteo.erreur = null;
  } catch (e) {
    etatMeteo.erreur = aujourdhui + lieu.nom;
  }
  etatMeteo.enCours = false;
  if (location.hash.startsWith('#/tenues')) rafraichir();
}
