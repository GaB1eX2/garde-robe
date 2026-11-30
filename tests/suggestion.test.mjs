// Tests de la tenue du jour et des règles de lavage
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { limiteLavage, portsDepuisLavage, piecesAuSale, disponibilite, proposerTenue, saisonDuJour } from '../suggestion.js';
import { REGLAGES_DEFAUT } from '../calculs.js';

const R = { ...REGLAGES_DEFAUT };
const sansHasard = () => 0;
const art = (id, categorie, nom, extra = {}) => ({ id, categorie, nom, statut: 'propre', creeLe: '2026-11-01T08:00:00Z', ...extra });
const port = (date, ids, extra = {}) => ({ id: date + ids.join(), date, articleIds: ids, creeLe: date + 'T20:00:00Z', ...extra });

test('Limite de lavage : pull 2, t-shirt 1, bas 3, chaussures jamais, valeur de la fiche prioritaire', () => {
  assert.equal(limiteLavage(art('a', 'haut', 'Pull col rond'), R), 2);
  assert.equal(limiteLavage(art('b', 'haut', 'T-shirt blanc'), R), 1);
  assert.equal(limiteLavage(art('c', 'bas', 'Jean'), R), 3);
  assert.equal(limiteLavage(art('d', 'chaussures', 'Baskets'), R), 0);
  assert.equal(limiteLavage(art('e', 'haut', 'Pull', { portsAvantLavage: 4 }), R), 4);
  assert.equal(limiteLavage(art('f', 'haut', 'Pull'), { ...R, lavage: { ...R.lavage, pull: 3 } }), 3);
});

test('Un pull se porte 2 fois, jamais 2 jours d\'affilée, puis passe au sale', () => {
  const pull = art('P', 'haut', 'Pull col rond');
  let journal = [port('2026-11-20', ['P'])];
  // Le lendemain : il se repose
  assert.deepEqual(disponibilite(pull, journal, R, '2026-11-21'), { ok: false, raison: 'portée hier' });
  // Le surlendemain : de nouveau disponible
  assert.equal(disponibilite(pull, journal, R, '2026-11-22').ok, true);
  assert.deepEqual(piecesAuSale([pull], journal, R), []);
  journal = [...journal, port('2026-11-22', ['P'])];
  assert.equal(portsDepuisLavage(pull, journal), 2);
  assert.deepEqual(piecesAuSale([pull], journal, R).map((a) => a.id), ['P']);
  assert.deepEqual(disponibilite(pull, journal, R, '2026-11-24'), { ok: false, raison: 'à laver' });
  // Lavé : le compteur repart de zéro
  const lave = { ...pull, laveLe: '2026-11-23T10:00:00Z' };
  assert.equal(portsDepuisLavage(lave, journal), 0);
  assert.equal(disponibilite(lave, journal, R, '2026-11-24').ok, true);
});

test('Chaussures et vestes peuvent se remettre le lendemain', () => {
  const b = art('B', 'chaussures', 'Baskets');
  assert.equal(disponibilite(b, [port('2026-11-20', ['B'])], R, '2026-11-21').ok, true);
});

test('Tenue du jour : une tenue enregistrée disponible est choisie, sinon une tenue est composée', () => {
  const articles = [art('H1', 'haut', 'Chemise'), art('H2', 'haut', 'T-shirt'), art('B1', 'bas', 'Jean'), art('C1', 'chaussures', 'Baskets')];
  const tenues = [{ id: 'T1', nom: 'Bureau', pieces: { haut: 'H1', bas: 'B1', chaussures: 'C1', accessoires: [] }, saisons: [], parfumId: 'P1' }];
  const parfums = [{ id: 'P1', nom: 'Sauvage', contenanceMl: 100, niveauReference: { pourcent: 50 } }];
  const p = proposerTenue({ articles, tenues, parfums, journal: [], reglages: R, aujourdhui: '2026-11-30', hasard: sansHasard });
  assert.equal(p.tenueId, 'T1');
  assert.equal(p.parfumId, 'P1');
  // La chemise a été portée hier : la tenue T1 est écartée, une tenue est composée avec le t-shirt
  const hier = [port('2026-11-29', ['H1'])];
  const q = proposerTenue({ articles, tenues, parfums, journal: hier, reglages: R, aujourdhui: '2026-11-30', hasard: sansHasard });
  assert.equal(q.source, 'composee');
  assert.equal(q.pieces.haut, 'H2');
  assert.equal(q.pieces.bas, 'B1');
  assert.equal(q.pieces.veste, undefined);
  // « Autre proposition » : la tenue refusée n'est plus proposée
  const r = proposerTenue({ articles, tenues, parfums, journal: [], reglages: R, aujourdhui: '2026-11-30', exclure: ['t:T1'], hasard: sansHasard });
  assert.equal(r.source, 'composee');
});

test('Tenue du jour : rien de propre en haut, on le dit', () => {
  const articles = [art('H1', 'haut', 'T-shirt', { statut: 'au-sale' }), art('B1', 'bas', 'Jean')];
  const p = proposerTenue({ articles, journal: [], reglages: R, aujourdhui: '2026-11-30' });
  assert.deepEqual(p.manque, ['haut', 'chaussures']);
  assert.equal(p.pieces, undefined);
});

test('Saison du jour', () => {
  assert.equal(saisonDuJour('2026-11-30'), 'automne');
  assert.equal(saisonDuJour('2026-01-10'), 'hiver');
  assert.equal(saisonDuJour('2026-07-01'), 'ete');
});

test('Chaussettes : une paire propre est ajoutée, puis passe au sale après 1 port', async () => {
  const { piecesAuSale } = await import('../suggestion.js');
  const articles = [art('H', 'haut', 'T-shirt'), art('B', 'bas', 'Jean'), art('S1', 'chaussettes', 'Chaussettes noires'), art('S2', 'chaussettes', 'Chaussettes blanches', { statut: 'au-sale' })];
  const p = proposerTenue({ articles, journal: [], reglages: R, aujourdhui: '2026-11-30', hasard: sansHasard });
  assert.equal(p.pieces.chaussettes, 'S1');
  assert.deepEqual(piecesAuSale(articles, [port('2026-11-30', ['H', 'B', 'S1'])], R).map((a) => a.id).sort(), ['H', 'S1']);
});
