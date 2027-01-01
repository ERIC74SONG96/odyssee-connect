# Journal des versions

Toutes les modifications notables de l'application, de la plus récente à la plus ancienne.
Format : chaque version liste ce qui a été **ajouté**, **modifié**, **corrigé**, et les **migrations** de base de données à appliquer.
Numérotation : `vMAJEUR.MINEUR.CORRECTIF` (par exemple v1.1.2 = deuxième correctif de la version 1.1).

## [Non publié]

### Espace organisateur : ajouter un invité (01/01/2027, odc-v120, migration 063)
- « Inscrits » → « Ajouter un invité » : personne venue sans inscription, le prénom suffit. Elle compte parmi les inscrits et, si elle était là, les présents ; l'heure d'arrivée peut être corrigée après l'événement.
- « Compléter les informations » plus tard : nom, téléphone, e-mail, nombre de personnes. Seulement pour les personnes ajoutées par l'équipe.
- Possible après la date limite et au-delà du nombre de places (un message le signale). Le formulaire public ne change pas. Aucun accord n'est inventé : le consentement reste non enregistré pour ces personnes.
- Tests : dates dépassées depuis le 01/01/2027 (événement de démonstration et test 021) rendues glissantes.

### Accueil : table de l'invité au moment du scan (31/12, odc-v119, aucune migration)
- Après un billet accepté ou déjà entré, l'écran affiche en grand la table et les chaises de la personne ou de la famille.
- Sans table (inscription sur place, par exemple) : « Donner une table au hasard » ou choisir la table. Le hasard garde un groupe ensemble et évite les tables réservées ou VIP. Réglage pour le faire sans demander.
- Visible avec un compte responsable ou administrateur ; un compte « scanner » garde l'écran habituel. L'entrée n'attend jamais le plan.
- Plan de salle : une table donnée au scan n'est jamais perdue quand le plan est ouvert sur un autre appareil.

### Plan de salle : autres salles à côté (31/12, odc-v118, aucune migration)
- « Autre salle » : une annexe, une terrasse ou une salle des enfants posée hors du grand plan. On la glisse, on la renomme, on choisit sa taille ; ses tables et ses éléments la suivent. Les salles ne se recouvrent jamais.
- Ses tables sont dans les mêmes listes, le même jour J et le même PDF. Les modèles et les ajouts vont dans la salle choisie.

### Plan de salle : listes par table et table en grand (31/12, odc-v117, aucune migration)
- « Listes » : tous les noms par table, trois tables par ligne. On glisse un nom vers une autre place ou une autre table, on change l'ordre, et la chaise suit sur le plan. PDF en paysage avec la même grille.
- Toucher une table l'ouvre en grand dans une petite fenêtre : dessin agrandi avec les noms, liste, ajout, envoi vers une autre table, table suivante.

### Plan de salle : placement entièrement libre (31/12, odc-v116, aucune migration)
- Chaque chaise se glisse où l'on veut autour de sa table, et on peut enlever une chaise précise. « Remettre en ordre » les range à nouveau.
- Tables : longueur, largeur ou diamètre au choix, angle libre, jusqu'à 60 chaises. Salle de 2 à 200 m.
- Modèles de départ pour tout type d'événement : banquet, conférence, classe, en U, grande tablée, cocktail.
- « Choisir plusieurs personnes » : placer ou déplacer tout un groupe en une fois.

### Plan de salle (31/12, odc-v115, migration 062)
- Espace organisateur → Tableau → « Plan de salle » : dessiner la salle (tables, chaises, scène, buffet, murs, issues de secours…), placer les inscrits et les déplacer d'une table à l'autre, à la souris ou au doigt. Vue 3D.
- Placement automatique et simulation : familles ensemble, tables équilibrées, regroupement par catégorie. Tables VIP, réservées ou accessibles.
- Jour J : les billets scannés à l'entrée apparaissent tout seuls sur le plan ; « Arrivé » fait entrer l'inscription.
- Export : PDF, image, liste CSV, version publique sans noms.
- Page séparée (`plan-salle.html`) : aucun changement pour les billets, le scan et les inscriptions. Le plan enregistre des références, jamais les noms ni les coordonnées des inscrits. Deux appareils qui modifient le plan en même temps : les changements sont réunis. Réseau coupé : le travail reste sur l'appareil et repart au retour.

### Activer ou désactiver un événement (29/12, odc-v114, aucune migration)
- Équipe : bouton « Activer » ou « Désactiver l'événement » sur chaque événement (Espace organisateurs → Tous les événements), avec confirmation. Raccourci dans Profil → Paramètres.
- Un événement désactivé n'est plus visible et n'accepte plus d'inscription ; rien n'est effacé et tout revient à la réactivation.

### Trouver un invité au fil de la saisie (29/12, odc-v113, aucune migration)
- Espace organisateur → Inscrits : la liste se filtre dès la première lettre, sans toucher « Chercher » et sans réseau une fois la liste chargée.
- Prénom et nom ensemble, dans n'importe quel ordre (avant : aucun résultat) ; accents et majuscules ignorés ; un numéro commençant par 0 trouve aussi sa forme internationale. Les noms qui commencent par la saisie viennent en premier.
- Réseau coupé pendant « Chercher » : la liste déjà chargée reste affichée et cherchable.
- Relecture ChatGPT : l'échec tardif d'une ancienne demande ne masque plus la liste la plus récente ; après une déconnexion venue d'ailleurs, les boutons de l'équipe disparaissent.
- « Chercher » actualise la liste avec les dernières inscriptions. Message clair quand personne n'est trouvé. Champ et bouton sur une seule ligne.
- Au-delà de 1 000 inscriptions, la recherche reste faite par la base avec le bouton « Chercher ».

### Découpage d'app.js, étape 2 (29/12, odc-v112, aucune migration)
- Rien ne change pour l'utilisateur. Le fil photos (`js/fil.js`) et les rubriques communautaires (impact, communauté, ambassadeurs, partenaires, parcours, formations : `js/communaute.js`) sortent d'`app.js` (3 511 → 3 199 lignes), blocs copiés à l'identique. La page d'un événement, les billets, le scan et l'espace organisateur ne sont pas touchés avant la soirée du 31/12.
- `supabase/migrations/README.md` : tableau complété de 009 à 061.

Ce qui est fusionné dans `develop` mais pas encore en production. Chaque Pull Request ajoute sa ligne ici.

### Découpage d'app.js, étape 1 (27/12, odc-v111)
- Suite à la revue d'architecture : la console de l'équipe passe dans js/admin.js, le parcours d'inscription au 10 KM dans js/course.js, les cartes dans js/cartes.js. app.js passe de 4 550 à 3 511 lignes. Aucun changement visible pour les utilisateurs.

### Bouton « Payer » pour les dons (27/12, odc-v110, migration 061)
- L'organisateur indique jusqu'à 4 moyens de paiement : numéro Orange Money ou MTN MoMo, code marchand MTN MoMoPay, lien de paiement (Wave, PayPal, Stripe…), IBAN.
- L'invité indique son don puis touche « Payer » : ouverture du menu Orange Money (#150#) ou MTN MoMo (*126#) avec numéro et montant affichés et copiables ; MoMoPay avec le montant prérempli (*126*4*code*montant#) ; page de paiement ; ou IBAN et communication à copier. L'argent va directement aux organisateurs.
- Aucun code de transfert prérempli pour les numéros personnels (menus variables) : l'invité suit le menu et vérifie le nom du bénéficiaire.
- Durcissements (revue DeepSeek) : événement inexistant refusé dans le contrôle d'accès ; entrées bornées avant traitement (codes d'invitation, noms, textes).

### Événements privés et dons (27/12, odc-v108, migration 060)
- L'organisateur rend son événement « Privé, sur invitation » (Espace organisateur → Espace) : il disparaît de l'accueil, de la recherche, de la carte et des aperçus ; il s'ouvre par un lien d'invitation secret (copier, envoyer par WhatsApp, remplacer le lien). Sans le code, la base refuse l'inscription.
- Dons des invités (événements privés) : l'organisateur indique la devise et comment verser (Mobile Money, IBAN…). L'invité indique son don ; il le verse lui-même. L'organisateur voit la liste, les totaux annoncés et reçus, et coche « Reçu ». L'application ne touche jamais l'argent.
- Les membres de l'organisation retrouvent leurs événements privés depuis « Mes événements à gérer », sur tout appareil.

### Catégories de billets (27/12, odc-v107, migration 059)
- L'organisateur crée jusqu'à 8 catégories (Espace organisateur → Espace → « Catégories de billets ») : nom, description, places (facultatif) et nombre fixe de personnes pour un pack. Billets gratuits.
- Le participant choisit sa catégorie à l'inscription ; une catégorie complète est grisée. Le serveur impose la taille du pack et vérifie les places de la catégorie.
- La catégorie figure sur le pass (« Billet VIP »), dans la liste des inscrits, l'export Excel, la liste d'entrée imprimable et les statistiques (tableau par catégorie). Une catégorie qui a des inscrits ne peut pas être retirée (on peut la renommer).

### Lot 17 (26/12, odc-v106, migrations 057 et 058)
- Brussels Green Hackathon : vraie photo du Cinquantenaire (François Genon / Unsplash, celle de l'affiche) en fond de la page et sur les cartes, sous un voile vert, avec le crédit photo.
- Quiz : la liste publique ne contient plus les bonnes réponses ; chaque réponse est corrigée par le serveur après le choix (revue 1 n°79).
- Boutique : les articles d'une précommande sont reconstruits côté serveur (identifiant, quantité, taille), rien d'autre n'est gardé (revue 1 n°78).
- Erreurs de l'application relevées sans donnée personnelle et visibles par les administrateurs dans Odyris, page Journal (revue 1 n°96).
- Contraste : la couleur principale d'une organisation est assombrie si le texte blanc devient peu lisible ; les chiffres du compte à rebours utilisent une version lisible de la couleur d'accent (revue 1 n°69).
- Page d'un événement : un seul bouton « Mon visuel » (il apparaissait deux fois).
- Test de la suppression d'un événement (billets, liens aux comptes, pointages ; revue 2 n°90).

### Liens courts (26/12, odc-v105, migration 056)
- L'organisateur choisit un lien court pour son événement (Espace organisateur → Espace → « Lien court à partager ») : `inscription.odyssee-env.com/e/cmci27`. 3 à 20 lettres minuscules ou chiffres, unique, mots réservés refusés ; l'ancien lien reste valable.
- Le bouton Partager utilise le lien court quand il existe ; la page d'aperçu (WhatsApp, Facebook) est générée sous ce lien au passage horaire suivant ; avant cela, le lien ouvre quand même l'événement.

### Sécurité, phase 2 (26/12, odc-v104, migration 055)
- Odyris : script sorti de la page, politique de contenu sans 'unsafe-inline' pour les scripts (S7).
- Fonctions serveur : seul le site qui les appelle est autorisé (fin du « * »), bibliothèque épinglée (supabase-js 2.119.2) au lieu d'un CDN en version flottante (S9). À déployer dans Supabase.
- Actions GitHub épinglées par empreinte de commit, Dependabot pour les mises à jour (S5).
- Consultation d'une inscription : 10 essais infructueux par numéro et par heure, sans plafond global qui bloquerait tout le monde (S12).
- Images d'événement et d'organisation : seulement depuis l'application ou le stockage de la base (S13).

### Sécurité, phase 1 (26/12, odc-v103, migration 054) — audit « Audit_securite_plateforme_2026-12 »
- Signalements du fil : plus de masquage automatique par 3 signalements anonymes ; l'équipe décide (S2). Plafonds de signalements et de « j'aime » (S6).
- Fonctions des dons fermées au public (Fonds retiré) ; commandes plafonnées (S6).
- Au plus 500 nouveaux billets par événement et par heure (S3).
- Fichiers commençant par un point refusés sur les deux sites (état du dépôt FTP), outil de mesure retiré du site public (S8).
- Odyris : apostrophe échappée, supabase-js mis à jour (2.119.2) (S7).
- Mots de passe : 12 caractères au moins, avec lettres et chiffres, partout (application, Odyris, fonctions serveur) ; même règle dans Supabase (S1).

### Lot 16 (25/12, odc-v102)
- Écran d'ouverture neutre : « Odyssée Event-Connect — vos événements, inscriptions et billets QR, partout dans le monde » (au lieu du nom et du slogan de l'association), et mis en page pour l'ordinateur (revue 1 n°33).
- Trouver un événement : 24 cartes à la fois puis « Voir plus » (revue 2 n°63).
- Espace organisateur plus large sur ordinateur (jusqu'à 1120 px), la liste des inscrits garde ses boutons à droite (revue 1 n°38, revue 2 n°61).

### Lot 15 (25/12, odc-v101)
- Barre de recherche de l'ordinateur : suggestions (événements à venir, villes, organisations) (revue 1 n°40).
- Carrousel « À la une » : points de position (revue 1 n°47).
- Un seul nom pour l'espace personnel, « Mon profil » (revue 1 n°31 et n°56).
- Bénévolat : choix « Tous les événements » qui n'est plus coupé (revue 2 n°53).
- Carte : nom des repères pour les lecteurs d'écran posé correctement.

### Lot 14 (25/12, odc-v100, migration 053)
- Journal Odyris : création et suppression des comptes publics notées (identifiant seulement, jamais l'adresse) (revue 2 n°83).
- Au plus 5 billets actifs par adresse e-mail et par événement ; un groupe s'inscrit avec un seul billet (jusqu'à 20 personnes) (revue 2 n°86).

### Lot 13 (25/12, odc-v99)
- Carte des événements sur ordinateur : la carte reste visible à gauche, la liste défile à droite (revue 1 n°35, revue 2 n°64).
- Repères de la carte utilisables au clavier et nommés pour les lecteurs d'écran, avec un lien « Voir l'événement » dans la bulle (revue 1 n°67) ; focus clavier visible partout (revue 2 n°66).
- Coordonnées vérifiées avant d'afficher un repère (revue 1 n°76).
- Texte alternatif de l'affiche : titre, date et lieu (revue 1 n°70).
- Petite vibration à la réussite d'une inscription, si le téléphone le permet (revue 2 n°60).
- Profil sans photo : l'icône s'affiche de nouveau dans le rond jaune.
- Dépôt : la version du cache reçoit automatiquement l'empreinte du commit (revue 1 n°93).

### Application neutre, ouverte à tous (25/12, odc-v97)
- Décision de Gédéon : l'application ne se présente plus comme celle de L'Odyssée de l'environnement ; L'Odyssée y apparaît comme un organisateur parmi d'autres, et l'application vaut pour le monde entier. Description, données structurées, manifeste, page « À propos », consentement du compte, textes de l'espace organisateur et image de partage (« Partout dans le monde », nouveau fichier `images/partage-monde.jpg`) revus. L'éditeur reste nommé dans la mention légale (« À propos ») et dans la politique de confidentialité, comme la loi l'exige.

### Aperçu de partage par événement, sans PHP (25/12, odc-v97)
- L'hébergement n'exécute pas PHP : `partage.php` est retiré. Le dépôt génère à la place une page `e/<slug>.html` par événement (`deploiement/generer_apercus.py`, titre, date, lieu, affiche), régénérée toutes les heures. Les boutons de partage et le QR de l'événement utilisent de nouveau `/e/<slug>` ; un événement sans page renvoie vers `#event/<slug>`.

### Image de partage (25/12, odc-v96)
- Image d'aperçu de l'application sans la mention « L'Odyssée de l'environnement » (risque de confusion signalé par Gédéon) ; nouveau nom de fichier `images/partage-app.jpg` pour que WhatsApp recharge l'aperçu.

### Correctif (25/12, odc-v95)
- L'hébergement refuse pour l'instant la page PHP (`partage.php` répond 403) : les boutons de partage reviennent au lien classique `#event/<slug>`. Le lien court `/e/<slug>` renvoie vers l'événement. L'aperçu par événement se réactivera avec `partageCourt: true` dans `js/config.js` (et un fichier `partage-actif` à la racine) une fois PHP activé chez LWS.

### Lot 12 (25/12)
- Aperçu de partage propre à chaque événement : le lien court `https://inscription.odyssee-env.com/e/<slug>` (page `partage.php`, sans stockage sur le serveur ; images limitées à l'application et au stockage de la base) donne à WhatsApp, Facebook et X le titre, la date, le lieu et l'affiche de l'événement, puis ouvre la page de l'événement. Les boutons de partage et le QR de l'événement utilisent ce lien (revue 1 n°100).
- Page Événements : vraie zone de recherche au lieu d'un bouton (revue 1 n°61).
- Boutique, produits partenaires : les produits d'exemple ne s'affichent plus qu'en démonstration ; en ligne, un message annonce les partenaires à venir (revue 1 n°22, revue 2 n°80).

### Page d'un événement : éléments de la maquette (25/12)
- Logo (ou initiale) de l'organisateur, étiquette (« Fête & Convivialité »…), « Déjà N participants inscrits » avec le nombre réel et « Dernières places disponibles » quand il reste peu de places.
- « Le programme » en accordéon (activités publiées par l'organisateur dans l'onglet Programme de son espace).
- Bouton « Rejoindre le groupe WhatsApp de l'événement » : lien saisi par l'organisateur (Espace → Groupe WhatsApp), vérifié par la base (migration `052_lien_groupe_whatsapp.sql`).
- Pied de page « Odyssée Event-Connect © · Mentions légales · Politique de confidentialité · Conditions · Contactez-nous » aussi sur la page des événements.

### Référencement et partage (25/12)
- Titre et description plus clairs, adresse canonique, balises de partage (Open Graph, Twitter) avec une image dédiée (`images/partage.jpg`) : aperçu propre sur WhatsApp, Facebook et LinkedIn (revue 1, n°100, pour la page d'accueil).
- Données structurées (organisation, application), `robots.txt` et `sitemap.xml`, texte de présentation lisible sans JavaScript, icônes avec tailles, scripts de démarrage différés.

### Sécurité : analyse webanalyzer.dev (25/12)
- Plus aucun `document.write` ni `onclick` dans la page d'accueil : démarrage par `js/demarrage.js` (mêmes garde-fous : jamais de démonstration sur le site public, écran « Connexion au serveur impossible » si la base ne répond pas).
- Politique de contenu plus stricte : les scripts ne viennent que du site (`script-src 'self'`, sans `unsafe-inline`) ; exception limitée à l'outil interne `outils/latence.html`.
- HSTS porté à 1 an (appli et Odyris). Champs « à copier » et rapport partenaires sans gestionnaire inline.

### Lot 11 : outils des organisateurs (25/12)
- Espace organisateur → Espace : **modifier l'événement** (titre, date, heure, lieu, ville, places, fin des inscriptions) et **dupliquer** pour une nouvelle date (mêmes textes, lieu, visuels, places, sans les inscrits). Migration `051_evenements_organisateur.sql` (org_modifier_evenement, org_dupliquer_evenement, colonne inscriptions_fin contrôlée par déclencheur, evenements_publics avec heure, date limite et identifiant d'organisation).
- Page de l'événement : « Inscriptions ouvertes jusqu'au … », puis « Les inscriptions sont closes » ; bouton « Ajouter à mon agenda » (fichier .ics).
- Profil : « Mes événements à gérer » avec le rôle et un lien direct vers l'espace organisateur (ou l'accueil des invités).

### Lot 10 : informations légales, pied de page, billets imprimables (24/12)
- Nouvelles pages « À propos » (éditeur : L'Odyssée de l'environnement ASBL, BCE 1040.785.551, siège), « Confidentialité » (données, accès, prestataires, durée, droits RGPD) et « Conditions d'utilisation ».
- Pied de page avec ces liens (accueil, événements, profil, paramètres) ; liens « Confidentialité · conditions » sous chaque case de consentement.
- « Imprimer mon billet » sur chaque pass avec QR code (impression du seul billet).
- Actualités vides : explication et lien vers les événements. Date de naissance : aide à la saisie.

### Lot 9 : comptes personnels (24/12)
- Paramètres (compte connecté) : modifier son prénom, son nom, son téléphone et sa ville ; changer son mot de passe ; changer son adresse e-mail (lien de confirmation envoyé à la nouvelle adresse).
- Création de compte : bouton « Renvoyer l'e-mail de confirmation » et explication si l'adresse a déjà un compte.
- À la connexion, les billets gardés sur le téléphone et ajoutés au compte sont annoncés.
- « Mes inscriptions » : événements à venir d'abord (par date), puis « Événements passés ».

### Lot 7 : en-têtes de sécurité (24/12)
- Application et Odyris : HTTPS imposé (HSTS, 6 mois), politique de contenu (CSP) qui n'autorise que le site lui-même et la base Supabase, interdiction d'affichage dans le cadre d'un autre site, permissions limitées (caméra et position seulement pour l'appli).
- `/.well-known/security.txt` : contact pour signaler un problème de sécurité.

### Lot 8 : l'accueil le soir de l'événement (24/12)
- **Scan sans réseau** : si le réseau tombe, le QR du billet est gardé sur le téléphone (« Pas de réseau : billet gardé »), la personne entre, et le billet est envoyé au serveur dès le retour du réseau. Les refus découverts après coup sont affichés à l'agent.
- **Accueil en direct** (appli et Odyris) : refus récents (déjà entré, invalide, bloqué…), membre de l'équipe qui a fait entrer chaque personne, nombre d'entrées par membre. Migration `050_accueil_direct_detail.sql`.
- **Liste d'entrée imprimable** (Inscrits → « Imprimer la liste d'entrée ») : nom, prénom, référence, personnes, case à cocher ; ni téléphone ni e-mail.
- Écran de scan : lien « Chercher un invité par son nom (responsable) ».
- Odyris : l'événement du jour est choisi selon la date locale (et non UTC).

### Visuel réservé aux personnes inscrites (24/12)
- « Mon visuel » / « Créer mon visuel » n'apparaît qu'après l'inscription à l'événement (inscription dans l'appli et hackathons). Ouvert sans inscription, l'écran du visuel invite à s'inscrire d'abord.

### Lot 6 : textes, boutons, affichage et accessibilité (24/12)
- Textes périmés corrigés : « Mes données », écrans de connexion d'équipe (invitation), bénévolat (« lors des événements »), hackathon (plus de « prix », vouvoiement partout), groupes locaux, « Retrouver mon inscription ».
- Paramètres et barre ordinateur : « Se connecter » quand on n'a pas de compte ; profil sans compte avec icône photo au lieu de « ? ».
- Page d'un événement : liens d'équipe (accueil, espace organisateur) repliés sous « Vous faites partie de l'équipe ? ».
- Boutique : pas de panier pour un article sans prix. Catégorie « Ateliers » (au lieu de « Formations »), icône ampoule pour les hackathons, « Partager ailleurs ».
- Carrousel « À la une » : flèches sur ordinateur. Cibles tactiles agrandies (cases à cocher, liens du profil, recherche). Page introuvable avec recherche.
- Accessibilité : changement de page annoncé, liens « nouvelle fenêtre » signalés, focus gardé dans les fenêtres de double authentification puis rendu.

### Double authentification sans détour, et sessions qui ne se ferment plus en cascade (24/12)
- Plus de champ « Code 2FA » dans les formulaires d'équipe (appli et espace super-admin) : l'action est tentée, et le code n'est demandé dans une fenêtre que si le serveur l'exige (pas de confirmation depuis 15 minutes).
- Pas encore de double authentification ? Elle s'active directement dans l'appli (QR code, clé à copier ou ouverture de l'application d'authentification sur le téléphone), plus besoin de passer par Odyris.
- Déconnexion « locale » (appli et Odyris) : se déconnecter d'un appareil ou d'Odyris ne ferme plus les autres sessions du même compte. Message clair « session expirée » au lieu de « permission denied ».

### Onglet Équipe : gérer les liens d'invitation (24/12)
- Un clic sur une invitation en attente l'ouvre : « Supprimer ce lien » (il ne marche plus) ou « Nouveau lien » (remplace l'ancien, même rôle et même adresse, à renvoyer). Code de double authentification demandé ; fonctions serveur existantes d'Odyris (`odyris_org_equipe`, `odyris_org_annuler_invitation`, `odyris_org_inviter`).

### Correction : invitation depuis l'onglet Équipe (24/12)
- « Événement sans organisation » s'affichait en production : la liste publique des événements ne contient que le nom court de l'organisation. L'identifiant est maintenant retrouvé parmi les organisations gérées par le compte connecté (`odyris_org_contexte`).

### Onglet Équipe : inviter quelqu'un depuis l'appli (24/12)
- « Inviter quelqu'un dans l'équipe » directement dans l'onglet Équipe de l'appli : rôle, adresse réservée (facultatif), code de double authentification ; le lien s'affiche avec « Envoyer sur WhatsApp », « Envoyer par e-mail » et « Copier ». Même fonction serveur qu'Odyris (`odyris_org_inviter`) : le responsable invite tous les rôles, l'administrateur seulement l'accueil et la consultation.

### Nouvelle page d'un événement (24/12)
- Mise en page selon la maquette de Gédéon : fil d'Ariane « Tous les événements », catégorie, grand titre, affiche avec « Affiche officielle » et bloc de partage (Facebook, X, e-mail, Mon visuel) à gauche ; à droite « Organisé par », trois cartes (date et heure, lieu avec « Voir sur la carte », entrée), places restantes (seulement si l'événement a un nombre de places), « À propos de l'événement », WhatsApp / Mon visuel, contact de l'organisateur ; barre d'inscription avec le titre et la date.
- Uniquement des données réelles : pas de faux compteur de participants ni de programme horaire inventé.

### Affichage plus compact sur ordinateur (24/12)
- Écrans de 1200 px et plus : l'appli s'affiche à 85 % (90 % au-delà de 1700 px), comme un zoom du navigateur, pour voir plus de contenu sans défiler. Téléphones et tablettes inchangés.

### QR lisible en mode sombre (24/12)
- Sur les téléphones en mode sombre forcé, le fond blanc autour du QR du billet devenait noir : sans cette marge blanche, aucun scanner ne pouvait le lire. La marge blanche fait maintenant partie de l'image du QR (noir pur sur blanc pur), et l'appli demande au navigateur de ne pas l'assombrir (`color-scheme: only light`).

### Scan : la caméra ne reste plus figée (24/12)
- Sur certains Android, le lecteur natif ne répondait plus après quelques lectures : la caméra restait ouverte sans rien lire. Chaque lecture native est maintenant limitée à 400 ms ; après deux blocages, l'appli passe à son propre lecteur (jsQR).

### Scan : plus de « Déjà entré » juste après « Entrée autorisée » (24/12)
- Le scanner se relance seul 2 s après un résultat : si le même QR était encore devant la caméra, il était renvoyé au serveur et « Entrée autorisée » était remplacé par « Déjà entré ». Le même code est maintenant ignoré pendant 10 s (tant qu'il reste devant la caméra).

### Scanner plus fiable (24/12)
- Sur certains téléphones, le lecteur de QR intégré au navigateur existe mais ne trouve jamais rien : le scan restait sans réaction. Le lecteur jsQR est maintenant essayé en alternance avec lui (image réduite à 800 px, codes inversés compris).

### E-mail et téléphone obligatoires à l'inscription (24/12)
- Tous les formulaires d'inscription (billet d'un événement, hackathon, activité d'un espace d'organisation, bénévolat, création de compte) exigent une adresse e-mail valable et un numéro de téléphone.
- Migration **049_email_obligatoire** : le contrôle est aussi fait par la base (enveloppes de `creer_billet`, `creer_participation`, `creer_participation_activite`, `creer_benevole`, `creer_inscription`).

### Accueil depuis la liste des inscrits (24/12)
- Espace organisateur, onglet Inscrits : boutons « Faire entrer » / « Annuler l'entrée » et « Bloquer le billet » / « Débloquer le billet » à droite de chaque inscription (responsable et administrateur).
- Un billet bloqué est refusé au scan et à la saisie manuelle (« Billet bloqué par l'organisateur »).
- Migration **048_entree_et_blocage** : colonne `billet_bloque`, fonctions `org_marquer_entree` et `org_bloquer_billet` (journalisées), `pointer_billet` et `org_inscrits` mis à jour.

### Billet envoyé par e-mail (24/12)
- Après une inscription avec une adresse e-mail, le billet part aussi par e-mail : lien « Afficher mon billet » et QR code d'entrée en image (fonction serveur `envoyer-billet`, envoi par Resend).
- Espace organisateur : un billet renvoyé (QR perdu) part automatiquement à l'adresse de l'inscription.
- Migration **047_billet_par_email** : preuve du billet (référence + jeton) vérifiée par la base, adresse prise dans l'inscription, limites anti-spam (60 s, 5 envois par billet, 3 billets par adresse en 24 h, 10 par heure et par IP, 500 par jour, verrous contre les envois simultanés). Secret à ajouter : `RESEND_API_KEY`.

### Lien vers Odyris dans l'espace organisateur (24/12)
- Onglet Tableau : bouton « Ouvrir Odyris » (nouvel onglet) pour le responsable, l'administrateur et l'équipe de L'Odyssée ; caché pour les agents d'accueil et les lecteurs.

### Revue 2 : 4 points urgents (23/12)
- Lien de confirmation d'e-mail d'un compte : la personne arrive connectée sur son profil (« Adresse confirmée ») au lieu de l'écran « Choisir mon mot de passe » ; le profil gardé à la création est enregistré dans le compte ; redirection sans « # » pour que le lien soit bien lu.
- Le compte est relu à chaque changement de session (confirmation, nouveau mot de passe, déconnexion ailleurs) : plus besoin de recharger.
- Toute déconnexion (espace organisateur, accueil des invités, espace organisateurs) retire aussi le compte personnel et ses billets de l'appareil (même session).
- Odyris : supabase-js 2.119.2 servi depuis Odyris (plus de CDN tiers ni de version flottante).
- Cache de l'application : odc-v70.

### Accueil en direct (migration 046)
- Odyris (espace organisation) : nouvel écran « Accueil en direct » : présents, inscrits, encore attendus, taux de présence et dernières arrivées, mis à jour toutes les 2 secondes pendant que l'accueil scanne au téléphone. Choix de l'événement (celui du jour par défaut).
- Espace organisateur de l'application (onglet Tableau) : bloc « Accueil en direct », même mise à jour toutes les 2 secondes.
- Base : accueil_direct(événement, depuis) — lecture légère (compteurs + 30 dernières arrivées, sans téléphone ni e-mail), réservée au responsable, à l'administrateur, au lecteur et à l'équipe L'Odyssée ; pas de journal (appelée toutes les 2 s) ; index sur les arrivées. La mise à jour s'arrête quand l'écran est quitté ou l'onglet caché.
- Cache de l'application : odc-v69.

### Comptes personnels (migration 045)
- Créer un compte (e-mail + mot de passe, confirmation par e-mail) et se connecter sur n'importe quel appareil : les billets (QR codes) des événements et les inscriptions à la course suivent le compte.
- À la connexion, les billets déjà sur le téléphone sont rattachés au compte (preuve : jeton du billet) ; les inscriptions à la course faites avec la même adresse e-mail, une fois cette adresse confirmée. À la déconnexion, ce qui vient du compte est retiré de l'appareil.
- Base : profils_publics, participations.compte_id, inscriptions.compte_id, billets_comptes (jeton du QR gardé seulement pour les billets d'un compte, sans aucun droit direct) ; fonctions mon_compte, enregistrer_mon_profil, mes_billets, mes_courses, rattacher_billets, rattacher_mes_courses, detacher_mes_inscriptions, supprimer_mon_compte ; creer_billet et creer_inscription rattachent au compte connecté sur demande (lier_compte) ; renvoi d'un billet par l'organisateur : le compte reçoit le nouveau QR.
- « Se connecter » n'est plus la recherche d'un coureur du 10 KM (gardée en option). Suppression du compte dans Paramètres (refusée pour un membre d'équipe).
- Réglage Supabase à activer à la publication : autoriser la création de comptes (confirmation par e-mail gardée).
- Cache de l'application : odc-v68.

### Cadre général : consentement, bénévolat, partenariat, Fonds, contacts (23/12)
- Consentement des formulaires (course, bénévolat, actions, ambassadeurs, projet, partenaire) : au nom de L'Odyssée de l'environnement, « conformément au RGPD et aux lois de protection des données du pays où je me trouve », droit de consultation et de suppression (contact@odyssee-env.org). Plus de référence à l'association camerounaise ni à la loi 2024/017 seule.
- Bénévolat pour toute L'Odyssée : choix de l'événement (ou tous), missions générales, disponibilités générales, sans Yaoundé ni +237 imposés.
- Partenariat et partenaires : cadre général (Brussels Green Hackathon, Green Hackathons, 10 KM, actions).
- Fonds de solidarité retiré de l'application publique : pages Fonds et Don redirigées vers l'accueil, don retiré de l'inscription à la course, mention retirée de la page de la course, badge retiré. Espace organisateurs inchangé.
- Contacts par pays : Belgique +32 465 33 94 48 ; Cameroun +237 697 89 47 34 et +237 678 93 24 34 (événements au Cameroun, Profil).
- Cache de l'application : odc-v67.

### Revue de la plateforme, lot 5 (23/12)
- 10 KM : les pages de la course restent toujours dans l'espace de la course ; une seule entrée « 10 KM de Yaoundé » dans les services (plus de Parcours, Résultats, Mon dossard, Produits de la course mêlés au général) ; bannière sur l'accueil de l'espace.
- Général : Paramètres sans Boutique ni Don ; création de compte sans Yaoundé ni +237 imposés ; numéro camerounais affiché seulement pour les événements au Cameroun ; impact : message d'attente au lieu de zéros.
- Ordinateur : plus de barre téléphone sur l'accueil, liste des événements en grille pleine largeur, catégories sur une ligne, boutique en 4 colonnes.
- Téléphone : compte à rebours lisible, champ « Sexe » aligné, liens de 44 px, marges du fil, indice de défilement des filtres.
- Textes : phrase du hackathon en double, « Landen, Landen », onglet de la boutique.
- Cache de l'application : odc-v66.

### Deux cartes séparées (23/12)
- Carte des événements (#carte, espace principal) : événements, actions et points de collecte de toutes les villes ; bouton « Autour de moi » qui classe les lieux par distance (position gardée sur l'appareil, jamais envoyée) ; événements sans coordonnées placés au centre de leur ville ; lien vers les événements en ligne. Plus de tracé ni de coureurs du 10 KM ici.
- Carte du 10 KM (#suivi, dans l'espace de la course, onglet Programme) : tracé, départ, arrivée, ravitaillements, coureurs en direct et partage de position. Liens depuis le Programme, la page de la course et le Parcours.
- Cache de l'application : odc-v65.

### « Créer un événement » utilisable (23/12)
- Le lien « Créer un événement » (barre ordinateur, page Événements) ouvre une vraie page (#creer) : présentation, connexion des responsables, puis choix de leur organisation et création ; sans compte ou sans organisation, demande d'espace (Partenariat). Avant, il ouvrait la page de L'Odyssée sans possibilité de créer.
- Cache de l'application : odc-v64.

### Version ordinateur et « Trouver un événement » (23/12)
- Sur un écran de 1 024 px et plus, l'appli s'affiche comme une plateforme d'événements : barre en haut (logo, recherche, « Trouver un événement », « Créer un événement », « Mon compte »), onglets sous la barre, pages centrées, listes en grille, page d'un événement avec l'affiche à gauche et les informations à droite, bouton d'inscription dans une barre fixe en bas. Le téléphone ne change pas.
- Nouvelle page « Trouver un événement » (#explorer, aussi sur téléphone depuis « Événements ») : recherche (quoi), ville, type, période (à venir, tous, passés), cartes avec affiche, date, lieu et organisateur.
- Cache de l'application : odc-v63.

### Brussels Green Hackathon 2027 à jour (23/12)
- Informations reprises de la page officielle (odyssee-env.org/hackathon-bruxelles) : candidatures jusqu'au 15 février 2027 sur le formulaire officiel, étudiants de toute la Belgique (non-étudiants : coach, jury, bénévole), 10 équipes de 5, finale le 24 avril 2027 à l'ULB (Campus du Solbosch), calendrier, évaluation sur 100 points.
- L'illustration générée par IA de l'en-tête est retirée (en-tête aux couleurs de l'événement).
- Migration 044 : titre, résumé, lieu et ville de l'événement en base ; aucune image.
- Cache de l'application : odc-v62.

### Revue en 100 zones — lot 4 (23/12)
- Migration 043 : quand une déclaration de paiement encore en vérification (inscription ou don) est corrigée avec un autre identifiant de transaction, l'ancienne est gardée dans `historique_declarations` (rapprochement Mobile Money, audit) au lieu d'être perdue (zones 18, 83).
- Rejoindre une équipe : une coupure réseau n'est plus présentée comme un lien invalide (message clair et bouton « Réessayer ») ; un responsable ou administrateur qui rejoint son équipe voit le lien vers Odyris (zone 68).
- GitHub Actions : droits minimaux du jeton (lecture seule) sur les workflows de vérification et de dépôt (zones 97, 98).
- Cache de l'application : odc-v61.

### Revue en 100 zones — lot 3 (23/12)
- Formations, groupes, impact : en cas d'échec du chargement, le message s'affiche avec un bouton « Réessayer » au lieu d'un « Chargement… » sans fin (zones 29, 42, 45).
- Formulaires : un envoi déjà en cours ne peut plus être relancé (double clic, touche Entrée) (zone 62).
- Textes honnêtes : « Imprimer ou enregistrer en PDF » pour le dossard (zone 20) ; badge « Cœur généreux » décrit comme un don déclaré (zone 48).
- Cache de l'application : odc-v60.

### Revue en 100 zones — lot 2 (23/12)
- Migration 042 : l'accord pour la transmission des coordonnées à l'organisateur est exigé par le serveur pour toute inscription à un événement (`creer_participation`, et donc `creer_billet`) ; il n'était qu'enregistré (zone 33).
- Pointage : une référence d'un autre événement tapée à la main répond « invalide » ; la saisie manuelle ne permet plus de savoir quelles références existent ailleurs. Le scan d'un QR d'un autre événement garde son message (zone 64).
- « Effacer mes données de ce téléphone » : efface aussi l'identifiant d'appareil, la préférence du visuel, les données de session et l'état en mémoire, et arrête le partage de position (zones 49, 77).
- Cache de l'application : odc-v59.

### Revue en 100 zones — lot 1 (23/12)
- Liens venus des données (événements, groupes, formations, visio, organisations) : seuls `https:` (et `mailto:` pour une candidature) sont suivis, tout autre protocole (`javascript:`…) est neutralisé (zones 38, 45, 66).
- Écran de confirmation : plus de « Félicitations » sans inscription vérifiée ; erreur réseau, inscription introuvable, paiement pas encore déclaré et inscription annulée ont chacun leur écran (zone 19).
- Exports CSV : protection contre les formules renforcée (espaces en tête, tabulation, retour chariot) ; plus de copie automatique des données personnelles dans le presse-papiers (zone 56).
- Cache de l'application : odc-v58.

### Odyris par organisation (23/12)
- Une organisation cliente (CMCI, école, club…) se connecte à Odyris (même adresse) et ne voit que ses propres données, à ses couleurs et avec son logo : tableau de bord de tous ses événements, personnes (une fiche par numéro de téléphone, sur ses événements seulement, avec renvoi du billet et annulation), équipe, journal des actions.
- Le responsable gère lui-même son équipe (inviter par lien, changer un rôle, retirer), sous double authentification récente ; un administrateur ne gère que l'accueil (scan) et les lecteurs ; personne ne modifie son propre accès ; le dernier responsable reste protégé.
- Le super-admin de L'Odyssée passe d'un espace à l'autre avec le sélecteur « Espace ».
- Migration 041 : fonctions `odyris_org_*` (organisation revérifiée en base à chaque appel), colonne `organisation_id` du journal Odyris remplie automatiquement (événement, invitation, organisation, référence) et rattachement des anciennes lignes. Organisation suspendue : plus d'accès pour ses membres.
- Revue ChatGPT + Gemini : la cible réelle prime sur les détails pour rattacher une ligne du journal ; opérations d'équipe sérialisées sur la ligne de l'organisation avec droits revérifiés après le verrou ; fiche bornée à 100 inscriptions et tracée par empreinte (jamais le numéro en clair) ; consultation du journal tracée ; adresse réservée d'une invitation visible seulement par qui peut gérer ce rôle ; index `participations (evenement_id, created_at)`.
- Tests : `verifier_041.sql` (cloisonnement entre organisations, rôles, MFA, journal, accès public refusé) et `verifier_041_concurrence.sh` (retrait mutuel simultané de deux responsables : un seul passe).

### Course : acceptation du règlement tracée (23/12)
- Migration 040 : l'inscription à la course exige l'acceptation du règlement (case « J'accepte le règlement… et je certifie être apte ») et enregistre sa date et sa version (`reglement_accepte_le`, `reglement_version`) ; la version doit être celle du règlement en vigueur, fixée côté serveur (`reglements_course`, une seule active). Une ancienne version de l'appli reçoit « Rechargez la page ».
- Enveloppe autour de `creer_inscription` (cœur d'origine inchangé, sans droits) ; un renvoi après coupure réseau ne réécrit pas la première acceptation.
- Cache de l'application : odc-v57.

### Retrait des dossards : une seule remise, traçable (23/12)
- Migration 039 : `marquer_retrait` verrouille l'inscription ; une seconde remise du même dossard est refusée (« Dossard déjà remis le … à … »), l'agent et l'heure sont enregistrés (`retire_par`, journal `journal_retraits`, fermé au public).
- Annuler une remise (correction d'erreur) exige la double authentification récente ; la remise elle-même reste rapide pour l'accueil.
- Tests : `verifier_039.sql` et `verifier_039_concurrence.sh` (3 remises simultanées → 1 acceptée ; échoue sans le verrou).

### Appli Android pour Google Play (22/12)
- Configuration Bubblewrap (`android/twa-manifest.json`, identifiant `org.odysseeenv.eventconnect`) : l'appli Android affiche le site en plein écran (Trusted Web Activity).
- Workflow manuel « Appli Android » : construit le .aab (Play) et le .apk (essai) ; la clé d'importation vient des secrets GitHub, jamais du dépôt public.
- `/.well-known/assetlinks.json` déployé sur LWS (lien site ↔ appli), servi en JSON.
- Aucune migration, rien ne change dans l'appli web.

### Profil général (22/12)
- Le profil n'est plus celui du 10 KM : plus de « Coureur – 10 KM », ni « Mon dossard » / « Mes résultats » dans le menu. Ces pages restent dans l'événement 10 KM.
- Nouvelle page « Mes inscriptions » : toutes les inscriptions gardées sur le téléphone (course, billets de tous les événements, candidatures) ; chaque ligne ouvre le pass dans son événement.
- Aucune migration. Cache de l'application : odc-v56.

### Publication plus rapide (22/12)
- Vérifications : plus de seconde passe sur develop (doublon qui pouvait bloquer la PR de publication) ; un nouvel envoi sur une PR annule la passe précédente ; limite de durée par étape (un test bloqué échoue au lieu de bloquer).
- Fusion automatique activée sur le dépôt : une PR fusionne d'elle-même dès que les vérifications obligatoires sont vertes.

### Mon pass : anciennes inscriptions sans QR (22/12)
- Une inscription gardée sur le téléphone mais créée avant les billets QR (donc invérifiable et non scannable) n'est plus présentée comme « Vous êtes inscrit » : elle est signalée comme non valable, le formulaire d'inscription est proposé.
- Bouton « Retirer de ce téléphone » sur les billets qui ne sont plus valables (annulés, remplacés, anciens). Un billet valable ne peut pas être retiré par erreur.
- Aucune migration. Cache de l'application : odc-v55.

### Course : fausses déclarations de paiement (22/12)
- Une déclaration de paiement non validée ne tient sa place que 72 heures ; ensuite la place est remise en vente (la déclaration reste visible et validable par l'équipe si le paiement est réel).
- Au plus 3 déclarations par numéro de téléphone sur 24 heures ; coupe-circuit à 100 nouvelles déclarations par heure pour tout le site.
- Migration `038_declarations_paiement.sql` : `_places_prises` redéfinie ; `declarer_paiement` enveloppée (corps d'origine renommé `_declarer_paiement_coeur`, plus appelable). Relançable.

### Double authentification obligatoire pour les actions sensibles de l'équipe (22/12)
- Valider / refuser un paiement, annuler une inscription, valider / annuler un don, changer le statut d'une commande, modifier le Fonds, effacer les coordonnées : exigent maintenant un membre de l'équipe **et** un code de double authentification présenté depuis moins de 15 minutes — la même règle qu'Odyris (l'appli n'est plus un contournement).
- Migration `037_mfa_actions_equipe.sql` : chaque fonction est renommée `_<nom>_coeur` (corps inchangé, plus appelable par les comptes) et remplacée par une enveloppe de même nom et même signature qui vérifie puis délègue. Relançable.
- Appli : si le serveur demande le code, une fenêtre « Double authentification » s'ouvre, le code est vérifié auprès de Supabase et l'action est relancée une fois ; « Annuler » n'exécute rien.
- Les membres de l'équipe sans double authentification doivent l'activer dans Odyris avant de pouvoir faire ces actions. SW odc-v54.

### Numéro de contact en bas du visuel (22/12)
- Demande de Gédéon : au moins un numéro de téléphone en bas du visuel. Bandeau « Contact : +32 466 14 31 24 / +32 485 07 94 39 » (fond bleu nuit, liseré doré, combiné téléphonique doré), comme sur l'affiche officielle de la soirée ; la carte QR remonte un peu et se resserre pour lui faire place.
- Contact propre à l'événement : `modules.cadre_contact` (seulement chiffres, espaces, + / . - ( ), 48 caractères max, au moins 6 chiffres). Sans contact, le visuel reste comme avant.
- Migration `036_contact_visuel.sql` : `evenements_publics` renvoie `cadre_contact` ; renseigne les deux numéros de l'affiche pour la soirée CMCI (sans écraser un contact déjà choisi). SW odc-v53.

### Nom de l'application sur le visuel (22/12)
- Carte QR du visuel : « Scanne le code pour t'inscrire sur **Odyssée Event-Connect** » (nom exact de l'application, demande de Gédéon). SW odc-v52.

### « Mon visuel » : on voit tout de suite où mettre sa photo (22/12)
- Retour de Gédéon : sur téléphone, les boutons photo étaient sous l'aperçu, hors de l'écran ; on ne voyait pas où cliquer.
- Étape « 1. Ajoutez votre photo » au-dessus de l'aperçu, boutons « Selfie » / « Mes photos » mis en avant (jaunes) tant qu'il n'y a pas de photo.
- Gros bouton rond « Touchez ici pour ajouter votre photo » au centre du rond de l'aperçu (élément de la page, jamais dans l'image partagée), qui pulse doucement et disparaît dès qu'une photo est choisie.
- « 2. Ajustez puis partagez » pour la suite. SW odc-v51.

### Visuel fidèle à l'affiche CMCI (22/12)
- Comparaison point par point avec l'affiche de référence, puis corrections :
  - **Titre** en Playfair Display italique doré (police de l'affiche), avec un vrai relief doré « métallique » (reflet, liseré, ombre) ; l'année « 2027 » en Playfair droit, chiffres alignés.
  - **Textes** en Inter (même rendu sur tous les téléphones) ; or « champagne » plus doux, comme sur l'affiche.
  - **Fond** : grandes vagues satinées bleu clair ; filets dorés d'angle (doubles équerres, diagonales, arcs) sans traverser le titre ; éclats lumineux à fines raies sur la couronne et dans les angles ; petites étoiles et points dorés.
  - **Photo** : plus de bord sombre entre la photo et le liseré doré ; couronne dorée + anneau bleu ciel lumineux, placée comme sur l'affiche.
  - **Bandeau** doré métallique (bords plus sombres, centre éclairé, double liseré) ; **épingle** de lieu au trait ; carte QR avec apostrophe typographique.
- Polices locales (`fonts/`, licence SIL OFL) mises en cache par l'appli et ajoutées aux dépôts (LWS et sites de test). SW odc-v50.

### Visuel « Mon visuel » aux couleurs de l'événement (19/12)
- Nouveau visuel 1080 × 1920 inspiré de l'affiche CMCI : logo de l'organisation en haut, filets dorés, titre en lettres dorées (année seule sur sa ligne), photo dans une couronne dorée et un anneau bleu ciel, bandeau doré, lieu avec épingle, carte QR « Viens avec moi ! ».
- Phrase du bandeau propre à l'événement (`modules.cadre_phrase`, ex. « JE SERAI LÀ ! » pour la soirée CMCI) : elle remplace la phrase par type et supprime le choix invité / invitée ; les autres événements gardent leur phrase.
- Migration `035_visuel_evenement.sql` : `evenements_publics` renvoie `logo_url` (événement, sinon organisation) et `cadre_phrase` (seule clé de modules rendue publique, nettoyée, 24 caractères max). Logo d'un autre site chargé en CORS : s'il est refusé, le visuel se fait sans logo (le partage n'est jamais bloqué).
- Logo CMCI ajouté (`images/logo-cmci.png`, fond transparent).

### Tableau de bord organisateur (19/12)
- Onglet « Tableau » de l'espace organisateur : taux de présence, personnes inscrites sur 7 jours, histogramme des personnes inscrites par jour (nombre d'inscriptions au survol) (30 derniers jours, jours vides compris), arrivées à l'entrée heure par heure (pic), part des inscriptions avec consentement enregistré.
- « Rapport pour les partenaires » : page imprimable / PDF aux couleurs de l'événement, chiffres agrégés uniquement (aucune donnée personnelle) — pour les sponsors et bailleurs.
- Nouvelle fonction serveur `org_statistiques` (migration `034_statistiques_organisateur.sql`) : mêmes rôles que `org_tableau` (responsable, administrateur, lecteur, équipe Odyssée ; refusée à l'accueil et aux visiteurs), jours et heures dans le fuseau de l'organisateur (vérifié par le serveur, Bruxelles par défaut). Une panne de cette fonction n'empêche jamais l'affichage du tableau.

### Trace du consentement des inscrits (19/12)
- La date du consentement (case obligatoire du formulaire) est enregistrée avec chaque inscription (colonne `participations.consentement_le`). Non bloquant pour les versions de l'appli encore en cache. Migration `033_consentement_trace.sql` ; corps de `creer_participation` identique à la production (empreinte vérifiée) hormis cette trace.

### Qualité « grandes organisations » (19/12)
- Espace organisateur → Inscrits : liste par pages de 1 000 avec « Afficher les suivantes » et mention « N affichées sur T » ; l'export Excel / CSV récupère toutes les pages (plus de coupure silencieuse à 1 000).
- Lien Zoom / Meet réservé au responsable et aux administrateurs : le lecteur voit seulement qu'un lien existe (migration `032_visio_reservee_responsables.sql`).
- Mon pass : un billet annulé par l'organisateur, ou remplacé par un renvoi, n'est plus présenté comme valable (vérification auprès du serveur, sans coordonnées).
- Accueil : la recherche filtre aussi les organisations ; un lien inconnu affiche « Page introuvable » au lieu de l'accueil.
- Invitation : si un compte non confirmé existait déjà, l'écran le dit et rappelle que le mot de passe reste le premier choisi.
- Mon visuel : photos réduites à 1 600 px (téléphones modestes), message clair si l'image ne peut pas être créée.

### Revue en 10 zones (19/12) : robustesse avant usage réel
- Chargement : une panne d'une source (état, actualités, événements) ne bloque plus les autres ; si la liste des événements ne se charge pas, l'appli garde l'état connu (jamais un faux « aucun événement ») et réessaie après 6 s.
- Accueil des invités : la caméra est toujours coupée si l'on change d'écran pendant son ouverture ; les compteurs et le dernier résultat sont remis à zéro quand on passe d'un événement à un autre.
- Lien personnel du billet : le jeton est retiré de l'adresse dans tous les cas (billet valide, invalide, annulé ou sans page).

### « Mon visuel » proposé après l'inscription
- Juste après l'inscription (soirée, conférence, webinaire), bouton « Créer mon visuel pour mon statut » dans le message de confirmation ; le pass des hackathons propose aussi « Mon visuel » (absent jusqu'ici).
- Organisation renommée en base : « CMCI Centre Universitaire Belgique » (adresse de la page inchangée).

### Hackathons : le pass affiche enfin le vrai QR
- Corrigé (constaté au test réel du 18/12, « Pass invalide ») : sur les hackathons, le pass de pré-inscription dessinait un QR sans le jeton du billet (« ODC|<référence>| »), que le scan refusait toujours. Il affiche désormais le vrai QR (jeton) et « Garder mon billet ».
- Plus aucun faux QR : une inscription sans jeton (activités d'un espace, candidature) affiche seulement sa référence, à donner à l'accueil avec les 4 derniers chiffres du téléphone.

### Billet retrouvable sur n'importe quel appareil
- Après l'inscription, « Garder mon billet » : un lien personnel (#billet/<référence>/<jeton>) à s'envoyer par WhatsApp ou e-mail. Ouvert sur n'importe quel téléphone (nouveau téléphone, autre navigateur, Safari → appli installée), il remet le même QR sur l'appareil ; le jeton ne reste pas dans l'adresse.
- Espace organisateur → Inscrits : « Renvoyer le billet (QR perdu) » (responsable / administrateur) crée un nouveau QR — l'ancien ne passe plus à l'entrée — et prépare l'envoi par WhatsApp (au numéro de la personne) ou par e-mail. Journalisé.
- Migration : `031_billet_retrouvable.sql` (`billet_public`, `org_renvoyer_billet`).

### Invitation ouverte avec un autre compte connecté
- Quand une invitation réservée à une adresse est ouverte alors qu'un autre compte est connecté, l'écran ne propose plus « Accepter » (refusé par le serveur) : il l'explique et met en avant « Utiliser un autre compte », qui ramène au formulaire de création de compte. Constaté lors du test réel du 18/12.

### Audit : liens erronés et sécurité des fonctions utilitaires
- Un lien d'événement inconnu affiche « Événement introuvable » (au lieu de renvoyer à l'accueil sans explication) ; un lien d'organisation inconnu affiche « Organisation introuvable » au lieu d'une page vide avec « Créer un événement ».
- Migration : `030_search_path_fonctions_utilitaires.sql` — chemin de recherche fixe pour `_appareil_valide`, `_chiffres`, `_tel_valide`, `_texte` (signalé par le Security Advisor de Supabase). Aucun changement de comportement.

### Une seule connexion pour la console et les espaces organisateurs
- Corrigé : après s'être connecté dans la console (super-admin), « Gérer » un événement redemandait de se connecter si son espace organisateur avait été ouvert avant (droits « non connecté » mémorisés). Toute connexion ou déconnexion efface désormais ces droits mémorisés ; le super-admin arrive directement dans l'espace, avec l'onglet « Équipe ».

### Espace organisateur : onglet « Équipe »
- Le responsable et les administrateurs d'une organisation (et l'équipe Odyssée) voient, dans l'espace organisateur de chaque événement, qui fait partie de l'équipe (e-mail et rôle) et les invitations en attente. Lecture seule : ajouter ou retirer quelqu'un reste réservé au super-admin, avec double authentification. Consultation journalisée.
- Migration : `029_equipe_dans_espace_organisateur.sql` (fonction `org_equipe`).

### Accueil : la catégorie « Webinaires » montre les webinaires
- Le bouton « Webinaires » de l'accueil n'affichait que les espaces d'organisations (ancien modèle). Il montre désormais les webinaires et tous les événements en ligne à venir (ex. « Bien préparer ma session d'examen »). « Conférences » montre les conférences et forums.

### Visuel : « JE SUIS INVITÉ ! » ou « JE SUIS INVITÉE ! »
- Plus d'écriture « INVITÉ(E) » : sur l'écran « Mon visuel », deux boutons **Je suis invité / Je suis invitée** ; le bandeau s'accorde (« JE SUIS INVITÉ ! » ou « JE SUIS INVITÉE ! ») et le choix est mémorisé sur le téléphone. Course, hackathon, atelier et actions environnementales gardent leur phrase (« JE COURS ! », « JE PARTICIPE ! », « J'AGIS ! »), sans choix.
- Textes d'invitation d'équipe reformulés sans « (e) » (« Vous avez reçu une invitation… »).

### L'appli s'appelle « Odyssée Event-Connect »
- Nouveau nom partout dans l'appli : titre, écran d'installation (nom « Odyssée Event-Connect », icône « Event-Connect »), messages de partage, visuel.
- Visuel des invités : le bandeau devient **« JE SUIS INVITÉ(E) ! »** pour les soirées, forums, conférences, webinaires et tout autre événement ; exceptions inchangées : « JE COURS ! » (course), « JE PARTICIPE ! » (hackathon, atelier), « J'AGIS ! » (actions environnementales). La taille du texte s'ajuste pour toujours tenir dans le bandeau.

### Invitation d'équipe : création du compte avec les inscriptions publiques fermées
- Le projet Supabase garde les inscriptions publiques **fermées** (personne ne peut créer un compte librement). La personne invitée crée son compte par la fonction serveur **invitation-creer-compte**, qui n'accepte qu'un lien d'invitation valide (et l'adresse réservée, s'il y en a une), crée le compte non confirmé et envoie l'e-mail de confirmation ; le rôle est accordé après confirmation. Au plus 3 comptes par lien (limite atomique en base, testée avec 8 demandes simultanées) et 10 tentatives par lien (anti-sondage des adresses, anti-spam d'e-mails) ; un compte existant confirmé doit se connecter (mot de passe jamais modifié) ; un compte non confirmé reçoit un nouvel e-mail.
- **Migration à appliquer : 028_invitation_creation_compte.sql. Fonction serveur à déployer : invitation-creer-compte.**

### Le super-admin ajoute un organisateur avec e-mail et mot de passe
- Console « Tous les événements » : bouton **Équipe : ajouter un organisateur** sur chaque événement d'une organisation. Le super-admin saisit l'e-mail, un mot de passe (8 caractères min.) et le rôle (responsable, administrateur, accueil des invités, lecteur) : le compte est créé déjà confirmé, **sans e-mail d'invitation**, et rattaché à l'organisation de l'événement. Liste de l'équipe et retrait (le compte n'est pas supprimé).
- Un compte qui existe déjà reçoit seulement le rôle : **son mot de passe n'est jamais changé** par cette voie.
- Création du compte par la fonction serveur `organisation-creer-acces` (clé de service jamais dans l'appli, réservée au super-admin, journalisée sans mot de passe).
- Profil : le bouton « Se déconnecter de ce téléphone » apparaît dès qu'une inscription est gardée sur l'appareil ; une note distingue le profil membre du compte d'équipe.
- **Invitation par lien** (WhatsApp, e-mail) : depuis le même panneau, le super-admin crée un lien pour un rôle (éventuellement réservé à une adresse). La personne ouvre le lien, **crée son compte (e-mail + mot de passe) et confirme son adresse** grâce à l'e-mail reçu : son accès est alors activé. Si elle a déjà un compte, elle se connecte. Lien à usage unique, valable 7 jours, annulable ; seule l'empreinte du jeton est gardée ; un responsable n'est jamais rétrogradé.
- Sécurité : créer un compte, retirer un membre ou créer un lien d'invitation exige la **double authentification récente** du super-admin (< 15 min, comme Odyris) ; au plus 30 comptes créés par heure ; un compte créé dont le rôle échoue est supprimé ; le dernier responsable d'une organisation ne peut pas être retiré.
- **Migration à appliquer : 027_equipe_evenement_par_admin.sql. Fonction serveur à déployer : organisation-creer-acces.**

### Les organisations créent leurs événements (webinaires en ligne)
- Hub : une carte d'organisation ouvre sa page **#organisation/<slug>** avec ses événements (à venir, passés) et un bouton **Créer un événement**. Corrige la carte du CMCI qui affichait une liste vide.
- **#organisation/<slug>/creer** : un responsable (owner/admin) de l'organisation, ou l'équipe Odyssée, se connecte et crée un webinaire (lien Zoom / Meet / Teams), une conférence, un atelier, un forum ou une soirée. La page est publiée tout de suite au modèle simple d'Odyssée Connect (couleurs de l'organisation), avec le lien à partager (copier, WhatsApp) et l'accès à l'espace organisateur.
- Webinaire : inscription gratuite dans l'appli, puis bouton **Rejoindre le webinaire** (accueil de l'événement et « Mon pass »). Le lien de visio n'est **jamais public** : la base ne le remet qu'aux personnes inscrites, jusqu'à la fin de l'événement ; chaque connexion compte comme présence. L'organisateur voit et modifie le lien dans son espace.
- **Migration à appliquer : 026_organisations_creent_evenements.sql.**

### Billets QR : expiration à la fin de l'événement
- Rappel (inchangé) : le 1er scan enregistre l'entrée (« Entrée autorisée ») ; tout nouveau scan répond « Déjà entré à HH:MM ».
- Nouveau : un billet expire le **lendemain du dernier jour de l'événement à 06:00** (heure de Bruxelles), pour couvrir les soirées qui finissent après minuit. Après, le scan répond **« Billet expiré »** sans enregistrer d'entrée, et « Mon pass » affiche « Billet expiré » au lieu du QR. L'équipe peut fixer une autre heure de fin (colonne `fin_billets`). Un événement sans date n'expire pas.
- **Migration à appliquer : 025_billets_expiration.sql.**

### Bouton « Se déconnecter » dans le profil
- Si un compte de l'équipe (super-admin, organisateur, accueil des invités) est connecté sur l'appareil, le profil affiche « Espace de l'équipe · Connecté avec … » et un bouton **Se déconnecter** (ferme la session, la connexion est redemandée).
- Pour le compte membre (gardé sur le téléphone) : bouton **Se déconnecter de ce téléphone**, avec confirmation, qui efface le profil et les données de l'appareil (les inscriptions aux 10 KM se retrouvent avec la référence et le téléphone).
- Aucune migration.

### Console de l'équipe multi-événements
- L'« Espace organisateurs » de L'Odyssée s'ouvre sur **« Tous les événements »** : une carte par événement (10 KM, hackathons, soirées des organisations…) avec organisateur, date, état (publié, brouillon, terminé), inscrits et présents.
- Sur chaque carte : **Gérer** (espace organisateur de l'événement, tous droits pour l'équipe), **Accueil des invités**, **Copier le lien organisateur**, **Envoyer sur WhatsApp** (message prérempli, envoyé par vous), **Voir la page publique**.
- Les outils propres au 10 KM sont regroupés (« 10 KM · tableau de bord / paiements à vérifier / inscriptions / retrait dossards ») ; l'alerte des paiements à vérifier apparaît sur la carte du 10 KM.
- L'onglet « Événements et actions » devient « Créer et modifier ».

### Mot de passe de l'équipe et des organisateurs
- **Invitation** : une personne invitée par e-mail (Supabase › Users › *Send invitation*) arrive sur l'appli connectée et **choisit son mot de passe** (écran « Bienvenue dans l'équipe »), puis voit les événements qu'elle gère.
- **Mot de passe oublié ?** sous les formulaires de connexion (espace organisateurs, espace organisateur d'un événement, accueil des invités) : lien envoyé par e-mail, même écran pour le nouveau mot de passe.
- Lien expiré ou déjà utilisé : message clair et bouton pour recevoir un nouveau lien.
- **Réglage Supabase nécessaire** : *Authentication › URL Configuration* › Site URL = `https://inscription.odyssee-env.com` et Redirect URL `https://inscription.odyssee-env.com/**`.
- Code dans `js/motdepasse.js`. Aucune migration.

### Soirée entre amis – Spéciale Noël (24 décembre 2026, Bruxelles)
- Nouvel événement, organisé par **Sylvester** : jeudi 24 décembre 2026 à partir de 21 h, Boulevard de la Cambre 32, Bruxelles. Jeux, films, partages, musique, échanges. Affiche officielle, couleurs rouge et or.
- **Gratuit, sur inscription, avec billet QR** scanné à l'entrée (`#event/soiree-noel-amis-2026/pointage`).
- Migration `024_seed_soiree_noel_amis.sql` (organisation `sylvester` + événement, relançable). **À appliquer dans Supabase après 023.** Affiche : `images/soiree-noel-amis-2026.jpg`.

### Accueil sans Fonds, compte à rebours dans l'espace du 10 KM
- Le **compte à rebours** quitte l'accueil : il s'affiche dans l'espace du 10 KM de Yaoundé (`#event/10km-yaounde-2027`), et seulement tant que la course n'est pas passée.
- **Fonds de solidarité retiré de l'appli publique** : plus de carte ni de montant sur l'accueil, plus de tuile « Solidarité » dans les services, plus de montant dans « Notre impact », plus de jauge ni d'objectif sur la page du Fonds. Le suivi des dons reste dans l'espace de l'équipe.
- **10 KM au samedi 21 août 2027** (date provisoire) : compte à rebours et données de démonstration (reprend la PR #99).

### Espace organisateur : l'organisation gère son événement
- **`#event/<slug>/organisateur`** (lien « Espace organisateur » dans l'onglet Communauté) : tableau de bord (personnes inscrites, présentes, dernières 24 h, places restantes, détail par activité), **liste des inscrits** avec recherche (nom, téléphone, e-mail, référence), **export Excel/CSV**, **annulation** d'une inscription, **programme** (ajouter, modifier, publier, retirer, supprimer une activité), **textes et couleurs** de l'espace.
- Rôles : `owner`/`admin` (tout), `lecteur` (consultation), `scanner` (accueil seulement, jamais la liste). Le titre, la date et la publication restent décidés par L'Odyssée. Chaque consultation de la liste est journalisée.
- **Corrigé** : un membre « scanner » d'une organisation (pas de l'équipe Odyssée) était déconnecté aussitôt à l'écran « Accueil des invités ». La connexion vérifie maintenant son rôle pour l'événement (`mon_role_evenement`).
- Export protégé contre l'injection de formules dans Excel.
- Migration `023_espace_organisateur.sql` (fonctions `org_tableau`, `org_inscrits`, `org_annuler_inscription`, `org_modifier_espace`, `mes_evenements_organisateur`, `mon_role_evenement`). **À appliquer après 022.** Tests : `tests/verifier_023.sql`. Procédure d'accès : [`docs/equipe/espace-organisateur.md`](docs/equipe/espace-organisateur.md).

### Billets QR, accueil des invités, partage WhatsApp et visuel « Je serai là ! »
- **Premier organisateur sans site web** : CMCI-Centre Universitaire Bruxelles, « Soirée du Nouvel An 2027 » (31 décembre 2026, Landen), à ses couleurs, avec ses affiches (migration 022).
- **Billet QR** à l'inscription gratuite : jeton aléatoire dans le QR, seule son empreinte en base ; valable pour le nombre de personnes inscrites (migration 021, [ADR 004](docs/decisions/004-billets-qr-pointage.md)).
- **Accueil des invités** (`#event/<slug>/pointage`) : scan à l'entrée, « Entrée autorisée », 2e passage refusé avec l'heure, faux pass refusé, saisie de la référence en secours, compteurs présents / inscrits. Réservé à l'équipe Odyssée et aux membres « scanner » de l'organisation.
- **Partage WhatsApp** de l'affiche avec le lien d'inscription (partage natif du téléphone, repli `wa.me`).
- **Visuel « Je serai là ! »** (`#event/<slug>/cadre`) avec la photo de la personne, aux couleurs de l'événement et avec un QR d'inscription ; la photo reste sur le téléphone.
- Types d'événements ajoutés : soirée, conférence, webinaire. Consentement au nom de l'organisateur de l'événement.

### Mode événement : l'appli devient celle de l'événement
- Dans `#event/<slug>`, **la barre du bas devient celle de l'événement** : Accueil, Programme, Communauté, Mon pass, et « Odyssée » pour revenir au Hub. Même structure pour chaque événement (hackathon, course, action, espace d'organisation) ; couleurs de l'événement si elles sont définies.
- Sous-onglets adressables : `#event/<slug>/programme`, `/communaute`, `/pass`.
- **Mon pass** : après une inscription ou une pré-inscription, un **code QR** et la référence s'affichent dans l'onglet de l'événement (conservés sur l'appareil).
- **Communauté** : partage du lien de l'événement, site officiel, organisateur et contact.
- Les pages du 10 KM (inscription, paiement, dossard, parcours) ouvertes depuis l'événement **restent dans l'événement**.
- Le pass d'un espace d'organisation est **conservé sur l'appareil** (retrouvé après rechargement). Le QR contient seulement la référence (`ODC|<réf>|`, même format que le scanner du 10 KM) ; le pointage à l'entrée par scan viendra avec l'espace organisateur.
- **Corrigé** : un lien direct vers un espace d'organisation (ou le rechargement de la page) restait bloqué sur le Hub.
- Tests : `tests/verifier_demo.py` vérifie le mode événement (barre, sous-onglets, rechargement, 10 KM, retour au Hub, pass conservé).

### Plateforme multi-organisations : espaces des organisations (étape 1) — [ADR 003](docs/decisions/003-plateforme-multi-organisations.md)
- Une organisation (club, école, entreprise…) peut avoir **son espace dans l'appli** : `#event/<slug>` ouvre une « mini-app » à ses couleurs, avec son programme d'**activités** (webinaire, atelier, hackathon, course, conférence…) et une inscription par activité (consentement à la transmission des coordonnées à l'organisateur).
- Onglet Événements : nouvelle entrée **« Espaces des organisations »**. Mode démonstration : un espace pilote fictif (« Journées de l'innovation »).
- Le 10 KM, les hackathons et les autres événements de L'Odyssée **ne changent pas** (charte verte conservée).
- Code des espaces dans un fichier séparé `js/espaces.js` (découpage progressif d'`app.js`).
- Migration `020_organisations_espaces_activites.sql` : tables `organisations`, `membres_organisation` (owner/admin/scanner/lecteur), `activites` ; colonnes `organisation_id`, `modules`, `logo_url` sur `evenements` ; `participations.activite_id` ; RLS par organisation ; fonctions `espace_public`, `creer_participation_activite`, `enregistrer_activite`, `supprimer_activite`, `enregistrer_organisation`, `definir_membre_organisation`. Rattache les événements existants à l'organisation « L'Odyssée de l'environnement » et crée l'activité « course » du 10 KM. **À appliquer après 019.** Tests : `tests/verifier_020.sql`.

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
