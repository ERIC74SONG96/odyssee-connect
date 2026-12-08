# Journal des versions

Toutes les modifications notables de l'application, de la plus récente à la plus ancienne.
Format : chaque version liste ce qui a été **ajouté**, **modifié**, **corrigé**, et les **migrations** de base de données à appliquer.
Numérotation : `vMAJEUR.MINEUR.CORRECTIF` (par exemple v1.1.2 = deuxième correctif de la version 1.1).

## [Non publié]

Ce qui est fusionné dans `develop` mais pas encore en production. Chaque Pull Request ajoute sa ligne ici.

### 10 KM de l'Odyssée de Kinshasa 2027
- Nouvel événement **course** « 10 KM de l'Odyssée de Kinshasa 2027 » (samedi 10 juillet 2027, Kinshasa, RD Congo), ouvert par le lien `#event/10km-kinshasa-2027`.
- **Pas d'inscription pour l'instant** (`inscription: 'aucune'`) : la page affiche « Les inscriptions ouvriront prochainement, sous réserve des autorisations ». Le flux `course20km` (FCFA, Mobile Money Cameroun) reste réservé au 10 KM de Yaoundé.
- Une course sans inscription n'affiche plus « Pas d'inscription nécessaire » mais le message ci-dessus ; la photo du 10 KM de Yaoundé n'est plus utilisée pour les autres courses (bannière à la place).
- Migration `020_seed_10km_kinshasa.sql` : crée l'événement (idempotente par slug). **À appliquer après 018.**

### Événements : espace par événement + interface hackathon (étapes 1–2)
- Nouvelle notion de **contexte d'événement** : un lien `#event/<slug>` ouvre l'espace dédié d'un événement. Le **thème vert de l'Odyssée est conservé** sur toute l'app (charte unique). Le 10 KM devient un événement comme les autres (slug `10km-yaounde-2027`) **sans changer son fonctionnement**.
- Mécanisme de thème par événement **disponible mais désactivé par défaut** (colonne `couleur` laissée vide) — à n'utiliser que si l'association le décide un jour.
- **Sélecteur de type d'événement** dans l'onglet Événements (« Choisissez un type d'événement » : Courses, Hackathons, Forums, Campagnes d'action) → liste par type → événement.
- **Interface dédiée pour les hackathons** (héros thématisé, onglets Présentation / Équipes / Défis / Finale, bouton « S'inscrire au Hackathon »), sur le modèle de l'interface course. Candidature native, ou lien externe (`inscription: 'externe'` + `lien`) vers un formulaire Microsoft Forms.
- **Accueil transformé en hub général de l'Odyssée** : en-tête emblème + nom + slogan, 6 tuiles, et un bandeau « Événement à la une » qui ouvre l'espace du 10 KM (fini l'accueil centré sur la course).
- **Deux hackathons** : Brussels Green Hackathon (24 avril 2027) et Yaoundé Green Hackathon (3 juillet 2027), chacun avec son **visuel de héros dédié** (photo d'équipe + logo). Les images sont servies par un mappage `slug → image` côté app (fonctionne en prod sans colonne en base).
- Migration `018_evenements_contexte.sql` : colonnes `slug`, `couleur`, `couleur_accent` sur `evenements` (nullables), et `evenements_publics()` les renvoie. (Numéro 018 pour ne pas entrer en collision avec un 017 en cours.)
- Migration `019_seed_hackathons.sql` : crée les 2 événements hackathon publics (idempotente par slug). **À appliquer après 018.**

- **Seule L'Odyssée de l'environnement publie des photos dans le fil** (décision du 25/11/2026). Le public les voit, les aime et les commente. Publication immédiate par l'équipe connectée ; dépôt de photos réservé à l'équipe. Migration `006_fil_equipe.sql`, tests `tests/verifier_006.sql`.
- Fond de carte réglable dans `js/config.js` (`carte.tuiles`, `carte.attribution`) pour passer d'OpenStreetMap (essais) au fournisseur choisi pour le jour J (#8).

### Vérification des paiements par l'équipe — #27
- Nouvel onglet **Paiements à vérifier** dans l'espace organisateurs : paiements déclarés du plus ancien au plus récent, montant, opérateur, identifiant de transaction en grand, recherche par identifiant / référence / téléphone, filtre MTN ou Orange.
- **Refuser** un paiement introuvable avec un motif : l'inscription repasse « à payer », l'identifiant refusé est gardé dans un historique (il ne peut plus être déclaré par personne), le coureur voit le motif sur « Mon dossard » et l'écran de paiement, et dispose d'un nouveau délai complet.
- Alerte sur le tableau de bord quand un paiement attend depuis plus de 24 h ; compteur dans l'onglet.
- Procédure : `docs/equipe/verification-paiements.md`. Tests `tests/verifier_005.sql` et scénario dans `tests/verifier_demo.py`.
- Migration `005_verification_paiements.sql`.

### Chargement plus léger sur mobile (Cameroun)
- Polices (Inter, Barlow Condensed) et bibliothèque Supabase (2.119.2, dernière 2.x) servies depuis le site : plus d'appel à Google Fonts ni au CDN jsdelivr (chaque domaine externe coûte plusieurs allers-retours de ~170 ms depuis Yaoundé, et peut être bloqué par un opérateur).
- Images en WebP : image d'accueil 131 → 74 Ko, pictogrammes divisés par 3.
- Préchargement hors ligne allégé de ~190 Ko (le lecteur de QR code de l'équipe et l'image de démonstration ne sont plus téléchargés d'office).
- Hébergement LWS : compression gzip (le code passe d'environ 300 Ko à 80 Ko), cache d'un jour pour images et polices, en-têtes de sécurité ; dépôt automatique depuis `main` uniquement (environnement GitHub « production »).

### Audit de sécurité du SQL — #26
- Une inscription non payée ne garde sa place que jusqu'à sa **date limite de paiement** (création + 48 h par défaut, réglable dans l'espace organisateurs pour les inscriptions suivantes). Sans cela, des inscriptions abandonnées ou envoyées en masse pouvaient remplir le quota sans payer.
- Déclaration de paiement : verrous dans le même ordre que la création ; une inscription annulée ou payée ne peut plus repasser en « paiement déclaré » ; une ancienne référence expirée ne peut pas être payée si la même personne s'est réinscrite.
- Test de charge `tests/test_de_charge.sh` (#7) et index pour tenir la charge : 3 000 places sous 4 000 envois simultanés, ~500 inscriptions/s en local.
- Écran de paiement : « Votre place est réservée pendant 48 h : payez avant le… » ; message clair si le délai est dépassé.
- Espace organisateurs : places tenues, inscriptions hors délai signalées, réglage du délai.
- Tables : `anon` et `authenticated` n'ont plus que la lecture (filtrée par la RLS) ; plus de droit sur les séquences ; plus de dépôt anonyme de photos.
- Rapport : `docs/securite/audit-sql-2026-11-25.md`. Tests `tests/verifier_004.sql` (avec les droits par défaut de Supabase reproduits dans `tests/mock_supabase.sql`) et scénario ajouté à `tests/verifier_demo.py`.
- Migration `004_audit_securite.sql`.

### Ouverture des inscriptions et anti-doublons — #29, #28
- Interrupteur d'ouverture dans l'espace organisateurs (tableau de bord) : ouvertes / fermées, quota de la vague, message affiché quand c'est fermé. **Fermées par défaut** à l'installation. Sert aussi à suspendre en cas d'incident.
- Quota exact même sous forte affluence (créations sérialisées par un verrou) ; « Complet » affiché quand il est atteint ; « Plus que N places » sous 300 places.
- Clé d'envoi tirée par l'appli pour chaque formulaire : un double clic ou un nouvel essai après une coupure réseau renvoie la même référence au lieu de créer une seconde inscription.
- Même personne (nom, prénom, date de naissance, sans tenir compte de la casse ni des espaces) refusée si elle a déjà une inscription non annulée.
- Un identifiant de transaction Mobile Money ne peut être déclaré qu'une fois (inscriptions et dons confondus, par opérateur) ; index uniques en dernier recours.
- Même clé d'envoi avec des données modifiées : refus avec la référence déjà créée (seul l'appareil qui a rempli le formulaire la connaît) ; clé gardée pour la session de l'onglet ; effacée avec les coordonnées après la course.
- Avertissement dans l'espace organisateurs si le quota est inférieur aux inscriptions déjà faites.
- Tests SQL `tests/verifier_003.sql`, test de concurrence réel `tests/verifier_concurrence.sh` (20 envois simultanés pour 5 places ; même transaction déclarée en parallèle pour une inscription et un don), scénarios de démonstration ajoutés à `tests/verifier_demo.py`.
- Migration `003_ouverture_et_doublons.sql`.

### Données personnelles (loi n° 2024/017) — #6
- Inscription : e-mail obligatoire, ville plus demandée.
- Texte de consentement complet (finalités, hébergement en Europe, prestataires, effacement des coordonnées au plus tard trois mois après la course, données gardées pour les résultats, contact) ; chaque version conservée (`consentements_textes`), version et horodatage enregistrés avec l'inscription ; version inconnue refusée.
- Accord d'un parent ou représentant légal obligatoire pour les moins de 18 ans le jour de la course (appli et base) ; âge minimum de 10 ans apprécié le jour de la course.
- Effacement des coordonnées après la course : par l'équipe depuis l'espace organisateurs, ou automatiquement le 10 octobre 2027 si `pg_cron` est activé.
- Entrées malformées (date, don) refusées avec un message clair ; droits des fonctions explicites ; `search_path = public, pg_temp`.
- Tests SQL `tests/verifier_002.sql` : dates frontières de la majorité, compte non-staff refusé, droits effectifs.
- Migration `002_donnees_personnelles.sql`.

### Ajouté (documentation uniquement, aucun déploiement)
- Décision d'architecture ADR 001 : Supabase comme backend de la v1 (`docs/decisions/`).
- Règles de l'équipe, procédure d'incident et fiche de passation pour les assistants d'IA (`docs/equipe/`).

### Modifié
- Feuille de route : ouverture des inscriptions visée le 1er décembre 2026, sous conditions (juridique, sécurité, protocole de paiement, répétition générale) ; plan de repli ; paiement automatique visé pour février 2027.

## [v0.9.0] — 2026-11-25

Premier prototype complet, en mode démonstration.

### Ajouté
- Appli web installable (PWA), sans étape de construction : `index.html`, `css/app.css`, `js/`.
- Deux moteurs de données avec la même interface : Supabase (production) et démonstration (stockage du navigateur).
- Inscription, paiement Mobile Money validé par l'équipe, dossard avec QR code, retrait par scan.
- Trois épreuves : 3 km marche écologique et familiale, 5 km course populaire, 10 km défi sportif.
- Parcours proposés (boulevard du 20 Mai → Musée national) : `js/parcours.js`, fichiers GPX et GeoJSON dans `parcours/`.
- Carte OpenStreetMap (Leaflet), suivi en direct avec accord, fil photos modéré.
- Résultats, Fonds de solidarité, dons, boutique, bénévoles, formations, impact, espace organisateurs.
- Tests : `tests/verifier_demo.py` (écrans sans erreur), `tests/verifier_sql.sh` (migrations).

### Modifié
- L'événement s'appelle désormais **10 KM de Yaoundé 2027** (au lieu de 20 KM) ; les distances passent de 5 / 10 / 20 km à 3 / 5 / 10 km.

### Migrations
- `001_schema_initial.sql` : schéma complet (tables, sécurité, fonctions, dossier de photos).
