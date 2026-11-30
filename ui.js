// Petits composants d'interface partagés : éléments, panneaux, confirmations, puces, photos.
import { creerPhoto, imagePhoto, urlPhoto } from './images.js';
import { COULEURS_HEX } from './format.js';

// Construit un élément : h('button', { class: 'x', onclick }, 'Texte', enfant)
export function h(tag, attrs = {}, ...enfants) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  ajouter(el, enfants);
  return el;
}

function ajouter(el, enfants) {
  for (const e of enfants.flat(Infinity)) {
    if (e === null || e === undefined || e === false) continue;
    el.append(e instanceof Node ? e : document.createTextNode(String(e)));
  }
}

export function vider(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

// ---------- Icônes SVG intégrées ----------

const traits = {
  cintre: '<path d="M12 7a2 2 0 1 1 2-2"/><path d="M12 7v1.5L3 15a1.5 1.5 0 0 0 1 2.7h16a1.5 1.5 0 0 0 1-2.7l-9-6.5"/>',
  tenue: '<path d="M8 3 4 6l2 4 2-1v12h8V9l2 1 2-4-4-3c0 2-2 3-4 3S8 5 8 3Z"/>',
  importer: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
  parfum: '<rect x="6" y="9" width="12" height="12" rx="3"/><path d="M10 9V6h4v3"/><path d="M9 3h6"/>',
  bilan: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  fermer: '<path d="M6 6l12 12M18 6 6 18"/>',
  reglages: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  calendrier: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  cadenas: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  cadenasOuvert: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
  melanger: '<path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="m15 15 6 6"/><path d="M4 4l5 5"/>',
  coeur: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8Z"/>',
  chercher: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  photo: '<path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="4"/>',
  document: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8Z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  texte: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  ticket: '<path d="M5 3h14v18l-2.5-1.5L14 21l-2-1.5L10 21l-2.5-1.5L5 21Z"/><path d="M9 8h6M9 12h6"/>',
  partager: '<path d="M12 3v12"/><path d="m8 7 4-4 4 4"/><path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8"/>',
  retour: '<path d="m15 18-6-6 6-6"/>',
  suivant: '<path d="m9 18 6-6-6-6"/>',
  coche: '<path d="M5 12l5 5 9-10"/>',
};

export function icone(nom, taille = 24) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', taille);
  s.setAttribute('height', taille);
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '1.8');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = traits[nom] || '';
  return s;
}

export function boutonIcone(nom, label, onclick, classe = '') {
  return h('button', { type: 'button', class: 'bouton-icone ' + classe, 'aria-label': label, title: label, onclick }, icone(nom));
}

// ---------- Rafraîchissement de l'écran courant ----------

let rafraichisseur = () => {};
export function definirRafraichissement(f) { rafraichisseur = f; }
export function rafraichir() { rafraichisseur(); }

// ---------- Panneaux qui montent du bas ----------

const pile = [];

export function ouvrirPanneau({ titre, contenu, pied, plein = false, onFermer, classe = '' }) {
  const corps = h('div', { class: 'panneau-corps' }, contenu);
  const panneau = h('div', { class: 'panneau ' + (plein ? 'panneau-plein ' : '') + classe, role: 'dialog', 'aria-modal': 'true', 'aria-label': titre || 'Panneau' },
    h('div', { class: 'panneau-entete' },
      h('h2', {}, titre || ''),
      boutonIcone('fermer', 'Fermer', () => fermer())),
    corps,
    pied ? h('div', { class: 'panneau-pied' }, pied) : null);
  const fond = h('div', { class: 'panneau-fond', onclick: (e) => { if (e.target === fond) fermer(); } }, panneau);
  document.body.append(fond);
  document.body.classList.add('panneau-ouvert');
  requestAnimationFrame(() => fond.classList.add('visible'));
  let ferme = false;
  const objet = { element: panneau, corps, fermer, remplacer };
  function fermer() {
    if (ferme) return;
    ferme = true;
    fond.classList.remove('visible');
    setTimeout(() => fond.remove(), 220);
    const i = pile.indexOf(objet);
    if (i >= 0) pile.splice(i, 1);
    if (!pile.length) document.body.classList.remove('panneau-ouvert');
    if (onFermer) onFermer();
  }
  function remplacer(nouveau) { vider(corps); ajouter(corps, [nouveau]); }
  pile.push(objet);
  return objet;
}

export function fermerTousPanneaux() {
  for (const p of [...pile]) p.fermer();
}

// Confirmation explicite. Renvoie une promesse de booléen.
export function confirmer({ titre, message, bouton = 'Confirmer', danger = false, annuler = 'Annuler' }) {
  return new Promise((ok) => {
    let reponse = false;
    const p = ouvrirPanneau({
      titre,
      contenu: h('p', { class: 'message' }, message),
      pied: [
        h('button', { type: 'button', class: 'bouton secondaire', onclick: () => p.fermer() }, annuler),
        h('button', { type: 'button', class: 'bouton ' + (danger ? 'danger' : 'principal'), onclick: () => { reponse = true; p.fermer(); } }, bouton),
      ],
      onFermer: () => ok(reponse),
    });
  });
}

// Choix parmi plusieurs actions : [{ label, valeur, danger }] → valeur ou null
export function choisir({ titre, message, choix }) {
  return new Promise((ok) => {
    let reponse = null;
    const p = ouvrirPanneau({
      titre,
      contenu: h('div', { class: 'pile-boutons' },
        message ? h('p', { class: 'message' }, message) : null,
        choix.map((c) => h('button', { type: 'button', class: 'bouton ' + (c.danger ? 'danger' : c.secondaire ? 'secondaire' : 'principal'), onclick: () => { reponse = c.valeur; p.fermer(); } }, c.label))),
      onFermer: () => ok(reponse),
    });
  });
}

// ---------- Messages ----------

export function toast(message, duree = 2600) {
  const t = h('div', { class: 'toast', role: 'status' }, message);
  document.body.append(t);
  requestAnimationFrame(() => t.classList.add('visible'));
  setTimeout(() => { t.classList.remove('visible'); setTimeout(() => t.remove(), 300); }, duree);
}

export function erreur(e) {
  console.warn(e);
  toast('Oups : ' + (e && e.message ? e.message : String(e)), 4500);
}

// ---------- Formulaires ----------

export function champ(label, controle, aide) {
  return h('label', { class: 'champ' }, h('span', { class: 'champ-label' }, label), controle, aide ? h('small', { class: 'aide' }, aide) : null);
}

export function saisie(attrs = {}) {
  return h('input', { type: 'text', autocomplete: 'off', ...attrs });
}

export function liste(options, valeur, attrs = {}) {
  const s = h('select', attrs);
  for (const [v, l] of options) {
    const o = h('option', { value: v }, l);
    if (v === (valeur ?? '')) o.selected = true;
    s.append(o);
  }
  return s;
}

// Puces : options [[valeur, libellé]] ; renvoie { element, valeur() }
export function puces(options, selection, { multiple = true, onChange, classe = '', couleurs = false } = {}) {
  let choix = multiple ? [...(selection || [])] : selection ?? null;
  const conteneur = h('div', { class: 'puces ' + classe, role: 'group' });
  const boutons = options.map(([v, l]) => {
    const b = h('button', { type: 'button', class: 'puce', 'aria-pressed': 'false', onclick: () => basculer(v) },
      couleurs ? pastille(v) : null, l);
    b.dataset.valeur = v;
    conteneur.append(b);
    return b;
  });
  function maj() {
    for (const b of boutons) {
      const actif = multiple ? choix.includes(b.dataset.valeur) : choix === b.dataset.valeur;
      b.classList.toggle('active', actif);
      b.setAttribute('aria-pressed', String(actif));
    }
  }
  function basculer(v) {
    if (multiple) choix = choix.includes(v) ? choix.filter((x) => x !== v) : [...choix, v];
    else choix = choix === v ? null : v;
    maj();
    if (onChange) onChange(choix);
  }
  maj();
  return { element: conteneur, valeur: () => choix, definir: (v) => { choix = v; maj(); } };
}

export function pastille(couleur, classe = '') {
  const c = COULEURS_HEX[couleur] || '#ccc';
  return h('span', { class: 'pastille ' + classe, style: { background: c }, 'aria-hidden': 'true' });
}

// Étiquettes avec autocomplétion (notes olfactives, accords)
let compteurListes = 0;
export function etiquettes(valeurs, suggestions = [], { placeholder = 'Ajouter…', onChange } = {}) {
  let liste = [...(valeurs || [])];
  const idListe = 'suggestions-' + (++compteurListes);
  const zone = h('div', { class: 'etiquettes' });
  const entree = h('input', { type: 'text', placeholder, list: idListe, autocomplete: 'off', enterkeyhint: 'done', 'aria-label': placeholder });
  const datalist = h('datalist', { id: idListe }, suggestions.map((s) => h('option', { value: s })));
  function ajouterValeur(v) {
    v = v.trim().toLowerCase();
    if (v && !liste.includes(v)) { liste.push(v); dessiner(); if (onChange) onChange(liste); }
    entree.value = '';
  }
  entree.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); ajouterValeur(entree.value); }
    if (e.key === 'Backspace' && !entree.value && liste.length) { liste.pop(); dessiner(); if (onChange) onChange(liste); }
  });
  entree.addEventListener('change', () => { if (suggestions.includes(entree.value.trim().toLowerCase())) ajouterValeur(entree.value); });
  entree.addEventListener('blur', () => { if (entree.value.trim()) ajouterValeur(entree.value); });
  function dessiner() {
    vider(zone);
    for (const v of liste) {
      zone.append(h('span', { class: 'etiquette' }, v,
        h('button', { type: 'button', class: 'etiquette-x', 'aria-label': 'Retirer ' + v, onclick: () => { liste = liste.filter((x) => x !== v); dessiner(); if (onChange) onChange(liste); } }, '×')));
    }
    zone.append(entree, datalist);
  }
  dessiner();
  return { element: zone, valeur: () => { if (entree.value.trim()) ajouterValeur(entree.value); return [...liste]; }, definir: (v) => { liste = [...v]; dessiner(); } };
}

// ---------- Sélecteur de photo (fichier ou collage) ----------

// onChange({ photo, couleur }) quand une image est choisie ; photo non encore enregistrée
export function selecteurPhoto({ photoId, onChange, astuce = 'vetement' }) {
  const apercu = h('div', { class: 'photo-apercu' });
  const montrer = async (url) => {
    vider(apercu);
    if (url) apercu.append(h('img', { src: url, alt: 'Photo' }));
    else apercu.append(h('span', { class: 'photo-vide' }, icone('photo', 40)));
  };
  if (photoId) urlPhoto(photoId, 'grande').then(montrer); else montrer(null);

  const occupe = h('span', { class: 'aide', hidden: true }, 'Préparation de la photo…');
  async function traiter(blob) {
    if (!blob) return;
    occupe.hidden = false;
    try {
      const res = await creerPhoto(blob);
      const url = URL.createObjectURL(new Blob([res.photo.grande], { type: res.photo.mime }));
      await montrer(url);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      onChange(res);
    } catch (e) { erreur(e); }
    occupe.hidden = true;
  }

  const fichier = h('input', { type: 'file', accept: 'image/*', class: 'cache-visuel', onchange: () => { traiter(fichier.files[0]); fichier.value = ''; } });
  const choisirBtn = h('button', { type: 'button', class: 'bouton secondaire', onclick: () => fichier.click() }, icone('photo', 20), ' Photo');

  // Zone de collage : un appui long propose « Coller » sur iPhone
  const zoneColler = h('div', { class: 'zone-coller', contenteditable: 'true', role: 'textbox', 'aria-label': 'Coller une image ici', inputmode: 'none' }, 'Appui long ici › Coller');
  zoneColler.addEventListener('paste', (e) => {
    e.preventDefault();
    const items = [...(e.clipboardData ? e.clipboardData.items : [])];
    const item = items.find((i) => i.type && i.type.startsWith('image/'));
    if (item) traiter(item.getAsFile());
    else toast("Le presse-papiers ne contient pas d'image.");
    zoneColler.blur();
  });
  zoneColler.addEventListener('input', () => { zoneColler.textContent = 'Appui long ici › Coller'; });
  zoneColler.addEventListener('beforeinput', (e) => { if (e.inputType !== 'insertFromPaste') e.preventDefault(); });

  const texteAstuce = astuce === 'parfum'
    ? 'Astuce : dans la capture d\'écran (app Photos), un appui long sur le flacon le détoure. Touche « Copier », puis colle-le ici.'
    : 'Astuce : dans Photos, un appui long sur le vêtement le détoure. Touche « Copier », puis colle-le ici : l\'image sera sans fond.';

  return h('div', { class: 'selecteur-photo' }, apercu,
    h('div', { class: 'ligne-boutons' }, choisirBtn, zoneColler, fichier),
    occupe,
    h('small', { class: 'aide' }, texteAstuce));
}

// Vignette carrée (photo ou pastille de remplacement)
export function vignette(photoId, { alt = '', remplacement = null } = {}) {
  const boite = h('div', { class: 'vignette' });
  if (photoId) boite.append(imagePhoto(photoId, { alt }));
  else if (remplacement) boite.append(remplacement);
  return boite;
}

// Donne un fichier à l'utilisateur : menu de partage (Enregistrer dans Fichiers), sinon téléchargement.
// Renvoie false si l'utilisateur a annulé.
export async function partagerFichier(nom, contenu, type) {
  const fichier = new File([contenu], nom, { type });
  if (navigator.canShare && navigator.canShare({ files: [fichier] })) {
    try {
      await navigator.share({ files: [fichier], title: nom });
      return true;
    } catch (e) {
      if (e && e.name === 'AbortError') return false;
    }
  }
  const url = URL.createObjectURL(fichier);
  const a = h('a', { href: url, download: nom });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return true;
}

// Lecture d'un fichier choisi par l'utilisateur
export function choisirFichier({ accept = '*/*', multiple = false } = {}) {
  return new Promise((ok) => {
    const input = h('input', { type: 'file', accept, multiple, class: 'cache-visuel' });
    input.addEventListener('change', () => { ok([...input.files]); input.remove(); });
    input.addEventListener('cancel', () => { ok([]); input.remove(); });
    document.body.append(input);
    input.click();
  });
}

export function etatVide(titre, texte, action) {
  return h('div', { class: 'etat-vide' }, h('h3', {}, titre), h('p', {}, texte), action || null);
}
