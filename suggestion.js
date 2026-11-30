// Tenue du jour : choix automatique, règles de lavage et de repos. Module pur, testable avec Node.
import { REGLAGES_DEFAUT, joursEntre, apresReference, niveauEstime } from './calculs.js';
import { simplifier } from './dictionnaires.js';

// Pièces qu'on évite de remettre deux jours de suite
export const REPOS_UN_JOUR = ['haut', 'bas'];
const MOTS_PULL = /\b(pull|pullover|sweat|sweat-shirt|sweatshirt|hoodie|gilet|cardigan|maille|col roule)s?\b/;
const EMPLACEMENTS = ['veste', 'haut', 'bas', 'chaussures'];

export function saisonDuJour(iso) {
  const m = Number(String(iso).slice(5, 7));
  if (m >= 3 && m <= 5) return 'printemps';
  if (m >= 6 && m <= 8) return 'ete';
  if (m >= 9 && m <= 11) return 'automne';
  return 'hiver';
}

function veille(iso) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

// Nombre de ports avant lavage : valeur de la fiche, sinon réglage par type (pull, haut, bas…)
export function limiteLavage(article, reglages) {
  if (typeof article.portsAvantLavage === 'number' && article.portsAvantLavage >= 0) return article.portsAvantLavage;
  const regles = { ...REGLAGES_DEFAUT.lavage, ...((reglages && reglages.lavage) || {}) };
  if (article.categorie === 'haut' && MOTS_PULL.test(simplifier(article.nom))) return regles.pull;
  return regles[article.categorie] ?? 0;
}

// Ports depuis le dernier lavage (ou depuis l'arrivée de la pièce dans l'app)
export function portsDepuisLavage(article, journal) {
  const ref = { date: article.laveLe || article.creeLe || null };
  return journal.filter((p) => (p.articleIds || []).includes(article.id) && apresReference(p, ref)).length;
}

// Pièces qui doivent passer « au sale » après les ports du journal
export function piecesAuSale(articles, journal, reglages) {
  return articles.filter((a) => {
    if (a.statut !== 'propre') return false;
    const limite = limiteLavage(a, reglages);
    return limite > 0 && portsDepuisLavage(a, journal) >= limite;
  });
}

// Disponibilité d'une pièce pour aujourd'hui. Renvoie { ok, raison }
export function disponibilite(article, journal, reglages, aujourdhui) {
  if (article.statut !== 'propre') return { ok: false, raison: 'pas propre' };
  const limite = limiteLavage(article, reglages);
  if (limite > 0 && portsDepuisLavage(article, journal) >= limite) return { ok: false, raison: 'à laver' };
  if (REPOS_UN_JOUR.includes(article.categorie)) {
    const hier = veille(aujourdhui);
    if (journal.some((p) => p.date === hier && (p.articleIds || []).includes(article.id))) return { ok: false, raison: 'portée hier' };
  }
  return { ok: true };
}

function joursDepuis(id, journal, aujourdhui, champ = 'articleIds') {
  let dernier = null;
  for (const p of journal) {
    const ok = champ === 'tenueId' ? p.tenueId === id : champ === 'parfumId' ? p.parfumId === id : (p.articleIds || []).includes(id);
    if (ok && p.date < aujourdhui && (!dernier || p.date > dernier)) dernier = p.date;
  }
  return dernier ? Math.min(60, joursEntre(dernier, aujourdhui)) : 60;
}

const deSaison = (x, saison) => !(x.saisons || []).length || x.saisons.includes(saison);

// Parfum : celui de la tenue s'il reste du jus, sinon le plus « reposé » de la saison
function choisirParfum(parfumIdTenue, parfums, journal, reglages, aujourdhui, saison, hasard) {
  const reste = (p) => { const n = niveauEstime(p, journal, reglages); return n === null || n > 0; };
  const deLaTenue = parfums.find((p) => p.id === parfumIdTenue);
  if (deLaTenue && reste(deLaTenue)) return deLaTenue.id;
  const candidats = parfums.filter((p) => reste(p) && deSaison(p, saison) && (!(p.moments || []).length || p.moments.includes('jour')));
  if (!candidats.length) return null;
  const score = (p) => joursDepuis(p.id, journal, aujourdhui, 'parfumId') + hasard() * 5;
  return candidats.map((p) => [p, score(p)]).sort((a, b) => b[1] - a[1])[0][0].id;
}

// Propose la tenue du jour.
// Priorité aux tenues enregistrées (Sheet ou compositeur) dont toutes les pièces sont disponibles,
// sinon une tenue composée avec les pièces disponibles les moins portées récemment.
// exclure : clés de propositions déjà refusées aujourd'hui ; hasard : fonction 0..1 (testable)
export function proposerTenue({ articles, tenues = [], parfums = [], journal, reglages, aujourdhui, exclure = [], hasard = Math.random }) {
  const saison = saisonDuJour(aujourdhui);
  const parId = new Map(articles.map((a) => [a.id, a]));
  const dispo = new Map(articles.map((a) => [a.id, disponibilite(a, journal, reglages, aujourdhui)]));
  const libre = (id) => parId.has(id) && dispo.get(id).ok;

  // 1. Tenues enregistrées
  const candidates = [];
  for (const t of tenues) {
    if (exclure.includes('t:' + t.id) || !deSaison(t, saison)) continue;
    const p = t.pieces || {};
    // Les chaussettes de la tenue ne bloquent pas : une autre paire propre les remplace
    const ids = [...EMPLACEMENTS.map((e) => p[e]).filter(Boolean), ...(p.accessoires || [])];
    if (!p.haut || !p.bas || !ids.every(libre)) continue;
    const repos = ids.reduce((s, id) => s + joursDepuis(id, journal, aujourdhui), 0) / ids.length;
    const score = (t.favori ? 10 : 0) + joursDepuis(t.id, journal, aujourdhui, 'tenueId') / 3 + repos / 3 + hasard() * 6;
    candidates.push({ t, score });
  }
  // Une paire de chaussettes propre, la plus reposée
  const chaussettes = () => {
    const paires = articles.filter((a) => a.categorie === 'chaussettes' && libre(a.id));
    if (!paires.length) return undefined;
    return paires.map((a) => [a, joursDepuis(a.id, journal, aujourdhui) + hasard() * 15]).sort((x, y) => y[1] - x[1])[0][0].id;
  };
  if (candidates.length) {
    const { t } = candidates.sort((a, b) => b.score - a.score)[0];
    const pieces = { ...t.pieces, accessoires: [...(t.pieces.accessoires || [])] };
    if (!pieces.chaussettes || !libre(pieces.chaussettes)) { delete pieces.chaussettes; const c = chaussettes(); if (c) pieces.chaussettes = c; }
    return {
      cle: 't:' + t.id, tenueId: t.id, nom: t.nom, pieces,
      parfumId: choisirParfum(t.parfumId, parfums, journal, reglages, aujourdhui, saison, hasard), source: 'tenue',
    };
  }

  // 2. Tenue composée : la pièce disponible la plus reposée de chaque emplacement
  const pieces = { accessoires: [] };
  const manque = [];
  const dejaPris = exclure.filter((c) => c.startsWith('c:')).map((c) => c.slice(2));
  for (const e of EMPLACEMENTS) {
    if (e === 'veste' && (saison === 'ete' || saison === 'printemps')) continue;
    const choix = articles.filter((a) => a.categorie === e && a.statut !== 'archive' && libre(a.id) && deSaison(a, saison));
    if (!choix.length) { if (e !== 'veste') manque.push(e); continue; }
    const notes = choix.map((a) => [a, joursDepuis(a.id, journal, aujourdhui) + hasard() * 15 - (dejaPris.some((c) => c.split(',').includes(a.id)) ? 20 : 0)]);
    pieces[e] = notes.sort((x, y) => y[1] - x[1])[0][0].id;
  }
  if (manque.includes('haut') || manque.includes('bas')) return { manque };
  const c = chaussettes();
  if (c) pieces.chaussettes = c;
  const cle = 'c:' + EMPLACEMENTS.map((e) => pieces[e]).filter(Boolean).join(',');
  return { cle, nom: 'Tenue composée', pieces, parfumId: choisirParfum(null, parfums, journal, reglages, aujourdhui, saison, hasard), source: 'composee', manque };
}
