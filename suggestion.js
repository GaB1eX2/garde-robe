// Tenue du jour : choix automatique, règles de lavage et de repos. Module pur, testable avec Node.
import { REGLAGES_DEFAUT, joursEntre, apresReference, niveauEstime } from './calculs.js';
import { simplifier } from './dictionnaires.js';
import { conditions } from './meteo.js';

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

// Saisons acceptées aujourd'hui : celle du calendrier, élargie selon la météo (journée chaude en avril…)
function saisonsDuJour(saison, cond) {
  const ok = new Set([saison]);
  if (cond) {
    if (cond.chaud) ok.add('ete');
    if (cond.doux && !cond.chaud) ok.add('printemps');
    if (cond.frais && !cond.froid) ok.add('automne');
    if (cond.froid) ok.add('hiver');
  }
  return ok;
}
const deSaison = (x, saisons) => !(x.saisons || []).length || x.saisons.some((s) => saisons.has(s));

const RE_CHAUD_INTERDIT = /\b(bottes?|boots?|bottines?|doudounes?|col roule)\b/;
const RE_FROID_INTERDIT = /\b(shorts?|bermudas?|sandales?|claquettes?|debardeurs?|tongs?)\b/;
const RE_PLUIE_INTERDIT = /\b(sandales?|claquettes?|tongs?|daim|suede|toile)\b/;
const RE_VESTE_PLUIE = /\b(impermeable|parka|trench|coupe-vent|k-way|cire)\b/;
const RE_VESTE_FROID = /\b(manteau|doudoune|parka|caban)\b/;

// Pièce inadaptée à la météo du jour : renvoie la raison, sinon null (la veste est gérée à part)
export function inadaptee(article, cond) {
  if (!cond || article.categorie === 'veste') return null;
  const t = simplifier((article.nom || '') + ' ' + (article.matiere || ''));
  if (cond.chaud && (RE_CHAUD_INTERDIT.test(t) || (article.categorie === 'haut' && MOTS_PULL.test(t)))) return 'trop chaud';
  if (cond.froid && RE_FROID_INTERDIT.test(t)) return 'trop froid';
  if ((cond.pluie || cond.neige) && article.categorie === 'chaussures' && RE_PLUIE_INTERDIT.test(t)) return 'pluie';
  return null;
}

// Veste : requise quand il fait frais ou qu'il pleut, retirée quand il fait doux et sec.
// Sans météo : en automne et en hiver seulement.
function regleVeste(saison, cond) {
  if (!cond) return saison === 'automne' || saison === 'hiver' ? 'requise' : 'non';
  if (cond.frais || cond.pluie || cond.neige) return 'requise';
  if (cond.doux) return 'non';
  return 'libre';
}

// Parfum : celui de la tenue s'il reste du jus, sinon le plus « reposé » de la saison
function choisirParfum(parfumIdTenue, parfums, journal, reglages, aujourdhui, saisons, hasard) {
  const reste = (p) => { const n = niveauEstime(p, journal, reglages); return n === null || n > 0; };
  const deLaTenue = parfums.find((p) => p.id === parfumIdTenue);
  if (deLaTenue && reste(deLaTenue)) return deLaTenue.id;
  const candidats = parfums.filter((p) => reste(p) && deSaison(p, saisons) && (!(p.moments || []).length || p.moments.includes('jour')));
  if (!candidats.length) return null;
  const score = (p) => joursDepuis(p.id, journal, aujourdhui, 'parfumId') + hasard() * 5;
  return candidats.map((p) => [p, score(p)]).sort((a, b) => b[1] - a[1])[0][0].id;
}

// Propose la tenue du jour.
// Priorité aux tenues enregistrées (Sheet ou compositeur) dont toutes les pièces sont disponibles et adaptées
// à la météo, sinon une tenue composée avec les pièces disponibles les moins portées récemment.
// meteo : { tmin, tmax, pluie, code } ou null ; exclure : propositions déjà refusées ; hasard : 0..1 (testable)
export function proposerTenue({ articles, tenues = [], parfums = [], journal, reglages, aujourdhui, meteo = null, exclure = [], hasard = Math.random }) {
  const saison = saisonDuJour(aujourdhui);
  const cond = conditions(meteo);
  const saisons = saisonsDuJour(saison, cond);
  const parId = new Map(articles.map((a) => [a.id, a]));
  const dispo = new Map(articles.map((a) => [a.id, disponibilite(a, journal, reglages, aujourdhui)]));
  const libre = (id) => parId.has(id) && dispo.get(id).ok;
  const adaptee = (id) => libre(id) && !inadaptee(parId.get(id), cond);
  const veste = regleVeste(saison, cond);
  const notes = [];
  const t0 = meteo ? `${Math.round(meteo.tmin)}° / ${Math.round(meteo.tmax)}°` : '';

  // Meilleure pièce disponible d'une catégorie (la plus reposée, avec bonus météo)
  const meilleure = (categorie, penalite = () => 0) => {
    const choix = articles.filter((a) => a.categorie === categorie && a.statut !== 'archive' && adaptee(a.id) && deSaison(a, saisons));
    if (!choix.length) return undefined;
    const bonus = (a) => {
      const t = simplifier((a.nom || '') + ' ' + (a.matiere || ''));
      if (!cond) return 0;
      let b = 0;
      if (categorie === 'veste' && (cond.pluie || cond.neige) && RE_VESTE_PLUIE.test(t)) b += 25;
      if (categorie === 'veste' && cond.froid && RE_VESTE_FROID.test(t)) b += 25;
      if (categorie === 'haut' && cond.froid && MOTS_PULL.test(t)) b += 15;
      return b;
    };
    return choix.map((a) => [a, joursDepuis(a.id, journal, aujourdhui) + bonus(a) + hasard() * 15 - penalite(a)]).sort((x, y) => y[1] - x[1])[0][0].id;
  };

  // Ajuste veste et chaussettes d'une tenue
  const completer = (pieces) => {
    if (veste === 'non' && pieces.veste) {
      delete pieces.veste;
      if (cond) notes.push(`Veste retirée (${t0})`);
    }
    if (pieces.veste && !libre(pieces.veste)) delete pieces.veste;
    if (veste === 'requise' && !pieces.veste) {
      const v = meilleure('veste');
      if (v) { pieces.veste = v; if (cond) notes.push(`Veste ajoutée (${t0}${cond.pluie ? ', pluie' : ''})`); }
    }
    if (!pieces.chaussettes || !libre(pieces.chaussettes)) {
      delete pieces.chaussettes;
      const c = meilleure('chaussettes');
      if (c) pieces.chaussettes = c;
    }
    return pieces;
  };

  // 1. Tenues enregistrées
  const candidates = [];
  for (const t of tenues) {
    if (exclure.includes('t:' + t.id) || !deSaison(t, saisons)) continue;
    const p = t.pieces || {};
    // Veste et chaussettes ne bloquent pas : elles sont ajustées ensuite
    const ids = [p.haut, p.bas, p.chaussures, ...(p.accessoires || [])].filter(Boolean);
    if (!p.haut || !p.bas || !ids.every(adaptee)) continue;
    const repos = ids.reduce((s, id) => s + joursDepuis(id, journal, aujourdhui), 0) / ids.length;
    const score = (t.favori ? 10 : 0) + joursDepuis(t.id, journal, aujourdhui, 'tenueId') / 3 + repos / 3 + hasard() * 6;
    candidates.push({ t, score });
  }
  if (candidates.length) {
    const { t } = candidates.sort((a, b) => b.score - a.score)[0];
    const pieces = completer({ ...t.pieces, accessoires: [...(t.pieces.accessoires || [])] });
    return {
      cle: 't:' + t.id, tenueId: t.id, nom: t.nom, pieces, notes,
      parfumId: choisirParfum(t.parfumId, parfums, journal, reglages, aujourdhui, saisons, hasard), source: 'tenue',
    };
  }

  // 2. Tenue composée : la pièce disponible la plus reposée de chaque emplacement
  const pieces = { accessoires: [] };
  const manque = [];
  const dejaPris = exclure.filter((c) => c.startsWith('c:')).map((c) => c.slice(2));
  const penalite = (a) => (dejaPris.some((c) => c.split(',').includes(a.id)) ? 20 : 0);
  for (const e of ['haut', 'bas', 'chaussures']) {
    const id = meilleure(e, penalite);
    if (id) pieces[e] = id; else manque.push(e);
  }
  if (manque.includes('haut') || manque.includes('bas')) return { manque, notes };
  completer(pieces);
  const cle = 'c:' + EMPLACEMENTS.map((e) => pieces[e]).filter(Boolean).join(',');
  return { cle, nom: 'Tenue composée', pieces, notes, parfumId: choisirParfum(null, parfums, journal, reglages, aujourdhui, saisons, hasard), source: 'composee', manque };
}
