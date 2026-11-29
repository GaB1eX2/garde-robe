# Garde-robe

Web app personnelle (PWA) pour iPhone : garde-robe, collection de parfums, tenues, journal des ports et suivi des dépenses.
Elle se remplit à partir des factures (PDF, texte collé, photo de ticket) et des fiches Fragrantica (captures d'écran).
Elle marche hors ligne et **toutes les données restent sur l'appareil** (IndexedDB) : aucun serveur, aucune statistique, aucun script tiers.

Mise en ligne et installation : voir **[GUIDE.md](GUIDE.md)**.

## Rôle des fichiers

Tous les fichiers servis sont à la racine (l'envoi de dossiers vers GitHub depuis Safari iOS n'est pas possible).

| Fichier | Rôle |
|---|---|
| `index.html` | Coquille de l'app, balises iOS, barre d'onglets |
| `styles.css` | Styles (thème clair/sombre automatique) |
| `app.js` | Point d'entrée : routeur par hash, service worker, bandeau de mise à jour, aide à l'installation |
| `ui.js` | Petits composants d'interface : panneaux, confirmations, puces, étiquettes, sélecteur de photo |
| `format.js` | Formats français (29,99 € ; 29/11/2026) et libellés |
| `db.js` | IndexedDB : wrapper à promesses, schéma versionné et migrations |
| `images.js` | Redimensionnement, compression, vignettes, couleur dominante, vignette composée des tenues |
| `parser.js` | **Module pur** : analyse des factures (`analyserFacture`) et des fiches Fragrantica (`analyserFicheParfum`). Dictionnaires en tête de fichier |
| `calculs.js` | **Module pur** : coût par port, coût par spray, niveau estimé, dormants, statistiques |
| `sauvegarde.js` | **Module pur** : export / import JSON, validation, fusion |
| `pdf-texte.js` | Extraction du texte des PDF avec pdf.js |
| `ocr.js` | OCR sur l'appareil avec Tesseract.js (chargé seulement au premier usage) |
| `fragrantica.js` | Parcours d'import d'une fiche parfum (captures, revue, fusion) |
| `vue-*.js` | Un module par écran : accueil, garde-robe, importer, parfums, tenues, compositeur, journal, bilan, réglages |
| `sw.js` | Service worker : met toute l'app en cache (cache versionné) |
| `manifest.webmanifest`, `icon-*.png` | Installation sur l'écran d'accueil |
| `pdf.min.mjs`, `pdf.worker.min.mjs` | pdf.js 5.4.624 (Mozilla, Apache 2.0), build `legacy` |
| `tesseract*.js`, `*.traineddata.gz` | Tesseract.js 7.0.0 (Apache 2.0) et données de langue fra/eng, téléchargés seulement au premier OCR |
| `generer-icones.py` | Régénère les icônes (Python + Pillow) |
| `tests/` | Tests automatiques (inutile au fonctionnement de l'app) |
| `NOTES.md` | Décisions techniques et problèmes ouverts |

## Tests

```bash
node --test tests/
```

Parseur (exemples du cahier des charges, 5 factures et 6 fiches Fragrantica dans `tests/factures/` et `tests/fiches/`),
calculs et sauvegarde.

Test de fumée dans un navigateur (Playwright, taille iPhone XR ; sert lui-même le dépôt sous `/garde-robe/`) :

```bash
node tests/fumee.mjs
```

## Publier une mise à jour

1. Modifier les fichiers.
2. Augmenter `VERSION` dans `sw.js` (et `VERSION` dans `app.js`) : sinon les téléphones gardent l'ancienne version en cache.
3. Si un fichier est ajouté, l'ajouter à la liste `FICHIERS` de `sw.js`.
4. Dans l'app, le bandeau « Nouvelle version disponible — Recharger » apparaît.
