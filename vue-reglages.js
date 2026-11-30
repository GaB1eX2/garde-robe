// Réglages : sauvegarde (export / import), paramètres, stockage, installation, « Tout effacer ».
import * as db from './db.js';
import { h, icone, ouvrirPanneau, confirmer, choisir, toast, erreur, champ, saisie, choisirFichier, partagerFichier, rafraichir } from './ui.js';
import { dateFr, pluriel } from './format.js';
import { construireSauvegarde, validerSauvegarde, lireSauvegarde, fusionnerTable, nomFichierSauvegarde, TABLES } from './sauvegarde.js';
import { aideInstallation, estInstallee, VERSION } from './app.js';
import { oublierTout } from './images.js';
import { REGLAGES_DEFAUT } from './calculs.js';
import { chercherVille, arrondir } from './meteo.js';

const octets = (n) => (n > 1e9 ? (n / 1e9).toFixed(1).replace('.', ',') + ' Go' : n > 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' Mo' : Math.round(n / 1e3) + ' ko');

export async function afficher(conteneur) {
  const r = await db.reglages();
  const stockage = h('p', { class: 'aide' }, 'Calcul de l\'espace utilisé…');
  if (navigator.storage && navigator.storage.estimate) {
    navigator.storage.estimate().then(async (e) => {
      const persistant = navigator.storage.persisted ? await navigator.storage.persisted() : false;
      stockage.textContent = `${octets(e.usage || 0)} utilisés sur ${octets(e.quota || 0)} disponibles. ` + (persistant ? 'Stockage protégé contre le nettoyage automatique.' : 'Le système peut nettoyer les données d\'une app peu utilisée : exporte régulièrement.');
    }).catch(() => { stockage.textContent = 'Espace utilisé inconnu.'; });
  } else stockage.textContent = 'Espace utilisé inconnu sur cet appareil.';

  const spraysParMl = saisie({ value: String(r.spraysParMl), inputmode: 'decimal' });
  const seuil = saisie({ value: String(r.seuilAlerteParfum), inputmode: 'numeric' });
  const jours = saisie({ value: String(r.joursDormant), inputmode: 'numeric' });
  const lavageActuel = { ...REGLAGES_DEFAUT.lavage, ...(r.lavage || {}) };
  const champsLavage = [['haut', 'Hauts (t-shirts, chemises)'], ['pull', 'Pulls, sweats, gilets'], ['bas', 'Bas'], ['veste', 'Vestes'], ['chaussettes', 'Chaussettes'], ['chaussures', 'Chaussures']]
    .map(([cle, libelle]) => [cle, libelle, saisie({ value: String(lavageActuel[cle]), inputmode: 'numeric', 'aria-label': libelle })]);

  conteneur.append(
    h('header', { class: 'entete' },
      h('a', { class: 'bouton-icone', href: '#/bilan', 'aria-label': 'Retour au bilan' }, icone('retour')),
      h('h1', {}, 'Réglages')),

    h('section', { class: 'section' }, h('h2', {}, 'Sauvegarde'),
      h('p', { class: 'aide' }, r.derniereSauvegarde ? 'Dernière sauvegarde le ' + dateFr(r.derniereSauvegarde) + '.' : 'Aucune sauvegarde pour l\'instant.',
        ' Exporte une fois par mois et avant chaque grosse mise à jour, et range le fichier dans iCloud Drive.'),
      h('div', { class: 'pile-boutons' },
        h('button', { type: 'button', class: 'bouton principal', onclick: exporter }, 'Exporter une sauvegarde'),
        h('button', { type: 'button', class: 'bouton secondaire', onclick: importer }, 'Importer une sauvegarde'))),

    h('section', { class: 'section' }, h('h2', {}, 'Calculs'),
      h('div', { class: 'carte' },
        champ('Sprays par millilitre', spraysParMl, 'Par défaut 10 (environ 0,1 ml par pulvérisation).'),
        champ('Seuil d\'alerte des parfums (%)', seuil),
        champ('Jours avant « dormant »', jours),
        h('button', { type: 'button', class: 'bouton secondaire plein', onclick: async () => {
          const v = (x, def) => { const n = Number(String(x.value).replace(',', '.')); return n > 0 ? n : def; };
          await db.majReglages({ spraysParMl: v(spraysParMl, 10), seuilAlerteParfum: Math.min(100, v(seuil, 15)), joursDormant: Math.round(v(jours, 90)) });
          toast('Réglages enregistrés');
          rafraichir();
        } }, 'Enregistrer les réglages'))),

    h('section', { class: 'section' }, h('h2', {}, 'Météo'), carteMeteo(r)),

    h('section', { class: 'section' }, h('h2', {}, 'Lavage'),
      h('div', { class: 'carte' },
        h('p', { class: 'aide' }, 'Nombre de ports avant qu\'une pièce passe automatiquement « au sale » (0 = jamais). Une fiche peut avoir sa propre valeur (colonne ports_avant_lavage du Sheet). Les hauts et les bas ne sont jamais proposés deux jours de suite.'),
        h('div', { class: 'grille-champs' }, ...champsLavage.map(([cle, libelle, entree]) => champ(libelle, entree))),
        h('button', { type: 'button', class: 'bouton secondaire plein', onclick: async () => {
          const lavage = {};
          for (const [cle, , entree] of champsLavage) {
            const n = Number(entree.value);
            lavage[cle] = Number.isInteger(n) && n >= 0 ? n : REGLAGES_DEFAUT.lavage[cle];
          }
          await db.majReglages({ lavage, tenueDuJour: null });
          toast('Réglages de lavage enregistrés');
          rafraichir();
        } }, 'Enregistrer'))),

    h('section', { class: 'section' }, h('h2', {}, 'Stockage'), h('div', { class: 'carte' }, stockage)),

    h('section', { class: 'section' }, h('h2', {}, 'Installation'),
      h('div', { class: 'carte' }, estInstallee() ? h('p', {}, '✓ L\'app est installée sur l\'écran d\'accueil.') : aideInstallation())),

    h('section', { class: 'section' }, h('h2', {}, 'À propos'),
      h('p', { class: 'aide' }, 'Garde-robe, version ' + VERSION + '. Tes données restent sur cet appareil : rien n\'est envoyé sur Internet.')),

    h('section', { class: 'section' }, h('h2', {}, 'Zone dangereuse'),
      h('button', { type: 'button', class: 'bouton danger plein', onclick: toutEffacer }, 'Tout effacer')));
}

async function lireTout() {
  const donnees = {};
  for (const t of TABLES) donnees[t] = await db.tous(t);
  return donnees;
}

async function exporter() {
  try {
    const donnees = await lireTout();
    const maintenant = new Date();
    const json = JSON.stringify(construireSauvegarde(donnees, maintenant.toISOString()));
    if (!(await partagerFichier(nomFichierSauvegarde(maintenant), json, 'application/json'))) { toast('Export annulé'); return; }
    await db.majReglages({ derniereSauvegarde: maintenant.toISOString().slice(0, 10) });
    toast('Sauvegarde exportée (' + octets(json.length) + ')');
    rafraichir();
  } catch (e) { erreur(e); }
}

async function importer() {
  const [fichier] = await choisirFichier({ accept: 'application/json,.json' });
  if (!fichier) return;
  let obj;
  try { obj = JSON.parse(await fichier.text()); } catch (e) { toast('Ce fichier n\'est pas une sauvegarde lisible.'); return; }
  const v = validerSauvegarde(obj);
  if (!v.ok) { toast(v.erreur, 5000); return; }
  const rs = v.resume;
  const choix = await choisir({
    titre: 'Importer la sauvegarde',
    message: `Sauvegarde du ${dateFr(rs.date)} : ${pluriel(rs.articles, 'article')}, ${pluriel(rs.parfums, 'parfum')}, ${pluriel(rs.tenues, 'tenue')}, ${pluriel(rs.ports, 'port')}, ${pluriel(rs.photos, 'photo')}.`,
    choix: [
      { label: 'Fusionner avec mes données', valeur: 'fusionner' },
      { label: 'Tout remplacer', valeur: 'remplacer', danger: true },
    ],
  });
  if (!choix) return;
  try {
    const donnees = lireSauvegarde(obj);
    if (choix === 'remplacer') {
      const ok1 = await confirmer({ titre: 'Tout remplacer ?', message: 'Toutes les données actuelles de l\'app seront effacées et remplacées par celles de la sauvegarde.', bouton: 'Continuer', danger: true });
      if (!ok1) return;
      const ok2 = await confirmer({ titre: 'Vraiment ?', message: 'Cette action est définitive. Les données actuelles ne pourront pas être récupérées.', bouton: 'Remplacer définitivement', danger: true });
      if (!ok2) return;
      await db.vider();
      oublierTout();
      for (const t of TABLES) if (donnees[t].length) await db.ecrireBrut(t, donnees[t]);
    } else {
      for (const t of TABLES) {
        const aEcrire = fusionnerTable(await db.tous(t), donnees[t]);
        if (aEcrire.length) await db.ecrireBrut(t, aEcrire);
      }
    }
    toast('Sauvegarde importée');
    location.hash = '#/garde-robe';
  } catch (e) { erreur(e); }
}

function toutEffacer() {
  const saisieMot = saisie({ placeholder: 'EFFACER', autocapitalize: 'characters', 'aria-label': 'Tape EFFACER pour confirmer' });
  const bouton = h('button', { type: 'button', class: 'bouton danger', disabled: true, onclick: async () => {
    if (saisieMot.value.trim() !== 'EFFACER') return;
    try {
      await db.vider();
      oublierTout();
      p.fermer();
      toast('Toutes les données ont été effacées');
      location.hash = '#/accueil';
    } catch (e) { erreur(e); }
  } }, 'Tout effacer');
  saisieMot.addEventListener('input', () => { bouton.disabled = saisieMot.value.trim() !== 'EFFACER'; });
  const p = ouvrirPanneau({
    titre: 'Tout effacer',
    contenu: [
      h('p', {}, 'Tous tes vêtements, parfums, tenues, ports, factures et photos seront supprimés de cet appareil. Exporte une sauvegarde avant si tu veux pouvoir revenir en arrière.'),
      champ('Tape EFFACER pour confirmer', saisieMot),
    ],
    pied: [h('button', { type: 'button', class: 'bouton secondaire', onclick: () => p.fermer() }, 'Annuler'), bouton],
  });
}

// Réglage de la météo : ville cherchée sur Open-Meteo, ou position du téléphone arrondie à ~10 km
function carteMeteo(r) {
  const lieu = r.meteoLieu;
  const resultats = h('div', { class: 'pile-boutons' });
  const ville = saisie({ placeholder: 'ex. Lyon', 'aria-label': 'Ville', enterkeyhint: 'search' });
  const enregistrer = async (l) => {
    await db.majReglages({ meteoLieu: l, meteoDuJour: null, tenueDuJour: null });
    toast('Météo : ' + l.nom.split(',')[0]);
    rafraichir();
  };
  const chercher = async () => {
    if (!ville.value.trim()) return;
    try {
      const liste = await chercherVille(ville.value.trim());
      resultats.replaceChildren(...(liste.length ? liste.map((l) => h('button', { type: 'button', class: 'bouton secondaire', onclick: () => enregistrer(l) }, l.nom))
        : [h('p', { class: 'aide' }, 'Aucune ville trouvée.')]));
    } catch (e) { toast('Recherche impossible : vérifie ta connexion.'); }
  };
  ville.addEventListener('keydown', (e) => { if (e.key === 'Enter') chercher(); });
  const position = () => {
    if (!navigator.geolocation) { toast('Position indisponible sur cet appareil.'); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => enregistrer({ nom: 'Ma position', lat: arrondir(p.coords.latitude), lon: arrondir(p.coords.longitude) }),
      () => toast('Position refusée. Cherche plutôt ta ville.'),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 3600000 });
  };
  return h('div', { class: 'carte' },
    h('p', {}, lieu ? 'Météo activée pour ' : 'Météo désactivée : la tenue du jour suit seulement la saison.', lieu ? h('strong', {}, lieu.nom) : null),
    h('p', { class: 'aide' }, 'La météo vient d\'Open-Meteo (gratuit). L\'app lui envoie seulement le nom de la ville cherchée, puis une position arrondie à environ 10 km. Aucune autre donnée ne quitte le téléphone. Sans réseau, la tenue suit la saison.'),
    h('div', { class: 'ligne-boutons' }, ville, h('button', { type: 'button', class: 'bouton secondaire', onclick: chercher }, 'Chercher')),
    resultats,
    h('div', { class: 'ligne-boutons', style: { marginTop: '8px' } },
      h('button', { type: 'button', class: 'bouton secondaire', onclick: position }, 'Utiliser ma position'),
      lieu ? h('button', { type: 'button', class: 'bouton secondaire', onclick: async () => {
        await db.majReglages({ meteoLieu: null, meteoDuJour: null, tenueDuJour: null });
        toast('Météo désactivée');
        rafraichir();
      } }, 'Désactiver') : null));
}
