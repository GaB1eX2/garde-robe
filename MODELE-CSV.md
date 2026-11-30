# Modèle du Google Sheet (import CSV)

Trois onglets, un par fichier : **Vêtements**, **Parfums** et **Tenues**. La **première ligne** de chaque onglet contient les noms de colonnes ci-dessous, écrits exactement ainsi (l'ordre des colonnes n'a pas d'importance, les colonnes vides peuvent rester vides).

Fichiers modèles vides : `modele-vetements.csv`, `modele-parfums.csv` et `modele-tenues.csv` (aussi téléchargeables dans l'app, onglet Importer). Dans Google Sheets : Fichier › Importer › Importer › choisir le fichier › Remplacer la feuille actuelle.

## Règles communes

- **`id`** (obligatoire) : un identifiant unique et **fixe**, que tu ne changes jamais (ex. `V001`, `V002`… et `P001`, `P002`… pour les parfums). C'est lui qui permet de réimporter le Sheet sans créer de doublons. Ne le calcule pas avec une formule basée sur le numéro de ligne : trier le Sheet changerait les id.
- **`nom`** : obligatoire pour une nouvelle ligne.
- **Réimport** : un id nouveau crée une fiche ; un id connu met à jour la fiche. **Une cellule vide ne change rien** dans l'app. Les photos, le journal, les tenues et le niveau des parfums sont gardés. Une ligne effacée du Sheet n'est pas supprimée de l'app (archive-la ou supprime-la dans l'app).
- **Listes** dans une cellule : sépare les valeurs par des virgules (`printemps, été`). Le `;` et le `/` marchent aussi.
- **Prix** : `29,99` ou `29,99 €` ou `29.99`. Vide = prix inconnu (cadeau, vieux vêtement).
- **Dates** : `JJ/MM/AAAA` (ex. `14/10/2026`) ou `AAAA-MM-JJ`.
- Majuscules et accents sont tolérés (`Été`, `ete`, `ÉTÉ`).

## Onglet Vêtements

| Colonne | Contenu | Valeurs possibles |
|---|---|---|
| `id` | Identifiant fixe | ex. `V001` |
| `nom` | Nom du vêtement | ex. `Chemise oxford` |
| `categorie` | Catégorie | `haut`, `bas`, `veste`, `chaussures`, `chaussettes`, `accessoire`, `autre`. Un mot comme `pantalon`, `pull`, `baskets` est aussi compris. Vide : déduite du nom. **Les sous-vêtements (boxers, caleçons, slips…) ne sont pas suivis** : l'app refuse ces lignes |
| `marque` | Marque | texte libre |
| `couleurs` | Couleurs, la 1re est la principale | `noir`, `blanc`, `écru`, `beige`, `camel`, `marron`, `gris`, `bleu marine`, `bleu`, `bleu ciel`, `vert`, `kaki`, `bordeaux`, `rouge`, `rose`, `orange`, `jaune`, `violet`, `multicolore` (synonymes anglais acceptés : `navy`, `black`…) |
| `taille` | Taille | texte libre (`M`, `42`, `W32 L32`) |
| `matiere` | Matière | texte libre |
| `saisons` | Saisons | `printemps`, `été`, `automne`, `hiver`, ou `toutes` |
| `occasions` | Occasions | `quotidien`, `travail`, `soirée`, `sport`, `cérémonie` |
| `statut` | État | `propre`, `au sale`, `prêté`, `à retoucher`, `archivé`. **Laisse vide en général** : l'app gère seule le passage au sale et la lessive. Vide : `propre` pour une nouvelle fiche, inchangé sinon |
| `prix` | Prix payé | `35,95` |
| `date_achat` | Date d'achat | `14/10/2026` |
| `magasin` | Magasin | texte libre |
| `notes` | Remarques | texte libre |
| `ports_avant_lavage` | Nombre de ports avant de passer au sale | `2` pour un pull ; `0` = jamais. Vide : réglage de l'app (haut 1, pull/sweat/gilet 2, bas 3, chaussettes 1, vestes et chaussures jamais) |

Exemple :

```csv
id,nom,categorie,marque,couleurs,taille,matiere,saisons,occasions,statut,prix,date_achat,magasin,notes,ports_avant_lavage
V001,Chemise oxford,haut,Zara,"bleu ciel, blanc",L,Coton,"printemps, été","quotidien, travail",propre,"35,95",14/10/2026,Zara,
V002,Jean slim,bas,Levi's,noir,W32 L32,Denim,toutes,quotidien,,"99,95",05/11/2026,Zalando,
V003,Baskets Air Max 90,chaussures,Nike,blanc,42,,"printemps, été",sport,,,,,Cadeau
```

## Onglet Parfums

| Colonne | Contenu | Valeurs possibles |
|---|---|---|
| `id` | Identifiant fixe | ex. `P001` |
| `nom` | Nom du parfum | ex. `Sauvage` |
| `marque` | Maison | ex. `Dior` |
| `concentration` | Concentration | `EDC`, `EDT`, `EDP`, `parfum` (ou `eau de toilette`, `extrait`…) |
| `contenance_ml` | Contenance du flacon | `100` (nécessaire pour le coût par spray et le niveau) |
| `prix` | Prix payé | `129,00` |
| `date_achat` | Date d'achat | `02/11/2026` |
| `magasin` | Magasin | texte libre |
| `niveau` | Niveau actuel du flacon en %, **à la création seulement** | `0` à `100` (vide = 100). Ensuite, mets-le à jour dans l'app |
| `sprays_par_port` | Pulvérisations par jour porté | vide = 3 |
| `public` | Public | `homme`, `femme`, `mixte` |
| `groupe_olfactif` | Libellé de Fragrantica | ex. `Woody Spicy` |
| `famille` | Famille | `hespéridé`, `aromatique`, `fougère`, `boisé`, `ambré`, `floral`, `chypré`, `cuir`, `gourmand`, `aquatique` (le 1er mot de `Boisé épicé` suffit) |
| `accords` | Accords principaux | `boisé, épicé chaud, ambré` |
| `notes_tete` | Notes de tête | `bergamote, poivre` |
| `notes_coeur` | Notes de cœur | `lavande, géranium` |
| `notes_fond` | Notes de fond | `ambroxan, vanille` |
| `annee` | Année de sortie | `2018` |
| `nez` | Parfumeur | texte libre |
| `saisons` | Saisons | `printemps`, `été`, `automne`, `hiver`, ou `toutes` |
| `moments` | Moments | `jour`, `soir` |
| `occasions` | Occasions | `quotidien`, `travail`, `soirée`, `sport`, `cérémonie` |
| `notes` | Remarques | texte libre |

Exemple :

```csv
id,nom,marque,concentration,contenance_ml,prix,date_achat,magasin,niveau,sprays_par_port,public,groupe_olfactif,famille,accords,notes_tete,notes_coeur,notes_fond,annee,nez,saisons,moments,occasions,notes
P001,Sauvage,Dior,EDP,100,"129,00",02/11/2026,Sephora,80,3,homme,Aromatic Fougere,aromatique,"frais, épicé frais, ambré","bergamote, poivre","lavande, géranium","ambroxan, vanille",2018,François Demachy,"automne, hiver","jour, soir",quotidien,
```

## Onglet Tenues

Des compositions toutes faites (par exemple proposées par Claude pendant la saisie des vêtements). Les pièces sont désignées par leur **id** de l'onglet Vêtements, le parfum par son id de l'onglet Parfums. Un nom exact marche aussi s'il est unique, mais l'id est plus sûr.

| Colonne | Contenu | Valeurs possibles |
|---|---|---|
| `id` | Identifiant fixe de la tenue | ex. `T001` |
| `nom` | Nom de la tenue | ex. `Bureau décontracté` |
| `veste` | id de la veste (facultatif) | `V012`, ou `aucun` pour la retirer |
| `haut` | id du haut | `V001` |
| `bas` | id du bas | `V002` |
| `chaussures` | id des chaussures | `V005` |
| `chaussettes` | id de la paire de chaussettes (facultatif) | `V020`. Si elle n'est pas propre, l'app en propose une autre |
| `accessoires` | ids des accessoires | `V006, V007` |
| `parfum` | id du parfum (facultatif) | `P001`, ou `aucun` |
| `saisons` | Saisons | `printemps`, `été`, `automne`, `hiver`, ou `toutes` |
| `occasions` | Occasions | `quotidien`, `travail`, `soirée`, `sport`, `cérémonie` |
| `favori` | Tenue favorite | `oui`, `non` |
| `notes` | Remarques | texte libre |

**Importe les tenues en dernier**, après les vêtements et les parfums : l'app vérifie que chaque id existe et que la pièce est bien de la bonne catégorie (un pull dans la colonne `bas` est signalé). L'image de chaque tenue est créée à l'import avec les photos des pièces.

Exemple :

```csv
id,nom,veste,haut,bas,chaussures,chaussettes,accessoires,parfum,saisons,occasions,favori,notes
T001,Bureau décontracté,,V001,V002,V003,,,P001,"printemps, été",travail,oui,
```

## Importer dans l'app

- **Le plus simple sur iPhone** : dans l'app Google Sheets, sélectionne tout l'onglet (en-têtes compris), **Copier**, puis dans Garde-robe : **Importer › Coller depuis le Sheet**.
- **Ou avec un fichier** : dans Safari (version ordinateur du site), Fichier › Télécharger › **Valeurs séparées par des virgules (.csv)**, puis **Importer › Importer le fichier CSV**.

L'app affiche un résumé avant d'écrire quoi que ce soit : fiches nouvelles, mises à jour, inchangées, lignes refusées (id manquant ou en double) et valeurs à vérifier (couleur inconnue, date illisible…).
