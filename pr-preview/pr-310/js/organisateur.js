/*
 * Odyssée Event-Connect · espace organisateur (#event/<slug>/organisateur)
 *
 * Une organisation gère elle-même son événement :
 *   - tableau de bord (inscrits, présents, activités) ;
 *   - liste des inscrits, recherche, export CSV, annulation (owner/admin) ;
 *   - programme : ajouter, modifier, publier ou retirer une activité (owner/admin) ;
 *   - textes et couleurs de l'espace (owner/admin).
 * Le rôle vient de la base (mon_role_evenement) ; chaque fonction serveur
 * revérifie les droits. Le « lecteur » ne fait que lire ; le « scanner » n'a
 * pas accès ici (il pointe à l'entrée, sans voir la liste).
 */
window.ODC_ORGANISATEUR = function (x) {
  const { S, D, esc, entete, segments, rendre, lienOnglet, retourEv } = x;
  const avecMfa = x.avecMfa || ((f) => f());   // code 2FA demandé seulement si le serveur l'exige (fenêtre de l'appli)
  const toast = x.toast || ((m) => { o0Erreur(m); });
  function o0Erreur(m) { if (S.org) { S.org.erreur = m; rendre(false); } }

  const TYPES_ACT = [['webinaire', 'Webinaire'], ['atelier', 'Atelier'], ['conference', 'Conférence'], ['hackathon', 'Hackathon'],
    ['concours', 'Concours'], ['billetterie', 'Billetterie'], ['autre', 'Autre']];
  const STATUTS = { inscrit: 'Inscrit', present: 'Présent', absent: 'Absent', annule: 'Annulé', en_attente: 'En attente' };
  const peutEcrire = () => ['owner', 'admin', 'staff'].includes(S.org.role);
  const fmtDate = (d, h) => { if (!d) return ''; try { return new Date(d).toLocaleString('fr-FR', h ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } };
  const pl = (n, mot) => `${n} ${mot}${Number(n) > 1 ? 's' : ''}`;
  const heure = (d) => { try { return new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };

  const enLigne = (t) => !!t && !!t.evenement && /^en ligne/i.test(t.evenement.lieu || '');   // lieu « En ligne » posé par la base (026)
  // Lien Zoom / Meet / Teams : visible ici par l'équipe de l'événement, jamais sur la page publique.
  function carteVisio(o) {
    const lien = o.visio && o.visio.lien_visio;
    return `<form data-form="org-visio" class="carte pile" style="gap:8px" novalidate>
        <b>Lien de connexion du webinaire</b>
        ${peutEcrire() ? `<label class="champ">Lien Zoom, Google Meet ou Teams<input name="lien" type="url" inputmode="url" maxlength="500" value="${esc(lien || '')}" placeholder="https://…"></label>
          <p class="erreur" role="alert"></p><button class="btn petit" type="submit" style="align-self:flex-start">Enregistrer le lien</button>`
        : `<span class="note">${lien ? esc(lien) : o.visio && o.visio.lien_masque ? 'Lien ajouté par l\'organisateur (visible par le responsable et les administrateurs).' : 'Pas encore de lien.'}</span>`}
        <span class="note">Seules les personnes inscrites le reçoivent, via le bouton « Rejoindre le webinaire » (jusqu'à la fin de l'événement). Chaque connexion compte comme présence.</span>
      </form>`;
  }
  function etat(e) {
    if (!S.org || S.org.evId !== e.id) { S.org = { evId: e.id, role: undefined, tableau: null, inscrits: null, equipe: undefined, q: '', qs: '', confirme: null, edit: null, erreur: null }; S.orgOnglet = 'tableau'; }
    if (!S.orgOnglet) S.orgOnglet = 'tableau';
    return S.org;
  }

  async function charger(o, quoi) {
    // Réponse dépassée (autre événement, ou liste redemandée depuis) : elle ne touche ni la liste ni le message d'erreur.
    // Le numéro est relevé dès l'entrée : une recherche lancée pendant la lecture du tableau suffit à la dépasser.
    let demande = o.reqInscrits || 0; const depassee = () => S.org !== o || (o.reqInscrits || 0) !== demande;
    try {
      if (quoi !== 'inscrits') o.tableau = await D.orgTableau(o.evId);
      if (quoi !== 'inscrits' && enLigne(o.tableau) && D.orgVisio) o.visio = await D.orgVisio(o.evId).catch(() => null);
      // Statistiques : jamais bloquantes (si elles échouent, le tableau s'affiche sans la section).
      if (quoi !== 'inscrits' && D.orgStatistiques) {
        const n = o.reqStats = (o.reqStats || 0) + 1;
        const st = await D.orgStatistiques(o.evId).catch(() => null);
        if (S.org === o && o.reqStats === n) o.stats = st;
      }
      // Dons déclarés d'un événement privé (060)
      if (quoi !== 'inscrits' && D.orgContributions && o.tableau && o.tableau.evenement && o.tableau.evenement.visibilite === 'prive') {
        o.dons = await D.orgContributions(o.evId).catch(() => o.dons || null);
      }
      if (quoi === 'inscrits' || (quoi === 'tout' && S.orgOnglet === 'inscrits')) {
        // Numéro de requête : seule la DERNIÈRE demande de liste peut s'afficher, même si deux recherches
        // identiques se suivent et répondent dans le désordre.
        demande = o.reqInscrits = (o.reqInscrits || 0) + 1;
        let r = await D.orgInscrits(o.evId, o.qs);
        // Très grande liste (plus d'une page) avec un mot déjà saisi : c'est la base qui cherche.
        if (!depassee() && !o.qs && o.q && r.lignes.length < r.total) { o.qs = o.q; r = await D.orgInscrits(o.evId, o.qs); }
        if (!depassee()) o.inscrits = r;
      }
      if (!depassee()) o.erreur = null;
    } catch (err) {
      if (!depassee()) {
        const m = err.utilisateur ? err.message : 'Connexion impossible. Vérifiez votre réseau et réessayez.';
        // Actualisation ratée alors que la liste est déjà là (réseau coupé à l'entrée) : on la garde, on prévient.
        if (quoi === 'inscrits' && o.inscrits) toast('Liste non actualisée. ' + m); else o.erreur = m;
      }
    }
    if (S.evOnglet !== 'organisateur') return;
    // Pendant une recherche, seule la liste change : le champ garde le curseur et le clavier reste ouvert.
    const champ = document.querySelector('[data-org=q]');
    if (quoi === 'inscrits' && !o.erreur && champ && document.activeElement === champ && S.org === o) majResultats(o); else rendre(false);
  }

  // ---------- Équipe (lecture seule ; ajouts et retraits : super-admin, console) ----------
  const ROLES = { owner: 'Responsable', admin: 'Administrateur', scanner: 'Accueil des invités (scan)', lecteur: 'Lecteur (consultation)' };
  function chargerEquipe(o) {
    o.equipe = null;
    // o est l'état de CET événement : si on change d'événement entre-temps, S.org est un autre objet
    // et la réponse tardive n'est ni affichée ni mélangée à l'événement suivant.
    D.orgEquipe(o.evId).then((r) => { o.equipe = r; }, (err) => { o.equipe = { erreur: err.utilisateur ? err.message : 'Chargement impossible.' }; })
      .then(async () => {
        // Responsable / administrateur : invitations avec leur identifiant (pour les supprimer ou les remplacer).
        if (peutEcrire() && D.orgEquipeAdmin && o.equipe && !o.equipe.erreur) {
          try { const id = await orgIdDe(o); if (id) { const a = await D.orgEquipeAdmin(id); if (a && S.org === o) o.equipe.invitations = a.invitations || o.equipe.invitations; } }
          catch (e) { /* on garde la liste simple */ }
        }
      })
      .then(() => { if (S.org === o && S.evOnglet === 'organisateur' && S.orgOnglet === 'equipe') rendre(false); });
  }
  // Identifiant de l'organisation de l'événement : direct si connu, sinon retrouvé par son slug (organisations gérées par le compte).
  async function orgIdDe(o) {
    if (o.orgId) return o.orgId;
    const ev = (S.evs || []).find((x) => x.id === o.evId) || S.evContext || {};
    o.orgId = ev.organisation_id || (ev.organisation_slug && D.orgIdParSlug ? await D.orgIdParSlug(ev.organisation_slug) : null);
    return o.orgId;
  }
  function equipe(o) {
    if (o.equipe === undefined) chargerEquipe(o);
    const q = o.equipe;
    if (!q) return '<p class="vide">Chargement…</p>';
    if (q.erreur) return `<p class="vide">${esc(q.erreur)}</p>`;
    const membres = (q.membres || []).map((m) => `<div class="org-ligne"><span><b>${esc(m.email)}</b>${m.moi ? ' <em class="note">(vous)</em>' : ''}</span><span class="note">${esc(ROLES[m.role] || m.role)}</span></div>`).join('')
      || '<p class="note" style="margin:0">Personne pour le moment.</p>';
    const invit = (q.invitations || []).map((i) => i.id && i.annulable !== false ? ligneInvitation(o, i) : `<div class="org-ligne"><span>${esc(ROLES[i.role] || i.role)}${i.reservee ? ' <em class="note">· réservée à une adresse</em>' : ''}</span><span class="note">expire le ${esc(new Date(i.expire_le).toLocaleDateString('fr-BE'))}</span></div>`).join('');
    return `<div class="carte pile" style="gap:8px"><b>Équipe de ${esc(q.organisation || 'l\'organisation')}</b>${membres}</div>
      ${invit ? `<div class="carte pile" style="gap:8px"><b>Invitations en attente</b>${invit}</div>` : ''}
      ${inviter(o)}
      <p class="note" style="margin:0">Ces personnes gèrent tous les événements de l'organisation selon leur rôle. Pour changer un rôle ou retirer quelqu'un : Odyris → Équipe, ou L'Odyssée.</p>`;
  }

  // Invitation en attente : un clic l'ouvre ; on peut la supprimer (le lien ne marche plus) ou la remplacer
  // par un nouveau lien (même rôle, même adresse réservée), à renvoyer : l'ancien lien ne peut pas être réaffiché.
  function ligneInvitation(o, i) {
    const ouvert = o.invitSel === i.id;
    const exp = new Date(i.expire_le).toLocaleDateString('fr-FR');
    return `<button type="button" class="org-ligne org-invit${ouvert ? ' ouvert' : ''}" data-action="org-invit-ouvrir" data-id="${esc(i.id)}" aria-expanded="${ouvert}">
        <span>${esc(ROLES[i.role] || i.role)}${i.email ? ` <em class="note">· ${esc(i.email)}</em>` : i.reservee ? ' <em class="note">· réservée à une adresse</em>' : ''}</span><span class="note">expire le ${esc(exp)} ›</span></button>
      ${ouvert ? `<div class="pile org-invit-actions" style="gap:8px">
        <span class="note">Le lien déjà envoyé ne peut pas être réaffiché. « Nouveau lien » le remplace (même rôle${i.email ? ', même adresse' : ''}) ; « Supprimer » le rend inutilisable.</span>
        <div class="grille2"><button class="btn petit" type="button" data-action="org-invit-renouveler" data-id="${esc(i.id)}" data-role="${esc(i.role)}" data-email="${esc(i.email || '')}"${o.invitEnCours ? ' disabled' : ''}>Nouveau lien</button>
          <button class="btn r petit" type="button" data-action="org-invit-annuler" data-id="${esc(i.id)}"${o.invitEnCours ? ' disabled' : ''}>Supprimer ce lien</button></div>
        ${o.invitErreur ? `<p class="erreur" role="alert" style="margin:0">${esc(o.invitErreur)}</p>` : ''}
      </div>` : ''}`;
  }

  // Inviter quelqu'un depuis l'appli (même fonction serveur qu'Odyris : odyris_org_inviter, double
  // authentification récente exigée). Le responsable invite tous les rôles, l'administrateur seulement
  // l'accueil et la consultation. Le lien est montré une seule fois, à envoyer à la personne.
  function inviter(o) {
    const roles = o.role === 'owner' || o.role === 'staff' ? ['owner', 'admin', 'scanner', 'lecteur'] : o.role === 'admin' ? ['scanner', 'lecteur'] : [];
    if (!roles.length) return '';
    const l = o.invitLien;
    if (l) {
      const msg = `Bonjour, vous êtes invité(e) à rejoindre l'équipe ${l.organisation || ''} sur Odyssée Event-Connect (${ROLES[l.role] || l.role}). Ouvrez ce lien pour créer votre accès : ${l.url}`;
      return `<div class="carte pile" style="gap:8px;background:var(--vert-c)"><b>Lien d'invitation prêt</b>
        <span class="note">À envoyer à la personne (valable 7 jours, une seule utilisation). Il ne sera plus affiché ensuite.</span>
        <input class="champ-lien" readonly value="${esc(l.url)}" aria-label="Lien d'invitation">
        <div class="grille2"><a class="btn wa petit" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Envoyer sur WhatsApp</a>
          <a class="btn contour petit" href="mailto:${esc(l.email || '')}?subject=${encodeURIComponent('Invitation à rejoindre l\'équipe')}&body=${encodeURIComponent(msg)}">Envoyer par e-mail</a></div>
        <button class="lien" type="button" data-action="copier-lien" data-lien="${esc(l.url)}">Copier le lien</button>
        <button class="btn contour petit" type="button" data-action="org-invit-fermer">Inviter une autre personne</button></div>`;
    }
    return `<form data-form="org-inviter" class="carte pile" style="gap:8px" novalidate autocomplete="off">
        <b>Inviter quelqu'un dans l'équipe</b>
        <label class="champ">Rôle<select name="role">${roles.map((r) => `<option value="${r}"${r === 'scanner' ? ' selected' : ''}>${esc(ROLES[r])}</option>`).join('')}</select></label>
        <label class="champ">Réserver à l'adresse <small>facultatif : seule cette adresse pourra utiliser le lien</small><input name="email" type="email" maxlength="254" autocomplete="off"></label>
        <p class="erreur" role="alert"></p>
        <button class="btn" type="submit">Créer le lien d'invitation</button>
        <span class="note">Protégé par la double authentification : le code est demandé au besoin (au plus toutes les 15 minutes) et peut être activé ici.</span>
      </form>`;
  }

  function connexion(e) {
    return `${entete('Espace organisateur', retourEv(e), e.titre)}
      <div class="pad pile">
        <p class="note" style="margin:0">Réservé aux organisateurs de cet événement. Connectez-vous avec votre compte (celui avec lequel vous avez rejoint l'équipe).</p>
        <form data-form="org-connexion" class="carte" novalidate>
          <label class="champ">E-mail<input name="email" type="email" required autocomplete="username"></label>
          <label class="champ">Mot de passe<input name="mdp" type="password" required autocomplete="current-password"></label>
          <p class="erreur" role="alert"></p>
          <button class="btn" type="submit">Se connecter</button>
        </form>
        ${D.mode !== 'demo' ? '<a class="lien-equipe" href="#motdepasse-oubli">Mot de passe oublié ?</a>' : ''}
      </div>`;
  }

  // ---------- Accueil en direct (046) : mise à jour toutes les 2 secondes ----------
  // Pendant que l'accueil scanne, la tablette ou l'ordinateur du responsable affiche les
  // compteurs et les dernières arrivées. S'arrête dès que le bloc n'est plus à l'écran.
  const LIB_REFUS = { deja: 'Déjà entré', invalide: 'Billet invalide', autre_evenement: 'Billet d\'un autre événement', annule: 'Inscription annulée',
    expire: 'Billet expiré', desactive: 'Billet bloqué', verification: 'Vérification refusée', bloque: 'Trop d\'essais' };
  const qui = (m) => String(m || '').split('@')[0];   // début de l'adresse du membre de l'équipe
  function htmlDirect(o) {
    const c = o.dCompteurs || {}; const arr = o.dArrivees || []; const refus = o.dRefus || []; const agents = o.dAgents || [];
    const h = (x) => new Date(x).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    return `<b style="display:flex;align-items:center;gap:8px"><span class="org-pastille-direct${o.dErreur ? ' ko' : ''}"></span>Accueil en direct</b>
      <div class="stats"><div class="stat"><b>${esc(c.presents != null ? c.presents : '…')}</b><span>présents</span></div>
        <div class="stat"><b>${esc(c.inscrits != null ? c.inscrits : '…')}</b><span>inscrits</span></div>
        <div class="stat"><b>${esc(c.inscrits != null ? Math.max(0, c.inscrits - (c.presents || 0)) : '…')}</b><span>encore attendus</span></div></div>
      ${arr.length ? arr.slice(0, 12).map((a) => `<div class="org-ligne${Date.now() - a.neuf < 6000 ? ' org-neuf' : ''}"><span><b>${esc(((a.prenom || '') + ' ' + (a.nom || '')).trim())}</b>${a.personnes > 1 ? ` · ${esc(a.personnes)} personnes` : ''}</span><span class="note">${esc(h(a.arrivee_le))}${a.agent ? ' · ' + esc(qui(a.agent)) : ''}</span></div>`).join('')
        : '<span class="note">Les personnes scannées à l\'entrée apparaissent ici toutes seules.</span>'}
      ${refus.length ? `<b style="margin-top:6px">Refus récents</b>${refus.slice(0, 8).map((r) => `<div class="org-ligne org-refus${Date.now() - r.neuf < 6000 ? ' org-neuf' : ''}"><span><b>${esc(LIB_REFUS[r.resultat] || r.resultat)}</b>${r.prenom ? ' · ' + esc(((r.prenom || '') + ' ' + (r.nom || '')).trim()) : ''}</span><span class="note">${esc(h(r.le))}${r.agent ? ' · ' + esc(qui(r.agent)) : ''}</span></div>`).join('')}` : ''}
      ${agents.length ? `<b style="margin-top:6px">Par membre de l'accueil (24 h)</b>${agents.map((g) => `<div class="org-ligne"><span>${esc(qui(g.agent))}</span><span class="note">${esc(pl(g.entrees, 'entrée'))}${g.refus ? ' · ' + esc(g.refus) + ' refus' : ''}</span></div>`).join('')}` : ''}
      <span class="note" style="margin:0">${o.dErreur ? 'Connexion perdue : nouvel essai dans 2 secondes.' : o.dMaj ? 'Mis à jour à ' + esc(o.dMaj.toLocaleTimeString('fr-FR')) : 'Chargement…'}</span>`;
  }
  function demarrerDirect(e, o) {
    if (o.dMinuterie || !D.accueilDirect) return;
    if (o.dEv !== e.id) { o.dEv = e.id; o.dCurseur = null; o.dArrivees = []; o.dVus = new Set(); o.dCompteurs = null; o.dRefus = []; o.dRefusVus = new Set(); o.dAgents = []; }
    const tick = async () => {
      o.dMinuterie = null;
      const z = document.getElementById('org-direct'); if (!z || z.dataset.ev !== e.id) return;   // bloc quitté : on s'arrête
      if (!document.hidden) {
        try {
          const r = await D.accueilDirect(e.id, o.dCurseur);
          o.dCurseur = r.curseur; o.dCompteurs = r.compteurs; o.dErreur = null; o.dMaj = new Date();
          (r.arrivees || []).filter((a) => !o.dVus.has(a.reference)).reverse().forEach((a) => { o.dVus.add(a.reference); o.dArrivees.unshift(Object.assign({ neuf: Date.now() }, a)); });
          o.dArrivees = o.dArrivees.slice(0, 60);
          o.dRefusVus = o.dRefusVus || new Set();
          (r.refus || []).filter((x) => !o.dRefusVus.has(x.id)).reverse().forEach((x) => { o.dRefusVus.add(x.id); (o.dRefus = o.dRefus || []).unshift(Object.assign({ neuf: Date.now() }, x)); });
          o.dRefus = (o.dRefus || []).slice(0, 30); o.dAgents = r.agents || o.dAgents;
        } catch (x) { o.dErreur = x.message || 'erreur'; }
        const z2 = document.getElementById('org-direct'); if (z2 && z2.dataset.ev === e.id) z2.innerHTML = htmlDirect(o); else return;
      }
      o.dMinuterie = setTimeout(tick, 2000);
    };
    o.dMinuterie = setTimeout(tick, 300);
  }

  // ---------- Tableau de bord ----------
  function tableau(e, t) {
    const tot = t.totaux || {};
    const places = t.evenement.places;
    const acts = t.activites || [];
    return `
      <div class="carte pile" style="gap:6px">
        <b>${esc(t.evenement.titre)}</b>
        <span class="note">${esc(t.evenement.organisation || '')}${t.evenement.date_texte ? ' · ' + esc(t.evenement.date_texte) : t.evenement.date_debut ? ' · ' + esc(fmtDate(t.evenement.date_debut)) : ''}</span>
        <span class="org-statut ${t.evenement.publie ? 'ok' : ''}">${t.evenement.publie ? 'Publié : visible dans l\'appli' : 'Pas encore publié : L\'Odyssée valide la mise en ligne'}</span>
      </div>
      <div class="stats">
        <div class="stat"><b>${esc(tot.personnes || 0)}</b><span>personnes inscrites</span></div>
        <div class="stat"><b>${esc(tot.presents || 0)}</b><span>${enLigne(t) ? 'connectées au webinaire' : "présentes à l'entrée"}</span></div>
        <div class="stat"><b>${esc(tot.inscriptions || 0)}</b><span>inscriptions</span></div>
        <div class="stat"><b>${esc(tot.dernieres_24h || 0)}</b><span>dernières 24 h</span></div>
        ${places ? `<div class="stat"><b>${esc(Math.max(0, places - (tot.personnes || 0)))}</b><span>places restantes sur ${esc(places)}</span></div>` : ''}
        ${tot.annulees ? `<div class="stat"><b>${esc(tot.annulees)}</b><span>annulées</span></div>` : ''}
      </div>
      ${enLigne(t) ? '' : `<div class="carte pile" id="org-direct" data-ev="${esc(e.id)}" aria-live="polite" style="gap:8px">${htmlDirect(etat(e))}</div>`}
      ${statistiques(S.org && S.org.stats, t)}
      ${acts.length ? `<div class="carte pile" style="gap:8px"><b>Par activité</b>
        ${acts.map((a) => `<div class="org-ligne"><span>${esc(a.titre)}${a.publie ? '' : ' <em class="note">(brouillon)</em>'}</span><span class="note">${a.places ? esc(a.inscrits) + ' / ' + esc(pl(a.places, 'place')) : esc(pl(a.inscrits, 'inscrit'))} · ${esc(pl(a.presents, 'présent'))}</span></div>`).join('')}
      </div>` : ''}
      <div class="pile" style="gap:8px">
        <a class="btn" href="${lienOnglet(e, 'pointage')}">Accueil des invités (scanner les pass)</a>
        ${enLigne(t) ? '' : `<a class="btn contour" href="plan-salle.html#${encodeURIComponent(e.id)}">Plan de salle (tables, chaises, placement)</a>`}
        ${peutEcrire() ? `<a class="btn contour" href="https://odyris.odyssee-env.com/" target="_blank" rel="noopener">Ouvrir Odyris (accueil en direct, équipe, inscrits)</a>
        <span class="note">Odyris s'ouvre dans un nouvel onglet ; connectez-vous avec le même e-mail et le même mot de passe.</span>` : ''}
        <a class="btn contour" href="${lienOnglet(e)}">Voir la page publique</a>
        <button class="btn contour" type="button" data-action="org-actualiser">Actualiser les chiffres</button>
        <button class="btn contour" type="button" data-action="org-deconnexion">Se déconnecter</button>
      </div>`;
  }

  // ---------- Tableau de bord : courbes et rapport partenaires ----------
  // Uniquement des chiffres agrégés (org_statistiques, 034) : rien de personnel.
  const jourCle = (d) => d.toLocaleDateString('sv-SE');   // AAAA-MM-JJ local
  const fmtJour = (cle, long) => { try { const [a, m, j] = cle.split('-').map(Number); return new Date(a, m - 1, j).toLocaleDateString('fr-FR', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' }); } catch (e) { return cle; } };
  const pct = (a, b) => (b > 0 ? Math.round((100 * a) / b) : 0);

  // Série continue de jours (les jours sans inscription valent 0), au plus 30 jours jusqu'à aujourd'hui.
  // n = PERSONNES inscrites ce jour-là (une inscription peut compter plusieurs personnes) ; ins = nombre d'inscriptions.
  function serieJours(parJour) {
    if (!parJour || !parJour.length) return [];
    const map = {}; const ins = {}; parJour.forEach((x) => { map[x.jour] = Number(x.personnes) || 0; ins[x.jour] = Number(x.inscriptions) || 0; });
    const fin = new Date(); fin.setHours(12, 0, 0, 0);
    const premier = parJour[0].jour.split('-').map(Number); const debut = new Date(premier[0], premier[1] - 1, premier[2], 12);
    const limite = new Date(fin); limite.setDate(limite.getDate() - 29);
    const d = debut < limite ? limite : debut; const out = [];
    for (let i = 0; d <= fin && i < 31; i += 1) { const k = jourCle(d); out.push({ cle: k, n: map[k] || 0, ins: ins[k] || 0 }); d.setDate(d.getDate() + 1); }
    return out;
  }

  // Histogramme SVG accessible (titre lisible par les lecteurs d'écran, valeurs au survol).
  function barres(points, legende, etiquette) {
    if (!points.length) return '';
    const max = Math.max(1, ...points.map((p) => p.n)); const W = 300; const H = 96; const pas = W / points.length; const l = Math.max(2, Math.min(pas * 0.72, 26));
    const rects = points.map((p, i) => {
      const h = p.n ? Math.max(3, (p.n / max) * (H - 4)) : 1.5;
      return `<rect x="${(i * pas + (pas - l) / 2).toFixed(1)}" y="${(H - h).toFixed(1)}" width="${l.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${p.n ? 'var(--vert)' : 'var(--ligne)'}"><title>${esc(etiquette(p))} : ${esc(p.n)}${p.ins !== undefined ? ` (${esc(pl(p.ins, 'inscription'))})` : ''}</title></rect>`;
    }).join('');
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" preserveAspectRatio="none" role="img" aria-label="${esc(legende)}" style="display:block">${rects}</svg>
      <div class="org-ligne note" style="font-size:12px"><span>${esc(etiquette(points[0]))}</span>${points.length > 1 ? `<span>${esc(etiquette(points[points.length - 1]))}</span>` : ''}</div>`;
  }

  // Jour d'arrivées le plus récent : courbe heure par heure, de la première à la dernière heure pointée.
  function arriveesDuJour(arr) {
    if (!arr || !arr.length) return null;
    const jour = arr.reduce((m, x) => (x.jour > m ? x.jour : m), arr[0].jour);
    const duJour = arr.filter((x) => x.jour === jour); const map = {}; duJour.forEach((x) => { map[x.heure] = Number(x.personnes) || 0; });
    const hs = duJour.map((x) => Number(x.heure)); const h0 = Math.min(...hs); const h1 = Math.max(...hs);
    const points = []; for (let h = h0; h <= h1; h += 1) points.push({ h, n: map[h] || 0 });
    const pic = points.reduce((m, p) => (p.n > m.n ? p : m), points[0]);
    return { jour, points, pic, total: points.reduce((a, p) => a + p.n, 0) };
  }

  function statistiques(st, t) {
    if (!st || !st.totaux) return '';
    const tot = st.totaux; const pers = Number(tot.personnes) || 0; const pres = Number(tot.presents) || 0;
    const serie = serieJours(st.par_jour || []); const arr = arriveesDuJour(st.arrivees_par_heure || []);
    const meilleur = serie.reduce((m, p) => (p.n > m.n ? p : m), { n: 0 });
    const sept = serie.slice(-7).reduce((a, p) => a + p.n, 0);
    const bloc = [];
    bloc.push(`<div class="stats">
        <div class="stat"><b>${esc(pct(pres, pers))} %</b><span>taux de présence (${esc(pres)} / ${esc(pers)})</span></div>
        <div class="stat"><b>${esc(sept)}</b><span>personnes inscrites ces 7 derniers jours</span></div>
      </div>`);
    if (serie.length > 1) {
      bloc.push(`<div class="carte pile" style="gap:6px"><b>Personnes inscrites par jour</b>
        <span class="note">${serie.length} derniers jours${meilleur.n ? ` · meilleur jour : ${esc(fmtJour(meilleur.cle))} (${esc(pl(meilleur.n, 'personne'))})` : ''}</span>
        ${barres(serie, 'Personnes inscrites par jour', (p) => fmtJour(p.cle))}</div>`);
    }
    if (arr) {
      bloc.push(`<div class="carte pile" style="gap:6px"><b>Arrivées à l'entrée</b>
        <span class="note">${esc(fmtJour(arr.jour, true))} · ${esc(pl(arr.total, 'personne'))} · pic à ${esc(arr.pic.h)} h (${esc(arr.pic.n)})</span>
        ${barres(arr.points, "Personnes arrivées par heure", (p) => p.h + ' h')}</div>`);
    }
    const parCat = (st.par_categorie || []).filter((c) => c && c.nom);
    if (parCat.length) {
      bloc.push(`<div class="carte pile" style="gap:6px"><b>Par catégorie de billet</b>
        <table class="table-cat"><thead><tr><th scope="col">Catégorie</th><th scope="col">Billets</th><th scope="col">Personnes</th><th scope="col">Présents</th><th scope="col">Places</th></tr></thead><tbody>
        ${parCat.map((c) => `<tr><th scope="row">${esc(c.nom)}</th><td>${esc(c.inscriptions)}</td><td>${esc(c.personnes)}</td><td>${esc(c.presents)}</td><td>${c.places ? esc(c.places) : '—'}</td></tr>`).join('')}
        </tbody></table></div>`);
    }
    const ins = Number(tot.inscriptions) || 0;
    if (ins) bloc.push(`<p class="note">Consentement enregistré pour ${esc(tot.consentements || 0)} inscription${ins > 1 ? 's' : ''} sur ${esc(ins)} (trace tenue depuis le 19 décembre 2026) · ${esc(tot.avec_email || 0)} avec adresse e-mail.</p>`);
    bloc.push('<button class="btn contour" type="button" data-action="org-rapport">Rapport pour les partenaires (PDF)</button>');
    return bloc.join('');
  }

  // Rapport imprimable (ou enregistrable en PDF) : chiffres seulement, aucune donnée personnelle.
  function rapport(o) {
    const t = o.tableau; const st = o.stats; if (!t || !st) return;
    const e = t.evenement || {}; const tot = st.totaux || {}; const pers = Number(tot.personnes) || 0; const pres = Number(tot.presents) || 0;
    const serie = serieJours(st.par_jour || []); const arr = arriveesDuJour(st.arrivees_par_heure || []);
    const acts = (t.activites || []).filter((a) => a.publie);
    const ligne = (k, v) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`;
    const coul = /^#[0-9a-f]{6}$/i.test(e.couleur || '') ? e.couleur : '#0b4d2c';
    const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Rapport · ${esc(e.titre || '')}</title>
<style>body{font:14px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#13241a;max-width:720px;margin:32px auto;padding:0 20px}
h1{font-size:24px;margin:0 0 4px;color:${coul}}h2{font-size:16px;margin:28px 0 8px;color:${coul}}.doux{color:#4a5a50}
table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:7px 8px;border-bottom:1px solid #dde7df}td{text-align:right;font-variant-numeric:tabular-nums}
.k{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:18px}.k div{border:1px solid #dde7df;border-radius:12px;padding:12px}.k b{display:block;font-size:26px;color:${coul}}
svg rect{fill:${coul}}button{margin-top:24px;padding:10px 18px;border-radius:10px;border:0;background:${coul};color:#fff;font-weight:700;cursor:pointer}
footer{margin-top:32px;font-size:12px;color:#4a5a50}.org-ligne{display:flex;justify-content:space-between;margin-top:4px}.note{color:#4a5a50}@media print{button{display:none}body{margin:0 auto}}</style></head><body>
<h1>${esc(e.titre || 'Événement')}</h1>
<div class="doux">${esc(e.organisation || '')}${e.date_texte ? ' · ' + esc(e.date_texte) : e.date_debut ? ' · ' + esc(fmtDate(e.date_debut)) : ''}${e.lieu ? ' · ' + esc(e.lieu) : ''}</div>
<div class="k"><div><b>${esc(pers)}</b>personnes inscrites</div><div><b>${esc(pres)}</b>${enLigne(t) ? 'connectées' : 'présentes'}</div><div><b>${esc(pct(pres, pers))} %</b>taux de présence</div></div>
<h2>Chiffres clés</h2><table>
${ligne('Inscriptions (hors annulations)', tot.inscriptions || 0)}${ligne('Annulations', tot.annulees || 0)}
${e.places ? ligne('Capacité', e.places) + ligne('Taux de remplissage', pct(pers, e.places) + ' %') : ''}
${tot.premiere ? ligne('Première inscription', fmtDate(tot.premiere)) : ''}${tot.derniere ? ligne('Dernière inscription', fmtDate(tot.derniere)) : ''}
</table>
${serie.length > 1 ? `<h2>Personnes inscrites par jour</h2>${barres(serie, 'Personnes inscrites par jour', (p) => fmtJour(p.cle)).replace(/var\(--vert\)/g, '${coul}').replace(/var\(--ligne\)/g, '#dde7df')}` : ''}
${arr ? `<h2>Arrivées à l'entrée · ${esc(fmtJour(arr.jour, true))}</h2><p class="doux">Pic à ${esc(arr.pic.h)} h (${esc(pl(arr.pic.n, 'personne'))}).</p>${barres(arr.points, 'Personnes arrivées par heure', (p) => p.h + ' h').replace(/var\(--vert\)/g, '${coul}').replace(/var\(--ligne\)/g, '#dde7df')}` : ''}
${acts.length ? `<h2>Par activité</h2><table>${acts.map((a) => ligne(a.titre, `${a.inscrits} inscrit${a.inscrits > 1 ? 's' : ''} · ${a.presents} présent${a.presents > 1 ? 's' : ''}`)).join('')}</table>` : ''}
<footer>Rapport généré le ${esc(new Date().toLocaleString('fr-FR'))} avec Odyssée Event-Connect. Chiffres agrégés uniquement : aucune donnée personnelle des participants.</footer>
<button type="button" data-imprimer>Imprimer ou enregistrer en PDF</button>
</body></html>`;
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    const w = window.open(url, '_blank');
    // Pas de onclick dans la page (politique de contenu) : le bouton est branché depuis ici.
    if (w) w.addEventListener('load', () => { const bt = w.document.querySelector('[data-imprimer]'); if (bt) bt.addEventListener('click', () => w.print()); });
    if (!w) toast('Autorisez les fenêtres pour ce site afin d\'ouvrir le rapport.');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  // ---------- Inscrits ----------
  // Recherche au fil de la saisie : la liste complète est déjà sur l'appareil, on la filtre ici, sans réseau.
  // Au-delà d'une page (1 000 inscriptions), la recherche se fait dans la base avec le bouton « Chercher ».
  const simple = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/’/g, "'");
  const chiffres = (t) => String(t || '').replace(/\D/g, '');
  const listeEntiere = (o) => !!o.inscrits && !o.qs && o.inscrits.lignes.length >= o.inscrits.total;
  function filtrer(lignes, saisie) {
    const q = simple(saisie).trim(); if (!q) return lignes;
    const mots = q.split(/\s+/);
    const tel = /^[\d\s+().\/-]+$/.test(q) ? chiffres(q).replace(/^0+/, '') : '';   // 0465… trouve aussi +32 465…
    const trouve = lignes.filter((p) => {
      const numero = chiffres(p.telephone);
      if (tel && numero.includes(tel)) return true;
      const t = simple([p.prenom, p.nom, p.email, p.reference].join(' ')); const colle = t.replace(/['-]/g, '');
      return mots.every((m) => t.includes(m) || colle.includes(m) || (/^\d{3,}$/.test(m) && numero.includes(m.replace(/^0+/, '') || m)));
    });
    // D'abord les personnes dont le prénom ou le nom commence par la saisie
    const debut = (p) => (simple(p.prenom).startsWith(mots[0]) || simple(p.nom).startsWith(mots[0]) ? 0 : 1);
    return trouve.sort((a, b) => debut(a) - debut(b));
  }
  function majResultats(o) { const z = document.getElementById('org-resultats'); if (z) z.innerHTML = resultats(o); }
  function saisie(t) {
    const o = S.org; if (!o) return false;
    if (t.dataset.org === 'invite') { if (o.invite) o.invite[t.name] = t.type === 'checkbox' ? t.checked : t.value; if (t.name === 'present') rendre(false); return true; }   // gardé si l'écran se redessine
    if (t.dataset.org !== 'q') return false;
    o.q = t.value.slice(0, 80);
    if (listeEntiere(o)) majResultats(o);
    return true;
  }
  function inscrits(o) {
    const recherche = `<form data-form="org-recherche" class="org-recherche" role="search">
        <input name="q" data-org="q" type="search" autocomplete="off" placeholder="Nom, téléphone, e-mail ou référence" value="${esc(o.q)}" maxlength="80" aria-label="Rechercher un inscrit">
        <button class="btn" type="submit">Chercher</button>
      </form>`;
    if (!o.inscrits && !o.chargeInscrits) { o.chargeInscrits = true; charger(o, 'inscrits').finally(() => { o.chargeInscrits = false; }); }
    return `${peutEcrire() && D.orgAjouterInvite ? (o.invite && !o.invite.ref ? formInvite(o) : '<button class="btn contour" type="button" data-action="org-invite-ouvrir">Ajouter un invité</button>') : ''}${recherche}<div id="org-resultats" class="pile">${resultats(o)}</div>`;
  }
  // ---------- Ajouter un invité (063) ----------
  // Personne venue sans inscription : le prénom suffit. Les champs saisis restent dans o.invite, même si l'écran se redessine.
  const local = (d) => { const x = new Date(d); return isNaN(x) ? '' : new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
  function nouvelInvite(o) {
    const ev = S.evContext || {}, jour = local(Date.now()).slice(0, 10), fin = ev.date_fin || ev.date_debut || '';
    // Événement passé : on propose l'heure de la dernière entrée, sinon le début ; en cours : maintenant ; à venir : pas encore là.
    const derniere = ((o.inscrits && o.inscrits.lignes) || []).map((x) => x.arrivee_le).filter(Boolean).sort().pop();
    return { cle: crypto.randomUUID ? crypto.randomUUID() : ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, (c) => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)),
      prenom: '', nom: '', telephone: '', email: '', personnes: '1', categorie: '', present: !!ev.date_debut && ev.date_debut <= jour,
      arrivee: fin && fin < jour ? local(derniere || `${ev.date_debut}T${String(ev.heure_debut || '12:00').slice(0, 5)}`) : '' };
  }
  function formInvite(o) {
    const i = o.invite, champ = (n, t, plus) => `<label class="champ">${t}<input name="${n}" data-org="invite" value="${esc(i[n])}" autocomplete="off" ${plus}></label>`, cats = (!i.ref && S.evContext && S.evContext.categories) || [];
    return `<form data-form="org-invite" class="carte pile" style="gap:10px" novalidate autocomplete="off">
        <b>${i.ref ? 'Compléter les informations' : 'Ajouter un invité'}</b>
        <span class="note" style="margin:0">Le prénom suffit. Laissez vide ce que vous ne savez pas, sans rien inventer : vous pourrez compléter plus tard.</span>
        <div class="grille2">${champ('prenom', 'Prénom', 'required maxlength="80"')}${champ('nom', 'Nom <small>facultatif</small>', 'maxlength="80"')}</div>
        <div class="grille2">${champ('telephone', 'Téléphone <small>facultatif</small>', 'type="tel" inputmode="tel" maxlength="20"')}${champ('email', 'E-mail <small>facultatif</small>', 'type="email" inputmode="email" maxlength="120"')}</div>
        ${champ('personnes', 'Nombre de personnes', 'type="number" min="1" max="20" inputmode="numeric"')}
        ${cats.length ? `<label class="champ">Catégorie <small>facultatif</small><select name="categorie" data-org="invite"><option value="">Sans catégorie</option>${cats.map((c) => `<option value="${esc(c.id)}"${i.categorie === c.id ? ' selected' : ''}>${esc(c.nom)}</option>`).join('')}</select></label>` : ''}
        ${i.ref ? '' : `<label class="case"><input type="checkbox" name="present" data-org="invite"${i.present ? ' checked' : ''}> <span>Cette personne est présente (ou était là)</span></label>
        ${i.present ? champ('arrivee', 'Heure d\'arrivée <small>vide = maintenant</small>', `type="datetime-local" max="${local(Date.now())}"`) : ''}`}
        <p class="erreur" role="alert"></p>
        <span style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" type="submit">${i.ref ? 'Enregistrer' : 'Ajouter'}</button><button class="btn contour" type="button" data-action="org-invite-fermer">Fermer</button></span>
      </form>`;
  }
  function resultats(o) {
    if (!o.inscrits) return '<p class="vide">Chargement…</p>';
    const entiere = listeEntiere(o); const cherche = entiere ? o.q.trim() : o.qs;
    const lignes = entiere ? filtrer(o.inscrits.lignes, o.q) : (o.inscrits.lignes || []);
    const l = { total: entiere ? lignes.length : o.inscrits.total };
    return `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <span class="note" role="status">${esc(l.total)} inscription${l.total > 1 ? 's' : ''}${cherche ? ' trouvée' + (l.total > 1 ? 's' : '') : ''}</span>
        ${lignes.length ? `<span style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn contour petit" type="button" data-action="org-export"${o.exportEnCours ? ' disabled' : ''}>${o.exportEnCours ? 'Export en cours…' : 'Exporter (Excel / CSV)'}</button>
          <button class="btn contour petit" type="button" data-action="org-imprimer"${o.exportEnCours ? ' disabled' : ''}>Imprimer la liste d'entrée</button></span>` : ''}
      </div>
      ${lignes.length < l.total ? `<p class="note" style="margin:0">${esc(lignes.length)} affichées sur ${esc(l.total)}. L'export contient toutes les inscriptions.</p>` : ''}
      ${lignes.length ? lignes.map((p) => {
        const st = p.statut === 'annule' ? 'annule' : p.arrivee_le ? 'present' : 'inscrit';
        const enCours = o.entreeEnCours === p.reference;
        // Accueil direct depuis la liste (048) : faire entrer / annuler l'entrée, bloquer / débloquer le billet.
        const actions = peutEcrire() && p.statut !== 'annule' ? `<span class="org-entree">
            ${p.arrivee_le
              ? `<button class="btn contour petit" type="button" data-action="org-entree" data-ref="${esc(p.reference)}" data-v="0"${enCours ? ' disabled' : ''}>Annuler l'entrée</button>`
              : `<button class="btn petit" type="button" data-action="org-entree" data-ref="${esc(p.reference)}" data-v="1"${enCours || p.bloque ? ' disabled' : ''}>Faire entrer</button>`}
            <button class="btn ${p.bloque ? 'j' : 'contour'} petit" type="button" data-action="org-bloquer" data-ref="${esc(p.reference)}" data-v="${p.bloque ? '0' : '1'}"${enCours ? ' disabled' : ''}>${p.bloque ? 'Débloquer le billet' : 'Bloquer le billet'}</button>
          </span>` : '';
        return `<article class="carte pile org-inscrit" style="gap:4px">
          <span style="display:flex;justify-content:space-between;gap:8px;align-items:baseline">
            <b>${esc(p.prenom)} ${esc(p.nom)}${p.personnes > 1 ? ` <span class="note">+${esc(p.personnes - 1)}</span>` : ''}</b>
            <span style="display:flex;gap:6px;align-items:baseline">${p.bloque ? '<span class="org-badge annule">Billet bloqué</span>' : ''}<span class="org-badge ${st}">${st === 'present' ? 'Présent ' + esc(heure(p.arrivee_le)) : esc(STATUTS[st])}</span></span>
          </span>
          ${actions}
          ${p.activite ? `<span class="note">${esc(p.activite)}</span>` : ''}${p.categorie ? `<span class="note">Billet ${esc(p.categorie)}</span>` : ''}
          <span class="note">${[p.telephone ? `<a href="tel:${esc(String(p.telephone).replace(/\s/g, ''))}">${esc(p.telephone)}</a>` : '', p.email ? `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : ''].filter(Boolean).join(' · ') || 'Ni téléphone ni e-mail'}</span>
          ${p.ajoute && peutEcrire() && p.statut !== 'annule' ? (o.invite && o.invite.ref === p.reference ? formInvite(o) : `<button class="btn contour petit" type="button" style="align-self:flex-start" data-action="org-invite-completer" data-ref="${esc(p.reference)}">Compléter les informations</button>`) : ''}
          <span class="note">${esc(p.reference)} · ${p.ajoute ? 'ajouté par l\'équipe' : 'inscrit'} le ${esc(fmtDate(p.created_at, true))}</span>
          ${peutEcrire() && p.statut !== 'annule' ? (o.confirme === p.reference
            ? `<span style="display:flex;gap:8px"><button class="btn r petit" type="button" data-action="org-annuler" data-ref="${esc(p.reference)}">Confirmer l'annulation</button><button class="btn contour petit" type="button" data-action="org-annuler-non">Garder</button></span>`
            : `<button class="lien-btn" type="button" data-action="org-annuler-demande" data-ref="${esc(p.reference)}">Annuler cette inscription</button>`) : ''}
          ${peutEcrire() && p.statut !== 'annule' ? renvoi(o, p) : ''}
        </article>`;
      }).join('') : `<p class="vide">${cherche ? `Aucun invité trouvé pour « ${esc(cherche)} ». Essayez une partie du nom, le téléphone ou l'e-mail. Si la personne vient de s'inscrire, touchez « Chercher » pour actualiser la liste.` : 'Aucune inscription pour le moment.'}</p>`}
      ${lignes.length && lignes.length < l.total ? `<button class="btn contour" type="button" data-action="org-plus"${o.plusEnCours ? ' disabled' : ''}>${o.plusEnCours ? 'Chargement…' : 'Afficher les suivantes'}</button>` : ''}
      <p class="note">Ces données ne servent qu'à l'organisation de l'événement. Chaque consultation est enregistrée.</p>`;
  }

  // ---------- Renvoyer le billet (personne qui a perdu son QR) ----------
  // Un NOUVEAU QR est créé côté serveur : l'ancien ne passe plus à l'entrée (utile si le téléphone est perdu).
  function renvoi(o, p) {
    const r = o.renvoye && o.renvoye.reference === p.reference ? o.renvoye : null;
    if (r) {
      const lien = location.origin + location.pathname.replace(/index\.html$/, '') + '#billet/' + encodeURIComponent(r.reference) + '/' + r.jeton;
      const msg = `Bonjour ${r.prenom || ''}, voici votre billet : ouvrez ce lien sur votre téléphone pour afficher votre QR code d'entrée. ${lien}`;
      const tel = String(r.telephone || '').replace(/[^\d+]/g, '');
      const wa = /^\+|^00/.test(tel) ? tel.replace(/^\+|^00/, '') : '';   // numéro international seulement ; sinon WhatsApp demande le contact
      return `<div class="carte pile" style="gap:8px;background:var(--vert-c)"><b>Nouveau billet prêt pour ${esc(r.prenom || r.reference)}</b>
          <span class="note">L'ancien QR ne marche plus. Envoyez ce lien à la personne (il lui est personnel).</span>
          ${o.renvoiMail === 'envoye' ? `<span class="note"><b>Billet envoyé automatiquement par e-mail</b> à l'adresse de l'inscription.</span>`
            : o.renvoiMail === 'envoi' ? '<span class="note">Envoi du billet par e-mail…</span>'
            : o.renvoiMail === 'echec' ? `<span class="note">L'e-mail automatique n'a pas pu partir : envoyez le lien par WhatsApp ou par votre messagerie.</span>` : ''}
          <div class="grille2"><a class="btn wa petit" href="https://wa.me/${wa}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Envoyer sur WhatsApp</a>
            ${r.email ? `<a class="btn contour petit" href="mailto:${esc(r.email)}?subject=${encodeURIComponent('Votre billet')}&body=${encodeURIComponent(msg)}">Envoyer par e-mail</a>` : `<button class="btn contour petit" type="button" data-action="copier-lien" data-lien="${esc(lien)}">Copier le lien</button>`}</div>
          ${r.email ? `<button class="lien" type="button" data-action="copier-lien" data-lien="${esc(lien)}">Copier le lien</button>` : ''}</div>`;
    }
    if (o.renvoiDemande === p.reference) {
      return `<span class="note">Un nouveau QR sera créé et l'ancien ne marchera plus.</span>
        <span style="display:flex;gap:8px"><button class="btn petit" type="button" data-action="org-renvoyer" data-ref="${esc(p.reference)}">Créer le nouveau billet</button><button class="btn contour petit" type="button" data-action="org-renvoyer-non">Garder</button></span>`;
    }
    return `<button class="lien-btn" type="button" data-action="org-renvoyer-demande" data-ref="${esc(p.reference)}">${p.ajoute ? 'Créer son billet (QR code)' : 'Renvoyer le billet (QR perdu)'}</button>`;
  }

  // ---------- Programme ----------
  function formActivite(e, a) {
    a = a || { type: 'atelier', mode_inscription: 'participation', gratuit: true, publie: false };
    const dt = (d) => { if (!d) return ''; const x = new Date(d); if (isNaN(x)) return ''; x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 16); };
    return `<form data-form="org-activite" class="carte pile" style="gap:10px" novalidate>
      <b>${a.id ? 'Modifier l\'activité' : 'Nouvelle activité'}</b>
      <input type="hidden" name="id" value="${esc(a.id || '')}">
      <label class="champ">Type<select name="type">${TYPES_ACT.map(([v, t]) => `<option value="${v}"${a.type === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="champ">Titre<input name="titre" required maxlength="140" value="${esc(a.titre || '')}"></label>
      <label class="champ">Résumé <small>facultatif</small><input name="resume" maxlength="300" value="${esc(a.resume || '')}"></label>
      <label class="champ">Description <small>facultatif</small><textarea name="description" rows="3" maxlength="5000">${esc(a.description || '')}</textarea></label>
      <div class="grille2"><label class="champ">Début<input name="debut" type="datetime-local" value="${esc(dt(a.debut))}"></label>
      <label class="champ">Places <small>vide = illimité</small><input name="places" type="number" min="1" inputmode="numeric" value="${esc(a.places || '')}"></label></div>
      <label class="champ">Lieu <small>facultatif</small><input name="lieu" maxlength="140" value="${esc(a.lieu || '')}"></label>
      <label class="case"><input type="checkbox" name="en_ligne"${a.en_ligne ? ' checked' : ''}> <span>En ligne (webinaire, visioconférence)</span></label>
      <label class="champ">Inscription<select name="mode_inscription">
        <option value="participation"${a.mode_inscription === 'participation' ? ' selected' : ''}>Dans l'appli (gratuite)</option>
        <option value="externe"${a.mode_inscription === 'externe' ? ' selected' : ''}>Sur un autre site (lien)</option>
        <option value="aucune"${a.mode_inscription === 'aucune' ? ' selected' : ''}>Pas d'inscription</option></select></label>
      <label class="champ">Lien d'inscription <small>seulement pour « Sur un autre site »</small><input name="lien_inscription" type="url" placeholder="https://" value="${esc(a.lien_inscription || '')}"></label>
      <label class="case"><input type="checkbox" name="publie"${a.publie ? ' checked' : ''}> <span>Visible dans le programme</span></label>
      <p class="erreur" role="alert"></p>
      <span style="display:flex;gap:8px"><button class="btn" type="submit">Enregistrer</button><button class="btn contour" type="button" data-action="org-edit-fermer">Fermer</button></span>
    </form>`;
  }
  function programme(e, t, o) {
    if (o.edit) return formActivite(e, o.edit === 'nouvelle' ? null : (t.activites || []).find((a) => a.id === o.edit));
    const acts = t.activites || [];
    return `${acts.length ? acts.map((a) => `<article class="carte pile" style="gap:6px">
        <span style="display:flex;justify-content:space-between;gap:8px"><b>${esc(a.titre)}</b><span class="org-badge ${a.publie ? 'present' : ''}">${a.publie ? 'Visible' : 'Brouillon'}</span></span>
        <span class="note">${esc((TYPES_ACT.find(([v]) => v === a.type) || [, a.type])[1])}${a.debut ? ' · ' + esc(fmtDate(a.debut, true)) : a.date_texte ? ' · ' + esc(a.date_texte) : ''}${a.en_ligne ? ' · en ligne' : a.lieu ? ' · ' + esc(a.lieu) : ''}</span>
        <span class="note">${a.places ? esc(a.inscrits) + ' / ' + esc(pl(a.places, 'place')) : esc(pl(a.inscrits, 'inscrit'))}</span>
        ${a.mode_inscription === 'course' ? '<span class="note">Parcours d\'inscription de la course : géré par L\'Odyssée.</span>' : peutEcrire() ? `<span style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn contour petit" type="button" data-action="org-edit" data-id="${esc(a.id)}">Modifier</button>
          <button class="btn contour petit" type="button" data-action="org-publier" data-id="${esc(a.id)}">${a.publie ? 'Retirer du programme' : 'Publier'}</button>
          ${a.inscrits ? '' : (o.confirme === a.id
            ? `<button class="btn r petit" type="button" data-action="org-supprimer" data-id="${esc(a.id)}">Confirmer la suppression</button>`
            : `<button class="lien-btn" type="button" data-action="org-supprimer-demande" data-id="${esc(a.id)}">Supprimer</button>`)}
        </span>` : ''}
      </article>`).join('') : '<p class="vide">Aucune activité. Ajoutez un webinaire, un atelier, une conférence…</p>'}
      ${peutEcrire() ? '<button class="btn" type="button" data-action="org-edit" data-id="nouvelle">Ajouter une activité</button>' : ''}`;
  }

  // ---------- Espace (textes et couleurs) ----------
  // Informations de l'événement (051) : titre, date, heure, lieu, places, date limite ; et duplication.
  function infosEvenement(ev) {
    const pub = S.evContext || {};
    if (!D.orgModifierEvenement || !pub.organisation_slug || pub.inscription === 'course20km') return '';
    const h = String(pub.heure_debut || '').slice(0, 5);
    const lim = pub.inscriptions_fin ? (() => { const d = new Date(pub.inscriptions_fin); const z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; })() : '';
    const enLigneEv = /^en ligne/i.test(ev.lieu || '');
    return `<form data-form="org-evenement" class="carte pile" style="gap:10px" novalidate>
      <b>Informations de l'événement</b>
      <label class="champ">Titre<input name="titre" required maxlength="140" value="${esc(ev.titre || '')}"></label>
      <div class="grille2"><label class="champ">Date<input name="date_debut" type="date" required value="${esc(ev.date_debut || '')}"></label>
        <label class="champ">Heure de début <small>facultatif</small><input name="heure_debut" type="time" value="${esc(h)}"></label></div>
      ${enLigneEv ? '' : `<div class="grille2"><label class="champ">Lieu<input name="lieu" required maxlength="140" value="${esc(ev.lieu || '')}"></label>
        <label class="champ">Ville<input name="ville" maxlength="80" value="${esc(ev.ville || '')}"></label></div>`}
      <div class="grille2"><label class="champ">Places <small>vide = sans limite</small><input name="places" type="number" min="1" max="100000" inputmode="numeric" value="${esc(ev.places || '')}"></label>
        <label class="champ">Fin des inscriptions <small>facultatif</small><input name="inscriptions_fin" type="datetime-local" value="${esc(lim)}"></label></div>
      <p class="erreur" role="alert"></p>
      <button class="btn" type="submit">Enregistrer les informations</button>
    </form>
    <details class="carte"><summary><b>Dupliquer pour une nouvelle date</b></summary>
      <form data-form="org-dupliquer" class="pile" style="gap:8px;margin-top:8px" novalidate>
        <span class="note">Crée un nouvel événement publié avec les mêmes textes, lieu, visuels et places, sans les inscrits.</span>
        <label class="champ">Titre de la nouvelle édition<input name="titre" required maxlength="140" value="${esc(ev.titre || '')}"></label>
        <div class="grille2"><label class="champ">Nouvelle date<input name="date_debut" type="date" required></label>
          <label class="champ">Heure <small>facultatif</small><input name="heure_debut" type="time" value="${esc(h)}"></label></div>
        <p class="erreur" role="alert"></p>
        <button class="btn contour" type="submit">Créer la nouvelle édition</button>
      </form></details>`;
  }
  // ---------- Événement privé et dons (migration 060) ----------
  const DEVISES = [['XAF', 'Franc CFA (XAF)'], ['XOF', 'Franc CFA (XOF)'], ['EUR', 'Euro (EUR)'], ['USD', 'Dollar US (USD)'], ['CDF', 'Franc congolais (CDF)'], ['GBP', 'Livre sterling (GBP)'], ['CHF', 'Franc suisse (CHF)'], ['CAD', 'Dollar canadien (CAD)']];
  const TYPES_MOYENS = [['orange_money', 'Orange Money (numéro)'], ['mtn_momo', 'MTN MoMo (numéro)'], ['mtn_marchand', 'MTN MoMoPay (code marchand)'], ['lien', 'Lien de paiement (Wave, PayPal, Stripe…)'], ['iban', 'Virement bancaire (IBAN)']];
  function lignesMoyens(ev) {
    const o = S.org;
    if (!o.moyLignes) o.moyLignes = (ev.dons_moyens || []).map((m) => ({ type: m.type, valeur: m.valeur, titulaire: m.titulaire || '' }));
    return o.moyLignes;
  }
  function lireLignesMoyens(f) {
    const o = S.org; if (!f || !o || !o.moyLignes) return;
    o.moyLignes = o.moyLignes.map((m, i) => ({ type: (f.elements['mtype_' + i] || {}).value || m.type, valeur: (f.elements['mval_' + i] || {}).value || '', titulaire: (f.elements['mtit_' + i] || {}).value || '' }));
  }
  const lienInvitation = (code) => location.origin + location.pathname + '#inv/' + code;
  function formVisibilite(ev) {
    const prive = ev.visibilite === 'prive';
    const lien = prive && ev.code_invitation ? lienInvitation(ev.code_invitation) : '';
    const o = S.org; const d = o.dons;
    const fmt = (n, dev) => Number(n || 0).toLocaleString('fr-FR') + ' ' + dev;
    return `<form data-form="org-visibilite" class="carte pile" style="gap:8px" novalidate>
        <b>Qui peut voir l'événement ?</b>
        <label class="case"><input type="radio" name="visibilite" value="public"${prive ? '' : ' checked'}> <span><b>Public</b><br><small>Visible dans l'application (accueil, recherche, carte) et partageable par tous.</small></span></label>
        <label class="case"><input type="radio" name="visibilite" value="prive"${prive ? ' checked' : ''}> <span><b>Privé, sur invitation</b><br><small>Invisible dans l'application. Seules les personnes qui ont le lien d'invitation peuvent le voir et s'inscrire (mariage, anniversaire, réunion interne…).</small></span></label>
        <p class="erreur" role="alert"></p><button class="btn contour petit" type="submit">Enregistrer</button>
      </form>
      ${prive ? `<div class="carte pile" style="gap:8px"><b>Lien d'invitation</b>
        <span class="note">Envoyez ce lien à vos invités (WhatsApp, e-mail, SMS). Quiconque a le lien peut s'inscrire : si un lien circule trop, remplacez-le (l'ancien cessera de marcher, renvoyez le nouveau aux invités).</span>
        <input class="lien-invitation" readonly value="${esc(lien)}" aria-label="Lien d'invitation">
        <span style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn petit" type="button" data-action="org-inv-copier">Copier le lien</button>
          <a class="btn contour petit" href="https://wa.me/?text=${encodeURIComponent('Vous êtes invité(e) à « ' + (ev.titre || '') + ' ». Inscrivez-vous ici pour recevoir votre pass : ' + lien)}" target="_blank" rel="noopener">Envoyer par WhatsApp</a>
          <button class="btn contour petit" type="button" data-action="org-inv-nouveau">Remplacer le lien</button></span>
      </div>
      <form data-form="org-dons" class="carte pile" style="gap:8px" novalidate>
        <b>Dons des invités</b>
        <span class="note">Les invités indiquent leur don dans l'application et le versent eux-mêmes avec vos instructions (Mobile Money, IBAN…). L'application ne touche jamais l'argent : vous cochez « Reçu » quand il est arrivé.</span>
        <label class="case"><input type="checkbox" name="actifs"${ev.dons_actifs ? ' checked' : ''}> <span>Proposer de faire un don</span></label>
        <label class="champ">Devise<select name="devise"><option value="">Choisir…</option>${DEVISES.map(([v, l]) => `<option value="${v}"${ev.dons_devise === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
        <b style="margin-top:4px">Moyens de paiement</b>
        <span class="note">Les invités touchent « Payer » : l'application ouvre le moyen choisi avec le montant. L'argent arrive directement chez vous.</span>
        ${lignesMoyens(ev).map((m, i) => `<div class="cat-ligne">
            <div class="grille2"><label class="champ">Moyen<select name="mtype_${i}">${TYPES_MOYENS.map(([v, l]) => `<option value="${v}"${m.type === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
              <label class="champ">Numéro, code marchand, lien ou IBAN<input name="mval_${i}" maxlength="300" value="${esc(m.valeur || '')}" autocapitalize="none" spellcheck="false"></label></div>
            <span style="display:flex;gap:8px;align-items:flex-end"><label class="champ" style="flex:1">Nom du titulaire <small>facultatif</small><input name="mtit_${i}" maxlength="80" value="${esc(m.titulaire || '')}"></label>
              <button class="btn contour petit" type="button" data-action="org-moy-retirer" data-i="${i}">Retirer</button></span>
          </div>`).join('')}
        ${lignesMoyens(ev).length < 4 ? '<button class="btn contour petit" type="button" data-action="org-moy-ajouter">Ajouter un moyen de paiement</button>' : ''}
        <label class="champ">Autres indications <small>facultatif</small><textarea name="instructions" rows="2" maxlength="500" placeholder="Ex. précisez « Don mariage » dans le motif">${esc(ev.dons_instructions || '')}</textarea></label>
        <p class="erreur" role="alert"></p><button class="btn contour petit" type="submit">Enregistrer</button>
      </form>
      ${d ? `<div class="carte pile" style="gap:8px"><b>Dons indiqués par les invités</b>
        ${(d.totaux || []).map((t) => `<div class="stats"><div class="stat"><b>${esc(fmt(t.annonce, t.devise))}</b><span>annoncés (${esc(t.nombre)} don${t.nombre > 1 ? 's' : ''})</span></div><div class="stat"><b>${esc(fmt(t.recu, t.devise))}</b><span>reçus</span></div></div>`).join('')}
        ${(d.lignes || []).length ? (d.lignes || []).map((c) => `<div class="don-ligne">
            <span><b>${esc(c.nom)}</b> · ${esc(fmt(c.montant, c.devise))}${c.moyen ? ' · ' + esc((TYPES_MOYENS.find(([v]) => v === c.moyen) || [, c.moyen])[1].split(' (')[0]) : ''}<br><small>${esc(fmtDate(c.created_at, true))}${c.message ? ' · « ' + esc(c.message) + ' »' : ''}</small></span>
            ${peutEcrire() ? `<button class="btn ${c.recue ? '' : 'contour '}petit" type="button" data-action="org-don-recu" data-id="${esc(c.id)}" data-v="${c.recue ? '0' : '1'}" aria-pressed="${c.recue ? 'true' : 'false'}">${c.recue ? 'Reçu ✓' : 'Marquer reçu'}</button>` : `<span class="statut">${c.recue ? 'Reçu' : 'En attente'}</span>`}
          </div>`).join('') : '<p class="vide" style="margin:0">Aucun don indiqué pour l\'instant.</p>'}
      </div>` : ''}` : ''}`;
  }
  // ---------- Catégories de billets (migration 059) ----------
  // Lignes en cours d'édition gardées dans S.org.catLignes (relues du formulaire avant d'ajouter ou de retirer une ligne).
  function lignesCategories(ev) {
    const o = S.org;
    if (!o.catLignes) o.catLignes = (ev.categories || []).map((c) => ({ id: c.id, nom: c.nom || '', description: c.description || '', places: c.places || '', personnes: c.personnes || '', restantes: c.restantes }));
    return o.catLignes;
  }
  function lireLignesCategories(f) {
    const o = S.org; if (!f || !o || !o.catLignes) return;
    o.catLignes = o.catLignes.map((l, i) => ({ ...l,
      nom: (f.elements['nom_' + i] || {}).value || '', description: (f.elements['desc_' + i] || {}).value || '',
      places: (f.elements['places_' + i] || {}).value || '', personnes: (f.elements['pers_' + i] || {}).value || '' }));
  }
  function formCategories(ev) {
    const l = lignesCategories(ev);
    return `<form data-form="org-categories" class="carte pile" style="gap:8px" novalidate>
      <b>Catégories de billets</b>
      <span class="note">Facultatif. Exemple : Standard, VIP, Invité, Pack amis (3 personnes). Si vous en créez, chaque participant choisit sa catégorie en s'inscrivant. Laissez « Places » vide pour ne pas limiter ; « Personnes » sert aux packs (nombre fixe de personnes par billet). Billets gratuits.</span>
      ${l.length ? l.map((c, i) => `<div class="cat-ligne">
          <div class="grille2"><label class="champ">Nom<input name="nom_${i}" maxlength="40" required value="${esc(c.nom)}" placeholder="Ex. VIP"></label>
            <label class="champ">Description <small>facultatif</small><input name="desc_${i}" maxlength="120" value="${esc(c.description)}" placeholder="Ex. Accès au salon"></label></div>
          <div class="grille2"><label class="champ">Places <small>facultatif</small><input name="places_${i}" type="number" min="1" max="100000" inputmode="numeric" value="${esc(c.places)}"></label>
            <label class="champ">Personnes par billet <small>pack, facultatif</small><input name="pers_${i}" type="number" min="1" max="20" inputmode="numeric" value="${esc(c.personnes)}"></label></div>
          <span style="display:flex;justify-content:space-between;align-items:center;gap:8px">${c.restantes != null && c.places ? `<small class="note" style="margin:0">${esc(c.restantes)} place(s) restante(s)</small>` : '<span></span>'}
            <button class="btn contour petit" type="button" data-action="org-cat-retirer" data-i="${i}">Retirer</button></span>
        </div>`).join('') : '<p class="note" style="margin:0">Aucune catégorie : un seul type de billet.</p>'}
      <p class="erreur" role="alert"></p>
      <span style="display:flex;gap:8px;flex-wrap:wrap">${l.length < 8 ? '<button class="btn contour petit" type="button" data-action="org-cat-ajouter">Ajouter une catégorie</button>' : ''}
        <button class="btn petit" type="submit">Enregistrer les catégories</button></span>
    </form>`;
  }
  function espace(t) {
    const ev = t.evenement;
    if (!peutEcrire()) return '<p class="vide">Réservé aux administrateurs de l\'organisation.</p>';
    const pub = S.evContext || {};
    const wa = D.orgModifierLienWhatsapp && pub.organisation_slug ? `<form data-form="org-whatsapp" class="carte pile" style="gap:8px" novalidate>
        <b>Groupe WhatsApp de l'événement</b>
        <span class="note">Affiche « Rejoindre le groupe WhatsApp de l'événement » sur la page publique. Collez le lien d'invitation du groupe (https://chat.whatsapp.com/…) ou de la chaîne (https://whatsapp.com/channel/…). Laissez vide pour le retirer.</span>
        <label class="champ">Lien WhatsApp<input name="lien" type="url" maxlength="200" placeholder="https://chat.whatsapp.com/…" value="${esc(pub.lien_whatsapp || '')}"></label>
        <p class="erreur" role="alert"></p><button class="btn contour petit" type="submit">Enregistrer le lien</button></form>` : '';
    const court = D.orgModifierRaccourci ? `<form data-form="org-raccourci" class="carte pile" style="gap:8px" novalidate>
        <b>Lien court à partager</b>
        <span class="note">Exemple : « cmci27 » donne <b>inscription.odyssee-env.com/e/cmci27</b>. 3 à 20 caractères, lettres minuscules et chiffres. L'ancien lien reste valable. L'aperçu WhatsApp (titre, date, affiche) apparaît sous ce lien au plus tard une heure après l'enregistrement.</span>
        <label class="champ">Lien court<input name="raccourci" maxlength="20" autocapitalize="none" autocomplete="off" spellcheck="false" pattern="[a-z0-9]{3,20}" placeholder="ex. cmci27" value="${esc(pub.raccourci || '')}"></label>
        <p class="erreur" role="alert"></p><button class="btn contour petit" type="submit">Enregistrer le lien court</button></form>` : '';
    const cats = D.orgModifierCategories ? formCategories(ev) : '';
    const visi = D.orgModifierVisibilite ? formVisibilite(ev) : '';
    return `${infosEvenement(ev)}${visi}${cats}${ev.visibilite === 'prive' ? '' : court}${wa}<form data-form="org-espace" class="carte pile" style="gap:10px" novalidate>
      <b>Présentation et couleurs</b>
      <label class="champ">Accroche<input name="resume" maxlength="300" value="${esc(ev.resume || '')}"></label>
      <label class="champ">Présentation<textarea name="description" rows="5" maxlength="5000">${esc(ev.description || '')}</textarea></label>
      <div class="grille2"><label class="champ">Date affichée<input name="date_texte" maxlength="80" placeholder="Ex. du 10 au 15 mai 2027" value="${esc(ev.date_texte || '')}"></label>
      <label class="champ">Lieu<input name="lieu" maxlength="140" value="${esc(ev.lieu || '')}"></label></div>
      <div class="grille2"><label class="champ">Couleur principale<input name="couleur" type="color" value="${esc(ev.couleur || '#0b4d2c')}"></label>
      <label class="champ">Couleur d'accent<input name="couleur_accent" type="color" value="${esc(ev.couleur_accent || '#f7c51e')}"></label></div>
      <label class="case"><input type="checkbox" name="sans_couleur"${ev.couleur ? '' : ' checked'}> <span>Garder les couleurs par défaut de l'application</span></label>
      <label class="champ">Logo <small>adresse https:// d'une image</small><input name="logo_url" type="url" placeholder="https://" value="${esc(ev.logo_url || '')}"></label>
      <p class="erreur" role="alert"></p>
      <button class="btn" type="submit">Enregistrer</button>
    </form>`;
  }

  function vue(e) {
    const o = etat(e);
    if (o.role === undefined) {
      o.role = null;
      Promise.resolve(D.monRole ? D.monRole(e.id) : null).then((r) => { o.role = r || false; if (r && r !== 'scanner') charger(o, 'tout'); else rendre(false); })
        .catch(() => { o.role = false; rendre(false); });
      return `${entete('Espace organisateur', retourEv(e), e.titre)}<p class="vide">Chargement…</p>`;
    }
    if (o.role === null) return `${entete('Espace organisateur', retourEv(e), e.titre)}<p class="vide">Chargement…</p>`;
    if (!o.role) return connexion(e);
    if (o.role === 'scanner') {
      return `${entete('Espace organisateur', retourEv(e), e.titre)}<div class="pad pile">
        <p class="vide">Votre compte sert à l'accueil des invités. La liste des inscrits est réservée aux organisateurs.</p>
        <a class="btn" href="${lienOnglet(e, 'pointage')}">Accueil des invités</a></div>`;
    }
    const t = o.tableau;
    const onglets = [['tableau', 'Tableau'], ['inscrits', 'Inscrits'], ['programme', 'Programme']];
    if (peutEcrire()) onglets.push(['espace', 'Espace'], ['equipe', 'Équipe']);
    if (!onglets.some(([k]) => k === S.orgOnglet)) S.orgOnglet = 'tableau';
    let contenu;
    if (t && !o.erreur && S.orgOnglet === 'tableau' && !enLigne(t)) demarrerDirect(e, o);
    if (o.erreur) contenu = `<p class="vide">${esc(o.erreur)}</p><button class="btn contour" type="button" data-action="org-actualiser">Réessayer</button>`;
    else if (!t) contenu = '<p class="vide">Chargement…</p>';
    else contenu = { tableau: () => (enLigne(t) ? carteVisio(o) : '') + tableau(e, t), inscrits: () => inscrits(o), programme: () => programme(e, t, o), espace: () => espace(t), equipe: () => equipe(o) }[S.orgOnglet]();
    return `${entete('Espace organisateur', retourEv(e), e.titre)}
      <div class="pad pile org-espace">
        <span class="note">Connecté comme ${esc({ owner: 'responsable', admin: 'administrateur', lecteur: 'lecteur', staff: "équipe Odyssée Event-Connect" }[o.role] || o.role)}</span>
        ${segments('orgOnglet', onglets)}
        ${contenu}
      </div>`;
  }

  // ---------- Export CSV (Excel) ----------
  // Pages suivantes de la liste (plafond serveur : 1 000 par appel). Ignoré si la recherche a changé entre-temps.
  // Renvoie 'fini' (tout est chargé), 'suite' (il reste des pages) ou 'change' (recherche ou espace changés entre-temps).
  async function chargerSuite(o) {
    const l = o.inscrits; if (!l) return 'change';
    if (l.lignes.length >= l.total) return 'fini';
    const q = o.qs; const n = o.reqInscrits; const r = await D.orgInscrits(o.evId, q, l.lignes.length);
    if (S.org !== o || o.qs !== q || o.inscrits !== l || o.reqInscrits !== n) return 'change';
    const nouvelles = r.lignes || [];
    l.lignes = l.lignes.concat(nouvelles); l.total = r.total;
    if (l.lignes.length >= l.total) return 'fini';
    return nouvelles.length ? 'suite' : 'change';   // page vide alors qu'il en manque : liste modifiée pendant le chargement
  }
  async function exporter(o, imprimer) {
    if (o.exportEnCours) return;
    o.exportEnCours = true; rendre(false);
    // Toutes les pages, sans plafond arbitraire ; on n'exporte JAMAIS une liste incomplète ou d'une autre recherche.
    let etatExport;
    try { do { etatExport = await chargerSuite(o); } while (etatExport === 'suite'); }
    catch (err) { o.exportEnCours = false; toast(err.utilisateur ? err.message : 'Export impossible : vérifiez votre réseau et réessayez.'); rendre(false); return; }
    o.exportEnCours = false;
    const complet = o.inscrits && o.inscrits.lignes.length >= o.inscrits.total;
    if (etatExport !== 'fini' || !complet) { toast("Export annulé : la liste a changé pendant le téléchargement. Relancez l'export."); rendre(false); return; }
    const l = listeEntiere(o) ? filtrer(o.inscrits.lignes, o.q) : o.inscrits.lignes;   // seulement ce qui est affiché
    if (imprimer) { imprimerListe(l); rendre(false); return; }
    // Protection contre l'injection de formules dans Excel : préfixer = + - @
    const cel = (v) => { let s = v == null ? '' : String(v); if (/^\s*[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const entetes = ['Référence', 'Inscrit le', 'Prénom', 'Nom', 'Téléphone', 'E-mail', 'Personnes', 'Catégorie', 'Activité', 'Statut', 'Arrivée'];
    const lignes = l.map((p) => [p.reference, fmtDate(p.created_at, true), p.prenom, p.nom, p.telephone, p.email || '', p.personnes, p.categorie || '', p.activite || '',
      STATUTS[p.statut === 'annule' ? 'annule' : p.arrivee_le ? 'present' : 'inscrit'], p.arrivee_le ? fmtDate(p.arrivee_le, true) : ''].map(cel).join(';'));
    const csv = '\ufeff' + [entetes.map(cel).join(';')].concat(lignes).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url;
    a.download = 'inscrits-' + (S.evContext && S.evContext.slug ? S.evContext.slug : 'evenement') + '-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    rendre(false);
  }

  // Liste d'entrée imprimable (panne de réseau ou de téléphone à l'accueil) : nom, référence, nombre de
  // personnes et une case à cocher. Ni téléphone ni e-mail sur le papier. Inscriptions annulées exclues.
  function imprimerListe(l) {
    const ev = S.evContext || {};
    const lignes = l.filter((p) => p.statut !== 'annule').slice().sort((a, b) => (String(a.nom || '') + ' ' + String(a.prenom || '')).localeCompare(String(b.nom || '') + ' ' + String(b.prenom || ''), 'fr', { sensitivity: 'base' }));
    const pers = lignes.reduce((n, p) => n + (Number(p.personnes) || 1), 0);
    const avecCat = lignes.some((p) => p.categorie);
    const doc = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Liste d'entrée · ${esc(ev.titre || '')}</title>
      <style>body{font:12px/1.35 system-ui,Arial,sans-serif;margin:14mm;color:#111}h1{font-size:18px;margin:0 0 2px}p{margin:0 0 10px;color:#444}
      table{width:100%;border-collapse:collapse}th,td{border:1px solid #999;padding:5px 6px;text-align:left}th{background:#eee}td.c{width:18px}td.n{width:40px;text-align:center}
      tr{break-inside:avoid}@page{size:A4;margin:12mm}</style></head><body>
      <h1>Liste d'entrée · ${esc(ev.titre || '')}</h1>
      <p>${esc(lignes.length)} inscription${lignes.length > 1 ? 's' : ''} · ${esc(pers)} personne${pers > 1 ? 's' : ''} · imprimée le ${esc(new Date().toLocaleString('fr-FR'))}. Cochez à l'arrivée ; ressaisissez ensuite dans l'application (« Faire entrer »).</p>
      <table><thead><tr><th></th><th>Nom</th><th>Prénom</th><th>Référence</th>${avecCat ? '<th>Billet</th>' : ''}<th>Pers.</th><th>Déjà entré</th></tr></thead><tbody>
      ${lignes.map((p) => `<tr><td class="c">☐</td><td>${esc(p.nom || '')}</td><td>${esc(p.prenom || '')}</td><td>${esc(p.reference || '')}</td>${avecCat ? `<td>${esc(p.categorie || '')}</td>` : ''}<td class="n">${esc(p.personnes || 1)}</td><td>${p.arrivee_le ? esc(fmtDate(p.arrivee_le, true)) : ''}</td></tr>`).join('')}
      </tbody></table></body></html>`;
    const f = document.createElement('iframe'); f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
    document.body.appendChild(f);
    const w = f.contentWindow; w.document.open(); w.document.write(doc); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch (e) { toast("Impression impossible sur cet appareil : utilisez l'export Excel."); } setTimeout(() => f.remove(), 60000); }, 300);
  }

  // Retourne true si l'action a été traitée ici.
  function clic(a, b) {
    const o = S.org; if (!o) return false;
    const t = o.tableau;
    const act = async (fn) => { try { await fn(); o.confirme = null; await charger(o, 'tout'); } catch (err) { o.erreur = err.utilisateur ? err.message : 'Action impossible pour le moment.'; rendre(false); } };
    switch (a) {
      case 'org-actualiser': o.erreur = null; o.tableau = null; o.inscrits = null; o.stats = null; rendre(false); charger(o, 'tout'); return true;
      case 'org-deconnexion': if (window.ODC_OUBLIER_COMPTE) window.ODC_OUBLIER_COMPTE(); Promise.resolve(D.deconnexion()).finally(() => { S.org = null; S.pointeur = undefined; S.staff = false; rendre(false); }); return true;
      case 'org-export': exporter(o); return true;
      case 'org-inv-copier': {
        const champ = document.querySelector('.lien-invitation');
        const v = champ ? champ.value : '';
        Promise.resolve(navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(v) : Promise.reject(new Error('x')))
          .then(() => toast('Lien d\'invitation copié'), () => { if (champ) { champ.focus(); champ.select(); } toast('Sélectionnez le lien et copiez-le.'); });
        return true;
      }
      case 'org-inv-nouveau':
        // Deux touches pour confirmer : l'ancien lien cessera de marcher pour tout le monde.
        if (o.confirmeInv !== true) { o.confirmeInv = true; toast('Touchez encore « Remplacer le lien » pour confirmer : l\'ancien lien ne marchera plus.'); setTimeout(() => { o.confirmeInv = false; }, 6000); return true; }
        o.confirmeInv = false;
        act(async () => { const rv = await D.orgModifierVisibilite(o.evId, 'prive', true); if (rv && rv.code_invitation && window.ODC_GARDER_INVITATION) window.ODC_GARDER_INVITATION(rv.code_invitation); toast('Nouveau lien créé : envoyez-le à vos invités.'); });
        return true;
      case 'org-moy-ajouter': case 'org-moy-retirer': {
        lireLignesMoyens(document.querySelector('form[data-form="org-dons"]'));
        if (!o.moyLignes) o.moyLignes = [];
        if (a === 'org-moy-ajouter' && o.moyLignes.length < 4) o.moyLignes.push({ type: 'orange_money', valeur: '', titulaire: '' });
        if (a === 'org-moy-retirer') o.moyLignes.splice(Number(b.dataset.i), 1);
        rendre(false); return true;
      }
      case 'org-don-recu': act(async () => { await D.orgMarquerContribution(o.evId, b.dataset.id, b.dataset.v === '1'); }); return true;
      case 'org-cat-ajouter': case 'org-cat-retirer': {
        lireLignesCategories(document.querySelector('form[data-form="org-categories"]'));
        if (!o.catLignes) o.catLignes = [];
        if (a === 'org-cat-ajouter' && o.catLignes.length < 8) o.catLignes.push({ id: null, nom: '', description: '', places: '', personnes: '', restantes: null });
        if (a === 'org-cat-retirer') o.catLignes.splice(Number(b.dataset.i), 1);
        rendre(false);
        const champ = a === 'org-cat-ajouter' && document.querySelector('form[data-form="org-categories"] [name="nom_' + (o.catLignes.length - 1) + '"]');
        if (champ) champ.focus();
        return true;
      }
      case 'org-imprimer': exporter(o, true); return true;
      case 'org-rapport': rapport(o); return true;
      case 'org-plus':
        if (o.plusEnCours) return true;
        o.plusEnCours = true; rendre(false);
        chargerSuite(o).catch((err) => toast(err.utilisateur ? err.message : 'Chargement impossible : vérifiez votre réseau.'))
          .finally(() => { o.plusEnCours = false; if (S.org === o) rendre(false); });
        return true;
      case 'org-entree':
      case 'org-bloquer': {
        const ref = b.dataset.ref; const v = b.dataset.v === '1';
        if (!ref || o.entreeEnCours) return true;
        o.entreeEnCours = ref; o.erreur = null; rendre(false);
        Promise.resolve(a === 'org-entree' ? D.orgMarquerEntree(o.evId, ref, v) : D.orgBloquerBillet(o.evId, ref, v))
          .then((r) => {
            const l = o.inscrits && o.inscrits.lignes; const x = l && l.find((y) => y.reference === ref);
            if (x && r) { x.arrivee_le = r.arrivee_le || null; x.statut = r.statut || x.statut; x.bloque = !!r.bloque; }
            toast(a === 'org-entree' ? (v ? 'Entrée enregistrée' : 'Entrée annulée') : (v ? 'Billet bloqué : il sera refusé au scan' : 'Billet débloqué'));
          })
          .catch((err) => { toast(err.utilisateur ? err.message : 'Action impossible pour le moment.'); })
          .finally(() => { o.entreeEnCours = null; rendre(false); });
        return true;
      }
      case 'org-annuler-demande': case 'org-supprimer-demande': o.confirme = b.dataset.ref || b.dataset.id; rendre(false); return true;
      case 'org-invite-ouvrir': o.invite = nouvelInvite(o); rendre(false); document.querySelector('form[data-form="org-invite"] [name=prenom]')?.focus(); return true;
      case 'org-invite-fermer': o.invite = null; rendre(false); return true;
      case 'org-invite-completer': {
        const x = ((o.inscrits && o.inscrits.lignes) || []).find((y) => y.reference === b.dataset.ref); if (!x) return true;
        o.invite = { ref: x.reference, prenom: x.prenom || '', nom: x.nom || '', telephone: x.telephone || '', email: x.email || '', personnes: String(x.personnes || 1) };
        rendre(false); document.querySelector('form[data-form="org-invite"] [name=nom]')?.focus(); return true;
      }
      case 'org-annuler-non': o.confirme = null; rendre(false); return true;
      case 'org-annuler': act(() => D.orgAnnuler(o.evId, b.dataset.ref)); return true;
      case 'org-invit-fermer': o.invitLien = null; rendre(false); return true;
      case 'org-invit-ouvrir': o.invitSel = o.invitSel === b.dataset.id ? null : b.dataset.id; o.invitErreur = null; rendre(false); return true;
      case 'org-invit-annuler':
      case 'org-invit-renouveler': {
        if (o.invitEnCours) return true;
        const id = b.dataset.id; const role = b.dataset.role; const email = b.dataset.email || null;
        o.invitEnCours = true; o.invitErreur = null; rendre(false);
        (async () => {
          const org = await orgIdDe(o); if (!org) throw Object.assign(new Error("Organisation introuvable pour ce compte."), { utilisateur: true });
          if (a === 'org-invit-renouveler') {
            // L'ancien lien est supprimé d'abord (une seule 2FA) : jamais deux liens actifs, et le plafond
            // d'invitations en attente ne bloque pas le remplacement. Si la création échoue ensuite, on le dit.
            await avecMfa(() => D.orgAnnulerInvitation(org, id));
            let r;
            try { r = await avecMfa(() => D.orgInviter(org, role, email)); }
            catch (e) { chargerEquipe(o); throw Object.assign(new Error("L'ancien lien est supprimé, mais le nouveau n'a pas pu être créé : utilisez « Inviter » ci-dessous."), { utilisateur: true }); }
            o.invitLien = { url: location.origin + location.pathname.replace(/index\.html$/, '') + '?invitation=' + r.jeton, role, email, organisation: o.equipe && o.equipe.organisation };
            toast('Nouveau lien créé : l\'ancien ne marche plus');
          } else {
            await avecMfa(() => D.orgAnnulerInvitation(org, id));
            toast('Lien supprimé : il ne marche plus');
          }
          o.invitSel = null; chargerEquipe(o);
        })().catch((err) => { o.invitErreur = err.utilisateur ? err.message : 'Action impossible pour le moment.'; toast(o.invitErreur); })
          .finally(() => { o.invitEnCours = false; rendre(false); });
        return true;
      }
      case 'org-renvoyer-demande': o.renvoiDemande = b.dataset.ref; o.renvoye = null; rendre(false); return true;
      case 'org-renvoyer-non': o.renvoiDemande = null; rendre(false); return true;
      case 'org-renvoyer':
        Promise.resolve(D.orgRenvoyerBillet(o.evId, b.dataset.ref))
          .then((r) => {
            o.renvoye = r; o.renvoiDemande = null; o.erreur = null; o.renvoiMail = null;
            // Le nouveau billet part aussi automatiquement à l'adresse de l'inscription (047).
            if (r && r.email && r.jeton && D.envoyerBillet) {
              o.renvoiMail = 'envoi';
              Promise.resolve(D.envoyerBillet(r.reference, r.jeton)).then((m) => { if (o.renvoye === r) { o.renvoiMail = m && m.ok ? 'envoye' : 'echec'; rendre(false); } })
                .catch(() => { if (o.renvoye === r) { o.renvoiMail = 'echec'; rendre(false); } });
            }
            rendre(false);
          })
          .catch((err) => { o.renvoiDemande = null; o.erreur = err.utilisateur ? err.message : 'Action impossible pour le moment.'; rendre(false); });
        return true;
      case 'org-supprimer': act(() => D.supprimerActivite(b.dataset.id)); return true;
      case 'org-edit': o.edit = b.dataset.id; o.confirme = null; rendre(false); window.scrollTo(0, 0); return true;
      case 'org-edit-fermer': o.edit = null; rendre(false); return true;
      case 'org-publier': {
        const x = t && (t.activites || []).find((y) => y.id === b.dataset.id); if (!x) return true;
        act(() => D.enregistrerActivite(Object.assign({}, x, { evenement_id: o.evId, publie: !x.publie }))); return true;
      }
      default: return false;
    }
  }

  // Formulaires : retourne true si traité.
  async function soumettre(type, f, v, echec) {
    const o = S.org;
    if (type === 'org-inviter') {
      if (!o) return true;
      const ev = (S.evs || []).find((x) => x.id === o.evId) || S.evContext || {};
      // La liste publique des événements ne donne que le « slug » de l'organisation : on retrouve son
      // identifiant parmi les organisations que ce compte gère (odyris_org_contexte).
      const orgId = ev.organisation_id || (ev.organisation_slug && D.orgIdParSlug ? await D.orgIdParSlug(ev.organisation_slug) : null);
      if (!orgId) return echec("Organisation introuvable pour ce compte : seuls son responsable, ses administrateurs et l'équipe de l'application peuvent inviter."), true;
      const email = String(v.email || '').trim();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return echec("L'adresse e-mail n'est pas valide."), true;
      const r = await avecMfa(() => D.orgInviter(orgId, v.role, email || null));
      o.invitLien = { url: location.origin + location.pathname.replace(/index\.html$/, '') + '?invitation=' + r.jeton, role: v.role, email, organisation: o.equipe && o.equipe.organisation };
      chargerEquipe(o); rendre(false); return true;
    }
    if (type === 'org-connexion') {
      const e = S.evContext; if (!e) return true;
      const role = await D.connexionEquipe(v.email, v.mdp, e.id);
      S.org = null; etat(e).role = role; S.pointeur = true; if (role !== 'scanner') await charger(S.org, 'tout'); else rendre(false);
      return true;
    }
    if (!o) return false;
    if (type === 'org-invite') {
      const i = o.invite; if (!i) return true;
      const p = { prenom: String(v.prenom || '').trim(), nom: String(v.nom || '').trim(), telephone: String(v.telephone || '').trim(), email: String(v.email || '').trim(), personnes: v.personnes || 1 };
      if (i.ref) { await D.orgCompleterInvite(o.evId, i.ref, p); toast('Informations enregistrées'); }
      else {
        const r = await D.orgAjouterInvite(o.evId, { ...p, cle: i.cle, categorie: v.categorie || null, present: v.present === 'on', arrivee_le: v.present === 'on' && v.arrivee ? new Date(v.arrivee).toISOString() : null });
        toast(r.depasse ? `${p.prenom} est ajouté. Attention : il y a maintenant plus de personnes que de places.` : `${p.prenom} est ajouté${r.arrivee_le ? ' et compté parmi les présents' : ''}.`);
      }
      if (S.org !== o) return true;
      o.invite = null; await charger(o, 'tout'); return true;
    }
    if (type === 'org-recherche') {
      o.q = String(v.q || '').trim();
      // Liste entière : elle reste affichée et filtrée pendant que la base envoie les dernières inscriptions.
      const grande = !!o.inscrits && !listeEntiere(o);
      o.qs = grande ? o.q : ''; if (grande) o.inscrits = null;
      majResultats(o); await charger(o, 'inscrits'); return true;
    }
    if (type === 'org-activite') {
      if (v.mode_inscription === 'externe' && !/^https:\/\//.test(String(v.lien_inscription || '').trim())) { echec("Indiquez le lien d'inscription (https://)."); return true; }
      await D.enregistrerActivite({ id: v.id || null, evenement_id: o.evId, type: v.type, titre: v.titre, resume: v.resume, description: v.description,
        debut: v.debut ? new Date(v.debut).toISOString() : null, lieu: v.lieu, en_ligne: v.en_ligne === 'on', mode_inscription: v.mode_inscription,
        lien_inscription: v.mode_inscription === 'externe' ? String(v.lien_inscription).trim() : null, places: v.places || null, publie: v.publie === 'on',
        ordre: v.id ? ((o.tableau.activites || []).find((a) => a.id === v.id) || {}).ordre : (o.tableau.activites || []).length + 1 });
      o.edit = null; await charger(o, 'tout'); return true;
    }
    if (type === 'org-visio') {
      const l = String(v.lien || '').trim();
      if (l && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(l)) { echec('Le lien doit commencer par https://'); return true; }
      await D.orgModifierVisio(o.evId, l); await charger(o, 'tout'); return true;
    }
    if (type === 'org-evenement') {
      if (!String(v.titre || '').trim()) { echec('Indiquez le titre.'); return true; }
      if (!v.date_debut) { echec('Indiquez la date.'); return true; }
      const fin = v.inscriptions_fin ? new Date(v.inscriptions_fin) : null;
      if (fin && isNaN(fin.getTime())) { echec('Date de fin des inscriptions invalide.'); return true; }
      await D.orgModifierEvenement(o.evId, { titre: v.titre.trim(), date_debut: v.date_debut, heure_debut: v.heure_debut || '', lieu: v.lieu, ville: v.ville,
        places: v.places || '', inscriptions_fin: fin ? fin.toISOString() : '', resume: (o.tableau.evenement || {}).resume, description: (o.tableau.evenement || {}).description, date_texte: (o.tableau.evenement || {}).date_texte });
      toast('Informations enregistrées');
      if (x.rechargerEvs) await x.rechargerEvs();
      await charger(o, 'tout'); return true;
    }
    if (type === 'org-visibilite') {
      const vis = v.visibilite === 'prive' ? 'prive' : 'public';
      const rv = await D.orgModifierVisibilite(o.evId, vis, false);
      if (rv && rv.code_invitation && window.ODC_GARDER_INVITATION) window.ODC_GARDER_INVITATION(rv.code_invitation);
      toast(vis === 'prive' ? 'Événement privé : il n\'apparaît plus dans l\'application. Envoyez le lien d\'invitation.' : 'Événement public : il est visible dans l\'application.');
      S.evsAJour = false; if (x.rechargerEvs) await x.rechargerEvs();
      await charger(o, 'tout'); return true;
    }
    if (type === 'org-dons') {
      const actifs = !!v.actifs;
      lireLignesMoyens(f);
      const moyens = (o.moyLignes || []).filter((m) => String(m.valeur || '').trim());
      if (actifs && !v.devise) { echec('Choisissez la devise des dons.'); return true; }
      if (actifs && !moyens.length && String(v.instructions || '').trim().length < 5) { echec('Ajoutez au moins un moyen de paiement.'); return true; }
      await D.orgModifierDons(o.evId, actifs, v.devise, v.instructions, moyens);
      o.moyLignes = null;
      toast(actifs ? 'Dons proposés aux invités' : 'Dons désactivés');
      if (x.rechargerEvs) await x.rechargerEvs();
      await charger(o, 'tout'); return true;
    }
    if (type === 'org-categories') {
      lireLignesCategories(f);
      const pris = [];
      const slug = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'billet';
      const liste = [];
      for (const c of o.catLignes || []) {
        const nom = String(c.nom || '').trim();
        if (!nom) { echec('Chaque catégorie doit avoir un nom (ou retirez la ligne vide).'); return true; }
        let id = c.id; if (!id) { id = slug(nom); let k = 2; while (pris.includes(id) || (o.catLignes || []).some((x) => x !== c && x.id === id)) id = slug(nom).slice(0, 21) + '-' + k++; }
        pris.push(id);
        liste.push({ id, nom, description: String(c.description || '').trim() || null, places: c.places === '' ? null : Number(c.places), personnes: c.personnes === '' ? null : Number(c.personnes) });
      }
      await D.orgModifierCategories(o.evId, liste);
      o.catLignes = null;
      toast(liste.length ? 'Catégories de billets enregistrées' : 'Catégories retirées : un seul type de billet');
      if (x.rechargerEvs) await x.rechargerEvs();
      await charger(o, 'tout'); return true;
    }
    if (type === 'org-raccourci') {
      const r = String(v.raccourci || '').trim().toLowerCase();
      if (r && !/^[a-z0-9]{3,20}$/.test(r)) { echec('Lien court : 3 à 20 caractères, lettres minuscules et chiffres seulement.'); return true; }
      await D.orgModifierRaccourci(o.evId, r);
      toast(r ? 'Lien court enregistré : inscription.odyssee-env.com/e/' + r : 'Lien court retiré');
      if (x.rechargerEvs) await x.rechargerEvs();
      await charger(o, 'tout'); return true;
    }
    if (type === 'org-whatsapp') {
      const l = String(v.lien || '').trim();
      await D.orgModifierLienWhatsapp(o.evId, l);
      toast(l ? 'Lien du groupe WhatsApp enregistré' : 'Lien du groupe WhatsApp retiré');
      if (x.rechargerEvs) await x.rechargerEvs();
      await charger(o, 'tout'); return true;
    }
    if (type === 'org-dupliquer') {
      if (!v.date_debut) { echec('Indiquez la nouvelle date.'); return true; }
      const r = await D.orgDupliquerEvenement(o.evId, { titre: String(v.titre || '').trim(), date_debut: v.date_debut, heure_debut: v.heure_debut || '' });
      toast('Nouvelle édition créée');
      if (x.rechargerEvs) await x.rechargerEvs();
      if (r && r.slug) { location.hash = 'event/' + encodeURIComponent(r.slug) + '/organisateur'; }
      return true;
    }
    if (type === 'org-espace') {
      const sans = v.sans_couleur === 'on';
      await D.orgModifierEspace(o.evId, { resume: v.resume, description: v.description, date_texte: v.date_texte, lieu: v.lieu,
        couleur: sans ? null : v.couleur, couleur_accent: sans ? null : v.couleur_accent, logo_url: v.logo_url });
      S.espaceCharge = null; S.evsAJour = false;   // la page publique relira l'espace
      await charger(o, 'tout'); return true;
    }
    return false;
  }

  return { vue, clic, soumettre, saisie };
};
