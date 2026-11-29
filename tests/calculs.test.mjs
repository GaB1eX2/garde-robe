// Tests des calculs et des sauvegardes
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as C from '../calculs.js';
import { euros } from '../format.js';
import { analyserFacture } from '../parser.js';
import { construireSauvegarde, validerSauvegarde, lireSauvegarde, fusionnerTable } from '../sauvegarde.js';

const reglages = { ...C.REGLAGES_DEFAUT };
const port = (i, extra) => ({ id: 'p' + i, date: `2026-11-${String(10 + i).padStart(2, '0')}`, articleIds: [], creeLe: '2026-11-20T10:00:00Z', ...extra });

test('Chemise à 35,95 € portée 4 fois : 8,99 € par port', () => {
  const chemise = { id: 'c', prix: 35.95 };
  const journal = [1, 2, 3, 4].map((i) => port(i, { articleIds: ['c'] }));
  const c = C.coutParPort(chemise, journal);
  assert.equal(c.ports, 4);
  assert.equal(euros(c.valeur), '8,99 €');
});

test('Coût par port : jamais porté et prix inconnu', () => {
  assert.deepEqual(C.coutParPort({ id: 'x', prix: 20 }, []), { valeur: 20, ports: 0, jamaisPorte: true, prixInconnu: false });
  assert.equal(C.coutParPort({ id: 'x' }, []).valeur, null);
});

test('Parfum de l\'exemple 2 : 0,13 € par spray, 0,39 € par port, 97 % après 10 ports', () => {
  const facture = analyserFacture(readFileSync(new URL('./factures/2-sephora.txt', import.meta.url), 'utf8'));
  const b = facture.brouillons[0];
  const parfum = { id: 'sv', prix: b.prix, contenanceMl: b.contenanceMl, spraysParPort: 3, niveauReference: { pourcent: 100, date: '2026-11-02T09:00:00.000Z' } };
  assert.equal(C.spraysTotal(parfum, reglages), 1000);
  assert.ok(Math.abs(C.coutParSpray(parfum, reglages) - 0.129) < 1e-12);
  assert.equal(euros(C.coutParSpray(parfum, reglages)), '0,13 €');
  assert.equal(euros(C.coutParPortParfum(parfum, reglages)), '0,39 €');
  const journal = Array.from({ length: 10 }, (_, i) => port(i, { parfumId: 'sv' }));
  assert.ok(Math.abs(C.niveauEstime(parfum, journal, reglages) - 97) < 1e-9);
});

test('Niveau : jamais sous 0 %, référence prise en compte, sprays saisis', () => {
  const parfum = { id: 'p', prix: 50, contenanceMl: 10, spraysParPort: 3, niveauReference: { pourcent: 50, date: '2026-11-15T12:00:00Z' } };
  const journal = [
    { id: 'a', date: '2026-11-14', parfumId: 'p', sprays: 30 }, // avant la référence : ignoré
    { id: 'b', date: '2026-11-15', parfumId: 'p', sprays: 10, creeLe: '2026-11-15T13:00:00Z' }, // même jour, après
    { id: 'c', date: '2026-11-16', parfumId: 'p' }, // défaut 3 sprays
  ];
  assert.ok(Math.abs(C.niveauEstime(parfum, journal, reglages) - (50 - 13)) < 1e-9);
  journal.push({ id: 'd', date: '2026-11-17', parfumId: 'p', sprays: 500 });
  assert.equal(C.niveauEstime(parfum, journal, reglages), 0);
  assert.equal(C.niveauEstime({ id: 'p', prix: 10 }, journal, reglages), null);
  assert.equal(C.coutParSpray({ id: 'p', contenanceMl: 50 }, reglages), null);
});

test('Dormants', () => {
  const journal = [{ id: 'j', date: '2026-07-01', articleIds: ['a'] }];
  assert.equal(C.estDormant({ id: 'a' }, journal, reglages, '2026-11-29'), true);
  assert.equal(C.estDormant({ id: 'a' }, journal, reglages, '2026-08-01'), false);
  assert.equal(C.estDormant({ id: 'b', dateAchat: '2026-11-20' }, journal, reglages, '2026-11-29'), false);
  assert.equal(C.estDormant({ id: 'b', dateAchat: '2026-09-01' }, journal, reglages, '2026-11-29'), true);
});

test('Statistiques du bilan', () => {
  const articles = [
    { id: 'a', categorie: 'haut', marque: 'Zara', prix: 30, dateAchat: '2026-10-14', statut: 'propre' },
    { id: 'b', categorie: 'bas', marque: 'Zara', prix: 50, dateAchat: '2026-11-02', statut: 'propre' },
    { id: 'c', categorie: 'haut', statut: 'propre' },
  ];
  const parfums = [{ id: 'p', marque: 'Dior', prix: 129, dateAchat: '2026-11-02' }];
  const journal = [{ id: 'j', date: '2026-11-20', articleIds: ['a'] }];
  const m = C.depensesParMois(articles, parfums, '2026-11-29');
  assert.equal(m.mois.length, 12);
  assert.equal(m.mois[11].cle, '2026-11');
  assert.equal(m.mois[11].total, 179);
  assert.equal(m.exclus, 1);
  assert.equal(C.depensesAnnee(articles, parfums, 2026).total, 209);
  assert.deepEqual(C.topMarques(articles, parfums).lignes[0], { marque: 'Dior', total: 129 });
  const jp = C.jamaisPortes(articles, journal);
  assert.equal(jp.liste.length, 2);
  assert.equal(jp.total, 50);
  assert.equal(jp.exclus, 1);
  assert.equal(C.rentabilite(articles, journal).exclus, 1);
});

test('Sauvegarde : export puis import redonne des données identiques', () => {
  const photo = new Uint8Array([0, 1, 2, 250, 255, 128]).buffer;
  const donnees = {
    articles: [{ id: 'a', nom: 'Chemise', couleurs: ['bleu'], prix: 35.95, modifieLe: '2026-11-01T00:00:00Z' }],
    parfums: [{ id: 'p', nom: 'Sauvage', niveauReference: { pourcent: 100, date: '2026-11-02' } }],
    tenues: [{ id: 't', pieces: { haut: 'a', accessoires: [] } }],
    journal: [{ id: 'j', date: '2026-11-20', articleIds: ['a'] }],
    factures: [{ id: 'f', texteBrut: 'ZARA', articleIds: ['a'], parfumIds: [] }],
    photos: [{ id: 'ph', mime: 'image/jpeg', vignette: photo, grande: photo, largeur: 3, hauteur: 2 }],
    fichiers: [],
    reglages: [{ ...C.REGLAGES_DEFAUT }],
  };
  const json = JSON.stringify(construireSauvegarde(donnees, '2026-11-29T00:00:00Z'));
  const relu = JSON.parse(json);
  const v = validerSauvegarde(relu);
  assert.equal(v.ok, true);
  assert.deepEqual(v.resume, { date: '2026-11-29T00:00:00Z', articles: 1, parfums: 1, tenues: 1, ports: 1, photos: 1, factures: 1 });
  const restaure = lireSauvegarde(relu);
  assert.deepEqual(restaure.articles, donnees.articles);
  assert.deepEqual(restaure.journal, donnees.journal);
  assert.deepEqual(new Uint8Array(restaure.photos[0].vignette), new Uint8Array(photo));
  assert.deepEqual({ ...restaure.photos[0], vignette: null, grande: null }, { ...donnees.photos[0], vignette: null, grande: null });
});

test('Sauvegarde : format invalide refusé, fusion par date de modification', () => {
  assert.equal(validerSauvegarde({ foo: 1 }).ok, false);
  assert.equal(validerSauvegarde(null).ok, false);
  const existants = [{ id: 'a', modifieLe: '2026-11-10' }, { id: 'b', modifieLe: '2026-11-10' }];
  const entrants = [{ id: 'a', modifieLe: '2026-11-01' }, { id: 'b', modifieLe: '2026-11-20' }, { id: 'c', modifieLe: '2026-01-01' }];
  assert.deepEqual(fusionnerTable(existants, entrants).map((x) => x.id), ['b', 'c']);
});
