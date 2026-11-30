# Garde-robe

Web app personnelle (PWA) pour iPhone : garde-robe, collection de parfums, tenues, journal des ports et suivi des dépenses.
Elle se remplit par import CSV depuis un Google Sheet (un onglet Vêtements, un onglet Parfums) : voir **[MODELE-CSV.md](MODELE-CSV.md)**.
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
| `csv.js` | **Module pur** : lecture des CSV (ou des cellules collées), conversion et fusion par `id` (`preparerImportVetements`, `preparerImportParfums`, `preparerImportTenues`) |
| `dictionnaires.js` | Catégories, couleurs (liste fermée et synonymes), notes et accords de base |
| `modele-vetements.csv`, `modele-parfums.csv`, `modele-tenues.csv` | Modèles vides (en-têtes) à importer dans Google Sheets |
| `suggestion.js` | **Module pur** : tenue du jour, règles de lavage (ports avant lavage, repos d'un jour) |
| `meteo.js` | Météo du jour avec Open-Meteo (lecture des réponses pure et testée, requêtes) |
| `calculs.js` | **Module pur** : coût par port, coût par spray, niveau estimé, dormants, statistiques |
| `sauvegarde.js` | **Module pur** : export / import JSON, validation, fusion |
| `vue-*.js` | Un module par écran : accueil, garde-robe, importer, parfums, tenues, compositeur, journal, bilan, réglages |
| `sw.js` | Service worker : met toute l'app en cache (cache versionné) |
| `manifest.webmanifest`, `icon-*.png` | Installation sur l'écran d'accueil |
| `generer-icones.py` | Régénère les icônes (Python + Pillow) |
| `tests/` | Tests automatiques (inutile au fonctionnement de l'app) |
| `NOTES.md` | Décisions techniques et problèmes ouverts |

## Tests

```bash
node --test tests/
```

Import CSV (fichiers d'exemple dans `tests/csv/`), calculs et sauvegarde.

Test de fumée dans un navigateur (Playwright, taille iPhone XR ; sert lui-même le dépôt sous `/garde-robe/`) :

```bash
node tests/fumee.mjs
```

## Publier une mise à jour

1. Modifier les fichiers.
2. Augmenter `VERSION` dans `sw.js` (et `VERSION` dans `app.js`) : sinon les téléphones gardent l'ancienne version en cache.
3. Si un fichier est ajouté, l'ajouter à la liste `FICHIERS` de `sw.js`.
4. Dans l'app, le bandeau « Nouvelle version disponible — Recharger » apparaît.
