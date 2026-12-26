/*
 * Odyssée Event-Connect · mot de passe de l'équipe et des organisateurs
 *
 * - Invitation (Supabase « Send invitation ») : la personne clique le lien de
 *   l'e-mail, revient sur l'appli connectée (#access_token=…&type=invite) et
 *   choisit son mot de passe ici.
 * - Mot de passe oublié : #motdepasse-oubli envoie un lien par e-mail
 *   (type=recovery), qui ramène sur le même écran.
 * Aucun mot de passe ne transite ailleurs que vers Supabase Auth.
 */
window.ODC_MOTDEPASSE = function (x) {
  const { S, D, esc, entete, rendre } = x;

  // Lien d'e-mail Supabase : lu une seule fois au démarrage, avant que la
  // bibliothèque n'efface l'adresse.
  const h = String(window.ODC_HASH_INITIAL || location.hash).replace('#', '');
  const p = new URLSearchParams(h.indexOf('=') > -1 ? h : '');
  const q = new URLSearchParams(location.search);   // flux PKCE : ?code=… (ou ?error=…)
  // Retour d'une confirmation d'inscription par invitation d'équipe : géré par js/rejoindre.js.
  const parInvitation = !!window.ODC_INVITATION && p.get('type') !== 'recovery';
  // Confirmation d'adresse d'un compte personnel (045) ou changement d'e-mail : la personne a déjà
  // un mot de passe ; l'application la connecte et l'envoie sur son profil (js/app.js).
  const confirmationCompte = /^(signup|email_change|email)$/.test(p.get('type') || q.get('type') || '');
  const lien = !parInvitation && !confirmationCompte && (p.get('access_token') || p.get('error_code') || /^(invite|recovery)$/.test(p.get('type') || '') || q.get('code') || q.get('error_code'))
    ? { type: p.get('type') || q.get('type') || '', erreur: p.get('error_code') || p.get('error') || q.get('error_code') || q.get('error') || null } : null;

  // Vrai tant que l'écran du mot de passe doit rester affiché (adresse encore
  // pleine de jetons, ou vidée par la bibliothèque).
  function actif(hash) {
    if (!lien || lien.fini) return false;
    if (!hash || /access_token=|error_code=|type=/.test(hash)) return true;
    lien.fini = true; return false;
  }

  const titre = () => (lien && lien.type === 'invite' ? 'Bienvenue dans l\'équipe' : 'Choisir mon mot de passe');

  function vue() {
    if (lien && lien.erreur) {
      return `${entete('Lien expiré', 'accueil')}
        <div class="pad pile"><p class="vide">Ce lien n'est plus valable (il a expiré ou a déjà servi).</p>
          <a class="btn" href="#motdepasse-oubli">Recevoir un nouveau lien</a></div>`;
    }
    if (S.mdpCompte === undefined) {
      S.mdpCompte = null;
      Promise.resolve(D.sessionCompte ? D.sessionCompte() : null).then((c) => { S.mdpCompte = c || false; rendre(false); })
        .catch(() => { S.mdpCompte = false; rendre(false); });
      return `${entete(titre(), 'accueil')}<p class="vide">Connexion…</p>`;
    }
    if (S.mdpCompte === null) return `${entete(titre(), 'accueil')}<p class="vide">Connexion…</p>`;
    if (S.mdpFait) {
      const evs = S.mdpEvs || [];
      return `${entete('Mot de passe enregistré', 'accueil')}
        <div class="pad pile">
          <div class="info"><span>C'est fait. Vous pourrez vous connecter avec <b>${esc(S.mdpCompte.email)}</b> et ce mot de passe, sur n'importe quel téléphone.</span></div>
          ${evs.length ? `<b>Vos événements</b>${evs.map((e) => `<a class="carte lien-carte" href="#event/${encodeURIComponent(e.slug)}/organisateur"><b>${esc(e.titre)}</b><span>${esc(e.organisation)}</span></a>`).join('')}`
            : '<p class="note" style="margin:0">Vos inscriptions et vos billets sont dans votre profil.</p>'}
          <a class="btn" href="#profil">Aller à mon profil</a>
        </div>`;
    }
    if (!S.mdpCompte) {
      return `${entete(titre(), 'accueil')}
        <div class="pad pile"><p class="vide">Ce lien n'est plus valable, ou vous n'êtes pas connecté sur ce téléphone.</p>
          <a class="btn" href="#motdepasse-oubli">Recevoir un nouveau lien</a></div>`;
    }
    return `${entete(titre(), 'accueil')}
      <div class="pad pile">
        <p class="note" style="margin:0">Compte : <b>${esc(S.mdpCompte.email)}</b>. Choisissez le mot de passe que vous utiliserez pour vous connecter (au moins 12 caractères, avec lettres et chiffres).</p>
        <form data-form="mdp-definir" class="carte" novalidate>
          <label class="champ">Nouveau mot de passe<input name="mdp" type="password" required minlength="12" autocomplete="new-password"></label>
          <label class="champ">Confirmer le mot de passe<input name="mdp2" type="password" required minlength="12" autocomplete="new-password"></label>
          <p class="erreur" role="alert"></p>
          <button class="btn" type="submit">Enregistrer mon mot de passe</button>
        </form>
      </div>`;
  }

  function vueOubli() {
    if (S.mdpLienEnvoye) {
      return `${entete('Mot de passe oublié', 'accueil')}
        <div class="pad pile"><div class="info"><span>Si un compte existe pour <b>${esc(S.mdpLienEnvoye)}</b>, un e-mail vient d'être envoyé. Ouvrez le lien sur le téléphone que vous utiliserez.</span></div>
          <a class="btn contour" href="#accueil">Retour à l'accueil</a></div>`;
    }
    return `${entete('Mot de passe oublié', 'accueil')}
      <div class="pad pile">
        <p class="note" style="margin:0">Réservé à l'équipe et aux organisateurs d'événements. Vous recevrez un lien pour choisir un nouveau mot de passe.</p>
        <form data-form="mdp-oubli" class="carte" novalidate>
          <label class="champ">Adresse e-mail<input name="email" type="email" required autocomplete="username"></label>
          <p class="erreur" role="alert"></p>
          <button class="btn" type="submit">Recevoir le lien</button>
        </form>
      </div>`;
  }

  async function soumettre(type, f, v, echec) {
    if (type === 'mdp-oubli') {
      const email = String(v.email || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { echec("L'adresse e-mail n'est pas valide."); return; }
      await D.envoyerLienMotDePasse(email); S.mdpLienEnvoye = email; rendre(false); return;
    }
    if (type === 'mdp-definir') {
      if (!/^(?=.*[A-Za-z])(?=.*\d)[\s\S]{12,72}$/.test(String(v.mdp))) { echec('Au moins 12 caractères, avec lettres et chiffres.'); return; }
      if (v.mdp !== v.mdp2) { echec('Les deux mots de passe ne sont pas identiques.'); return; }
      await D.definirMotDePasse(v.mdp);
      S.mdpFait = true;
      try { S.mdpEvs = D.mesEvenementsOrganisateur ? await D.mesEvenementsOrganisateur() : []; } catch (e) { S.mdpEvs = []; }
      if (lien) lien.fini = true;
      // Adresse propre (sans jetons) et qui reste sur la confirmation
      history.replaceState(null, '', location.pathname + location.search + '#motdepasse');
      rendre(false);
    }
  }

  // Lien discret à placer sous les formulaires de connexion
  const lienOubli = '<a class="lien-equipe" href="#motdepasse-oubli">Mot de passe oublié ?</a>';

  return { vue, vueOubli, soumettre, actif, lienOubli };
};
