// Tests du parseur de factures : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyserFacture, reconstruireLignes, trouverMontants, trouverDate, normaliserPourEmpreinte } from '../parser.js';

const lire = (f) => readFileSync(new URL('./factures/' + f, import.meta.url), 'utf8');

test('Exemple 1 : commande Zara (PDF)', () => {
  const r = analyserFacture(lire('1-zara-commande.txt'), { source: 'pdf' });
  assert.deepEqual(r.facture, { magasin: 'Zara', date: '2026-10-14', total: 65.90, source: 'pdf' });
  assert.equal(r.brouillons.length, 2);
  const [c, j] = r.brouillons;
  assert.deepEqual(
    { type: c.type, nom: c.nom, categorie: c.categorie, marque: c.marque, couleur: c.couleur, taille: c.taille, prix: c.prix, quantite: c.quantite, ligneSource: c.ligneSource, incertain: c.incertain },
    { type: 'vetement', nom: 'Chemise oxford regular fit', categorie: 'haut', marque: 'Zara', couleur: 'bleu ciel', taille: 'L', prix: 35.95, quantite: 1, ligneSource: 'CHEMISE OXFORD REGULAR FIT', incertain: [] },
  );
  assert.deepEqual(
    { nom: j.nom, categorie: j.categorie, couleur: j.couleur, taille: j.taille, prix: j.prix, ligneSource: j.ligneSource, incertain: j.incertain },
    { nom: 'Jean slim', categorie: 'bas', couleur: 'noir', taille: '42', prix: 29.95, ligneSource: 'JEAN SLIM', incertain: [] },
  );
  assert.deepEqual(r.ignorees, ['Livraison 0,00 €', 'Total TTC 65,90 €']);
  assert.equal(r.controle.sommeLignes, 65.90);
  assert.equal(r.controle.total, 65.90);
  assert.equal(r.controle.ecart, 0);
});

test('Exemple 2 : parfumerie Sephora', () => {
  const r = analyserFacture(lire('2-sephora.txt'), { source: 'pdf' });
  assert.equal(r.facture.magasin, 'Sephora');
  assert.equal(r.facture.date, '2026-11-02');
  assert.equal(r.facture.total, 129);
  assert.equal(r.brouillons.length, 1);
  const p = r.brouillons[0];
  assert.equal(p.type, 'parfum');
  assert.equal(p.marque, 'Dior');
  assert.equal(p.nom, 'Sauvage');
  assert.equal(p.concentration, 'eau-de-parfum');
  assert.equal(p.contenanceMl, 100);
  assert.equal(p.prix, 129);
  assert.equal(p.quantite, 1);
  assert.equal(r.ignorees.length, 2);
  assert.match(r.ignorees[0], /chantillon/);
  assert.match(r.ignorees[1], /^Total/);
  assert.equal(r.controle.ecart, 0);
});

test('Exemple 3 : ticket Celio collé depuis Texte en direct', () => {
  const r = analyserFacture(lire('3-celio-ticket.txt'), { source: 'texte-colle' });
  assert.equal(r.facture.magasin, 'Celio');
  assert.equal(r.facture.date, '2026-11-24');
  assert.equal(r.facture.total, 41.98);
  const [pull, chaussettes] = r.brouillons;
  assert.equal(r.brouillons.length, 2);
  assert.equal(pull.nom, 'Pull col rond');
  assert.equal(pull.categorie, 'haut');
  assert.equal(pull.marque, 'Celio');
  assert.equal(pull.couleur, 'écru');
  assert.equal(pull.taille, 'M');
  assert.ok(pull.incertain.includes('taille'));
  assert.equal(pull.prix, 31.99);
  assert.equal(chaussettes.nom, 'Chaussettes (lot de 3)');
  assert.equal(chaussettes.categorie, 'accessoire');
  assert.equal(chaussettes.prix, 9.99);
  assert.equal(chaussettes.quantite, 1);
  assert.deepEqual(r.ignorees, ['TOTAL EUR 41,98', 'CB 41,98']);
  assert.equal(r.controle.sommeLignes, 41.98);
  assert.equal(r.controle.ecart, 0);
});

test('Cas 4 : mail Zalando, la marque vient de la ligne', () => {
  const r = analyserFacture(lire('4-zalando-mail.txt'));
  assert.equal(r.facture.magasin, 'Zalando');
  assert.equal(r.facture.date, '2026-11-05');
  assert.equal(r.brouillons.length, 3);
  assert.deepEqual(r.brouillons.map((b) => b.marque), ['Nike Sportswear', "Levi's", 'Tommy Hilfiger']);
  assert.deepEqual(r.brouillons.map((b) => b.categorie), ['chaussures', 'bas', 'haut']);
  assert.deepEqual(r.brouillons.map((b) => b.taille), ['42', 'W32 L32', 'M']);
  assert.equal(r.brouillons[2].couleur, 'bleu marine');
  assert.ok(r.brouillons.every((b) => b.incertain.includes('marque')));
  assert.equal(r.controle.ecart, 0);
});

test('Cas 5 : Vinted, frais de protection et de port ignorés', () => {
  const r = analyserFacture(lire('5-vinted.txt'));
  assert.equal(r.facture.magasin, 'Vinted');
  assert.equal(r.brouillons.length, 1);
  const v = r.brouillons[0];
  assert.equal(v.categorie, 'veste');
  assert.equal(v.prix, 25);
  assert.equal(v.taille, 'M');
  assert.equal(v.marque, '');
  assert.equal(r.ignorees.length, 3);
  assert.equal(r.controle.frais, 5.44);
  assert.equal(r.controle.ecart, 0);
});

test('Cas 6 : ticket H&M avec « 2 x » le même t-shirt', () => {
  const r = analyserFacture(lire('6-hm-ticket.txt'));
  assert.equal(r.facture.magasin, 'H&M');
  const t = r.brouillons[0];
  assert.equal(t.nom, 'T-shirt regular fit');
  assert.equal(t.quantite, 2);
  assert.equal(t.prix, 7.99);
  assert.equal(r.brouillons[1].taille, 'W32 L32');
  assert.equal(r.controle.sommeLignes, 45.97);
  assert.equal(r.controle.ecart, 0);
});

test('Cas 7 : coffret parfum Nocibé', () => {
  const r = analyserFacture(lire('7-nocibe-coffret.txt'));
  assert.equal(r.facture.magasin, 'Nocibé');
  assert.equal(r.brouillons.length, 1);
  const p = r.brouillons[0];
  assert.equal(p.type, 'parfum');
  assert.equal(p.marque, 'Chanel');
  assert.match(p.nom, /coffret/i);
  assert.equal(p.contenanceMl, 100);
  assert.equal(p.concentration, 'eau-de-parfum');
  assert.equal(p.prix, 135);
});

test('Cas 8 : texte OCR bruité (O pour 0, espaces, lignes coupées)', () => {
  const r = analyserFacture(lire('8-ocr-bruite.txt'), { source: 'ocr-photo' });
  assert.equal(r.facture.magasin, 'Jules');
  assert.equal(r.facture.date, '2026-11-20');
  assert.equal(r.brouillons.length, 3);
  assert.equal(r.brouillons[0].nom, 'Chemise manches longues');
  assert.equal(r.brouillons[0].prix, 34.99);
  assert.equal(r.brouillons[1].prix, 29.90);
  assert.equal(r.brouillons[2].prix, 49.99);
  assert.equal(r.controle.ecart, 0);
});

test('Montants sous toutes leurs formes', () => {
  const v = (s) => trouverMontants(s).map((m) => m.valeur);
  assert.deepEqual(v('A 29,99'), [29.99]);
  assert.deepEqual(v('A 29.99'), [29.99]);
  assert.deepEqual(v('A 29,99€'), [29.99]);
  assert.deepEqual(v('A €29.99'), [29.99]);
  assert.deepEqual(v('REMISE -8,00'), [-8]);
  assert.deepEqual(v('le 14.10.2026'), []);
  assert.deepEqual(v('1.234,56 €'), [1234.56]);
});

test('Dates', () => {
  assert.equal(trouverDate('Le 14 octobre 2026'), '2026-10-14');
  assert.equal(trouverDate('14.10.2026'), '2026-10-14');
  assert.equal(trouverDate('14/10/26'), '2026-10-14');
  assert.equal(trouverDate('1er mars 2026'), '2026-03-01');
});

test('Reconstruction des lignes de PDF', () => {
  const items = [
    { str: '35,95 €', x: 400, y: 700, largeur: 40, hauteur: 10 },
    { str: 'CHEMISE', x: 50, y: 701, largeur: 45, hauteur: 10 },
    { str: 'OXFORD', x: 98, y: 699, largeur: 40, hauteur: 10 },
    { str: 'Total', x: 50, y: 650, largeur: 30, hauteur: 10 },
  ];
  assert.deepEqual(reconstruireLignes(items), ['CHEMISE OXFORD   35,95 €', 'Total']);
});

test("Empreinte insensible aux espaces", () => {
  assert.equal(normaliserPourEmpreinte('A  B\n\nC'), normaliserPourEmpreinte('a b\nc '));
});
