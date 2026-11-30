// Import CSV de la garde-robe et des parfums (export d'un Google Sheet). Module pur, testable avec Node.
import { simplifier, trouverCategorie, trouverCouleur, estSousVetement, LISTE_COULEURS } from './dictionnaires.js';

// ---------- Colonnes des modèles ----------

export const COLONNES_VETEMENTS = ['id', 'nom', 'categorie', 'marque', 'couleurs', 'taille', 'matiere', 'saisons', 'occasions', 'statut', 'prix', 'date_achat', 'magasin', 'notes', 'ports_avant_lavage'];
export const COLONNES_PARFUMS = ['id', 'nom', 'marque', 'concentration', 'contenance_ml', 'prix', 'date_achat', 'magasin', 'niveau', 'sprays_par_port',
  'public', 'groupe_olfactif', 'famille', 'accords', 'notes_tete', 'notes_coeur', 'notes_fond', 'annee', 'nez', 'saisons', 'moments', 'occasions', 'notes'];

export const COLONNES_TENUES = ['id', 'nom', 'veste', 'haut', 'bas', 'chaussures', 'chaussettes', 'accessoires', 'parfum', 'saisons', 'occasions', 'favori', 'notes'];

export function modeleCSV(colonnes) {
  return colonnes.join(',') + '\n';
}

// Autres intitulés acceptés pour une colonne
const ALIAS = {
  identifiant: 'id', ref: 'id', reference: 'id',
  categories: 'categorie', type: 'categorie',
  couleur: 'couleurs',
  saison: 'saisons', occasion: 'occasions', moment: 'moments',
  date: 'date_achat', date_d_achat: 'date_achat', achete_le: 'date_achat',
  contenance: 'contenance_ml', ml: 'contenance_ml', volume: 'contenance_ml',
  niveau_pourcent: 'niveau', niveau_actuel: 'niveau',
  sprays: 'sprays_par_port', groupe: 'groupe_olfactif', lavage: 'ports_avant_lavage', ports_lavage: 'ports_avant_lavage', ports_avant_lessive: 'ports_avant_lavage',
  tete: 'notes_tete', notes_de_tete: 'notes_tete', coeur: 'notes_coeur', notes_de_coeur: 'notes_coeur', fond: 'notes_fond', notes_de_fond: 'notes_fond',
  annee_de_sortie: 'annee', parfum_id: 'parfum', haut_id: 'haut', bas_id: 'bas', veste_id: 'veste', chaussures_id: 'chaussures', accessoire: 'accessoires', favorite: 'favori', parfumeur: 'nez', commentaire: 'notes', commentaires: 'notes', remarques: 'notes',
};

function cleColonne(intitule) {
  const c = simplifier(intitule).trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  return ALIAS[c] || c;
}

// ---------- Lecture du CSV ----------

// Découpe un CSV (virgule, point-virgule ou tabulation ; guillemets doubles). Renvoie un tableau de lignes.
export function lireCSV(texte) {
  const t = String(texte || '').replace(/^﻿/, '');
  const premiere = t.split(/\r?\n/)[0] || '';
  const compte = (c) => premiere.split(c).length - 1;
  const sep = [',', ';', '\t'].sort((a, b) => compte(b) - compte(a))[0];
  const lignes = [];
  let ligne = [];
  let champ = '';
  let guillemets = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (guillemets) {
      if (c === '"' && t[i + 1] === '"') { champ += '"'; i++; }
      else if (c === '"') guillemets = false;
      else champ += c;
    } else if (c === '"' && champ === '') guillemets = true;
    else if (c === sep) { ligne.push(champ); champ = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      ligne.push(champ); lignes.push(ligne); ligne = []; champ = '';
    } else champ += c;
  }
  if (champ !== '' || ligne.length) { ligne.push(champ); lignes.push(ligne); }
  return lignes.filter((l) => l.some((x) => x.trim() !== ''));
}

// ---------- Conversion des valeurs ----------

export function lirePrix(s) {
  const t = String(s).replace(/[\s  €]/g, '').replace(/eur$/i, '');
  if (!t) return null;
  // « 1.234,56 », « 1,234.56 », « 29,99 », « 29.99 »
  let n = t;
  if (/,\d{1,2}$/.test(n)) n = n.replace(/\./g, '').replace(',', '.');
  else n = n.replace(/,/g, '');
  const v = Number(n);
  return isFinite(v) ? v : NaN;
}

// « 30/11/2026 », « 30/11/26 », « 2026-11-30 », « 30.11.2026 » → AAAA-MM-JJ
export function lireDate(s) {
  const t = String(s).trim();
  let a, m, j;
  let r = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
  if (r) [, a, m, j] = r;
  else if ((r = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(t))) [, j, m, a] = r;
  else return null;
  a = Number(a); m = Number(m); j = Number(j);
  if (a < 100) a += 2000;
  const d = new Date(Date.UTC(a, m - 1, j));
  if (d.getUTCFullYear() !== a || d.getUTCMonth() !== m - 1 || d.getUTCDate() !== j) return null;
  return `${a}-${String(m).padStart(2, '0')}-${String(j).padStart(2, '0')}`;
}

// Liste dans une cellule : « bleu, blanc » ou « été / hiver » ou « bergamote; poivre »
export function lireListe(s) {
  return String(s).split(/\s*[,;/|+]\s*|\s+et\s+/i).map((x) => x.trim()).filter(Boolean);
}

// Valeur d'une liste fermée, tolérante aux accents, majuscules, pluriels et synonymes
function valeurFermee(brut, valeurs) {
  const t = simplifier(brut).trim().replace(/[\s_]+/g, '-');
  for (const [cle, synonymes] of Object.entries(valeurs)) {
    if ([cle, ...synonymes].some((x) => simplifier(x).replace(/[\s_]+/g, '-') === t || simplifier(x).replace(/[\s_]+/g, '-') + 's' === t)) return cle;
  }
  return null;
}

const V_CATEGORIES = { haut: ['hauts'], bas: [], veste: ['vestes', 'manteau'], chaussures: ['chaussure'], chaussettes: ['chaussette', 'socquettes'], accessoire: ['accessoires'], autre: ['autres'] };
const V_SAISONS = { printemps: [], ete: ['été'], automne: [], hiver: [] };
const V_OCCASIONS = { quotidien: ['tous les jours', 'casual', 'quotidienne'], travail: ['bureau', 'boulot', 'cours'], soiree: ['soirée', 'sortie'], sport: [], ceremonie: ['cérémonie', 'mariage'] };
const V_STATUTS = { propre: [], 'au-sale': ['au sale', 'sale', 'lavage', 'a laver'], prete: ['prêté', 'prete', 'pret'], 'a-retoucher': ['à retoucher', 'retouche', 'retouches'], archive: ['archivé', 'archive'] };
const V_CONCENTRATIONS = { 'eau-de-cologne': ['edc', 'cologne', 'eau de cologne'], 'eau-de-toilette': ['edt', 'eau de toilette'], 'eau-de-parfum': ['edp', 'eau de parfum'], 'parfum-extrait': ['parfum', 'extrait', 'extrait de parfum', 'elixir'] };
const V_PUBLICS = { homme: ['h', 'men', 'masculin'], femme: ['f', 'women', 'feminin', 'féminin'], mixte: ['unisexe', 'unisex', 'mixed'] };
const V_FAMILLES = { hesperide: ['hespéridé', 'agrumes', 'citrus', 'hesperidee'], aromatique: ['aromatic'], fougere: ['fougère', 'fougere'], boise: ['boisé', 'boisee', 'woody'], ambre: ['ambré', 'ambree', 'amber', 'oriental', 'orientale'], floral: ['florale', 'fleuri'], chypre: ['chypré', 'chypree'], cuir: ['leather'], gourmand: ['gourmande'], aquatique: ['aquatic', 'marin'] };
const V_MOMENTS = { jour: ['journee', 'journée', 'day'], soir: ['nuit', 'night', 'soirée'] };

function listeFermee(brut, valeurs, nomChamp, avertir, toutes) {
  const res = [];
  for (const x of lireListe(brut)) {
    if (toutes && /^(toutes?|tout|4 saisons|toute l'annee|toute l'année)$/i.test(x.trim())) return Object.keys(valeurs);
    const v = valeurFermee(x, valeurs);
    if (v) { if (!res.includes(v)) res.push(v); } else avertir(`${nomChamp} « ${x} » inconnu(e), ignoré(e)`);
  }
  return res;
}

// ---------- Préparation de l'import ----------

// Lit l'en-tête et renvoie [{ numero, cellules: { colonne: valeur } }] + colonnes inconnues
function lignesEtColonnes(texte, colonnesConnues) {
  const lignes = lireCSV(texte);
  if (!lignes.length) return { erreur: 'Le fichier est vide.' };
  const entete = lignes[0].map(cleColonne);
  if (!entete.includes('id') || !entete.includes('nom')) {
    return { erreur: 'La première ligne doit contenir les noms des colonnes, dont au moins « id » et « nom ». Utilise le modèle.' };
  }
  const inconnues = lignes[0].filter((_, i) => !colonnesConnues.includes(entete[i]) && lignes[0][i].trim());
  const donnees = lignes.slice(1).map((l, k) => {
    const cellules = {};
    entete.forEach((c, i) => { if (colonnesConnues.includes(c)) cellules[c] = (l[i] ?? '').trim(); });
    return { numero: k + 2, cellules };
  });
  return { donnees, inconnues };
}

const egal = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// Fusion : les cellules vides ne changent rien sur un enregistrement existant
function fusionner(existant, champs, defauts) {
  if (!existant) {
    const nouveau = { ...defauts };
    for (const [k, v] of Object.entries(champs)) if (v !== undefined) nouveau[k] = v;
    return { objet: nouveau, change: true };
  }
  const maj = { ...existant };
  let change = false;
  for (const [k, v] of Object.entries(champs)) {
    if (v === undefined) continue;
    if (!egal(maj[k], v)) { maj[k] = v; change = true; }
  }
  return { objet: maj, change };
}

function preparer(texte, existants, colonnes, convertir, defauts) {
  const lu = lignesEtColonnes(texte, colonnes);
  if (lu.erreur) return { erreur: lu.erreur };
  const parId = new Map(existants.map((e) => [e.id, e]));
  const res = { aEcrire: [], nouveaux: 0, misAJour: 0, inchanges: 0, erreurs: [], avertissements: [], colonnesInconnues: lu.inconnues };
  const vus = new Set();
  for (const { numero, cellules } of lu.donnees) {
    const id = cellules.id;
    if (!id) { res.erreurs.push({ ligne: numero, message: 'il manque l\'identifiant (colonne id)' }); continue; }
    if (vus.has(id)) { res.erreurs.push({ ligne: numero, message: `identifiant « ${id} » en double` }); continue; }
    vus.add(id);
    const existant = parId.get(id);
    if (!cellules.nom && !existant) { res.erreurs.push({ ligne: numero, message: 'il manque le nom' }); continue; }
    const avertir = (message) => res.avertissements.push({ ligne: numero, message });
    const champs = convertir(cellules, avertir, existant);
    if (champs.refus) { res.erreurs.push({ ligne: numero, message: champs.refus }); continue; }
    const { objet, change } = fusionner(existant, { ...champs, id }, defauts);
    if (!existant) res.nouveaux++;
    else if (change) res.misAJour++;
    else { res.inchanges++; continue; }
    res.aEcrire.push(objet);
  }
  return res;
}

// Champ texte : undefined si la cellule est vide (= ne rien changer)
const texte = (v) => (v ? v : undefined);

function prixEtDate(c, avertir) {
  const champs = {};
  if (c.prix) {
    const p = lirePrix(c.prix);
    if (p === null || isNaN(p) || p < 0) avertir(`prix « ${c.prix} » illisible, ignoré`);
    else champs.prix = p;
  }
  if (c.date_achat) {
    const d = lireDate(c.date_achat);
    if (!d) avertir(`date « ${c.date_achat} » illisible (attendu JJ/MM/AAAA), ignorée`);
    else champs.dateAchat = d;
  }
  return champs;
}

export function preparerImportVetements(texteCSV, existants = []) {
  return preparer(texteCSV, existants, COLONNES_VETEMENTS, (c, avertir, existant) => {
    // Les sous-vêtements ne sont pas suivis (sauf les chaussettes)
    if ((c.categorie && estSousVetement(c.categorie)) || (!c.categorie && !existant && estSousVetement(c.nom) && !trouverCategorie(c.nom))) {
      return { refus: `« ${c.nom || c.categorie} » est un sous-vêtement : l'app ne suit que les chaussettes` };
    }
    const champs = { nom: texte(c.nom), marque: texte(c.marque), taille: texte(c.taille), matiere: texte(c.matiere), magasin: texte(c.magasin), notes: texte(c.notes), ...prixEtDate(c, avertir) };
    // Catégorie : valeur exacte, sinon déduite de la cellule, sinon du nom
    if (c.categorie) {
      const cat = valeurFermee(c.categorie, V_CATEGORIES) || trouverCategorie(c.categorie);
      if (cat) champs.categorie = cat;
      else { avertir(`catégorie « ${c.categorie} » inconnue : « autre »`); champs.categorie = 'autre'; }
    } else if (!existant) {
      champs.categorie = trouverCategorie(c.nom) || 'autre';
      if (champs.categorie === 'autre') avertir('catégorie vide : « autre »');
    }
    if (c.couleurs) {
      const couleurs = [];
      for (const x of lireListe(c.couleurs)) {
        const exact = LISTE_COULEURS.find((k) => simplifier(k) === simplifier(x));
        const coul = exact || trouverCouleur(x);
        if (coul) { if (!couleurs.includes(coul)) couleurs.push(coul); } else avertir(`couleur « ${x} » hors de la liste, ignorée`);
      }
      champs.couleurs = couleurs;
    }
    if (c.saisons) champs.saisons = listeFermee(c.saisons, V_SAISONS, 'saison', avertir, true);
    if (c.occasions) champs.occasions = listeFermee(c.occasions, V_OCCASIONS, 'occasion', avertir);
    if (c.ports_avant_lavage) {
      const n = Number(String(c.ports_avant_lavage).replace(',', '.'));
      if (Number.isInteger(n) && n >= 0 && n <= 100) champs.portsAvantLavage = n;
      else avertir(`ports avant lavage « ${c.ports_avant_lavage} » : écris un nombre entier (0 = jamais au sale)`);
    }
    if (c.statut) {
      const s = valeurFermee(c.statut, V_STATUTS);
      if (s) champs.statut = s; else avertir(`statut « ${c.statut} » inconnu, ignoré`);
    }
    return champs;
  }, { categorie: 'autre', couleurs: [], saisons: [], occasions: [], statut: 'propre' });
}

export function preparerImportParfums(texteCSV, existants = [], maintenant = new Date().toISOString()) {
  return preparer(texteCSV, existants, COLONNES_PARFUMS, (c, avertir, existant) => {
    const champs = { nom: texte(c.nom), marque: texte(c.marque), magasin: texte(c.magasin), groupeOlfactif: texte(c.groupe_olfactif), nez: texte(c.nez), notes: texte(c.notes), ...prixEtDate(c, avertir) };
    const fermee = (col, valeurs, cle, nom) => {
      if (!c[col]) return;
      const v = valeurFermee(c[col], valeurs);
      if (v) champs[cle] = v; else avertir(`${nom} « ${c[col]} » inconnu(e), ignoré(e)`);
    };
    fermee('concentration', V_CONCENTRATIONS, 'concentration', 'concentration');
    fermee('public', V_PUBLICS, 'public', 'public');
    if (c.famille) {
      const f = valeurFermee(c.famille, V_FAMILLES) || valeurFermee(c.famille.split(/[\s-]+/)[0], V_FAMILLES);
      if (f) champs.famille = f; else avertir(`famille « ${c.famille} » inconnue, ignorée`);
    }
    const nombre = (col, cle, nom, min, max) => {
      if (!c[col]) return null;
      const n = lirePrix(String(c[col]).replace(/ml|%/gi, ''));
      if (n === null || isNaN(n) || n < min || n > max) { avertir(`${nom} « ${c[col]} » illisible, ignoré(e)`); return null; }
      if (cle) champs[cle] = n;
      return n;
    };
    nombre('contenance_ml', 'contenanceMl', 'contenance', 0.1, 10000);
    const sprays = nombre('sprays_par_port', null, 'sprays par port', 1, 50);
    if (sprays !== null) champs.spraysParPort = Math.round(sprays);
    const annee = nombre('annee', null, 'année', 1700, 2200);
    if (annee !== null) champs.annee = Math.round(annee);
    // Le niveau ne sert qu'à la création : ensuite, il se met à jour dans l'app
    const niveau = nombre('niveau', null, 'niveau', 0, 100);
    if (!existant) champs.niveauReference = { pourcent: niveau ?? 100, date: maintenant };
    for (const [col, cle] of [['accords', 'accords'], ['notes_tete', 'notesTete'], ['notes_coeur', 'notesCoeur'], ['notes_fond', 'notesFond']]) {
      if (c[col]) champs[cle] = [...new Set(lireListe(c[col]).map((x) => x.toLowerCase()))];
    }
    if (c.saisons) champs.saisons = listeFermee(c.saisons, V_SAISONS, 'saison', avertir, true);
    if (c.moments) champs.moments = listeFermee(c.moments, V_MOMENTS, 'moment', avertir);
    if (c.occasions) champs.occasions = listeFermee(c.occasions, V_OCCASIONS, 'occasion', avertir);
    return champs;
  }, { marque: '', accords: [], notesTete: [], notesCoeur: [], notesFond: [], saisons: [], moments: [], occasions: [], spraysParPort: 3 });
}

// ---------- Tenues ----------

const EMPLACEMENTS = ['veste', 'haut', 'bas', 'chaussures', 'chaussettes'];

// Retrouve une fiche par son id, sinon par son nom exact (sans accents ni majuscules) s'il est unique
function resoudre(valeur, fiches) {
  const v = String(valeur).trim();
  const parId = fiches.find((f) => f.id === v) || fiches.find((f) => simplifier(f.id) === simplifier(v));
  if (parId) return parId;
  const parNom = fiches.filter((f) => simplifier(f.nom) === simplifier(v));
  return parNom.length === 1 ? parNom[0] : null;
}

// references : { articles, parfums } déjà dans l'app (importer les vêtements et parfums d'abord)
export function preparerImportTenues(texteCSV, existants = [], { articles = [], parfums = [] } = {}) {
  return preparer(texteCSV, existants, COLONNES_TENUES, (c, avertir, existant) => {
    const champs = { nom: texte(c.nom), notes: texte(c.notes) };
    const pieces = existant ? { ...existant.pieces, accessoires: [...((existant.pieces || {}).accessoires || [])] } : { accessoires: [] };
    let changePieces = false;
    const piece = (valeur, emplacement) => {
      const a = resoudre(valeur, articles);
      if (!a) { avertir(`${emplacement} « ${valeur} » introuvable dans la garde-robe (importe d'abord les vêtements)`); return null; }
      const attendu = emplacement === 'accessoire' ? 'accessoire' : emplacement;
      if (a.categorie !== attendu) avertir(`${emplacement} « ${valeur} » est rangé en « ${a.categorie} » dans la garde-robe`);
      return a.id;
    };
    for (const e of EMPLACEMENTS) {
      if (!c[e]) continue;
      changePieces = true;
      if (/^(-|aucun|aucune|non|rien)$/i.test(c[e])) { delete pieces[e]; continue; }
      const id = piece(c[e], e);
      if (id) pieces[e] = id; else delete pieces[e];
    }
    if (c.accessoires) {
      changePieces = true;
      pieces.accessoires = /^(-|aucun|aucune|non|rien)$/i.test(c.accessoires) ? []
        : [...new Set(lireListe(c.accessoires).map((x) => piece(x, 'accessoire')).filter(Boolean))];
    }
    if (changePieces || !existant) champs.pieces = pieces;
    if (!existant && !EMPLACEMENTS.some((e) => pieces[e]) && !pieces.accessoires.length) avertir('aucune pièce reconnue dans cette tenue');
    if (c.parfum) {
      if (/^(-|aucun|aucune|non|rien)$/i.test(c.parfum)) champs.parfumId = null;
      else {
        const p = resoudre(c.parfum, parfums);
        if (p) champs.parfumId = p.id; else avertir(`parfum « ${c.parfum} » introuvable (importe d'abord les parfums)`);
      }
    }
    if (c.saisons) champs.saisons = listeFermee(c.saisons, V_SAISONS, 'saison', avertir, true);
    if (c.occasions) champs.occasions = listeFermee(c.occasions, V_OCCASIONS, 'occasion', avertir);
    if (c.favori) {
      if (/^(oui|o|vrai|true|x|1|yes|♥|❤️?)$/i.test(c.favori.trim())) champs.favori = true;
      else if (/^(non|n|faux|false|0|no)$/i.test(c.favori.trim())) champs.favori = false;
      else avertir(`favori « ${c.favori} » : écris oui ou non`);
    }
    return champs;
  }, { pieces: { accessoires: [] }, saisons: [], occasions: [], favori: false });
}
