# Relecture croisée par ChatGPT

Claude ne peut pas échanger directement avec ChatGPT. Gédéon fait le relais :

1. Sur GitHub, ouvrir une Pull Request de `yafe-yaounde` vers une nouvelle branche `yafe-main`, à créer à partir de `yafe-yaounde`. Ou, plus simple, donner à ChatGPT le lien de la branche :
   https://github.com/ERIC74SONG96/odyssee-connect/tree/yafe-yaounde
2. Coller le message ci-dessous dans ChatGPT.
3. Recopier sa réponse à Claude, qui intègre les remarques justes et explique pourquoi il en écarte d'autres.

---

**Message à coller dans ChatGPT :**

> Tu es relecteur de code et de produit. Voici une application web (PWA, JavaScript sans framework, Supabase en option) pour le festival YA-FE 2026, Yaoundé en Fête (Palais des Congrès de Yaoundé, du 18/12/2026 au 03/01/2027), écrite par Claude pour L'Odyssée de l'environnement. Code : branche `yafe-yaounde` du dépôt github.com/ERIC74SONG96/odyssee-connect (fichiers principaux : js/app.js, js/donnees.js, js/config.js, css/app.css, supabase/migrations/001_schema_yafe.sql).
>
> Relis-la et donne une liste de remarques classées par gravité (bloquant / important / confort). Pour chacune, indique le fichier, la ligne et la correction proposée. Points à vérifier :
> 1. **Sécurité de la base** : les règles RLS laissent-elles le public lire ou modifier ce qu'il ne doit pas ? Quel risque de spam sur les tables où le public écrit (demandes_exposant, avis, signalements), et comment le limiter simplement ?
> 2. **Robustesse sur réseau camerounais** : hors connexion, réseau lent, coupure pendant un envoi, cache du service worker.
> 3. **Exactitude** : fuseau horaire de Yaoundé, calculateur de billets (pass journée à 500 FCFA contre bracelet à 2 000 FCFA, gratuit pour les moins de 10 ans), fichier .ics.
> 4. **Fidélité au design de ya-fe.com** : couleurs, police Poppins, logo, photos.
> 5. **Accessibilité et ergonomie mobile** : tailles de cible, contrastes, lecteurs d'écran, version anglaise.
> 6. **Ce qui manque** pour qu'un organisateur de festival l'adopte demain.
>
> Règle : aucune donnée inventée (artistes, exposants, horaires). Ce qui n'est pas confirmé reste marqué « À confirmer ».
