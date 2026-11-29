# NOTES — mémoire de travail

## Hypothèses
- Utilisateur seul, données sur un seul appareil (iPhone XR, iOS 18). iPad « au mieux ».
- Volumes modestes (quelques centaines d'articles) : on relit IndexedDB à chaque écran, sans cache global.
- Le texte des factures est en français ; les fiches Fragrantica en anglais ou en français.

## Jalons
1. Coquille PWA — fait
2. Données et garde-robe — fait
3. Import des factures (pdf.js, texte collé, parseur, revue, doublons, historique, OCR) — fait
4. Parfums (fiches, notes, Fragrantica, niveau, coûts) — fait
5. Tenues et journal — fait
6. Bilan et sauvegarde — fait
7. Finitions (états vides, accessibilité, docs, relecture) — fait

## Décisions
- **Branche Git** : l'environnement impose de travailler sur `claude/beautiful-wozniak-5opews` ; la fusion vers `main` se fait en une étape (voir GUIDE.md).
- **pdf.js 5.4.624, build `legacy`** copié dans le dépôt (`pdf.min.mjs`, `pdf.worker.min.mjs`, 1,6 Mo) : marche sous Safari 18 et laisse une chance au vieil iPad.
- **Tesseract.js 7.0.0** copié dans le dépôt, chargé seulement au premier OCR :
  `tesseract.min.js`, `tesseract-worker.min.js`, `tesseract-core-simd-lstm.wasm.js` (appareils récents),
  `tesseract-core-lstm.wasm.js` (repli sans SIMD), `fra.traineddata.gz`, `eng.traineddata.gz`.
  Données de langue : variante `4.0.0_best_int` (celle que Tesseract.js utilise par défaut ; la variante
  « fast » n'est pas publiée sur npm). Environ 11,6 Mo téléchargés une seule fois, puis mis en cache
  (`garde-robe-ocr-1`). Le choix SIMD / sans SIMD est fait par `ocr.js` (`WebAssembly.validate`).
- **Store supplémentaire `fichiers`** (8e table) pour les PDF originaux conservés (`Facture.fichierId`) :
  le store `photos` est réservé aux images.
- **Modules en plus de la liste** : `ui.js` (petits composants d'interface partagés), `format.js`
  (formats français), `ocr.js`, `pdf-texte.js`, `vue-accueil.js`, `vue-journal.js`, `vue-reglages.js`,
  `vue-compositeur.js`, `fragrantica.js` (parcours d'import de fiche, côté interface).
- **Niveau de référence** : `niveauReference.date` est un horodatage ISO complet. Un port compte s'il est
  daté après le jour de référence, ou le même jour mais saisi après la référence.
- **Couleur trouvée dans le nom sans libellé « Couleur »** : listée dans `incertain` (règle 10), comme la taille.
- **Marque d'un vêtement chez un multimarque** : premier segment avant « - » ; sinon premier mot s'il n'est
  ni une catégorie ni une couleur. Toujours marquée incertaine.
- **« X3 » collé au nom** : lot si le mot qui précède est au pluriel (chaussettes, boxers) ou si la ligne
  contient « lot » ; sinon quantité.
- **Contrôle de cohérence** : `ecart = total − (sommeLignes + frais)`, où `frais` = livraison, frais de
  port, protection acheteurs. Évite un faux écart sur les factures Vinted.
- **Séparateur de milliers avec espace** (« 1 234,56 ») non géré : trop ambigu avec une colonne quantité.
- **Test de fumée** : WebKit n'est pas installé dans l'environnement ; `tests/fumee.mjs` tourne avec
  Chromium à la taille d'un iPhone XR. Le test réel sur iPhone reste la checklist de la section 10.

## Checklist manuelle (iPhone)
1. Ouvrir l'adresse GitHub Pages dans Safari, Partager › Sur l'écran d'accueil, ouvrir l'icône.
2. Ajouter un vêtement avec photo, fermer l'app, la rouvrir : le vêtement est là.
3. Mode avion, rouvrir l'app : tout s'affiche, l'ajout marche.

## Problèmes ouverts
- Libellés français de Fragrantica non vérifiés sur le vrai site (table `LIBELLES_FICHE` en tête de `parser.js`).
- OCR lent sur iPhone XR (10 à 30 s par image).
