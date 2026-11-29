// Analyse du texte des factures et des fiches Fragrantica.
// Module pur : aucun accès au DOM, testable avec Node.

// ---------- Dictionnaires (faciles à compléter) ----------

export const CATEGORIES = {
  haut: ['t-shirt', 'tee-shirt', 'tee', 'polo', 'chemise', 'surchemise', 'pull', 'sweat', 'sweat-shirt', 'hoodie', 'gilet', 'cardigan', 'débardeur', 'top'],
  bas: ['jean', 'pantalon', 'chino', 'cargo', 'short', 'bermuda', 'jogging', 'jogger'],
  veste: ['veste', 'blouson', 'manteau', 'parka', 'doudoune', 'trench', 'blazer', 'bomber', 'coupe-vent'],
  chaussures: ['baskets', 'sneakers', 'chaussures', 'bottes', 'bottines', 'boots', 'mocassins', 'derbies', 'sandales', 'claquettes'],
  accessoire: ['ceinture', 'casquette', 'bonnet', 'écharpe', 'gants', 'montre', 'lunettes', 'sac', 'sacoche', 'cravate', 'chaussettes', 'portefeuille'],
  'sous-vetement': ['boxer', 'caleçon', 'slip'],
};

// Liste fermée des couleurs, avec leurs synonymes
export const COULEURS = {
  'noir': ['black'],
  'blanc': ['white'],
  'écru': ['ecru', 'off-white', 'off white', 'crème', 'creme'],
  'beige': ['sand', 'sable'],
  'camel': [],
  'marron': ['brown', 'chocolat'],
  'gris': ['grey', 'gray', 'anthracite', 'chiné', 'chine'],
  'bleu marine': ['navy', 'marine'],
  'bleu': ['blue', 'indigo', 'denim'],
  'bleu ciel': ['light blue', 'ciel'],
  'vert': ['green'],
  'kaki': ['khaki', 'olive'],
  'bordeaux': ['burgundy'],
  'rouge': ['red'],
  'rose': ['pink'],
  'orange': [],
  'jaune': ['yellow', 'moutarde'],
  'violet': ['purple'],
  'multicolore': ['multi', 'multicolor'],
};
export const LISTE_COULEURS = Object.keys(COULEURS);

// Enseignes : propre = vend sa propre marque
export const ENSEIGNES = [
  { nom: 'Zara', type: 'propre' }, { nom: 'H&M', type: 'propre', motif: 'h ?& ?m' },
  { nom: 'Uniqlo', type: 'propre' }, { nom: 'Celio', type: 'propre' }, { nom: 'Jules', type: 'propre' },
  { nom: 'Kiabi', type: 'propre' }, { nom: 'Bershka', type: 'propre' },
  { nom: 'Pull&Bear', type: 'propre', motif: 'pull ?& ?bear' }, { nom: 'Primark', type: 'propre' },
  { nom: 'Decathlon', type: 'propre' }, { nom: 'Nike', type: 'propre' }, { nom: 'Adidas', type: 'propre' },
  { nom: 'Zalando', type: 'multimarque' }, { nom: 'ASOS', type: 'multimarque' }, { nom: 'Vinted', type: 'multimarque' },
  { nom: 'Galeries Lafayette', type: 'multimarque' }, { nom: 'Printemps', type: 'multimarque' },
  { nom: 'Sephora', type: 'parfumerie' }, { nom: 'Nocibé', type: 'parfumerie' }, { nom: 'Marionnaud', type: 'parfumerie' },
];

const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];

// Mots-clés des lignes à ignorer (texte sans accents, en minuscules)
const MOTIFS_FRAIS = /\b(livraison|expedition|frais|port|protection acheteurs?|emballage)\b/;
const MOTIFS_IGNORES = /\b(livraison|expedition|frais|port|protection|tva|sous-total|sous total|total|ht|net a payer|a payer|montant|paye|payee|paiement|regle|cb|carte|visa|mastercard|amex|especes|rendu|monnaie|fidelite|points|rembourse|remboursement|cheque|avoir|acompte|solde du|arrondi)\b/;
const MOTIFS_GRATUIT = /\b(echantillons?|offerte?s?|cadeaux?|gratuite?s?)\b/;
const MOTIFS_REMISE = /\b(remises?|reductions?|promos?|promotion|rabais|discount|coupon)\b/;
const MOTIFS_REMISE_GLOBALE = /\b(code promo|bon de reduction|bon d'achat|remise (globale|commande|panier|fidelite)|reduction (sur (la |le )?)?(commande|panier)|sur (le |la )?(panier|commande)|coupon)\b/;
const MOTIFS_TOTAL = /\b(total ttc|montant total|montant paye|net a payer|total a payer|total)\b/;
const MOTIFS_PAS_TOTAL = /\b(sous-total|sous total|total ht|total tva|tva)\b/;
const MOTIFS_META = /\b(commande|facture|ticket|recu|siret|siren|rcs|tel|telephone|www\.|http|@|merci|caisse|vendeur|client|adresse|rue|avenue|boulevard|bd|cedex|n°|no\.|numero|date|article|designation|libelle|qte|quantite|prix|montant)\b/;
const ENTETES_COLONNES = /^(article|articles|designation|libelle|description|produit|ref|reference|qte|quantite|qty|prix|prix unitaire|pu|montant|total|taille|couleur|\s)+$/;

const MOTS_PARFUM = /\b(eau de parfum|eau de toilette|eau de cologne|edp|edt|extrait|parfum|cologne|\d+(?:[.,]\d+)? ?ml)\b/;

const CONCENTRATIONS = [
  { motif: /\beau de parfum\b|\bedp\b/, valeur: 'eau-de-parfum' },
  { motif: /\beau de toilette\b|\bedt\b/, valeur: 'eau-de-toilette' },
  { motif: /\beau de cologne\b|\bcologne\b/, valeur: 'eau-de-cologne' },
  { motif: /\bextrait( de parfum)?\b|\bparfum\b/, valeur: 'parfum-extrait' },
];

// ---------- Outils texte ----------

// Minuscules sans accents
export function simplifier(s) {
  return String(s || '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function echapper(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Regex « mot entier » sur du texte simplifié (le tiret fait partie des mots)
function regexMot(mot, pluriel = true) {
  return new RegExp('(^|[^a-z0-9-])(' + echapper(simplifier(mot)) + (pluriel ? '(?:s|x)?' : '') + ')(?=$|[^a-z0-9-])');
}

// Phrase : minuscules + majuscule initiale (seulement si le texte est en majuscules)
export function enPhrase(s) {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  if (!s) return s;
  const lettres = s.replace(/[^A-Za-zÀ-ÿ]/g, '');
  const majuscules = lettres.replace(/[^A-ZÀ-Þ]/g, '').length;
  if (lettres.length && majuscules / lettres.length > 0.7) s = s.toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// « DIOR » → « Dior », « YVES SAINT LAURENT » → « Yves Saint Laurent »
export function enTitre(s) {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  const lettres = s.replace(/[^A-Za-zÀ-ÿ]/g, '');
  const majuscules = lettres.replace(/[^A-ZÀ-Þ]/g, '').length;
  if (!lettres.length || majuscules / lettres.length < 0.7) return s;
  return s.toLowerCase().replace(/(^|[\s'’&-])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase());
}

// ---------- Normalisation ----------

// Corrige le bruit d'OCR dans les nombres : « 1O,OO » → « 10,00 », « 34, 99 » → « 34,99 »
function corrigerNombres(ligne) {
  let l = ligne;
  for (let i = 0; i < 3; i++) {
    l = l.replace(/(\d)[Oo]/g, '$10').replace(/[Oo](\d)/g, '0$1');
  }
  l = l.replace(/(\d) ?([.,]) (\d{2})(?![\d])/g, '$1$2$3').replace(/(\d) ([.,])(\d{2})(?![\d])/g, '$1$2$3');
  return l;
}

export function normaliserLigne(ligne) {
  let l = String(ligne)
    .replace(/[       ]/g, ' ')
    .replace(/[‘’‛ʼ´`]/g, "'")
    .replace(/[“”«»]/g, '"')
    .replace(/\t/g, '   ')
    .replace(/−/g, '-')
    .replace(/\bEUR\b|\bEuros?\b/gi, '€');
  l = corrigerNombres(l);
  return l.replace(/\s+$/, '').replace(/^\s+/, '');
}

export function normaliserTexte(texte) {
  return String(texte || '').replace(/\r\n?/g, '\n').split('\n').map(normaliserLigne);
}

// Texte normalisé pour l'empreinte (doublons) : insensible aux espaces et à la casse
export function normaliserPourEmpreinte(texte) {
  return normaliserTexte(texte).map((l) => simplifier(l).replace(/\s+/g, '')).filter(Boolean).join('\n');
}

// ---------- Montants ----------

// Trouve tous les montants d'une ligne (sans lookbehind, pour les vieux Safari)
export function trouverMontants(ligne) {
  const re = /(-\s?)?(€\s?)?(\d{1,3}(?:[.,]\d{3})+|\d+)[.,](\d{2})(?!\s?%)(\s?€)?/g;
  const res = [];
  let m;
  while ((m = re.exec(ligne))) {
    const debut = m.index;
    const avant = debut > 0 ? ligne[debut - 1] : '';
    const apres = ligne.slice(debut + m[0].length, debut + m[0].length + 2);
    // Rejette dates (14.10.2026), heures, références (1234/56)
    if (/[\d.,/:]/.test(avant) && !m[1]) continue;
    if (/^[.,]?\d/.test(apres)) continue;
    if (/^[.,/:]\d/.test(apres)) continue;
    const entier = m[3].replace(/[.,]/g, '');
    let valeur = Number(entier + '.' + m[4]);
    if (m[1]) valeur = -valeur;
    res.push({ valeur, debut, fin: debut + m[0].length, texte: m[0] });
  }
  return res;
}

export function lireMontant(s) {
  const m = trouverMontants(normaliserLigne(String(s)));
  return m.length ? m[m.length - 1].valeur : null;
}

const centimes = (x) => Math.round(x * 100) / 100;

// ---------- Dates ----------

export function trouverDate(texte) {
  const t = simplifier(texte);
  const iso = (a, m, j) => {
    a = Number(a); m = Number(m); j = Number(j);
    if (a < 100) a += 2000;
    if (m < 1 || m > 12 || j < 1 || j > 31 || a < 1990 || a > 2100) return null;
    return `${a}-${String(m).padStart(2, '0')}-${String(j).padStart(2, '0')}`;
  };
  const candidats = [];
  const reNum = /(^|[^\d])(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/g;
  let m;
  while ((m = reNum.exec(t))) {
    const d = iso(m[4], m[3], m[2]);
    if (d) candidats.push({ pos: m.index, d });
  }
  const reLong = new RegExp('(^|[^\\d])(\\d{1,2})(?:er)? (' + MOIS.join('|') + ') (\\d{4})', 'g');
  while ((m = reLong.exec(t))) {
    const d = iso(m[4], MOIS.indexOf(m[3]) + 1, m[2]);
    if (d) candidats.push({ pos: m.index, d });
  }
  candidats.sort((a, b) => a.pos - b.pos);
  return candidats.length ? candidats[0].d : null;
}

// ---------- Magasin ----------

export function trouverEnseigne(lignes) {
  for (const ligne of lignes.slice(0, 8)) {
    const t = simplifier(ligne);
    for (const e of ENSEIGNES) {
      const motif = e.motif || echapper(simplifier(e.nom));
      if (new RegExp('(^|[^a-z0-9])' + motif + '($|[^a-z0-9])').test(t)) return e;
    }
  }
  return null;
}

// ---------- Catégories, couleurs, tailles ----------

const ENTREES_CATEGORIES = [];
for (const [cat, mots] of Object.entries(CATEGORIES)) {
  for (const mot of mots) ENTREES_CATEGORIES.push({ cat, mot, re: regexMot(mot) });
}

export function trouverCategorie(texte) {
  const t = simplifier(texte);
  let meilleur = null;
  for (const e of ENTREES_CATEGORIES) {
    const m = e.re.exec(t);
    if (!m) continue;
    const pos = m.index + m[1].length;
    if (!meilleur || pos < meilleur.pos || (pos === meilleur.pos && e.mot.length > meilleur.mot.length)) {
      meilleur = { cat: e.cat, mot: e.mot, pos };
    }
  }
  return meilleur ? meilleur.cat : null;
}

// Synonymes triés du plus long au plus court (« bleu ciel » avant « bleu »)
const ENTREES_COULEURS = [];
for (const [couleur, syn] of Object.entries(COULEURS)) {
  for (const mot of [couleur, ...syn]) ENTREES_COULEURS.push({ couleur, mot: simplifier(mot) });
}
ENTREES_COULEURS.sort((a, b) => b.mot.length - a.mot.length);

// Renvoie { couleur, debut, fin } sur le texte simplifié (même longueur que l'original pour le latin)
export function trouverCouleur(texte) {
  const t = simplifier(texte);
  let meilleur = null;
  for (const e of ENTREES_COULEURS) {
    const re = new RegExp('(^|[^a-z0-9])(' + echapper(e.mot) + ')(?=$|[^a-z0-9])');
    const m = re.exec(t);
    if (!m) continue;
    const debut = m.index + m[1].length;
    // « marine » seul est ambigu : seulement s'il n'y a rien de plus long
    if (!meilleur || e.mot.length > meilleur.fin - meilleur.debut) {
      meilleur = { couleur: e.couleur, debut, fin: debut + e.mot.length };
    }
  }
  return meilleur;
}

const RE_TAILLE_LETTRES = /^(XXXS|XXS|XS|S|M|L|XL|XXL|XXXL|2XL|3XL|TU)$/i;

// Cherche une taille parmi les mots (sans libellé). Renvoie { taille, mots: index[] }
function trouverTailleSansLibelle(mots, categorie) {
  for (let i = 0; i < mots.length - 1; i++) {
    if (/^W\d{2}$/i.test(mots[i]) && /^L\d{2}$/i.test(mots[i + 1])) {
      return { taille: mots[i].toUpperCase() + ' ' + mots[i + 1].toUpperCase(), index: [i, i + 1] };
    }
  }
  for (let i = mots.length - 1; i >= 0; i--) {
    const m = mots[i];
    if (RE_TAILLE_LETTRES.test(m)) return { taille: m.toUpperCase(), index: [i] };
    if (/^\d{2}(?:[.,]5)?$/.test(m)) {
      const n = parseFloat(m.replace(',', '.'));
      if (categorie === 'chaussures' && n >= 35 && n <= 48) return { taille: m, index: [i] };
      if (categorie !== 'chaussures' && n >= 34 && n <= 56 && Number.isInteger(n)) return { taille: m, index: [i] };
    }
    if (/^\d{2}\/\d{2}$/.test(m)) return { taille: m, index: [i] };
  }
  return null;
}

// ---------- Attributs (Couleur :, Taille :, Réf., Qté) ----------

const LIBELLES_ATTRIBUTS = [
  { cle: 'couleur', re: /\b(?:couleur|coloris|color|colour)\b\s*[:.]?\s*/i },
  { cle: 'taille', re: /\b(?:taille|size|pointure)\b\s*[:.]?\s*/i },
  { cle: 'reference', re: /\b(?:r[ée]f(?:[ée]rence)?|art(?:icle)? n°|sku)\b\.?\s*[:.]?\s*/i },
  { cle: 'quantite', re: /\b(?:qt[ée]|quantit[ée]|qty|nb)\b\.?\s*[:.]?\s*/i },
];

// Extrait les attributs étiquetés d'une ligne. Renvoie { attrs, reste }
export function extraireAttributs(ligne) {
  const positions = [];
  for (const l of LIBELLES_ATTRIBUTS) {
    const re = new RegExp(l.re.source, 'gi');
    let m;
    while ((m = re.exec(ligne))) positions.push({ cle: l.cle, debut: m.index, finLibelle: m.index + m[0].length });
  }
  positions.sort((a, b) => a.debut - b.debut);
  const attrs = {};
  const retraits = [];
  positions.forEach((p, i) => {
    const limite = i + 1 < positions.length ? positions[i + 1].debut : ligne.length;
    let brut = ligne.slice(p.finLibelle, limite);
    const coupe = brut.search(/\s{2,}|\s[|;]\s?|\s-\s/);
    if (coupe >= 0) brut = brut.slice(0, coupe);
    brut = brut.replace(/[\s,;|]+$/, '');
    let utilise = '';
    if (p.cle === 'taille') {
      const m = /^(W\s?\d{2}\s?L\s?\d{2}|W\d{2}\s+L\d{2}|taille unique|\d{2}\/\d{2}|\d{2}(?:[.,]5)?|XXXS|XXS|XS|XXXL|XXL|XL|2XL|3XL|S|M|L|TU|[^\s]+)/i.exec(brut);
      if (m) { utilise = m[0]; attrs.taille = /^[a-z]+$/i.test(m[0]) && m[0].length <= 4 ? m[0].toUpperCase() : m[0].replace(/\s+/g, ' ').toUpperCase(); }
    } else if (p.cle === 'couleur') {
      const c = trouverCouleur(brut);
      // Sur une ligne d'attributs on consomme toute la valeur ; sinon juste la couleur trouvée
      utilise = brut;
      if (c) attrs.couleur = c.couleur;
      else if (brut) attrs.couleurBrute = brut;
    } else if (p.cle === 'quantite') {
      const m = /^\d{1,3}/.exec(brut);
      if (m) { utilise = m[0]; attrs.quantite = Number(m[0]); }
    } else if (p.cle === 'reference') {
      const m = /^[^\s]+/.exec(brut);
      if (m) { utilise = m[0]; attrs.reference = m[0]; }
    }
    retraits.push([p.debut, p.finLibelle + utilise.length]);
  });
  let reste = ligne;
  for (const [a, b] of retraits.sort((x, y) => y[0] - x[0])) reste = reste.slice(0, a) + ' ' + reste.slice(b);
  return { attrs, reste: reste.replace(/\s+/g, ' ').trim() };
}

// ---------- Quantités ----------

// Analyse les quantités d'une ligne sans ses montants. Renvoie { quantite, lot, multiplie, reste }
function extraireQuantite(texte) {
  let reste = texte;
  let quantite = null;
  let lot = null;
  let multiplie = false;
  let m;
  // « LOT DE 3 », « LOT 3 », « LOT3 »
  if ((m = /\blot\s*(?:de\s*)?(\d{1,2})\b/i.exec(reste))) {
    lot = Number(m[1]);
    reste = reste.replace(m[0], ' ');
  }
  // « 2 x » ou « 2x » devant le prix
  if ((m = /(^|\s)(\d{1,2})\s?[x×*]\s*$/i.exec(reste)) || (m = /(^|\s)(\d{1,2})\s?[x×]\s/i.exec(reste + ' '))) {
    quantite = Number(m[2]);
    multiplie = true;
    reste = reste.replace(new RegExp(m[2] + '\\s?[x×*]', 'i'), ' ');
  }
  // « x2 » / « X3 » : lot si collé à un mot au pluriel, sinon quantité
  if ((m = /(\S+)\s+[x×](\d{1,2})\b/i.exec(reste)) || (m = /^()\s*[x×](\d{1,2})\b/i.exec(reste))) {
    const motAvant = simplifier(m[1] || '');
    const n = Number(m[2]);
    const pluriel = /[a-z]{3,}(s|x)$/.test(motAvant);
    if (!lot && (pluriel || /\blot\b/i.test(texte))) lot = n;
    else if (!quantite) { quantite = n; multiplie = true; }
    reste = reste.replace(new RegExp('[x×]' + m[2] + '\\b', 'i'), ' ');
  }
  return { quantite, lot, multiplie, reste: reste.replace(/\s+/g, ' ').trim() };
}

// Cherche une colonne quantité dans la ligne brute : un petit entier encadré de grands espaces
function colonneQuantite(ligneBrute, montants) {
  if (!montants.length) return null;
  const avant = ligneBrute.slice(0, montants[0].debut);
  const m = /\s{2,}(\d{1,2})\s{2,}$/.exec(avant) || /\s{2,}(\d{1,2})\s+$/.exec(avant);
  if (!m) return null;
  const n = Number(m[1]);
  if (n < 1 || n > 20) return null;
  return { quantite: n, debut: m.index, fin: m.index + m[0].length };
}

// ---------- Parfums ----------

export function trouverConcentration(texte) {
  const t = simplifier(texte);
  for (const c of CONCENTRATIONS) if (c.motif.test(t)) return c.valeur;
  return null;
}

function trouverContenance(texte) {
  const t = simplifier(texte);
  const re = /(\d+(?:[.,]\d+)?)\s?ml\b/g;
  let max = null;
  let m;
  while ((m = re.exec(t))) {
    const v = Number(m[1].replace(',', '.'));
    if (max === null || v > max) max = v;
  }
  return max;
}

// Retire concentration, contenance et mots de vaporisateur d'un nom de parfum
function nettoyerNomParfum(s) {
  return s
    .replace(/\b(eau de parfum|eau de toilette|eau de cologne|extrait de parfum|extrait|parfum|cologne|edp|edt)\b/gi, ' ')
    .replace(/\b(vaporisateur|spray|vapo|flacon|recharge(able)?)\b/gi, ' ')
    .replace(/\+?\s*\d+(?:[.,]\d+)?\s?ml\b/gi, ' ')
    .replace(/\s+\+\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:-]+|[\s,;:+-]+$/g, '')
    .trim();
}

function analyserParfum(texte) {
  const incertain = [];
  const segments = texte.split(/\s+[-–—|]\s+/).map((s) => s.trim()).filter(Boolean);
  let marque = '';
  let nom = '';
  if (segments.length >= 2) {
    marque = enTitre(segments[0]);
    nom = nettoyerNomParfum(segments.slice(1).join(' '));
    if (!nom) nom = nettoyerNomParfum(segments[1]);
  } else {
    // Premiers mots en majuscules = marque
    const mots = texte.split(/\s+/);
    const marqueMots = [];
    for (const m of mots) {
      if (/^[A-ZÀ-Þ&'.]{2,}$/.test(m) && !/^(EDP|EDT|ML)$/.test(m)) marqueMots.push(m);
      else break;
    }
    if (marqueMots.length && marqueMots.length < mots.length) {
      marque = enTitre(marqueMots.join(' '));
      nom = nettoyerNomParfum(mots.slice(marqueMots.length).join(' '));
      if (!nom) { nom = marque; marque = ''; }
      // Ligne entièrement en majuscules : la coupure marque/nom est une supposition
      if (marqueMots.length === mots.length || /^[^a-z]*$/.test(texte)) incertain.push('marque', 'nom');
    } else {
      nom = nettoyerNomParfum(texte);
      incertain.push('marque');
    }
  }
  if (nom === nom.toUpperCase()) nom = enTitre(nom);
  return { marque, nom, incertain };
}

// ---------- Marque d'un vêtement ----------

function marqueVetement(texte, enseigne) {
  if (enseigne && enseigne.type === 'propre') return { marque: enseigne.nom, incertain: false, retrait: null };
  const segments = texte.split(/\s+[-–—|]\s+/);
  if (segments.length >= 2 && segments[0].split(/\s+/).length <= 4 && !trouverCategorie(segments[0])) {
    return { marque: enTitre(segments[0].trim()), incertain: true, retrait: segments[0] };
  }
  const premier = texte.split(/\s+/)[0] || '';
  if (premier && /^[A-ZÀ-Þ]/.test(premier) && !trouverCategorie(premier) && !trouverCouleur(premier) && /[a-z]/i.test(premier)) {
    // Un seul mot ne suffit pas sur une ligne en majuscules : trop risqué
    if (texte === texte.toUpperCase()) return { marque: '', incertain: false, retrait: null };
    return { marque: enTitre(premier), incertain: true, retrait: premier };
  }
  return { marque: '', incertain: false, retrait: null };
}

// ---------- Classement d'une ligne ----------

function estLigneAttributs(ligne) {
  const { attrs, reste } = extraireAttributs(ligne);
  return Object.keys(attrs).length > 0 && !/[a-z]{3,}/i.test(reste.replace(/[€\d.,x×]/gi, ''));
}

function aDesLettres(s) {
  return /[a-zà-ÿ]{2,}/i.test(s);
}

// ---------- analyserFacture ----------

export function analyserFacture(texte, { source = 'texte-colle' } = {}) {
  const lignesBrutes = String(texte || '').replace(/\r\n?/g, '\n').split('\n');
  const lignes = lignesBrutes.map(normaliserLigne);
  const nonVides = lignes.filter((l) => l.trim());

  const enseigne = trouverEnseigne(nonVides);
  let magasin = enseigne ? enseigne.nom : null;
  if (!magasin) {
    const premiere = nonVides.find((l) => /^[A-ZÀ-Þ0-9&' .-]{3,}$/.test(l) && /[A-Z]{3,}/.test(l) && !/\d/.test(l));
    if (premiere) magasin = enTitre(premiere.trim());
  }
  const date = trouverDate(lignes.join('\n'));

  const brouillons = [];
  const ignorees = [];
  const remises = [];
  let total = null;
  let frais = 0;
  let enAttente = null; // ligne de nom en attente de son prix
  let dernier = null; // dernier article, ouvert aux attributs qui suivent

  const nouvelAttente = (ligne, origine) => ({ texte: ligne, origine, attrs: {} });

  for (let i = 0; i < lignes.length; i++) {
    const ligne = lignes[i];
    const brute = lignesBrutes[i].replace(/\s+$/, '').trim();
    if (!ligne.trim()) continue;
    const simple = simplifier(ligne);
    const montants = trouverMontants(ligne);
    const affichage = brute.replace(/\s+/g, ' ');

    // Ligne d'attributs (Couleur, Taille, Réf., Qté), éventuellement avec un prix
    if (estLigneAttributs(ligne.replace(/(-\s?)?€?\s?\d+[.,]\d{2}\s?€?/g, ' '))) {
      const { attrs } = extraireAttributs(ligne.replace(/(-\s?)?€?\s?\d+[.,]\d{2}\s?€?/g, ' '));
      if (enAttente) Object.assign(enAttente.attrs, attrs);
      else if (dernier) appliquerAttributs(dernier, attrs);
      if (!montants.length) continue;
      // Ligne « Qté 1   35,95 € » : c'est le prix de la ligne en attente
      if (enAttente) {
        dernier = creerBrouillon(enAttente.texte, enAttente.origine, enAttente.attrs, montants, { multiplie: false }, enseigne);
        brouillons.push(dernier);
        enAttente = null;
      }
      continue;
    }

    if (!montants.length) {
      // Lignes sans montant : métadonnées ou nom d'article en attente
      if (ENTETES_COLONNES.test(simple.replace(/[^a-z\s]/g, ' '))) continue;
      if (trouverDate(ligne) || /\d{5,}/.test(ligne)) { enAttente = null; continue; }
      if (enseigne && simple.replace(/[^a-z&]/g, '') === simplifier(enseigne.nom).replace(/[^a-z&]/g, '')) continue;
      if (MOTIFS_META.test(simple) && !trouverCategorie(ligne) && !MOTS_PARFUM.test(simple)) continue;
      if (!aDesLettres(ligne)) continue;
      // Deux lignes de nom à la suite : la première peut être la marque (« Nike Sportswear »)
      enAttente = nouvelAttente(ligne, affichage);
      dernier = null;
      continue;
    }

    const valeurFinale = montants[montants.length - 1].valeur;

    // Remise
    if (MOTIFS_REMISE.test(simple) || (valeurFinale < 0 && !MOTIFS_IGNORES.test(simple))) {
      remises.push({ ligne: affichage, montant: -Math.abs(valeurFinale), simple });
      enAttente = null;
      continue;
    }

    // Lignes ignorées : total, paiement, frais, échantillons offerts
    const gratuitOffert = valeurFinale === 0 && MOTIFS_GRATUIT.test(simple);
    if (MOTIFS_IGNORES.test(simple) || gratuitOffert) {
      if (MOTIFS_TOTAL.test(simple) && !MOTIFS_PAS_TOTAL.test(simple) && valeurFinale > 0) total = valeurFinale;
      else if (MOTIFS_FRAIS.test(simple) && !MOTIFS_TOTAL.test(simple) && valeurFinale > 0) frais += valeurFinale;
      ignorees.push(affichage);
      enAttente = null;
      dernier = null;
      continue;
    }

    // Ligne d'article
    let texteLigne = ligne;
    const colonne = colonneQuantite(brute.replace(/\t/g, '   '), trouverMontants(normaliserLigne(brute).replace(/\t/g, '   ')));
    // Retire les montants
    for (const m of [...montants].reverse()) texteLigne = texteLigne.slice(0, m.debut) + ' ' + texteLigne.slice(m.fin);
    texteLigne = texteLigne.replace(/\s+/g, ' ').trim();
    if (colonne) texteLigne = texteLigne.replace(new RegExp('\\s' + colonne.quantite + '$'), '').trim();
    const q = extraireQuantite(texteLigne);
    if (colonne && !q.quantite) q.quantite = colonne.quantite;
    const { attrs, reste } = extraireAttributs(q.reste);
    const residuNom = nettoyerResidu(reste);

    let texteNom = q.reste;
    let origine = affichage;
    let attrsTotal = attrs;
    if (enAttente) {
      const attenteMotCle = trouverCategorie(enAttente.texte) || MOTS_PARFUM.test(simplifier(enAttente.texte));
      const residuMotCle = trouverCategorie(residuNom) || MOTS_PARFUM.test(simplifier(residuNom));
      if (!residuNom) {
        texteNom = enAttente.texte + ' ' + q.reste;
        origine = enAttente.origine;
        attrsTotal = { ...enAttente.attrs, ...attrs };
      } else if (attenteMotCle && !residuMotCle) {
        // Ligne coupée en deux par l'OCR
        texteNom = enAttente.texte + ' ' + q.reste;
        origine = enAttente.origine + ' ' + affichage;
        attrsTotal = { ...enAttente.attrs, ...attrs };
      } else if (!attenteMotCle && !residuMotCle && !/\d/.test(enAttente.texte)) {
        // Nom sans mot-clé au-dessus : on le garde devant (ex. marque sur la ligne précédente)
        texteNom = enAttente.texte + ' - ' + q.reste;
        origine = enAttente.origine + ' ' + affichage;
        attrsTotal = { ...enAttente.attrs, ...attrs };
      }
    } else if (!residuNom) {
      // Montant seul sans nom : on le note sans rien créer
      ignorees.push(affichage);
      continue;
    }

    dernier = creerBrouillon(texteNom, origine, attrsTotal, montants, q, enseigne);
    brouillons.push(dernier);
    enAttente = null;
  }

  appliquerRemises(brouillons, remises);

  for (const b of brouillons) {
    b.prix = b.prix === null ? null : centimes(b.prix);
    delete b._mots;
  }
  const sommeLignes = centimes(brouillons.reduce((s, b) => s + (b.prix || 0) * (b.quantite || 1), 0));
  frais = centimes(frais);
  const controle = {
    sommeLignes,
    frais,
    total,
    ecart: total === null ? null : centimes(total - sommeLignes - frais),
  };

  return {
    facture: { magasin, date, total, source },
    brouillons,
    ignorees,
    controle,
  };
}

function nettoyerResidu(s) {
  return s.replace(/(^|\s)[x×*](?=\s|$)/gi, ' ').replace(/[€\d.,:;()/]+/g, ' ').replace(/(^|\s)-+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
}

function appliquerAttributs(b, attrs) {
  if (attrs.couleur && !b.couleur) { b.couleur = attrs.couleur; b.incertain = b.incertain.filter((c) => c !== 'couleur'); }
  if (attrs.taille && !b.taille) { b.taille = attrs.taille; }
  if (attrs.taille && b.incertain.includes('taille')) { b.taille = attrs.taille; b.incertain = b.incertain.filter((c) => c !== 'taille'); }
  if (attrs.reference && !b.reference) b.reference = attrs.reference;
  if (attrs.quantite && attrs.quantite > 1 && b.quantite === 1) {
    // « Quantité : 2 » sous un prix de ligne : on garde le prix unitaire
    b.prix = b.prix === null ? null : b.prix / attrs.quantite;
    b.quantite = attrs.quantite;
  }
}

function creerBrouillon(texteNom, ligneSource, attrs, montants, q, enseigne) {
  const incertain = [];
  const simple = simplifier(texteNom);
  const valeurs = montants.map((m) => m.valeur).filter((v) => v >= 0);
  let quantite = q.quantite || attrs.quantite || 1;
  let prix = null;
  if (valeurs.length) {
    const dernierMontant = valeurs[valeurs.length - 1];
    if (quantite > 1 && valeurs.length >= 2 && Math.abs(valeurs[0] * quantite - dernierMontant) < 0.02) prix = valeurs[0];
    else if (quantite > 1 && q.multiplie && valeurs.length === 1) prix = dernierMontant;
    else prix = dernierMontant / quantite;
  }

  // Parfum ?
  if (MOTS_PARFUM.test(simple)) {
    const { attrs: a2, reste } = extraireAttributs(texteNom);
    void a2;
    const p = analyserParfum(reste);
    return {
      type: 'parfum',
      nom: p.nom,
      marque: p.marque,
      concentration: trouverConcentration(texteNom),
      contenanceMl: trouverContenance(texteNom),
      prix,
      quantite,
      ligneSource,
      incertain: p.incertain,
    };
  }

  // Vêtement
  const { attrs: inline, reste: sansAttrs } = extraireAttributs(texteNom);
  const tous = { ...attrs, ...inline };
  let nomTexte = sansAttrs;
  const categorie = trouverCategorie(nomTexte);
  if (!categorie) incertain.push('categorie');

  // Marque
  const mq = marqueVetement(nomTexte, enseigne);
  if (mq.retrait) nomTexte = nomTexte.replace(mq.retrait, ' ').replace(/^\s*[-–—|]\s*/, '');
  if (mq.incertain) incertain.push('marque');

  // Couleur
  let couleur = tous.couleur || null;
  {
    const c = trouverCouleur(nomTexte);
    if (c) {
      nomTexte = (nomTexte.slice(0, c.debut) + ' ' + nomTexte.slice(c.fin));
      if (!couleur) { couleur = c.couleur; incertain.push('couleur'); }
    }
  }

  // Taille
  let taille = tous.taille || null;
  let mots = nomTexte.split(/\s+/).filter(Boolean);
  if (!taille) {
    const t = trouverTailleSansLibelle(mots, categorie);
    if (t) {
      taille = t.taille;
      mots = mots.filter((_, i) => !t.index.includes(i));
      incertain.push('taille');
    }
  }
  nomTexte = mots.join(' ');
  // Ménage : segments vides, tirets orphelins, références
  nomTexte = nomTexte.replace(/\s+[-–—|]\s*$/, '').replace(/^\s*[-–—|]\s+/, '').replace(/\s+[-–—|](\s+[-–—|])+/g, ' -')
    .replace(/\s+[-–—|]\s+/g, ' - ').replace(/\s+/g, ' ').trim();
  let nom = enPhrase(nomTexte.replace(/\s+-\s+/g, ' ')) || enPhrase(texteNom);
  if (q.lot) nom = `${nom} (lot de ${q.lot})`;

  let qte = quantite;
  return {
    type: 'vetement',
    nom,
    categorie: categorie || 'autre',
    marque: mq.marque || '',
    couleur,
    taille,
    prix,
    quantite: qte,
    ligneSource,
    incertain,
    ...(tous.reference ? { reference: tous.reference } : {}),
  };
}

const MOTS_VIDES = new Set(['remise', 'remises', 'reduction', 'promo', 'promotion', 'rabais', 'sur', 'les', 'des', 'the', 'pour', 'avec', 'discount', 'coupon', 'article', 'eur']);

function motsSignificatifs(s) {
  return simplifier(s).split(/[^a-z0-9]+/).filter((m) => m.length >= 3 && !MOTS_VIDES.has(m) && !/^\d+$/.test(m));
}

function appliquerRemises(brouillons, remises) {
  if (!brouillons.length) return;
  for (const r of remises) {
    const montant = Math.abs(r.montant);
    const globale = MOTIFS_REMISE_GLOBALE.test(r.simple);
    let cible = null;
    if (!globale) {
      const mots = motsSignificatifs(r.ligne.replace(/-?\s?€?\s?\d+[.,]\d{2}\s?€?/g, ' ').replace(/\d+\s?%/g, ' '));
      cible = brouillons.find((b) => {
        const mb = motsSignificatifs(b.ligneSource + ' ' + b.nom);
        return mots.some((m) => mb.includes(m));
      });
      if (!cible) cible = brouillons[brouillons.length - 1];
    }
    if (cible) {
      if (cible.prix !== null) cible.prix = Math.max(0, cible.prix - montant / (cible.quantite || 1));
    } else {
      // Remise globale : répartie au prorata, prix incertains
      const base = brouillons.reduce((s, b) => s + (b.prix || 0) * (b.quantite || 1), 0);
      if (base <= 0) continue;
      for (const b of brouillons) {
        if (b.prix === null) continue;
        b.prix = b.prix - (montant * b.prix) / base;
        if (!b.incertain.includes('prix')) b.incertain.push('prix');
      }
    }
  }
}

// ---------- Reconstruction des lignes d'un PDF (fragments pdf.js) ----------

// items : [{ str, x, y, largeur, hauteur }] (y vers le haut, comme dans pdf.js)
export function reconstruireLignes(items, tolerance = 3) {
  const frag = items.filter((it) => it.str && it.str.trim() !== '' || (it.str === ' '));
  const lignes = [];
  for (const it of frag) {
    let ligne = lignes.find((l) => Math.abs(l.y - it.y) <= tolerance);
    if (!ligne) { ligne = { y: it.y, items: [] }; lignes.push(ligne); }
    ligne.items.push(it);
  }
  lignes.sort((a, b) => b.y - a.y);
  return lignes.map((l) => {
    l.items.sort((a, b) => a.x - b.x);
    let texte = '';
    let finPrecedente = null;
    for (const it of l.items) {
      if (finPrecedente !== null) {
        const ecart = it.x - finPrecedente;
        const hauteur = it.hauteur || 10;
        if (ecart > hauteur * 1.5) texte += '   ';
        else if (ecart > hauteur * 0.15 && !texte.endsWith(' ') && !it.str.startsWith(' ')) texte += ' ';
      }
      texte += it.str;
      finPrecedente = it.x + (it.largeur || 0);
    }
    return texte.replace(/\s+$/, '');
  }).filter((t) => t.trim());
}

// =====================================================================
// Fiches parfum Fragrantica
// =====================================================================

// Libellés anglais et français, à corriger après le premier test réel
export const LIBELLES_FICHE = {
  accords: [/^main accords$/i, /^accords principaux$/i, /^accords$/i],
  tete: [/^top notes?$/i, /^notes? de t[eê]te$/i],
  coeur: [/^(middle|heart) notes?$/i, /^notes? de c(?:œ|oe)ur$/i],
  fond: [/^base notes?$/i, /^notes? de fond$/i],
  pyramide: [/^(fragrance|perfume) notes$/i, /^perfume pyramid$/i, /^pyramide olfactive$/i, /^notes$/i],
  publics: [
    { re: /\bfor women and men\b|\bfor men and women\b|\bpour (femme et homme|homme et femme)\b|\bpour (femmes et hommes|hommes et femmes)\b/i, valeur: 'mixte' },
    { re: /\bfor men\b|\bpour (homme|hommes)\b/i, valeur: 'homme' },
    { re: /\bfor women\b|\bpour (femme|femmes)\b/i, valeur: 'femme' },
  ],
  descriptionEn: /(?:^|[\s.])by (.+?) is an? (.+?) fragrance for (women and men|men and women|men|women)\b/i,
  descriptionFr: /(?:^|[\s.])de (.+?) est un parfum (.+?) pour (femme et homme|homme et femme|femmes et hommes|hommes et femmes|homme|femme|hommes|femmes)\b/i,
  lancement: [/(?:^|[.!]\s*)([^.]+?) was launched in (\d{4})/i, /(?:^|[.!]\s*)([^.]+?) a été lancée? en (\d{4})/i, /(?:^|[.!]\s*)([^.]+?) est sorti en (\d{4})/i],
  nez: [/the noses? behind this fragrance (?:is|are) (.+?)\.(?:\s|$)/i, /les? nez derri[eè]re ce parfum (?:est|sont) (.+?)\.(?:\s|$)/i],
  notesTete: [/top notes? (?:are|is) ([^;.]+)/i, /les notes? de t[eê]te (?:sont|est) ([^;.]+)/i],
  notesCoeur: [/(?:middle|heart) notes? (?:are|is) ([^;.]+)/i, /les notes? de c(?:œ|oe)ur (?:sont|est) ([^;.]+)/i],
  notesFond: [/base notes? (?:are|is) ([^;.]+)/i, /les notes? de fond (?:sont|est) ([^;.]+)/i],
  notesSansNiveau: [/(?:^|[.\s])notes? (?:are|is|include) ([^;.]+)/i, /(?:^|[.\s])les notes (?:sont|incluent) ([^;.]+)/i],
  bruit: [
    /^\d{1,2}[:.]\d{2}\b/, /fragrantica\.(com|fr)/i, /\b(rating|votes?|note moyenne|avis|reviews?|longevity|long[eé]vit[eé]|sillage|projection|gender|genre|price value|rapport qualit[eé]|advert|publicit[eé]|sponsored|sign in|log in|se connecter|search|rechercher|newsletter|cookies?)\b/i,
    /^(menu|perfumes|parfums|news|forum|designers|marques|notes|community|communaut[eé]|home|accueil|\W+)$/i,
    /out of 5|sur 5/i, /\d+%$/, /^[\d\s.,%]+$/,
  ],
};

// Notes : anglais → français (les clés servent aussi à découper les lignes)
export const TRADUCTION_NOTES = {
  'bergamot': 'bergamote', 'grapefruit': 'pamplemousse', 'lemon': 'citron', 'mandarin orange': 'mandarine',
  'mandarin': 'mandarine', 'lavender': 'lavande', 'sage': 'sauge', 'clary sage': 'sauge sclarée', 'mint': 'menthe',
  'pepper': 'poivre', 'pink pepper': 'poivre rose', 'black pepper': 'poivre noir', 'cardamom': 'cardamome',
  'cinnamon': 'cannelle', 'nutmeg': 'muscade', 'ginger': 'gingembre', 'jasmine': 'jasmin', 'geranium': 'géranium',
  'vetiver': 'vétiver', 'cedar': 'cèdre', 'sandalwood': 'bois de santal', 'leather': 'cuir', 'tobacco': 'tabac',
  'amber': 'ambre', 'vanilla': 'vanille', 'tonka bean': 'fève tonka', 'benzoin': 'benjoin', 'incense': 'encens',
  'musk': 'musc', 'white musk': 'musc blanc', 'iris': 'iris', 'orris root': 'racine d\'iris', 'rose': 'rose',
  'patchouli': 'patchouli', 'oud': 'oud', 'agarwood (oud)': 'oud', 'neroli': 'néroli', 'orange blossom': 'fleur d\'oranger',
  'lime': 'citron vert', 'orange': 'orange', 'bitter orange': 'orange amère', 'apple': 'pomme', 'pineapple': 'ananas',
  'pear': 'poire', 'blackcurrant': 'cassis', 'black currant': 'cassis', 'saffron': 'safran', 'violet': 'violette',
  'violet leaf': 'feuille de violette', 'ambroxan': 'ambroxan', 'ambergris': 'ambre gris', 'labdanum': 'labdanum',
  'oakmoss': 'mousse de chêne', 'oak moss': 'mousse de chêne', 'coffee': 'café', 'cacao': 'cacao', 'cocoa': 'cacao',
  'rum': 'rhum', 'honey': 'miel', 'elemi': 'élémi', 'coconut': 'noix de coco', 'lily of the valley': 'muguet',
  'magnolia': 'magnolia', 'tuberose': 'tubéreuse', 'ylang-ylang': 'ylang-ylang', 'cypress': 'cyprès',
  'juniper': 'genièvre', 'juniper berries': 'baies de genièvre', 'rosemary': 'romarin', 'basil': 'basilic',
  'thyme': 'thym', 'almond': 'amande', 'caramel': 'caramel', 'praline': 'praliné', 'sea notes': 'notes marines',
  'guaiac wood': 'bois de gaïac', 'birch': 'bouleau', 'cashmeran': 'cashmeran', 'ambrette': 'ambrette',
  'cashmere wood': 'bois de cachemire', 'woody notes': 'notes boisées', 'olibanum': 'oliban', 'myrrh': 'myrrhe',
  'cumin': 'cumin', 'clove': 'clou de girofle', 'star anise': 'anis étoilé', 'licorice': 'réglisse',
  'heliotrope': 'héliotrope', 'peony': 'pivoine', 'freesia': 'freesia', 'water notes': 'notes aquatiques',
  'aldehydes': 'aldéhydes', 'petitgrain': 'petit-grain', 'yuzu': 'yuzu', 'pimento': 'piment', 'chili pepper': 'piment',
  'whiskey': 'whisky', 'cognac': 'cognac', 'tea': 'thé', 'green tea': 'thé vert', 'fig': 'figue', 'fig leaf': 'feuille de figuier',
  'plum': 'prune', 'raspberry': 'framboise', 'strawberry': 'fraise', 'peach': 'pêche', 'cherry': 'cerise',
  'styrax': 'styrax', 'tolu balsam': 'baume de tolu', 'pine': 'pin', 'fir': 'sapin', 'moss': 'mousse',
  'calone': 'calone', 'lotus': 'lotus', 'mimosa': 'mimosa', 'osmanthus': 'osmanthus', 'gardenia': 'gardénia',
  'cedarwood': 'cèdre', 'virginia cedar': 'cèdre de Virginie', 'atlas cedar': 'cèdre de l\'Atlas',
};

export const TRADUCTION_ACCORDS = {
  'woody': 'boisé', 'warm spicy': 'épicé chaud', 'fresh spicy': 'épicé frais', 'soft spicy': 'épicé doux',
  'amber': 'ambré', 'citrus': 'agrumes', 'aromatic': 'aromatique', 'musky': 'musqué', 'floral': 'floral',
  'white floral': 'floral blanc', 'yellow floral': 'floral jaune', 'fresh': 'frais', 'powdery': 'poudré',
  'sweet': 'sucré', 'fruity': 'fruité', 'leather': 'cuir', 'vanilla': 'vanillé', 'earthy': 'terreux',
  'aquatic': 'aquatique', 'marine': 'marin', 'green': 'vert', 'rose': 'rose', 'lavender': 'lavande',
  'smoky': 'fumé', 'balsamic': 'balsamique', 'tobacco': 'tabac', 'patchouli': 'patchouli', 'iris': 'iris',
  'oud': 'oud', 'ozonic': 'ozonique', 'salty': 'salé', 'honey': 'miel', 'coffee': 'café', 'lactonic': 'lacté',
  'tropical': 'tropical', 'animalic': 'animal', 'mossy': 'mousse', 'herbal': 'herbacé', 'violet': 'violette',
  'cherry': 'cerise', 'coconut': 'noix de coco', 'almond': 'amande', 'caramel': 'caramel', 'chocolate': 'chocolat',
  'cacao': 'cacao', 'rum': 'rhum', 'whiskey': 'whisky', 'metallic': 'métallique', 'mineral': 'minéral',
  'tuberose': 'tubéreuse', 'conifer': 'conifère', 'camphor': 'camphré', 'soapy': 'savonneux', 'aldehydic': 'aldéhydé',
  'beeswax': 'cire d\'abeille', 'cinnamon': 'cannelle', 'nutty': 'noisette', 'savory': 'salé', 'sour': 'acidulé',
  'bitter': 'amer', 'oriental': 'oriental', 'gourmand': 'gourmand', 'chypre': 'chypré', 'fougere': 'fougère',
};

// Notes françaises de base (autocomplétion et découpage des fiches françaises)
export const NOTES_DE_BASE = ['bergamote', 'citron', 'pamplemousse', 'néroli', 'lavande', 'sauge', 'menthe', 'poivre',
  'cardamome', 'gingembre', 'iris', 'rose', 'jasmin', 'géranium', 'vétiver', 'cèdre', 'santal', 'patchouli', 'oud',
  'cuir', 'tabac', 'ambre', 'vanille', 'fève tonka', 'benjoin', 'encens', 'musc'];

const FAMILLES_PAR_MOT = {
  amber: 'ambre', oriental: 'ambre', ambre: 'ambre', ambree: 'ambre', ambre_: 'ambre', orientale: 'ambre',
  aromatic: 'aromatique', aromatique: 'aromatique',
  citrus: 'hesperide', hesperide: 'hesperide', agrumes: 'hesperide', hesperidee: 'hesperide',
  woody: 'boise', boise: 'boise', boisee: 'boise',
  floral: 'floral', florale: 'floral', fleurie: 'floral',
  chypre: 'chypre', chypree: 'chypre',
  leather: 'cuir', cuir: 'cuir', cuire: 'cuir',
  fougere: 'fougere',
  gourmand: 'gourmand', gourmande: 'gourmand',
  aquatic: 'aquatique', aquatique: 'aquatique',
};

export const MARQUES_PARFUM_CONNUES = ['Dior', 'Christian Dior', 'Chanel', 'Guerlain', 'Hermès', 'Yves Saint Laurent',
  'Giorgio Armani', 'Armani', 'Prada', 'Paco Rabanne', 'Rabanne', 'Jean Paul Gaultier', 'Tom Ford', 'Creed',
  'Maison Francis Kurkdjian', 'Louis Vuitton', 'Le Labo', 'Diptyque', 'Byredo', 'Lancôme', 'Givenchy', 'Versace',
  'Dolce&Gabbana', 'Dolce & Gabbana', 'Hugo Boss', 'Azzaro', 'Montblanc', 'Calvin Klein', 'Valentino', 'Burberry',
  'Narciso Rodriguez', 'Mugler', 'Kenzo', 'Issey Miyake', 'Lattafa', 'Parfums de Marly', 'Xerjoff', 'Initio',
  'Amouage', 'Serge Lutens', 'Frederic Malle', 'Acqua di Parma', 'Bvlgari', 'Cartier', 'Viktor&Rolf',
  'Carolina Herrera', 'Ralph Lauren', 'Davidoff', 'Lacoste', 'Maison Margiela', 'Juliette Has a Gun', 'Nishane',
  'Montale', 'Mancera', 'Zara', 'Abercrombie & Fitch', 'Jo Malone London', 'Penhaligon\'s', 'Kilian', 'By Kilian'];

const correspond = (ligne, motifs) => motifs.some((re) => re.test(ligne.trim()));

// Retire les lignes en double (captures qui se chevauchent), en gardant la première
export function dedoublonnerLignes(lignes) {
  const vues = new Set();
  const res = [];
  for (const l of lignes) {
    const cle = simplifier(l).replace(/\s+/g, ' ').trim();
    if (!cle) continue;
    if (vues.has(cle)) continue;
    vues.add(cle);
    res.push(l);
  }
  return res;
}

function traduireNote(note) {
  const cle = simplifier(note).replace(/\s+/g, ' ').trim();
  for (const [en, fr] of Object.entries(TRADUCTION_NOTES)) if (simplifier(en) === cle) return fr;
  return note.trim().toLowerCase();
}

function traduireAccord(accord) {
  const cle = simplifier(accord).replace(/\s+/g, ' ').trim();
  for (const [en, fr] of Object.entries(TRADUCTION_ACCORDS)) if (simplifier(en) === cle) return fr;
  return accord.trim().toLowerCase();
}

// « Bergamot, Cardamom and Pink Pepper » → ['bergamote', 'cardamome', 'poivre rose']
function decouperListe(s) {
  return s.replace(/\s+/g, ' ')
    .split(/\s*,\s*|\s+and\s+|\s+et\s+|\s*;\s*/i)
    .map((x) => x.replace(/^(and|et)\s+/i, '').trim())
    .filter((x) => x && x.length < 40)
    .map(traduireNote);
}

// Toutes les notes connues (anglais + français), pour découper une ligne de pyramide
const NOTES_CONNUES = [...new Set([
  ...Object.keys(TRADUCTION_NOTES), ...Object.values(TRADUCTION_NOTES), ...NOTES_DE_BASE,
].map((n) => simplifier(n)))].sort((a, b) => b.split(' ').length - a.split(' ').length || b.length - a.length);

// Découpe « Pink Pepper Tonka Bean » en notes connues. Renvoie { notes, ambigu }
export function decouperLigneNotes(ligne) {
  const mots = ligne.replace(/[,;•·]/g, ' ').split(/\s+/).filter(Boolean);
  const notes = [];
  let inconnus = [];
  let ambigu = false;
  let i = 0;
  const viderInconnus = () => {
    if (inconnus.length) { notes.push(traduireNote(inconnus.join(' '))); ambigu = true; inconnus = []; }
  };
  while (i < mots.length) {
    let trouve = null;
    for (let n = Math.min(4, mots.length - i); n >= 1; n--) {
      const essai = simplifier(mots.slice(i, i + n).join(' '));
      if (NOTES_CONNUES.includes(essai)) { trouve = { n, texte: mots.slice(i, i + n).join(' ') }; break; }
    }
    if (trouve) {
      viderInconnus();
      notes.push(traduireNote(trouve.texte));
      i += trouve.n;
    } else {
      inconnus.push(mots[i]);
      i++;
    }
  }
  viderInconnus();
  return { notes, ambigu };
}

function familleDepuisGroupe(groupe) {
  const premier = simplifier(String(groupe || '').split(/[\s-]+/)[0]).replace(/[^a-z]/g, '');
  return FAMILLES_PAR_MOT[premier] || null;
}

// Sépare « Nom Marque » si la marque est connue
function separerTitre(titre, marquesConnues) {
  const t = simplifier(titre);
  const marques = [...marquesConnues].sort((a, b) => b.length - a.length);
  for (const m of marques) {
    const sm = simplifier(m);
    if (t.endsWith(' ' + sm)) return { nom: titre.slice(0, titre.length - m.length).trim(), marque: titre.slice(titre.length - m.length).trim() };
  }
  return null;
}

export function analyserFicheParfum(texte, { marquesConnues = [] } = {}) {
  const incertain = [];
  const brutes = String(texte || '').replace(/\r\n?/g, '\n').split('\n').map((l) => normaliserLigne(l).trim()).filter(Boolean);
  const dedoublonnees = dedoublonnerLignes(brutes);
  const ignorees = [];
  const lignes = [];
  for (const l of dedoublonnees) {
    if (correspond(l, LIBELLES_FICHE.bruit)) ignorees.push(l);
    else lignes.push(l);
  }
  const joint = lignes.join(' ').replace(/\s+/g, ' ');
  const resultat = {
    nom: '', marque: '', public: null, groupeOlfactif: '', famille: null, accords: [],
    notesTete: [], notesCoeur: [], notesFond: [], annee: null, nez: '', concentration: null,
  };

  // Description
  let desc = LIBELLES_FICHE.descriptionEn.exec(joint);
  let langue = 'en';
  if (!desc) { desc = LIBELLES_FICHE.descriptionFr.exec(joint); langue = desc ? 'fr' : null; }
  if (desc) {
    resultat.marque = desc[1].trim();
    resultat.groupeOlfactif = desc[2].trim();
    const p = desc[3].toLowerCase();
    resultat.public = /(women|femme).*(men|homme)|(men|homme).*(women|femme)/.test(p) ? 'mixte' : /women|femme/.test(p) ? 'femme' : 'homme';
  }

  // Nom : phrase de lancement, sinon titre
  for (const re of LIBELLES_FICHE.lancement) {
    const m = re.exec(joint);
    if (m) {
      resultat.annee = Number(m[2]);
      const candidat = m[1].replace(/^.*\b(?:fragrance|parfum)\.?\s*/i, '').replace(/^this is a new fragrance\.?\s*/i, '').replace(/^(c'est|il s'agit d')\s.*?\.\s*/i, '').trim();
      if (candidat && candidat.split(' ').length <= 8) resultat.nom = candidat;
      break;
    }
  }
  // Titre « Nom Marque for men »
  const ligneTitre = lignes.find((l) => /\b(for (women and men|men and women|men|women)|pour (femme et homme|homme et femme|homme|femme))$/i.test(l) && l.split(' ').length <= 12 && !/ is an? | est un /i.test(l));
  if (ligneTitre) {
    const sansPublic = ligneTitre.replace(/\s+(for (women and men|men and women|men|women)|pour (femme et homme|homme et femme|homme|femme))$/i, '').trim();
    if (!resultat.public) {
      const pub = LIBELLES_FICHE.publics.find((p) => p.re.test(ligneTitre));
      if (pub) resultat.public = pub.valeur;
    }
    if (resultat.marque && simplifier(sansPublic).endsWith(simplifier(resultat.marque))) {
      if (!resultat.nom) resultat.nom = sansPublic.slice(0, sansPublic.length - resultat.marque.length).trim();
    } else if (!resultat.marque) {
      const sep = separerTitre(sansPublic, [...marquesConnues, ...MARQUES_PARFUM_CONNUES]);
      if (sep) { resultat.nom = resultat.nom || sep.nom; resultat.marque = sep.marque; incertain.push('marque'); }
      else { resultat.nom = resultat.nom || sansPublic; incertain.push('nom', 'marque'); }
    }
  }
  // Repli : « Nom by Marque » sur une ligne courte
  if (!resultat.marque) {
    const l = lignes.find((x) => /^(.+?) (by|de) (.+)$/i.test(x) && x.split(' ').length <= 8);
    if (l) {
      const m = /^(.+?) (?:by|de) (.+)$/i.exec(l);
      resultat.nom = resultat.nom || m[1].trim();
      resultat.marque = m[2].trim();
      if (!incertain.includes('marque')) incertain.push('marque');
    }
  }
  if (desc && !resultat.nom) {
    // Nom = fin du texte qui précède « by Marque »
    const avant = joint.slice(0, desc.index).split(/[.!?]\s+/).pop().trim();
    const mots = avant.split(' ');
    resultat.nom = mots.slice(-3).join(' ');
    incertain.push('nom');
  }

  // Nez
  for (const re of LIBELLES_FICHE.nez) {
    const m = re.exec(joint);
    if (m) { resultat.nez = m[1].replace(/\s+and\s+/gi, ' et ').trim(); break; }
  }

  // Notes depuis la description
  const lireNotes = (motifs) => {
    for (const re of motifs) {
      const m = re.exec(joint);
      if (m) return decouperListe(m[1]);
    }
    return null;
  };
  const dTete = lireNotes(LIBELLES_FICHE.notesTete);
  const dCoeur = lireNotes(LIBELLES_FICHE.notesCoeur);
  const dFond = lireNotes(LIBELLES_FICHE.notesFond);

  // Pyramide (secours)
  const pyramide = { tete: [], coeur: [], fond: [], sans: [] };
  let ambiguPyramide = { tete: false, coeur: false, fond: false, sans: false };
  let section = null;
  const accords = [];
  let dansAccords = false;
  for (const l of lignes) {
    if (correspond(l, LIBELLES_FICHE.accords)) { dansAccords = true; section = null; continue; }
    if (correspond(l, LIBELLES_FICHE.tete)) { section = 'tete'; dansAccords = false; continue; }
    if (correspond(l, LIBELLES_FICHE.coeur)) { section = 'coeur'; dansAccords = false; continue; }
    if (correspond(l, LIBELLES_FICHE.fond)) { section = 'fond'; dansAccords = false; continue; }
    if (correspond(l, LIBELLES_FICHE.pyramide)) { section = 'sans'; dansAccords = false; continue; }
    const courte = l.length <= 25 && !/\d/.test(l) && l.split(' ').length <= 3 && !/[.:;]/.test(l);
    if (dansAccords) {
      if (courte && accords.length < 10) { accords.push(traduireAccord(l)); continue; }
      dansAccords = false;
    }
    if (section) {
      const estNote = l.length <= 80 && !/[.:;]/.test(l) && !/\d/.test(l) && !/ is an? | est un | by /i.test(l);
      if (!estNote) { section = null; continue; }
      const { notes, ambigu } = decouperLigneNotes(l);
      pyramide[section].push(...notes);
      if (ambigu) ambiguPyramide[section] = true;
    }
  }
  resultat.accords = accords;

  const choisir = (cle, champ, depuisDesc) => {
    if (depuisDesc && depuisDesc.length) { resultat[champ] = depuisDesc; return; }
    if (pyramide[cle].length) {
      resultat[champ] = [...new Set(pyramide[cle])];
      if (ambiguPyramide[cle]) incertain.push(champ);
    }
  };
  choisir('tete', 'notesTete', dTete);
  choisir('coeur', 'notesCoeur', dCoeur);
  choisir('fond', 'notesFond', dFond);

  // Fiche sans niveaux : tout en cœur, incertain
  if (!resultat.notesTete.length && !resultat.notesCoeur.length && !resultat.notesFond.length) {
    let sans = null;
    for (const re of LIBELLES_FICHE.notesSansNiveau) { const m = re.exec(joint); if (m) { sans = decouperListe(m[1]); break; } }
    if (!sans && pyramide.sans.length) sans = [...new Set(pyramide.sans)];
    if (sans && sans.length) { resultat.notesCoeur = sans; incertain.push('notesCoeur'); }
  }

  // Groupe et famille
  resultat.famille = familleDepuisGroupe(resultat.groupeOlfactif);
  resultat.concentration = /\b(eau de parfum|eau de toilette|cologne|parfum|extrait|edp|edt|elixir)\b/i.test(resultat.nom) ? trouverConcentration(resultat.nom) : null;
  if (!desc) incertain.push('groupeOlfactif');
  void langue;

  return { parfum: resultat, incertain: [...new Set(incertain)], ignorees };
}

// Clé de comparaison pour repérer un parfum déjà présent (sans accents, casse ni concentration)
export function cleParfum(marque, nom) {
  const s = (x) => simplifier(x).replace(/\b(eau de parfum|eau de toilette|eau de cologne|extrait de parfum|extrait|parfum|cologne|edp|edt)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ').trim();
  return s(marque) + '|' + s(nom);
}
