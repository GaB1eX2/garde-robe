// Tests de la météo et de son effet sur la tenue du jour
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lirePrevision, lireVilles, urlPrevision, conditions, resumeMeteo } from '../meteo.js';
import { proposerTenue, inadaptee } from '../suggestion.js';
import { REGLAGES_DEFAUT } from '../calculs.js';

const R = { ...REGLAGES_DEFAUT };
const zero = () => 0;
const art = (id, categorie, nom, extra = {}) => ({ id, categorie, nom, statut: 'propre', creeLe: '2026-01-01T00:00:00Z', ...extra });

test('Lecture des réponses Open-Meteo', () => {
  const json = { daily: { time: ['2026-11-30'], temperature_2m_max: [14.2], temperature_2m_min: [6.1], precipitation_probability_max: [70], weather_code: [61] } };
  assert.deepEqual(lirePrevision(json), { date: '2026-11-30', tmin: 6.1, tmax: 14.2, pluie: 70, code: 61 });
  assert.throws(() => lirePrevision({}));
  assert.deepEqual(lireVilles({ results: [{ name: 'Lyon', admin1: 'Auvergne-Rhône-Alpes', country: 'France', latitude: 45.75801, longitude: 4.83566 }] }),
    [{ nom: 'Lyon, Auvergne-Rhône-Alpes, France', lat: 45.8, lon: 4.8 }]);
  assert.deepEqual(lireVilles({}), []);
  // Position envoyée arrondie à ~10 km
  assert.match(urlPrevision(45.75801, 4.83566), /latitude=45\.8&longitude=4\.8/);
  assert.equal(resumeMeteo({ tmin: 6.1, tmax: 14.2, pluie: 70, code: 61 }), 'Pluie · 6° / 14° · pluie 70 %');
});

test('Conditions : chaud, frais, froid, pluie', () => {
  assert.deepEqual(conditions({ tmin: 18, tmax: 29, pluie: 0, code: 0 }), { chaud: true, doux: true, frais: false, froid: false, pluie: false, neige: false });
  const c = conditions({ tmin: 2, tmax: 7, pluie: 80, code: 61 });
  assert.equal(c.froid && c.frais && c.pluie, true);
  assert.equal(conditions(null), null);
});

const garde = [
  art('TS', 'haut', 'T-shirt blanc'), art('PU', 'haut', 'Pull laine'),
  art('JE', 'bas', 'Jean brut'), art('SH', 'bas', 'Short chino'),
  art('BA', 'chaussures', 'Baskets cuir'), art('SA', 'chaussures', 'Sandales'),
  art('MA', 'veste', 'Manteau laine'), art('PA', 'veste', 'Parka imperméable'),
];

test('Journée chaude : pas de pull ni de veste, même dans une tenue enregistrée', () => {
  const meteo = { tmin: 19, tmax: 30, pluie: 0, code: 0 };
  assert.equal(inadaptee(garde[1], conditions(meteo)), 'trop chaud');
  const tenues = [{ id: 'T', nom: 'Hiver', pieces: { veste: 'MA', haut: 'TS', bas: 'JE', chaussures: 'BA', accessoires: [] } }];
  const p = proposerTenue({ articles: garde, tenues, journal: [], reglages: R, aujourdhui: '2026-11-30', meteo, hasard: zero });
  assert.equal(p.tenueId, 'T');
  assert.equal(p.pieces.veste, undefined);
  assert.ok(p.notes.some((n) => /Veste retirée/.test(n)));
  const q = proposerTenue({ articles: garde, journal: [], reglages: R, aujourdhui: '2026-07-14', meteo, hasard: zero });
  assert.notEqual(q.pieces.haut, 'PU');
});

test('Journée froide et pluvieuse : veste imperméable ajoutée, ni short ni sandales', () => {
  const meteo = { tmin: 2, tmax: 7, pluie: 80, code: 61 };
  const p = proposerTenue({ articles: garde, journal: [], reglages: R, aujourdhui: '2026-04-10', meteo, hasard: zero });
  assert.equal(p.pieces.veste, 'PA');
  assert.equal(p.pieces.bas, 'JE');
  assert.equal(p.pieces.chaussures, 'BA');
  assert.equal(p.pieces.haut, 'PU'); // pull préféré quand il fait froid
  assert.ok(p.notes.some((n) => /Veste ajoutée.*pluie/.test(n)));
});

test('Sans météo : veste en automne, pas en été', () => {
  const a = proposerTenue({ articles: garde, journal: [], reglages: R, aujourdhui: '2026-11-30', hasard: zero });
  assert.ok(a.pieces.veste);
  const b = proposerTenue({ articles: garde, journal: [], reglages: R, aujourdhui: '2026-07-14', hasard: zero });
  assert.equal(b.pieces.veste, undefined);
});
