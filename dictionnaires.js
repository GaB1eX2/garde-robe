// Dictionnaires et outils de texte (catégories, couleurs, notes). Module pur.

export const CATEGORIES = {
  haut: ['t-shirt', 'tee-shirt', 'tee', 'polo', 'chemise', 'surchemise', 'pull', 'sweat', 'sweat-shirt', 'hoodie', 'gilet', 'cardigan', 'débardeur', 'top'],
  bas: ['jean', 'pantalon', 'chino', 'cargo', 'short', 'bermuda', 'jogging', 'jogger'],
  veste: ['veste', 'blouson', 'manteau', 'parka', 'doudoune', 'trench', 'blazer', 'bomber', 'coupe-vent'],
  chaussures: ['baskets', 'sneakers', 'chaussures', 'bottes', 'bottines', 'boots', 'mocassins', 'derbies', 'sandales', 'claquettes'],
  chaussettes: ['chaussettes', 'chaussette', 'socquettes', 'mi-bas'],
  accessoire: ['ceinture', 'casquette', 'bonnet', 'écharpe', 'gants', 'montre', 'lunettes', 'sac', 'sacoche', 'cravate', 'portefeuille'],
};

// Sous-vêtements : pas suivis par l'app (seules les chaussettes le sont)
const SOUS_VETEMENTS = /\b(sous-vetements?|sous vetements?|boxers?|calecons?|slips?|culottes?|strings?|soutiens?-gorge|brassieres?|maillots? de corps|lingerie|shorty)\b/;

export function estSousVetement(texte) {
  return SOUS_VETEMENTS.test(simplifier(texte));
}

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

// Notes françaises de base (autocomplétion)
export const NOTES_DE_BASE = ['bergamote', 'citron', 'pamplemousse', 'néroli', 'lavande', 'sauge', 'menthe', 'poivre',
  'cardamome', 'gingembre', 'iris', 'rose', 'jasmin', 'géranium', 'vétiver', 'cèdre', 'santal', 'patchouli', 'oud',
  'cuir', 'tabac', 'ambre', 'vanille', 'fève tonka', 'benjoin', 'encens', 'musc'];

export const ACCORDS_DE_BASE = ['boisé', 'épicé chaud', 'épicé frais', 'ambré', 'agrumes', 'aromatique', 'musqué', 'floral',
  'frais', 'poudré', 'sucré', 'fruité', 'cuir', 'vanillé', 'aquatique', 'vert', 'fumé', 'balsamique', 'tabac', 'iris', 'oud'];

// Minuscules sans accents
export function simplifier(s) {
  return String(s || '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function echapper(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const ENTREES_CATEGORIES = [];
for (const [cat, mots] of Object.entries(CATEGORIES)) {
  for (const mot of mots) {
    ENTREES_CATEGORIES.push({ cat, mot, re: new RegExp('(^|[^a-z0-9-])(' + echapper(simplifier(mot)) + '(?:s|x)?)(?=$|[^a-z0-9-])') });
  }
}

// Catégorie déduite d'un texte (« Pantalon chino » → bas) ; le premier mot reconnu l'emporte
export function trouverCategorie(texte) {
  const t = simplifier(texte);
  let meilleur = null;
  for (const e of ENTREES_CATEGORIES) {
    const m = e.re.exec(t);
    if (!m) continue;
    const pos = m.index + m[1].length;
    if (!meilleur || pos < meilleur.pos || (pos === meilleur.pos && e.mot.length > meilleur.mot.length)) meilleur = { cat: e.cat, mot: e.mot, pos };
  }
  return meilleur ? meilleur.cat : null;
}

// Synonymes du plus long au plus court (« bleu ciel » avant « bleu »)
const ENTREES_COULEURS = [];
for (const [couleur, syn] of Object.entries(COULEURS)) {
  for (const mot of [couleur, ...syn]) ENTREES_COULEURS.push({ couleur, mot: simplifier(mot) });
}
ENTREES_COULEURS.sort((a, b) => b.mot.length - a.mot.length);

// Couleur de la liste fermée trouvée dans un texte, ou null
export function trouverCouleur(texte) {
  const t = simplifier(texte);
  for (const e of ENTREES_COULEURS) {
    if (new RegExp('(^|[^a-z0-9])' + echapper(e.mot) + '($|[^a-z0-9])').test(t)) return e.couleur;
  }
  return null;
}
