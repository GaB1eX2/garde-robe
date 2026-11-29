// Import d'une fiche parfum Fragrantica depuis des captures d'écran (ou du texte collé).
// L'app n'envoie aucune requête à Fragrantica : elle lit seulement les images fournies.
import * as db from './db.js';
import { h, ouvrirPanneau, toast, erreur, champ, saisie, liste, puces, etiquettes, choisirFichier, rafraichir } from './ui.js';
import { analyserFicheParfum, dedoublonnerLignes, cleParfum, NOTES_DE_BASE, TRADUCTION_ACCORDS } from './parser.js';
import { LIBELLES } from './format.js';
import { lireParOCR } from './vue-importer.js';

// Champs de la fiche repris dans un Parfum
const CHAMPS = ['nom', 'marque', 'public', 'groupeOlfactif', 'famille', 'accords', 'notesTete', 'notesCoeur', 'notesFond', 'annee', 'nez', 'concentration', 'saisons', 'moments'];

const LIBELLES_CHAMPS = {
  nom: 'Nom', marque: 'Marque', public: 'Public', groupeOlfactif: 'Groupe olfactif', famille: 'Famille', accords: 'Accords',
  notesTete: 'Notes de tête', notesCoeur: 'Notes de cœur', notesFond: 'Notes de fond', annee: 'Année', nez: 'Nez',
  concentration: 'Concentration', saisons: 'Saisons', moments: 'Moments',
};

// Convertit une fiche analysée en champs de Parfum (vides retirés)
export function versParfum(fiche) {
  const res = {};
  for (const c of CHAMPS) {
    const v = fiche[c];
    if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) continue;
    res[c] = v;
  }
  if (fiche.texte) res.ficheSource = { texte: fiche.texte, date: new Date().toISOString() };
  return res;
}

async function suggestionsNotes() {
  const parfums = await db.tous('parfums');
  const deja = parfums.flatMap((p) => [...(p.notesTete || []), ...(p.notesCoeur || []), ...(p.notesFond || [])]);
  return [...new Set([...NOTES_DE_BASE, ...deja])].sort((a, b) => a.localeCompare(b, 'fr'));
}

// Point d'entrée. parfumCible : parfum à compléter ; surResultat : rappel (carte de revue de facture)
export function importerFiche({ parfumCible = null, surResultat = null } = {}) {
  const p = ouvrirPanneau({
    titre: parfumCible ? 'Compléter avec Fragrantica' : 'Fiche Fragrantica',
    contenu: [
      h('p', {}, 'Sur fragrantica.com (ou .fr), fais 2 ou 3 captures d\'écran de la page du parfum, dans l\'ordre : le haut (nom et accords), puis la description et les notes.'),
      h('p', { class: 'aide' }, 'La lecture se fait sur le téléphone. La première fois, le moteur de lecture se télécharge (connexion nécessaire), et chaque capture prend un peu de temps.'),
      h('div', { class: 'pile-boutons' },
        h('button', { type: 'button', class: 'bouton principal', onclick: async () => {
          const fichiers = (await choisirFichier({ accept: 'image/*', multiple: true })).slice(0, 5);
          if (!fichiers.length) return;
          p.fermer();
          const texte = await lireParOCR(fichiers, 'capture', { libelle: 'capture' });
          if (texte !== null) analyser(texte, { parfumCible, surResultat });
        } }, 'Choisir les captures (5 au plus)'),
        h('button', { type: 'button', class: 'bouton secondaire', onclick: () => { p.fermer(); collerFiche({ parfumCible, surResultat }); } }, 'Coller le texte')),
    ],
  });
}

function collerFiche(options) {
  const zone = h('textarea', { rows: 12, placeholder: 'Colle ici le texte de la fiche…', 'aria-label': 'Texte de la fiche' });
  const p = ouvrirPanneau({
    titre: 'Coller le texte de la fiche',
    plein: true,
    contenu: [h('p', { class: 'aide' }, 'Dans Safari, sélectionne le texte de la page Fragrantica et copie-le. Ou, dans une capture d\'écran, touche Texte en direct puis « Copier ».'), zone],
    pied: [h('button', { type: 'button', class: 'bouton principal', onclick: () => { if (!zone.value.trim()) return; p.fermer(); analyser(zone.value, options); } }, 'Analyser')],
  });
}

async function analyser(texteBrut, { parfumCible, surResultat }) {
  try {
    const texte = dedoublonnerLignes(texteBrut.split('\n')).join('\n');
    const parfums = await db.tous('parfums');
    const marquesConnues = [...new Set(parfums.map((x) => x.marque).filter(Boolean))];
    const { parfum: fiche, incertain } = analyserFicheParfum(texte, { marquesConnues });
    if (!fiche.nom && !fiche.notesTete.length && !fiche.notesCoeur.length && !fiche.accords.length) {
      toast('Aucune information de parfum trouvée dans ce texte. Essaie d\'autres captures.', 4500);
      return;
    }
    fiche.texte = texte;
    ouvrirRevueFiche(fiche, incertain, { parfumCible, surResultat, parfums });
  } catch (e) { erreur(e); }
}

async function ouvrirRevueFiche(fiche, incertain, { parfumCible, surResultat, parfums }) {
  const notes = await suggestionsNotes();
  const accordsSugg = Object.values(TRADUCTION_ACCORDS);
  const inc = (k) => incertain.includes(k);
  const bloc = (k, controle) => {
    const c = champ(LIBELLES_CHAMPS[k], controle);
    if (inc(k)) c.classList.add('incertain');
    return c;
  };
  const f = {
    nom: saisie({ value: fiche.nom || '' }),
    marque: saisie({ value: fiche.marque || '' }),
    public: liste([['', '—'], ...Object.entries(LIBELLES.public)], fiche.public || ''),
    groupeOlfactif: saisie({ value: fiche.groupeOlfactif || '' }),
    famille: liste([['', '—'], ...Object.entries(LIBELLES.famille)], fiche.famille || ''),
    annee: saisie({ value: fiche.annee ? String(fiche.annee) : '', inputmode: 'numeric' }),
    nez: saisie({ value: fiche.nez || '' }),
    concentration: liste([['', '—'], ...Object.entries(LIBELLES.concentration)], fiche.concentration || ''),
  };
  const accords = etiquettes(fiche.accords, accordsSugg, { placeholder: 'Ajouter un accord' });
  const tete = etiquettes(fiche.notesTete, notes);
  const coeur = etiquettes(fiche.notesCoeur, notes);
  const fond = etiquettes(fiche.notesFond, notes);
  const saisons = puces(Object.entries(LIBELLES.saison), [], { classe: 'enveloppe' });
  const moments = puces(Object.entries(LIBELLES.moment), [], { classe: 'enveloppe' });

  const lire = () => ({
    nom: f.nom.value.trim(), marque: f.marque.value.trim(), public: f.public.value || null,
    groupeOlfactif: f.groupeOlfactif.value.trim(), famille: f.famille.value || null,
    annee: Number(f.annee.value) || null, nez: f.nez.value.trim(), concentration: f.concentration.value || null,
    accords: accords.valeur(), notesTete: tete.valeur(), notesCoeur: coeur.valeur(), notesFond: fond.valeur(),
    saisons: saisons.valeur(), moments: moments.valeur(), texte: fiche.texte,
  });

  const existant = parfumCible || parfums.find((x) => cleParfum(x.marque, x.nom) === cleParfum(fiche.marque, fiche.nom));

  const pied = [];
  if (surResultat) {
    pied.push(h('button', { type: 'button', class: 'bouton principal', onclick: () => { surResultat(lire()); p.fermer(); } }, 'Utiliser ces informations'));
  } else {
    if (existant) pied.push(h('button', { type: 'button', class: 'bouton ' + (parfumCible ? 'principal' : 'secondaire'), onclick: () => { const v = lire(); p.fermer(); fusionner(existant, v); } }, 'Compléter « ' + existant.nom + ' »'));
    if (!parfumCible) pied.push(h('button', { type: 'button', class: 'bouton principal', onclick: () => creer(lire()) }, 'Créer le parfum'));
  }

  async function creer(v) {
    if (!v.nom) { toast('Il manque le nom.'); return; }
    const parfum = {
      saisons: [], moments: [], occasions: [], accords: [], notesTete: [], notesCoeur: [], notesFond: [],
      spraysParPort: 3, niveauReference: { pourcent: 100, date: new Date().toISOString() },
      ...versParfum(v),
    };
    const res = await db.ecrire('parfums', parfum);
    p.fermer();
    toast('Parfum créé');
    if (location.hash.startsWith('#/parfums')) rafraichir(); else location.hash = '#/parfums';
    const { ouvrirFicheParfum } = await import('./vue-parfums.js');
    setTimeout(() => ouvrirFicheParfum(res.id), 300);
  }

  const p = ouvrirPanneau({
    titre: 'Vérifier la fiche',
    plein: true,
    contenu: [
      existant && !parfumCible && !surResultat ? h('p', { class: 'encart' }, h('strong', {}, 'Déjà dans ta collection'), 'Un parfum du même nom existe. Tu peux le compléter plutôt que d\'en créer un second.') : null,
      h('p', { class: 'aide' }, 'Les champs en orange ont été devinés : vérifie-les. Saisons et moments ne sont pas lus sur les captures : coche-les toi-même.'),
      h('div', { class: 'grille-champs' }, bloc('nom', f.nom), bloc('marque', f.marque)),
      h('div', { class: 'grille-champs' }, bloc('public', f.public), bloc('concentration', f.concentration)),
      h('div', { class: 'grille-champs' }, bloc('groupeOlfactif', f.groupeOlfactif), bloc('famille', f.famille)),
      bloc('accords', accords.element),
      bloc('notesTete', tete.element),
      bloc('notesCoeur', coeur.element),
      bloc('notesFond', fond.element),
      h('div', { class: 'grille-champs' }, bloc('annee', f.annee), bloc('nez', f.nez)),
      h('div', { class: 'champ' }, h('span', { class: 'champ-label' }, 'Saisons'), saisons.element),
      h('div', { class: 'champ' }, h('span', { class: 'champ-label' }, 'Moments'), moments.element),
      h('details', {}, h('summary', { class: 'bouton lien' }, 'Texte lu'), h('pre', { class: 'texte-brut' }, fiche.texte)),
    ],
    pied,
  });
}

const estVide = (v) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);
const affichage = (k, v) => {
  if (Array.isArray(v)) return v.join(', ');
  if (k === 'public') return LIBELLES.public[v] || v;
  if (k === 'famille') return LIBELLES.famille[v] || v;
  if (k === 'concentration') return LIBELLES.concentration[v] || v;
  return String(v);
};

// Fusion : remplit les champs vides ; pour un champ rempli et différent, l'utilisateur choisit
async function fusionner(cible, fiche) {
  const nouveau = versParfum(fiche);
  const conflits = [];
  const maj = { ...cible };
  for (const [k, v] of Object.entries(nouveau)) {
    if (k === 'ficheSource') continue;
    if (estVide(cible[k])) maj[k] = v;
    else if (JSON.stringify(cible[k]) !== JSON.stringify(v)) conflits.push(k);
  }
  maj.ficheSource = nouveau.ficheSource;
  const enregistrer = async (choix = {}) => {
    for (const k of conflits) if (choix[k] === 'fiche') maj[k] = nouveau[k];
    await db.ecrire('parfums', maj);
    toast('Parfum complété');
    rafraichir();
  };
  if (!conflits.length) { await enregistrer(); return; }
  const choix = {};
  const p = ouvrirPanneau({
    titre: 'Choisir les valeurs',
    plein: true,
    contenu: [
      h('p', { class: 'aide' }, 'Les champs vides ont été remplis. Pour ceux-ci, la fiche et ton parfum diffèrent : choisis la valeur à garder.'),
      conflits.map((k) => {
        choix[k] = 'actuel';
        const nomGroupe = 'fusion-' + k;
        const option = (val, libelle, texte) => {
          const r = h('input', { type: 'radio', name: nomGroupe, value: val, checked: val === 'actuel' });
          r.addEventListener('change', () => { choix[k] = val; });
          return h('label', {}, r, h('span', {}, h('strong', {}, libelle + ' : '), texte));
        };
        return h('fieldset', { class: 'choix-fusion', style: { border: 0, padding: 0 } },
          h('legend', { class: 'champ-label' }, LIBELLES_CHAMPS[k] || k),
          option('actuel', 'Actuel', affichage(k, cible[k])),
          option('fiche', 'Fragrantica', affichage(k, nouveau[k])));
      }),
    ],
    pied: [h('button', { type: 'button', class: 'bouton principal', onclick: async () => { await enregistrer(choix); p.fermer(); } }, 'Enregistrer')],
  });
}
