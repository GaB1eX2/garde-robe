// Formats français (29,99 € ; 29/11/2026). Module pur.

const fmtEuros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

export function euros(x) {
  if (typeof x !== 'number' || !isFinite(x)) return '—';
  return fmtEuros.format(Math.round(x * 100) / 100).replace(/ /g, ' ');
}

// Montant sans symbole pour un champ de saisie : 29.5 → « 29,50 »
export function montantChamp(x) {
  if (typeof x !== 'number' || !isFinite(x)) return '';
  return x.toFixed(2).replace('.', ',');
}

// « 29,99 » ou « 29.99 » → 29.99 ; vide → null
export function lireNombre(s) {
  if (s === null || s === undefined) return null;
  const t = String(s).replace(/[\s  €]/g, '').replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return isFinite(n) ? n : null;
}

export function dateFr(iso) {
  if (!iso) return '';
  const [a, m, j] = String(iso).slice(0, 10).split('-');
  return `${j}/${m}/${a}`;
}

export function dateCourte(iso) {
  if (!iso) return '';
  const [, m, j] = String(iso).slice(0, 10).split('-');
  return `${j}/${m}`;
}

export function pourcent(x) {
  if (typeof x !== 'number' || !isFinite(x)) return '—';
  // Une décimale pour voir la baisse après chaque port (99,7 %)
  const v = Math.round(x * 10) / 10;
  return String(v).replace('.', ',') + '\u00A0%';
}

export function pluriel(n, mot, motPluriel = mot + 's') {
  return `${n} ${n > 1 ? motPluriel : mot}`;
}

export const LIBELLES = {
  categorie: { haut: 'Haut', bas: 'Bas', veste: 'Veste', chaussures: 'Chaussures', accessoire: 'Accessoire', 'sous-vetement': 'Sous-vêtement', autre: 'Autre' },
  statut: { propre: 'Propre', 'au-sale': 'Au sale', prete: 'Prêté', 'a-retoucher': 'À retoucher', archive: 'Archivé' },
  saison: { printemps: 'Printemps', ete: 'Été', automne: 'Automne', hiver: 'Hiver' },
  occasion: { quotidien: 'Quotidien', travail: 'Travail', soiree: 'Soirée', sport: 'Sport', ceremonie: 'Cérémonie' },
  moment: { jour: 'Jour', soir: 'Soir' },
  concentration: { 'eau-de-cologne': 'Eau de Cologne', 'eau-de-toilette': 'Eau de Toilette', 'eau-de-parfum': 'Eau de Parfum', 'parfum-extrait': 'Parfum / Extrait' },
  public: { homme: 'Homme', femme: 'Femme', mixte: 'Mixte' },
  famille: { hesperide: 'Hespéridé', aromatique: 'Aromatique', fougere: 'Fougère', boise: 'Boisé', ambre: 'Ambré', floral: 'Floral', chypre: 'Chypré', cuir: 'Cuir', gourmand: 'Gourmand', aquatique: 'Aquatique' },
};

// Couleurs affichées des pastilles (liste fermée de la section 6)
export const COULEURS_HEX = {
  'noir': '#1d1d1f', 'blanc': '#ffffff', 'écru': '#f1ead8', 'beige': '#d8c3a0', 'camel': '#c19a6b',
  'marron': '#6f4a2f', 'gris': '#8e8e93', 'bleu marine': '#1f2a52', 'bleu': '#2f6fd6', 'bleu ciel': '#9cc9f0',
  'vert': '#3a8f4b', 'kaki': '#7c7d4a', 'bordeaux': '#6d1a2b', 'rouge': '#d23a32', 'rose': '#f2a7bd',
  'orange': '#f08a24', 'jaune': '#f2cd3a', 'violet': '#7b4bb4', 'multicolore': 'conic-gradient(#d23a32,#f2cd3a,#3a8f4b,#2f6fd6,#7b4bb4,#d23a32)',
};

export const COULEURS_FAMILLE = {
  hesperide: '#f2cd3a', aromatique: '#7fae6b', fougere: '#4f7d4a', boise: '#8a5a3b', ambre: '#c97b2e',
  floral: '#e58fb0', chypre: '#6b6b3a', cuir: '#5a3a2a', gourmand: '#b5703f', aquatique: '#4aa3c7',
};
