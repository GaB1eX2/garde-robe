// Tests des fiches parfum Fragrantica
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyserFicheParfum, decouperLigneNotes, cleParfum } from '../parser.js';

const lire = (f) => readFileSync(new URL('./fiches/' + f, import.meta.url), 'utf8');

const ATTENDU_BOIS = {
  nom: "Bois d'Hiver", marque: 'Maison Exemple', public: 'homme', famille: 'boise', annee: 2023, nez: 'Jeanne Exemple',
  accords: ['boisé', 'épicé chaud', 'ambré', 'aromatique'],
  notesTete: ['bergamote', 'cardamome', 'poivre rose'], notesCoeur: ['lavande', 'iris'], notesFond: ['vétiver', 'cèdre', 'fève tonka'],
};

function verifierBois(p) {
  for (const [cle, val] of Object.entries(ATTENDU_BOIS)) assert.deepEqual(p[cle], val, cle);
  assert.equal(p.concentration, null);
}

test('Exemple 4 : fiche Fragrantica en anglais', () => {
  const r = analyserFicheParfum(lire('1-exemple-en.txt'));
  verifierBois(r.parfum);
  assert.equal(r.parfum.groupeOlfactif, 'Woody Spicy');
  assert.deepEqual(r.incertain, []);
  assert.ok(r.ignorees.includes('9:41'));
  assert.ok(r.ignorees.includes('fragrantica.com'));
  assert.ok(r.ignorees.some((l) => /votes/.test(l)));
});

test('Fiche en français', () => {
  const r = analyserFicheParfum(lire('2-exemple-fr.txt'));
  verifierBois(r.parfum);
  assert.equal(r.parfum.groupeOlfactif, 'Boisé Épicé');
});

test('« Top note is » au singulier et phrase « This is a new fragrance »', () => {
  const r = analyserFicheParfum(lire('3-top-note-singulier.txt'));
  assert.equal(r.parfum.nom, 'Citron Clair');
  assert.equal(r.parfum.public, 'mixte');
  assert.equal(r.parfum.famille, 'hesperide');
  assert.deepEqual(r.parfum.notesTete, ['citron']);
  assert.deepEqual(r.parfum.notesCoeur, ['menthe']);
  assert.deepEqual(r.parfum.notesFond, ['musc']);
});

test('Fiche sans nez', () => {
  const r = analyserFicheParfum(lire('4-sans-nez.txt'));
  assert.equal(r.parfum.nom, 'Nuit Velours');
  assert.equal(r.parfum.nez, '');
  assert.equal(r.parfum.famille, 'ambre');
  assert.equal(r.parfum.public, 'femme');
  assert.deepEqual(r.parfum.notesTete, ['mandarine', 'poivre rose']);
});

test('Captures qui se chevauchent (lignes en double)', () => {
  const r = analyserFicheParfum(lire('5-captures-chevauchees.txt'));
  verifierBois(r.parfum);
});

test('Fiche sans description : la pyramide découpe les notes', () => {
  const r = analyserFicheParfum(lire('6-pyramide-seule.txt'));
  assert.equal(r.parfum.nom, 'Ombre Nomade');
  assert.equal(r.parfum.marque, 'Louis Vuitton');
  assert.deepEqual(r.parfum.notesTete, ['oud', 'framboise']);
  assert.deepEqual(r.parfum.notesCoeur, ['encens', 'rose', 'safran', 'géranium']);
  assert.deepEqual(r.parfum.notesFond, ['benjoin', 'ambre', 'bouleau']);
  assert.ok(r.incertain.includes('groupeOlfactif'));
});

test('Découpage des lignes de notes', () => {
  assert.deepEqual(decouperLigneNotes('Pink Pepper Tonka Bean').notes, ['poivre rose', 'fève tonka']);
  const r = decouperLigneNotes('Bergamot Zorglub Flower');
  assert.equal(r.ambigu, true);
  assert.deepEqual(r.notes, ['bergamote', 'zorglub flower']);
});

test('Comparaison des parfums sans accents, casse ni concentration', () => {
  assert.equal(cleParfum('DIOR', 'Sauvage Eau de Parfum'), cleParfum('Dior', 'sauvage'));
  assert.notEqual(cleParfum('Dior', 'Sauvage Elixir'), cleParfum('Dior', 'Sauvage'));
});
