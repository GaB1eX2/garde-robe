// Journal : calendrier mensuel des ports, ajout rapide, modification et suppression.
import * as db from './db.js';
import { h, vider, icone, boutonIcone, ouvrirPanneau, confirmer, toast, erreur, champ, saisie, liste, puces, vignette, etatVide, rafraichir } from './ui.js';
import { LIBELLES, dateFr } from './format.js';
import { aujourdhuiISO, spraysParPort } from './calculs.js';
import { remplacementArticle } from './vue-garde-robe.js';
import { piecesAuSale, disponibilite } from './suggestion.js';

const etat = { mois: null, jour: null };
const NOMS_JOURS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export async function afficher(conteneur) {
  const [journal, articles, parfums] = await Promise.all([db.tous('journal'), db.tous('articles'), db.tous('parfums')]);
  const aujourdhui = aujourdhuiISO();
  if (!etat.mois) etat.mois = aujourdhui.slice(0, 7);
  if (!etat.jour) etat.jour = aujourdhui;
  const parDate = new Map();
  for (const p of journal) { if (!parDate.has(p.date)) parDate.set(p.date, []); parDate.get(p.date).push(p); }
  const parId = new Map(articles.map((a) => [a.id, a]));
  const parfumParId = new Map(parfums.map((p) => [p.id, p]));

  const calendrier = h('div', { class: 'calendrier' });
  const detail = h('div', { class: 'section' });

  function dessinerCalendrier() {
    vider(calendrier);
    const [a, m] = etat.mois.split('-').map(Number);
    const premier = new Date(a, m - 1, 1);
    const nbJours = new Date(a, m, 0).getDate();
    const decalage = (premier.getDay() + 6) % 7;
    const titre = premier.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
    const changer = (delta) => {
      const d = new Date(a, m - 1 + delta, 1);
      etat.mois = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      dessinerCalendrier();
    };
    const grille = h('div', { class: 'jours' }, NOMS_JOURS.map((n) => h('span', { class: 'nom-jour', 'aria-hidden': 'true' }, n)));
    for (let i = 0; i < decalage; i++) grille.append(h('span', { class: 'jour autre-mois' }));
    for (let j = 1; j <= nbJours; j++) {
      const date = `${etat.mois}-${String(j).padStart(2, '0')}`;
      const ports = parDate.get(date) || [];
      const classes = ['jour'];
      if (ports.length) classes.push('porte');
      if (date === aujourdhui) classes.push('aujourdhui');
      if (date === etat.jour) classes.push('choisi');
      grille.append(h('button', { type: 'button', class: classes.join(' '), 'aria-label': dateFr(date) + (ports.length ? ', porté' : ''), 'aria-pressed': String(date === etat.jour),
        onclick: () => { etat.jour = date; dessinerCalendrier(); dessinerDetail(); } }, String(j)));
    }
    calendrier.append(
      h('div', { class: 'mois' }, boutonIcone('retour', 'Mois précédent', () => changer(-1)), h('strong', {}, titre), boutonIcone('suivant', 'Mois suivant', () => changer(1))),
      grille);
  }

  function dessinerDetail() {
    vider(detail);
    const ports = parDate.get(etat.jour) || [];
    detail.append(h('h2', {}, etat.jour === aujourdhui ? 'Aujourd\'hui' : dateFr(etat.jour)));
    if (!ports.length) {
      detail.append(h('p', { class: 'aide' }, 'Rien de noté ce jour-là.'),
        h('button', { type: 'button', class: 'bouton secondaire plein', onclick: () => ouvrirEditeurPort({ date: etat.jour, articleIds: [] }) }, 'Noter une tenue pour ce jour'));
      return;
    }
    for (const p of ports) {
      const pieces = (p.articleIds || []).map((id) => parId.get(id)).filter(Boolean);
      const parfum = parfumParId.get(p.parfumId);
      detail.append(h('div', { class: 'carte' },
        h('div', { class: 'mini-vignettes' }, pieces.map((a) => vignette(a.photoId, { alt: a.nom, remplacement: remplacementArticle(a) }))),
        h('p', {}, pieces.map((a) => a.nom).join(', ') || 'Aucune pièce'),
        parfum ? h('p', { class: 'aide' }, 'Parfum : ', parfum.nom, ` (${p.sprays ?? spraysParPort(parfum)} sprays)`) : null,
        p.note ? h('p', { class: 'aide' }, p.note) : null,
        h('div', { class: 'ligne-boutons' },
          h('button', { type: 'button', class: 'bouton secondaire', onclick: () => ouvrirEditeurPort(p) }, 'Modifier'),
          h('button', { type: 'button', class: 'bouton secondaire', style: { color: 'var(--danger)' }, onclick: async () => {
            const ok = await confirmer({ titre: 'Supprimer ce port ?', message: 'Les coûts par port et le niveau du parfum seront recalculés.', bouton: 'Supprimer', danger: true });
            if (!ok) return;
            await db.supprimer('journal', p.id);
            toast('Port supprimé');
            rafraichir();
          } }, 'Supprimer'))));
    }
  }

  conteneur.append(
    h('header', { class: 'entete' },
      h('a', { class: 'bouton-icone', href: '#/tenues', 'aria-label': 'Retour aux tenues' }, icone('retour')),
      h('h1', {}, 'Journal'),
      boutonIcone('plus', 'Porté aujourd\'hui', () => ouvrirEditeurPort({ date: aujourdhui, articleIds: [] }), 'rond')),
    journal.length ? null : h('p', { class: 'aide' }, 'Note ici ce que tu portes : chaque port fait baisser le coût par port de tes vêtements et le niveau de tes parfums.'),
    calendrier, detail);
  dessinerCalendrier();
  dessinerDetail();
  if (!articles.length) conteneur.append(etatVide('Pas encore de vêtements', 'Ajoute des vêtements pour pouvoir noter ce que tu portes.', h('a', { class: 'bouton principal', href: '#/garde-robe' }, 'Aller à la garde-robe')));
}

// Enregistre un port, puis passe « au sale » les pièces qui ont atteint leur nombre de ports avant lavage
export async function enregistrerPort(objet) {
  const nouveau = !objet.id;
  await db.ecrire('journal', objet);
  const [articles, journal, reglages] = await Promise.all([db.tous('articles'), db.tous('journal'), db.reglages()]);
  const sales = piecesAuSale(articles.filter((a) => (objet.articleIds || []).includes(a.id)), journal, reglages);
  if (sales.length) await db.ecrireLot(sales.map((a) => ({ store: 'articles', objet: { ...a, statut: 'au-sale' } })));
  const message = nouveau ? 'C\'est noté !' : 'Port modifié';
  toast(sales.length ? `${message} Au sale : ${sales.map((a) => a.nom).join(', ')}` : message, sales.length ? 4000 : 2600);
  return sales;
}

// Éditeur d'un port (création ou modification). port : { id?, date, tenueId?, articleIds, parfumId?, sprays?, note? }
export async function ouvrirEditeurPort(port) {
  try {
    const [articles, parfums, journal, reglages] = await Promise.all([db.tous('articles'), db.tous('parfums'), db.tous('journal'), db.reglages()]);
    let choisis = [...(port.articleIds || [])];
    const date = h('input', { type: 'date', value: port.date || aujourdhuiISO(), max: '2100-12-31' });
    const parfum = liste([['', 'Aucun parfum'], ...parfums.map((p) => [p.id, (p.marque ? p.marque + ' — ' : '') + p.nom])], port.parfumId || '', { 'aria-label': 'Parfum' });
    const parfumActuel = () => parfums.find((p) => p.id === parfum.value);
    const sprays = saisie({ inputmode: 'numeric', value: port.sprays != null ? String(port.sprays) : '' });
    const majSprays = () => {
      const p = parfumActuel();
      sprays.placeholder = p ? String(spraysParPort(p)) : '';
      sprays.disabled = !p;
    };
    parfum.addEventListener('change', () => { sprays.value = ''; majSprays(); });
    majSprays();
    const note = saisie({ value: port.note || '', placeholder: 'facultatif' });
    let filtre = null;
    const grille = h('div', { class: 'grille' });
    const compteur = h('span', { class: 'aide' });

    // Pièces proposées : non archivées, celles déjà choisies d'abord
    const candidats = articles.filter((a) => a.statut !== 'archive' || choisis.includes(a.id))
      .sort((a, b) => Number(choisis.includes(b.id)) - Number(choisis.includes(a.id)));

    function dessiner() {
      vider(grille);
      for (const a of candidats) {
        if (filtre && a.categorie !== filtre && !choisis.includes(a.id)) continue;
        const sel = choisis.includes(a.id);
        const v = vignette(a.photoId, { alt: a.nom, remplacement: remplacementArticle(a) });
        if (sel) v.append(h('span', { class: 'badge', style: { background: 'var(--accent)', color: 'var(--accent-texte)' } }, '✓'));
        else {
          const d = disponibilite(a, journal.filter((j) => j.id !== port.id), reglages, date.value || aujourdhuiISO());
          if (!d.ok) v.append(h('span', { class: 'badge' }, d.raison));
        }
        grille.append(h('button', { type: 'button', class: 'tuile', 'aria-pressed': String(sel), onclick: () => {
          choisis = sel ? choisis.filter((x) => x !== a.id) : [...choisis, a.id];
          dessiner();
        } }, v, h('span', { class: 'nom' }, a.nom)));
      }
      compteur.textContent = choisis.length ? `${choisis.length} pièce${choisis.length > 1 ? 's' : ''} choisie${choisis.length > 1 ? 's' : ''}` : 'Touche les pièces portées';
    }
    const filtres = puces(Object.entries(LIBELLES.categorie).filter(([c]) => candidats.some((a) => a.categorie === c)), null, { multiple: false, onChange: (v) => { filtre = v; dessiner(); } });
    dessiner();

    const p = ouvrirPanneau({
      titre: port.id ? 'Modifier le port' : 'Porté le…',
      plein: true,
      contenu: [
        champ('Date', date),
        h('div', { class: 'grille-champs' }, champ('Parfum', parfum), champ('Sprays', sprays)),
        champ('Note', note),
        h('div', { class: 'champ' }, h('span', { class: 'champ-label' }, 'Pièces portées'), compteur, filtres.element, grille),
        parfums.length ? null : h('p', { class: 'aide' }, 'Aucun parfum dans ta collection.'),
      ],
      pied: [h('button', { type: 'button', class: 'bouton principal', onclick: async () => {
        if (!choisis.length && !parfum.value) { toast('Choisis au moins une pièce ou un parfum.'); return; }
        const n = Number(sprays.value);
        const objet = {
          ...port,
          date: date.value || aujourdhuiISO(),
          articleIds: choisis,
          parfumId: parfum.value || undefined,
          sprays: parfum.value ? (sprays.value.trim() && n >= 0 ? n : spraysParPort(parfumActuel())) : undefined,
          note: note.value.trim() || undefined,
        };
        await enregistrerPort(objet);
        p.fermer();
        etat.jour = objet.date;
        etat.mois = objet.date.slice(0, 7);
        rafraichir();
      } }, 'Enregistrer')],
    });
  } catch (e) { erreur(e); }
}

