// Tests de l'import CSV
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lireCSV, lirePrix, lireDate, preparerImportVetements, preparerImportParfums, COLONNES_VETEMENTS, COLONNES_PARFUMS } from '../csv.js';

const lire = (f) => readFileSync(new URL('./csv/' + f, import.meta.url), 'utf8');

test('Lecture CSV : guillemets, virgules dans les cellules, point-virgule, BOM', () => {
  assert.deepEqual(lireCSV('a,b,c\n1,"x, y","dit ""ok"""\n'), [['a', 'b', 'c'], ['1', 'x, y', 'dit "ok"']]);
  assert.deepEqual(lireCSV('﻿a;b\r\n1;2\r\n\r\n'), [['a', 'b'], ['1', '2']]);
  assert.deepEqual(lireCSV('a,b\n"ligne\nsur deux",2'), [['a', 'b'], ['ligne\nsur deux', '2']]);
});

test('Prix et dates au format français', () => {
  assert.equal(lirePrix('29,99 €'), 29.99);
  assert.equal(lirePrix('29.99'), 29.99);
  assert.equal(lirePrix('1 234,56'), 1234.56);
  assert.equal(lirePrix('1.234,56'), 1234.56);
  assert.equal(lirePrix(''), null);
  assert.ok(isNaN(lirePrix('gratuit')));
  assert.equal(lireDate('14/10/2026'), '2026-10-14');
  assert.equal(lireDate('2026-10-14'), '2026-10-14');
  assert.equal(lireDate('14/10/26'), '2026-10-14');
  assert.equal(lireDate('31/02/2026'), null);
});

test('Modèles : en-têtes des fichiers fournis', () => {
  assert.equal(readFileSync(new URL('../modele-vetements.csv', import.meta.url), 'utf8').split('\n')[0].trim(), COLONNES_VETEMENTS.join(','));
  assert.equal(readFileSync(new URL('../modele-parfums.csv', import.meta.url), 'utf8').split('\n')[0].trim(), COLONNES_PARFUMS.join(','));
});

test('Vêtements : import d\'un export Google Sheets', () => {
  const r = preparerImportVetements(lire('vetements.csv'));
  assert.equal(r.erreurs.length, 3);
  assert.deepEqual(r.erreurs.map((e) => e.ligne), [6, 7, 8]);
  assert.match(r.erreurs[2].message, /sous-vêtement/);
  assert.equal(r.nouveaux, 4);
  const [chemise, jean, pull, chaussettes] = r.aEcrire;
  assert.deepEqual(
    { id: chemise.id, nom: chemise.nom, categorie: chemise.categorie, marque: chemise.marque, couleurs: chemise.couleurs, taille: chemise.taille, saisons: chemise.saisons, occasions: chemise.occasions, statut: chemise.statut, prix: chemise.prix, dateAchat: chemise.dateAchat, magasin: chemise.magasin },
    { id: 'V001', nom: 'Chemise oxford', categorie: 'haut', marque: 'Zara', couleurs: ['bleu ciel', 'blanc'], taille: 'L', saisons: ['printemps', 'ete'], occasions: ['quotidien', 'travail'], statut: 'propre', prix: 35.95, dateAchat: '2026-10-14', magasin: 'Zara' },
  );
  assert.equal(jean.categorie, 'bas'); // « Pantalons » reconnu
  assert.equal(jean.statut, 'au-sale');
  assert.deepEqual(pull.saisons, ['printemps', 'ete', 'automne', 'hiver']); // « toutes »
  assert.equal(pull.categorie, 'haut'); // catégorie vide : déduite du nom
  assert.equal(pull.prix, undefined); // prix vide : inconnu
  assert.equal(chaussettes.categorie, 'chaussettes');
  assert.ok(r.avertissements.some((a) => a.ligne === 5 && /couleur « fuchsia »/.test(a.message)));
});

test('Vêtements : réimport = mise à jour, cellules vides sans effet, champs de l\'app conservés', () => {
  const existants = [{ id: 'V001', nom: 'Chemise oxford', categorie: 'haut', couleurs: ['bleu ciel'], statut: 'au-sale', prix: 30, photoId: 'photo-1', creeLe: '2026-01-01' }];
  const csv = 'id,nom,categorie,couleurs,statut,prix\nV001,Chemise oxford,haut,bleu ciel,,35.95\nV001b,Nouveau,haut,,,';
  const r = preparerImportVetements(csv, existants);
  assert.equal(r.misAJour, 1);
  assert.equal(r.nouveaux, 1);
  const maj = r.aEcrire[0];
  assert.equal(maj.prix, 35.95);
  assert.equal(maj.statut, 'au-sale'); // statut vide : on garde celui de l'app
  assert.equal(maj.photoId, 'photo-1');
  const r2 = preparerImportVetements('id,nom,prix\nV001,Chemise oxford,30', existants);
  assert.equal(r2.inchanges, 1);
  assert.equal(r2.aEcrire.length, 0);
});

test('Vêtements : fichier sans en-tête refusé', () => {
  assert.ok(preparerImportVetements('V001,Chemise').erreur);
  assert.ok(preparerImportVetements('').erreur);
});

test('Parfums : import, concentration abrégée, niveau initial, listes de notes', () => {
  const r = preparerImportParfums(lire('parfums.csv'), [], '2026-11-30T10:00:00.000Z');
  assert.equal(r.erreurs.length, 0);
  assert.equal(r.nouveaux, 2);
  const [sauvage, bois] = r.aEcrire;
  assert.equal(sauvage.marque, 'Dior');
  assert.equal(sauvage.concentration, 'eau-de-parfum');
  assert.equal(sauvage.contenanceMl, 100);
  assert.equal(sauvage.prix, 129);
  assert.deepEqual(sauvage.niveauReference, { pourcent: 80, date: '2026-11-30T10:00:00.000Z' });
  assert.equal(sauvage.spraysParPort, 3);
  assert.equal(sauvage.famille, 'aromatique');
  assert.deepEqual(sauvage.notesTete, ['bergamote', 'poivre']);
  assert.deepEqual(sauvage.moments, ['jour', 'soir']);
  assert.equal(bois.public, 'mixte');
  assert.equal(bois.famille, 'boise'); // « Boisé épicé » : premier mot
  assert.deepEqual(bois.niveauReference.pourcent, 100);
  assert.equal(bois.spraysParPort, 4);
  // Réimport : le niveau du CSV ne remplace pas celui de l'app
  const r2 = preparerImportParfums(lire('parfums.csv'), [{ ...sauvage, niveauReference: { pourcent: 42, date: 'x' } }, bois]);
  assert.equal(r2.inchanges, 2);
});

test('Tenues : pièces par id ou par nom, parfum, favori, avertissements', async () => {
  const { preparerImportTenues } = await import('../csv.js');
  const articles = [
    { id: 'V001', nom: 'Chemise oxford', categorie: 'haut' }, { id: 'V002', nom: 'Jean slim noir', categorie: 'bas' },
    { id: 'V005', nom: 'Baskets blanches', categorie: 'chaussures' }, { id: 'V006', nom: 'Ceinture cuir', categorie: 'accessoire' },
    { id: 'V007', nom: 'Montre', categorie: 'accessoire' },
  ];
  const parfums = [{ id: 'P001', nom: 'Sauvage' }];
  const r = preparerImportTenues(lire('tenues.csv'), [], { articles, parfums });
  assert.equal(r.erreurs.length, 0);
  assert.equal(r.nouveaux, 2);
  const [t1, t2] = r.aEcrire;
  assert.deepEqual(t1.pieces, { accessoires: ['V006', 'V007'], haut: 'V001', bas: 'V002', chaussures: 'V005' });
  assert.equal(t1.parfumId, 'P001');
  assert.equal(t1.favori, true);
  assert.deepEqual(t1.saisons, ['printemps', 'ete']);
  assert.equal(t2.pieces.haut, 'V001'); // retrouvé par son nom
  assert.equal(t2.pieces.bas, undefined);
  assert.ok(r.avertissements.some((a) => a.ligne === 3 && /V099/.test(a.message)));
  // Réimport : cellules vides sans effet, « aucun » retire la pièce
  const r2 = preparerImportTenues('id,nom,veste,parfum\nT001,,,aucun', [{ ...t1, vignetteId: 'img' }], { articles, parfums });
  assert.equal(r2.misAJour, 1);
  assert.equal(r2.aEcrire[0].parfumId, null);
  assert.equal(r2.aEcrire[0].pieces.haut, 'V001');
  assert.equal(r2.aEcrire[0].vignetteId, 'img');
});
