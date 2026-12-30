/*
 * Odyssée Event-Connect · console de l'équipe (« Espace organisateurs », #admin)
 *
 * Tous les événements, inscriptions de la course, paiements, bénévoles, candidatures, équipe,
 * contenus, boutique… Réservé au personnel (S.staff). Séparé d'app.js le 27/12/2026
 * (découpage recommandé par la revue d'architecture) : app.js passe ses outils et reçoit en
 * retour les fonctions qu'il utilise dans ses gestionnaires de clics et de formulaires.
 */
window.ODC_ADMIN = function (x) {
  const { C, CAT, D, I, LIB_CAT, MISSIONS, S, STATUT, STATUT_BEN, STATUT_CAND, STATUT_PAR, TYPES, TYPES_POINT, V, attente, aujourdhui, boutonScan, compte, copier, dateFr, dateLimiteEffacement, delaiDepasse, distance, entete, esc, fcfa, nomArticle, passe, quand } = x;
  const rendre = (h) => x.rendre(h);
  const route = () => x.route();
  const toast = (m) => x.toast(m);
  const lienOubliMdp = () => x.lienOubliMdp();
  V.admin = () => {
    if (!S.staff) {
      return `${entete('Espace organisateurs', 'accueil')}
        <div class="pad">
          <form data-form="connexion" class="carte" novalidate>
            <b>Connexion de l'équipe</b>
            <label class="champ">Adresse e-mail<input name="email" type="email" required autocomplete="username"></label>
            <label class="champ">Mot de passe<input name="mdp" type="password" required autocomplete="current-password"></label>
            <p class="erreur" role="alert"></p>
            <button class="btn" type="submit">Se connecter</button>
            ${D.mode === 'demo' ? '<p class="note">Démonstration : n’importe quelle adresse, mot de passe <b>odyssee2027</b>.</p>' : ''}
          </form>
          ${lienOubliMdp()}
        </div>`;
    }
    return `${entete('Espace organisateurs', 'accueil', D.mode === 'demo' ? 'Mode démonstration' : 'Connecté')}
      <div class="onglets-adm" id="adm-onglets" role="group" aria-label="Rubriques">${ongletsAdm()}</div>
      <div class="pad pile" id="adm">${admContenu()}</div>
      <div class="pad" style="display:flex;gap:8px;flex-wrap:wrap;padding-top:0">
        <button class="btn contour petit" data-action="adm-charger">Actualiser</button>
        <button class="btn contour petit" data-action="deconnexion">Se déconnecter</button>
      </div>`;
  };

  // Console de l'équipe : tous les événements, quel que soit l'organisateur.
  const urlAppli = () => location.origin + location.pathname.replace(/index\.html$/, '');
  const lienOrganisateur = (e) => urlAppli() + '#event/' + encodeURIComponent(e.slug) + '/organisateur';
  // Équipe d'un événement (super-admin) : la personne reçoit un compte (e-mail + mot de passe saisis ici,
  // créé par la fonction serveur organisation-creer-acces) et un rôle dans l'organisation de l'événement.
  const ROLES_EQUIPE = [['owner', 'Responsable (tous les droits)'], ['admin', 'Administrateur'], ['scanner', 'Accueil des invités (scan)'], ['lecteur', 'Lecteur (consultation)']];
  function blocEquipe(e, A) {
    const q = A.equipe;
    const liste = !q ? '<p class="vide">Chargement…</p>' : q.erreur ? `<p class="erreur">${esc(q.erreur)}</p>`
      : (q.membres || []).length ? (q.membres || []).map((m) => `<div class="org-ligne"><span>${esc(m.email)} <em class="note">· ${esc((ROLES_EQUIPE.find((r) => r[0] === m.role) || [0, m.role])[1])}</em></span>
          ${A.equipeConf === m.user_id ? `<span style="display:flex;gap:6px;align-items:center"><button class="btn r petit" type="button" data-action="adm-equipe-retirer" data-id="${esc(e.id)}" data-user="${esc(m.user_id)}">Confirmer</button><button class="btn contour petit" type="button" data-action="adm-equipe-non">Non</button></span>`
            : `<button class="lien" type="button" data-action="adm-equipe-retirer-demande" data-user="${esc(m.user_id)}">Retirer</button>`}</div>`).join('')
      : '<p class="note" style="margin:0">Personne pour le moment.</p>';
    return `<div class="carte pile equipe-ev" style="gap:8px;background:#f7f8f7">
        <b>Équipe de ${esc(q && q.organisation ? q.organisation.nom : 'l\'organisation')}</b>
        ${liste}
        <form data-form="adm-equipe" data-id="${esc(e.id)}" class="pile" style="gap:8px" novalidate autocomplete="off">
          <label class="champ">Adresse e-mail<input name="email" type="email" required maxlength="254" autocomplete="off"></label>
          <label class="champ">Mot de passe <small>12 caractères, avec lettres et chiffres · facultatif si la personne a déjà un compte</small><input name="password" type="password" minlength="12" maxlength="72" autocomplete="new-password"></label>
          <label class="champ">Rôle<select name="role">${ROLES_EQUIPE.map(([k, t]) => `<option value="${k}"${k === 'admin' ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
          <p class="erreur" role="alert"></p>
          <button class="btn petit" type="submit">Ajouter à l'équipe</button>
          <span class="note">La personne se connecte ensuite avec cet e-mail et ce mot de passe (bouton « Copier le lien organisateur »). Les droits valent pour tous les événements de cette organisation. Un compte qui existe déjà garde son mot de passe.</span>
        </form>
        ${blocInvitation(e, A)}
      </div>`;
  }
  // Invitation par lien : la personne crée elle-même son compte et confirme son adresse.
  function blocInvitation(e, A) {
    const q = A.equipe || {}; const lien = A.invitLien && A.invitLien.id === e.id ? A.invitLien : null;
    const nomRole = (k) => (ROLES_EQUIPE.find((r) => r[0] === k) || [0, k])[1];
    const msg = lien ? `Bonjour, voici ton invitation à rejoindre l'équipe de « ${e.titre} » sur Odyssée Event-Connect (${nomRole(lien.role)}).\nCrée ton compte ici (lien personnel, valable 7 jours, à usage unique) : ${lien.url}` : '';
    return `<div class="pile" style="gap:8px;border-top:1px solid var(--ligne,#d7dcd9);padding-top:10px">
        <b>Ou inviter par lien</b>
        <span class="note" style="margin:0">La personne ouvre le lien, crée son compte (e-mail + mot de passe) et confirme son adresse par e-mail : son accès est alors activé.</span>
        ${lien ? `<div class="carte pile" style="gap:8px"><b>Lien d'invitation · ${esc(nomRole(lien.role))}</b>
            <input class="champ-lien" readonly value="${esc(lien.url)}" aria-label="Lien d'invitation" data-selectionner>
            <div class="grille2"><button class="btn petit" type="button" data-action="adm-lien-copier" data-lien="${esc(lien.url)}">Copier le lien</button>
              <a class="btn wa petit" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp</a></div>
            <a class="btn contour petit" href="mailto:?subject=${encodeURIComponent('Invitation : équipe « ' + e.titre + ' »')}&body=${encodeURIComponent(msg)}">Envoyer par e-mail</a>
            <span class="note">Ce lien ne sera plus affiché : copiez-le maintenant. Usage unique, valable 7 jours.</span></div>` : ''}
        <form data-form="adm-invitation" data-id="${esc(e.id)}" class="pile" style="gap:8px" novalidate autocomplete="off">
          <label class="champ">Rôle<select name="role">${ROLES_EQUIPE.map(([k, t]) => `<option value="${k}"${k === 'admin' ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
          <label class="champ">Réserver à l'adresse <small>facultatif : seule cette adresse pourra utiliser le lien</small><input name="email" type="email" maxlength="254" autocomplete="off"></label>
          <p class="erreur" role="alert"></p>
          <button class="btn contour petit" type="submit">Créer un lien d'invitation</button>
        </form>
        ${(q.invitations || []).length ? `<span class="note" style="margin:0"><b>Invitations en attente</b></span>${q.invitations.map((i) => `<div class="org-ligne"><span>${esc(nomRole(i.role))}${i.email ? ' · ' + esc(i.email) : ''} <em class="note">· expire le ${esc(new Date(i.expire_le).toLocaleDateString('fr-BE'))}</em></span>
            <button class="lien" type="button" data-action="adm-invitation-annuler" data-id="${esc(e.id)}" data-inv="${esc(i.id)}">Annuler</button></div>`).join('')}` : ''}
      </div>`;
  }
  async function chargerEquipe(id) {
    const A = S.adm; A.equipe = null; majAdm();
    try { A.equipe = await D.equipeEvenement(id); } catch (err) { A.equipe = { erreur: err.message || 'Chargement impossible' }; }
    if (A.equipeEv === id) majAdm();
  }
  // Activer ou désactiver un événement (colonne « publie »). Désactivé : plus de page publique ni d'inscription ;
  // les inscriptions, billets et réglages restent dans la base et reviennent à la réactivation.
  function boutonActif(e) {
    if (S.adm.evActif !== e.id) {
      return `<button class="btn ${e.publie ? 'contour' : ''} petit" type="button" data-action="ev-actif-demande" data-id="${esc(e.id)}">${e.publie ? 'Désactiver l\'événement' : 'Activer l\'événement'}</button>`;
    }
    return `<div class="info j" role="group" aria-label="Confirmation"><span class="pile" style="gap:8px"><span>${e.publie
      ? `<b>Désactiver « ${esc(e.titre)} » ?</b> Il disparaît de l'appli : les invités ne peuvent plus ouvrir sa page, s'inscrire, ni retrouver leur billet. Rien n'est effacé : tout revient quand vous le réactivez.`
      : `<b>Activer « ${esc(e.titre)} » ?</b> Sa page redevient accessible dans l'appli, avec ses inscriptions.`}</span>
      <span style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ${e.publie ? 'r' : ''} petit" type="button" data-action="ev-actif" data-id="${esc(e.id)}" data-v="${e.publie ? '0' : '1'}"${S.adm.evActifEnCours ? ' disabled' : ''}>${e.publie ? 'Oui, désactiver' : 'Oui, activer'}</button>
      <button class="btn contour petit" type="button" data-action="ev-actif-non">Annuler</button></span></span></div>`;
  }
  async function basculerActif(id, actif) {
    if (S.adm.evActifEnCours) return;
    S.adm.evActifEnCours = true; majAdm();
    try {
      // On repart de la version actuelle de la base : la fonction serveur réécrit toute la fiche.
      const e = (await D.evenementsAdmin()).find((x) => x.id === id);
      if (!e) throw new Error('Événement introuvable');
      await D.enregistrerEvenement(Object.assign({}, e, { publie: actif }));
      S.adm.evActif = null; toast(actif ? 'Événement activé' : 'Événement désactivé');
      await admCharger();
    } catch (err) { toast(err.message || 'Modification impossible'); }
    finally { S.adm.evActifEnCours = false; majAdm(); }
  }
  function vueTousEvenements(A) {
    const orgs = {}; (A.orgs || []).forEach((o) => { orgs[o.id] = o.nom; });
    const ajd = aujourdhui();
    const evs = (A.evs || []).filter((e) => e.rubrique !== 'action')
      .sort((a, b) => { const pa = (a.date_fin || a.date_debut || '9999') < ajd, pb = (b.date_fin || b.date_debut || '9999') < ajd;
        return pa !== pb ? (pa ? 1 : -1) : String(a.date_debut || '9999').localeCompare(String(b.date_debut || '9999')) * (pa ? -1 : 1); });
    const somme = (l) => l.reduce((x, p) => x + (Number(p.personnes) || 1), 0);
    const aVerifier = (A.ins || []).filter((i) => i.statut === 'paiement_declare').length;
    const carte = (e) => {
      const fini = (e.date_fin || e.date_debut || '9999') < ajd;
      let chiffres;
      if (e.inscription === 'course20km') {
        const act = (A.ins || []).filter((i) => i.statut !== 'annule');
        chiffres = `<div class="stat"><b>${act.length}</b><span>inscrits</span></div><div class="stat"><b>${act.filter((i) => i.statut === 'paye').length}</b><span>payés</span></div>`;
      } else {
        const ps = (A.par || []).filter((p) => p.evenement_id === e.id && p.statut !== 'annule');
        // Même règle que pointage_resume (021) : un pass de groupe scanné fait entrer tout le groupe.
        const scannes = ps.filter((p) => p.arrivee_le);
        chiffres = `<div class="stat"><b>${somme(ps)}</b><span>inscrits (${ps.length} pass)</span></div><div class="stat"><b>${somme(scannes)}</b><span>entrés (${scannes.length} pass scanné${scannes.length > 1 ? 's' : ''})</span></div>`;
      }
      const msg = `Bonjour, voici ton espace organisateur pour « ${e.titre} » dans Odyssée Event-Connect : ${e.slug ? lienOrganisateur(e) : ''}\nConnecte-toi avec l'adresse e-mail que tu nous as donnée (mot de passe oublié ? le lien est sous le formulaire de connexion).`;
      return `<article class="carte pile adm-ev" style="gap:8px">
        <span style="display:flex;justify-content:space-between;gap:8px;align-items:baseline">
          <b style="font-size:17px">${esc(e.titre)}</b>
          <span class="org-badge ${e.publie ? 'present' : ''}">${!e.publie ? 'Désactivé' : fini ? 'Terminé' : 'Actif'}</span>
        </span>
        <span class="note">${esc(orgs[e.organisation_id] || "L'Odyssée de l'environnement")}${quand(e) ? ' · ' + esc(quand(e)) : ''}${e.ville ? ' · ' + esc(e.ville) : ''}</span>
        <div class="stats">${chiffres}</div>
        ${e.inscription === 'course20km' && aVerifier ? `<button class="btn r petit" type="button" data-action="adm-onglet" data-k="verification">${aVerifier} paiement${aVerifier > 1 ? 's' : ''} à vérifier</button>` : ''}
        ${e.slug ? `<div class="grille2">
            <a class="btn petit" href="#event/${encodeURIComponent(e.slug)}/organisateur">Gérer</a>
            <a class="btn contour petit" href="#event/${encodeURIComponent(e.slug)}/pointage">Accueil des invités</a>
            <button class="btn contour petit" type="button" data-action="adm-lien-copier" data-lien="${esc(lienOrganisateur(e))}">Copier le lien organisateur</button>
            <a class="btn wa petit" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Envoyer sur WhatsApp</a>
          </div>
          <a class="lien-equipe" href="#event/${encodeURIComponent(e.slug)}">Voir la page publique</a>`
          : '<p class="note" style="margin:0">Pas encore d\'adresse d\'espace (slug) : cet événement n\'a pas de page ni d\'espace organisateur.</p>'}
        ${boutonActif(e)}
        ${e.organisation_id ? `<button class="btn contour petit" type="button" data-action="adm-equipe" data-id="${esc(e.id)}" aria-expanded="${A.equipeEv === e.id}">${A.equipeEv === e.id ? 'Fermer l\'équipe' : 'Équipe : ajouter un organisateur'}</button>
          ${A.equipeEv === e.id ? blocEquipe(e, A) : ''}` : ''}
        ${e.inscription === 'course20km' ? '<button class="lien" type="button" data-action="adm-onglet" data-k="tableau">Outils du 10 KM (quota, paiements, dossards) ›</button>' : ''}
      </article>`;
    };
    return `<p class="note" style="margin:0 0 10px">Tous les événements, quel que soit l'organisateur. « Gérer » ouvre l'espace organisateur de l'événement (votre compte d'équipe y a tous les droits). Le lien organisateur est à envoyer à la personne qui organise : elle se connecte avec son propre compte.</p>
      <div class="pile">${evs.length ? evs.map(carte).join('') : '<p class="vide">Aucun événement.</p>'}</div>
      <p class="note" style="margin-top:10px">Créer ou modifier un événement : onglet <button class="lien" type="button" data-action="adm-onglet" data-k="evenements">Créer et modifier</button>.</p>`;
  }

  function ongletsAdm() {
    const aVerifier = (S.adm.ins || []).filter((i) => i.statut === 'paiement_declare').length;
    const tabs = [['tous', 'Tous les événements'], ['evenements', 'Créer et modifier'], ['participations', 'Participations'],
      ['tableau', '10 KM · tableau de bord'], ['verification', `10 KM · paiements à vérifier${aVerifier ? ` (${aVerifier})` : ''}`], ['inscriptions', '10 KM · inscriptions'], ['retrait', '10 KM · retrait dossards'], ['dons', 'Dons'], ['commandes', 'Boutique'], ['benevoles', 'Bénévoles'], ['candidatures', 'Ambassadeurs et demandes'], ['groupes', 'Groupes locaux'], ['contenus', 'Formations'], ['fil', 'Fil et photos'], ['carte', 'Carte et suivi'], ['annonces', 'Actualités'], ['resultats', 'Résultats'], ['fonds', 'Fonds']];
    return tabs.map(([k, t]) => `<button type="button" data-action="adm-onglet" data-k="${k}" aria-pressed="${S.adm.onglet === k}">${t}</button>`).join('');
  }

  function admContenu() {
    const A = S.adm;
    if (A.chargement) return '<p class="vide">Chargement…</p>';
    if (A.erreur) return `<div class="info r">${I.info}<span>${esc(A.erreur)}</span></div>`;
    if (A.onglet === 'tous') return vueTousEvenements(A);
    const ins = A.ins; const actifs = ins.filter((i) => i.statut !== 'annule');
    if (A.onglet === 'tableau') {
      const payes = ins.filter((i) => i.statut === 'paye');
      const par = (k) => `${payes.filter((i) => i.distance === k).length} / ${actifs.filter((i) => i.distance === k).length}`;
      const stat = (v, t) => `<div class="stat"><b>${v}</b><span>${t}</span></div>`;
      const enRetard = ins.filter((i) => i.statut === 'paiement_declare' && Date.now() - new Date(i.paiement_declare_at).getTime() > 24 * 3600e3).length;
      const alerteVerif = enRetard ? `<div class="info r" style="margin-bottom:12px">${I.info}<span><b>${enRetard} paiement${enRetard > 1 ? 's' : ''} déclaré${enRetard > 1 ? 's' : ''} depuis plus de 24 h</b> attend${enRetard > 1 ? 'ent' : ''} une vérification. <button class="lien" type="button" data-action="adm-onglet" data-k="verification">Les vérifier</button></span></div>` : '';
      const ei = (S.etat && S.etat.inscriptions) || null;
      const expirees = ins.filter(delaiDepasse).length;
      const reglages = ei ? `
        <form data-form="reglages" class="carte pile" novalidate style="gap:6px;margin-bottom:12px">
          <b>Ouverture des inscriptions</b>
          <span class="note">${ei.ouvertes ? '<b style="color:var(--vert)">Ouvertes</b>' : '<b style="color:var(--rouge)">Fermées</b>'} · ${(ei.quota - ei.restantes).toLocaleString('fr-FR')} places tenues sur ${ei.quota.toLocaleString('fr-FR')} · ${ei.restantes.toLocaleString('fr-FR')} restantes${expirees ? ` · ${expirees.toLocaleString('fr-FR')} inscription${expirees > 1 ? 's' : ''} non payée${expirees > 1 ? 's' : ''} hors délai (place libérée)` : ''}.</span>
          ${actifs.length > ei.quota ? `<div class="info r">${I.info}<span>Le quota est inférieur au nombre d'inscriptions déjà faites (${actifs.length.toLocaleString('fr-FR')}) : aucune nouvelle inscription ne passera, celles déjà faites sont conservées.</span></div>` : ''}
          <span class="radios" role="radiogroup" aria-label="Inscriptions">
            <label><input type="radio" name="ouvertes" value="oui" ${ei.ouvertes ? 'checked' : ''}> Ouvertes</label>
            <label><input type="radio" name="ouvertes" value="non" ${ei.ouvertes ? '' : 'checked'}> Fermées</label></span>
          <label class="champ">Quota de la vague (places, annulées non comptées)<input name="quota" type="number" min="0" max="100000" step="1" inputmode="numeric" required value="${esc(ei.quota)}"></label>
          <label class="champ">Délai pour payer (heures) <span class="note">au-delà, une inscription non payée libère sa place</span><input name="delai" type="number" min="1" max="720" step="1" inputmode="numeric" required value="${esc(ei.delai_paiement_heures || 48)}"></label>
          <label class="champ">Message affiché quand c'est fermé <span class="note">facultatif</span><textarea name="message" maxlength="300" rows="2" placeholder="Ex. : Inscriptions suspendues pour maintenance, reprise à 18 h.">${esc(ei.message || '')}</textarea></label>
          <p class="note">En cas d'incident (paiements anormaux, panne), fermer ici suspend aussitôt les nouvelles inscriptions ; celles déjà faites restent consultables et payables.</p>
          <p class="erreur" role="alert"></p>
          <button class="btn petit" type="submit">Enregistrer</button>
        </form>` : '';
      return `${alerteVerif}${reglages}
        <div class="stats">
          ${stat(actifs.length, 'inscriptions (hors annulées)')}
          ${stat(payes.length, 'validées, dossard attribué')}
          ${stat(ins.filter((i) => i.statut === 'paiement_declare').length, 'paiements à vérifier')}
          ${stat(ins.filter((i) => i.statut === 'en_attente').length, 'en attente de paiement')}
          ${stat(par('3'), '3 km : validées / total')}
          ${stat(par('5'), '5 km : validées / total')}
          ${stat(par('10'), '10 km : validées / total')}
          ${stat(payes.filter((i) => i.retire).length, 'dossards retirés')}
          ${stat(fcfa(payes.reduce((a, i) => a + i.montant, 0)), 'inscriptions encaissées')}
          ${stat(fcfa((S.etat && S.etat.fonds.collecte) || 0), 'Fonds de solidarité')}
          ${stat(A.ben.filter((b) => b.statut !== 'decline').length, 'bénévoles candidats')}
          ${stat(A.ben.filter((b) => b.statut === 'retenu').length, 'bénévoles retenus')}
          ${stat(A.evs.filter((e) => e.publie).length, 'événements et actions publiés')}
          ${stat(A.par.filter((p) => p.statut !== 'annule').reduce((s2, p) => s2 + p.personnes, 0), 'participants aux actions')}
          ${stat(A.cand.filter((c) => c.type === 'ambassadeur').length, 'candidatures ambassadeur')}
          ${stat(A.cand.filter((c) => c.statut === 'nouveau').length, 'demandes à traiter')}
          ${stat((A.pubs || []).filter((x) => x.statut === 'en_attente').length, 'photos à valider')}
        </div>
        <div class="carte pile"><b>Exporter</b>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn petit" data-action="csv" data-k="ins">Inscriptions (CSV)</button>
            <button class="btn petit" data-action="csv" data-k="dons">Dons (CSV)</button>
            <button class="btn petit" data-action="csv" data-k="cmd">Boutique (CSV)</button>
            <button class="btn petit" data-action="csv" data-k="ben">Bénévoles (CSV)</button>
          </div>
          <p class="note">Le fichier s'ouvre dans Excel ou Google Sheets.</p>
        </div>`;
    }
    if (A.onglet === 'verification') {
      return `
        <div class="info">${I.info}<span>Pour chaque paiement déclaré, retrouvez l'identifiant de transaction sur le relevé Mobile Money de l'association (MTN ou Orange) et vérifiez le montant. <b>Trouvé et juste</b> : Valider (le dossard est attribué). <b>Introuvable ou montant faux</b> : Refuser avec un motif ; le coureur le voit et peut déclarer le bon identifiant.</span></div>
        <div class="filtres">
          <input type="search" data-filtre="vq" placeholder="Identifiant de transaction, référence, téléphone" value="${esc(A.vq || '')}" aria-label="Rechercher un paiement">
          <select data-filtre="vop" aria-label="Opérateur"><option value="">MTN et Orange</option><option value="mtn" ${A.vop === 'mtn' ? 'selected' : ''}>MTN</option><option value="orange" ${A.vop === 'orange' ? 'selected' : ''}>Orange</option></select>
        </div>
        <div id="adm-liste" class="pile">${admVerification()}</div>`;
    }
    if (A.onglet === 'inscriptions') {
      return `
        <div class="filtres">
          <input type="search" data-filtre="q" placeholder="Nom, référence, téléphone, dossard" value="${esc(A.q)}" aria-label="Rechercher">
          <select data-filtre="statut" aria-label="Statut"><option value="">Tous les statuts</option>${['paiement_declare', 'en_attente', 'paye', 'annule'].map((s) => `<option value="${s}" ${A.statut === s ? 'selected' : ''}>${STATUT[s]}</option>`).join('')}</select>
          <select data-filtre="dist" aria-label="Distance"><option value="">Toutes distances</option>${C.distances.map((d) => `<option value="${d.id}" ${A.dist === d.id ? 'selected' : ''}>${d.km}</option>`).join('')}</select>
        </div>
        <div id="adm-liste" class="pile">${admListe()}</div>
        <div class="carte pile" style="gap:6px;margin-top:12px"><b>Après la course : effacer les coordonnées</b>
          <span class="note">Efface noms complets, téléphones, e-mails, contacts d'urgence, dates de naissance précises et identifiants de transaction. Garde, pour les résultats : prénom, initiale du nom, année de naissance, sexe, épreuve, catégorie, dossard et résultat ; pour la comptabilité : référence, statut, montants et dates. Irréversible. Possible seulement après le jour de la course ; à faire <b>au plus tard le ${esc(dateFr(dateLimiteEffacement()))}</b> (fait automatiquement ce jour-là si la planification est activée dans Supabase).</span>
          ${A.anonConfirm ? `<div class="info r">${I.info}<span>Confirmer l'effacement des coordonnées de toutes les inscriptions ? Cette action ne peut pas être annulée.</span></div>
          <div style="display:flex;gap:8px"><button class="btn petit" data-action="adm-anonymiser-ok">Oui, effacer</button><button class="btn contour petit" data-action="adm-anonymiser-non">Annuler</button></div>`
          : `<button class="btn contour petit" data-action="adm-anonymiser" ${new Date() <= new Date(C.evenement.depart) ? 'disabled' : ''}>Effacer les coordonnées…</button>`}</div>`;
    }
    if (A.onglet === 'retrait') {
      return `
        <div class="carte pile"><b>Retrait des dossards</b>
          <label class="champ">Référence, numéro de dossard ou téléphone<input type="search" data-filtre="retrait" value="${esc(A.r || '')}" inputmode="search" autocomplete="off"></label>
          <p class="note">Scannez le QR code affiché sur le téléphone du coureur, ou tapez sa référence, son numéro ou son téléphone.</p>
          <div id="scan-zone" class="pile">${boutonScan()}</div></div>
        <div id="adm-liste" class="pile">${admRetrait()}</div>`;
    }
    if (A.onglet === 'dons') {
      if (!A.dons.length) return '<p class="vide">Aucun don pour l’instant.</p>';
      return A.dons.slice(0, 300).map((d) => `
        <div class="carte ligne-adm">
          <div class="haut"><b>${fcfa(d.montant)}</b><span class="statut s-${esc(d.statut)}">${esc(STATUT[d.statut] || d.statut)}</span></div>
          <span class="meta">${esc(d.reference)} · ${esc(d.nom || 'Anonyme')} · ${esc(d.telephone)} · ${dateFr(d.created_at, true)}</span>
          ${d.transaction_id ? `<span class="meta">${d.operateur === 'orange' ? 'Orange Money' : 'MTN MoMo'} · transaction <b>${esc(d.transaction_id)}</b></span>` : ''}
          <div class="actions">${['en_attente', 'paiement_declare'].includes(d.statut) ? `<button class="btn petit" data-action="valider-don" data-id="${esc(d.id)}">Valider le don</button><button class="btn contour petit" data-action="annuler-don" data-id="${esc(d.id)}">Annuler</button>` : ''}</div>
        </div>`).join('');
    }
    if (A.onglet === 'commandes') {
      if (!A.cmd.length) return '<p class="vide">Aucune précommande pour l’instant.</p>';
      return A.cmd.slice(0, 300).map((c) => `
        <div class="carte ligne-adm">
          <div class="haut"><b>${esc(c.nom)}</b><span class="statut s-${esc(c.statut)}">${esc(STATUT[c.statut] || c.statut)}</span></div>
          <span class="meta">${esc(c.reference)} · ${esc(c.telephone)}${c.inscription_ref ? ` · inscription ${esc(c.inscription_ref)}` : ''} · ${dateFr(c.created_at, true)}</span>
          <span>${(c.articles || []).map((a) => `${esc(a.qte)} × ${esc(nomArticle(a.id))}${a.taille ? ` (${esc(a.taille)})` : ''}`).join(' · ')}</span>
          <label class="champ" style="max-width:240px">Statut<select data-action-change="statut-commande" data-id="${esc(c.id)}">${['nouvelle', 'confirmee', 'payee', 'livree', 'annulee'].map((s) => `<option value="${s}" ${c.statut === s ? 'selected' : ''}>${STATUT[s]}</option>`).join('')}</select></label>
        </div>`).join('');
    }


    if (A.onglet === 'evenements') {
      const edit = A.evEdit && (A.evEdit === 'nouveau' ? { rubrique: 'action', type: 'collecte', inscription: 'participation', publie: false } : A.evs.find((e) => e.id === A.evEdit));
      if (edit) {
        const opt = (liste, v) => liste.map(([k, t]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${t}</option>`).join('');
        return `<form data-form="evenement" data-id="${esc(edit.id || '')}" class="carte" novalidate>
          <b>${edit.id ? 'Modifier' : 'Créer'} un événement ou une action</b>
          <div class="grille2">
            <label class="champ">Rubrique<select name="rubrique">${opt([['evenement', 'Événement'], ['action', 'Action environnementale']], edit.rubrique)}</select></label>
            <label class="champ">Type<select name="type">${opt(Object.entries(TYPES).map(([k, [t]]) => [k, t]), edit.type)}</select></label>
          </div>
          <label class="champ">Titre<input name="titre" required maxlength="140" value="${esc(edit.titre || '')}"></label>
          <label class="champ">Résumé <small>une phrase</small><input name="resume" maxlength="300" value="${esc(edit.resume || '')}"></label>
          <label class="champ">Description<textarea name="description" rows="4" maxlength="5000">${esc(edit.description || '')}</textarea></label>
          <div class="grille2">
            <label class="champ">Date de début<input name="date_debut" type="date" value="${esc(edit.date_debut || '')}"></label>
            <label class="champ">Date de fin <small>facultatif</small><input name="date_fin" type="date" value="${esc(edit.date_fin || '')}"></label>
          </div>
          <label class="champ">Date en texte <small>remplace l'affichage, ex. « Date à confirmer »</small><input name="date_texte" maxlength="80" value="${esc(edit.date_texte || '')}"></label>
          <div class="grille2">
            <label class="champ">Lieu<input name="lieu" maxlength="140" value="${esc(edit.lieu || '')}"></label>
            <label class="champ">Ville<input name="ville" maxlength="80" value="${esc(edit.ville || '')}"></label>
          </div>
          <div class="grille2">
            <label class="champ">Inscription<select name="inscription">${opt([['participation', 'Dans l’appli'], ['externe', 'Lien externe'], ['aucune', 'Pas d’inscription'], ['course20km', 'Course 10 KM']], edit.inscription)}</select></label>
            <label class="champ">Places <small>vide = illimité</small><input name="places" type="number" min="1" value="${esc(edit.places || '')}"></label>
          </div>
          <label class="champ">Lien externe <small>https://…</small><input name="lien" type="url" maxlength="300" value="${esc(edit.lien || '')}"></label>
          <label class="champ">Photo <small>adresse d'une image en ligne (https://…)</small><input name="image" type="url" maxlength="500" value="${esc(edit.image || '')}"></label>
          <div class="grille2"><label class="champ">Latitude <small>pour la carte</small><input name="lat" inputmode="decimal" value="${esc(edit.lat == null ? '' : edit.lat)}" placeholder="3.8667"></label>
          <label class="champ">Longitude<input name="lng" inputmode="decimal" value="${esc(edit.lng == null ? '' : edit.lng)}" placeholder="11.5167"></label></div>
          <fieldset class="carte pile" style="margin:0;gap:10px"><legend style="font-weight:800;font-size:14px;padding:0 4px">Bilan, après l'action</legend>
            <div class="grille2">
              <label class="champ">Déchets collectés (kg)<input name="dechets_kg" type="number" min="0" step="0.1" value="${esc(edit.dechets_kg || '')}"></label>
              <label class="champ">Arbres plantés<input name="arbres" type="number" min="0" value="${esc(edit.arbres || '')}"></label>
            </div>
            <label class="champ">Déchets recyclés (kg)<input name="recycles_kg" type="number" min="0" step="0.1" value="${esc(edit.recycles_kg || '')}"></label>
            <label class="champ">Personnes sensibilisées<input name="sensibilises" type="number" min="0" value="${esc(edit.sensibilises || '')}"></label>
            <label class="champ">Compte rendu<textarea name="bilan" rows="3" maxlength="2000">${esc(edit.bilan || '')}</textarea></label>
          </fieldset>
          <label class="case"><input type="checkbox" name="publie" ${edit.publie ? 'checked' : ''}> <span>Publier dans l'appli</span></label>
          <p class="erreur" role="alert"></p>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn petit" type="submit">Enregistrer</button><button class="btn contour petit" type="button" data-action="ev-annuler">Annuler</button></div>
        </form>`;
      }
      const nb = (id) => A.par.filter((p) => p.evenement_id === id && p.statut !== 'annule').reduce((s2, p) => s2 + p.personnes, 0);
      return `<button class="btn" data-action="ev-nouveau">Créer un événement ou une action</button>` + (A.evs.length ? A.evs.map((e) => `
        <div class="carte ligne-adm">
          <div class="haut"><b>${esc(e.titre)}</b><span class="statut ${e.publie ? 's-paye' : 's-nouvelle'}">${e.publie ? 'Publié' : 'Brouillon'}</span></div>
          <span class="meta">${e.rubrique === 'action' ? 'Action' : 'Événement'} · ${esc((TYPES[e.type] || TYPES.autre)[0])} · ${esc(quand(e))}${e.ville ? ' · ' + esc(e.ville) : ''}</span>
          <span class="meta">${nb(e.id)} inscrit(s)${e.places ? ' sur ' + esc(e.places) : ''}${e.dechets_kg > 0 || e.arbres > 0 || e.sensibilises > 0 ? ' · bilan saisi' : ''}</span>
          <div class="actions"><button class="btn petit" data-action="ev-modifier" data-id="${esc(e.id)}">Modifier</button><button class="btn contour petit" data-action="ev-participants" data-id="${esc(e.id)}">Participants</button><button class="btn contour petit" data-action="ev-supprimer" data-id="${esc(e.id)}">Supprimer</button></div>
        </div>`).join('') : '<p class="vide">Aucun événement.</p>');
    }
    if (A.onglet === 'participations') {
      const l = A.par.filter((p) => !A.parEv || p.evenement_id === A.parEv);
      const titre = (id) => { const e = A.evs.find((x) => x.id === id); return e ? e.titre : '—'; };
      return `<div class="filtres"><select data-filtre="parEv" aria-label="Événement"><option value="">Tous les événements</option>${A.evs.map((e) => `<option value="${esc(e.id)}" ${A.parEv === e.id ? 'selected' : ''}>${esc(e.titre)}</option>`).join('')}</select>
        <button class="btn petit" data-action="csv" data-k="par">Exporter (CSV)</button></div>
        <p class="note">${l.filter((p) => p.statut !== 'annule').reduce((s2, p) => s2 + p.personnes, 0)} personne(s) inscrite(s) · ${l.filter((p) => p.statut === 'present').reduce((s2, p) => s2 + p.personnes, 0)} présente(s)</p>
        <div id="adm-liste" class="pile">${l.length ? l.slice(0, 300).map((p) => `
        <div class="carte ligne-adm">
          <div class="haut"><b>${esc(p.prenom)} ${esc(p.nom)}${p.personnes > 1 ? ` + ${p.personnes - 1}` : ''}</b><span class="statut s-par-${esc(p.statut)}">${esc(STATUT_PAR[p.statut])}</span></div>
          <span class="meta">${esc(p.reference)} · ${esc(titre(p.evenement_id))} · ${esc(p.telephone)}${p.email ? ' · ' + esc(p.email) : ''}</span>
          ${p.message ? `<span class="meta">« ${esc(p.message)} »</span>` : ''}
          <label class="champ" style="max-width:240px">Présence<select data-action-change="statut-participation" data-id="${esc(p.id)}">${Object.entries(STATUT_PAR).map(([k, t]) => `<option value="${k}" ${p.statut === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        </div>`).join('') : '<p class="vide">Aucune participation.</p>'}</div>`;
    }
    if (A.onglet === 'candidatures') {
      const l = A.cand.filter((c) => !A.candType || c.type === A.candType);
      const LIB = { ambassadeur: 'Ambassadeur', projet: 'Projet', partenaire: 'Partenaire' };
      return `<div class="filtres"><select data-filtre="candType" aria-label="Type"><option value="">Toutes les demandes</option>${Object.entries(LIB).map(([k, t]) => `<option value="${k}" ${A.candType === k ? 'selected' : ''}>${t}s</option>`).join('')}</select>
        <button class="btn petit" data-action="csv" data-k="cand">Exporter (CSV)</button></div>
        <div id="adm-liste" class="pile">${l.length ? l.slice(0, 300).map((c) => `
        <div class="carte ligne-adm">
          <div class="haut"><b>${esc(c.organisation || [c.prenom, c.nom].filter(Boolean).join(' '))}</b><span class="statut s-cand-${esc(c.statut)}">${esc(STATUT_CAND[c.statut])}</span></div>
          <span class="meta">${LIB[c.type]} · ${esc(c.reference)} · ${esc(c.telephone)}${c.email ? ' · ' + esc(c.email) : ''}${c.ville ? ' · ' + esc(c.ville) : ''} · ${dateFr(c.created_at, true)}</span>
          ${c.titre ? `<b>${esc(c.titre)}</b>` : ''}<span style="white-space:pre-line">${esc(c.message)}</span>
          <label class="champ" style="max-width:240px">Suivi<select data-action-change="statut-candidature" data-id="${esc(c.id)}">${Object.entries(STATUT_CAND).map(([k, t]) => `<option value="${k}" ${c.statut === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        </div>`).join('') : '<p class="vide">Aucune demande.</p>'}</div>`;
    }
    if (A.onglet === 'groupes') {
      const g = A.grEdit && (A.grEdit === 'nouveau' ? { publie: true } : A.grs.find((x) => x.id === A.grEdit));
      return `${g ? `<form data-form="groupe" data-id="${esc(g.id || '')}" class="carte" novalidate><b>${g.id ? 'Modifier' : 'Créer'} un groupe local</b>
          <div class="grille2"><label class="champ">Nom<input name="nom" required maxlength="100" value="${esc(g.nom || '')}"></label><label class="champ">Ville<input name="ville" required maxlength="80" value="${esc(g.ville || '')}"></label></div>
          <label class="champ">Description<input name="description" maxlength="500" value="${esc(g.description || '')}"></label>
          <label class="champ">Lien pour rejoindre <small>groupe WhatsApp, Telegram… (https://)</small><input name="lien" type="url" maxlength="300" value="${esc(g.lien || '')}"></label>
          <label class="case"><input type="checkbox" name="publie" ${g.publie !== false ? 'checked' : ''}> <span>Afficher dans l'appli</span></label>
          <p class="erreur" role="alert"></p>
          <div style="display:flex;gap:8px"><button class="btn petit" type="submit">Enregistrer</button><button class="btn contour petit" type="button" data-action="gr-annuler">Annuler</button></div></form>`
        : '<button class="btn" data-action="gr-nouveau">Créer un groupe local</button>'}
        ${A.grs.map((x) => `<div class="carte ligne-adm"><div class="haut"><b>${esc(x.nom)}</b><span class="meta">${esc(x.ville)}</span></div>${x.lien ? `<span class="meta">${esc(x.lien)}</span>` : ''}
          <div class="actions"><button class="btn petit" data-action="gr-modifier" data-id="${esc(x.id)}">Modifier</button><button class="btn contour petit" data-action="gr-supprimer" data-id="${esc(x.id)}">Supprimer</button></div></div>`).join('')}`;
    }
    if (A.onglet === 'contenus') {
      const c = A.ctEdit && (A.ctEdit === 'nouveau' ? { type: 'guide', publie: false } : A.cts.find((x) => x.id === A.ctEdit));
      if (c) {
        return `<form data-form="contenu" data-id="${esc(c.id || '')}" class="carte" novalidate><b>${c.id ? 'Modifier' : 'Créer'} un contenu</b>
          <div class="grille2"><label class="champ">Type<select name="type">${[['guide', 'Guide'], ['video', 'Vidéo'], ['quiz', 'Quiz']].map(([k, t]) => `<option value="${k}" ${c.type === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <label class="champ">Thème<input name="theme" maxlength="60" value="${esc(c.theme || '')}" placeholder="Déchets, climat, eau…"></label></div>
          <label class="champ">Titre<input name="titre" required maxlength="140" value="${esc(c.titre || '')}"></label>
          <label class="champ">Résumé<input name="resume" maxlength="300" value="${esc(c.resume || '')}"></label>
          <label class="champ">Texte <small>guide ou présentation de la vidéo</small><textarea name="corps" rows="6" maxlength="20000">${esc(c.corps || '')}</textarea></label>
          <label class="champ">Lien <small>vidéo YouTube, document… (https://)</small><input name="lien" type="url" maxlength="300" value="${esc(c.lien || '')}"></label>
          <label class="champ">Questions du quiz <small>« ? » question, « - » mauvaise réponse, « * » bonne réponse, « > » explication</small>
            <textarea name="quiz" rows="9" placeholder="? Que faire des épluchures ?&#10;- Les brûler&#10;* Les composter&#10;> Le compost devient un engrais naturel.">${esc(c.quiz ? quizTexte(c.quiz) : '')}</textarea></label>
          <label class="case"><input type="checkbox" name="publie" ${c.publie ? 'checked' : ''}> <span>Publier dans l'appli</span></label>
          <p class="erreur" role="alert"></p>
          <div style="display:flex;gap:8px"><button class="btn petit" type="submit">Enregistrer</button><button class="btn contour petit" type="button" data-action="ct-annuler">Annuler</button></div></form>`;
      }
      return `<button class="btn" data-action="ct-nouveau">Créer un guide, une vidéo ou un quiz</button>` + A.cts.map((x) => `<div class="carte ligne-adm"><div class="haut"><b>${esc(x.titre)}</b><span class="statut ${x.publie ? 's-paye' : 's-nouvelle'}">${x.publie ? 'Publié' : 'Brouillon'}</span></div>
        <span class="meta">${({ guide: 'Guide', video: 'Vidéo', quiz: 'Quiz' })[x.type]}${x.theme ? ' · ' + esc(x.theme) : ''}${x.quiz ? ` · ${x.quiz.length} question(s)` : ''}</span>
        <div class="actions"><button class="btn petit" data-action="ct-modifier" data-id="${esc(x.id)}">Modifier</button><button class="btn contour petit" data-action="ct-supprimer" data-id="${esc(x.id)}">Supprimer</button></div></div>`).join('');
    }

    if (A.onglet === 'fil') {
      const l = A.pubs || [];
      const bouton = '<a class="btn petit" href="#publier" style="align-self:flex-start;margin-bottom:8px">Publier une photo</a>';
      if (!l.length) return bouton + '<p class="vide">Aucune publication pour l’instant.</p>';
      const LIB = { en_attente: 'À valider', publie: 'Publiée', masque: 'Masquée' };
      return bouton + `<p class="note">Avant de publier : pas d'enfant reconnaissable sans l'accord de ses parents, personnes d'accord pour être prises en photo, contenu conforme à la charte.</p>` + l.map((x) => `
        <div class="carte ligne-adm">
          <div class="haut"><b>${esc(x.auteur)}${x.ville ? ' · ' + esc(x.ville) : ''}</b><span class="statut ${x.statut === 'publie' ? 's-paye' : x.statut === 'masque' ? 's-annule' : 's-en_attente'}">${LIB[x.statut]}</span></div>
          <img src="${esc(D.urlPhoto(x.photo))}" alt="" style="width:100%;max-height:260px;object-fit:cover;border-radius:12px">
          <span class="meta">${esc(LIB_CAT[x.categorie] || x.categorie)} · ${dateFr(x.created_at, true)}${x.lieu ? ' · ' + esc(x.lieu) : ''}${x.signalements ? ` · <b style="color:var(--rouge)">${esc(x.signalements)} signalement(s)</b>` : ''}</span>
          ${x.texte ? `<span>${esc(x.texte)}</span>` : ''}
          <div class="actions">${x.statut !== 'publie' ? `<button class="btn petit" data-action="moderer" data-id="${esc(x.id)}" data-v="publie">Publier</button>` : ''}${x.statut !== 'masque' ? `<button class="btn contour petit" data-action="moderer" data-id="${esc(x.id)}" data-v="masque">Masquer</button>` : ''}</div>
          ${(x.commentaires || []).length ? `<div class="pile" style="gap:4px;border-top:1px solid var(--ligne);padding-top:8px">${x.commentaires.map((c) => `<span class="meta" style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span><b>${esc(c.auteur)}</b> ${esc(c.texte)}${c.statut === 'masque' ? ' (masqué)' : ''}</span>${c.statut !== 'masque' ? `<button class="btn contour petit" data-action="masquer-com" data-id="${esc(c.id)}">Masquer</button>` : ''}</span>`).join('')}</div>` : ''}
        </div>`).join('');
    }
    if (A.onglet === 'carte') {
      const actif = A.suivi && A.suivi.actif;
      const pt = A.ptEdit && (A.ptEdit === 'nouveau' ? { type: 'collecte', publie: true } : (A.pts || []).find((x) => x.id === A.ptEdit));
      return `<div class="carte pile" style="gap:8px"><b>Suivi des coureurs en direct</b>
          <span class="note">${actif ? 'Ouvert : les coureurs qui l’acceptent partagent leur position.' : 'Fermé. Ouvrez-le le matin de la course : il se ferme tout seul après 8 heures, et les positions sont effacées à la fermeture.'}</span>
          <button class="btn ${actif ? 'contour' : ''} petit" style="align-self:flex-start" data-action="suivi" data-v="${actif ? 0 : 1}">${actif ? 'Fermer le suivi' : 'Ouvrir le suivi pour 8 heures'}</button></div>
        ${pt ? `<form data-form="point" data-id="${esc(pt.id || '')}" class="carte" novalidate><b>${pt.id ? 'Modifier' : 'Ajouter'} un point de collecte</b>
            <label class="champ">Nom<input name="nom" required maxlength="120" value="${esc(pt.nom || '')}"></label>
            <div class="grille2"><label class="champ">Type<select name="type">${Object.entries(TYPES_POINT).map(([k, t]) => `<option value="${k}" ${pt.type === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
            <label class="champ">Horaires<input name="horaires" maxlength="200" value="${esc(pt.horaires || '')}"></label></div>
            <label class="champ">Adresse<input name="adresse" maxlength="200" value="${esc(pt.adresse || '')}"></label>
            <div class="grille2"><label class="champ">Latitude<input name="lat" required inputmode="decimal" value="${esc(pt.lat == null ? '' : pt.lat)}" placeholder="3.8667"></label>
            <label class="champ">Longitude<input name="lng" required inputmode="decimal" value="${esc(pt.lng == null ? '' : pt.lng)}" placeholder="11.5167"></label></div>
            <button type="button" class="btn clair petit" data-action="ma-position">${I.lieu} Utiliser ma position actuelle</button>
            <p class="note" style="margin:0">Ou sur openstreetmap.org : clic droit sur le lieu, « Afficher l'adresse », puis copiez les deux nombres.</p>
            <label class="case"><input type="checkbox" name="publie" ${pt.publie !== false ? 'checked' : ''}> <span>Afficher sur la carte</span></label>
            <p class="erreur" role="alert"></p>
            <div style="display:flex;gap:8px"><button class="btn petit" type="submit">Enregistrer</button><button class="btn contour petit" type="button" data-action="pt-annuler">Annuler</button></div></form>`
          : '<button class="btn" data-action="pt-nouveau">Ajouter un point de collecte</button>'}
        ${(A.pts || []).map((x) => `<div class="carte ligne-adm"><div class="haut"><b>${esc(x.nom)}</b><span class="meta">${esc(TYPES_POINT[x.type] || x.type)}</span></div>
          <span class="meta">${esc([x.adresse, x.horaires].filter(Boolean).join(' · '))} · ${esc(Number(x.lat).toFixed(5))}, ${esc(Number(x.lng).toFixed(5))}</span>
          <div class="actions"><button class="btn petit" data-action="pt-modifier" data-id="${esc(x.id)}">Modifier</button><button class="btn contour petit" data-action="pt-supprimer" data-id="${esc(x.id)}">Supprimer</button></div></div>`).join('')}
        <p class="note">Pour placer un événement ou une action sur la carte, renseignez sa latitude et sa longitude dans « Événements et actions ».</p>`;
    }
    if (A.onglet === 'benevoles') {
      if (!A.ben.length) return '<p class="vide">Aucune candidature pour l’instant.</p>';
      const lib = Object.fromEntries(MISSIONS.map(([id, t]) => [id, t]));
      const parMission = MISSIONS.map(([id, t]) => `${t} : ${A.ben.filter((b) => b.statut !== 'decline' && (b.missions || []).includes(id)).length}`).join(' · ');
      return `<p class="note">${parMission}</p>` + A.ben.slice(0, 300).map((b) => `
        <div class="carte ligne-adm">
          <div class="haut"><b>${esc(b.prenom)} ${esc(b.nom)}</b><span class="statut s-ben-${esc(b.statut)}">${esc(STATUT_BEN[b.statut] || b.statut)}</span></div>
          <span class="meta">${esc(b.reference)} · ${esc(b.telephone)}${b.email ? ' · ' + esc(b.email) : ''}${b.ville ? ' · ' + esc(b.ville) : ''}${b.taille_tshirt ? ' · t-shirt ' + esc(b.taille_tshirt) : ''}</span>
          <span>${(b.missions || []).map((m) => esc(lib[m] || m)).join(' · ')}</span>
          ${b.disponibilites ? `<span class="meta">${esc(b.disponibilites)}</span>` : ''}
          <label class="champ" style="max-width:240px">Statut<select data-action-change="statut-benevole" data-id="${esc(b.id)}">${Object.entries(STATUT_BEN).map(([k, t]) => `<option value="${k}" ${b.statut === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        </div>`).join('');
    }
    if (A.onglet === 'annonces') {
      return `
        <form data-form="annonce" class="carte" novalidate>
          <b>Publier une actualité</b>
          <label class="champ">Titre<input name="titre" required maxlength="120"></label>
          <label class="champ">Texte<textarea name="texte" required maxlength="2000" rows="5"></textarea></label>
          <p class="erreur" role="alert"></p>
          <button class="btn" type="submit">Publier</button>
          <p class="note">L'actualité apparaît tout de suite sur l'accueil de l'appli.</p>
        </form>
        ${A.ann.length ? A.ann.map((a) => `<div class="carte ligne-adm"><div class="haut"><b>${esc(a.titre)}</b><span class="meta">${dateFr(a.created_at, true)}</span></div><span style="white-space:pre-line">${esc(a.texte)}</span><div class="actions"><button class="btn contour petit" data-action="supprimer-annonce" data-id="${esc(a.id)}">Supprimer</button></div></div>`).join('') : '<p class="vide">Aucune actualité publiée.</p>'}`;
    }
    if (A.onglet === 'resultats') {
      const n = (S.etat && S.etat.resultats) || 0;
      return `
        <div class="info">${I.info}<span>${n ? `${n} temps publiés. Ils sont visibles dans l'écran « Résultats ».` : 'Aucun résultat publié.'}</span></div>
        <form data-form="import-resultats" class="carte" novalidate>
          <b>Importer les temps</b>
          <p class="note">Collez une ligne par coureur : numéro de dossard puis temps (h:mm:ss ou mm:ss), séparés par un point-virgule, une virgule, une tabulation ou une espace. Vous pouvez copier deux colonnes depuis Excel. Un dossard déjà importé est mis à jour.</p>
          <label class="champ">Dossards et temps<textarea name="lignes" rows="8" placeholder="1;1:05:42&#10;2;1:07:10&#10;5001;42:18"></textarea></label>
          <label class="champ">Ou un fichier CSV<input name="fichier" type="file" accept=".csv,.txt,text/csv,text/plain"></label>
          <p class="erreur" role="alert"></p>
          <button class="btn" type="submit">Importer</button>
        </form>
        ${n ? '<button class="btn contour petit" data-action="vider-resultats">Effacer tous les résultats</button>' : ''}`;
    }
    if (A.onglet === 'fonds') {
      const f = (S.etat && S.etat.fonds) || { collecte: 0, donateurs: 0, objectif: C.fonds.objectif };
      return `
        <form data-form="fonds" class="carte" novalidate>
          <b>Ajuster le Fonds</b>
          <p class="note">Les dons et les dons ajoutés aux inscriptions s'ajoutent tout seuls à la validation. Ce formulaire sert aux versements reçus autrement (espèces, virement d'un sponsor).</p>
          <label class="champ">Montant collecté (FCFA)<input name="collecte" type="number" min="0" step="1" required value="${esc(f.collecte)}"></label>
          <label class="champ">Nombre de donateurs<input name="donateurs" type="number" min="0" step="1" required value="${esc(f.donateurs)}"></label>
          <p class="erreur" role="alert"></p>
          <button class="btn" type="submit">Enregistrer</button>
        </form>`;
    }
    return '';
  }

  function carteInscription(i, retrait) {
    const d = distance(i.distance);
    const actions = [];
    if (['en_attente', 'paiement_declare'].includes(i.statut)) actions.push(`<button class="btn petit" data-action="valider" data-id="${esc(i.id)}">Valider le paiement</button>`, `<button class="btn contour petit" data-action="annuler" data-id="${esc(i.id)}">Annuler</button>`);
    if (i.statut === 'paye') actions.push(i.retire ? `<button class="btn contour petit" data-action="retrait" data-id="${esc(i.id)}" data-v="0">Annuler le retrait</button>` : `<button class="btn ${retrait ? 'j' : ''} petit" data-action="retrait" data-id="${esc(i.id)}" data-v="1">Remettre le dossard</button>`);
    return `
      <div class="carte ligne-adm">
        <div class="haut"><b>${esc(i.prenom)} ${esc(i.nom)}</b><span class="statut s-${esc(i.statut)}">${esc(STATUT[i.statut] || i.statut)}${delaiDepasse(i) ? ' · délai dépassé' : ''}</span></div>
        ${i.dossard ? `<span style="font-size:${retrait ? 40 : 20}px;font-weight:800;line-height:1.1">Dossard ${esc(i.dossard)}${i.retire ? ' · retiré' : ''}</span>` : ''}
        <span class="meta">${esc(i.reference)} · ${esc(d.km)} · ${CAT[i.categorie] || ''} · ${fcfa(i.montant)}${i.don ? ` + don ${fcfa(i.don)}` : ''}</span>
        <span class="meta">${esc(i.telephone)} · ${i.sexe === 'F' ? 'Femme' : 'Homme'} · né(e) le ${dateFr(i.date_naissance)} · urgence : ${esc(i.urgence_nom)} ${esc(i.urgence_tel)}</span>
        ${i.transaction_id ? `<span class="meta">${i.operateur === 'orange' ? 'Orange Money' : 'MTN MoMo'} · transaction <b>${esc(i.transaction_id)}</b></span>` : ''}
        ${i.categorie === 'etudiant' && retrait ? `<div class="info j">${I.info}<span>Vérifier la carte d'étudiant.</span></div>` : ''}
        <div class="actions">${actions.join('')}</div>
      </div>`;
  }

  function admListe() {
    const A = S.adm; const q = A.q.trim().toLowerCase(); const qn = window.ODC_DATA.chiffres(q);
    const res = A.ins.filter((i) => (!A.statut || i.statut === A.statut) && (!A.dist || i.distance === A.dist) && (!q ||
      `${i.nom} ${i.prenom} ${i.reference}`.toLowerCase().includes(q) || (qn && (window.ODC_DATA.chiffres(i.telephone).includes(qn) || String(i.dossard || '') === qn))));
    if (!res.length) return `<p class="vide">${A.ins.length ? 'Aucun résultat.' : 'Aucune inscription pour l’instant.'}</p>`;
    return `<p class="note">${res.length} résultat${res.length > 1 ? 's' : ''}${res.length > 200 ? ' · 200 premiers affichés' : ''}</p>` + res.slice(0, 200).map((i) => carteInscription(i)).join('');
  }

  // Paiements déclarés, du plus ancien au plus récent (les plus urgents d'abord)
  function admVerification() {
    const A = S.adm; const q = String(A.vq || '').trim().toLowerCase(); const qn = window.ODC_DATA.chiffres(q);
    const tous = A.ins.filter((i) => i.statut === 'paiement_declare');
    const res = tous.filter((i) => (!A.vop || i.operateur === A.vop) && (!q || String(i.transaction_id || '').toLowerCase().includes(q)
        || String(i.reference || '').toLowerCase().includes(q) || (qn.length >= 6 && window.ODC_DATA.chiffres(i.telephone).includes(qn))))
      .sort((a, b) => String(a.paiement_declare_at || '').localeCompare(String(b.paiement_declare_at || '')));
    if (!tous.length) return '<p class="vide">Aucun paiement à vérifier. Tout est à jour.</p>';
    if (!res.length) return '<p class="vide">Aucun paiement ne correspond.</p>';
    const vieux = tous.filter((i) => Date.now() - new Date(i.paiement_declare_at).getTime() > 24 * 3600e3).length;
    return `<p class="note">${res.length} paiement${res.length > 1 ? 's' : ''} à vérifier${vieux ? ` · <b style="color:var(--rouge)">${vieux} en attente depuis plus de 24 h</b>` : ''}</p>`
      + res.slice(0, 200).map((i) => {
        const d = distance(i.distance); const age = Date.now() - new Date(i.paiement_declare_at).getTime();
        const ageTxt = age < 3600e3 ? `il y a ${Math.max(1, Math.round(age / 60000))} min` : age < 48 * 3600e3 ? `il y a ${Math.round(age / 3600e3)} h` : `il y a ${Math.round(age / 86400e3)} jours`;
        const refus = A.refus === i.id;
        return `
        <div class="carte ligne-adm">
          <div class="haut"><b>${esc(i.prenom)} ${esc(i.nom)}</b><span class="statut s-paiement_declare"${age > 24 * 3600e3 ? ' style="background:#fde2e1;color:var(--rouge)"' : ''}>${ageTxt}</span></div>
          <span><b style="font-size:17px">${fcfa((i.montant || 0) + (i.don || 0))}</b> · ${esc(i.operateur === 'orange' ? 'Orange Money' : 'MTN MoMo')} · transaction <span class="ref">${esc(i.transaction_id || '')}</span></span>
          <span class="note">Réf. ${esc(i.reference)} · ${esc(d ? d.km : i.distance)} · ${esc(i.telephone || '')}${i.refus_nombre ? ` · déjà refusé ${i.refus_nombre} fois` : ''}</span>
          ${refus ? `
          <form data-form="refus" data-id="${esc(i.id)}" class="pile" style="gap:6px" novalidate>
            <label class="champ">Motif (le coureur le verra)
              <select name="motif">
                <option>Identifiant de transaction introuvable sur notre relevé</option>
                <option>Montant reçu différent du montant à payer</option>
                <option>Paiement reçu sur un autre numéro que celui de l'association</option>
                <option value="autre">Autre motif…</option>
              </select></label>
            <label class="champ">Autre motif <span class="note">si « Autre motif »</span><input name="autre" maxlength="200"></label>
            <p class="erreur" role="alert"></p>
            <div style="display:flex;gap:8px"><button class="btn petit" type="submit">Confirmer le refus</button><button class="btn contour petit" type="button" data-action="refus-non">Annuler</button></div>
          </form>` : `
          <div class="actions"><button class="btn petit" data-action="valider" data-id="${esc(i.id)}">Valider le paiement</button><button class="btn contour petit" data-action="refus" data-id="${esc(i.id)}">Refuser…</button></div>`}
        </div>`;
      }).join('');
  }

  function admRetrait() {
    const q = String(S.adm.r || '').trim(); if (!q) return '';
    const up = q.toUpperCase(); const qn = window.ODC_DATA.chiffres(q);
    const res = S.adm.ins.filter((i) => i.reference === up || (qn && (String(i.dossard || '') === qn || (qn.length >= 8 && window.ODC_DATA.chiffres(i.telephone).endsWith(qn.slice(-9))))));
    if (!res.length) return '<p class="vide">Aucun coureur trouvé.</p>';
    return res.slice(0, 10).map((i) => carteInscription(i, true)).join('');
  }

  async function admCharger() {
    S.adm.chargement = true; S.adm.erreur = null; majAdm();
    try {
      const [ins, dons, cmd, ben, ann, evs, par, cand, grs, cts] = await Promise.all([D.inscriptions(), D.dons(), D.commandes(), D.benevoles(), D.annonces(),
        D.evenementsAdmin(), D.participations(), D.candidatures(), D.groupesAdmin(), D.contenusAdmin()]);
      const [pubs, pts, suivi] = await Promise.all([D.publicationsAdmin(), D.pointsAdmin(), D.suiviEtat()]);
      Object.assign(S.adm, { ins, dons, cmd, ben, ann, evs, par, cand, grs, cts, pubs, pts, suivi });
      try { S.adm.orgs = D.organisationsAdmin ? await D.organisationsAdmin() : []; } catch (e) { S.adm.orgs = []; }
      S.etat = await D.etatPublic(); S.annonces = ann;
    } catch (e) { S.adm.erreur = e.message; }
    S.adm.chargement = false; majAdm();
  }
  function majAdm() {
    const el = document.getElementById('adm'); if (el) el.innerHTML = admContenu(); else if (route() === 'admin') rendre(false);
    const o = document.getElementById('adm-onglets'); if (o) o.innerHTML = ongletsAdm();
  }


  // Quiz : format texte de l'espace organisateurs
  function lireQuiz(t) {
    const qs = []; let cur = null;
    for (const brut of String(t || '').split(/\r?\n/)) {
      const l = brut.trim(); if (!l) continue;
      if (l.startsWith('?')) { cur = { q: l.slice(1).trim(), choix: [], bonne: -1, explication: '' }; qs.push(cur); }
      else if (!cur) throw new Error('Commencez chaque question par « ? »');
      else if (l.startsWith('*')) { cur.bonne = cur.choix.length; cur.choix.push(l.slice(1).trim()); }
      else if (l.startsWith('-')) cur.choix.push(l.slice(1).trim());
      else if (l.startsWith('>')) cur.explication = l.slice(1).trim();
      else throw new Error('Ligne non comprise : ' + l);
    }
    qs.forEach((q, i) => { if (q.choix.length < 2 || q.bonne < 0) throw new Error(`Question ${i + 1} : il faut au moins 2 réponses dont une marquée « * »`); });
    return qs;
  }
  const quizTexte = (qs) => qs.map((q) => [`? ${q.q}`, ...q.choix.map((c, k) => `${k === q.bonne ? '*' : '-'} ${c}`), q.explication ? `> ${q.explication}` : ''].filter(Boolean).join('\n')).join('\n\n');

  // Lecture d'une liste « dossard ; temps »
  function lireTemps(texteBrut) {
    const lignes = []; const rejets = []; const vus = new Set();
    for (const brut of String(texteBrut).split(/\r?\n/)) {
      const l = brut.trim(); if (!l) continue;
      const m = /^(\d{1,5})[\s;,\t]+(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[.,]\d+)?$/.exec(l);
      if (!m) { if (!/dossard/i.test(l)) rejets.push(l); continue; }
      const sec = (Number(m[2] || 0) * 3600) + Number(m[3]) * 60 + Number(m[4]);
      if (Number(m[4]) > 59 || (m[2] && Number(m[3]) > 59) || sec < 60 || sec > 36000) { rejets.push(l); continue; }
      const dossard = Number(m[1]); if (vus.has(dossard)) { rejets.push(l + ' (doublon)'); continue; }
      vus.add(dossard); lignes.push({ dossard, secondes: sec });
    }
    return { lignes, rejets };
  }

  function csv(k) {
    const A = S.adm;
    const tables = {
      ins: [A.ins, ['reference', 'created_at', 'statut', 'dossard', 'retire', 'nom', 'prenom', 'sexe', 'date_naissance', 'telephone', 'email', 'ville', 'distance', 'categorie', 'montant', 'don', 'operateur', 'transaction_id', 'urgence_nom', 'urgence_tel']],
      dons: [A.dons, ['reference', 'created_at', 'statut', 'montant', 'nom', 'telephone', 'operateur', 'transaction_id']],
      cmd: [A.cmd, ['reference', 'created_at', 'statut', 'nom', 'telephone', 'inscription_ref', 'articles']],
      ben: [A.ben, ['reference', 'created_at', 'statut', 'nom', 'prenom', 'telephone', 'email', 'ville', 'missions', 'disponibilites', 'taille_tshirt']],
      par: [A.par.filter((p) => !A.parEv || p.evenement_id === A.parEv).map((p) => ({ ...p, evenement: (A.evs.find((e) => e.id === p.evenement_id) || {}).titre })), ['reference', 'created_at', 'evenement', 'statut', 'prenom', 'nom', 'telephone', 'email', 'personnes', 'message']],
      cand: [A.cand.filter((c) => !A.candType || c.type === A.candType), ['reference', 'created_at', 'type', 'statut', 'organisation', 'prenom', 'nom', 'telephone', 'email', 'ville', 'titre', 'message']]
    };
    const [rows, cols] = tables[k];
    const cell = (v) => { let s = v == null ? '' : Array.isArray(v) ? v.map((a) => (typeof a === 'object' ? `${a.qte}x ${a.id}${a.taille ? ' ' + a.taille : ''}` : a)).join(' | ') : String(v); if (/^\s*[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const texte = '﻿' + [cols.join(';')].concat(rows.map((r) => cols.map((c) => cell(r[c])).join(';'))).join('\r\n');
    const nom = `odyssee-${({ ins: 'inscriptions', dons: 'dons', cmd: 'boutique', ben: 'benevoles', par: 'participations', cand: 'demandes' })[k]}-${new Date().toISOString().slice(0, 10)}.csv`;
    try {
      const url = URL.createObjectURL(new Blob([texte], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a'); a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e) { /* téléchargement bloqué */ }
    // Pas de copie automatique dans le presse-papiers : il contiendrait des données personnelles
    // accessibles à d'autres applications du poste.
    toast('Fichier téléchargé : ' + rows.length + ' ligne' + (rows.length > 1 ? 's' : '') + '.');
  }
  return { basculerActif, admCharger, admListe, admRetrait, admVerification, chargerEquipe, csv, lireQuiz, lireTemps, majAdm, urlAppli };
};
