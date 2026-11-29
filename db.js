// Accès à IndexedDB : petit wrapper à base de promesses, schéma versionné.
import { REGLAGES_DEFAUT } from './calculs.js';

const NOM_BASE = 'garde-robe';
export const VERSION_SCHEMA = 1;

// Stores et index. Les migrations ajoutent sans jamais supprimer de données.
const MIGRATIONS = [
  // Version 1
  (db) => {
    const articles = db.createObjectStore('articles', { keyPath: 'id' });
    articles.createIndex('categorie', 'categorie');
    articles.createIndex('statut', 'statut');
    articles.createIndex('factureId', 'factureId');
    const parfums = db.createObjectStore('parfums', { keyPath: 'id' });
    parfums.createIndex('factureId', 'factureId');
    db.createObjectStore('tenues', { keyPath: 'id' });
    const journal = db.createObjectStore('journal', { keyPath: 'id' });
    journal.createIndex('date', 'date');
    const factures = db.createObjectStore('factures', { keyPath: 'id' });
    factures.createIndex('date', 'date');
    factures.createIndex('empreinte', 'empreinte');
    db.createObjectStore('photos', { keyPath: 'id' });
    db.createObjectStore('fichiers', { keyPath: 'id' });
    db.createObjectStore('reglages', { keyPath: 'id' });
  },
];

export const STORES = ['articles', 'parfums', 'tenues', 'journal', 'factures', 'photos', 'fichiers', 'reglages'];

let promesseBase = null;

function promesse(requete) {
  return new Promise((ok, ko) => {
    requete.onsuccess = () => ok(requete.result);
    requete.onerror = () => ko(requete.error);
  });
}

export function ouvrir() {
  if (promesseBase) return promesseBase;
  promesseBase = new Promise((ok, ko) => {
    const req = indexedDB.open(NOM_BASE, VERSION_SCHEMA);
    req.onupgradeneeded = (e) => {
      const db = req.result;
      for (let v = e.oldVersion; v < VERSION_SCHEMA; v++) MIGRATIONS[v](db, req.transaction);
    };
    req.onsuccess = () => {
      const db = req.result;
      // Une autre fenêtre ouvre une version plus récente : on se ferme proprement
      db.onversionchange = () => { db.close(); promesseBase = null; };
      ok(db);
    };
    req.onerror = () => ko(req.error);
    req.onblocked = () => ko(new Error("La base est bloquée par un autre onglet. Ferme les autres onglets de l'app."));
  });
  return promesseBase;
}

async function store(nom, mode = 'readonly') {
  const db = await ouvrir();
  return db.transaction(nom, mode).objectStore(nom);
}

function fin(tx) {
  return new Promise((ok, ko) => {
    tx.oncomplete = () => ok();
    tx.onerror = () => ko(tx.error);
    tx.onabort = () => ko(tx.error || new Error('Transaction annulée'));
  });
}

// Identifiant unique, avec repli pour les vieux Safari
export function nouvelId() {
  if (globalThis.crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const octets = new Uint8Array(16);
  if (globalThis.crypto && crypto.getRandomValues) crypto.getRandomValues(octets);
  else for (let i = 0; i < 16; i++) octets[i] = Math.floor(Math.random() * 256);
  octets[6] = (octets[6] & 0x0f) | 0x40;
  octets[8] = (octets[8] & 0x3f) | 0x80;
  const h = [...octets].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export async function tous(nom) {
  return promesse((await store(nom)).getAll());
}

export async function lire(nom, id) {
  if (!id) return undefined;
  return promesse((await store(nom)).get(id));
}

export async function parIndex(nom, index, valeur) {
  return promesse((await store(nom)).index(index).getAll(valeur));
}

// Écrit un enregistrement en mettant à jour creeLe / modifieLe
export async function ecrire(nom, objet) {
  const maintenant = new Date().toISOString();
  const copie = { ...objet };
  if (!copie.id) copie.id = nouvelId();
  if (!copie.creeLe) copie.creeLe = maintenant;
  copie.modifieLe = maintenant;
  const db = await ouvrir();
  const tx = db.transaction(nom, 'readwrite');
  tx.objectStore(nom).put(copie);
  await fin(tx);
  return copie;
}

// Écrit plusieurs enregistrements tels quels (import de sauvegarde), dans une seule transaction
export async function ecrireBrut(nom, objets) {
  const db = await ouvrir();
  const tx = db.transaction(nom, 'readwrite');
  const s = tx.objectStore(nom);
  for (const o of objets) s.put(o);
  await fin(tx);
}

// Écrit dans plusieurs stores à la fois : [{ store, objet }]. Tout ou rien.
export async function ecrireLot(operations) {
  const maintenant = new Date().toISOString();
  const noms = [...new Set(operations.map((o) => o.store))];
  const db = await ouvrir();
  const tx = db.transaction(noms, 'readwrite');
  const res = [];
  for (const op of operations) {
    if (op.supprimer) { tx.objectStore(op.store).delete(op.supprimer); continue; }
    const copie = { ...op.objet };
    if (!copie.id) copie.id = nouvelId();
    if (!copie.creeLe) copie.creeLe = maintenant;
    if (!op.brut) copie.modifieLe = maintenant;
    tx.objectStore(op.store).put(copie);
    res.push(copie);
  }
  await fin(tx);
  return res;
}

export async function supprimer(nom, id) {
  if (!id) return;
  const db = await ouvrir();
  const tx = db.transaction(nom, 'readwrite');
  tx.objectStore(nom).delete(id);
  await fin(tx);
}

export async function vider(noms = STORES) {
  const db = await ouvrir();
  const tx = db.transaction(noms, 'readwrite');
  for (const n of noms) tx.objectStore(n).clear();
  await fin(tx);
}

export async function compter(nom) {
  return promesse((await store(nom)).count());
}

// ---------- Réglages ----------

export async function reglages() {
  const r = await lire('reglages', 'reglages');
  return { ...REGLAGES_DEFAUT, ...(r || {}), versionSchema: VERSION_SCHEMA };
}

export async function majReglages(changements) {
  const actuels = await reglages();
  return ecrire('reglages', { ...actuels, ...changements, id: 'reglages' });
}

// Charge les tables utiles aux calculs
export async function toutCharger() {
  const [articles, parfums, tenues, journal, factures, r] = await Promise.all([
    tous('articles'), tous('parfums'), tous('tenues'), tous('journal'), tous('factures'), reglages(),
  ]);
  return { articles, parfums, tenues, journal, factures, reglages: r };
}

// Stockage persistant (Safari peut refuser : sans conséquence)
export async function demanderPersistance() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      const deja = navigator.storage.persisted ? await navigator.storage.persisted() : false;
      return deja || (await navigator.storage.persist());
    }
  } catch (e) { /* refus sans conséquence */ }
  return false;
}
