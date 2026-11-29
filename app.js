// Point d'entrée : routeur par hash, barre d'onglets, service worker, aide à l'installation.
import * as db from './db.js';
import { h, vider, icone, definirRafraichissement, fermerTousPanneaux, ouvrirPanneau, erreur, boutonIcone } from './ui.js';

export const VERSION = '1.0.0 (cache v1)';

const ROUTES = {
  'accueil': { module: './vue-accueil.js', onglet: null },
  'garde-robe': { module: './vue-garde-robe.js', onglet: 'garde-robe' },
  'tenues': { module: './vue-tenues.js', onglet: 'tenues' },
  'composer': { module: './vue-compositeur.js', onglet: 'tenues' },
  'journal': { module: './vue-journal.js', onglet: 'tenues' },
  'importer': { module: './vue-importer.js', onglet: 'importer' },
  'parfums': { module: './vue-parfums.js', onglet: 'parfums' },
  'bilan': { module: './vue-bilan.js', onglet: 'bilan' },
  'reglages': { module: './vue-reglages.js', onglet: 'bilan' },
};

const ecran = document.getElementById('ecran');
let jeton = 0;

function lireHash() {
  const morceaux = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  return { nom: morceaux[0] || '', params: morceaux.slice(1) };
}

async function afficher({ garderPanneaux = false } = {}) {
  const monJeton = ++jeton;
  let { nom, params } = lireHash();
  if (!ROUTES[nom]) {
    nom = (await estVide()) ? 'accueil' : 'garde-robe';
    history.replaceState(null, '', '#/' + nom);
  }
  if (!garderPanneaux) fermerTousPanneaux();
  const route = ROUTES[nom];
  for (const a of document.querySelectorAll('.onglets a')) {
    const actif = a.dataset.onglet === route.onglet;
    a.classList.toggle('actif', actif);
    if (actif) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  try {
    const module = await import(route.module);
    if (monJeton !== jeton) return;
    const conteneur = h('div', { class: 'vue vue-' + nom });
    // append « tolérant » : ignore null / false (sinon le DOM écrit « null »)
    conteneur.append = (...e) => Element.prototype.append.apply(conteneur, e.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
    await module.afficher(conteneur, params);
    if (monJeton !== jeton) return;
    const defilement = garderPanneaux ? window.scrollY : 0;
    vider(ecran).append(conteneur);
    window.scrollTo(0, defilement);
  } catch (e) {
    erreur(e);
  }
}

async function estVide() {
  const [a, p, f] = await Promise.all([db.compter('articles'), db.compter('parfums'), db.compter('factures')]);
  return a + p + f === 0;
}

// Les vues demandent un nouvel affichage après une modification des données
definirRafraichissement(() => afficher({ garderPanneaux: true }));

window.addEventListener('hashchange', () => afficher());

// ---------- Installation ----------

export function estInstallee() {
  return navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
}

export function aideInstallation() {
  return h('div', { class: 'aide-installation' },
    h('ol', {},
      h('li', {}, 'Ouvre cette page dans ', h('strong', {}, 'Safari'), '.'),
      h('li', {}, 'Touche le bouton ', h('strong', {}, 'Partager'), ' ', icone('partager', 18), ' en bas de l\'écran.'),
      h('li', {}, 'Fais défiler et choisis ', h('strong', {}, 'Sur l\'écran d\'accueil'), ', puis ', h('strong', {}, 'Ajouter'), '.'),
      h('li', {}, 'Ouvre ensuite l\'app depuis son icône « Garde-robe ».')),
    h('p', { class: 'encart attention' }, h('strong', {}, 'Important'),
      'Les données de Safari et celles de l\'app installée sont séparées. Saisis tes vêtements uniquement dans l\'app installée.'));
}

export function ouvrirAideInstallation() {
  ouvrirPanneau({ titre: 'Installer l\'app', contenu: aideInstallation() });
}

function bandeau(texte, actions = [], fermable = true) {
  const zone = document.getElementById('bandeaux');
  const maj = () => document.body.classList.toggle('avec-bandeau', zone.children.length > 0);
  const b = h('div', { class: 'bandeau', role: 'status' }, h('span', {}, texte), actions,
    fermable ? boutonIcone('fermer', 'Masquer', () => { b.remove(); maj(); }) : null);
  b.retirer = () => { b.remove(); maj(); };
  zone.append(b);
  maj();
  return b;
}

async function proposerInstallation() {
  if (estInstallee()) return;
  const r = await db.reglages();
  if (r.aideInstallationVue) return;
  const b = bandeau('Installe l\'app sur ton écran d\'accueil pour l\'utiliser hors ligne.', [
    h('button', { type: 'button', class: 'bouton', onclick: () => { ouvrirAideInstallation(); b.retirer(); db.majReglages({ aideInstallationVue: true }); } }, 'Comment ?'),
  ]);
  b.querySelector('.bouton-icone').addEventListener('click', () => db.majReglages({ aideInstallationVue: true }));
}

// ---------- Service worker et mises à jour ----------

function surveillerMiseAJour(reg) {
  const proposer = (worker) => {
    if (document.querySelector('.bandeau-maj')) return;
    const b = bandeau('Nouvelle version disponible', [
      h('button', { type: 'button', class: 'bouton', onclick: () => { worker.postMessage({ type: 'ACTIVER' }); b.retirer(); } }, 'Recharger'),
    ], false);
    b.classList.add('bandeau-maj');
  };
  if (reg.waiting && navigator.serviceWorker.controller) proposer(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const nouveau = reg.installing;
    if (!nouveau) return;
    nouveau.addEventListener('statechange', () => {
      if (nouveau.state === 'installed' && navigator.serviceWorker.controller) proposer(nouveau);
    });
  });
  let recharge = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (recharge) return;
    recharge = true;
    location.reload();
  });
  // Vérifie les mises à jour au retour dans l'app
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
}

async function demarrer() {
  try {
    await db.ouvrir();
  } catch (e) {
    vider(ecran).append(h('div', { class: 'etat-vide' }, h('h3', {}, 'Stockage indisponible'),
      h('p', {}, 'L\'app ne peut pas enregistrer de données ici (navigation privée ?). Ouvre-la normalement depuis Safari.')));
    return;
  }
  await afficher();
  db.demanderPersistance();
  proposerInstallation();
  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      surveillerMiseAJour(reg);
    } catch (e) { console.warn('Service worker non enregistré', e); }
  }
}

demarrer();
