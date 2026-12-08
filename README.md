# YA-FE Connect · l'application de Yaoundé en Fête 2026

Application web du festival **YA-FE 2026, Yaoundé en Fête** (Palais des Congrès de Yaoundé, du 18 décembre 2026 au 3 janvier 2027).
Proposée et réalisée par **L'Odyssée de l'environnement**, sur la base de son application Odyssée Connect.

Elle s'ouvre dans le navigateur du téléphone et s'installe sur l'écran d'accueil comme une application. Rien à télécharger dans un magasin d'applications. Elle fonctionne aussi hors connexion avec les dernières informations reçues.

## Ce que fait l'application

| Écran | Pour le public |
|---|---|
| Accueil | Compte à rebours avant l'ouverture, puis « Jour N sur 17 ». Annonce de l'organisation (rouge si urgente). Ce soir au Grand Podium. Tarifs. |
| Programme | Les 17 jours, filtres (concerts, temps forts, famille, enfants, éco), favoris ★, ajout à l'agenda du téléphone avec rappel 30 min avant, partage WhatsApp. Les spectacles passés s'estompent, celui en cours est mis en avant. |
| Billetterie | Achat du pass journée ou du bracelet, paiement Orange Money ou MTN MoMo (CamPay), billets avec QR code gardés dans le téléphone, même hors connexion. |
| Contrôle des entrées | L'agent scanne le QR code avec son téléphone : entrée validée, déjà utilisé ou mauvais jour. Un billet ne passe qu'une fois. |
| Carte en direct | Ma position sur la carte, envoi de ma position à un ami (en direct pendant 3 heures si la base est branchée), itinéraire à pied jusqu'à un ami ou un stand. |
| Plan | Plan des espaces cliquable, points de tri, programme de chaque espace, itinéraire jusqu'au Palais des Congrès. |
| Exposants | Recherche, catégories, numéro de stand, lien vers le plan. Formulaire « Devenir exposant ». |
| Billets | Tarifs officiels et calculateur famille : pass journée ou bracelet, ce qui revient le moins cher. |
| Infos | Dates, lieu, horaires, questions fréquentes, appel / WhatsApp / e-mail de l'organisation, avis des visiteurs, installation de l'appli. |
| Éco-festival | Guide du tri, défi en 3 questions avec badge à partager, signalement d'un problème de propreté (L'Odyssée de l'environnement). |

Toute l'application existe en **français et en anglais** (bouton EN/FR en haut).

**Espace organisation** (connexion par e-mail et mot de passe) : annonces, programme, exposants, demandes d'exposants (statuts, WhatsApp direct), signalements de propreté, avis des visiteurs avec note moyenne. Exports CSV.

## Design

L'appli suit la maquette validée en décembre 2026 :
- en-tête avec menu, logo et cloche des annonces ;
- ruban « Édition 2026 » et bannière famille ;
- dates et lieu ;
- six tuiles : Programme, Exposants, Gastronomie, Jeux & Manèges, Activités familiales, Pass & Accès ;
- barre du bas : Accueil, Programme, Plan, Galerie, Plus ;
- **mode sombre et mode clair**. Par défaut, l'appli suit le réglage du téléphone ; le visiteur peut changer de mode dans Plus ou dans le menu.

La bannière et le logo d'en-tête (`images/`) sont découpés dans la maquette. Il faudra les remplacer par les fichiers en haute définition.


L'appli reprend la charte de ya-fe.com :
- le logo officiel ;
- la police Poppins ;
- le bleu marine #1d2a68, le rouge #e31b23, le vert #54b847 et le magenta #e5007d ;
- le bloc rouge « Modalités d'accès » ;
- les photos des quatre univers : concerts, gastronomie, jeux et manèges, commerce.

Pour l'instant, les visuels sont lus directement sur le site de YA-FE (`visuels` dans `js/config.js`). Avec leur accord, il faudra les copier dans `images/`.

## Deux modes de fonctionnement

1. **Sans base de données** (`supabaseUrl` vide dans `js/config.js`) : le programme et les infos viennent de `js/donnees.js` ; les demandes d'exposants, avis et signalements partent par **WhatsApp**. Utilisable tout de suite.
2. **Avec base de données** (projet Supabase dédié) : l'organisation gère tout en ligne depuis l'espace organisation et les demandes sont enregistrées. Si le réseau coupe, l'appli bascule toute seule sur WhatsApp.

## Contenus : règle de vérité

Seuls les éléments publiés sur ya-fe.com sont affichés comme sûrs : dates, lieu, tarifs, contacts, grandes lignes du programme. Tout le reste porte le badge **« À confirmer »** jusqu'à validation par l'organisation : heures, temps forts, plan, artistes. Aucun exposant ni artiste n'est inventé : la liste reste vide tant que l'organisation ne l'a pas fournie.

## Fichiers

- `js/config.js` : réglages (base de données, dates, tarifs, contacts).
- `js/donnees.js` : contenus de départ en FR/EN (espaces du plan, programme type, FAQ, tri).
- `js/app.js` : l'application.
- `supabase/migrations/001_schema_yafe.sql` : base de données et règles d'accès.
- `tests/` : vérification du schéma sur PostgreSQL (`tests/verifier_sql.sh`).
- `docs/mise-en-ligne.md` : mise en ligne pas à pas.
- `docs/revue-chatgpt.md` : relecture croisée par ChatGPT.
