# ADR 004 — Billets QR et pointage à l'entrée

**Statut :** accepté (décembre 2026). Architecture proposée par Claude, validée par ChatGPT et Gemini.
**Premier usage :** soirée du Nouvel An 2027 du CMCI-Centre Universitaire Bruxelles (31 décembre 2026), premier organisateur sans site web.

## Décision
- À l'inscription (`creer_billet`), le serveur crée un **jeton aléatoire** (2 UUID v4, 64 caractères hexadécimaux). Il n'est renvoyé qu'une fois, au participant ; la base n'en garde que l'**empreinte SHA-256** (`participations.jeton_hash`).
- Le QR du pass contient `ODC|B|<jeton>` : ni nom, ni téléphone, ni référence devinable.
- Le pointage (`pointer_billet`) se fait côté serveur, en une seule opération (`for update` + mise à jour conditionnelle) : 1er passage → « Entrée autorisée » ; 2e → « Déjà entré à HH:MM » ; jeton inconnu, annulé ou d'un autre événement → refus. Chaque tentative est historisée (`pointages`).
- Secours (relecture ChatGPT) : l'agent tape la référence `PAR-XXXXXX` **et** les 4 derniers chiffres du téléphone que la personne lui donne ; le serveur les vérifie sans jamais les afficher. Une référence seule ne suffit pas. Après 5 essais erronés en 15 minutes pour une même inscription, le secours est bloqué (le QR reste valable).
- Concurrence testée : billets pour les dernières places (capacité jamais dépassée) et même pass scanné sur 5 téléphones en même temps (une seule entrée).
- Droits : équipe Odyssée (`staff`) ou membre de l'organisation de l'événement avec le rôle `owner`, `admin` ou `scanner` (`membres_organisation`). Un scanner ne lit **jamais** la liste des participants : il reçoit le résultat du scan (prénom, initiale, nombre de personnes) et des compteurs agrégés (`pointage_resume`).
- Le scanner du retrait des dossards du 10 KM (`ODC|REF|`) n'est pas modifié.

## Visuel « Je serai là ! » et partage WhatsApp
- Le visuel (1080 × 1920, format statut) est dessiné dans le navigateur (`js/cadre.js`) : **la photo n'est jamais envoyée** ni stockée. Il reprend les couleurs de l'événement, une phrase selon le type (soirée : « JE SERAI LÀ ! », course : « JE COURS ! »…) et un QR vers la page publique de l'événement.
- Aucune API web ne publie directement dans un statut WhatsApp : on utilise le partage natif (`navigator.share` avec fichier, préparé d'avance pour l'iPhone), avec repli : téléchargement de l'image + lien `wa.me` prérempli.

## À venir
- ~~Espace organisateur~~ : fait (migration 023, `#event/<slug>/organisateur`). Reste : création des comptes « scanner » par l'organisateur lui-même (demande un service serveur pour créer des comptes ; en attendant, procédure [`docs/equipe/espace-organisateur.md`](../equipe/espace-organisateur.md)).
- Pass retrouvable sur un autre appareil (compte unique).
