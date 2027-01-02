# Migrations de la base de données

Chaque fichier modifie la base Supabase. On les applique **dans l'ordre des numéros**,
dans *Supabase > SQL Editor*, après le passage des tests automatiques (base locale jetable).

**Projet de production** Supabase : `nuqmvkutljogqjuhtqrj` (Londres, eu-west-2, offre Pro depuis le 22/12/2026, organisation « Odyssée de l'environnement »), relié à l'appli par `js/config.js`. L'association a retenu ce projet pour l'ouverture : il n'y a pas d'autre projet Supabase. Les tests automatiques utilisent une base locale jetable (`tests/verifier_sql.sh`).

Migrations 001 → 006 appliquées le 26/11/2026 (commit e9981c1). Contrôle sur la base de production le 26/11/2026 :
- 25 tables dans `public`, **RLS active sur toutes** ; 20 règles RLS ;
- **0 droit d'écriture** (INSERT/UPDATE/DELETE/TRUNCATE) pour `anon`, `authenticated` ou `PUBLIC` sur les tables ;
- 72 fonctions ; fonctions `SECURITY DEFINER` avec `search_path` fixé, aucune exécutable par `PUBLIC` ; les fonctions réservées à l'équipe vérifient `est_staff()` ;
- dossier `photos` en lecture publique (fil d'actualité), dépôt réservé à l'équipe connectée (`depot_photos_equipe` : `publications/%` et `est_staff()`) ;
- 1 compte équipe ; inscription libre désactivée dans l'authentification Supabase ;
- inscriptions **fermées** (`ouvertes = false`, quota 3 000), 0 inscription en base.

| Fichier | Contenu | Production (`nuqmvkutljogqjuhtqrj`) |
|---|---|---|
| `001_schema_initial.sql` | Schéma complet : tables, règles de sécurité, fonctions, dossier de photos | 26/11/2026 |
| `002_donnees_personnelles.sql` | E-mail obligatoire, accord parental des mineurs, version du consentement, anonymisation après la course | 26/11/2026 |
| `003_ouverture_et_doublons.sql` | Interrupteur d'ouverture et quota (fermé par défaut), clé d'envoi anti-doublon, même personne refusée, identifiant de transaction unique | 26/11/2026 |
| `004_audit_securite.sql` | Audit #26 : délai de paiement (48 h) avant qu'une inscription non payée libère sa place, droits limités à la lecture sur les tables, plus de dépôt anonyme de photos | 26/11/2026 |
| `005_verification_paiements.sql` | #27 : l'équipe peut refuser un paiement déclaré introuvable, avec un motif visible par le coureur (identifiant effacé, nouveau délai de paiement) | 26/11/2026 |
| `006_fil_equipe.sql` | Seule l'équipe publie des photos dans le fil (publication immédiate) ; dépôt de photos réservé à l'équipe connectée | 26/11/2026 |
| `007_reference_search_path.sql` | Correctif production : search_path de `_nouvelle_reference` élargi à `public, extensions` (pgcrypto est dans `extensions` sur Supabase) — sans quoi `gen_random_bytes` est introuvable et aucune inscription/don/commande ne peut être créé | 27/11/2026 |
| `008_odyris_fiche_personne.sql` | Odyris (console interne) : fonctions de **lecture** `odyris_personnes()` et `odyris_fiche()` réservées au staff, qui réunissent une personne à travers toutes les tables (clé = téléphone normalisé). Ne touche à aucune donnée | à appliquer |
| `009_odyris_roles_audit_actions.sql` | Odyris : rôles du personnel, journal d'audit, double authentification exigée pour les actions | appliquée (date non notée) |
| `010_odyris_tableau_bord.sql` | Odyris : tableau de bord et file des paiements à valider (lecture, personnel) | appliquée (date non notée) |
| `011_odyris_gestion_personnel.sql` | Odyris : gestion de l'équipe par les administrateurs | appliquée (date non notée) |
| `012_odyris_ecrans_metier.sql` | Odyris : écrans Bénévoles, Commandes, Candidatures, Dons | appliquée (date non notée) |
| `013_odyris_hackathons.sql` | Odyris : registre des hackathons par édition | appliquée (date non notée) |
| `014_fix_personnel_lister_email.sql` | Correctif : type de l'e-mail dans `odyris_personnel_lister` | appliquée (date non notée) |
| `015_odyris_ambassadeurs.sql` | Odyris : registre des ambassadeurs environnementaux | appliquée (date non notée) |
| `016_odyris_messagerie.sql` | Odyris : messagerie interne de l'équipe | appliquée (date non notée) |
| `018_evenements_contexte.sql` | Multi-événements : adresse courte (`slug`) et couleurs de chaque événement | appliquée (date non notée) |
| `019_seed_hackathons.sql` | Création des événements hackathon de Bruxelles et de Yaoundé (relançable) | appliquée (date non notée) |
| `020_organisations_espaces_activites.sql` | Plateforme multi-organisations : organisations, membres, activités | appliquée (date non notée) |
| `021_billets_pointage.sql` | Billets QR et pointage à l'entrée | appliquée (date non notée) |
| `022_seed_cmci_nouvel_an.sql` | Soirée du Nouvel An 2027 du CMCI (premier organisateur sans site) | appliquée (date non notée) |
| `023_espace_organisateur.sql` | Espace organisateur : l'organisation gère son événement | appliquée (date non notée) |
| `024_seed_soiree_noel_amis.sql` | Soirée entre amis – Spéciale Noël | appliquée (date non notée) |
| `025_billets_expiration.sql` | Expiration des billets à la fin de l'événement | appliquée (date non notée) |
| `026_organisations_creent_evenements.sql` | Une organisation crée ses propres événements | appliquée (date non notée) |
| `027_equipe_evenement_par_admin.sql` | Le super-admin donne un accès d'équipe à un événement | appliquée (date non notée) |
| `028_invitation_creation_compte.sql` | Invitation d'équipe avec création du compte | appliquée (date non notée) |
| `029_equipe_dans_espace_organisateur.sql` | Onglet Équipe de l'espace organisateur | appliquée (date non notée) |
| `030_search_path_fonctions_utilitaires.sql` | Chemin de recherche fixe pour les fonctions utilitaires | appliquée (date non notée) |
| `031_billet_retrouvable.sql` | Billet retrouvable sur un autre appareil, renvoi par l'organisateur | appliquée (date non notée) |
| `032_visio_reservee_responsables.sql` | Lien de visio réservé au responsable et aux administrateurs | appliquée (date non notée) |
| `033_consentement_trace.sql` | Date du consentement enregistrée avec chaque inscription | appliquée (date non notée) |
| `034_statistiques_organisateur.sql` | Statistiques de l'organisateur | appliquée (date non notée) |
| `035_visuel_evenement.sql` | Visuel « Mon visuel » propre à chaque événement | appliquée (date non notée) |
| `036_contact_visuel.sql` | Numéro de contact en bas du visuel | appliquée (date non notée) |
| `037_mfa_actions_equipe.sql` | Double authentification pour les actions sensibles de l'équipe | appliquée (date non notée) |
| `038_declarations_paiement.sql` | Course : fausses déclarations de paiement ne bloquent plus les places | appliquée (date non notée) |
| `039_retrait_dossard.sql` | Une seule remise par dossard, traçable | appliquée (date non notée) |
| `040_reglement_course.sql` | Acceptation du règlement de la course prouvée côté serveur | appliquée (date non notée) |
| `041_odyris_organisations.sql` | Odyris par organisation | appliquée (date non notée) |
| `042_revue_lot2.sql` | Revue en 100 zones, lot 2 | appliquée (date non notée) |
| `043_revue_lot4.sql` | Revue en 100 zones, lot 4 | appliquée (date non notée) |
| `044_hackathon_bruxelles_2027.sql` | Brussels Green Hackathon 2027 : informations officielles | appliquée (date non notée) |
| `045_comptes_personnels.sql` | Comptes personnels du public | appliquée (date non notée) |
| `046_accueil_direct.sql` | Accueil en direct (tablette à l'entrée) | appliquée (date non notée) |
| `047_billet_par_email.sql` | Envoi du billet par e-mail | appliquée (date non notée) |
| `048_entree_et_blocage.sql` | Entrée sans scan et blocage d'un billet par le responsable | appliquée (date non notée) |
| `049_email_obligatoire.sql` | E-mail obligatoire et valide à l'inscription | appliquée (date non notée) |
| `050_accueil_direct_detail.sql` | Accueil en direct : refus, agent de chaque entrée, compteur | appliquée (date non notée) |
| `051_evenements_organisateur.sql` | Modifier, dupliquer un événement, date limite d'inscription | appliquée (date non notée) |
| `052_lien_groupe_whatsapp.sql` | Lien du groupe WhatsApp d'un événement | appliquée (date non notée) |
| `053_journal_comptes_limite_billets.sql` | Journal des comptes publics, limite de billets par adresse | 25/12/2026 |
| `054_securite_phase1.sql` | Audit de sécurité, phase 1 | 26/12/2026 |
| `055_consultation_plafonnee.sql` | Audit de sécurité S12 : consultation d'une inscription plafonnée | 26/12/2026 |
| `056_liens_courts.sql` | Liens courts des événements (`/e/<raccourci>`) | 26/12/2026 |
| `057_quiz_boutique.sql` | Quiz corrigés par le serveur, articles de la boutique nettoyés | 26/12/2026 |
| `058_erreurs_application.sql` | Relevé des erreurs de l'application (lu dans Odyris) | 26/12/2026 |
| `059_categories_billets.sql` | Catégories de billets (VIP, pack…) | 27/12/2026 |
| `060_evenements_prives.sql` | Événements privés sur invitation, dons déclarés | 27/12/2026 |
| `061_paiement_dons.sql` | Bouton « Payer » des dons, durcissements de la revue du 27/12 | 27/12/2026 |
| `062_plan_salle.sql` | Plan de salle d'un événement (tables, placement des inscrits) | à appliquer |
| `064_demande_espace.sql` | Demandes d'espace organisateur, acceptées ou refusées dans Odyris (063 : voir « Ajouter un invité ») | à appliquer |

Le numéro 017 n'existe pas (numéro sauté). Les dates de 009 à 052 n'ont pas été notées au moment de l'application ; leur présence en base peut se vérifier dans l'éditeur SQL.

Règles :
- ne jamais modifier un fichier déjà appliqué en production : écrire le suivant (`002_…`) ;
- chaque fichier doit pouvoir être relancé sans erreur ;
- tester avec `tests/verifier_sql.sh` avant la Pull Request ;
- compléter le tableau ci-dessus (date) à chaque mise en production.

Après la migration 003, les inscriptions sont **fermées** : les ouvrir depuis l'espace organisateurs (tableau de bord → Ouverture des inscriptions) le jour J, après les vérifications de l'issue #25.
