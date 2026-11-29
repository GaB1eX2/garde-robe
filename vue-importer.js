// Écran Importer : factures PDF, texte collé, photo de ticket (OCR), revue des brouillons, historique.
import * as db from './db.js';
import { h, vider, icone, ouvrirPanneau, confirmer, choisir, toast, erreur, champ, saisie, liste, puces, selecteurPhoto, vignette, etatVide, choisirFichier, rafraichir } from './ui.js';
import { analyserFacture, normaliserPourEmpreinte, LISTE_COULEURS, cleParfum } from './parser.js';
import { LIBELLES, euros, dateFr, montantChamp, lireNombre, pluriel } from './format.js';
import { remplacementArticle, ouvrirFicheArticle } from './vue-garde-robe.js';

export async function afficher(conteneur) {
  const factures = (await db.tous('factures')).sort((a, b) => (b.date || b.creeLe || '').localeCompare(a.date || a.creeLe || ''));
  conteneur.append(
    h('header', { class: 'entete' }, h('h1', {}, 'Importer')),
    h('p', { class: 'aide' }, 'L\'app lit ta facture et prépare les fiches. Tu vérifies, tu corriges, tu valides. Rien ne quitte ton téléphone.'),
    h('div', { class: 'choix-import' },
      h('button', { type: 'button', onclick: importerPdf }, icone('document', 28), h('strong', {}, 'Facture PDF'), h('small', {}, 'Reçue par mail, enregistrée dans Fichiers')),
      h('button', { type: 'button', onclick: () => collerTexte() }, icone('texte', 28), h('strong', {}, 'Coller du texte'), h('small', {}, 'Mail de commande, ou texte d\'un ticket (Texte en direct)')),
      h('button', { type: 'button', onclick: photoTicket }, icone('ticket', 28), h('strong', {}, 'Photo de ticket'), h('small', {}, 'Lecture dans l\'app (connexion la 1re fois)')),
      h('button', { type: 'button', onclick: async () => (await import('./fragrantica.js')).importerFiche() }, icone('parfum', 28), h('strong', {}, 'Fiche parfum Fragrantica'), h('small', {}, 'Depuis des captures d\'écran'))),
    h('section', { class: 'section' },
      h('h2', {}, 'Factures importées'),
      factures.length
        ? h('ul', { class: 'liste' }, factures.map((f) => h('li', {},
          h('button', { type: 'button', class: 'ligne-liste', onclick: () => ouvrirFacture(f.id) },
            h('span', { class: 'texte' }, h('strong', {}, f.magasin || 'Magasin inconnu'),
              h('small', {}, [f.date ? dateFr(f.date) : 'Date inconnue', pluriel((f.articleIds || []).length + (f.parfumIds || []).length, 'article')].join(' · '))),
            h('span', { class: 'valeur' }, f.total != null ? euros(f.total) : '')))))
        : etatVide('Aucune facture', 'Les factures que tu importes apparaîtront ici, avec leur texte d\'origine.')));
}

// ---------- Sources de texte ----------

async function importerPdf() {
  const [fichier] = await choisirFichier({ accept: 'application/pdf,.pdf' });
  if (!fichier) return;
  const attente = ouvrirPanneau({ titre: 'Lecture du PDF', contenu: h('p', {}, 'Lecture de « ' + fichier.name + ' »…') });
  try {
    const buffer = await fichier.arrayBuffer();
    const { extraireTextePdf } = await import('./pdf-texte.js');
    const res = await extraireTextePdf(buffer);
    attente.fermer();
    if (res.vide) {
      const choix = await choisir({
        titre: 'PDF sans texte',
        message: 'Ce PDF est une image (facture scannée) : il ne contient pas de texte lisible directement.',
        choix: [
          { label: 'Lire avec l\'OCR (plus lent)', valeur: 'ocr' },
          { label: 'Coller le texte à la place', valeur: 'coller', secondaire: true },
        ],
      });
      if (choix === 'coller') collerTexte();
      if (choix === 'ocr') {
        const { pagesEnImages } = await import('./pdf-texte.js');
        const images = await pagesEnImages(buffer);
        const texte = await lireParOCR(images, 'ticket');
        if (texte !== null) lancerAnalyse(texte, 'ocr-photo', { fichier: { nom: fichier.name, buffer, mime: 'application/pdf' } });
      }
      return;
    }
    lancerAnalyse(res.texte, 'pdf', { fichier: { nom: fichier.name, buffer, mime: 'application/pdf' } });
  } catch (e) {
    attente.fermer();
    erreur(new Error('PDF illisible (' + (e.message || e) + '). Essaie « Coller du texte ».'));
  }
}

function collerTexte(texteInitial = '') {
  const zone = h('textarea', { rows: 12, placeholder: 'Colle ici le texte du mail de commande ou du ticket…', 'aria-label': 'Texte de la facture' }, texteInitial);
  const p = ouvrirPanneau({
    titre: 'Coller du texte',
    plein: true,
    contenu: [
      h('p', { class: 'aide' }, 'Ticket papier : prends-le en photo avec l\'appareil photo, touche l\'icône Texte en direct, « Tout sélectionner », « Copier », puis colle ici.'),
      zone,
    ],
    pied: [h('button', { type: 'button', class: 'bouton principal', onclick: () => {
      if (!zone.value.trim()) { toast('Colle d\'abord le texte.'); return; }
      p.fermer();
      lancerAnalyse(zone.value, 'texte-colle');
    } }, 'Analyser')],
  });
}

async function photoTicket() {
  const fichiers = await choisirFichier({ accept: 'image/*', multiple: true });
  if (!fichiers.length) return;
  const texte = await lireParOCR(fichiers, 'ticket');
  if (texte === null) return;
  // Le texte lu peut contenir des erreurs : on le montre avant l'analyse
  const zone = h('textarea', { rows: 14, 'aria-label': 'Texte lu' }, texte);
  const p = ouvrirPanneau({
    titre: 'Texte lu sur le ticket',
    plein: true,
    contenu: [h('p', { class: 'aide' }, 'Corrige si besoin les erreurs de lecture, puis lance l\'analyse.'), zone],
    pied: [h('button', { type: 'button', class: 'bouton principal', onclick: () => { p.fermer(); lancerAnalyse(zone.value, 'ocr-photo'); } }, 'Analyser')],
  });
}

// Lit plusieurs images par OCR avec une progression visible. Renvoie le texte ou null.
export async function lireParOCR(images, mode, { libelle = 'image' } = {}) {
  const etat = h('p', {}, 'Préparation du moteur de lecture…');
  const barre = h('span');
  let annule = false;
  const p = ouvrirPanneau({
    titre: 'Lecture en cours',
    contenu: [
      etat,
      h('div', { class: 'progression' }, barre),
      h('p', { class: 'aide' }, 'La première fois, le moteur (environ 12 Mo) se télécharge : il faut une connexion. Ensuite, tout se fait sur le téléphone, même hors ligne. Compte 10 à 30 secondes par image.'),
    ],
    onFermer: () => { annule = true; },
  });
  try {
    const { lireImage } = await import('./ocr.js');
    const textes = [];
    for (let i = 0; i < images.length; i++) {
      if (annule) return null;
      const prefixe = images.length > 1 ? `Lecture de la ${libelle} ${i + 1}/${images.length}` : `Lecture de la ${libelle}`;
      etat.textContent = prefixe + '…';
      const t = await lireImage(images[i], {
        mode,
        onProgress: ({ etape, progression }) => {
          etat.textContent = etape === 'lecture' ? prefixe + '…' : 'Chargement du moteur de lecture…';
          barre.style.width = Math.round(((i + (etape === 'lecture' ? progression : 0)) / images.length) * 100) + '%';
        },
      });
      textes.push(t);
    }
    if (annule) return null;
    p.fermer();
    return textes.join('\n');
  } catch (e) {
    p.fermer();
    erreur(e);
    return null;
  }
}

// ---------- Analyse et doublons ----------

async function empreinteTexte(texte) {
  const normalise = normaliserPourEmpreinte(texte);
  if (globalThis.crypto && crypto.subtle) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalise));
    return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Repli (contexte non sécurisé) : empreinte FNV-1a
  let x = 0x811c9dc5;
  for (let i = 0; i < normalise.length; i++) { x ^= normalise.charCodeAt(i); x = Math.imul(x, 0x01000193) >>> 0; }
  return 'fnv-' + x.toString(16) + '-' + normalise.length;
}

async function lancerAnalyse(texte, source, contexte = {}) {
  try {
    const empreinte = await empreinteTexte(texte);
    const existantes = await db.parIndex('factures', 'empreinte', empreinte);
    if (existantes.length) {
      const f = existantes[0];
      const ok = await confirmer({
        titre: 'Facture déjà importée',
        message: `Cette facture a déjà été importée le ${dateFr(f.creeLe)}${f.magasin ? ' (' + f.magasin + ')' : ''}.`,
        bouton: 'Importer quand même',
      });
      if (!ok) return;
    }
    const resultat = analyserFacture(texte, { source });
    if (!resultat.brouillons.length) {
      const ok = await confirmer({
        titre: 'Aucun article trouvé',
        message: 'L\'app n\'a reconnu aucune ligne d\'article dans ce texte. Tu peux quand même ouvrir la revue et ajouter les articles à la main.',
        bouton: 'Ouvrir la revue',
      });
      if (!ok) return;
    }
    ouvrirRevue(resultat, { texte, source, empreinte, ...contexte });
  } catch (e) { erreur(e); }
}

// ---------- Revue des brouillons ----------

function bloc(label, controle, incertain) {
  const c = champ(label, controle);
  if (incertain) {
    c.classList.add('incertain');
    const lever = () => c.classList.remove('incertain');
    controle.addEventListener('input', lever);
    controle.addEventListener('change', lever);
    controle.addEventListener('click', lever);
  }
  return c;
}

function ouvrirRevue(resultat, contexte) {
  const { facture: f, brouillons, ignorees } = resultat;
  const magasin = saisie({ value: f.magasin || '' });
  const date = h('input', { type: 'date', value: f.date || '' });
  const total = saisie({ value: montantChamp(f.total), inputmode: 'decimal' });
  const conserver = h('input', { type: 'checkbox', checked: false });
  const zoneControle = h('div', { class: 'controle' });
  const cartes = h('div');
  let factureEnregistree = null;
  const etats = brouillons.map((b) => ({ b: { ...b }, type: b.type, ignore: false, valide: false, photo: null, fiche: null, niveau: 100, plusieurs: true }));

  function majControle() {
    let somme = 0;
    for (const e of etats) {
      if (e.ignore) continue;
      const prix = lireNombre(e.lirePrix ? e.lirePrix() : e.b.prix) || 0;
      somme += prix * (e.b.quantite || 1);
    }
    somme = Math.round(somme * 100) / 100;
    const t = lireNombre(total.value);
    const frais = resultat.controle.frais || 0;
    vider(zoneControle);
    zoneControle.append(h('span', {}, 'Somme des lignes : ' + euros(somme) + (frais ? ' + frais ' + euros(frais) : '')), h('span', {}, 'Total : ' + (t === null ? 'non trouvé' : euros(t))));
    if (t !== null) {
      const ecart = Math.round((t - somme - frais) * 100) / 100;
      zoneControle.className = 'controle ' + (Math.abs(ecart) < 0.01 ? 'ok' : 'ecart');
      zoneControle.append(h('strong', { style: { width: '100%' } }, Math.abs(ecart) < 0.01 ? '✓ Les montants concordent' : 'Écart de ' + euros(ecart) + ' : vérifie les prix'));
    } else zoneControle.className = 'controle';
  }
  total.addEventListener('input', majControle);

  function dessinerCartes() {
    vider(cartes);
    etats.forEach((e, i) => cartes.append(carte(e, i)));
    majControle();
  }

  function carte(e, i) {
    const c = h('div', { class: 'carte carte-brouillon' + (e.ignore ? ' ignoree' : '') + (e.valide ? ' validee' : '') });
    if (e.valide) {
      c.append(h('div', { class: 'entete-carte' }, icone('coche', 22), h('strong', {}, e.resume || 'Ajouté')));
      return c;
    }
    const inc = (k) => (e.b.incertain || []).includes(k);
    const type = puces([['vetement', 'Vêtement'], ['parfum', 'Parfum']], e.type, { multiple: false, onChange: (v) => { if (v) { e.type = v; remplacerCarte(); } } });
    const ignorer = h('input', { type: 'checkbox', checked: e.ignore, 'aria-label': 'Ignorer cette ligne' });
    ignorer.addEventListener('change', () => { e.ignore = ignorer.checked; remplacerCarte(); });
    c.append(h('div', { class: 'entete-carte' }, type.element, h('label', { class: 'case' }, ignorer, 'Ignorer')));
    if (e.b.ligneSource) c.append(h('p', { class: 'source' }, e.b.ligneSource));
    if (e.ignore) return c;

    const prix = saisie({ value: montantChamp(e.b.prix), inputmode: 'decimal' });
    prix.addEventListener('input', majControle);
    e.lirePrix = () => prix.value;

    if (e.type === 'vetement') {
      const nom = saisie({ value: e.b.nom || '' });
      const categorie = liste(Object.entries(LIBELLES.categorie), e.b.categorie || 'autre');
      const marque = saisie({ value: e.b.marque || '' });
      const couleur = liste([['', '—'], ...LISTE_COULEURS.map((x) => [x, x])], e.b.couleur || '');
      const taille = saisie({ value: e.b.taille || '' });
      c.append(
        bloc('Nom', nom, inc('nom')),
        h('div', { class: 'grille-champs' }, bloc('Catégorie', categorie, inc('categorie')), bloc('Marque', marque, inc('marque'))),
        h('div', { class: 'grille-champs' }, bloc('Couleur', couleur, inc('couleur')), bloc('Taille', taille, inc('taille'))),
        bloc('Prix unitaire (€)', prix, inc('prix')));
      if ((e.b.quantite || 1) > 1) {
        const plusieurs = h('input', { type: 'checkbox', checked: e.plusieurs });
        plusieurs.addEventListener('change', () => { e.plusieurs = plusieurs.checked; });
        c.append(h('label', { class: 'case' }, plusieurs, `Quantité ${e.b.quantite} : créer ${e.b.quantite} articles`));
      }
      e.lire = () => ({ nom: nom.value.trim(), categorie: categorie.value, marque: marque.value.trim(), couleur: couleur.value, taille: taille.value.trim(), prix: lireNombre(prix.value) });
    } else {
      const marque = saisie({ value: e.b.marque || '' });
      const nom = saisie({ value: e.b.nom || '' });
      const concentration = liste([['', '—'], ...Object.entries(LIBELLES.concentration)], e.b.concentration || '');
      const contenance = saisie({ value: e.b.contenanceMl ? String(e.b.contenanceMl) : '', inputmode: 'decimal' });
      const niveau = h('input', { type: 'range', min: 0, max: 100, step: 5, value: e.niveau });
      const affNiveau = h('span', {}, e.niveau + ' %');
      niveau.addEventListener('input', () => { e.niveau = Number(niveau.value); affNiveau.textContent = niveau.value + ' %'; });
      c.append(
        h('div', { class: 'grille-champs' }, bloc('Marque', marque, inc('marque')), bloc('Nom', nom, inc('nom'))),
        h('div', { class: 'grille-champs' }, bloc('Concentration', concentration, inc('concentration')), bloc('Contenance (ml)', contenance, inc('contenanceMl'))),
        bloc('Prix (€)', prix, inc('prix')),
        h('div', { class: 'champ' }, h('span', { class: 'champ-label' }, 'Niveau actuel du flacon : ', affNiveau), niveau),
        e.fiche ? h('p', { class: 'encart' }, h('strong', {}, 'Fiche Fragrantica ajoutée'), [e.fiche.groupeOlfactif, (e.fiche.accords || []).slice(0, 4).join(', ')].filter(Boolean).join(' · ')) : null,
        h('button', { type: 'button', class: 'bouton secondaire plein', onclick: async () => {
          const { importerFiche } = await import('./fragrantica.js');
          importerFiche({
            surResultat: (fiche) => {
              e.fiche = fiche;
              e.b = { ...e.b, ...e.lire(), prix: lireNombre(prix.value) };
              if (!e.b.marque && fiche.marque) e.b.marque = fiche.marque;
              if (!e.b.nom && fiche.nom) e.b.nom = fiche.nom;
              if (!e.b.concentration && fiche.concentration) e.b.concentration = fiche.concentration;
              remplacerCarte();
            },
          });
        } }, 'Compléter avec Fragrantica'));
      e.lire = () => ({ marque: marque.value.trim(), nom: nom.value.trim(), concentration: concentration.value || undefined, contenanceMl: lireNombre(contenance.value) || undefined, prix: lireNombre(prix.value) });
    }

    // Photo (facultative), repliée pour garder la carte légère
    const details = h('details', {}, h('summary', { class: 'bouton lien' }, e.photo ? 'Photo ajoutée ✓' : 'Ajouter une photo'),
      selecteurPhoto({ onChange: ({ photo, couleur }) => { e.photo = photo; e.couleurPhoto = couleur; }, astuce: e.type === 'parfum' ? 'parfum' : 'vetement' }));
    c.append(details,
      h('button', { type: 'button', class: 'bouton principal plein', onclick: () => validerCarte(e).then(remplacerCarte).catch(erreur) }, 'Valider'));
    function remplacerCarte() { const n = carte(e, i); c.replaceWith(n); majControle(); }
    return c;
  }

  // Crée (une fois) la facture, et la met à jour avec les liens
  async function enregistrerFacture(liens = {}) {
    if (!factureEnregistree) {
      let fichierId;
      if (conserver.checked && contexte.fichier) {
        const fichier = await db.ecrire('fichiers', { mime: contexte.fichier.mime, nom: contexte.fichier.nom, donnees: contexte.fichier.buffer });
        fichierId = fichier.id;
      }
      factureEnregistree = { id: db.nouvelId(), source: contexte.source, texteBrut: contexte.texte, empreinte: contexte.empreinte, fichierId, articleIds: [], parfumIds: [] };
    }
    factureEnregistree = {
      ...factureEnregistree,
      magasin: magasin.value.trim() || undefined,
      date: date.value || undefined,
      total: lireNombre(total.value) ?? undefined,
      articleIds: [...factureEnregistree.articleIds, ...(liens.articleIds || [])],
      parfumIds: [...factureEnregistree.parfumIds, ...(liens.parfumIds || [])],
    };
    factureEnregistree = await db.ecrire('factures', factureEnregistree);
    return factureEnregistree;
  }

  async function validerCarte(e) {
    if (e.valide || e.ignore) return;
    const v = e.lire();
    if (!v.nom) { toast('Il manque le nom.'); return; }
    const facture = await enregistrerFacture();
    const commun = { prix: v.prix ?? undefined, dateAchat: date.value || undefined, magasin: magasin.value.trim() || undefined, factureId: facture.id };
    if (e.type === 'vetement') {
      const n = (e.b.quantite || 1) > 1 && e.plusieurs ? e.b.quantite : 1;
      const ops = [];
      const ids = [];
      for (let k = 0; k < n; k++) {
        let photoId;
        if (e.photo) { const ph = { ...e.photo, id: k === 0 ? e.photo.id : db.nouvelId() }; ops.push({ store: 'photos', objet: ph }); photoId = ph.id; }
        const id = db.nouvelId();
        ids.push(id);
        ops.push({ store: 'articles', objet: {
          id, nom: v.nom, categorie: v.categorie, marque: v.marque || undefined,
          couleurs: v.couleur ? [v.couleur] : e.couleurPhoto ? [e.couleurPhoto] : [], taille: v.taille || undefined,
          saisons: [], occasions: [], statut: 'propre', photoId,
          notes: (e.b.quantite || 1) > 1 && n === 1 ? `Acheté en ${e.b.quantite} exemplaires` : undefined,
          ...commun,
        } });
      }
      await db.ecrireLot(ops);
      await enregistrerFacture({ articleIds: ids });
      e.resume = `${v.nom}${n > 1 ? ' × ' + n : ''} ajouté à la garde-robe`;
    } else {
      const parfums = await db.tous('parfums');
      const existant = parfums.find((p) => cleParfum(p.marque, p.nom) === cleParfum(v.marque, v.nom));
      let cible = null;
      if (existant) {
        const choix = await choisir({
          titre: 'Parfum déjà présent',
          message: `« ${existant.marque || ''} ${existant.nom} » est déjà dans ta collection.`,
          choix: [
            { label: 'Compléter la fiche existante', valeur: 'completer' },
            { label: 'Créer un nouveau flacon', valeur: 'nouveau', secondaire: true },
          ],
        });
        if (!choix) return;
        if (choix === 'completer') cible = existant;
      }
      const { versParfum } = await import('./fragrantica.js');
      const depuisFiche = e.fiche ? versParfum(e.fiche) : {};
      let parfum;
      if (cible) {
        parfum = { ...cible };
        const ajout = { ...depuisFiche, concentration: v.concentration, contenanceMl: v.contenanceMl, ...commun };
        for (const [k, val] of Object.entries(ajout)) {
          const vide = parfum[k] === undefined || parfum[k] === null || parfum[k] === '' || (Array.isArray(parfum[k]) && !parfum[k].length);
          if (vide && val !== undefined) parfum[k] = val;
        }
      } else {
        parfum = {
          saisons: [], moments: [], occasions: [], accords: [], notesTete: [], notesCoeur: [], notesFond: [],
          spraysParPort: 3,
          ...depuisFiche,
          marque: v.marque, nom: v.nom, concentration: v.concentration, contenanceMl: v.contenanceMl,
          niveauReference: { pourcent: e.niveau, date: new Date().toISOString() },
          ...commun,
        };
      }
      const ops = [];
      if (e.photo && !parfum.photoId) { ops.push({ store: 'photos', objet: e.photo }); parfum.photoId = e.photo.id; }
      ops.push({ store: 'parfums', objet: parfum });
      const ecrits = await db.ecrireLot(ops);
      const enreg = ecrits[ecrits.length - 1];
      await enregistrerFacture({ parfumIds: [enreg.id] });
      e.resume = `${v.marque} ${v.nom} ${cible ? 'complété' : 'ajouté aux parfums'}`;
    }
    e.valide = true;
  }

  async function toutValider() {
    try {
      let n = 0;
      for (const e of etats) {
        if (e.valide || e.ignore) continue;
        await validerCarte(e);
        if (e.valide) n++;
      }
      dessinerCartes();
      const restants = etats.filter((e) => !e.valide && !e.ignore).length;
      if (restants) { toast('Il reste des cartes à compléter.'); return; }
      panneau.fermer();
      const parfumsSeuls = etats.every((e) => e.ignore || e.type === 'parfum');
      toast(n ? `${pluriel(n, 'fiche validée', 'fiches validées')}` : 'Rien à valider');
      if (location.hash !== (parfumsSeuls ? '#/parfums' : '#/garde-robe')) location.hash = parfumsSeuls ? '#/parfums' : '#/garde-robe';
      else rafraichir();
    } catch (e) { erreur(e); }
  }

  function ajouterCarte() {
    etats.push({ b: { type: 'vetement', nom: '', categorie: 'autre', prix: null, quantite: 1, incertain: [] }, type: 'vetement', ignore: false, valide: false, photo: null, plusieurs: true, niveau: 100 });
    dessinerCartes();
  }

  dessinerCartes();
  const panneau = ouvrirPanneau({
    titre: 'Vérifier l\'import',
    plein: true,
    contenu: [
      h('div', { class: 'carte' },
        h('div', { class: 'grille-champs' }, champ('Magasin', magasin), champ('Date', date)),
        champ('Total (€)', total),
        zoneControle,
        contexte.fichier ? h('label', { class: 'case' }, conserver, 'Conserver l\'original (PDF)') : null,
        ignorees.length ? h('details', {}, h('summary', { class: 'aide', style: { minHeight: '44px', display: 'flex', alignItems: 'center' } }, `${pluriel(ignorees.length, 'ligne ignorée', 'lignes ignorées')} (frais, total, paiement…)`),
          h('ul', { class: 'aide' }, ignorees.map((l) => h('li', {}, l)))) : null),
      h('p', { class: 'aide' }, 'Les champs en orange ont été devinés : vérifie-les.'),
      cartes,
      h('button', { type: 'button', class: 'bouton secondaire plein', onclick: ajouterCarte }, 'Ajouter un article oublié'),
    ],
    pied: [h('button', { type: 'button', class: 'bouton principal', onclick: toutValider }, 'Tout valider')],
    onFermer: () => { if (factureEnregistree) rafraichir(); },
  });
}

// ---------- Détail d'une facture ----------

export async function ouvrirFacture(id) {
  const f = await db.lire('factures', id);
  if (!f) { toast('Facture introuvable.'); return; }
  const articles = (await Promise.all((f.articleIds || []).map((x) => db.lire('articles', x)))).filter(Boolean);
  const parfums = (await Promise.all((f.parfumIds || []).map((x) => db.lire('parfums', x)))).filter(Boolean);
  let lienPdf = null;
  if (f.fichierId) {
    const fichier = await db.lire('fichiers', f.fichierId);
    if (fichier) {
      const url = URL.createObjectURL(new Blob([fichier.donnees], { type: fichier.mime }));
      lienPdf = h('a', { class: 'bouton secondaire plein', href: url, target: '_blank', rel: 'noopener', download: fichier.nom || 'facture.pdf' }, icone('document', 20), ' Ouvrir le PDF original');
    }
  }
  const sources = { pdf: 'PDF', 'texte-colle': 'Texte collé', 'ocr-photo': 'Photo (OCR)' };
  const p = ouvrirPanneau({
    titre: f.magasin || 'Facture',
    plein: true,
    contenu: [
      h('div', { class: 'chiffres' },
        h('div', { class: 'chiffre' }, h('strong', {}, f.date ? dateFr(f.date) : '—'), h('span', {}, 'date')),
        h('div', { class: 'chiffre' }, h('strong', {}, f.total != null ? euros(f.total) : '—'), h('span', {}, 'total')),
        h('div', { class: 'chiffre' }, h('strong', {}, sources[f.source] || f.source), h('span', {}, 'source')),
        h('div', { class: 'chiffre' }, h('strong', {}, dateFr(f.creeLe)), h('span', {}, 'importée le'))),
      lienPdf,
      articles.length || parfums.length ? h('ul', { class: 'liste', style: { margin: '12px 0' } },
        articles.map((a) => h('li', {}, h('button', { type: 'button', class: 'ligne-liste', onclick: () => ouvrirFicheArticle(a.id) },
          vignette(a.photoId, { remplacement: remplacementArticle(a) }), h('span', { class: 'texte' }, h('strong', {}, a.nom), h('small', {}, LIBELLES.categorie[a.categorie])), h('span', { class: 'valeur' }, euros(a.prix))))),
        parfums.map((x) => h('li', {}, h('button', { type: 'button', class: 'ligne-liste', onclick: async () => (await import('./vue-parfums.js')).ouvrirFicheParfum(x.id) },
          vignette(x.photoId), h('span', { class: 'texte' }, h('strong', {}, x.nom), h('small', {}, x.marque || '')), h('span', { class: 'valeur' }, euros(x.prix)))))) : h('p', { class: 'aide' }, 'Aucun article lié.'),
      h('details', { open: !articles.length && !parfums.length }, h('summary', { class: 'bouton lien' }, 'Texte d\'origine'), h('pre', { class: 'texte-brut' }, f.texteBrut || '')),
      h('button', { type: 'button', class: 'bouton danger plein', style: { marginTop: '12px' }, onclick: async () => {
        const ok = await confirmer({ titre: 'Supprimer cette facture ?', message: 'La facture et son PDF sont supprimés. Les vêtements et parfums restent, sans lien vers la facture.', bouton: 'Supprimer', danger: true });
        if (!ok) return;
        const ops = [{ store: 'factures', supprimer: f.id }];
        if (f.fichierId) ops.push({ store: 'fichiers', supprimer: f.fichierId });
        for (const a of articles) ops.push({ store: 'articles', objet: { ...a, factureId: undefined } });
        for (const x of parfums) ops.push({ store: 'parfums', objet: { ...x, factureId: undefined } });
        await db.ecrireLot(ops);
        p.fermer();
        toast('Facture supprimée');
        rafraichir();
      } }, 'Supprimer la facture'),
    ],
    onFermer: () => { if (lienPdf) setTimeout(() => URL.revokeObjectURL(lienPdf.href), 60000); },
  });
}
