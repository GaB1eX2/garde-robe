# NOTES — mémoire de travail

## Hypothèses
- Utilisateur seul, données sur un seul appareil (iPhone XR, iOS 18). iPad « au mieux ».
- Volumes modestes (quelques centaines d'articles) : on relit IndexedDB à chaque écran, sans cache global.
- La garde-robe et les parfums sont tenus dans un Google Sheet (onglets Vêtements et Parfums), importés en CSV.

## Historique
- **V1** (jalons 1 à 7) : import de factures (PDF, texte collé, OCR), fiches Fragrantica par captures, ajout manuel.
- **V2** (30/11/2026, demande de l'utilisateur) : ces imports et l'ajout manuel sont **retirés**. Une seule source :
  le CSV du Google Sheet (fichier ou cellules collées). pdf.js et Tesseract.js sont retirés du dépôt (app : 0,2 Mo).

- **V2.1** : onglet **Tenues** importé en CSV (pièces et parfum par id, ou par nom exact unique), image de la tenue
  générée à l'import. À importer après les vêtements et les parfums.

- **V2.2** : **tenue du jour automatique** (`suggestion.js`, pur et testé), passage automatique au sale après
  N ports (réglage par type, colonne `ports_avant_lavage`), repos d'un jour pour les hauts et les bas, bouton
  « Lessive faite ». Sous-vêtements retirés de l'app (refusés à l'import) ; **chaussettes** = catégorie à part,
  emplacement facultatif des tenues. L'app s'ouvre sur Tenues.

- **V2.3** : **météo** Open-Meteo (`meteo.js`), facultative (Réglages › Météo). Seule exception assumée à la règle
  « rien ne quitte le téléphone », acceptée par l'utilisateur : nom de la ville cherchée, puis position arrondie au
  dixième de degré (~10 km). Une prévision par jour, mise en cache ; hors ligne, retour à la saison.

## Vérifications
- `node --test tests/` : import CSV (lecture, prix/dates, modèles, vêtements, réimport, parfums), calculs, sauvegarde.
- `node tests/fumee.mjs` (Chromium à la taille d'un iPhone XR) : import CSV par fichier, photo ajoutée et gardée,
  réimport collé sans changement, parfums CSV + tenue portée (niveau 80 % → 79,7 %), écrans, export / effacer /
  import, hors ligne.

## Décisions
- **Branche Git** : travail sur `claude/beautiful-wozniak-5opews`, poussé aussi sur `main` (accord de l'utilisateur).
- **Import CSV, clé `id`** : fournie par l'utilisateur et stable ; elle devient l'id de la fiche dans IndexedDB.
  Id inconnu = création ; id connu = mise à jour ; **cellule vide = pas de changement** ; ligne retirée du Sheet =
  rien n'est supprimé. Les photos, le journal, les tenues et le niveau des parfums ne viennent jamais du CSV.
- **Tenues CSV** : une pièce introuvable ou rangée dans une autre catégorie donne un avertissement ; « aucun » retire
  une pièce ou le parfum.
- **Tenue du jour** : priorité aux tenues enregistrées dont toutes les pièces sont disponibles (favori +, pièces
  reposées +, un peu de hasard), sinon tenue composée avec la pièce la plus reposée par emplacement ; veste seulement
  en automne et en hiver. La proposition est gardée pour la journée (`reglages.tenueDuJour`). Pas de couleurs ni de
  météo pour l'instant. Rien n'est noté dans le journal sans « Je la porte ».
- **Règles météo** (`suggestion.js`) : chaud = max ≥ 25° ; doux = max ≥ 20° ; frais = max < 15° ou min < 7° ;
  froid = max < 9° ; pluie = code de pluie ou probabilité ≥ 50 %. Veste requise si frais/pluie/neige, retirée si doux
  et sec. Pièces écartées : pulls, bottes et doudounes s'il fait chaud ; shorts, sandales, débardeurs s'il fait froid ;
  sandales, daim, toile sous la pluie. Bonus : imperméable sous la pluie, manteau et pull s'il fait froid. Les saisons
  acceptées s'élargissent selon la température (journée chaude en avril → pièces d'été acceptées).
- **Open-Meteo non joignable depuis l'environnement de développement** (proxy) : codé sur le format documenté, testé
  avec des réponses simulées (tests/meteo.test.mjs, tests/fumee.mjs). À vérifier sur l'iPhone.
- **Compteur de lavage** : ports depuis `laveLe` (posé par « Lessive faite » ou quand une pièce repasse en propre),
  sinon depuis l'arrivée de la pièce dans l'app. Supprimer un port ne remet pas une pièce en propre.
- **Colonne `niveau` des parfums** : lue seulement à la création (ensuite l'app gère le niveau).
- **Coller depuis le Sheet** : les cellules copiées arrivent séparées par des tabulations ; le lecteur détecte
  virgule, point-virgule ou tabulation sur la ligne d'en-tête.
- **Valeurs tolérantes** : accents, majuscules, pluriels et synonymes (`EDP`, `au sale`, `toutes`, `pantalon` → bas,
  `navy` → bleu marine). Valeur inconnue = avertissement dans le résumé, jamais d'invention.
- **Tables `factures` et `fichiers`** gardées dans le schéma IndexedDB (aucune migration, sauvegardes V1 toujours lisibles).
- **Niveau affiché avec une décimale** (99,7 %) : sinon la baisse après un port serait invisible.
- **Bandeaux** (installation, mise à jour) en bas, au-dessus des onglets.
- **Test de fumée** : WebKit n'est pas installé ici ; Chromium à la taille d'un iPhone XR.

## Checklist manuelle (iPhone)
1. Ouvrir l'adresse GitHub Pages dans Safari, Partager › Sur l'écran d'accueil, ouvrir l'icône.
2. Copier l'onglet Vêtements dans Google Sheets, Importer › Coller depuis le Sheet, importer.
3. Ajouter une photo à un vêtement, fermer l'app, la rouvrir : le vêtement et sa photo sont là.
4. Mode avion, rouvrir l'app : tout s'affiche.

## Problèmes ouverts
- Le copier-coller depuis l'app Google Sheets iOS n'a pas pu être essayé ici (testé avec des tabulations, format standard).
