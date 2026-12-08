# Mise en ligne de YA-FE Connect

À faire **après l'accord de l'organisation de YA-FE**. Compter environ 1 heure.

## 1. Adresse sur LWS (10 min)

1. Panneau LWS > Domaines > `odyssee-env.com` > Sous-domaines : créer **`yafe.odyssee-env.com`**, avec le dossier `yafe.odyssee-env.com/`.
2. Activer le certificat SSL (Let's Encrypt) sur ce sous-domaine.
3. Si l'organisation préfère sa propre adresse (par exemple `app.ya-fe.com`), elle fait pointer cette adresse vers LWS. Il faut alors changer `urlPublique` dans `js/config.js`.

## 2. Base de données (20 min, facultatif le premier jour)

L'appli fonctionne sans base de données : les demandes arrivent par WhatsApp. La base permet à l'organisation de tout gérer elle-même.

1. Créer un **nouveau projet Supabase** nommé `yafe`, séparé de celui d'Odyssée Connect. Choisir la région Londres et l'offre gratuite.
2. SQL Editor : coller le contenu de `supabase/migrations/001_schema_yafe.sql`, puis cliquer sur Run.
3. Authentication > Users > Add user : créer un compte pour chaque organisateur.
4. SQL Editor, pour chaque compte :
   ```sql
   insert into public.organisateurs (user_id, nom, role)
   select id, 'Nom Prénom', 'admin' from auth.users where email = 'adresse@exemple.com';
   ```
5. Project Settings > API : copier l'URL et la clé **publishable** (jamais la clé secrète) dans `js/config.js`.
6. Dans l'appli, ouvrir Infos > Espace organisation > Programme > **Importer le programme de départ**, puis corriger les lignes.

## 3. Envoi sur LWS (5 min)

Sur GitHub, ouvrir l'onglet **Actions**, puis « YA-FE · dépôt sur LWS ». Choisir la branche `yafe-yaounde` et cliquer sur **Run workflow**.
Le workflow vérifie le code et la base, puis envoie les fichiers. Il utilise le même secret FTP que l'application de la course.

## 4. Contenus à demander à l'organisation

- Heure de l'ouverture officielle et horaires d'ouverture quotidiens.
- Programme du Grand Podium, soir par soir : artistes et heures.
- Liste des exposants, avec catégorie et numéro de stand.
- Plan réel du site : il remplace le plan indicatif (`zones` dans `js/donnees.js`).
- Points de vente des billets, en plus de l'entrée, et moyens de paiement acceptés.
- Logo officiel et accord pour l'utiliser.
- Numéro WhatsApp qui doit recevoir les demandes, s'il n'est pas le +237 620 21 17 16.

Quand un contenu est confirmé, retirer son badge « À confirmer » : dans l'espace organisation, ou dans `js/donnees.js` en supprimant `aConfirmer: true`.

## 5. Le jour J

- Diffuser un QR code qui mène à l'adresse de l'appli : billetterie, podium, réseaux sociaux.
- Publier les changements de dernière minute en **annonce urgente** (bandeau rouge sur l'accueil).
- Suivre chaque jour les signalements de propreté et les demandes d'exposants.
