# ADR 003 — Plateforme multi-organisations : Organisation → Espace → Activité

- **Statut :** acceptée
- **Date :** 11/12/2026
- **Décidée par :** Gédéon, sur proposition de Claude, validée par ChatGPT et Gemini

## Contexte

Gédéon veut qu'une organisation (club d'école, entreprise, association…) qui organise un événement puisse avoir **sa plateforme dans Odyssée Connect** — une « application dans l'application » — où chacun s'inscrit à des webinaires, hackathons, courses, ateliers… avec le même compte et la même appli.

## Décision

1. **Modèle à trois niveaux** : `organisations` → espace = une ligne de `evenements` (table existante réutilisée : mêmes IDs, mêmes liens `#event/<slug>`) → `activites`.
2. **Configuration en base, jamais de code par client** : couleurs, logo, `modules` (`{"mini_app": true}` active la vue espace), activités publiées ou non.
3. **Rôles par organisation** (`membres_organisation`) : `owner`, `admin` (gèrent les activités), `scanner`, `lecteur` (n'écrivent rien). Super-admin = administrateur Odyris (`est_admin()`), lu en base.
4. **Aucune écriture directe** : fonctions `SECURITY DEFINER` à `search_path` fixé ; l'organisation est toujours déduite de l'espace en base, jamais d'une valeur envoyée par le navigateur.
5. **Lecture publique** uniquement via `espace_public(slug)` : espace publié, organisation active, activités publiées ; pas de données personnelles, pas de brouillon ; le lien d'un webinaire n'est jamais publié.
6. **Consentement explicite** à la transmission des coordonnées à l'organisateur, à chaque inscription.
7. **Pas de paiement pour le compte de tiers** en v1 : activités gratuites, ou lien externe vers l'organisateur. Le paiement intégré (agrégateur avec reversement) demande une validation juridique et comptable préalable.
8. **Découpage progressif d'app.js** : le code des espaces est dans `js/espaces.js` ; pas de refonte globale tant qu'il n'y a pas de tests de bout en bout du parcours 10 KM.
9. **YA-FE Connect reste une application séparée** pour l'instant ; il pourra devenir un espace une fois le socle éprouvé.
10. Les événements de L'Odyssée gardent la **charte verte** : les couleurs ne s'appliquent qu'aux espaces dont l'organisation en a défini.

## Raisons

Une seule appli à maintenir, un seul compte pour les participants, et une offre vendable aux organisations sans développement spécifique par client. La réutilisation de `evenements` évite une migration de données et garde les liens existants.

## Conséquences

- Étape 1 (cette décision) : socle données + droits + vue espace + espace pilote de démonstration (organisation fictive).
- Étape 2 : table d'inscriptions générique + table `paiements` séparée, billet QR (jeton aléatoire, révocable, vérifié côté serveur), rôle scanner dans la PWA, champs de formulaire prédéfinis activables.
- Étape 3 : modules webinaire / hackathon (équipes, jury), attestations PDF.
- Étape 4 : console organisateur dans Odyris (scopée par organisation), statistiques, exports.
- Étape 5 : paiement intégré, notifications, FR/EN.
- Avant de commercialiser : définir qui est responsable du traitement des données (L'Odyssée, l'organisateur ou les deux), durées de conservation, contrat avec chaque organisation.
