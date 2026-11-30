# Guide : mettre l'app en ligne et l'installer, depuis ton iPhone

Tout se fait dans Safari et l'app Fichiers. Compte 15 minutes la première fois.

## 1. Créer le compte et le dépôt GitHub

1. Dans Safari, va sur **github.com** et touche **Sign up**. Choisis un pseudo (il apparaîtra dans l'adresse de l'app), un e-mail et un mot de passe, puis valide le code reçu par mail.
2. Une fois connecté, touche le **+** en haut à droite, puis **New repository**.
3. Nom du dépôt : **garde-robe**. Coche **Public** et **Add a README file**. Touche **Create repository**.

> Si l'agent a déjà accès à ton dépôt, il y a envoyé les fichiers lui-même : passe directement à l'étape 3.

## 2. Envoyer les fichiers (seulement si tu as reçu un ZIP)

1. Enregistre `garde-robe.zip` dans l'app **Fichiers**, puis touche-le : iOS crée un dossier avec tous les fichiers.
2. Dans Safari, ouvre ton dépôt `garde-robe`, touche **Add file › Upload files**.
3. Touche **choose your files**, va dans le dossier décompressé, touche **Sélectionner** puis **Tout sélectionner**, et **Ouvrir**.
4. Attends la fin de l'envoi, puis touche **Commit changes** en bas.

Si le bouton **Add file** n'apparaît pas : dans Safari, touche **aA** dans la barre d'adresse, puis **Demander le site pour ordinateur**.

## 3. Activer la publication (GitHub Pages)

1. Dans ton dépôt, touche **Settings** (en version ordinateur si besoin, voir ci-dessus), puis **Pages** dans le menu.
2. Sous **Build and deployment**, Source : **Deploy from a branch**.
3. Branche : **main**, dossier : **/ (root)**. Touche **Save**.
4. Attends 1 à 2 minutes. Ton app est à l'adresse : `https://<ton-pseudo>.github.io/garde-robe/`

> Si l'agent a travaillé sur une autre branche (par exemple `claude/...`), soit tu fusionnes sa demande de fusion (**Pull requests › Merge pull request**), soit tu choisis directement cette branche à l'étape 3.

## 4. Installer l'app sur l'écran d'accueil

1. Ouvre l'adresse de l'app dans **Safari** (pas dans une autre app).
2. Touche **Partager** (le carré avec une flèche), fais défiler, puis **Sur l'écran d'accueil** › **Ajouter**.
3. Ouvre l'app **depuis son icône** « Garde-robe ».

**Important** : les données de Safari et celles de l'app installée sont séparées. Saisis tes vêtements **uniquement dans l'app installée**.

## 5. Remplir l'app depuis ton Google Sheet

Le détail des colonnes est dans **MODELE-CSV.md**.

1. Crée un Google Sheet avec trois onglets, **Vêtements**, **Parfums** et **Tenues**, dont la première ligne reprend les colonnes du modèle (fichiers `modele-vetements.csv`, `modele-parfums.csv` et `modele-tenues.csv`, aussi dans l'app : Importer › Télécharger le modèle).
2. Donne à chaque ligne un `id` fixe (`V001`, `V002`… ; `P001`… pour les parfums) et ne le change plus.
3. Dans l'app Google Sheets, sélectionne tout l'onglet (en-têtes compris) et touche **Copier**.
4. Dans Garde-robe : **Importer › Coller depuis le Sheet**, dans cet ordre : Vêtements, Parfums, puis Tenues. Vérifie le résumé, puis **Importer**.
5. Ajoute les photos dans l'app : touche un vêtement › Photo (ou colle une image détourée).

Quand tu modifies le Sheet, recommence les étapes 3 et 4 : les fiches sont mises à jour sans doublon, et les photos, le journal et les tenues sont gardés.

## 6. La tenue du jour

L'app s'ouvre sur l'onglet **Tenues**, avec la carte **Aujourd'hui** :

- Elle propose une tenue toute seule : d'abord une tenue de ton Sheet (ou du compositeur) dont toutes les pièces sont disponibles, sinon une tenue composée avec les pièces les moins portées récemment, de la saison. Elle ajoute une paire de chaussettes propre et un parfum.
- **Je la porte** l'enregistre dans le journal en un geste. **Ajuster** permet de changer une pièce. **Autre proposition** en tire une autre.
- Un haut ou un bas porté hier n'est jamais proposé le lendemain.
- Chaque pièce passe **au sale** toute seule après son nombre de ports (t-shirt 1, pull 2, bas 3, chaussettes 1 ; modifiable dans Bilan › Réglages, ou pièce par pièce avec la colonne `ports_avant_lavage`).
- Après la machine, touche **Lessive faite** : tout redevient propre.
- **Météo** (facultatif) : dans Bilan › Réglages › Météo, cherche ta ville (ou « Utiliser ma position »). La carte affiche alors la météo du jour, et la proposition s'adapte : veste ajoutée quand il fait frais ou qu'il pleut (imperméable de préférence), retirée quand il fait doux ; pas de pull ni de bottes quand il fait chaud ; pas de short, sandales ni débardeur quand il fait froid ; pas de sandales ni de daim sous la pluie. Sans réseau, la tenue suit la saison.

## 7. Tester le mode avion

1. Ouvre l'app une première fois avec Internet, attends quelques secondes.
2. Active le **mode avion**, ferme l'app (glisse-la vers le haut), rouvre-la : tout doit s'afficher.

## 8. Mettre à jour l'app

1. **Exporte d'abord une sauvegarde** (voir ci-dessous).
2. Remplace les fichiers modifiés dans le dépôt (Add file › Upload files, même manipulation qu'à l'étape 2), ou laisse l'agent faire l'envoi.
3. Attends 2 minutes, rouvre l'app : un bandeau **Nouvelle version disponible — Recharger** apparaît en bas. Touche **Recharger**.
   S'il n'apparaît pas, ferme complètement l'app et rouvre-la.

## 9. Sauvegarder tes données

Tes données ne sont que sur ton téléphone. Sauvegarde **une fois par mois** et **avant chaque mise à jour importante** :

1. Onglet **Bilan** › roue dentée (**Réglages**) › **Exporter une sauvegarde**.
2. Dans le menu de partage, choisis **Enregistrer dans Fichiers** › **iCloud Drive** › **Enregistrer**.

Le fichier s'appelle `garde-robe-sauvegarde-AAAA-MM-JJ.json` et contient tout, photos comprises.

## 10. Retrouver tes données sur un autre appareil (iPad)

1. Installe l'app sur l'iPad (étape 4).
2. Ouvre-la depuis son icône, puis **Bilan › Réglages › Importer une sauvegarde**, et choisis le fichier dans iCloud Drive.
3. **Fusionner** ajoute les données à celles déjà présentes (la version la plus récente de chaque fiche l'emporte). **Tout remplacer** efface d'abord l'appareil.

Il n'y a pas de synchronisation automatique : recommence l'export et l'import quand tu veux mettre l'iPad à jour.

## Astuces

- **Photo sans fond** : dans Photos, un appui long sur le vêtement le détoure. Touche **Copier**, puis dans la fiche de l'article, appui long sur « Appui long ici › Coller ».
