// Calculs : coûts par port, coûts par spray, niveaux, statistiques.
// Module pur, testable avec Node. Valeurs en décimal, arrondi seulement à l'affichage.

export const REGLAGES_DEFAUT = {
  id: 'reglages',
  spraysParMl: 10,
  seuilAlerteParfum: 15,
  joursDormant: 90,
  derniereSauvegarde: null,
  versionSchema: 1,
  // Ports avant de passer « au sale » (0 = jamais), par type de pièce
  lavage: { haut: 1, pull: 2, bas: 3, veste: 0, chaussures: 0, chaussettes: 1, accessoire: 0, autre: 0 },
};

const JOUR = 86400000;

export function joursEntre(dateA, dateB) {
  const a = Date.parse(String(dateA).slice(0, 10) + 'T00:00:00Z');
  const b = Date.parse(String(dateB).slice(0, 10) + 'T00:00:00Z');
  return Math.round((b - a) / JOUR);
}

export function aujourdhuiISO(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const aUnPrix = (x) => typeof x.prix === 'number' && isFinite(x.prix);

// ---------- Vêtements ----------

export function portsArticle(articleId, journal) {
  return journal.filter((p) => Array.isArray(p.articleIds) && p.articleIds.includes(articleId));
}

export function nbPorts(article, journal) {
  return portsArticle(article.id, journal).length;
}

export function dernierPort(id, journal, champ = 'articleIds') {
  let dernier = null;
  for (const p of journal) {
    const ok = champ === 'parfumId' ? p.parfumId === id : (p.articleIds || []).includes(id);
    if (ok && (!dernier || p.date > dernier)) dernier = p.date;
  }
  return dernier;
}

// Renvoie { valeur, ports, jamaisPorte, prixInconnu }
export function coutParPort(article, journal) {
  const ports = nbPorts(article, journal);
  if (!aUnPrix(article)) return { valeur: null, ports, jamaisPorte: ports === 0, prixInconnu: true };
  if (ports === 0) return { valeur: article.prix, ports, jamaisPorte: true, prixInconnu: false };
  return { valeur: article.prix / ports, ports, jamaisPorte: false, prixInconnu: false };
}

export function estDormant(article, journal, reglages, aujourdhui = aujourdhuiISO()) {
  if (article.statut === 'archive') return false;
  const dernier = dernierPort(article.id, journal);
  const jours = (reglages && reglages.joursDormant) || REGLAGES_DEFAUT.joursDormant;
  if (dernier) return joursEntre(dernier, aujourdhui) >= jours;
  const reference = article.dateAchat || (article.creeLe ? article.creeLe.slice(0, 10) : null);
  return reference ? joursEntre(reference, aujourdhui) > 30 : false;
}

// ---------- Parfums ----------

export function spraysTotal(parfum, reglages) {
  const parMl = (reglages && reglages.spraysParMl) || REGLAGES_DEFAUT.spraysParMl;
  if (!(parfum.contenanceMl > 0)) return null;
  return parfum.contenanceMl * parMl;
}

export function coutParSpray(parfum, reglages) {
  const total = spraysTotal(parfum, reglages);
  if (!aUnPrix(parfum) || !total) return null;
  return parfum.prix / total;
}

export function spraysParPort(parfum) {
  return parfum.spraysParPort > 0 ? parfum.spraysParPort : 3;
}

export function coutParPortParfum(parfum, reglages) {
  const c = coutParSpray(parfum, reglages);
  return c === null ? null : c * spraysParPort(parfum);
}

export function portsParfum(parfumId, journal) {
  return journal.filter((p) => p.parfumId === parfumId);
}

// Un port compte s'il est postérieur à la référence (même jour : saisi après la référence)
export function apresReference(port, ref) {
  if (!ref || !ref.date) return true;
  const jourRef = ref.date.slice(0, 10);
  if (port.date > jourRef) return true;
  if (port.date < jourRef) return false;
  if (ref.date.length <= 10) return true;
  return (port.creeLe || '') > ref.date;
}

export function spraysDepuisReference(parfum, journal) {
  const ref = parfum.niveauReference;
  return portsParfum(parfum.id, journal)
    .filter((p) => apresReference(p, ref))
    .reduce((s, p) => s + (typeof p.sprays === 'number' ? p.sprays : spraysParPort(parfum)), 0);
}

export function niveauEstime(parfum, journal, reglages) {
  const total = spraysTotal(parfum, reglages);
  if (!total) return null;
  const ref = parfum.niveauReference || { pourcent: 100 };
  const depart = typeof ref.pourcent === 'number' ? ref.pourcent : 100;
  const niveau = depart - (spraysDepuisReference(parfum, journal) / total) * 100;
  return Math.max(0, Math.min(100, niveau));
}

// ---------- Statistiques du Bilan ----------

const LIBELLES_MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

// Dépenses sur les 12 derniers mois (mois en cours inclus)
export function depensesParMois(articles, parfums, aujourdhui = aujourdhuiISO()) {
  const [a, m] = aujourdhui.split('-').map(Number);
  const mois = [];
  for (let i = 11; i >= 0; i--) {
    let mm = m - i;
    let aa = a;
    while (mm <= 0) { mm += 12; aa -= 1; }
    mois.push({ cle: `${aa}-${String(mm).padStart(2, '0')}`, libelle: LIBELLES_MOIS[mm - 1], vetements: 0, parfums: 0, total: 0 });
  }
  const index = new Map(mois.map((x) => [x.cle, x]));
  let exclus = 0;
  const ajouter = (x, champ) => {
    if (!aUnPrix(x) || !x.dateAchat) { exclus++; return; }
    const cible = index.get(x.dateAchat.slice(0, 7));
    if (cible) { cible[champ] += x.prix; cible.total += x.prix; }
  };
  articles.forEach((x) => ajouter(x, 'vetements'));
  parfums.forEach((x) => ajouter(x, 'parfums'));
  return { mois, exclus };
}

export function depensesAnnee(articles, parfums, annee) {
  let vetements = 0;
  let parfumsTotal = 0;
  let exclus = 0;
  const an = String(annee);
  for (const x of articles) {
    if (!aUnPrix(x) || !x.dateAchat) { exclus++; continue; }
    if (x.dateAchat.startsWith(an)) vetements += x.prix;
  }
  for (const x of parfums) {
    if (!aUnPrix(x) || !x.dateAchat) { exclus++; continue; }
    if (x.dateAchat.startsWith(an)) parfumsTotal += x.prix;
  }
  return { total: vetements + parfumsTotal, vetements, parfums: parfumsTotal, exclus };
}

export function repartitionCategories(articles) {
  const parCat = {};
  let exclus = 0;
  for (const a of articles) {
    if (!aUnPrix(a)) { exclus++; continue; }
    parCat[a.categorie] = (parCat[a.categorie] || 0) + a.prix;
  }
  const lignes = Object.entries(parCat).map(([categorie, total]) => ({ categorie, total })).sort((x, y) => y.total - x.total);
  return { lignes, exclus };
}

export function topMarques(articles, parfums, n = 5) {
  const parMarque = {};
  let exclus = 0;
  for (const x of [...articles, ...parfums]) {
    if (!aUnPrix(x) || !x.marque) { exclus++; continue; }
    const cle = x.marque.trim();
    parMarque[cle] = (parMarque[cle] || 0) + x.prix;
  }
  const lignes = Object.entries(parMarque).map(([marque, total]) => ({ marque, total })).sort((a, b) => b.total - a.total).slice(0, n);
  return { lignes, exclus };
}

// Pièces les plus et les moins rentabilisées
export function rentabilite(articles, journal, n = 5) {
  const actifs = articles.filter((a) => a.statut !== 'archive');
  const calcules = [];
  let exclus = 0;
  for (const a of actifs) {
    const c = coutParPort(a, journal);
    if (c.prixInconnu) { exclus++; continue; }
    calcules.push({ article: a, ...c });
  }
  const portes = calcules.filter((c) => !c.jamaisPorte);
  const meilleurs = [...portes].sort((a, b) => a.valeur - b.valeur).slice(0, n);
  const moins = [...calcules].sort((a, b) => b.valeur - a.valeur || a.ports - b.ports).slice(0, n);
  return { meilleurs, moins, exclus };
}

export function jamaisPortes(articles, journal) {
  const portes = new Set();
  for (const p of journal) for (const id of p.articleIds || []) portes.add(id);
  const liste = articles.filter((a) => a.statut !== 'archive' && !portes.has(a.id));
  let total = 0;
  let exclus = 0;
  for (const a of liste) { if (aUnPrix(a)) total += a.prix; else exclus++; }
  return { liste, total, exclus };
}

export function articlesDormants(articles, journal, reglages, aujourdhui = aujourdhuiISO()) {
  return articles.filter((a) => estDormant(a, journal, reglages, aujourdhui));
}

export function parfumsDormants(parfums, journal, aujourdhui = aujourdhuiISO(), jours = 60) {
  return parfums.filter((p) => {
    const dernier = dernierPort(p.id, journal, 'parfumId');
    const reference = dernier || (p.dateAchat || (p.creeLe || '').slice(0, 10));
    return reference ? joursEntre(reference, aujourdhui) >= jours : false;
  });
}

export function parfumsSousSeuil(parfums, journal, reglages) {
  const seuil = (reglages && reglages.seuilAlerteParfum) || REGLAGES_DEFAUT.seuilAlerteParfum;
  return parfums.filter((p) => {
    const n = niveauEstime(p, journal, reglages);
    return n !== null && n < seuil;
  });
}
