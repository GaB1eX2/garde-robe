// Écran Garde-robe : grille, filtres, recherche, fiche article.
import * as db from './db.js';
import { h, vider, icone, boutonIcone, ouvrirPanneau, confirmer, toast, erreur, champ, saisie, liste, puces, pastille, selecteurPhoto, vignette, etatVide, rafraichir } from './ui.js';
import { LIBELLES, euros, dateFr, montantChamp, lireNombre } from './format.js';
import { LISTE_COULEURS, simplifier } from './parser.js';
import { coutParPort, dernierPort } from './calculs.js';
import { oublierPhoto } from './images.js';

const ORDRE_CATEGORIES = Object.keys(LIBELLES.categorie);
const filtres = { categorie: null, couleur: null, saison: null, statut: null, texte: '' };

export function remplacementArticle(a) {
  return h('div', { class: 'remplacement' }, a.couleurs && a.couleurs[0] ? pastille(a.couleurs[0]) : null, LIBELLES.categorie[a.categorie] || '');
}

export async function afficher(conteneur, params) {
  const articles = await db.tous('articles');
  const grille = h('div', { class: 'grille' });
  const compteur = h('span', { class: 'sous-titre' });

  conteneur.append(h('header', { class: 'entete' },
    h('h1', {}, 'Garde-robe ', compteur),
    boutonIcone('plus', 'Ajouter un vêtement', () => ouvrirFicheArticle(null), 'rond')));

  if (!articles.length) {
    conteneur.append(etatVide('Ta garde-robe est vide',
      'Importe une facture pour remplir ta garde-robe automatiquement, ou ajoute un vêtement à la main avec le bouton +.',
      h('div', { class: 'pile-boutons' },
        h('a', { class: 'bouton principal', href: '#/importer' }, 'Importer une facture'),
        h('button', { type: 'button', class: 'bouton secondaire', onclick: () => ouvrirFicheArticle(null) }, 'Ajouter un vêtement'))));
  } else {
    const recherche = h('input', { type: 'search', placeholder: 'Nom ou marque', 'aria-label': 'Rechercher par nom ou marque', value: filtres.texte, enterkeyhint: 'search' });
    recherche.addEventListener('input', () => { filtres.texte = recherche.value; dessiner(); });
    const categoriesPresentes = ORDRE_CATEGORIES.filter((c) => articles.some((a) => a.categorie === c));
    const couleursPresentes = LISTE_COULEURS.filter((c) => articles.some((a) => (a.couleurs || [])[0] === c));
    const pCat = puces(categoriesPresentes.map((c) => [c, LIBELLES.categorie[c]]), filtres.categorie, { multiple: false, onChange: (v) => { filtres.categorie = v; dessiner(); } });
    const pStatut = puces(Object.entries(LIBELLES.statut), filtres.statut, { multiple: false, onChange: (v) => { filtres.statut = v; dessiner(); } });
    const pSaison = puces(Object.entries(LIBELLES.saison), filtres.saison, { multiple: false, onChange: (v) => { filtres.saison = v; dessiner(); } });
    const pCouleur = puces(couleursPresentes.map((c) => [c, c]), filtres.couleur, { multiple: false, couleurs: true, onChange: (v) => { filtres.couleur = v; dessiner(); } });
    conteneur.append(
      h('div', { class: 'recherche' }, icone('chercher', 20), recherche),
      pCat.element,
      h('div', { class: 'puces' }, ...pStatut.element.childNodes, h('span', { class: 'puces-sep' }), ...pSaison.element.childNodes),
      couleursPresentes.length > 1 ? pCouleur.element : null,
      grille);
  }

  function dessiner() {
    const t = simplifier(filtres.texte.trim());
    const visibles = articles.filter((a) => {
      if (filtres.statut ? a.statut !== filtres.statut : a.statut === 'archive') return false;
      if (filtres.categorie && a.categorie !== filtres.categorie) return false;
      if (filtres.couleur && (a.couleurs || [])[0] !== filtres.couleur) return false;
      if (filtres.saison && !(a.saisons || []).includes(filtres.saison)) return false;
      if (t && !simplifier((a.nom || '') + ' ' + (a.marque || '')).includes(t)) return false;
      return true;
    }).sort((a, b) => ORDRE_CATEGORIES.indexOf(a.categorie) - ORDRE_CATEGORIES.indexOf(b.categorie) || (b.creeLe || '').localeCompare(a.creeLe || ''));
    compteur.textContent = visibles.length ? String(visibles.length) : '';
    vider(grille);
    if (!visibles.length && articles.length) grille.append(h('p', { class: 'aide', style: { gridColumn: '1 / -1' } }, 'Aucun vêtement ne correspond à ces filtres.'));
    for (const a of visibles) {
      const v = vignette(a.photoId, { alt: a.nom, remplacement: remplacementArticle(a) });
      if (a.statut && a.statut !== 'propre') v.append(h('span', { class: 'badge' }, LIBELLES.statut[a.statut]));
      grille.append(h('button', { type: 'button', class: 'tuile', onclick: () => ouvrirFicheArticle(a.id) },
        v, h('span', { class: 'nom' }, a.nom), a.marque ? h('span', { class: 'detail' }, a.marque) : null));
    }
  }
  if (articles.length) dessiner();

  // #/garde-robe/nouveau ou #/garde-robe/<id>
  if (params[0] === 'nouveau') { history.replaceState(null, '', '#/garde-robe'); setTimeout(() => ouvrirFicheArticle(null), 50); }
  else if (params[0]) { history.replaceState(null, '', '#/garde-robe'); setTimeout(() => ouvrirFicheArticle(params[0]), 50); }
}

// ---------- Fiche article (création ou modification) ----------

export async function ouvrirFicheArticle(id, { modele = null } = {}) {
  let article = id ? await db.lire('articles', id) : null;
  const nouveau = !article;
  if (!article) {
    article = { nom: '', categorie: 'haut', couleurs: [], saisons: [], occasions: [], statut: 'propre', ...(modele || {}) };
  }
  let nouvellePhoto = null;
  const journal = await db.tous('journal');

  const nom = saisie({ value: article.nom || '', placeholder: 'ex. Chemise oxford bleu ciel', required: true });
  const categorie = liste(Object.entries(LIBELLES.categorie), article.categorie);
  const marque = saisie({ value: article.marque || '' });
  const couleurs = puces(LISTE_COULEURS.map((c) => [c, c]), article.couleurs || [], { couleurs: true, classe: 'enveloppe' });
  const taille = saisie({ value: article.taille || '' });
  const matiere = saisie({ value: article.matiere || '' });
  const saisons = puces(Object.entries(LIBELLES.saison), article.saisons || [], { classe: 'enveloppe' });
  const occasions = puces(Object.entries(LIBELLES.occasion), article.occasions || [], { classe: 'enveloppe' });
  const statut = puces(Object.entries(LIBELLES.statut), article.statut || 'propre', { multiple: false, classe: 'enveloppe' });
  const prix = saisie({ value: montantChamp(article.prix), inputmode: 'decimal', placeholder: 'vide si inconnu' });
  const dateAchat = h('input', { type: 'date', value: article.dateAchat || '' });
  const magasin = saisie({ value: article.magasin || '' });
  const notes = h('textarea', { rows: 3 }, article.notes || '');
  const couleurDetectee = h('small', { class: 'aide' });

  const photo = selecteurPhoto({
    photoId: article.photoId,
    onChange: ({ photo: p, couleur }) => {
      nouvellePhoto = p;
      if (couleur) {
        couleurDetectee.textContent = 'Couleur détectée : ' + couleur + (couleurs.valeur().length ? '' : ' (sélectionnée)');
        if (!couleurs.valeur().length) couleurs.definir([couleur]);
      }
    },
  });

  const stats = [];
  if (!nouveau) {
    const c = coutParPort(article, journal);
    const dernier = dernierPort(article.id, journal);
    stats.push(h('div', { class: 'chiffres' },
      h('div', { class: 'chiffre' }, h('strong', {}, String(c.ports)), h('span', {}, c.ports > 1 ? 'ports' : 'port')),
      h('div', { class: 'chiffre' }, h('strong', {}, c.prixInconnu ? '—' : euros(c.valeur)), h('span', {}, c.prixInconnu ? 'prix inconnu' : c.jamaisPorte ? 'jamais porté' : 'par port')),
      h('div', { class: 'chiffre' }, h('strong', {}, dernier ? dateFr(dernier) : '—'), h('span', {}, 'dernier port')),
      h('div', { class: 'chiffre' }, h('strong', {}, article.factureId ? 'Oui' : 'Non'), h('span', {}, 'facture liée'))));
    if (article.factureId) {
      stats.push(h('button', { type: 'button', class: 'bouton lien', onclick: async () => { const { ouvrirFacture } = await import('./vue-importer.js'); ouvrirFacture(article.factureId); } }, icone('document', 20), ' Voir la facture'));
    }
  }

  async function enregistrer() {
    if (!nom.value.trim()) { toast('Donne un nom au vêtement.'); nom.focus(); return; }
    const p = lireNombre(prix.value);
    if (prix.value.trim() && p === null) { toast('Prix illisible : écris par exemple 29,99'); prix.focus(); return; }
    const maj = {
      ...article,
      nom: nom.value.trim(),
      categorie: categorie.value,
      marque: marque.value.trim() || undefined,
      couleurs: couleurs.valeur(),
      taille: taille.value.trim() || undefined,
      matiere: matiere.value.trim() || undefined,
      saisons: saisons.valeur(),
      occasions: occasions.valeur(),
      statut: statut.valeur() || 'propre',
      prix: p === null ? undefined : p,
      dateAchat: dateAchat.value || undefined,
      magasin: magasin.value.trim() || undefined,
      notes: notes.value.trim() || undefined,
    };
    try {
      const ops = [];
      if (nouvellePhoto) {
        ops.push({ store: 'photos', objet: nouvellePhoto });
        if (article.photoId) { ops.push({ store: 'photos', supprimer: article.photoId }); oublierPhoto(article.photoId); }
        maj.photoId = nouvellePhoto.id;
      }
      ops.push({ store: 'articles', objet: maj });
      await db.ecrireLot(ops);
      panneau.fermer();
      toast(nouveau ? 'Vêtement ajouté' : 'Modifications enregistrées');
      rafraichir();
    } catch (e) { erreur(e); }
  }

  const actions = nouveau ? [] : [
    h('div', { class: 'ligne-boutons', style: { marginTop: '8px' } },
      h('button', { type: 'button', class: 'bouton secondaire', onclick: dupliquer }, 'Dupliquer'),
      h('button', { type: 'button', class: 'bouton secondaire', onclick: archiver }, article.statut === 'archive' ? 'Désarchiver' : 'Archiver')),
    h('button', { type: 'button', class: 'bouton danger plein', style: { marginTop: '10px' }, onclick: supprimerArticle }, 'Supprimer'),
  ];

  async function dupliquer() {
    const copie = { ...article, id: undefined, creeLe: undefined, nom: article.nom + ' (copie)', photoId: undefined, factureId: article.factureId };
    if (article.photoId) {
      const ph = await db.lire('photos', article.photoId);
      if (ph) { const nph = { ...ph, id: db.nouvelId() }; await db.ecrire('photos', nph); copie.photoId = nph.id; }
    }
    const res = await db.ecrire('articles', copie);
    panneau.fermer();
    toast('Copie créée');
    rafraichir();
    setTimeout(() => ouvrirFicheArticle(res.id), 250);
  }
  async function archiver() {
    await db.ecrire('articles', { ...article, statut: article.statut === 'archive' ? 'propre' : 'archive' });
    panneau.fermer();
    toast(article.statut === 'archive' ? 'Vêtement désarchivé' : 'Vêtement archivé');
    rafraichir();
  }
  async function supprimerArticle() {
    const ok = await confirmer({ titre: 'Supprimer ce vêtement ?', message: `« ${article.nom} » sera supprimé, ainsi que sa photo. Les ports passés restent dans le journal sans lui. Pour le garder dans l'historique, archive-le plutôt.`, bouton: 'Supprimer', danger: true });
    if (!ok) return;
    const ops = [{ store: 'articles', supprimer: article.id }];
    if (article.photoId) { ops.push({ store: 'photos', supprimer: article.photoId }); oublierPhoto(article.photoId); }
    // Retire l'article des tenues et du journal pour garder des chiffres justes
    for (const t of await db.tous('tenues')) {
      const p = t.pieces || {};
      const utilise = ['veste', 'haut', 'bas', 'chaussures'].some((k) => p[k] === article.id) || (p.accessoires || []).includes(article.id);
      if (!utilise) continue;
      const pieces = { ...p, accessoires: (p.accessoires || []).filter((x) => x !== article.id) };
      for (const k of ['veste', 'haut', 'bas', 'chaussures']) if (pieces[k] === article.id) delete pieces[k];
      ops.push({ store: 'tenues', objet: { ...t, pieces } });
    }
    for (const j of journal) {
      if ((j.articleIds || []).includes(article.id)) ops.push({ store: 'journal', objet: { ...j, articleIds: j.articleIds.filter((x) => x !== article.id) } });
    }
    await db.ecrireLot(ops);
    panneau.fermer();
    toast('Vêtement supprimé');
    rafraichir();
  }

  const panneau = ouvrirPanneau({
    titre: nouveau ? 'Nouveau vêtement' : article.nom,
    plein: true,
    contenu: [
      photo,
      ...stats,
      champ('Nom', nom),
      h('div', { class: 'grille-champs' }, champ('Catégorie', categorie), champ('Marque', marque)),
      champ('Statut', statut.element),
      h('div', { class: 'champ' }, h('span', { class: 'champ-label' }, 'Couleurs (la 1re est la principale)'), couleurs.element, couleurDetectee),
      h('div', { class: 'grille-champs' }, champ('Taille', taille), champ('Matière', matiere)),
      h('div', { class: 'champ' }, h('span', { class: 'champ-label' }, 'Saisons'), saisons.element),
      h('div', { class: 'champ' }, h('span', { class: 'champ-label' }, 'Occasions'), occasions.element),
      h('div', { class: 'grille-champs' }, champ('Prix (€)', prix), champ('Date d\'achat', dateAchat)),
      champ('Magasin', magasin),
      champ('Notes', notes),
      ...actions,
    ],
    pied: [
      h('button', { type: 'button', class: 'bouton principal', onclick: enregistrer }, nouveau ? 'Ajouter' : 'Enregistrer'),
    ],
  });
  return panneau;
}
