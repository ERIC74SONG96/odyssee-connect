/*
 * Odyssée Event-Connect · rejoindre l'équipe d'un événement par lien d'invitation
 *
 * Le super-admin envoie un lien « …/?invitation=<jeton> » (WhatsApp, e-mail…).
 * La personne l'ouvre, crée son compte (e-mail + mot de passe), confirme son
 * adresse grâce à l'e-mail envoyé par Supabase, et revient ici : le rôle lui
 * est alors attribué. Si elle a déjà un compte, elle se connecte simplement.
 * Toutes les règles (validité, usage unique, adresse confirmée, adresse
 * réservée) sont vérifiées par la base (migration 027).
 */
window.ODC_REJOINDRE = function (x) {
  const { S, D, esc, entete, rendre, I, route } = x;
  const CLE = 'odc_invitation';
  const ROLES = { owner: 'responsable', admin: 'administrateur', scanner: "chargé(e) de l'accueil des invités", lecteur: 'lecteur (consultation)' };
  const RAISONS = { invalide: "Ce lien d'invitation n'est pas valable. Vérifiez qu'il est complet ou demandez-en un nouveau.",
    expiree: 'Ce lien a expiré. Demandez un nouveau lien à L\'Odyssée.', utilisee: 'Ce lien a déjà été utilisé.', annulee: 'Cette invitation a été annulée.',
    reseau: "Impossible de vérifier l'invitation pour le moment : vérifiez votre connexion internet, puis réessayez. Le lien reste valable." };

  const lireJeton = () => { try { return sessionStorage.getItem(CLE); } catch (e) { return null; } };
  const oublier = () => { try { sessionStorage.removeItem(CLE); } catch (e) { /* stockage indisponible */ } };

  function etat() {
    const jeton = lireJeton();
    if (!S.rej || (jeton && S.rej.jeton !== jeton)) S.rej = { jeton, apercu: undefined, compte: undefined, mode: 'creer', envoye: null, fait: null, erreur: null };
    return S.rej;
  }

  async function charger(r) {
    try {
      r.apercu = r.jeton ? await D.apercuInvitation(r.jeton) : { valide: false, raison: 'invalide' };
      const s = await D.sessionCompte();            // revient de l'e-mail de confirmation : session ouverte ici
      r.compte = s ? s.email : null;
      if (r.compte && r.apercu.valide) await accepter(r);
    } catch (err) {
      // Une coupure réseau n'est pas un lien invalide : on le dit, et on propose de réessayer.
      r.apercu = r.apercu || { valide: false, raison: 'reseau' }; r.erreur = err.message;
    }
    if (route() === 'rejoindre') rendre(false);
  }

  async function accepter(r) {
    try {
      r.fait = await D.accepterInvitation(r.jeton); r.erreur = null; oublier();
      history.replaceState(null, '', location.pathname + '#rejoindre');   // adresse propre, l'écran de bienvenue reste affiché
    }
    catch (err) { r.erreur = err.message; r.mauvaisCompte = /autre adresse e-mail/i.test(err.message || ''); }
  }

  function vue() {
    const r = etat();
    if (r.apercu === undefined) { charger(r); return `${entete("Rejoindre l'équipe", 'accueil')}<p class="vide">Chargement…</p>`; }
    const a = r.apercu;
    if (r.fait) {
      const f = r.fait;
      return `${entete("Bienvenue dans l'équipe", 'accueil')}
        <div class="pad pile">
          <div class="info">${I.ok}<span>Votre compte ${esc(r.compte || '')} fait désormais partie de l'équipe de <b>${esc(f.organisation || '')}</b> comme <b>${esc(ROLES[f.role] || f.role)}</b>.</span></div>
          ${f.slug ? `<a class="btn j" href="#event/${encodeURIComponent(f.slug)}/organisateur">Ouvrir mon espace organisateur</a>
            ${f.role === 'scanner' || f.role === 'owner' || f.role === 'admin' ? `<a class="btn contour" href="#event/${encodeURIComponent(f.slug)}/pointage">Accueil des invités (scan)</a>` : ''}` : ''}
          ${!f.slug && (f.role === 'owner' || f.role === 'admin') ? '<a class="btn j" href="#creer">Créer mon premier événement</a>' : ''}
          ${f.role === 'owner' || f.role === 'admin' ? `<a class="btn contour" href="https://odyris.odyssee-env.com/" target="_blank" rel="noopener">Gérer mon organisation dans Odyris</a>` : ''}
          <span class="note">Pour revenir plus tard : ouvrez l'événement dans l'appli, puis « Espace organisateur », et connectez-vous avec cet e-mail et votre mot de passe.</span>
        </div>`;
    }
    if (!a.valide) return `${entete("Rejoindre l'équipe", 'accueil')}<div class="pad pile"><div class="info j">${I.info}<span>${esc(RAISONS[a.raison] || RAISONS.invalide)}</span></div>${a.raison === 'reseau' ? '<button class="btn" data-action="rej-reessayer">Réessayer</button>' : ''}</div>`;
    const titre = a.evenement && a.evenement.titre;
    const intro = `<div class="carte pile" style="gap:6px"><b>Vous avez reçu une invitation à rejoindre l'équipe</b>
        <span>${esc(a.organisation || '')}${titre ? ` · ${esc(titre)}` : ''}</span>
        <span class="note">Rôle : ${esc(ROLES[a.role] || a.role)}${a.email_reserve ? ' · invitation réservée à une adresse e-mail précise' : ''}</span></div>`;
    if (r.compte) return `${entete("Rejoindre l'équipe", 'accueil')}<div class="pad pile">${intro}
        ${r.mauvaisCompte
          // Compte connecté ≠ adresse réservée : « Accepter » ne peut pas marcher, on met en avant le changement de compte.
          ? `<div class="info j">${I.info}<span>Cette invitation est réservée à une autre adresse que <b>${esc(r.compte)}</b>. Déconnectez-vous, puis créez le compte (ou connectez-vous) avec l'adresse invitée.</span></div>
        <button class="btn j" type="button" data-action="deconnexion-equipe">Utiliser un autre compte</button></div>`
          : `${r.erreur ? `<div class="info j">${I.info}<span>${esc(r.erreur)}</span></div>` : ''}
        <button class="btn j" type="button" data-action="rej-accepter">Accepter avec ${esc(r.compte)}</button>
        <button class="lien" type="button" data-action="deconnexion-equipe">Utiliser un autre compte</button></div>`}`;
    if (r.envoye) return `${entete("Rejoindre l'équipe", 'accueil')}<div class="pad pile">${intro}
        ${r.envoyeExistant
          // Compte déjà créé auparavant mais jamais confirmé : on renvoie l'e-mail ; le mot de passe reste le premier choisi.
          ? `<div class="info">${I.ok}<span>Un compte existait déjà avec <b>${esc(r.envoye)}</b>, sans confirmation. Nous vous avons renvoyé l'e-mail de confirmation : cliquez sur son lien, vous reviendrez ici et votre accès sera activé.</span></div>
        <div class="info j">${I.info}<span>Votre mot de passe reste celui choisi la première fois. Si vous l'avez oublié, utilisez « Mot de passe oublié » après la confirmation.</span></div>`
          : `<div class="info">${I.ok}<span>Compte créé. Ouvrez l'e-mail envoyé à <b>${esc(r.envoye)}</b> et cliquez sur le lien de confirmation : vous reviendrez ici et votre accès sera activé.</span></div>`}
        <span class="note">Pas d'e-mail après quelques minutes ? Regardez dans les courriers indésirables.</span></div>`;
    const creer = r.mode !== 'connexion';
    return `${entete("Rejoindre l'équipe", 'accueil')}
      <div class="pad pile">${intro}
        <form data-form="${creer ? 'rej-creer' : 'rej-connexion'}" class="carte" novalidate>
          <b>${creer ? 'Créer mon compte' : 'Me connecter'}</b>
          <label class="champ">E-mail<input name="email" type="email" required autocomplete="username" maxlength="254"></label>
          <label class="champ">Mot de passe${creer ? ' <small>12 caractères, avec lettres et chiffres</small>' : ''}<input name="mdp" type="password" required minlength="${creer ? 8 : 1}" maxlength="72" autocomplete="${creer ? 'new-password' : 'current-password'}"></label>
          ${creer ? '<label class="champ">Confirmer le mot de passe<input name="mdp2" type="password" required maxlength="72" autocomplete="new-password"></label>' : ''}
          <p class="erreur" role="alert">${r.erreur ? esc(r.erreur) : ''}</p>
          <button class="btn j" type="submit">${creer ? 'Créer mon compte' : 'Se connecter et rejoindre'}</button>
        </form>
        <button class="lien" type="button" data-action="rej-mode">${creer ? "J'ai déjà un compte : me connecter" : 'Je n\'ai pas encore de compte : le créer'}</button>
      </div>`;
  }

  function clic(a) {
    const r = S.rej; if (!r) return false;
    if (a === 'rej-mode') { r.mode = r.mode === 'connexion' ? 'creer' : 'connexion'; r.erreur = null; rendre(false); return true; }
    if (a === 'rej-accepter') { accepter(r).then(() => rendre(false)); return true; }
    if (a === 'rej-reessayer') { r.apercu = undefined; r.erreur = null; rendre(false); return true; }
    return false;
  }

  async function soumettre(type, f, v, echec) {
    const r = S.rej; if (!r) return false;
    const email = String(v.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return echec("L'adresse e-mail n'est pas valide."), true;
    if (type === 'rej-creer') {
      if (!/^(?=.*[A-Za-z])(?=.*\d)[\s\S]{12,72}$/.test(String(v.mdp))) return echec('Mot de passe : 12 caractères minimum, avec lettres et chiffres.'), true;
      if (v.mdp !== v.mdp2) return echec('Les deux mots de passe sont différents.'), true;
      let res;
      try { res = await D.creerCompteInvite(email, v.mdp, r.jeton); }
      catch (err) {
        if (err.code === 'existe') { r.mode = 'connexion'; r.erreur = err.message; rendre(false); return true; }   // compte confirmé : se connecter
        throw err;
      }
      if (res.session) { r.compte = email; await accepter(r); } else { r.envoye = email; r.envoyeExistant = !!res.renvoye; }
      rendre(false); return true;
    }
    if (type === 'rej-connexion') {
      await D.connexionCompte(email, v.mdp);
      r.compte = email; await accepter(r); rendre(false); return true;
    }
    return false;
  }

  return { vue, clic, soumettre };
};
