// Compositeur de tenue : emplacements en carrousels, cadenas, « Mélanger », aperçu, parfum.
import * as db from './db.js';
import { h, vider, icone, boutonIcone, toast, erreur, champ, saisie, liste, puces, vignette } from './ui.js';
import { LIBELLES, dateCourte } from './format.js';
import { aujourdhuiISO } from './calculs.js';
import { disponibilite } from './suggestion.js';
import { imagePhoto, composerVignette, oublierPhoto } from './images.js';
import { remplacementArticle } from './vue-garde-robe.js';
import { ouvrirEditeurPort } from './vue-journal.js';

const EMPLACEMENTS = [
  { cle: 'veste', titre: 'Veste', categorie: 'veste', facultatif: true },
  { cle: 'haut', titre: 'Haut', categorie: 'haut', facultatif: false },
  { cle: 'bas', titre: 'Bas', categorie: 'bas', facultatif: false },
  { cle: 'chaussures', titre: 'Chaussures', categorie: 'chaussures', facultatif: false },
  { cle: 'chaussettes', titre: 'Chaussettes', categorie: 'chaussettes', facultatif: true },
];

export async function afficher(conteneur, params) {
  const [articles, parfums, journal, reglages] = await Promise.all([db.tous('articles'), db.tous('parfums'), db.tous('journal'), db.reglages()]);
  const aujourdhui = aujourdhuiISO();
  const tenue = params[0] ? await db.lire('tenues', params[0]) : null;
  const pieces = tenue ? { ...tenue.pieces, accessoires: [...(tenue.pieces.accessoires || [])] } : { accessoires: [] };
  const verrous = {};
  const options = { saison: null, tout: false };
  const parId = new Map(articles.map((a) => [a.id, a]));

  const apercu = h('div', { class: 'apercu-tenue' });
  const zoneEmplacements = h('div');
  const parfum = liste([['', 'Aucun parfum'], ...parfums.map((p) => [p.id, (p.marque ? p.marque + ' — ' : '') + p.nom])], tenue ? tenue.parfumId || '' : '', { 'aria-label': 'Parfum' });
  const nom = saisie({ value: tenue ? tenue.nom : 'Tenue du ' + dateCourte(aujourdhuiISO()) });
  const saisons = puces(Object.entries(LIBELLES.saison), tenue ? tenue.saisons || [] : [], { classe: 'enveloppe' });
  const occasions = puces(Object.entries(LIBELLES.occasion), tenue ? tenue.occasions || [] : [], { classe: 'enveloppe' });
  const favori = h('input', { type: 'checkbox', checked: tenue ? !!tenue.favori : false });
  const carrousels = {};

  const disponibles = (categorie) => articles.filter((a) => {
    if (a.categorie !== categorie) return false;
    if (a.statut === 'archive') return false;
    if (!options.tout && !disponibilite(a, journal, reglages, aujourdhui).ok) return false;
    if (options.saison && (a.saisons || []).length && !a.saisons.includes(options.saison)) return false;
    return true;
  });

  function dessinerApercu() {
    vider(apercu);
    apercu.classList.toggle('sans-veste', !pieces.veste);
    const zone = (cle, classe) => {
      const a = parId.get(pieces[cle]);
      return h('div', { class: 'zone ' + classe }, a ? (a.photoId ? imagePhoto(a.photoId, { alt: a.nom, taille: 'vignette' }) : a.nom) : (cle === 'veste' ? '' : LIBELLES.categorie[cle] || cle));
    };
    apercu.append(zone('veste', 'z-veste'), zone('haut', 'z-haut'), zone('bas', 'z-bas'), zone('chaussures', 'z-chaussures'),
      h('div', { class: 'zone z-acc' }, pieces.accessoires.map((id) => parId.get(id)).filter(Boolean).map((a) => (a.photoId ? imagePhoto(a.photoId, { alt: a.nom }) : h('span', {}, a.nom)))));
  }

  // Carrousel d'un emplacement : la pièce centrée est sélectionnée
  function carrousel(e) {
    const liste = disponibles(e.categorie);
    // Garde la pièce actuelle même si elle n'est plus « propre »
    if (pieces[e.cle] && !liste.some((a) => a.id === pieces[e.cle]) && parId.get(pieces[e.cle])) liste.unshift(parId.get(pieces[e.cle]));
    const elements = [];
    const piste = h('div', { class: 'carrousel' + (verrous[e.cle] ? ' verrouille' : ''), role: 'listbox', 'aria-label': e.titre });
    const valeurs = [...(e.facultatif ? [null] : []), ...liste.map((a) => a.id)];
    if (!valeurs.length) {
      piste.classList.add('multiple');
      piste.append(h('p', { class: 'aide' }, `Aucun article « ${e.titre.toLowerCase()} » disponible.`));
    }
    for (const id of valeurs) {
      const a = id ? parId.get(id) : null;
      const el = h('button', { type: 'button', class: 'element', role: 'option', 'aria-label': a ? a.nom : 'Aucun', onclick: () => centrer(el, true) },
        a ? vignette(a.photoId, { alt: a.nom, remplacement: remplacementArticle(a) }) : h('span', { class: 'aucun' }, 'Aucun'));
      el.dataset.id = id || '';
      elements.push(el);
      piste.append(el);
    }
    function marquer(id) {
      for (const el of elements) {
        const sel = el.dataset.id === (id || '');
        el.classList.toggle('selection', sel);
        el.setAttribute('aria-selected', String(sel));
      }
    }
    function centrer(el, doux) {
      piste.scrollTo({ left: el.offsetLeft - (piste.clientWidth - el.offsetWidth) / 2, behavior: doux ? 'smooth' : 'auto' });
      choisirValeur(el.dataset.id || null);
    }
    function choisirValeur(id) {
      if (pieces[e.cle] === (id || undefined)) { marquer(id); return; }
      if (id) pieces[e.cle] = id; else delete pieces[e.cle];
      marquer(id);
      dessinerApercu();
    }
    // Fin du défilement : la pièce la plus proche du centre devient la sélection
    let minuterie = null;
    piste.addEventListener('scroll', () => {
      clearTimeout(minuterie);
      minuterie = setTimeout(() => {
        if (verrous[e.cle] || !elements.length) return;
        const centre = piste.scrollLeft + piste.clientWidth / 2;
        let meilleur = elements[0];
        for (const el of elements) {
          if (Math.abs(el.offsetLeft + el.offsetWidth / 2 - centre) < Math.abs(meilleur.offsetLeft + meilleur.offsetWidth / 2 - centre)) meilleur = el;
        }
        choisirValeur(meilleur.dataset.id || null);
      }, 120);
    }, { passive: true });
    // Sélection initiale : la pièce de la tenue, sinon la première
    if (!(e.cle in pieces) && !e.facultatif && liste.length) pieces[e.cle] = liste[0].id;
    marquer(pieces[e.cle] || null);
    const placer = () => {
      const el = elements.find((x) => x.dataset.id === (pieces[e.cle] || '')) || elements[0];
      if (el) piste.scrollLeft = el.offsetLeft - (piste.clientWidth - el.offsetWidth) / 2;
    };
    return { element: piste, placer, valeurs, aller: (id) => { const el = elements.find((x) => x.dataset.id === (id || '')); if (el) centrer(el, true); } };
  }

  // Accessoires : plusieurs choix, on touche pour cocher
  function carrouselAccessoires() {
    const liste = disponibles('accessoire');
    const piste = h('div', { class: 'carrousel multiple' + (verrous.accessoires ? ' verrouille' : ''), role: 'group', 'aria-label': 'Accessoires' });
    if (!liste.length) piste.append(h('p', { class: 'aide' }, 'Aucun accessoire disponible.'));
    for (const a of liste) {
      const el = h('button', { type: 'button', class: 'element', 'aria-pressed': 'false', 'aria-label': a.nom, onclick: () => {
        pieces.accessoires = pieces.accessoires.includes(a.id) ? pieces.accessoires.filter((x) => x !== a.id) : [...pieces.accessoires, a.id];
        maj();
        dessinerApercu();
      } }, vignette(a.photoId, { alt: a.nom, remplacement: remplacementArticle(a) }));
      const maj = () => { const s = pieces.accessoires.includes(a.id); el.classList.toggle('selection', s); el.setAttribute('aria-pressed', String(s)); };
      maj();
      piste.append(el);
    }
    return { element: piste, liste };
  }

  function dessinerEmplacements() {
    vider(zoneEmplacements);
    for (const e of EMPLACEMENTS) {
      const c = carrousel(e);
      carrousels[e.cle] = c;
      zoneEmplacements.append(h('div', { class: 'emplacement' },
        h('div', { class: 'emplacement-titre' }, h('span', {}, e.titre + (e.facultatif ? ' (facultatif)' : '')), boutonCadenas(e.cle)),
        c.element));
    }
    const acc = carrouselAccessoires();
    carrousels.accessoires = acc;
    zoneEmplacements.append(h('div', { class: 'emplacement' },
      h('div', { class: 'emplacement-titre' }, h('span', {}, 'Accessoires (plusieurs possibles)'), boutonCadenas('accessoires')),
      acc.element));
    requestAnimationFrame(() => EMPLACEMENTS.forEach((e) => carrousels[e.cle].placer()));
    dessinerApercu();
  }

  function boutonCadenas(cle) {
    const b = boutonIcone(verrous[cle] ? 'cadenas' : 'cadenasOuvert', verrous[cle] ? 'Déverrouiller' : 'Verrouiller', () => {
      verrous[cle] = !verrous[cle];
      b.replaceWith(boutonCadenas(cle));
      const piste = carrousels[cle].element;
      piste.classList.toggle('verrouille', !!verrous[cle]);
    }, verrous[cle] ? 'actif' : '');
    b.setAttribute('aria-pressed', String(!!verrous[cle]));
    return b;
  }

  const hasard = (n) => Math.floor(Math.random() * n);
  function melanger() {
    for (const e of EMPLACEMENTS) {
      if (verrous[e.cle]) continue;
      const vals = carrousels[e.cle].valeurs;
      if (!vals.length) continue;
      // La veste n'est pas toujours là
      carrousels[e.cle].aller(vals[hasard(vals.length)]);
    }
    if (!verrous.accessoires) {
      const liste = carrousels.accessoires.liste;
      pieces.accessoires = liste.length && Math.random() < 0.6 ? [liste[hasard(liste.length)].id] : [];
      const ancien = carrousels.accessoires.element;
      const nouveau = carrouselAccessoires();
      carrousels.accessoires = nouveau;
      ancien.replaceWith(nouveau.element);
      dessinerApercu();
    }
  }

  const piecesChoisies = () => {
    const ids = EMPLACEMENTS.map((e) => pieces[e.cle]).filter(Boolean);
    return [...ids, ...pieces.accessoires];
  };

  async function enregistrer() {
    try {
      if (piecesChoisies().length < 1) { toast('Choisis au moins une pièce.'); return null; }
      const objets = {
        veste: parId.get(pieces.veste), haut: parId.get(pieces.haut), bas: parId.get(pieces.bas), chaussures: parId.get(pieces.chaussures),
        accessoires: pieces.accessoires.map((id) => parId.get(id)).filter(Boolean),
      };
      const fond = getComputedStyle(document.documentElement).getPropertyValue('--vignette').trim() || '#F2F2F7';
      const photo = await composerVignette(objets, fond);
      const ops = [{ store: 'photos', objet: photo }];
      if (tenue && tenue.vignetteId) { ops.push({ store: 'photos', supprimer: tenue.vignetteId }); oublierPhoto(tenue.vignetteId); }
      const p = {};
      for (const e of EMPLACEMENTS) if (pieces[e.cle]) p[e.cle] = pieces[e.cle];
      p.accessoires = [...pieces.accessoires];
      const objet = {
        ...(tenue || {}),
        nom: nom.value.trim() || 'Tenue du ' + dateCourte(aujourdhuiISO()),
        pieces: p,
        parfumId: parfum.value || undefined,
        saisons: saisons.valeur(),
        occasions: occasions.valeur(),
        favori: favori.checked,
        vignetteId: photo.id,
      };
      ops.push({ store: 'tenues', objet });
      const res = await db.ecrireLot(ops);
      return res[res.length - 1];
    } catch (e) { erreur(e); return null; }
  }

  const choixSaison = puces(Object.entries(LIBELLES.saison), options.saison, { multiple: false, onChange: (v) => { options.saison = v; dessinerEmplacements(); } });
  const tout = h('input', { type: 'checkbox' });
  tout.addEventListener('change', () => { options.tout = tout.checked; dessinerEmplacements(); });

  conteneur.append(h('div', { class: 'compositeur' },
    h('header', { class: 'entete' },
      h('a', { class: 'bouton-icone', href: '#/tenues', 'aria-label': 'Retour aux tenues' }, icone('retour')),
      h('h1', {}, tenue ? 'Modifier' : 'Composer'),
      h('button', { type: 'button', class: 'bouton secondaire', onclick: melanger }, icone('melanger', 20), 'Mélanger')),
    apercu,
    h('div', { class: 'puces' }, h('span', { class: 'aide', style: { alignSelf: 'center' } }, 'Saison :'), ...choixSaison.element.childNodes),
    h('label', { class: 'case aide' }, tout, 'Montrer aussi les pièces au sale, portées hier ou à laver'),
    zoneEmplacements,
    champ('Parfum', parfum),
    champ('Nom de la tenue', nom),
    h('div', { class: 'champ' }, h('span', { class: 'champ-label' }, 'Saisons'), saisons.element),
    h('div', { class: 'champ' }, h('span', { class: 'champ-label' }, 'Occasions'), occasions.element),
    h('label', { class: 'case' }, favori, 'Tenue favorite'),
    h('div', { class: 'pile-boutons' },
      h('button', { type: 'button', class: 'bouton principal', onclick: async () => {
        const t = await enregistrer();
        if (t) { toast('Tenue enregistrée'); location.hash = '#/tenues'; }
      } }, 'Enregistrer'),
      h('button', { type: 'button', class: 'bouton secondaire', onclick: () => {
        if (!piecesChoisies().length) { toast('Choisis au moins une pièce.'); return; }
        ouvrirEditeurPort({
          date: aujourdhuiISO(), tenueId: tenue ? tenue.id : undefined, articleIds: piecesChoisies(), parfumId: parfum.value || undefined,
        });
      } }, 'Je la porte aujourd\'hui'))));

  if (!tenue && !articles.length) {
    zoneEmplacements.append(h('p', { class: 'encart' }, 'Ajoute d\'abord des vêtements dans ta garde-robe.'));
  }
  dessinerEmplacements();
}
