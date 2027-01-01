/*
 * Odyssée Event-Connect · accès aux données
 * Deux moteurs avec les mêmes fonctions :
 *  - Supabase (production) quand config.supabaseUrl est rempli ;
 *  - Démonstration (navigateur) sinon.
 */
(function () {
  const C = window.ODC_CONFIG; // absent si js/config.js n'a pas pu être chargé
  // Lien d'invitation d'équipe « ?invitation=<jeton> » : gardé pour la durée de l'onglet (il survit au
  // retour de l'e-mail de confirmation), puis retiré de l'adresse.
  try {
    const q = new URLSearchParams(location.search); const inv = q.get('invitation');
    if (inv && /^[0-9a-f]{64}$/.test(inv)) sessionStorage.setItem('odc_invitation', inv);
    if (q.has('invitation')) {   // le jeton ne reste pas dans l'adresse (historique, captures d'écran) ; ?code= (PKCE) et #… sont gardés
      q.delete('invitation'); const r = q.toString();
      history.replaceState(null, '', location.pathname + (r ? '?' + r : '') + location.hash);
    }
    window.ODC_INVITATION = sessionStorage.getItem('odc_invitation') || null;
  } catch (e) { window.ODC_INVITATION = null; }
  const chiffres = (t) => String(t || '').replace(/\D/g, '');
  // Fin de validité des billets QR, identique à _fin_billets (migration 025) : instant (ms) du lendemain du dernier jour à 06:00 à Bruxelles, heure d'été comprise (Intl), ou null.
  function finBillets(e) {
    if (e.fin_billets) { const t = new Date(e.fin_billets).getTime(); return isNaN(t) ? null : t; }
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(e.date_fin || e.date_debut || '')); if (!m) return null;
    const visee = Date.UTC(+m[1], +m[2] - 1, +m[3] + 1, 6, 0, 0); // 06:00 « locale » du lendemain, écrite en UTC
    const decalage = (t) => { // écart Bruxelles − UTC à l'instant t
      const p = {}; new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Brussels', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
        .formatToParts(new Date(t)).forEach((x) => { p[x.type] = x.value; });
      return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - t;
    };
    let t = visee - decalage(visee); t = visee - decalage(t);
    return t;
  }
  const finBilletsDemo = (e) => { const t = e ? finBillets(e) : null; return t !== null && Date.now() >= t; };
  const telValide = (t) => { const n = chiffres(t).length; return n >= 8 && n <= 15; };

  // Fuseau horaire du navigateur (« Europe/Brussels », « Africa/Douala »…) ; le serveur le revérifie.
  const fuseauLocal = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Brussels'; } catch (e) { return 'Europe/Brussels'; } };
  // Même règle que la base (052) : groupe chat.whatsapp.com, chaîne whatsapp.com/channel ou wa.me
  const RX_WA = /^https:\/\/(chat\.whatsapp\.com\/[A-Za-z0-9]{10,40}|(www\.)?whatsapp\.com\/channel\/[A-Za-z0-9]{10,40}|wa\.me\/[0-9]{6,15})\/?$/;
  function erreur(message) { const e = new Error(message); e.utilisateur = true; return e; }

  // ------------------------------------------------------------------
  // Moteur Supabase
  // ------------------------------------------------------------------
  function moteurSupabase() {
    window.ODC_HASH_INITIAL = location.hash;   // lien d'invitation / de mot de passe (lu par js/motdepasse.js)
    const sb = window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true }
    });
    async function rpc(nom, args) {
      const { data, error } = await sb.rpc(nom, args);
      if (error) {
        // « permission denied » sans session = session fermée ou expirée ; avec session = vrai refus de droits.
        if (/permission denied for function/i.test(error.message || '')) {
          const { data: ses } = await sb.auth.getSession().catch(() => ({ data: null }));
          if (!(ses && ses.session)) throw erreur('Votre session a expiré : déconnectez-vous puis reconnectez-vous.');
        }
        throw erreur(nettoie(error.message));
      }
      return data;
    }
    function nettoie(m) {
      if (!m) return 'Une erreur est survenue. Réessayez.';
      if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Connexion impossible. Vérifiez votre réseau et réessayez.';
      // Appel parti sans session valide (session fermée ailleurs ou expirée) : on le dit clairement.
      if (/JWT expired|invalid JWT/i.test(m)) return 'Votre session a expiré : déconnectez-vous puis reconnectez-vous.';
      return m.replace(/^.*?ERROR:\s*/, '');
    }
    // Double authentification « fraîche » (step-up) avant d'ajouter ou de retirer un membre d'équipe.
    async function D_verifier(ancien) {
      const { data } = await sb.auth.getSession(); const email = data && data.session && data.session.user.email;
      if (!email || !ancien) throw erreur('Saisissez votre mot de passe actuel.');
      const { error } = await sb.auth.signInWithPassword({ email, password: ancien });
      if (error) throw erreur(/rate|seconds|many/i.test(error.message) ? 'Trop de tentatives : réessayez dans quelques minutes.' : 'Mot de passe actuel incorrect.');
    }
    async function confirmerMfa(code) {
      const c = String(code || '').replace(/\s/g, ''); if (!c) return;
      if (!/^\d{6}$/.test(c)) throw erreur('Le code de double authentification a 6 chiffres.');
      const { data: f } = await sb.auth.mfa.listFactors();
      const totp = ((f && f.totp) || []).find((x) => x.status === 'verified');
      if (!totp) throw erreur("Cette action exige la double authentification : activez-la (elle vous sera proposée).");
      const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: totp.id, code: c });
      if (error) throw erreur('Code de double authentification incorrect ou expiré.');
    }
    async function toutLire(table) {
      const lignes = []; const pas = 1000;
      for (let debut = 0; ; debut += pas) {
        const { data, error } = await sb.from(table).select('*').order('created_at', { ascending: false }).range(debut, debut + pas - 1);
        if (error) throw erreur(nettoie(error.message));
        lignes.push(...data);
        if (data.length < pas) break;
      }
      return lignes;
    }
    return {
      mode: 'production',
      etatPublic: () => rpc('etat_public'),
      creerInscription: async (f) => (await rpc('creer_inscription', { p: f }))[0],
      consulter: async (ref, tel) => (await rpc('consulter_inscription', { p_reference: ref, p_telephone: tel }))[0] || null,
      declarerPaiement: (ref, tel, op, tx) => rpc('declarer_paiement', { p_reference: ref, p_telephone: tel, p_operateur: op, p_transaction: tx }),
      creerDon: async (f) => (await rpc('creer_don', { p: f }))[0],
      declarerDon: (ref, tel, op, tx) => rpc('declarer_don', { p_reference: ref, p_telephone: tel, p_operateur: op, p_transaction: tx }),
      creerCommande: (f) => rpc('creer_commande', { p: f }),
      // Compte personnel du public (045) : e-mail + mot de passe, billets et courses sur tout appareil.
      compteCreer: async (email, mdp) => {
        const { data, error } = await sb.auth.signUp({ email: String(email || '').trim(), password: mdp, options: { emailRedirectTo: location.origin + location.pathname } });
        if (error) throw erreur(/registered|exists/i.test(error.message) ? 'Un compte existe déjà avec cette adresse : connectez-vous.'
          : /weak|short|least|password/i.test(error.message) ? 'Mot de passe trop faible : au moins 12 caractères, avec lettres et chiffres.'
          : /disabled|not allowed/i.test(error.message) ? 'La création de comptes n’est pas encore ouverte. Réessayez bientôt.'
          : /rate|seconds/i.test(error.message) ? 'Trop de tentatives : réessayez dans quelques minutes.' : 'Création du compte impossible. Réessayez.');
        return { session: !!(data && data.session) };
      },
      compteConnexion: async (email, mdp) => {
        const { error } = await sb.auth.signInWithPassword({ email: String(email || '').trim(), password: mdp });
        if (error) throw erreur(/confirm/i.test(error.message) ? 'Confirmez d’abord votre adresse : ouvrez le lien reçu par e-mail.' : 'Adresse ou mot de passe incorrect.');
      },
      monCompte: async () => { const { data } = await sb.auth.getSession(); if (!data || !data.session) return null; return rpc('mon_compte'); },
      renvoyerConfirmation: async (email) => {
        const { error } = await sb.auth.resend({ type: 'signup', email: String(email || '').trim(), options: { emailRedirectTo: location.origin + location.pathname } });
        if (error) throw erreur(/rate|seconds/i.test(error.message) ? 'Patientez une minute avant de renvoyer l’e-mail.' : 'Envoi impossible pour le moment. Réessayez.');
      },
      // Changer le mot de passe ou l'adresse : le mot de passe ACTUEL est vérifié d'abord (D_verifier).
      changerMotDePasse: async (mdp, ancien) => {
        await D_verifier(ancien);
        const { error } = await sb.auth.updateUser({ password: mdp });
        if (error) throw erreur(/different|same/i.test(error.message) ? 'Choisissez un mot de passe différent de l’actuel.'
          : /reauth|recent/i.test(error.message) ? 'Pour votre sécurité, déconnectez-vous puis reconnectez-vous avant de changer le mot de passe.'
          : /weak|short|least/i.test(error.message) ? 'Mot de passe trop faible : au moins 12 caractères, avec lettres et chiffres.' : 'Changement impossible pour le moment. Réessayez.');
      },
      changerEmail: async (email, ancien) => {
        await D_verifier(ancien);
        const { error } = await sb.auth.updateUser({ email }, { emailRedirectTo: location.origin + location.pathname });
        if (error) throw erreur(/registered|exists|already/i.test(error.message) ? 'Cette adresse est déjà utilisée par un autre compte.'
          : /rate|seconds/i.test(error.message) ? 'Trop de demandes : réessayez dans quelques minutes.' : 'Changement impossible pour le moment. Réessayez.');
      },
      enregistrerMonProfil: (p) => rpc('enregistrer_mon_profil', { p }),
      mesBillets: () => rpc('mes_billets'),
      mesCourses: () => rpc('mes_courses'),
      rattacherBillets: (l) => rpc('rattacher_billets', { p: l }),
      rattacherMesCourses: () => rpc('rattacher_mes_courses'),
      supprimerMonCompte: async () => { await rpc('supprimer_mon_compte'); await sb.auth.signOut(); },
      compteDeconnexion: () => sb.auth.signOut({ scope: 'local' }),
      surSession: (cb) => { sb.auth.onAuthStateChange((ev, s) => { if (/INITIAL_SESSION|SIGNED_IN|SIGNED_OUT|USER_UPDATED/.test(ev)) { const uid = s && s.user ? s.user.id : null; setTimeout(() => cb(ev, uid), 0); } }); },
      // Équipe
      connexion: async (email, mdp) => {
        const { error } = await sb.auth.signInWithPassword({ email, password: mdp });
        if (error) throw erreur('Adresse ou mot de passe incorrect.');
        if (!(await rpc('est_staff'))) { await sb.auth.signOut({ scope: 'local' }); throw erreur("Ce compte n'est pas autorisé dans l'espace organisateurs."); }
      },
      deconnexion: () => sb.auth.signOut({ scope: 'local' }),
      // Adresse du compte d'équipe connecté sur cet appareil (session Supabase), sinon null.
      compteConnecte: async () => { const { data } = await sb.auth.getSession(); return data && data.session ? (data.session.user.email || 'compte de l’équipe') : null; },
      // Connexion d'un responsable d'organisation (sans exiger le statut d'équipe Odyssée ; la base vérifie les droits ensuite).
      connexionCompte: async (email, mdp) => {
        const { error } = await sb.auth.signInWithPassword({ email, password: mdp });
        if (error) throw erreur('Adresse ou mot de passe incorrect.');
      },
      mesOrganisations: async () => (await rpc('mes_organisations')) || [],
      // Équipe d'un événement (super-admin). Le compte (e-mail + mot de passe) est créé par la
      // fonction serveur organisation-creer-acces : la clé de service ne quitte jamais le serveur.
      equipeEvenement: (evenement) => rpc('equipe_evenement', { p_evenement: evenement }),
      orgEquipe: (evenement) => rpc('org_equipe', { p_evenement: evenement }),
      orgEquipeAdmin: (organisation) => rpc('odyris_org_equipe', { p_org: organisation }),
      // Double authentification activable depuis l'appli (plus seulement dans Odyris). Une fois activée et
      // confirmée, le serveur l'accepte 15 minutes : le code n'est redemandé qu'après ce délai.
      etatMfa: async () => {
        const { data: f } = await sb.auth.mfa.listFactors();
        return { actif: ((f && f.totp) || []).some((x) => x.status === 'verified') };
      },
      activerMfaDebut: async () => {
        const { data: f } = await sb.auth.mfa.listFactors();
        // Un essai précédent non terminé bloquerait l'inscription : on l'efface (jamais un facteur vérifié).
        for (const x of ((f && f.all) || []).filter((y) => y.factor_type === 'totp' && y.status !== 'verified')) {
          try { await sb.auth.mfa.unenroll({ factorId: x.id }); } catch (e) { /* sans effet */ }
        }
        const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Odyssée ' + Date.now() });
        if (error || !data) throw erreur('Activation impossible pour le moment : ' + nettoie(error && error.message));
        return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret, uri: /^otpauth:\/\//.test(data.totp.uri || '') ? data.totp.uri : null };
      },
      activerMfaFin: async (id, code) => {
        const c = String(code || '').replace(/\s/g, '');
        if (!/^\d{6}$/.test(c)) throw erreur('Le code a 6 chiffres.');
        const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: id, code: c });
        if (error) throw erreur("Code incorrect : vérifiez que l'heure du téléphone est à jour, puis réessayez avec le code suivant.");
      },
      orgAnnulerInvitation: async (organisation, id, code) => { if (code) await confirmerMfa(code); return rpc('odyris_org_annuler_invitation', { p_org: organisation, p_id: id }); },
      orgIdParSlug: async (slug) => {
        const c = await rpc('odyris_org_contexte');
        const o = ((c && c.organisations) || []).find((x) => x.slug === slug);
        return o ? o.id : null;
      },
      orgInviter: async (organisation, role, email, code) => { if (code) await confirmerMfa(code); return rpc('odyris_org_inviter', { p_org: organisation, p_role: role, p_email: email || null }); },
      retirerEquipe: (evenement, user) => rpc('retirer_equipe_evenement', { p_evenement: evenement, p_user: user }),
      confirmerMfa: (code) => confirmerMfa(code),
      // Invitations d'équipe par lien (migration 027)
      creerInvitation: async (evenement, role, email, code) => { await confirmerMfa(code); return rpc('creer_invitation_equipe', { p_evenement: evenement, p_role: role, p_email: email || null, p_jours: 7 }); },
      annulerInvitation: async (id, code) => { await confirmerMfa(code); return rpc('annuler_invitation_equipe', { p_id: id }); },
      apercuInvitation: (jeton) => rpc('apercu_invitation_equipe', { p_jeton: jeton }),
      accepterInvitation: (jeton) => rpc('accepter_invitation_equipe', { p_jeton: jeton }),
      // Les inscriptions publiques sont fermées : le compte est créé par la fonction serveur
      // invitation-creer-compte, qui exige un lien d'invitation valide puis envoie l'e-mail de confirmation.
      creerCompteInvite: async (email, mdp, jeton) => {
        const { data, error } = await sb.functions.invoke('invitation-creer-compte', { body: { jeton, email, password: mdp } });
        if (error) throw erreur('Service indisponible : réessayez dans un instant.');
        if (!data || data.ok !== true) { const e = erreur((data && data.error) || 'Création du compte impossible'); e.code = data && data.code; throw e; }
        return { session: false, renvoye: !!data.renvoye };
      },
      creerAccesEquipe: async (p, code) => {
        if (code) await confirmerMfa(code);
        const { data, error } = await sb.functions.invoke('organisation-creer-acces', { body: p });
        if (error) throw erreur('Service indisponible : réessayez dans un instant.');
        if (!data || data.ok !== true) throw erreur((data && data.error) || 'Ajout impossible');
        return data;
      },
      orgCreerEvenement: (org, p) => rpc('org_creer_evenement', { p_org: org, p }),
      orgVisio: (evenement) => rpc('org_visio', { p_evenement: evenement }),
      orgModifierVisio: (evenement, lien) => rpc('org_modifier_visio', { p_evenement: evenement, p_lien: lien || null }),
      lienVisio: (evenement, jeton) => rpc('lien_visio_participant', { p_evenement: evenement, p_jeton: jeton }),
      // Mot de passe : invitation (premier mot de passe) et « mot de passe oublié »
      // Session issue d'un lien d'e-mail (invitation / mot de passe oublié). getSession() attend la
      // fin de l'initialisation de supabase-js (qui lit le #access_token) ; sinon on attend
      // l'événement SIGNED_IN / PASSWORD_RECOVERY (4 s max). Lien au format PKCE (?code=) : échange explicite.
      sessionCompte: async () => {
        const code = new URLSearchParams(location.search).get('code');
        if (code) {
          const { error } = await sb.auth.exchangeCodeForSession(code);
          history.replaceState(null, '', location.pathname + location.hash);
          if (error) return null;
        }
        let { data } = await sb.auth.getSession();
        if (!data.session && /access_token=/.test(window.ODC_HASH_INITIAL || '')) {
          await new Promise((ok) => {
            const t = setTimeout(ok, 4000);
            const { data: abo } = sb.auth.onAuthStateChange((ev, s) => { if (s && /SIGNED_IN|PASSWORD_RECOVERY|INITIAL_SESSION/.test(ev)) { clearTimeout(t); abo.subscription.unsubscribe(); ok(); } });
          });
          ({ data } = await sb.auth.getSession());
        }
        return data.session ? { email: data.session.user.email } : null;
      },
      definirMotDePasse: async (mdp) => {
        const { error } = await sb.auth.updateUser({ password: mdp });
        if (error) throw erreur(/weak|short|least/i.test(error.message) ? 'Mot de passe trop faible : au moins 12 caractères, avec lettres et chiffres.' : /same/i.test(error.message) ? 'Choisissez un mot de passe différent de l\'ancien.' : 'Le lien a expiré. Demandez un nouveau lien.');
      },
      envoyerLienMotDePasse: async (email) => {
        const { error } = await sb.auth.resetPasswordForEmail(String(email || '').trim(), { redirectTo: location.origin + location.pathname });
        if (error && !/rate|seconds/i.test(error.message)) throw erreur("L'envoi a échoué. Réessayez dans quelques minutes.");
        if (error) throw erreur('Patientez une minute avant de demander un nouveau lien.');
      },
      session: async () => { const { data } = await sb.auth.getSession(); if (!data.session) return false; try { return await rpc('est_staff'); } catch (e) { return false; } },
      inscriptions: () => toutLire('inscriptions'),
      dons: () => toutLire('dons'),
      commandes: () => toutLire('commandes'),
      // Code de double authentification présenté à la demande (actions sensibles, migration 037).
      confirmerMfa: (code) => confirmerMfa(code),
      validerPaiement: (id) => rpc('valider_paiement', { p_id: id }),
      refuserPaiement: (id, motif) => rpc('refuser_paiement', { p_id: id, p_motif: motif }),
      anonymiserInscriptions: () => rpc('anonymiser_inscriptions', {}),
      reglerInscriptions: (ouvertes, quota, message) => rpc('regler_inscriptions', { p_ouvertes: ouvertes, p_quota: quota, p_message: message || null }),
      reglerDelaiPaiement: (heures) => rpc('regler_delai_paiement', { p_heures: heures }),
      annulerInscription: (id) => rpc('annuler_inscription', { p_id: id }),
      retrait: (id, oui) => rpc('marquer_retrait', { p_id: id, p_retire: oui }),
      validerDon: (id) => rpc('valider_don', { p_id: id }),
      annulerDon: (id) => rpc('annuler_don', { p_id: id }),
      majCommande: (id, statut) => rpc('maj_commande', { p_id: id, p_statut: statut }),
      majFonds: (collecte, donateurs) => rpc('maj_fonds', { p_collecte: collecte, p_donateurs: donateurs }),
      creerBenevole: (f) => rpc('creer_benevole', { p: f }),
      annonces: async () => (await rpc('annonces_publiques')) || [],
      resultats: async (q) => (await rpc('resultats_publics', { p_q: q || '' })) || [],
      benevoles: () => toutLire('benevoles'),
      majBenevole: (id, statut) => rpc('maj_benevole', { p_id: id, p_statut: statut }),
      publierAnnonce: (titre, texte) => rpc('publier_annonce', { p_titre: titre, p_texte: texte }),
      supprimerAnnonce: (id) => rpc('supprimer_annonce', { p_id: id }),
      importerResultats: (lignes) => rpc('importer_resultats', { p: lignes }),
      viderResultats: () => rpc('vider_resultats'),
      // Plateforme
      evenements: async () => (await rpc('evenements_publics')) || [],
      espace: (slug) => rpc('espace_public', { p_slug: slug, p_code: (window.ODC_CODES_INVITATION || {})[slug] || null }),
      // Événement privé ouvert par son lien d'invitation (060) : null si le code n'est pas (ou plus) valable.
      evenementInvitation: async (code) => { const r = await rpc('evenement_invitation', { p_code: code }); return (Array.isArray(r) ? r[0] : r) || null; },
      declarerContribution: (p) => rpc('declarer_contribution', { p }),
      orgModifierVisibilite: (evenement, vis, nouveau) => rpc('org_modifier_visibilite', { p_evenement: evenement, p_visibilite: vis, p_nouveau_code: !!nouveau }),
      orgModifierDons: (evenement, actifs, devise, instructions, moyens) => rpc('org_modifier_dons', { p_evenement: evenement, p_actifs: !!actifs, p_devise: devise || null, p_instructions: instructions || null, p_moyens: moyens && moyens.length ? moyens : null }),
      orgContributions: (evenement) => rpc('org_contributions', { p_evenement: evenement }),
      orgMarquerContribution: (evenement, id, recue) => rpc('org_marquer_contribution', { p_evenement: evenement, p_id: id, p_recue: !!recue }),
      creerParticipationActivite: (f) => rpc('creer_participation_activite', { p: f }),
      groupes: async () => (await rpc('groupes_publics')) || [],
      contenus: async () => (await rpc('contenus_publics')) || [],
      verifierReponseQuiz: (contenu, question, reponse) => rpc('verifier_reponse_quiz', { p_contenu: contenu, p_question: question, p_reponse: reponse }),
      signalerErreur: (p) => rpc('signaler_erreur', { p }),
      impact: () => rpc('impact_public'),
      creerParticipation: (f) => rpc('creer_participation', { p: f }),
      creerBillet: (f) => rpc('creer_billet', { p: f }),
      // Billet par e-mail (047) : la fonction serveur vérifie la preuve et prend l'adresse de l'inscription.
      envoyerBillet: async (reference, jeton) => {
        try {
          const { data, error } = await sb.functions.invoke('envoyer-billet', { body: { reference, jeton } });
          if (error || !data) return { ok: false, raison: 'indisponible' };
          return data;
        } catch (e) { return { ok: false, raison: 'indisponible' }; }
      },
      pointerBillet: (code, evenement, tel4) => rpc('pointer_billet', { p_code: code, p_evenement: evenement, p_tel4: tel4 || null }),
      pointageResume: (evenement) => rpc('pointage_resume', { p_evenement: evenement }),
      accueilDirect: (evenement, depuis) => rpc('accueil_direct', { p_evenement: evenement, p_depuis: depuis || null }),
      connecte: async () => { const { data } = await sb.auth.getSession(); return !!data.session; },
      // Équipe d'un événement (membre d'une organisation, pas forcément « staff »)
      connexionEquipe: async (email, mdp, evenement) => {
        const { error } = await sb.auth.signInWithPassword({ email, password: mdp });
        if (error) throw erreur('Adresse ou mot de passe incorrect.');
        let role;
        try { role = await rpc('mon_role_evenement', { p_evenement: evenement }); } catch (e) {
          // Repli tant que la migration 023 n'est pas appliquée : seule l'équipe Odyssée passe (comme avant).
          role = (await rpc('est_staff').catch(() => false)) ? 'staff' : null;
        }
        if (!role) { await sb.auth.signOut({ scope: 'local' }); throw erreur("Ce compte n'a pas accès à cet événement."); }
        return role;
      },
      monRole: async (evenement) => { const { data } = await sb.auth.getSession(); if (!data.session) return null; return rpc('mon_role_evenement', { p_evenement: evenement }); },
      mesEvenementsOrganisateur: () => rpc('mes_evenements_organisateur'),
      orgTableau: (evenement) => rpc('org_tableau', { p_evenement: evenement }),
      // Chiffres agrégés seulement (aucune donnée personnelle) ; jours et heures dans le fuseau de l'organisateur.
      orgStatistiques: (evenement) => rpc('org_statistiques', { p_evenement: evenement, p_fuseau: fuseauLocal() }),
      // Par pages de 1 000 (plafond serveur) : l'espace organisateur demande les pages suivantes au besoin.
      // Plan de salle (062) : version lue → version enregistrée ; « conflit » si un autre appareil a enregistré.
      planSalle: (evenement) => rpc('org_plan_salle', { p_evenement: evenement }),
      enregistrerPlanSalle: (evenement, plan, version) => rpc('org_enregistrer_plan_salle', { p_evenement: evenement, p_plan: plan, p_version: version || 0 }),
      orgMarquerEntree: (evenement, ref, entree) => rpc('org_marquer_entree', { p_evenement: evenement, p_reference: ref, p_entree: !!entree }),
      orgBloquerBillet: (evenement, ref, bloque) => rpc('org_bloquer_billet', { p_evenement: evenement, p_reference: ref, p_bloque: !!bloque }),
      orgInscrits: (evenement, recherche, decalage) => rpc('org_inscrits', { p_evenement: evenement, p_recherche: recherche || null, p_limite: 1000, p_decalage: Math.max(0, decalage || 0) }),
      // Invité ajouté par l'équipe (063) : le prénom suffit, le reste se complète ensuite.
      orgAjouterInvite: (evenement, p) => rpc('org_ajouter_invite', { p_evenement: evenement, p }),
      orgCompleterInvite: (evenement, ref, p) => rpc('org_completer_invite', { p_evenement: evenement, p_reference: ref, p }),
      orgAnnuler: (evenement, ref) => rpc('org_annuler_inscription', { p_evenement: evenement, p_reference: ref }),
      orgRenvoyerBillet: (evenement, ref) => rpc('org_renvoyer_billet', { p_evenement: evenement, p_reference: ref }),
      billetPublic: (ref, jeton) => rpc('billet_public', { p_reference: ref, p_jeton: jeton }),
      orgModifierEspace: (evenement, p) => rpc('org_modifier_espace', { p_evenement: evenement, p }),
      orgModifierEvenement: (evenement, p) => rpc('org_modifier_evenement', { p_evenement: evenement, p }),
      orgModifierLienWhatsapp: (evenement, lien) => rpc('org_modifier_lien_whatsapp', { p_evenement: evenement, p_lien: lien || null }),
      orgModifierRaccourci: (evenement, r) => rpc('org_modifier_raccourci', { p_evenement: evenement, p_raccourci: r || null }),
      orgModifierCategories: (evenement, c) => rpc('org_modifier_categories', { p_evenement: evenement, p_categories: c && c.length ? c : null }),
      orgDupliquerEvenement: (evenement, p) => rpc('org_dupliquer_evenement', { p_evenement: evenement, p }),
      enregistrerActivite: (p) => rpc('enregistrer_activite', { p }),
      supprimerActivite: (id) => rpc('supprimer_activite', { p_id: id }),
      creerCandidature: (f) => rpc('creer_candidature', { p: f }),
      evenementsAdmin: () => toutLire('evenements'),
      organisationsAdmin: () => toutLire('organisations'),
      participations: () => toutLire('participations'),
      candidatures: () => toutLire('candidatures'),
      groupesAdmin: () => toutLire('groupes'),
      contenusAdmin: () => toutLire('contenus'),
      enregistrerEvenement: (p) => rpc('enregistrer_evenement', { p }),
      supprimerEvenement: (id) => rpc('supprimer_evenement', { p_id: id }),
      majParticipation: (id, statut) => rpc('maj_participation', { p_id: id, p_statut: statut }),
      majCandidature: (id, statut) => rpc('maj_candidature', { p_id: id, p_statut: statut }),
      enregistrerGroupe: (p) => rpc('enregistrer_groupe', { p }),
      supprimerGroupe: (id) => rpc('supprimer_groupe', { p_id: id }),
      enregistrerContenu: (p) => rpc('enregistrer_contenu', { p }),
      supprimerContenu: (id) => rpc('supprimer_contenu', { p_id: id }),
      // Carte et fil d'actualité
      points: async () => (await rpc('points_publics')) || [],
      suiviEtat: () => rpc('suivi_etat'),
      partagerPosition: (app, prenom, dossard, lat, lng) => rpc('partager_position', { p_appareil: app, p_prenom: prenom, p_dossard: dossard || null, p_lat: lat, p_lng: lng }),
      arreterPosition: (app) => rpc('arreter_position', { p_appareil: app }),
      positions: async () => (await rpc('positions_publiques')) || [],
      urlPhoto: (chemin) => (/^publications\//.test(chemin) ? `${C.supabaseUrl}/storage/v1/object/public/photos/${chemin}` : chemin),
      creerPublication: async (f, blob) => {
        const chemin = `publications/${crypto.randomUUID()}.jpg`;
        const { error } = await sb.storage.from('photos').upload(chemin, blob, { contentType: 'image/jpeg', upsert: false });
        if (error) throw erreur("La photo n'a pas pu être envoyée. Vérifiez votre connexion.");
        return rpc('creer_publication', { p: { ...f, photo: chemin } });
      },
      fil: async (cat, app) => (await rpc('fil_public', { p_categorie: cat || '', p_appareil: app })) || [],
      commentaires: async (id) => (await rpc('commentaires_publics', { p_publication: id })) || [],
      aimer: (id, app) => rpc('aimer', { p_publication: id, p_appareil: app }),
      commenter: (id, app, auteur, texte) => rpc('commenter', { p_publication: id, p_appareil: app, p_auteur: auteur, p_texte: texte }),
      signaler: (id, app) => rpc('signaler', { p_publication: id, p_appareil: app }),
      publicationsAdmin: async () => (await rpc('publications_admin')) || [],
      modererPublication: (id, statut) => rpc('moderer_publication', { p_id: id, p_statut: statut }),
      masquerCommentaire: (id) => rpc('masquer_commentaire', { p_id: id }),
      reglerSuivi: (actif, heures) => rpc('regler_suivi', { p_actif: actif, p_heures: heures }),
      pointsAdmin: () => toutLire('points_collecte'),
      enregistrerPoint: (p) => rpc('enregistrer_point', { p }),
      supprimerPoint: (id) => rpc('supprimer_point', { p_id: id })
    };
  }

  // ------------------------------------------------------------------
  // Moteur de démonstration (même règles que la base, dans le navigateur)
  // ------------------------------------------------------------------
  // Exemples affichés seulement en démonstration (marqués « Exemple »)
  function exemplesEvenements() {
    const e = (o) => Object.assign({ id: 'ex-' + Math.random().toString(16).slice(2, 10), created_at: new Date().toISOString(), resume: null, description: null,
      date_debut: null, date_fin: null, date_texte: null, lieu: null, ville: null, inscription: 'participation', lien: null, places: null, publie: true,
      slug: null, couleur: null, couleur_accent: null, hero: null, organisation_id: 'org-odyssee', modules: {},
      dechets_kg: 0, recycles_kg: 0, arbres: 0, sensibilises: 0, bilan: null, image: null }, o);
    return [
      e({ rubrique: 'evenement', type: 'course', titre: '10 KM de Yaoundé 2027', resume: 'Course populaire de 3, 5 et 10 km au cœur de Yaoundé : sport, environnement et solidarité.',
          date_debut: '2027-08-21', date_texte: 'Samedi 21 août 2027 (date provisoire)', ville: 'Yaoundé', inscription: 'course20km', slug: '10km-yaounde-2027', lat: 3.8606, lng: 11.5159 }),
      e({ rubrique: 'evenement', type: 'hackathon', titre: 'Brussels Green Hackathon 2027', resume: 'Dix équipes d\'étudiants de toute la Belgique s\'attaquent à un vrai problème environnemental de Bruxelles, du 20 février à la finale du 24 avril 2027 à l\'ULB.',
          date_texte: 'Samedi 24 avril 2027', lieu: 'ULB, Campus du Solbosch', ville: 'Bruxelles', inscription: 'participation', slug: 'brussels-hackathon-2027' }),
      e({ rubrique: 'evenement', type: 'hackathon', titre: 'Yaoundé Green Hackathon', resume: 'Innovation et environnement : des équipes imaginent des solutions pour une ville plus propre et durable.',
          date_debut: '2027-07-03', date_texte: 'Samedi 3 juillet 2027', ville: 'Yaoundé, Cameroun', inscription: 'participation', slug: 'yaounde-green-hackathon-2027', hero: 'images/hero-hackathon-yaounde.webp' }),
      e({ rubrique: 'action', type: 'collecte', titre: 'Exemple : collecte de déchets dans un quartier', resume: 'Une matinée de ramassage et de tri avec les habitants.',
          description: "Action d'exemple pour la démonstration. L'équipe crée les vraies actions dans l'espace organisateurs.", date_debut: '2027-03-13', ville: 'Yaoundé', places: 40, lat: 3.87, lng: 11.523 }),
      e({ rubrique: 'action', type: 'reboisement', titre: 'Exemple : journée de reboisement', resume: 'Planter et suivre de jeunes arbres avec une école.',
          description: "Action d'exemple pour la démonstration.", date_debut: '2027-06-05', ville: 'Yaoundé', places: 60, lat: 3.881, lng: 11.497 }),
      e({ rubrique: 'action', type: 'sensibilisation', titre: "Exemple : sensibilisation à l'école", resume: 'Atelier sur le tri des déchets dans une classe de CM2.',
          description: "Action d'exemple pour la démonstration.", date_debut: '2027-02-10', ville: 'Yaoundé', inscription: 'aucune' })
    ];
  }
  // Espace pilote de démonstration (organisation fictive : aucun nom réel tant
  // qu'aucun accord n'est signé). Montre une « mini-app » avec plusieurs activités.
  // Premier organisateur réel sans site web (accord de l'organisateur, affiche officielle)
  function exempleCmci() {
    // Démonstration seulement : une fois la vraie date passée, l'exemple reste à venir (formulaire et accueil visibles).
    const vraie = '2026-12-31', jour = new Date().toISOString().slice(0, 10) > vraie ? new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10) : vraie;
    return { id: 'ev-cmci-2027', created_at: new Date().toISOString(), rubrique: 'evenement', type: 'soiree', titre: 'Soirée du Nouvel An 2027',
      resume: 'Louanges, adorations et actions de grâce, buffet offert, cadeaux et surprises. Entrée gratuite sur inscription.',
      description: "Au programme : louanges, adorations et actions de grâce ; buffet offert ; cadeaux, ambiance et surprises.\n\nDress code : bleu nuit, bleu ciel, blanc et or.\n\nEntrée gratuite. Inscrivez-vous (vous pouvez inscrire votre famille) : votre pass QR sera scanné à l'arrivée.\n\nContact : +32 466 14 31 24 / +32 485 07 94 39",
      date_debut: jour, date_fin: jour, date_texte: 'Jeudi 31 décembre 2026 · à partir de 20 h', lieu: 'Neerwindenstraat 53, 3400 Landen', ville: 'Landen',
      inscription: 'participation', lien: null, places: null, publie: true, slug: 'cmci-nouvel-an-2027', couleur: null, couleur_accent: null, hero: null,
      organisation_id: 'org-cmci', modules: {}, cadre_phrase: 'JE SERAI LÀ !', cadre_contact: '+32 466 14 31 24 / +32 485 07 94 39', logo_url: 'images/logo-cmci.png' /* démo hors ligne ; en base : https://inscription.odyssee-env.com/images/logo-cmci.png (migration 035) */, dechets_kg: 0, recycles_kg: 0, arbres: 0, sensibilises: 0, bilan: null, image: 'images/cmci-nouvel-an-2027.jpg' };
  }
  // Soirée entre amis – Spéciale Noël (organisateur particulier, affiche fournie)
  function exempleNoel() {
    return { id: 'ev-noel-amis-2026', created_at: new Date().toISOString(), rubrique: 'evenement', type: 'soiree', titre: 'Soirée entre amis – Spéciale Noël',
      resume: 'Une soirée conviviale entre amis pour célébrer Noël ensemble ! Entrée gratuite sur inscription.',
      description: "Au programme : jeux, films, partages, musique et échanges.\n\nEntrée gratuite. Inscrivez-vous : votre pass QR sera scanné à l'arrivée.\n\nTu es le/la bienvenu(e) !\n\nContact : +32 465 33 94 48",
      date_debut: '2026-12-24', date_fin: '2026-12-24', date_texte: 'Jeudi 24 décembre 2026 · à partir de 21 h', lieu: 'Boulevard de la Cambre 32', ville: 'Bruxelles',
      inscription: 'participation', lien: null, places: null, publie: true, slug: 'soiree-noel-amis-2026', couleur: null, couleur_accent: null, hero: null,
      organisation_id: 'org-sylvester', modules: {}, dechets_kg: 0, recycles_kg: 0, arbres: 0, sensibilises: 0, bilan: null, image: 'images/soiree-noel-amis-2026.jpg' };
  }
  const ORG_SYLVESTER = { id: 'org-sylvester', slug: 'sylvester', nom: 'Sylvester', type: 'autre', logo_url: null, site_web: null, couleur: '#A3121D', couleur_accent: '#F2B33D', statut: 'active' };
  function exemplesOrganisations() {
    return [
      { id: 'org-cmci', slug: 'cmci-centre-universitaire', nom: 'CMCI Centre Universitaire Belgique', type: 'association', logo_url: null, site_web: null, couleur: '#0B2A6B', couleur_accent: '#C9A227', statut: 'active' },
      { id: 'org-odyssee', slug: 'odyssee', nom: "L'Odyssée de l'environnement", type: 'association', logo_url: null, site_web: null, couleur: null, couleur_accent: null, statut: 'active' },
      { id: 'org-demo', slug: 'organisation-demo', nom: 'Organisation de démonstration', type: 'club', logo_url: null, site_web: null, couleur: '#4b2a8c', couleur_accent: '#f7c51e', statut: 'active' },
      ORG_SYLVESTER
    ];
  }
  function exempleEspace() {
    return { id: 'ex-espace-demo', created_at: new Date().toISOString(), rubrique: 'evenement', type: 'forum',
      titre: "Exemple : Journées de l'innovation", resume: 'Un espace créé pour une organisation partenaire : webinaire, atelier, hackathon et conférence, dans la même application.',
      description: "Espace d'exemple pour la démonstration. Chaque organisation qui nous confie son événement obtient un espace comme celui-ci, à ses couleurs, accessible par un lien ou un QR code.",
      date_debut: '2027-05-10', date_fin: '2027-05-15', date_texte: 'Du 10 au 15 mai 2027', lieu: null, ville: 'Yaoundé', inscription: 'aucune', lien: null, places: null, publie: true,
      slug: 'demo-journees-innovation', couleur: null, couleur_accent: null, hero: null, organisation_id: 'org-demo', modules: { mini_app: true },
      dechets_kg: 0, recycles_kg: 0, arbres: 0, sensibilises: 0, bilan: null, image: null };
  }
  function exemplesActivites() {
    const a = (o) => Object.assign({ id: 'act-' + Math.random().toString(16).slice(2, 10), evenement_id: 'ex-espace-demo', resume: null, description: null, debut: null, fin: null,
      date_texte: null, lieu: null, en_ligne: false, mode_inscription: 'participation', lien_inscription: null, places: null, gratuit: true, ordre: 0, publie: true }, o);
    return [
      a({ type: 'webinaire', titre: 'Webinaire : lancer son projet vert', resume: 'Une heure en ligne avec des porteurs de projets.', debut: '2027-05-10T18:00:00Z', en_ligne: true, ordre: 1 }),
      a({ type: 'atelier', titre: 'Atelier : prototyper en une journée', resume: 'Méthodes et outils pour passer de l\'idée à la maquette.', debut: '2027-05-12T08:00:00Z', lieu: 'Campus, salle 2', places: 30, ordre: 2 }),
      a({ type: 'hackathon', titre: 'Mini-hackathon : la ville propre', resume: 'Équipes de 3 à 5 personnes, 24 heures pour une solution.', debut: '2027-05-14T08:00:00Z', lieu: 'Campus, amphithéâtre', places: 60, ordre: 3 }),
      a({ type: 'conference', titre: 'Conférence de clôture et remise des prix', debut: '2027-05-15T15:00:00Z', lieu: 'Campus, amphithéâtre', ordre: 4 }),
      a({ type: 'atelier', titre: 'Atelier en préparation', publie: false, ordre: 5 })
    ];
  }
  function exemplesContenus() {
    const now = new Date().toISOString();
    return [
      { id: 'exc-1', created_at: now, type: 'guide', theme: 'Déchets', titre: 'Exemple : trier ses déchets à la maison', resume: 'Trois bacs simples pour commencer.', publie: true, lien: null, quiz: null,
        corps: "Contenu d'exemple pour la démonstration.\n\n1. Un bac pour les déchets de cuisine (épluchures, restes) : ils peuvent devenir du compost.\n2. Un bac pour le plastique, le métal et le verre propres : ils peuvent être recyclés ou réutilisés.\n3. Un bac pour le reste.\n\nRincez les emballages avant de les trier, et ne brûlez jamais le plastique : la fumée est toxique." },
      { id: 'exc-2', created_at: now, type: 'quiz', theme: 'Déchets', titre: 'Exemple : quiz sur les déchets', resume: '3 questions pour tester vos réflexes.', publie: true, lien: null, corps: null,
        quiz: [
          { q: 'Combien de temps une bouteille en plastique met-elle à se dégrader dans la nature ?', choix: ['Quelques mois', 'Environ 5 ans', 'Plusieurs siècles'], bonne: 2, explication: 'Le plastique se fragmente très lentement, sur des centaines d’années.' },
          { q: 'Que faire des épluchures de légumes ?', choix: ['Les brûler', 'Les composter', 'Les jeter dans le caniveau'], bonne: 1, explication: 'Le compost les transforme en engrais naturel.' },
          { q: 'Pourquoi ne faut-il pas brûler le plastique ?', choix: ['La fumée est toxique', 'Ça ne brûle pas', 'C’est sans danger'], bonne: 0, explication: 'La combustion du plastique libère des fumées nocives pour la santé.' }
        ] }
    ];
  }

  function exemplesPoints() {
    return [
      { id: 'pt-1', created_at: new Date().toISOString(), nom: 'Exemple : point de collecte du marché', type: 'collecte', adresse: 'Quartier du marché', horaires: 'Samedi 7 h – 12 h', lat: 3.866, lng: 11.517, publie: true },
      { id: 'pt-2', created_at: new Date().toISOString(), nom: 'Exemple : bac de tri de l’école', type: 'tri', adresse: 'École primaire', horaires: 'Jours de classe', lat: 3.842, lng: 11.495, publie: true },
      { id: 'pt-3', created_at: new Date().toISOString(), nom: 'Exemple : aire de compostage', type: 'compost', adresse: 'Jardin communautaire', horaires: 'Tous les jours', lat: 3.875, lng: 11.488, publie: true }
    ];
  }
  function exemplesPublications() {
    const t = Date.now();
    return [
      { id: 'pub-1', created_at: new Date(t - 3600e3 * 5).toISOString(), appareil: 'equipe', auteur: 'Équipe Odyssée', ville: 'Yaoundé', categorie: 'evenement', texte: 'Exemple : séance photo pour l’affiche des 10 KM de Yaoundé 2027. Merci aux coureurs !', lieu: 'Monument de la Réunification', photo: 'images/hero-accueil.webp', statut: 'publie' },
      { id: 'pub-2', created_at: new Date(t - 3600e3 * 30).toISOString(), appareil: 'equipe', auteur: 'Équipe Odyssée', ville: 'Yaoundé', categorie: 'communaute', texte: 'Exemple : les maillots Odyssée sont prêts pour l’entraînement collectif.', lieu: 'Yaoundé', photo: 'images/coureurs.webp', statut: 'publie' }
    ];
  }

  function moteurDemo() {
    const CLE = 'odc_demo_v1';
    let memoire = null;
    function vide() {
      return { inscriptions: [], dons: [], commandes: [], benevoles: [], annonces: [], resultats: {}, staff: false,
               evenements: exemplesEvenements().concat([exempleEspace(), exempleCmci(), exempleNoel()]), organisations: exemplesOrganisations(), activites: exemplesActivites(),
               participations: [], candidatures: [], groupes: [], contenus: exemplesContenus(),
               points: exemplesPoints(), publications: exemplesPublications(), commentaires: [], reactions: [], signalements: [], suivi: { actif: true },
               reglages: { ouvertes: true, quota: 3000, message: null, delai_paiement_heures: 48 }, refuses: [],
               fonds: { objectif: C.fonds.objectif, collecte: 0, donateurs: 0, maj: new Date().toISOString() } };
    }
    const orgActive = (d, e) => d.organisations.find((o) => o.id === e.organisation_id && o.statut === 'active');
    function ficheEvDemo(d, e) {
      const inscrits = (id) => d.participations.filter((p) => p.evenement_id === id && p.statut !== 'annule').reduce((a, p) => a + p.personnes, 0);
      const org = (x) => orgActive(d, x);
      const prive = e.visibilite === 'prive';
      const f = { ...e,
          couleur: e.couleur || (org(e) && org(e).couleur) || null, couleur_accent: e.couleur_accent || (org(e) && org(e).couleur_accent) || null,
          logo_url: e.logo_url || (org(e) && org(e).logo_url) || null, cadre_phrase: e.cadre_phrase || null, cadre_contact: e.cadre_contact || null,
          organisation_slug: org(e) ? org(e).slug : null, organisation_nom: org(e) ? org(e).nom : null, mini_app: !!(e.modules && e.modules.mini_app),
          lien_whatsapp: e.modules && RX_WA.test(e.modules.lien_whatsapp || '') ? e.modules.lien_whatsapp : null, raccourci: e.raccourci || null, categories: categoriesPubliques(d, e), inscrits: e.inscription === 'course20km' ? d.inscriptions.filter((i) => i.statut !== 'annule').length : inscrits(e.id) };
      delete f.code_invitation;
      f.visibilite = prive ? 'prive' : 'public';
      f.dons_actifs = prive && !!e.dons_actifs; f.dons_devise = f.dons_actifs ? e.dons_devise : null; f.dons_instructions = f.dons_actifs ? e.dons_instructions : null; f.dons_moyens = f.dons_actifs ? (e.dons_moyens || []) : null;
      if (prive) f.raccourci = null;
      return f;
    }
    // Moyens de paiement des dons (comme _moyens_paiement, 061).
    function moyensPaiementDemo(l) {
      if (!l || !l.length) return [];
      if (l.length > 4) throw erreur('Au plus 4 moyens de paiement.');
      return l.map((m) => {
        let v = String(m.valeur || '').trim(); const tit = String(m.titulaire || '').trim() || null;
        if (tit && tit.length > 80) throw erreur('Nom du titulaire : 80 caractères au plus.');
        if (m.type === 'orange_money' || m.type === 'mtn_momo') { v = v.replace(/[\s.+-]/g, ''); if (/^237\d{9}$/.test(v)) v = v.slice(3); if (!/^6\d{8}$/.test(v)) throw erreur('Numéro Mobile Money : 9 chiffres commençant par 6 (Cameroun).'); }
        else if (m.type === 'mtn_marchand') { v = v.replace(/\s/g, ''); if (!/^\d{4,8}$/.test(v)) throw erreur('Code marchand MoMoPay : 4 à 8 chiffres.'); }
        else if (m.type === 'lien') { if (!/^https:\/\/[^\s/@]+\.[^\s]{2,250}$/.test(v)) throw erreur('Lien de paiement : adresse complète commençant par https://'); }
        else if (m.type === 'iban') { v = v.replace(/\s/g, '').toUpperCase(); if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(v)) throw erreur('IBAN invalide.'); }
        else throw erreur('Moyen de paiement inconnu');
        return { type: m.type, valeur: v, titulaire: tit };
      });
    }
    // Catégories avec places restantes (comme _categories_publiques, 059).
    function categoriesPubliques(d, e) {
      if (!Array.isArray(e.categories) || !e.categories.length) return null;
      const actifs = d.participations.filter((p) => p.evenement_id === e.id && p.statut !== 'annule');
      return e.categories.map((c) => ({ ...c, restantes: c.places ? Math.max(0, c.places - actifs.filter((p) => p.categorie === c.id).reduce((a, p) => a + p.personnes, 0)) : null }));
    }
    function lire() {
      if (memoire) return memoire;
      try { memoire = JSON.parse(localStorage.getItem(CLE)) || vide(); } catch (e) { memoire = vide(); }
      const ancien = memoire.organisations === undefined;
      const base = vide(); for (const k of Object.keys(base)) if (memoire[k] === undefined) memoire[k] = base[k];
      if (ancien) {   // démonstration ouverte avant les espaces : on ajoute l'espace d'exemple
        for (const e of memoire.evenements) if (!e.organisation_id) e.organisation_id = 'org-odyssee';
        if (!memoire.evenements.some((e) => e.id === 'ex-espace-demo')) memoire.evenements.push(exempleEspace());
      }
      // Démonstration ouverte avant l'arrivée du CMCI : on l'ajoute
      if (!memoire.organisations.some((o) => o.id === 'org-cmci')) memoire.organisations.unshift(exemplesOrganisations()[0]);
      if (!memoire.evenements.some((e) => e.id === 'ev-cmci-2027')) memoire.evenements.push(exempleCmci());
      if (!memoire.organisations.some((o) => o.id === 'org-sylvester')) memoire.organisations.push(ORG_SYLVESTER);
      if (!memoire.evenements.some((e) => e.id === 'ev-noel-amis-2026')) memoire.evenements.push(exempleNoel());
      return memoire;
    }
    function ecrire() { try { localStorage.setItem(CLE, JSON.stringify(memoire)); } catch (e) { /* mémoire seule */ } }
    function plansDemo() { try { return JSON.parse(localStorage.getItem('odc_demo_plans')) || {}; } catch (e) { return {}; } }
    const attendre = (v) => new Promise((r) => setTimeout(() => r(v), 250));
    const champsInvite = (p) => {   // mêmes règles que _invite_champs (063)
      const t = (k) => String(p[k] || '').trim(), n = Number(p.personnes || 1); if (!t('prenom')) throw erreur('Indiquez au moins le prénom');
      if (t('telephone') && !telValide(t('telephone'))) throw erreur('Numéro de téléphone invalide');
      if (t('email') && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t('email'))) throw erreur('Adresse e-mail invalide');
      if (!(Number.isInteger(n) && n >= 1 && n <= 20)) throw erreur('Nombre de personnes invalide');
      return { prenom: t('prenom'), nom: t('nom'), telephone: t('telephone'), email: t('email').toLowerCase() || null, personnes: n };
    };
    const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
    function reference(prefixe, liste) {
      let r;
      do { r = prefixe + '-' + Math.random().toString(16).slice(2, 8).toUpperCase().padEnd(6, '0'); }
      while (liste.some((x) => x.reference === r));
      return r;
    }
    function texte(f, cle, maxi, obligatoire) {
      const v = String(f[cle] == null ? '' : f[cle]).trim();
      if (!v && obligatoire) throw erreur('Champ manquant : ' + cle);
      if (v.length > maxi) throw erreur('Champ trop long : ' + cle);
      return v || null;
    }
    const plages = { '10': [1, 4999], '5': [5001, 9999], '3': [10001, 19999] };
    function exigerStaff() { if (!lire().staff) throw erreur("Accès réservé à l'équipe organisatrice"); }
    // Une inscription tient une place si elle est payée ou en vérification,
    // ou si elle attend son paiement avant sa date limite (fixée à la création : 48 h par défaut).
    const delaiMs = (d) => (Number(d.reglages.delai_paiement_heures) || 48) * 3600 * 1000;
    const limite = (d, i) => i.paiement_avant || new Date(new Date(i.created_at).getTime() + delaiMs(d)).toISOString();
    const tient = (d, i) => ['paye', 'paiement_declare'].includes(i.statut)
      || (i.statut === 'en_attente' && new Date(limite(d, i)).getTime() > Date.now());
    const actives = (d) => d.inscriptions.filter((i) => tient(d, i)).length;
    function etatInscriptions(d) {
      const r = d.reglages;
      return { ouvertes: r.ouvertes, quota: r.quota, restantes: Math.max(0, r.quota - actives(d)), delai_paiement_heures: Number(r.delai_paiement_heures) || 48, message: r.message };
    }
    const norm = (t) => String(t || '').trim().toLowerCase();
    // Un identifiant de transaction ne sert qu'une fois (inscriptions et dons confondus)
    function transactionPrise(d, op, tx, ref) {
      const meme = (x) => x.operateur === op && norm(x.transaction_id) === norm(tx) && x.statut !== 'annule' && x.reference !== String(ref).trim().toUpperCase();
      return d.inscriptions.some(meme) || d.dons.some(meme) || (d.refuses || []).some((r) => r.operateur === op && r.transaction_id === norm(tx));
    }
    function trouve(liste, id) { const x = liste.find((i) => i.id === id); if (!x) throw erreur('Introuvable'); return x; }

    const moteur = {
      mode: 'demo',
      etatPublic: async () => {
        const d = lire(); const n = (k) => d.inscriptions.filter((i) => i.distance === k && tient(d, i)).length;
        return attendre({ fonds: { ...d.fonds }, inscrits: { '3': n('3'), '5': n('5'), '10': n('10') }, inscriptions: etatInscriptions(d), resultats: Object.keys(d.resultats).length });
      },
      creerInscription: async (f) => {
        const d = lire();
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(f.cle_envoi || ''))) throw erreur("Version de l'appli trop ancienne. Rechargez la page.");
        if (f.reglement_version !== '10km-2027-v1') throw erreur("Version de l'appli trop ancienne. Rechargez la page.");   // règlement en vigueur (040)
        if (f.reglement !== true) throw erreur("L'acceptation du règlement de la course est obligatoire");
        const dist = C.distances.find((x) => x.id === f.distance);
        if (!dist) throw erreur('Distance invalide');
        if (!['etudiant', 'travailleur'].includes(f.categorie)) throw erreur('Catégorie invalide');
        if (!telValide(f.telephone) || !telValide(f.urgence_tel)) throw erreur('Numéro de téléphone invalide');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(f.email || '').trim())) throw erreur('Adresse e-mail invalide');
        if (f.consentement !== true) throw erreur('Le consentement est obligatoire');
        const ddn = new Date(f.date_naissance);
        const limite = new Date(C.evenement.depart); limite.setFullYear(limite.getFullYear() - 10);
        if (isNaN(ddn) || ddn > limite || ddn < new Date('1920-01-01')) throw erreur('Date de naissance invalide');
        const majorite = new Date(ddn); majorite.setFullYear(ddn.getFullYear() + 18);
        const mineur = majorite > new Date(C.evenement.depart);
        if (mineur && f.consentement_parental !== true) throw erreur("L'accord d'un parent ou représentant légal est obligatoire pour les moins de 18 ans");
        if (f.consentement_version !== '2026-11-25') throw erreur('Version du texte de consentement inconnue. Rechargez la page.');
        // Même envoi répété (double clic, réseau coupé) : on renvoie l'inscription déjà créée
        const deja = d.inscriptions.find((i) => i.cle_envoi === f.cle_envoi);
        if (deja) {
          if (chiffres(deja.telephone) !== chiffres(f.telephone)) throw erreur('Envoi refusé. Rechargez la page et recommencez.');
          if (norm(deja.nom) !== norm(f.nom) || norm(deja.prenom) !== norm(f.prenom) || deja.date_naissance !== f.date_naissance || deja.distance !== f.distance || deja.categorie !== f.categorie)
            throw erreur(`Une inscription a déjà été enregistrée depuis ce formulaire (référence ${deja.reference}), avec d'autres informations. Pour la corriger, contactez l'organisation avec cette référence.`);
          return attendre({ reference: deja.reference, montant: deja.montant, don: deja.don });
        }
        if (!d.reglages.ouvertes) throw erreur((d.reglages.message || '').trim() || 'Les inscriptions ne sont pas ouvertes pour le moment.');
        if (actives(d) >= d.reglages.quota) throw erreur('Complet : toutes les places de cette vague sont prises. Suivez nos annonces pour la prochaine ouverture.');
        if (d.inscriptions.some((i) => tient(d, i) && norm(i.nom) === norm(f.nom) && norm(i.prenom) === norm(f.prenom) && i.date_naissance === f.date_naissance))
          throw erreur("Cette personne est déjà inscrite (même nom, prénom et date de naissance). Retrouvez l'inscription dans « Mon dossard » avec sa référence, ou contactez l'organisation.");
        if (d.inscriptions.filter((i) => chiffres(i.telephone) === chiffres(f.telephone) && tient(d, i)).length >= 6)
          throw erreur("Trop d'inscriptions avec ce numéro. Contactez l'organisation.");
        const don = Math.max(0, Math.min(parseInt(f.don, 10) || 0, 1000000));
        const ins = {
          id: uid(), reference: reference('ODY', d.inscriptions), cle_envoi: f.cle_envoi, created_at: new Date().toISOString(),
          nom: texte(f, 'nom', 80, true), prenom: texte(f, 'prenom', 80, true), telephone: texte(f, 'telephone', 20, true),
          email: texte(f, 'email', 120, true).toLowerCase(), date_naissance: f.date_naissance, sexe: f.sexe, ville: null,
          consentement_parental: mineur && f.consentement_parental === true, consentement_version: f.consentement_version,
          consentement_at: new Date().toISOString(), anonymise_at: null,
          distance: f.distance, categorie: f.categorie, urgence_nom: texte(f, 'urgence_nom', 80, true),
          urgence_tel: texte(f, 'urgence_tel', 20, true), consentement: true,
          montant: dist.tarifs[f.categorie], don, statut: 'en_attente', operateur: null, transaction_id: null,
          paiement_declare_at: null, paye_at: null, dossard: null, retire: false, retire_at: null,
          paiement_avant: new Date(Date.now() + delaiMs(d)).toISOString(),
          taille_tshirt: ['XS', 'S', 'M', 'L', 'XL', 'XXL'].includes(f.taille_tshirt) ? f.taille_tshirt : null
        };
        d.inscriptions.push(ins);
        const cpt = f.lier_compte && d.compteActif && (d.comptes || {})[d.compteActif];
        if (cpt) cpt.courses.push({ reference: ins.reference, prenom: ins.prenom, telephone: ins.telephone, statut: ins.statut, distance: ins.distance });
        ecrire();
        return attendre({ reference: ins.reference, montant: ins.montant, don: ins.don });
      },
      consulter: async (ref, tel) => {
        const i = lire().inscriptions.find((x) => x.reference === String(ref).trim().toUpperCase() && chiffres(x.telephone) === chiffres(tel));
        if (!i) return attendre(null);
        const { reference, prenom, nom, distance, categorie, montant, don, statut, dossard, retire, created_at, taille_tshirt } = i;
        return attendre({ reference, prenom, nom, distance, categorie, montant, don, statut, dossard, retire, created_at, taille_tshirt: taille_tshirt || null,
                          paiement_avant: i.statut === 'en_attente' ? limite(lire(), i) : (i.paiement_avant || null), motif_refus: i.motif_refus || null });
      },
      declarerPaiement: async (ref, tel, op, tx) => {
        if (!['mtn', 'orange'].includes(op)) throw erreur('Opérateur invalide');
        tx = String(tx || '').trim();
        if (tx.length < 4 || tx.length > 60) throw erreur('Identifiant de transaction invalide');
        if (transactionPrise(lire(), op, tx, ref)) throw erreur("Cet identifiant de transaction est déjà déclaré pour un autre paiement. Vérifiez-le ou contactez l'organisation.");
        const d = lire();
        const i = d.inscriptions.find((x) => x.reference === String(ref).trim().toUpperCase() && chiffres(x.telephone) === chiffres(tel) && ['en_attente', 'paiement_declare'].includes(x.statut));
        if (!i) throw erreur('Inscription introuvable ou déjà traitée');
        if (!tient(d, i) && d.inscriptions.some((x) => x !== i && tient(d, x) && norm(x.nom) === norm(i.nom) && norm(x.prenom) === norm(i.prenom) && x.date_naissance === i.date_naissance))
          throw erreur('Le délai de paiement de cette inscription est dépassé et vous avez une inscription plus récente : payez avec sa référence (« Mon dossard »).');
        if (!tient(d, i) && actives(d) >= d.reglages.quota)
          throw erreur("Le délai de paiement de cette inscription est dépassé et toutes les places sont prises. Si vous avez déjà payé, contactez l'organisation avec votre référence.");
        Object.assign(i, { statut: 'paiement_declare', operateur: op, transaction_id: tx, paiement_declare_at: new Date().toISOString(), motif_refus: null });
        ecrire(); return attendre(i.statut);
      },
      creerDon: async (f) => {
        const d = lire(); const m = parseInt(f.montant, 10) || 0;
        if (m < 100 || m > 10000000) throw erreur('Montant invalide');
        if (!telValide(f.telephone)) throw erreur('Numéro de téléphone invalide');
        const don = { id: uid(), reference: reference('DON', d.dons), created_at: new Date().toISOString(), nom: texte(f, 'nom', 80, false),
                      telephone: texte(f, 'telephone', 20, true), montant: m, statut: 'en_attente', operateur: null, transaction_id: null };
        d.dons.push(don); ecrire();
        return attendre({ reference: don.reference, montant: m });
      },
      declarerDon: async (ref, tel, op, tx) => {
        if (!['mtn', 'orange'].includes(op)) throw erreur('Opérateur invalide');
        tx = String(tx || '').trim();
        if (tx.length < 4 || tx.length > 60) throw erreur('Identifiant de transaction invalide');
        if (transactionPrise(lire(), op, tx, ref)) throw erreur("Cet identifiant de transaction est déjà déclaré pour un autre paiement. Vérifiez-le ou contactez l'organisation.");
        const x = lire().dons.find((o) => o.reference === String(ref).trim().toUpperCase() && chiffres(o.telephone) === chiffres(tel) && ['en_attente', 'paiement_declare'].includes(o.statut));
        if (!x) throw erreur('Don introuvable ou déjà traité');
        Object.assign(x, { statut: 'paiement_declare', operateur: op, transaction_id: tx, paiement_declare_at: new Date().toISOString() });
        ecrire(); return attendre(x.statut);
      },
      creerCommande: async (f) => {
        const d = lire();
        if (!Array.isArray(f.articles) || !f.articles.length || f.articles.length > 12) throw erreur('Panier invalide');
        if (!telValide(f.telephone)) throw erreur('Numéro de téléphone invalide');
        const c = { id: uid(), reference: reference('CMD', d.commandes), created_at: new Date().toISOString(), nom: texte(f, 'nom', 80, true),
                    telephone: texte(f, 'telephone', 20, true), inscription_ref: (texte(f, 'inscription_ref', 20, false) || '').toUpperCase() || null,
                    articles: f.articles, statut: 'nouvelle' };
        d.commandes.push(c); ecrire();
        return attendre(c.reference);
      },
      // Compte personnel (démonstration) : comptes gardés dans ce navigateur.
      compteCreer: async (email, mdp) => {
        const d = lire(); d.comptes = d.comptes || {}; const k = String(email || '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(k)) throw erreur('Adresse e-mail invalide.');
        if (!/^(?=.*[A-Za-z])(?=.*\d)[\s\S]{12,72}$/.test(String(mdp || ''))) throw erreur('Mot de passe trop faible : au moins 12 caractères, avec lettres et chiffres.');
        if (d.comptes[k]) throw erreur('Un compte existe déjà avec cette adresse : connectez-vous.');
        d.comptes[k] = { mdp, profil: null, billets: [], courses: [] }; d.compteActif = k; ecrire(); return attendre({ session: true });
      },
      compteConnexion: async (email, mdp) => {
        const d = lire(); const k = String(email || '').trim().toLowerCase(); const c = (d.comptes || {})[k];
        if (!c || c.mdp !== mdp) throw erreur('Adresse ou mot de passe incorrect.');
        d.compteActif = k; ecrire(); return attendre();
      },
      monCompte: async () => { const d = lire(); const c = d.compteActif && (d.comptes || {})[d.compteActif]; return attendre(c ? { email: d.compteActif, profil: c.profil } : null); },
      renvoyerConfirmation: async () => attendre(null),
      changerMotDePasse: async (mdp, ancien) => { const d = lire(); const c = (d.comptes || {})[d.compteActif]; if (!c) throw erreur('Connectez-vous à votre compte'); if (c.mdp !== ancien) throw erreur('Mot de passe actuel incorrect.'); if (c.mdp === mdp) throw erreur('Choisissez un mot de passe différent de l’actuel.'); c.mdp = mdp; ecrire(); return attendre(null); },
      changerEmail: async (email, ancien) => { const d = lire(); const c = (d.comptes || {})[d.compteActif]; if (!c) throw erreur('Connectez-vous à votre compte'); if (c.mdp !== ancien) throw erreur('Mot de passe actuel incorrect.'); return attendre(null); },
      enregistrerMonProfil: async (p) => { const d = lire(); const c = (d.comptes || {})[d.compteActif]; if (!c) throw erreur('Connectez-vous à votre compte'); c.profil = { prenom: p.prenom, nom: p.nom, telephone: p.telephone || null, ville: p.ville || null }; ecrire(); return attendre(); },
      mesBillets: async () => { const d = lire(); const c = (d.comptes || {})[d.compteActif]; if (!c) throw erreur('Connectez-vous à votre compte'); return attendre(c.billets.map((b) => { const e = d.evenements.find((x) => x.id === b.evenement_id) || {}; return Object.assign({}, b, { evenement: { id: e.id, slug: e.slug, titre: e.titre, date_debut: e.date_debut } }); })); },
      mesCourses: async () => { const d = lire(); const c = (d.comptes || {})[d.compteActif]; if (!c) throw erreur('Connectez-vous à votre compte'); return attendre(c.courses.slice()); },
      rattacherBillets: async (l) => { const d = lire(); const c = (d.comptes || {})[d.compteActif]; if (!c) throw erreur('Connectez-vous à votre compte'); let n = 0;
        (l || []).slice(0, 20).forEach((b) => { if (b.reference && b.jeton && !c.billets.some((x) => x.reference === b.reference)) { c.billets.push({ reference: b.reference, jeton: b.jeton, prenom: b.prenom, personnes: b.personnes || 1, evenement_id: b.evenement_id }); n++; } }); ecrire(); return attendre(n); },
      rattacherMesCourses: async () => { const d = lire(); const c = (d.comptes || {})[d.compteActif]; if (!c) throw erreur('Connectez-vous à votre compte'); let n = 0;
        (d.inscriptions || []).filter((x) => (x.email || '').trim().toLowerCase() === d.compteActif && !c.courses.some((y) => y.reference === x.reference))
          .forEach((i) => { c.courses.push({ reference: i.reference, prenom: i.prenom, telephone: i.telephone, statut: i.statut, distance: i.distance }); n++; }); ecrire(); return attendre(n); },
      supprimerMonCompte: async () => { const d = lire(); if (d.comptes) delete d.comptes[d.compteActif]; d.compteActif = null; ecrire(); return attendre(); },
      compteDeconnexion: async () => { lire().compteActif = null; ecrire(); },
      surSession: () => {},
      connexion: async (email, mdp) => {
        if (mdp !== 'odyssee2027') throw erreur('Adresse ou mot de passe incorrect.');
        lire().staff = true; ecrire(); return attendre(true);
      },
      deconnexion: async () => { const d = lire(); d.staff = false; d.compteActif = null; ecrire(); },   // même session pour l'équipe et le compte personnel
      compteConnecte: async () => attendre(lire().staff ? 'demo@odyssee-env.org' : null),
      connexionCompte: async (email, mdp) => {
        if (mdp !== 'odyssee2027') throw erreur('Adresse ou mot de passe incorrect.');
        lire().staff = true; lire().compteInvite = String(email || '').trim().toLowerCase(); ecrire(); return attendre(null);
      },
      orgIdParSlug: async (slug) => { const o = (lire().organisations || []).find((x) => x.slug === slug); return attendre(o ? o.id : null); },
      etatMfa: async () => attendre({ actif: lire().mfaActif !== false }),
      activerMfaDebut: async () => attendre({ id: 'demo-mfa', qr: null, secret: 'DEMODEMODEMODEMO', uri: 'otpauth://totp/Demo?secret=DEMODEMODEMODEMO' }),
      activerMfaFin: async (id, code) => {
        if (!/^\d{6}$/.test(String(code || '').replace(/\s/g, ''))) throw erreur('Le code a 6 chiffres.');
        lire().mfaActif = true; ecrire(); return attendre(null);
      },
      orgEquipeAdmin: async (organisation) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé');
        return attendre({ invitations: (d.invitations || []).filter((i) => i.organisation_id === organisation && !i.annulee && !i.utilisee)
          .map((i) => ({ id: i.id, role: i.role, email: i.email || null, reservee: !!i.email, expire_le: i.expire_le, annulable: true })) });
      },
      orgAnnulerInvitation: async (organisation, id) => {
        const d = lire(); const i = (d.invitations || []).find((x) => x.id === id && x.organisation_id === organisation && !x.annulee && !x.utilisee);
        if (!i) throw erreur('Invitation introuvable ou déjà utilisée'); i.annulee = true; ecrire(); return attendre(null);
      },
      orgInviter: async (organisation, role, email) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const b = new Uint8Array(32); crypto.getRandomValues(b); const jeton = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
        d.invitations = d.invitations || [];
        d.invitations.push({ id: 'inv-' + jeton.slice(0, 8), organisation_id: organisation, role, email: email || null, jeton_demo: jeton, expire_le: new Date(Date.now() + 7 * 864e5).toISOString() });
        ecrire(); return attendre({ jeton, expire_le: d.invitations[d.invitations.length - 1].expire_le });
      },
      orgEquipe: async (evenement) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const e = d.evenements.find((x) => x.id === evenement) || {}; const o = d.organisations.find((x) => x.id === e.organisation_id) || {};
        const ordre = ['owner', 'admin', 'scanner', 'lecteur'];
        const membres = ((d.equipe || {})[e.organisation_id] || []).map((m) => ({ email: m.email, role: m.role, moi: false })).sort((a, b) => ordre.indexOf(a.role) - ordre.indexOf(b.role));
        const invitations = (d.invitations || []).filter((i) => i.organisation_id === e.organisation_id && !i.annulee && !i.utilisee).map((i) => ({ role: i.role, expire_le: i.expire_le, reservee: !!i.email }));
        return attendre({ organisation: o.nom || null, membres, invitations });
      },
      equipeEvenement: async (evenement) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux administrateurs');
        const e = d.evenements.find((x) => x.id === evenement) || {}; const o = d.organisations.find((x) => x.id === e.organisation_id);
        d.equipe = d.equipe || {};
        const invitations = (d.invitations || []).filter((i) => i.organisation_id === e.organisation_id && !i.annulee && !i.utilisee).map((i) => ({ id: i.id, role: i.role, email: i.email, expire_le: i.expire_le }));
        return attendre({ organisation: o ? { id: o.id, slug: o.slug, nom: o.nom } : null, membres: (d.equipe[e.organisation_id] || []).slice(), invitations });
      },
      retirerEquipe: async (evenement, user) => {
        const d = lire(); const e = d.evenements.find((x) => x.id === evenement) || {};
        d.equipe = d.equipe || {}; d.equipe[e.organisation_id] = (d.equipe[e.organisation_id] || []).filter((m) => m.user_id !== user); ecrire(); return attendre(null);
      },
      confirmerMfa: async () => attendre(null),   // démonstration : pas de second facteur réel
      creerInvitation: async (evenement, role, email) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux administrateurs');
        const e = d.evenements.find((x) => x.id === evenement); if (!e || !e.organisation_id) throw erreur('Événement sans organisation active');
        const jeton = Array.from({ length: 64 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
        d.invitations = d.invitations || [];
        const i = { id: uid(), jeton, organisation_id: e.organisation_id, evenement_id: e.id, role, email: email ? String(email).trim().toLowerCase() : null, expire_le: new Date(Date.now() + 7 * 864e5).toISOString() };
        d.invitations.push(i); ecrire(); return attendre({ id: i.id, jeton, expire_le: i.expire_le });
      },
      annulerInvitation: async (id) => { const d = lire(); const i = (d.invitations || []).find((x) => x.id === id); if (i) i.annulee = true; ecrire(); return attendre(null); },
      apercuInvitation: async (jeton) => {
        const d = lire(); const i = (d.invitations || []).find((x) => x.jeton === jeton);
        if (!i) return attendre({ valide: false, raison: 'invalide' });
        if (i.annulee) return attendre({ valide: false, raison: 'annulee' });
        if (i.utilisee) return attendre({ valide: false, raison: 'utilisee' });
        const o = d.organisations.find((x) => x.id === i.organisation_id) || {}; const e = d.evenements.find((x) => x.id === i.evenement_id) || {};
        return attendre({ valide: true, role: i.role, email_reserve: !!i.email, organisation: o.nom, evenement: { titre: e.titre, slug: e.slug } });
      },
      accepterInvitation: async (jeton) => {
        const d = lire(); const i = (d.invitations || []).find((x) => x.jeton === jeton && !x.annulee);
        if (!i || i.utilisee) throw erreur('Invitation invalide ou déjà utilisée');
        if (!d.compteInvite) throw erreur('Connectez-vous pour accepter l\'invitation');
        if (i.email && i.email !== d.compteInvite) throw erreur('Cette invitation est réservée à une autre adresse e-mail');
        d.equipe = d.equipe || {}; const l = d.equipe[i.organisation_id] = d.equipe[i.organisation_id] || [];
        const m = l.find((x) => x.email === d.compteInvite); if (m) { if (m.role !== 'owner') m.role = i.role; } else l.push({ user_id: uid(), email: d.compteInvite, role: i.role });
        i.utilisee = true; ecrire();
        const o = d.organisations.find((x) => x.id === i.organisation_id) || {}; const e = d.evenements.find((x) => x.id === i.evenement_id) || {};
        return attendre({ role: m ? m.role : i.role, organisation: o.nom, slug: e.slug });
      },
      // Démonstration : pas d'e-mail réel ; le compte est considéré comme confirmé tout de suite.
      creerCompteInvite: async (email) => { const d = lire(); d.compteInvite = email; ecrire(); return attendre({ session: true }); },
      creerAccesEquipe: async (p) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux administrateurs');
        const e = d.evenements.find((x) => x.id === p.evenement_id);
        if (!e || !e.organisation_id) throw erreur("Cet événement appartient à L'Odyssée : son équipe se gère dans Odyris.");
        if (!['owner', 'admin', 'scanner', 'lecteur'].includes(p.role)) throw erreur('Rôle invalide');
        const email = String(p.email || '').trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw erreur('Adresse e-mail invalide');
        d.equipe = d.equipe || {}; const l = d.equipe[e.organisation_id] = d.equipe[e.organisation_id] || [];
        d.comptes = d.comptes || []; let cree = false;
        if (!d.comptes.includes(email)) { if (!p.password) throw erreur('Nouveau compte : choisissez un mot de passe (12 caractères minimum, avec lettres et chiffres)'); d.comptes.push(email); cree = true; }
        const m = l.find((x) => x.email === email); if (m) m.role = p.role; else l.push({ user_id: uid(), email, role: p.role });
        ecrire(); return attendre({ ok: true, cree, compte_existant: !cree, role: p.role });
      },
      // Démonstration : le compte connecté gère toutes les organisations actives.
      mesOrganisations: async () => attendre(lire().staff ? lire().organisations.filter((o) => o.statut === 'active').map((o) => ({ id: o.id, slug: o.slug, nom: o.nom, role: 'owner' })) : []),
      orgCreerEvenement: async (org, p) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux responsables de cette organisation');
        if (!d.organisations.some((o) => o.id === org && o.statut === 'active')) throw erreur('Organisation introuvable ou suspendue');
        if (!p.titre || !p.date_debut) throw erreur('Champ manquant');
        if ((p.type || 'webinaire') === 'webinaire' && !p.en_ligne) throw erreur('Un webinaire se fait en ligne : choisissez un autre type pour un événement sur place');
        if (p.en_ligne && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(p.lien_visio || '')) throw erreur('Le lien de visio doit être une adresse https:// complète');
        const base = String(p.titre).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'evenement';
        const slug = base + '-' + Math.random().toString(16).slice(2, 6);
        const e = { id: uid(), created_at: new Date().toISOString(), rubrique: 'evenement', type: p.type || 'webinaire', titre: p.titre, resume: p.resume || null, description: p.description || null,
          date_debut: p.date_debut, date_fin: null, date_texte: p.date_texte || null, heure_debut: p.heure_debut || null, lieu: p.en_ligne ? 'En ligne' : p.lieu, ville: p.en_ligne ? null : (p.ville || null),
          inscription: 'participation', lien: null, places: p.places ? Number(p.places) : null, publie: true, slug, organisation_id: org,
          en_ligne: !!p.en_ligne, lien_visio: p.en_ligne ? p.lien_visio : null, dechets_kg: 0, arbres: 0, sensibilises: 0, recycles_kg: 0, bilan: null, modules: {} };
        d.evenements.push(e); ecrire(); return attendre({ id: e.id, slug });
      },
      orgVisio: async (evenement) => { const e = lire().evenements.find((x) => x.id === evenement) || {}; return attendre({ en_ligne: !!e.en_ligne, lien_visio: e.lien_visio || null, heure_debut: e.heure_debut || null }); },
      orgModifierVisio: async (evenement, lien) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        if (lien && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(lien)) throw erreur('Le lien de visio doit être une adresse https:// complète');
        const e = d.evenements.find((x) => x.id === evenement); if (e) { e.lien_visio = lien || null; e.en_ligne = !!lien || e.en_ligne; } ecrire(); return attendre(null);
      },
      lienVisio: async (evenement, jeton) => {
        const d = lire(); const e = d.evenements.find((x) => x.id === evenement);
        if (!e || !e.en_ligne || !e.lien_visio) return attendre({ lien: null, raison: 'pas_de_lien' });
        const p = d.participations.find((x) => x.evenement_id === evenement && x.jeton_demo === jeton && x.statut !== 'annule');
        if (!p) return attendre({ lien: null, raison: 'invalide' });
        if (finBilletsDemo(e)) return attendre({ lien: null, raison: 'termine' });
        if (!p.arrivee_le) { p.arrivee_le = new Date().toISOString(); p.statut = 'present'; ecrire(); }
        return attendre({ lien: e.lien_visio, raison: null });
      },
      sessionCompte: async () => attendre(lire().staff ? { email: 'demo@odyssee-env.org' } : null),
      definirMotDePasse: async (mdp) => { if (!/^(?=.*[A-Za-z])(?=.*\d)[\s\S]{12,72}$/.test(String(mdp))) throw erreur('Mot de passe trop faible : au moins 12 caractères, avec lettres et chiffres.'); lire().staff = true; ecrire(); return attendre(null); },
      envoyerLienMotDePasse: async () => attendre(null),
      session: async () => attendre(!!lire().staff),
      inscriptions: async () => { exigerStaff(); return attendre(lire().inscriptions.slice().reverse()); },
      dons: async () => { exigerStaff(); return attendre(lire().dons.slice().reverse()); },
      commandes: async () => { exigerStaff(); return attendre(lire().commandes.slice().reverse()); },
      reglerInscriptions: async (ouvertes, quota, message) => {
        exigerStaff();
        const q = Number(quota);
        if (typeof ouvertes !== 'boolean') throw erreur('Choisissez ouvertes ou fermées');
        if (!Number.isInteger(q) || q < 0 || q > 100000) throw erreur('Quota invalide (0 à 100 000)');
        if (String(message || '').length > 300) throw erreur('Message trop long (300 caractères au plus)');
        const d = lire(); d.reglages = { ...d.reglages, ouvertes, quota: q, message: String(message || '').trim() || null }; ecrire();
        return attendre(etatInscriptions(d));
      },
      reglerDelaiPaiement: async (heures) => {
        exigerStaff();
        const h = Number(heures);
        if (!Number.isInteger(h) || h < 1 || h > 720) throw erreur('Délai invalide (1 à 720 heures)');
        const d = lire(); d.reglages = { ...d.reglages, delai_paiement_heures: h }; ecrire();
        return attendre(etatInscriptions(d));
      },
      anonymiserInscriptions: async () => {
        exigerStaff();
        if (new Date() <= new Date(C.evenement.depart)) throw erreur("L'effacement n'est possible qu'après la course");
        const d = lire(); let n = 0;
        for (const i of d.inscriptions) {
          if (i.anonymise_at) continue;
          Object.assign(i, { nom: String(i.nom || '').slice(0, 1) + '.', telephone: 'efface-' + String(i.id).slice(0, 8), email: null,
            date_naissance: String(i.date_naissance || '').slice(0, 4) + '-01-01', ville: null, urgence_nom: '', urgence_tel: '', transaction_id: null,
            anonymise_at: new Date().toISOString() });
          n++;
        }
        ecrire(); return attendre(n);
      },
      confirmerMfa: async () => attendre(true),   // démo : pas de vrai second facteur
      validerPaiement: async (id) => {
        exigerStaff(); const d = lire(); const i = trouve(d.inscriptions, id);
        if (i.statut === 'paye') return i.dossard;
        if (i.statut === 'annule') throw erreur('Inscription annulée');
        const [debut, fin] = plages[i.distance];
        const pris = d.inscriptions.filter((x) => x.distance === i.distance && x.dossard).map((x) => x.dossard);
        const num = pris.length ? Math.max(...pris) + 1 : debut;
        if (num > fin) throw erreur('Plus de dossards disponibles pour cette distance');
        Object.assign(i, { statut: 'paye', paye_at: new Date().toISOString(), dossard: num });
        if (i.don > 0) { d.fonds.collecte += i.don; d.fonds.donateurs += 1; d.fonds.maj = new Date().toISOString(); }
        ecrire(); return attendre(num);
      },
      refuserPaiement: async (id, motif) => {
        exigerStaff(); const d = lire(); const i = trouve(d.inscriptions, id);
        const m = String(motif || '').trim();
        if (m.length < 3 || m.length > 200) throw erreur('Indiquez un motif (3 à 200 caractères)');
        if (i.statut !== 'paiement_declare') throw erreur(`Seul un paiement déclaré peut être refusé (statut actuel : ${i.statut})`);
        d.refuses = d.refuses || [];
        if (!d.refuses.some((r) => r.operateur === i.operateur && r.transaction_id === norm(i.transaction_id)))
          d.refuses.push({ operateur: i.operateur, transaction_id: norm(i.transaction_id), reference: i.reference, motif: m, refuse_at: new Date().toISOString() });
        Object.assign(i, { statut: 'en_attente', operateur: null, transaction_id: null, paiement_declare_at: null, motif_refus: m,
          refus_at: new Date().toISOString(), refus_nombre: (i.refus_nombre || 0) + 1, paiement_avant: new Date(Date.now() + delaiMs(d)).toISOString() });
        ecrire(); return attendre();
      },
      annulerInscription: async (id) => {
        exigerStaff(); const i = trouve(lire().inscriptions, id);
        if (i.statut === 'paye') throw erreur('Impossible : inscription déjà payée');
        i.statut = 'annule'; ecrire(); return attendre();
      },
      retrait: async (id, oui) => {
        exigerStaff(); const i = trouve(lire().inscriptions, id);
        if (i.statut !== 'paye') throw erreur("Le dossard n'est remis qu'après paiement validé");
        if (oui && i.retire) {
          const t = new Date(i.retire_at);
          throw erreur(`Dossard déjà remis le ${t.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} à ${t.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`);
        }
        if (!oui && !i.retire) throw erreur("Ce dossard n'a pas été remis");
        i.retire = !!oui; i.retire_at = oui ? new Date().toISOString() : null; ecrire(); return attendre();
      },
      validerDon: async (id) => {
        exigerStaff(); const d = lire(); const x = trouve(d.dons, id);
        if (x.statut === 'valide') return;
        if (x.statut === 'annule') throw erreur('Don annulé');
        x.statut = 'valide'; x.valide_at = new Date().toISOString();
        d.fonds.collecte += x.montant; d.fonds.donateurs += 1; d.fonds.maj = new Date().toISOString();
        ecrire(); return attendre();
      },
      annulerDon: async (id) => {
        exigerStaff(); const x = trouve(lire().dons, id);
        if (x.statut === 'valide') throw erreur('Impossible : don déjà validé');
        x.statut = 'annule'; ecrire(); return attendre();
      },
      majCommande: async (id, statut) => { exigerStaff(); trouve(lire().commandes, id).statut = statut; ecrire(); return attendre(); },
      majFonds: async (collecte, donateurs) => {
        exigerStaff(); if (collecte < 0 || donateurs < 0) throw erreur('Valeurs invalides');
        Object.assign(lire().fonds, { collecte, donateurs, maj: new Date().toISOString() }); ecrire(); return attendre();
      },
      creerBenevole: async (f) => {
        const d = lire();
        const ok = ['ravitaillement', 'retrait', 'securite', 'dechets', 'village', 'animation'];
        const missions = [...new Set((f.missions || []).filter((m) => ok.includes(m)))];
        if (!missions.length) throw erreur('Choisissez au moins une mission');
        if (!telValide(f.telephone)) throw erreur('Numéro de téléphone invalide');
        if (d.benevoles.filter((b) => chiffres(b.telephone) === chiffres(f.telephone)).length >= 3) throw erreur('Ce numéro est déjà inscrit comme bénévole');
        const b = { id: uid(), reference: reference('BEN', d.benevoles), created_at: new Date().toISOString(), nom: texte(f, 'nom', 80, true), prenom: texte(f, 'prenom', 80, true),
                    telephone: texte(f, 'telephone', 20, true), email: texte(f, 'email', 120, false), ville: texte(f, 'ville', 80, false), missions,
                    disponibilites: texte(f, 'disponibilites', 300, false), taille_tshirt: f.taille_tshirt || null, statut: 'nouveau' };
        d.benevoles.push(b); ecrire(); return attendre(b.reference);
      },
      annonces: async () => attendre(lire().annonces.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 20)),
      resultats: async (q) => {
        const d = lire(); q = String(q || '').trim();
        const lignes = d.inscriptions.filter((i) => i.statut === 'paye' && d.resultats[i.dossard]).map((i) => ({ ...i, secondes: d.resultats[i.dossard] }));
        const rang = (l, filtre) => 1 + lignes.filter((x) => filtre(x) && x.secondes < l.secondes).length;
        const hms = (t) => [Math.floor(t / 3600), Math.floor((t % 3600) / 60), t % 60].map((n) => String(n).padStart(2, '0')).join(':');
        const res = lignes.map((l) => ({
          dossard: l.dossard, prenom: l.prenom, nom_initiale: l.nom.charAt(0).toUpperCase() + '.', distance: l.distance, sexe: l.sexe, temps: hms(l.secondes),
          rang: rang(l, (x) => x.distance === l.distance), rang_sexe: rang(l, (x) => x.distance === l.distance && x.sexe === l.sexe),
          classes: lignes.filter((x) => x.distance === l.distance).length, _nom: l.nom
        })).filter((r) => q === '*' || (!q && r.rang <= 10) || (q && (String(r.dossard) === q || (q.length >= 2 && (r.prenom + ' ' + r._nom).toLowerCase().includes(q.toLowerCase())))));
        res.sort((a, b) => Number(b.distance) - Number(a.distance) || a.rang - b.rang);
        return attendre(res.slice(0, q === '*' ? 5000 : 60).map(({ _nom, ...r }) => r));
      },
      benevoles: async () => { exigerStaff(); return attendre(lire().benevoles.slice().reverse()); },
      majBenevole: async (id, statut) => { exigerStaff(); trouve(lire().benevoles, id).statut = statut; ecrire(); return attendre(); },
      publierAnnonce: async (titre, texteA) => {
        exigerStaff(); titre = String(titre || '').trim(); texteA = String(texteA || '').trim();
        if (!titre || !texteA || titre.length > 120 || texteA.length > 2000) throw erreur('Titre (120 caractères) et texte (2000) obligatoires');
        lire().annonces.push({ id: uid(), created_at: new Date().toISOString(), titre, texte: texteA }); ecrire(); return attendre();
      },
      supprimerAnnonce: async (id) => { exigerStaff(); const d = lire(); d.annonces = d.annonces.filter((a) => a.id !== id); ecrire(); return attendre(); },
      importerResultats: async (lignes) => {
        exigerStaff(); const d = lire(); let n = 0;
        for (const l of lignes) { if (l.secondes >= 60 && l.secondes <= 36000 && l.dossard > 0) { d.resultats[l.dossard] = l.secondes; n++; } }
        ecrire(); return attendre(n);
      },
      viderResultats: async () => { exigerStaff(); lire().resultats = {}; ecrire(); return attendre(); },
      // Plateforme
      evenements: async () => {
        const d = lire();
        return attendre(d.evenements.filter((e) => e.publie && e.visibilite !== 'prive' && (!e.organisation_id || orgActive(d, e))).map((e) => ficheEvDemo(d, e))
          .sort((a, b) => (a.date_debut || '9999').localeCompare(b.date_debut || '9999')));
      },
      // Événement privé par son lien d'invitation (comme la base, 060).
      evenementInvitation: async (code) => {
        const d = lire(); const c = String(code || '').trim().toLowerCase();
        const e = /^[a-z0-9]{24}$/.test(c) && d.evenements.find((x) => x.publie && x.visibilite === 'prive' && x.code_invitation === c && (!x.organisation_id || orgActive(d, x)));
        return attendre(e ? ficheEvDemo(d, e) : null);
      },
      groupes: async () => attendre(lire().groupes.filter((g) => g.publie)),
      // Comme la base (057) : la liste publique ne contient ni la bonne réponse ni l'explication.
      contenus: async () => attendre(lire().contenus.filter((c) => c.publie).map((c) => (Array.isArray(c.quiz)
        ? Object.assign({}, c, { quiz: c.quiz.map((q) => ({ q: q.q, choix: q.choix })) }) : c))),
      verifierReponseQuiz: async (contenu, question, reponse) => {
        const c = lire().contenus.find((x) => x.id === contenu && x.publie && Array.isArray(x.quiz));
        const q = c && c.quiz[question];
        if (!q || !(reponse >= 0 && reponse < q.choix.length)) throw erreur('Question introuvable');
        return attendre({ bonne: q.bonne, juste: q.bonne === reponse, explication: q.explication || '' });
      },
      impact: async () => {
        const d = lire(); const pub = d.evenements.filter((e) => e.publie);
        const avecBilan = pub.filter((e) => e.bilan || e.dechets_kg > 0 || e.recycles_kg > 0 || e.arbres > 0 || e.sensibilises > 0);
        const somme = (k) => pub.reduce((a, e) => a + (Number(e[k]) || 0), 0);
        return attendre({ dechets_kg: somme('dechets_kg'), recycles_kg: somme('recycles_kg'), arbres: somme('arbres'), sensibilises: somme('sensibilises'),
          actions: avecBilan.filter((e) => e.rubrique === 'action').length,
          participants: d.participations.filter((p) => p.statut === 'present').reduce((a, p) => a + p.personnes, 0),
          benevoles: d.benevoles.filter((b) => b.statut === 'retenu').length,
          ambassadeurs: d.candidatures.filter((c) => c.type === 'ambassadeur' && c.statut === 'accepte').length,
          fonds: d.fonds.collecte,
          bilans: avecBilan.map((e) => ({ titre: e.titre, date: e.date_texte || e.date_debut, ville: e.ville, dechets_kg: e.dechets_kg, recycles_kg: e.recycles_kg || 0, arbres: e.arbres, sensibilises: e.sensibilises, bilan: e.bilan })) });
      },
      espace: async (slug) => {
        const d = lire(); const code = (window.ODC_CODES_INVITATION || {})[slug];
        const e = d.evenements.find((x) => x.slug === slug && x.publie && (x.visibilite !== 'prive' || (x.code_invitation && x.code_invitation === code)));
        const o = e && d.organisations.find((x) => x.id === e.organisation_id && x.statut === 'active');
        if (!e || !o) return attendre(null);
        const inscrits = (id) => d.participations.filter((p) => p.activite_id === id && p.statut !== 'annule').reduce((a, p) => a + p.personnes, 0);
        return attendre({ id: e.id, slug: e.slug, titre: e.titre, type: e.type, resume: e.resume, description: e.description, date_debut: e.date_debut, date_fin: e.date_fin,
          date_texte: e.date_texte, lieu: e.lieu, ville: e.ville, image: e.image, logo_url: e.logo_url || null,
          couleur: e.couleur || o.couleur, couleur_accent: e.couleur_accent || o.couleur_accent, modules: { mini_app: !!(e.modules && e.modules.mini_app) },
          organisation: { slug: o.slug, nom: o.nom, type: o.type, logo_url: o.logo_url, site_web: o.site_web },
          activites: d.activites.filter((a) => a.evenement_id === e.id && a.publie).sort((x, y) => x.ordre - y.ordre)
            .map((a) => ({ ...a, lien_inscription: a.mode_inscription === 'externe' ? a.lien_inscription : null, inscrits: inscrits(a.id) })) });
      },
      creerParticipationActivite: async (f) => {
        const d = lire(); const a = d.activites.find((x) => x.id === f.activite_id && x.publie);
        const e = a && d.evenements.find((x) => x.id === a.evenement_id && x.publie);
        if (!a || !e) throw erreur('Activité introuvable');
        if (a.mode_inscription !== 'participation') throw erreur("L'inscription à cette activité se fait ailleurs");
        if ((a.fin || a.debut) && new Date(a.fin || a.debut) < new Date()) throw erreur('Cette activité est terminée');
        if (f.consentement !== true) throw erreur("Merci d'accepter la transmission de vos coordonnées à l'organisateur");
        if (!telValide(f.telephone)) throw erreur('Numéro de téléphone invalide');
        const actifs = d.participations.filter((p) => p.activite_id === a.id && p.statut !== 'annule');
        if (actifs.some((p) => chiffres(p.telephone) === chiffres(f.telephone) && p.prenom.toLowerCase() === String(f.prenom || '').trim().toLowerCase()
          && String(p.nom || '').toLowerCase() === String(f.nom || '').trim().toLowerCase())) throw erreur('Vous êtes déjà inscrit à cette activité');
        if (a.places && actifs.reduce((x, p) => x + p.personnes, 0) + 1 > a.places) throw erreur('Il ne reste plus de place');
        const p = { id: uid(), reference: reference('PAR', d.participations), created_at: new Date().toISOString(), evenement_id: e.id, activite_id: a.id,
          nom: texte(f, 'nom', 80, true), prenom: texte(f, 'prenom', 80, true), telephone: texte(f, 'telephone', 20, true), email: texte(f, 'email', 120, false),
          personnes: 1, message: null, statut: 'inscrit' };
        d.participations.unshift(p); ecrire(); return attendre(p.reference);
      },
      creerParticipation: async (f) => {
        if (!['true', 'on', '1', 'oui', 'yes'].includes(String(f.consentement).toLowerCase())) throw erreur("Votre accord pour la transmission de vos coordonnées à l'organisateur est obligatoire");
        const d = lire(); const ev = d.evenements.find((e) => e.id === f.evenement_id && e.publie);
        if (!ev) throw erreur('Événement introuvable');
        if (ev.inscription !== 'participation') throw erreur("L'inscription à cet événement se fait ailleurs");
        if (ev.visibilite === 'prive' && (!ev.code_invitation || f.invitation !== ev.code_invitation)) throw erreur("Cet événement est privé : utilisez le lien d'invitation reçu des organisateurs.");
        const fin = ev.date_fin || ev.date_debut; if (fin && fin < new Date().toISOString().slice(0, 10)) throw erreur('Cet événement est terminé');
        if (ev.inscriptions_fin && Date.now() > new Date(ev.inscriptions_fin).getTime()) throw erreur('Les inscriptions à cet événement sont closes');
        if (!telValide(f.telephone)) throw erreur('Numéro de téléphone invalide');
        let n = Math.max(1, Math.min(parseInt(f.personnes, 10) || 1, 20));
        const actifs = d.participations.filter((p) => p.evenement_id === ev.id && p.statut !== 'annule');
        // Catégories de billets (comme la base, 059) : obligatoire si l'événement en a, pack imposé, places par catégorie.
        let cat = null;
        if (Array.isArray(ev.categories) && ev.categories.length) {
          if (!f.categorie) throw erreur('Choisissez une catégorie de billet.');
          cat = ev.categories.find((c) => c.id === f.categorie);
          if (!cat) throw erreur("Cette catégorie de billet n'existe pas (ou plus) : rechargez la page.");
          if (cat.personnes) n = cat.personnes;
          if (cat.places && actifs.filter((p) => p.categorie === cat.id).reduce((a, p) => a + p.personnes, 0) + n > cat.places) throw erreur('Il ne reste plus assez de places dans la catégorie « ' + cat.nom + ' ».');
        }
        if (actifs.some((p) => chiffres(p.telephone) === chiffres(f.telephone) && p.prenom.toLowerCase() === String(f.prenom || '').trim().toLowerCase())) throw erreur('Vous êtes déjà inscrit à cet événement');
        if (actifs.filter((p) => String(p.email || '').trim().toLowerCase() === String(f.email || '').trim().toLowerCase()).length >= 5) throw erreur('Cette adresse e-mail a déjà 5 billets pour cet événement. Pour inscrire plusieurs personnes, indiquez leur nombre dans un seul billet (jusqu’à 20).');   // même règle que la base (053)
        if (ev.places && actifs.reduce((a, p) => a + p.personnes, 0) + n > ev.places) throw erreur('Il ne reste plus assez de places');
        const p = { id: uid(), reference: reference('PAR', d.participations), created_at: new Date().toISOString(), evenement_id: ev.id,
          nom: texte(f, 'nom', 80, true), prenom: texte(f, 'prenom', 80, true), telephone: texte(f, 'telephone', 20, true), email: texte(f, 'email', 120, false),
          personnes: n, message: texte(f, 'message', 500, false), statut: 'inscrit', categorie: cat ? cat.id : null };
        d.participations.push(p); ecrire(); return attendre(p.reference);
      },
      declarerContribution: async (p) => {
        const d = lire(); const e = d.evenements.find((x) => x.id === p.evenement_id && x.publie);
        if (!e || e.visibilite !== 'prive' || !e.dons_actifs || !e.dons_devise) throw erreur('Les dons ne sont pas ouverts pour cet événement.');
        if (!e.code_invitation || p.invitation !== e.code_invitation) throw erreur("Cet événement est privé : utilisez le lien d'invitation reçu des organisateurs.");
        const m = Math.round(Number(String(p.montant).replace(',', '.')) * 100) / 100; const nom = String(p.nom || '').trim(); const msg = String(p.message || '').trim();
        if (!(m > 0 && m <= 1e8)) throw erreur('Montant invalide.');
        if (nom.length < 1 || nom.length > 80) throw erreur('Indiquez votre nom (80 caractères au plus).');
        if (msg.length > 300) throw erreur('Message : 300 caractères au plus.');
        const moyen = (e.dons_moyens || []).some((x) => x.type === p.moyen) ? p.moyen : null;
        d.contributions = (d.contributions || []).concat([{ id: uid(), evenement_id: e.id, created_at: new Date().toISOString(), nom, montant: m, devise: e.dons_devise, message: msg || null, moyen, recue: false, recue_le: null }]);
        ecrire(); return attendre(null);
      },
      envoyerBillet: async (reference, jeton) => {
        const p = lire().participations.find((x) => x.reference === reference && x.jeton_demo === jeton);
        return attendre(p && p.email ? { ok: true, demo: true } : { ok: false, raison: p ? 'sans_email' : 'invalide' });
      },
      creerBillet: async (f) => {
        const ref = await moteur.creerParticipation(f);
        const b = new Uint8Array(32); crypto.getRandomValues(b); const jeton = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
        const d = lire(); const p = d.participations.find((x) => x.reference === ref); p.jeton_demo = jeton;
        const cpt = f.lier_compte && d.compteActif && (d.comptes || {})[d.compteActif];
        if (cpt) cpt.billets.push({ reference: ref, jeton, prenom: p.prenom, personnes: p.personnes || 1, evenement_id: p.evenement_id });
        ecrire();
        return { reference: ref, jeton };
      },
      pointerBillet: async (code, evenement, tel4) => {
        const d = lire(); if (!d.staff) throw erreur("Accès réservé à l'équipe d'accueil de cet événement");
        const c = String(code || '').trim(); let p = null; let autre = false;
        const m = /^ODC\|B\|([0-9a-f]{64})\|?$/.exec(c);
        if (m) { p = d.participations.find((x) => x.jeton_demo === m[1] && x.evenement_id === evenement); autre = !p && d.participations.some((x) => x.jeton_demo === m[1]); }
        let manuel = false;
        if (!m && /^PAR-[A-Z0-9]{4,12}$/i.test(c)) { manuel = true; p = d.participations.find((x) => x.reference === c.toUpperCase() && x.evenement_id === evenement); autre = false; }   // saisie manuelle : pas d'indication « autre événement » (042)
        let res;
        const t4 = chiffres(tel4 || ''); d.essais = d.essais || {};
        if (manuel && p && (d.essais[p.id] || 0) >= 5) res = 'bloque';
        else if (manuel && p && (t4.length !== 4 || chiffres(p.telephone).slice(-4) !== t4)) { d.essais[p.id] = (d.essais[p.id] || 0) + 1; res = 'verification'; }
        else if (!p) res = autre ? 'autre_evenement' : 'invalide';
        else if (p.statut === 'annule') res = 'annule';
        else if (p.bloque) res = 'desactive';
        else if (finBilletsDemo(d.evenements.find((x) => x.id === evenement))) res = 'expire';
        else if (p.arrivee_le) res = 'deja';
        else { p.arrivee_le = new Date().toISOString(); p.statut = 'present'; res = 'accepte'; }
        d.pointages = (d.pointages || []).concat([{ id: 'pt-' + Date.now() + Math.random(), le: new Date().toISOString(), evenement_id: evenement, reference: p ? p.reference : null, prenom: p ? p.prenom : null, nom: p ? p.nom : null, resultat: res, agent: 'demo@odyssee-env.org' }]).slice(-200);
        if (res === 'accepte' && p) p.agent_demo = 'demo@odyssee-env.org';
        ecrire(); const ok = p && (res === 'accepte' || res === 'deja');
        return attendre({ resultat: res, prenom: ok ? p.prenom : null, initiale: ok ? p.nom.slice(0, 1) : null, personnes: ok ? p.personnes : null, reference: ok ? p.reference : null, arrivee_le: ok ? p.arrivee_le : null });
      },
      pointageResume: async (evenement) => {
        const d = lire(); if (!d.staff) throw erreur("Accès réservé à l'équipe d'accueil de cet événement");
        const l = d.participations.filter((x) => x.evenement_id === evenement && x.statut !== 'annule');
        return attendre({ inscrits: l.reduce((a, x) => a + x.personnes, 0), presents: l.filter((x) => x.arrivee_le).reduce((a, x) => a + x.personnes, 0), billets: l.length, pointes: l.filter((x) => x.arrivee_le).length });
      },
      accueilDirect: async (evenement, depuis) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const l = d.participations.filter((x) => x.evenement_id === evenement && x.statut !== 'annule'); const t = depuis ? new Date(depuis).getTime() : Date.now() - 864e5;
        return { curseur: new Date(Date.now() - 15000).toISOString(),
          compteurs: { inscrits: l.reduce((a, x) => a + x.personnes, 0), presents: l.filter((x) => x.arrivee_le).reduce((a, x) => a + x.personnes, 0), billets: l.length, pointes: l.filter((x) => x.arrivee_le).length },
          arrivees: l.filter((x) => x.arrivee_le && new Date(x.arrivee_le).getTime() > t).sort((a, b) => String(b.arrivee_le).localeCompare(String(a.arrivee_le))).slice(0, 30)
            .map((x) => ({ reference: x.reference, prenom: x.prenom, nom: x.nom, personnes: x.personnes, arrivee_le: x.arrivee_le, agent: x.agent_demo || null })),
          refus: (d.pointages || []).filter((x) => x.evenement_id === evenement && !['accepte', 'entree_manuelle', 'entree_annulee'].includes(x.resultat) && new Date(x.le).getTime() > t).reverse().slice(0, 20),
          agents: (() => { const m = {}; (d.pointages || []).filter((x) => x.evenement_id === evenement).forEach((x) => { const a = m[x.agent] = m[x.agent] || { agent: x.agent, entrees: 0, refus: 0 }; if (['accepte', 'entree_manuelle'].includes(x.resultat)) a.entrees++; else if (x.resultat !== 'entree_annulee') a.refus++; }); return Object.values(m).sort((a, b) => b.entrees - a.entrees); })() };
      },
      connecte: async () => attendre(!!lire().staff),
      // Démonstration : le compte de démonstration est « owner » de tous les événements.
      connexionEquipe: async (email, mdp) => { await moteur.connexion(email, mdp); return attendre('owner'); },
      monRole: async () => attendre(lire().staff ? 'owner' : null),
      mesEvenementsOrganisateur: async () => attendre([]),
      orgTableau: async (evenement) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const e = d.evenements.find((x) => x.id === evenement); if (!e) throw erreur('Événement introuvable');
        const o = d.organisations.find((x) => x.id === e.organisation_id);
        const ps = d.participations.filter((x) => x.evenement_id === evenement); const ok = ps.filter((x) => x.statut !== 'annule');
        const somme = (l) => l.reduce((a, x) => a + x.personnes, 0);
        return attendre({ role: 'owner',
          evenement: { id: e.id, slug: e.slug, titre: e.titre, type: e.type, publie: e.publie, resume: e.resume, description: e.description, date_texte: e.date_texte,
            lieu: e.lieu, ville: e.ville, date_debut: e.date_debut, places: e.places, couleur: e.couleur, couleur_accent: e.couleur_accent, logo_url: e.logo_url || null, organisation: o ? o.nom : null, categories: categoriesPubliques(d, e) || [],
            visibilite: e.visibilite || 'public', code_invitation: e.visibilite === 'prive' ? e.code_invitation : null, dons_actifs: !!e.dons_actifs, dons_devise: e.dons_devise || null, dons_instructions: e.dons_instructions || null, dons_moyens: e.dons_moyens || [] },
          totaux: { inscriptions: ok.length, personnes: somme(ok), presents: somme(ok.filter((x) => x.arrivee_le)), annulees: ps.length - ok.length,
            dernieres_24h: ok.filter((x) => Date.now() - new Date(x.created_at) < 864e5).length },
          activites: d.activites.filter((a) => a.evenement_id === evenement).sort((x, y) => x.ordre - y.ordre).map((a) => ({ ...a,
            inscrits: somme(ok.filter((x) => x.activite_id === a.id)), presents: somme(ok.filter((x) => x.activite_id === a.id && x.arrivee_le)) })) });
      },
      orgStatistiques: async (evenement) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const ps = d.participations.filter((x) => x.evenement_id === evenement); const ok = ps.filter((x) => x.statut !== 'annule');
        const jourLocal = (v) => new Date(v).toLocaleDateString('sv-SE');   // AAAA-MM-JJ, fuseau du navigateur
        const parJour = {}; const parHeure = {};
        ok.filter((x) => Date.now() - new Date(x.created_at) < 90 * 864e5).forEach((x) => {
          const j = jourLocal(x.created_at); const c = parJour[j] || (parJour[j] = { jour: j, inscriptions: 0, personnes: 0 }); c.inscriptions += 1; c.personnes += x.personnes;
        });
        ok.filter((x) => x.arrivee_le).forEach((x) => {
          const j = jourLocal(x.arrivee_le); const h = new Date(x.arrivee_le).getHours(); const k = j + ' ' + h;
          const c = parHeure[k] || (parHeure[k] = { jour: j, heure: h, personnes: 0 }); c.personnes += x.personnes;
        });
        const somme = (l) => l.reduce((a, x) => a + x.personnes, 0);
        const dates = ok.map((x) => x.created_at).sort();
        return attendre({ role: 'owner', fuseau: fuseauLocal(),
          par_jour: Object.values(parJour).sort((x, y) => (x.jour < y.jour ? -1 : 1)),
          arrivees_par_heure: Object.values(parHeure).sort((x, y) => (x.jour + String(x.heure).padStart(2, '0') < y.jour + String(y.heure).padStart(2, '0') ? -1 : 1)),
          totaux: { inscriptions: ok.length, personnes: somme(ok), presents: somme(ok.filter((x) => x.arrivee_le)), annulees: ps.length - ok.length,
            avec_email: ok.filter((x) => x.email).length, consentements: ok.filter((x) => x.consentement_le).length,
            premiere: dates[0] || null, derniere: dates[dates.length - 1] || null },
          par_categorie: ((d.evenements.find((x) => x.id === evenement) || {}).categories || []).map((c) => { const l = ok.filter((x) => x.categorie === c.id);
            return { id: c.id, nom: c.nom, places: c.places || null, inscriptions: l.length, personnes: somme(l), presents: somme(l.filter((x) => x.arrivee_le)) }; }) });
      },
      orgInscrits: async (evenement, recherche, decalage) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const q = String(recherche || '').trim().toLowerCase(); const qc = chiffres(q);
        const l = d.participations.filter((p) => p.evenement_id === evenement && (!q || [p.reference, p.nom, p.prenom, p.email || ''].some((v) => String(v).toLowerCase().includes(q)) || (qc && chiffres(p.telephone).includes(qc))))
          .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
        const titre = (id) => { const a = d.activites.find((x) => x.id === id); return a ? a.titre : null; };
        const cats = (d.evenements.find((x) => x.id === evenement) || {}).categories || [];
        const nomCat = (id) => { if (!id) return null; const c = cats.find((x) => x.id === id); return c ? c.nom : id; };
        const page = l.slice(Math.max(0, decalage || 0), Math.max(0, decalage || 0) + (window.ODC_PAGE_DEMO || 1000));
        return attendre({ total: l.length, lignes: page.map((p) => ({ reference: p.reference, created_at: p.created_at, prenom: p.prenom, nom: p.nom, telephone: p.telephone,
          email: p.email, personnes: p.personnes, statut: p.statut, activite: titre(p.activite_id), arrivee_le: p.arrivee_le || null, bloque: !!p.bloque, categorie: nomCat(p.categorie), ajoute: !!p.ajout_equipe })) });
      },
      orgAjouterInvite: async (evenement, p) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const c = champsInvite(p), e = d.evenements.find((x) => x.id === evenement), deja = d.participations.find((x) => x.id === p.cle);
        if (deja) return attendre({ reference: deja.reference, arrivee_le: deja.arrivee_le || null, deja: true, depasse: false });
        const arr = p.present ? p.arrivee_le || new Date().toISOString() : null; if (arr && new Date(arr).getTime() > Date.now() + 3e5) throw erreur("L'heure d'arrivée ne correspond pas à l'événement");
        const n = { ...c, id: p.cle || 'i' + Date.now(), reference: reference('PAR', d.participations), created_at: new Date().toISOString(), evenement_id: evenement, statut: arr ? 'present' : 'inscrit', arrivee_le: arr, categorie: p.categorie || null, ajout_equipe: true };
        d.participations.push(n); ecrire(); const t = d.participations.filter((x) => x.evenement_id === evenement && x.statut !== 'annule').reduce((a, x) => a + (x.personnes || 1), 0);
        return attendre({ reference: n.reference, arrivee_le: arr, deja: false, depasse: !!(e && e.places && t > e.places) });
      },
      orgCompleterInvite: async (evenement, r, p) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const x = d.participations.find((y) => y.evenement_id === evenement && y.reference === r); if (!x) throw erreur('Inscription introuvable');
        if (!x.ajout_equipe) throw erreur("Cette personne s'est inscrite elle-même : ses informations ne se modifient pas ici");
        Object.assign(x, champsInvite(p)); ecrire(); return attendre({ reference: r });
      },
      // Relu à chaque appel (et non gardé en mémoire) : deux onglets de démonstration se voient, comme deux appareils.
      planSalle: async (evenement) => {
        if (!lire().staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const p = plansDemo()[evenement]; return attendre({ role: 'owner', plan: p ? p.plan : null, version: p ? p.version : 0 });
      },
      enregistrerPlanSalle: async (evenement, plan, version) => {
        if (!lire().staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const l = plansDemo(); const p = l[evenement]; const v = version || 0;
        if ((p ? p.version : 0) !== v) return attendre({ conflit: true, version: p ? p.version : 0, plan: p ? p.plan : null });
        l[evenement] = { plan, version: v + 1 }; try { localStorage.setItem('odc_demo_plans', JSON.stringify(l)); } catch (e) { /* mémoire seule */ }
        return attendre({ conflit: false, version: v + 1 });
      },
      orgMarquerEntree: async (evenement, ref, entree) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const p = d.participations.find((x) => x.evenement_id === evenement && x.reference === String(ref || '').toUpperCase());
        if (!p) throw erreur('Inscription introuvable');
        if (entree) {
          if (p.statut === 'annule') throw erreur('Cette inscription est annulée');
          if (p.bloque) throw erreur('Ce billet est bloqué : débloquez-le d\'abord');
          if (!p.arrivee_le) { p.arrivee_le = new Date().toISOString(); p.statut = 'present'; }
        } else if (p.arrivee_le) { p.arrivee_le = null; if (p.statut === 'present') p.statut = 'inscrit'; }
        ecrire(); return attendre({ reference: p.reference, statut: p.statut, arrivee_le: p.arrivee_le || null, bloque: !!p.bloque });
      },
      orgBloquerBillet: async (evenement, ref, bloque) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const p = d.participations.find((x) => x.evenement_id === evenement && x.reference === String(ref || '').toUpperCase());
        if (!p) throw erreur('Inscription introuvable');
        p.bloque = !!bloque; ecrire(); return attendre({ reference: p.reference, statut: p.statut, arrivee_le: p.arrivee_le || null, bloque: p.bloque });
      },
      orgRenvoyerBillet: async (evenement, ref) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const p = d.participations.find((x) => x.evenement_id === evenement && x.reference === String(ref).trim().toUpperCase());
        if (!p) throw erreur('Inscription introuvable');
        if (p.statut === 'annule') throw erreur('Cette inscription est annulée : pas de billet à renvoyer');
        const b = new Uint8Array(32); crypto.getRandomValues(b); p.jeton_demo = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(''); ecrire();
        return attendre({ reference: p.reference, jeton: p.jeton_demo, prenom: p.prenom, telephone: p.telephone, email: p.email || null });
      },
      billetPublic: async (ref, jeton) => {
        const d = lire(); const p = d.participations.find((x) => x.reference === String(ref || '').trim().toUpperCase() && x.jeton_demo && x.jeton_demo === jeton);
        if (!p) return attendre({ valide: false });
        const e = d.evenements.find((x) => x.id === p.evenement_id) || {};
        return attendre({ valide: true, reference: p.reference, prenom: p.prenom, personnes: p.personnes, annule: p.statut === 'annule', present: !!p.arrivee_le,
          evenement: { id: e.id, slug: e.slug || null, titre: e.titre } });
      },
      orgAnnuler: async (evenement, ref) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const p = d.participations.find((x) => x.evenement_id === evenement && x.reference === String(ref).trim().toUpperCase() && x.statut !== 'annule');
        if (!p) throw erreur('Inscription introuvable ou déjà annulée');
        p.statut = 'annule'; ecrire(); return attendre(null);
      },
      orgModifierEvenement: async (evenement, p) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const e = d.evenements.find((x) => x.id === evenement); if (!e) throw erreur('Événement introuvable');
        if (!e.organisation_id || e.inscription === 'course20km') throw erreur("Cet événement est géré par L'Odyssée : contactez l'équipe pour le modifier");
        const places = p.places ? parseInt(p.places, 10) : null;
        const inscrits = d.participations.filter((x) => x.evenement_id === e.id && x.statut !== 'annule').reduce((a, x) => a + (x.personnes || 1), 0);
        if (places != null && places < inscrits) throw erreur(`Il y a déjà ${inscrits} personnes inscrites : le nombre de places ne peut pas être plus petit`);
        if (p.inscriptions_fin && p.date_debut && new Date(p.inscriptions_fin).getTime() > new Date(p.date_debut).getTime() + 36 * 3600e3) throw erreur("La date limite d'inscription doit précéder l'événement");
        Object.assign(e, { titre: texte(p, 'titre', 140, true), date_debut: p.date_debut, heure_debut: p.heure_debut || null, lieu: texte(p, 'lieu', 140, false) || e.lieu,
          ville: texte(p, 'ville', 80, false), places, inscriptions_fin: p.inscriptions_fin || null });
        ecrire(); return attendre(null);
      },
      orgModifierVisibilite: async (evenement, vis, nouveau) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const e = d.evenements.find((x) => x.id === evenement); if (!e) throw erreur('Événement introuvable');
        if (!['public', 'prive'].includes(vis)) throw erreur('Visibilité : public ou privé.');
        e.visibilite = vis;
        if (vis === 'prive' && (!e.code_invitation || nouveau)) { const b = new Uint8Array(12); crypto.getRandomValues(b); e.code_invitation = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(''); }
        ecrire(); return attendre({ visibilite: vis, code_invitation: vis === 'prive' ? e.code_invitation : null });
      },
      orgModifierDons: async (evenement, actifs, devise, instructions, moyens) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const e = d.evenements.find((x) => x.id === evenement); if (!e) throw erreur('Événement introuvable');
        const dev = String(devise || '').toUpperCase(); const ins = String(instructions || '').trim();
        const moy = moyensPaiementDemo(moyens);
        if (ins.length > 500) throw erreur('Instructions : 500 caractères au plus.');
        if (actifs && !['XAF', 'XOF', 'EUR', 'USD', 'CDF', 'GBP', 'CHF', 'CAD'].includes(dev)) throw erreur('Choisissez la devise des dons.');
        if (actifs && !moy.length && ins.length < 5) throw erreur('Ajoutez au moins un moyen de paiement (ou expliquez comment verser le don).');
        e.dons_actifs = !!actifs; e.dons_devise = dev || null; e.dons_instructions = ins || null; e.dons_moyens = moy.length ? moy : null; ecrire(); return attendre(null);
      },
      orgContributions: async (evenement) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const l = (d.contributions || []).filter((c) => c.evenement_id === evenement).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
        const t = {}; l.forEach((c) => { const x = t[c.devise] || (t[c.devise] = { devise: c.devise, annonce: 0, recu: 0, nombre: 0 }); x.annonce += c.montant; x.nombre += 1; if (c.recue) x.recu += c.montant; });
        return attendre({ lignes: l, totaux: Object.values(t) });
      },
      orgMarquerContribution: async (evenement, id, recue) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const c = (d.contributions || []).find((x) => x.id === id && x.evenement_id === evenement); if (!c) throw erreur('Don introuvable');
        c.recue = !!recue; c.recue_le = recue ? new Date().toISOString() : null; ecrire(); return attendre(null);
      },
      orgModifierCategories: async (evenement, liste) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const e = d.evenements.find((x) => x.id === evenement); if (!e) throw erreur('Événement introuvable');
        if (liste && liste.length > 8) throw erreur('Au plus 8 catégories par événement.');
        const ids = []; const res = (liste || []).map((c) => {
          const id = String(c.id || '').trim().toLowerCase(); const nom = String(c.nom || '').trim(); const desc = String(c.description || '').trim() || null;
          const places = c.places === '' || c.places == null ? null : Number(c.places); const pers = c.personnes === '' || c.personnes == null ? null : Number(c.personnes);
          if (!/^[a-z0-9-]{1,30}$/.test(id) || ids.includes(id)) throw erreur('Identifiant de catégorie invalide ou en double');
          if (nom.length < 1 || nom.length > 40) throw erreur('Nom de catégorie : 1 à 40 caractères.');
          if (desc && desc.length > 120) throw erreur('Description de catégorie : 120 caractères au plus.');
          if (places != null && !(Number.isInteger(places) && places >= 1 && places <= 100000)) throw erreur("Places d'une catégorie : de 1 à 100 000.");
          if (pers != null && !(Number.isInteger(pers) && pers >= 1 && pers <= 20)) throw erreur('Personnes par billet : de 1 à 20.');
          ids.push(id); return { id, nom, description: desc, places, personnes: pers };
        });
        const reste = d.participations.filter((x) => x.evenement_id === evenement && x.statut !== 'annule' && x.categorie && !ids.includes(x.categorie));
        if (reste.length) throw erreur('Impossible de retirer une catégorie qui a des inscrits (' + [...new Set(reste.map((x) => x.categorie))].join(', ') + '). Renommez-la plutôt.');
        e.categories = res.length ? res : null; ecrire(); return attendre(res);
      },
      orgModifierRaccourci: async (evenement, r) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const e = (d.evenements || []).find((x) => x.id === evenement);
        if (!e) throw erreur('Événement introuvable');
        const v = String(r || '').trim().toLowerCase() || null;
        if (v && !/^[a-z0-9]{3,20}$/.test(v)) throw erreur('Lien court : 3 à 20 caractères, lettres minuscules et chiffres seulement (sans espace ni accent).');
        if (v && (d.evenements || []).some((x) => x.id !== evenement && (x.raccourci === v || x.slug === v))) throw erreur('Ce lien court est déjà pris : choisissez-en un autre.');
        e.raccourci = v; ecrire(); return attendre(v);
      },
      orgModifierLienWhatsapp: async (evenement, lien) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const l = String(lien || '').trim();
        if (l && !RX_WA.test(l)) throw erreur("Lien WhatsApp invalide : collez le lien d'invitation du groupe (https://chat.whatsapp.com/…) ou de la chaîne (https://whatsapp.com/channel/…)");
        const e = d.evenements.find((x) => x.id === evenement); if (!e) throw erreur('Événement introuvable');
        e.modules = Object.assign({}, e.modules || {}); if (l) e.modules.lien_whatsapp = l; else delete e.modules.lien_whatsapp;
        ecrire(); return attendre(null);
      },
      orgDupliquerEvenement: async (evenement, p) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const e = d.evenements.find((x) => x.id === evenement); if (!e) throw erreur('Événement introuvable');
        if (!p.date_debut || p.date_debut < new Date().toISOString().slice(0, 10)) throw erreur('La date est déjà passée');
        const titre = texte(p, 'titre', 140, false) || e.titre;
        let slug = titre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'evenement';
        while (d.evenements.some((x) => x.slug === slug)) slug += '-2';
        const n = Object.assign({}, e, { id: uid(), titre, slug, date_debut: p.date_debut, date_fin: null, date_texte: null, heure_debut: p.heure_debut || e.heure_debut || null, inscriptions_fin: null, publie: true });
        d.evenements.push(n); ecrire(); return attendre({ id: n.id, slug });
      },
      orgModifierEspace: async (evenement, p) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet événement');
        const coul = (c, m) => { c = String(c || '').trim(); if (c && !/^#[0-9A-Fa-f]{6}$/.test(c)) throw erreur(m); return c || null; };
        const c = coul(p.couleur, 'Couleur invalide (format #RRVVBB)'); const a = coul(p.couleur_accent, "Couleur d'accent invalide (format #RRVVBB)");
        const logo = String(p.logo_url || '').trim(); if (logo && (!/^https:\/\/[^\s\/]+\.[^\s]+$/.test(logo) || logo.length > 500)) throw erreur('Le logo doit être une adresse https:// complète');
        const e = d.evenements.find((x) => x.id === evenement);
        Object.assign(e, { resume: texte(p, 'resume', 300, false), description: texte(p, 'description', 5000, false), date_texte: texte(p, 'date_texte', 80, false),
          lieu: texte(p, 'lieu', 140, false), couleur: c, couleur_accent: a, logo_url: logo || null });
        ecrire(); return attendre(null);
      },
      enregistrerActivite: async (p) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet espace');
        let a = p.id && d.activites.find((x) => x.id === p.id);
        if (!a) { a = { id: 'act-' + uid(), evenement_id: p.evenement_id, created_at: new Date().toISOString() }; d.activites.push(a); }
        if (p.mode_inscription === 'externe' && !/^https:\/\//.test(String(p.lien_inscription || ''))) throw erreur("Indiquez le lien d'inscription (https://)");
        Object.assign(a, { type: p.type, titre: texte(p, 'titre', 140, true), resume: texte(p, 'resume', 300, false), description: texte(p, 'description', 5000, false),
          debut: p.debut || null, fin: p.fin || null, date_texte: texte(p, 'date_texte', 80, false), lieu: texte(p, 'lieu', 140, false), en_ligne: !!p.en_ligne,
          mode_inscription: p.mode_inscription || 'participation', lien_inscription: p.mode_inscription === 'externe' ? p.lien_inscription : null,
          places: p.places ? parseInt(p.places, 10) : null, gratuit: p.gratuit !== false, ordre: parseInt(p.ordre || 0, 10) || 0, publie: !!p.publie });
        ecrire(); return attendre(a.id);
      },
      supprimerActivite: async (id) => {
        const d = lire(); if (!d.staff) throw erreur('Accès réservé aux organisateurs de cet espace');
        if (d.participations.some((p) => p.activite_id === id)) throw erreur('Impossible de supprimer une activité qui a des inscriptions : retirez-la du programme à la place');
        d.activites = d.activites.filter((x) => x.id !== id); ecrire(); return attendre(null);
      },
      creerCandidature: async (f) => {
        const d = lire(); if (!['ambassadeur', 'projet', 'partenaire'].includes(f.type)) throw erreur('Type invalide');
        if (!telValide(f.telephone)) throw erreur('Numéro de téléphone invalide');
        const pre = { ambassadeur: 'AMB', projet: 'PRJ', partenaire: 'PTN' }[f.type];
        const c = { id: uid(), reference: reference(pre, d.candidatures), created_at: new Date().toISOString(), type: f.type, nom: texte(f, 'nom', 80, true),
          prenom: texte(f, 'prenom', 80, false), organisation: texte(f, 'organisation', 120, false), telephone: texte(f, 'telephone', 20, true),
          email: texte(f, 'email', 120, false), ville: texte(f, 'ville', 80, false), titre: texte(f, 'titre', 140, false), message: texte(f, 'message', 3000, true), statut: 'nouveau' };
        d.candidatures.push(c); ecrire(); return attendre(c.reference);
      },
      evenementsAdmin: async () => { exigerStaff(); return attendre(lire().evenements.slice().reverse()); },
      organisationsAdmin: async () => { exigerStaff(); return attendre(lire().organisations.slice()); },
      participations: async () => { exigerStaff(); return attendre(lire().participations.slice().reverse()); },
      candidatures: async () => { exigerStaff(); return attendre(lire().candidatures.slice().reverse()); },
      groupesAdmin: async () => { exigerStaff(); return attendre(lire().groupes.slice()); },
      contenusAdmin: async () => { exigerStaff(); return attendre(lire().contenus.slice().reverse()); },
      enregistrerEvenement: async (p) => {
        exigerStaff(); const d = lire();
        if (!p.titre || !String(p.titre).trim()) throw erreur('Titre obligatoire');
        if (p.lien && !/^https:\/\//.test(p.lien)) throw erreur('Le lien doit commencer par https://');
        let e = p.id && d.evenements.find((x) => x.id === p.id);
        if (!e) { e = { id: uid(), created_at: new Date().toISOString() }; d.evenements.push(e); }
        const num = (v) => (v === '' || v == null ? 0 : Math.max(0, Number(v) || 0));
        Object.assign(e, { rubrique: p.rubrique, type: p.type, titre: String(p.titre).trim(), resume: p.resume || null, description: p.description || null,
          date_debut: p.date_debut || null, date_fin: p.date_fin || null, date_texte: p.date_texte || null, lieu: p.lieu || null, ville: p.ville || null,
          inscription: p.inscription || 'participation', lien: p.lien || null, places: p.places ? parseInt(p.places, 10) : null, publie: !!p.publie,
          slug: p.slug || null, couleur: p.couleur || null, couleur_accent: p.couleur_accent || null, hero: p.hero || null,
          dechets_kg: num(p.dechets_kg), recycles_kg: num(p.recycles_kg), arbres: Math.round(num(p.arbres)), sensibilises: Math.round(num(p.sensibilises)), bilan: p.bilan || null,
          image: p.image && /^(https:\/\/|images\/)/.test(p.image) ? p.image : null,
          lat: p.lat === '' || p.lat == null ? null : Number(p.lat), lng: p.lng === '' || p.lng == null ? null : Number(p.lng) });
        ecrire(); return attendre(e.id);
      },
      supprimerEvenement: async (id) => { exigerStaff(); const d = lire(); d.evenements = d.evenements.filter((e) => e.id !== id); d.participations = d.participations.filter((p) => p.evenement_id !== id); ecrire(); return attendre(); },
      majParticipation: async (id, statut) => { exigerStaff(); trouve(lire().participations, id).statut = statut; ecrire(); return attendre(); },
      majCandidature: async (id, statut) => { exigerStaff(); trouve(lire().candidatures, id).statut = statut; ecrire(); return attendre(); },
      enregistrerGroupe: async (p) => {
        exigerStaff(); const d = lire();
        if (!p.nom || !p.ville) throw erreur('Nom et ville obligatoires');
        if (p.lien && !/^https:\/\//.test(p.lien)) throw erreur('Le lien doit commencer par https://');
        let g = p.id && d.groupes.find((x) => x.id === p.id);
        if (!g) { g = { id: uid(), created_at: new Date().toISOString() }; d.groupes.push(g); }
        Object.assign(g, { nom: p.nom.trim(), ville: p.ville.trim(), description: p.description || null, lien: p.lien || null, publie: p.publie !== false });
        ecrire(); return attendre(g.id);
      },
      supprimerGroupe: async (id) => { exigerStaff(); const d = lire(); d.groupes = d.groupes.filter((g) => g.id !== id); ecrire(); return attendre(); },
      enregistrerContenu: async (p) => {
        exigerStaff(); const d = lire();
        if (!p.titre || !String(p.titre).trim()) throw erreur('Titre obligatoire');
        if (p.lien && !/^https:\/\//.test(p.lien)) throw erreur('Le lien doit commencer par https://');
        if (p.type === 'quiz') {
          if (!Array.isArray(p.quiz) || !p.quiz.length || p.quiz.length > 30) throw erreur('Quiz : 1 à 30 questions');
          if (p.quiz.some((q) => !Array.isArray(q.choix) || q.choix.length < 2 || q.choix.length > 6 || !(q.bonne >= 0 && q.bonne < q.choix.length))) throw erreur('Quiz : chaque question a 2 à 6 réponses et une bonne réponse');
        }
        let c = p.id && d.contenus.find((x) => x.id === p.id);
        if (!c) { c = { id: uid(), created_at: new Date().toISOString() }; d.contenus.push(c); }
        Object.assign(c, { type: p.type, theme: p.theme || null, titre: String(p.titre).trim(), resume: p.resume || null, corps: p.corps || null, lien: p.lien || null,
          quiz: p.type === 'quiz' ? p.quiz : null, publie: !!p.publie });
        ecrire(); return attendre(c.id);
      },
      supprimerContenu: async (id) => { exigerStaff(); const d = lire(); d.contenus = d.contenus.filter((c) => c.id !== id); ecrire(); return attendre(); },
      // Carte (démonstration : positions simulées par l'écran)
      points: async () => attendre(lire().points.filter((p) => p.publie)),
      suiviEtat: async () => attendre({ actif: !!lire().suivi.actif, simulation: true }),
      partagerPosition: async () => attendre(),
      arreterPosition: async () => attendre(),
      positions: async () => attendre([]),
      urlPhoto: (chemin) => chemin,
      // Fil d'actualité
      creerPublication: async (f, blob, dataUrl) => {
        exigerStaff();   // seule l'équipe publie dans le fil
        const d = lire();
        const x = { id: uid(), created_at: new Date().toISOString(), appareil: f.appareil, auteur: texte(f, 'auteur', 80, false) || "L'Odyssée de l'environnement", ville: texte(f, 'ville', 80, false),
          categorie: f.categorie || 'communaute', evenement_id: f.evenement_id || null, texte: texte(f, 'texte', 1000, false), lieu: texte(f, 'lieu', 120, false), photo: dataUrl, statut: 'publie' };
        d.publications.push(x);
        try { localStorage.setItem(CLE, JSON.stringify(d)); } catch (e) { d.publications.pop(); throw erreur('Mémoire du navigateur pleine : supprimez des publications de démonstration ou touchez « Tout effacer ».'); }
        return attendre(x.id);
      },
      fil: async (cat, app) => {
        const d = lire();
        return attendre(d.publications.filter((x) => (x.statut === 'publie' || (x.statut === 'en_attente' && x.appareil === app)) && (!cat || x.categorie === cat))
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((x) => ({ ...x, aimes: d.reactions.filter((r) => r.pub === x.id).length, commentaires: d.commentaires.filter((c) => c.pub === x.id && c.statut === 'publie').length,
            j_aime: d.reactions.some((r) => r.pub === x.id && r.app === app), a_moi: x.appareil === app })));
      },
      commentaires: async (id) => attendre(lire().commentaires.filter((c) => c.pub === id && c.statut === 'publie').map((c) => ({ id: c.id, created_at: c.created_at, auteur: c.auteur, texte: c.texte }))),
      aimer: async (id, app) => {
        const d = lire(); const x = d.publications.find((p) => p.id === id && p.statut === 'publie'); if (!x) throw erreur('Publication introuvable');
        const i = d.reactions.findIndex((r) => r.pub === id && r.app === app);
        if (i >= 0) d.reactions.splice(i, 1); else d.reactions.push({ pub: id, app });
        ecrire(); return attendre(d.reactions.filter((r) => r.pub === id).length);
      },
      commenter: async (id, app, auteur, txt) => {
        const d = lire(); if (!d.publications.some((p) => p.id === id && p.statut === 'publie')) throw erreur('Publication introuvable');
        txt = String(txt || '').trim(); if (!txt || txt.length > 500) throw erreur('Commentaire vide ou trop long');
        d.commentaires.push({ id: uid(), pub: id, app, auteur: String(auteur || 'Membre').slice(0, 80), texte: txt, created_at: new Date().toISOString(), statut: 'publie' });
        ecrire(); return attendre();
      },
      signaler: async (id, app) => {
        const d = lire(); if (!d.signalements.some((s2) => s2.pub === id && s2.app === app)) d.signalements.push({ pub: id, app });
        // Plus de masquage automatique (054) : l'équipe décide dans l'espace organisateurs.
        ecrire(); return attendre();
      },
      publicationsAdmin: async () => {
        exigerStaff(); const d = lire();
        return attendre(d.publications.map((x) => ({ ...x, signalements: d.signalements.filter((s2) => s2.pub === x.id).length,
          commentaires: d.commentaires.filter((c) => c.pub === x.id).map((c) => ({ id: c.id, auteur: c.auteur, texte: c.texte, statut: c.statut })) }))
          .sort((a, b) => (b.statut === 'en_attente') - (a.statut === 'en_attente') || b.created_at.localeCompare(a.created_at)));
      },
      modererPublication: async (id, statut) => { exigerStaff(); trouve(lire().publications, id).statut = statut; ecrire(); return attendre(); },
      masquerCommentaire: async (id) => { exigerStaff(); trouve(lire().commentaires, id).statut = 'masque'; ecrire(); return attendre(); },
      reglerSuivi: async (actif) => { exigerStaff(); lire().suivi = { actif: !!actif }; ecrire(); return attendre(); },
      pointsAdmin: async () => { exigerStaff(); return attendre(lire().points.slice()); },
      enregistrerPoint: async (p) => {
        exigerStaff(); const d = lire(); const lat = Number(p.lat); const lng = Number(p.lng);
        if (!p.nom || !(lat >= -90 && lat <= 90) || !(lng >= -180 && lng <= 180) || p.lat === '' || p.lng === '') throw erreur('Nom, latitude et longitude obligatoires');
        let x = p.id && d.points.find((o) => o.id === p.id);
        if (!x) { x = { id: uid(), created_at: new Date().toISOString() }; d.points.push(x); }
        Object.assign(x, { nom: p.nom.trim(), type: p.type || 'collecte', adresse: p.adresse || null, horaires: p.horaires || null, lat, lng, publie: p.publie !== false });
        ecrire(); return attendre(x.id);
      },
      supprimerPoint: async (id) => { exigerStaff(); const d = lire(); d.points = d.points.filter((o) => o.id !== id); ecrire(); return attendre(); },
      reinitialiser: () => { memoire = vide(); ecrire(); }
    };
    return moteur;
  }

  // ------------------------------------------------------------------
  // Moteur « indisponible » : les réglages ou la bibliothèque n'ont pas été chargés.
  // On ne bascule jamais en démonstration à la place : un visiteur pourrait croire
  // son inscription et son paiement enregistrés alors que rien n'arriverait en base.
  // ------------------------------------------------------------------
  function moteurIndisponible() {
    const message = 'Connexion au serveur impossible. Réessayez depuis un autre réseau.';
    // mode et urlPhoto sont synchrones (app.js les lit directement) : on les fournit
    // tels quels pour qu'aucune méthode synchrone ne devienne une promesse. Toutes les
    // autres fonctions (réseau) rejettent avec un message clair. En pratique ce moteur
    // n'est pas atteint : le portail de index.html ne charge pas app.js dans cet état.
    const base = { mode: 'indisponible', urlPhoto: (chemin) => chemin };
    return new Proxy(base, {
      get(cible, nom) {
        if (nom in cible) return cible[nom];
        if (typeof nom === 'symbol') return undefined;
        return async () => { throw erreur(message); };
      }
    });
  }

  window.ODC_DATA = {
    finBillets,
    creer() {
      if (C && C.supabaseUrl && C.supabaseAnonKey && window.supabase) return moteurSupabase();
      // La démonstration doit être demandée explicitement (config.js : demo: true) et
      // n'est jamais tolérée sur les hôtes publics de production (défense en profondeur
      // du portail de index.html).
      const surProd = ['inscription.odyssee-env.com'].indexOf(location.hostname) !== -1;
      if (C && C.demo === true && !C.supabaseUrl && !surProd) return moteurDemo();
      return moteurIndisponible();
    },
    telValide, chiffres
  };
})();
