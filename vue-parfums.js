// Écran Parfums : grille des flacons, fiche parfum, niveau estimé, coûts.
import * as db from './db.js';
import { h, boutonIcone, ouvrirPanneau, confirmer, choisir, toast, erreur, champ, saisie, liste, puces, etiquettes, selecteurPhoto, vignette, etatVide, rafraichir } from './ui.js';
import { LIBELLES, COULEURS_FAMILLE, euros, dateFr, montantChamp, lireNombre, pourcent } from './format.js';
import { NOTES_DE_BASE, TRADUCTION_ACCORDS } from './parser.js';
import { coutParSpray, coutParPortParfum, niveauEstime, portsParfum, dernierPort } from './calculs.js';
import { oublierPhoto } from './images.js';

export function pastilleParfum(p) {
  const c = COULEURS_FAMILLE[p.famille] || '#9a9aa0';
  return h('div', { class: 'remplacement' },
    h('span', { class: 'pastille', style: { background: c, width: '40px', height: '40px', borderRadius: '10px' } }),
    p.famille ? LIBELLES.famille[p.famille] : '');
}

export async function afficher(conteneur, params) {
  const [parfums, journal, reglages] = await Promise.all([db.tous('parfums'), db.tous('journal'), db.reglages()]);
  conteneur.append(h('header', { class: 'entete' },
    h('h1', {}, 'Parfums'),
    boutonIcone('plus', 'Ajouter un parfum', ajouter, 'rond')));

  if (!parfums.length) {
    conteneur.append(etatVide('Aucun parfum',
      'Ajoute un flacon à la main, depuis des captures d\'écran Fragrantica, ou en important la facture de ta parfumerie.',
      h('button', { type: 'button', class: 'bouton principal', onclick: ajouter }, 'Ajouter un parfum')));
  } else {
    const sousSeuil = [];
    const grille = h('div', { class: 'grille' });
    parfums.sort((a, b) => (a.marque || '').localeCompare(b.marque || '', 'fr') || a.nom.localeCompare(b.nom, 'fr'));
    for (const p of parfums) {
      const n = niveauEstime(p, journal, reglages);
      const alerte = n !== null && n < reglages.seuilAlerteParfum;
      if (alerte) sousSeuil.push(p);
      const v = vignette(p.photoId, { alt: p.nom, remplacement: pastilleParfum(p) });
      if (alerte) v.append(h('span', { class: 'badge alerte' }, 'Bientôt vide'));
      grille.append(h('button', { type: 'button', class: 'tuile', onclick: () => ouvrirFicheParfum(p.id) },
        v,
        h('span', { class: 'nom' }, p.nom),
        h('span', { class: 'detail' }, [p.marque, n !== null ? pourcent(n) : null].filter(Boolean).join(' · ')),
        n !== null ? h('div', { class: 'jauge' + (alerte ? ' alerte' : ''), role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(n), 'aria-label': 'Niveau estimé' }, h('span', { style: { width: n + '%' } })) : null));
    }
    if (sousSeuil.length) conteneur.append(h('p', { class: 'encart attention' }, h('strong', {}, 'Flacons presque vides'), sousSeuil.map((p) => p.nom).join(', ')));
    conteneur.append(grille);
  }

  if (params[0] === 'nouveau') { history.replaceState(null, '', '#/parfums'); setTimeout(ajouter, 50); }
}

async function ajouter() {
  const choix = await choisir({
    titre: 'Ajouter un parfum',
    choix: [
      { label: 'Depuis Fragrantica (captures d\'écran)', valeur: 'fragrantica' },
      { label: 'À la main', valeur: 'main', secondaire: true },
    ],
  });
  if (choix === 'main') ouvrirFicheParfum(null);
  if (choix === 'fragrantica') (await import('./fragrantica.js')).importerFiche();
}

async function suggestionsNotes() {
  const parfums = await db.tous('parfums');
  const deja = parfums.flatMap((p) => [...(p.notesTete || []), ...(p.notesCoeur || []), ...(p.notesFond || [])]);
  return [...new Set([...NOTES_DE_BASE, ...deja])].sort((a, b) => a.localeCompare(b, 'fr'));
}

export async function ouvrirFicheParfum(id) {
  let parfum = id ? await db.lire('parfums', id) : null;
  const nouveau = !parfum;
  if (!parfum) parfum = { nom: '', marque: '', accords: [], notesTete: [], notesCoeur: [], notesFond: [], saisons: [], moments: [], occasions: [], spraysParPort: 3 };
  const [journal, reglages, notes] = await Promise.all([db.tous('journal'), db.reglages(), suggestionsNotes()]);
  let nouvellePhoto = null;

  const f = {
    nom: saisie({ value: parfum.nom || '' }),
    marque: saisie({ value: parfum.marque || '' }),
    concentration: liste([['', '—'], ...Object.entries(LIBELLES.concentration)], parfum.concentration || ''),
    contenanceMl: saisie({ value: parfum.contenanceMl ? String(parfum.contenanceMl).replace('.', ',') : '', inputmode: 'decimal', placeholder: 'ex. 100' }),
    prix: saisie({ value: montantChamp(parfum.prix), inputmode: 'decimal' }),
    dateAchat: h('input', { type: 'date', value: parfum.dateAchat || '' }),
    magasin: saisie({ value: parfum.magasin || '' }),
    public: liste([['', '—'], ...Object.entries(LIBELLES.public)], parfum.public || ''),
    groupeOlfactif: saisie({ value: parfum.groupeOlfactif || '', placeholder: 'ex. Woody Spicy' }),
    famille: liste([['', '—'], ...Object.entries(LIBELLES.famille)], parfum.famille || ''),
    annee: saisie({ value: parfum.annee ? String(parfum.annee) : '', inputmode: 'numeric' }),
    nez: saisie({ value: parfum.nez || '' }),
    spraysParPort: saisie({ value: String(parfum.spraysParPort || 3), inputmode: 'numeric' }),
    notes: h('textarea', { rows: 3 }, parfum.notes || ''),
  };
  const accords = etiquettes(parfum.accords, Object.values(TRADUCTION_ACCORDS), { placeholder: 'Ajouter un accord' });
  const tete = etiquettes(parfum.notesTete, notes);
  const coeur = etiquettes(parfum.notesCoeur, notes);
  const fond = etiquettes(parfum.notesFond, notes);
  const saisons = puces(Object.entries(LIBELLES.saison), parfum.saisons || [], { classe: 'enveloppe' });
  const moments = puces(Object.entries(LIBELLES.moment), parfum.moments || [], { classe: 'enveloppe' });
  const occasions = puces(Object.entries(LIBELLES.occasion), parfum.occasions || [], { classe: 'enveloppe' });
  const niveauInitial = h('input', { type: 'range', min: 0, max: 100, step: 5, value: 100, 'aria-label': 'Niveau actuel' });
  const affNiveau = h('strong', {}, '100 %');
  niveauInitial.addEventListener('input', () => { affNiveau.textContent = niveauInitial.value + ' %'; });

  const photo = selecteurPhoto({ photoId: parfum.photoId, astuce: 'parfum', onChange: ({ photo: p }) => { nouvellePhoto = p; } });

  const stats = [];
  if (!nouveau) {
    const ports = portsParfum(parfum.id, journal).length;
    const dernier = dernierPort(parfum.id, journal, 'parfumId');
    const cs = coutParSpray(parfum, reglages);
    const cp = coutParPortParfum(parfum, reglages);
    const n = niveauEstime(parfum, journal, reglages);
    const manque = !(parfum.prix >= 0) || !parfum.contenanceMl ? h('p', { class: 'aide' }, 'Renseigne le prix et la contenance pour voir les coûts et le niveau.') : null;
    stats.push(h('div', { class: 'chiffres' },
      h('div', { class: 'chiffre' }, h('strong', {}, n === null ? '—' : pourcent(n)), h('span', {}, 'niveau estimé')),
      h('div', { class: 'chiffre' }, h('strong', {}, euros(cs)), h('span', {}, 'par spray')),
      h('div', { class: 'chiffre' }, h('strong', {}, euros(cp)), h('span', {}, `par port (${parfum.spraysParPort || 3} sprays)`)),
      h('div', { class: 'chiffre' }, h('strong', {}, String(ports)), h('span', {}, dernier ? 'ports · dernier le ' + dateFr(dernier) : 'ports'))),
    manque,
    h('div', { class: 'ligne-boutons' },
      h('button', { type: 'button', class: 'bouton secondaire', onclick: () => majNiveau(parfum, n, () => { panneau.fermer(); setTimeout(() => ouvrirFicheParfum(parfum.id), 250); }) }, 'Mettre à jour le niveau'),
      h('button', { type: 'button', class: 'bouton secondaire', onclick: async () => { panneau.fermer(); (await import('./fragrantica.js')).importerFiche({ parfumCible: parfum }); } }, 'Compléter avec Fragrantica')));
  }

  async function enregistrer() {
    if (!f.nom.value.trim()) { toast('Donne un nom au parfum.'); return; }
    const prix = lireNombre(f.prix.value);
    const contenance = lireNombre(f.contenanceMl.value);
    const sprays = Math.max(1, Math.round(lireNombre(f.spraysParPort.value) || 3));
    const maj = {
      ...parfum,
      nom: f.nom.value.trim(),
      marque: f.marque.value.trim(),
      concentration: f.concentration.value || undefined,
      contenanceMl: contenance || undefined,
      prix: prix ?? undefined,
      dateAchat: f.dateAchat.value || undefined,
      magasin: f.magasin.value.trim() || undefined,
      public: f.public.value || undefined,
      groupeOlfactif: f.groupeOlfactif.value.trim() || undefined,
      famille: f.famille.value || undefined,
      annee: Number(f.annee.value) || undefined,
      nez: f.nez.value.trim() || undefined,
      accords: accords.valeur(), notesTete: tete.valeur(), notesCoeur: coeur.valeur(), notesFond: fond.valeur(),
      saisons: saisons.valeur(), moments: moments.valeur(), occasions: occasions.valeur(),
      spraysParPort: sprays,
      notes: f.notes.value.trim() || undefined,
    };
    if (nouveau) maj.niveauReference = { pourcent: Number(niveauInitial.value), date: new Date().toISOString() };
    try {
      const ops = [];
      if (nouvellePhoto) {
        ops.push({ store: 'photos', objet: nouvellePhoto });
        if (parfum.photoId) { ops.push({ store: 'photos', supprimer: parfum.photoId }); oublierPhoto(parfum.photoId); }
        maj.photoId = nouvellePhoto.id;
      }
      ops.push({ store: 'parfums', objet: maj });
      await db.ecrireLot(ops);
      panneau.fermer();
      toast(nouveau ? 'Parfum ajouté' : 'Modifications enregistrées');
      rafraichir();
    } catch (e) { erreur(e); }
  }

  async function supprimerParfum() {
    const ok = await confirmer({ titre: 'Supprimer ce parfum ?', message: `« ${parfum.nom} » et sa photo seront supprimés. Les ports passés restent dans le journal, sans parfum.`, bouton: 'Supprimer', danger: true });
    if (!ok) return;
    const ops = [{ store: 'parfums', supprimer: parfum.id }];
    if (parfum.photoId) { ops.push({ store: 'photos', supprimer: parfum.photoId }); oublierPhoto(parfum.photoId); }
    for (const j of journal) if (j.parfumId === parfum.id) ops.push({ store: 'journal', objet: { ...j, parfumId: undefined, sprays: undefined } });
    for (const t of await db.tous('tenues')) if (t.parfumId === parfum.id) ops.push({ store: 'tenues', objet: { ...t, parfumId: undefined } });
    await db.ecrireLot(ops);
    panneau.fermer();
    toast('Parfum supprimé');
    rafraichir();
  }

  const panneau = ouvrirPanneau({
    titre: nouveau ? 'Nouveau parfum' : parfum.nom,
    plein: true,
    contenu: [
      photo,
      ...stats,
      h('div', { class: 'grille-champs' }, champ('Marque', f.marque), champ('Nom', f.nom)),
      h('div', { class: 'grille-champs' }, champ('Concentration', f.concentration), champ('Contenance (ml)', f.contenanceMl)),
      h('div', { class: 'grille-champs' }, champ('Prix (€)', f.prix), champ('Date d\'achat', f.dateAchat)),
      nouveau ? h('div', { class: 'champ' }, h('span', { class: 'champ-label' }, 'Niveau actuel du flacon : ', affNiveau), niveauInitial) : null,
      h('div', { class: 'grille-champs' }, champ('Magasin', f.magasin), champ('Sprays par port', f.spraysParPort)),
      h('div', { class: 'grille-champs' }, champ('Public', f.public), champ('Famille', f.famille)),
      champ('Groupe olfactif', f.groupeOlfactif),
      champ('Accords principaux', accords.element),
      champ('Notes de tête', tete.element),
      champ('Notes de cœur', coeur.element),
      champ('Notes de fond', fond.element),
      h('div', { class: 'grille-champs' }, champ('Année', f.annee), champ('Nez', f.nez)),
      h('div', { class: 'champ' }, h('span', { class: 'champ-label' }, 'Saisons'), saisons.element),
      h('div', { class: 'champ' }, h('span', { class: 'champ-label' }, 'Moments'), moments.element),
      h('div', { class: 'champ' }, h('span', { class: 'champ-label' }, 'Occasions'), occasions.element),
      champ('Notes personnelles', f.notes),
      parfum.ficheSource ? h('details', {}, h('summary', { class: 'bouton lien' }, 'Texte de la fiche importée (' + dateFr(parfum.ficheSource.date) + ')'), h('pre', { class: 'texte-brut' }, parfum.ficheSource.texte)) : null,
      nouveau ? null : h('button', { type: 'button', class: 'bouton danger plein', style: { marginTop: '10px' }, onclick: supprimerParfum }, 'Supprimer'),
    ],
    pied: [h('button', { type: 'button', class: 'bouton principal', onclick: enregistrer }, nouveau ? 'Ajouter' : 'Enregistrer')],
  });
  return panneau;
}

// Estimation manuelle du niveau : devient la nouvelle référence
function majNiveau(parfum, niveauActuel, apres) {
  const depart = Math.round(niveauActuel ?? (parfum.niveauReference ? parfum.niveauReference.pourcent : 100));
  const curseur = h('input', { type: 'range', min: 0, max: 100, step: 1, value: depart, 'aria-label': 'Niveau du flacon' });
  const aff = h('strong', { style: { fontSize: '28px' } }, depart + ' %');
  curseur.addEventListener('input', () => { aff.textContent = curseur.value + ' %'; });
  const p = ouvrirPanneau({
    titre: 'Niveau du flacon',
    contenu: [h('p', { class: 'aide' }, 'Regarde ton flacon et indique ce qu\'il reste. Les ports suivants partiront de cette valeur.'), h('p', { style: { textAlign: 'center' } }, aff), curseur],
    pied: [h('button', { type: 'button', class: 'bouton principal', onclick: async () => {
      await db.ecrire('parfums', { ...parfum, niveauReference: { pourcent: Number(curseur.value), date: new Date().toISOString() } });
      p.fermer();
      toast('Niveau mis à jour');
      rafraichir();
      if (apres) apres();
    } }, 'Enregistrer')],
  });
}

