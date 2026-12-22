# Appli Android (Google Play)

L'appli Android est une *Trusted Web Activity* : elle affiche https://inscription.odyssee-env.com
en plein écran, sans barre d'adresse. Le code reste celui du site : chaque mise à jour du site
est aussitôt dans l'appli, sans republier sur Play.

- Configuration : `twa-manifest.json` (identifiant `org.odysseeenv.eventconnect`, définitif après le premier envoi sur Play).
- Construction : GitHub Actions → « Appli Android » → *Run workflow* sur la branche **main** (numéro de version +1 à chaque envoi).
- Résultat : `app-release-bundle.aab` (à importer dans la Play Console) et `app-release-signed.apk` (essai).
- Clé d'importation : **jamais dans ce dépôt (public)**. Elle est dans les secrets GitHub
  `ANDROID_KEYSTORE_BASE64` et `ANDROID_KEYSTORE_PASSWORD`, et l'ASBL en garde une copie hors ligne.
- Lien site ↔ appli : `/.well-known/assetlinks.json` (déployé sur LWS). Après le premier envoi,
  ajouter l'empreinte SHA-256 de la **clé de signature d'appli** donnée par la Play Console
  (Configuration → Intégrité de l'appli), sinon la barre d'adresse s'affiche dans l'appli.
