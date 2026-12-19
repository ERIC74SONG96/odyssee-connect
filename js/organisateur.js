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
    if (!S.org || S.org.evId !== e.id) { S.org = { evId: e.id, role: undefined, tableau: null, inscrits: null, equipe: undefined, q: '', confirme: null, edit: null, erreur: null }; S.orgOnglet = 'tableau'; }
    if (!S.orgOnglet) S.orgOnglet = 'tableau';
    return S.org;
  }

  async function charger(o, quoi) {
    try {
      if (quoi !== 'inscrits') o.tableau = await D.orgTableau(o.evId);
      if (quoi !== 'inscrits' && enLigne(o.tableau) && D.orgVisio) o.visio = await D.orgVisio(o.evId).catch(() => null);
      if (quoi === 'inscrits' || (quoi === 'tout' && S.orgOnglet === 'inscrits')) {
        // Numéro de requête : seule la DERNIÈRE demande de liste peut s'afficher, même si deux recherches
        // identiques se suivent et répondent dans le désordre.
        const n = o.reqInscrits = (o.reqInscrits || 0) + 1; const q = o.q;
        const r = await D.orgInscrits(o.evId, q);
        if (S.org === o && o.reqInscrits === n) o.inscrits = r;
      }
      o.erreur = null;
    } catch (err) { o.erreur = err.utilisateur ? err.message : 'Connexion impossible. Vérifiez votre réseau et réessayez.'; }
    if (S.evOnglet === 'organisateur') rendre(false);
  }

  // ---------- Équipe (lecture seule ; ajouts et retraits : super-admin, console) ----------
  const ROLES = { owner: 'Responsable', admin: 'Administrateur', scanner: 'Accueil des invités (scan)', lecteur: 'Lecteur (consultation)' };
  function chargerEquipe(o) {
    o.equipe = null;
    // o est l'état de CET événement : si on change d'événement entre-temps, S.org est un autre objet
    // et la réponse tardive n'est ni affichée ni mélangée à l'événement suivant.
    D.orgEquipe(o.evId).then((r) => { o.equipe = r; }, (err) => { o.equipe = { erreur: err.utilisateur ? err.message : 'Chargement impossible.' }; })
      .then(() => { if (S.org === o && S.evOnglet === 'organisateur' && S.orgOnglet === 'equipe') rendre(false); });
  }
  function equipe(o) {
    if (o.equipe === undefined) chargerEquipe(o);
    const q = o.equipe;
    if (!q) return '<p class="vide">Chargement…</p>';
    if (q.erreur) return `<p class="vide">${esc(q.erreur)}</p>`;
    const membres = (q.membres || []).map((m) => `<div class="org-ligne"><span><b>${esc(m.email)}</b>${m.moi ? ' <em class="note">(vous)</em>' : ''}</span><span class="note">${esc(ROLES[m.role] || m.role)}</span></div>`).join('')
      || '<p class="note" style="margin:0">Personne pour le moment.</p>';
    const invit = (q.invitations || []).map((i) => `<div class="org-ligne"><span>${esc(ROLES[i.role] || i.role)}${i.reservee ? ' <em class="note">· réservée à une adresse</em>' : ''}</span><span class="note">expire le ${esc(new Date(i.expire_le).toLocaleDateString('fr-BE'))}</span></div>`).join('');
    return `<div class="carte pile" style="gap:8px"><b>Équipe de ${esc(q.organisation || 'l\'organisation')}</b>${membres}</div>
      ${invit ? `<div class="carte pile" style="gap:8px"><b>Invitations en attente</b>${invit}</div>` : ''}
      <p class="note" style="margin:0">Ces personnes gèrent tous les événements de l'organisation selon leur rôle. Pour ajouter ou retirer quelqu'un, contactez L'Odyssée.</p>`;
  }

  function connexion(e) {
    return `${entete('Espace organisateur', retourEv(e), e.titre)}
      <div class="pad pile">
        <p class="note" style="margin:0">Réservé aux organisateurs de cet événement. Connectez-vous avec le compte que L'Odyssée vous a remis.</p>
        <form data-form="org-connexion" class="carte" novalidate>
          <label class="champ">E-mail<input name="email" type="email" required autocomplete="username"></label>
          <label class="champ">Mot de passe<input name="mdp" type="password" required autocomplete="current-password"></label>
          <p class="erreur" role="alert"></p>
          <button class="btn" type="submit">Se connecter</button>
        </form>
        ${D.mode !== 'demo' ? '<a class="lien-equipe" href="#motdepasse-oubli">Mot de passe oublié ?</a>' : ''}
      </div>`;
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
      ${acts.length ? `<div class="carte pile" style="gap:8px"><b>Par activité</b>
        ${acts.map((a) => `<div class="org-ligne"><span>${esc(a.titre)}${a.publie ? '' : ' <em class="note">(brouillon)</em>'}</span><span class="note">${a.places ? esc(a.inscrits) + ' / ' + esc(pl(a.places, 'place')) : esc(pl(a.inscrits, 'inscrit'))} · ${esc(pl(a.presents, 'présent'))}</span></div>`).join('')}
      </div>` : ''}
      <div class="pile" style="gap:8px">
        <a class="btn" href="${lienOnglet(e, 'pointage')}">Accueil des invités (scanner les pass)</a>
        <a class="btn contour" href="${lienOnglet(e)}">Voir la page publique</a>
        <button class="btn contour" type="button" data-action="org-actualiser">Actualiser les chiffres</button>
        <button class="btn contour" type="button" data-action="org-deconnexion">Se déconnecter</button>
      </div>`;
  }

  // ---------- Inscrits ----------
  function inscrits(o) {
    const l = o.inscrits;
    const recherche = `<form data-form="org-recherche" class="org-recherche" role="search">
        <input name="q" type="search" placeholder="Nom, téléphone, e-mail ou référence" value="${esc(o.q)}" maxlength="80" aria-label="Rechercher un inscrit">
        <button class="btn" type="submit">Chercher</button>
      </form>`;
    if (!l) { if (!o.chargeInscrits) { o.chargeInscrits = true; charger(o, 'inscrits').finally(() => { o.chargeInscrits = false; }); } return recherche + '<p class="vide">Chargement…</p>'; }
    const lignes = l.lignes || [];
    return `${recherche}
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <span class="note">${esc(l.total)} inscription${l.total > 1 ? 's' : ''}${o.q ? ' trouvée' + (l.total > 1 ? 's' : '') : ''}</span>
        ${lignes.length ? `<button class="btn contour petit" type="button" data-action="org-export"${o.exportEnCours ? ' disabled' : ''}>${o.exportEnCours ? 'Export en cours…' : 'Exporter (Excel / CSV)'}</button>` : ''}
      </div>
      ${lignes.length < l.total ? `<p class="note" style="margin:0">${esc(lignes.length)} affichées sur ${esc(l.total)}. L'export contient toutes les inscriptions.</p>` : ''}
      ${lignes.length ? lignes.map((p) => {
        const st = p.statut === 'annule' ? 'annule' : p.arrivee_le ? 'present' : 'inscrit';
        return `<article class="carte pile org-inscrit" style="gap:4px">
          <span style="display:flex;justify-content:space-between;gap:8px;align-items:baseline">
            <b>${esc(p.prenom)} ${esc(p.nom)}${p.personnes > 1 ? ` <span class="note">+${esc(p.personnes - 1)}</span>` : ''}</b>
            <span class="org-badge ${st}">${st === 'present' ? 'Présent ' + esc(heure(p.arrivee_le)) : esc(STATUTS[st])}</span>
          </span>
          ${p.activite ? `<span class="note">${esc(p.activite)}</span>` : ''}
          <span class="note"><a href="tel:${esc(String(p.telephone || '').replace(/\s/g, ''))}">${esc(p.telephone)}</a>${p.email ? ` · <a href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : ''}</span>
          <span class="note">${esc(p.reference)} · inscrit le ${esc(fmtDate(p.created_at, true))}</span>
          ${peutEcrire() && p.statut !== 'annule' ? (o.confirme === p.reference
            ? `<span style="display:flex;gap:8px"><button class="btn r petit" type="button" data-action="org-annuler" data-ref="${esc(p.reference)}">Confirmer l'annulation</button><button class="btn contour petit" type="button" data-action="org-annuler-non">Garder</button></span>`
            : `<button class="lien-btn" type="button" data-action="org-annuler-demande" data-ref="${esc(p.reference)}">Annuler cette inscription</button>`) : ''}
          ${peutEcrire() && p.statut !== 'annule' ? renvoi(o, p) : ''}
        </article>`;
      }).join('') : '<p class="vide">Aucune inscription pour le moment.</p>'}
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
          <div class="grille2"><a class="btn wa petit" href="https://wa.me/${wa}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Envoyer sur WhatsApp</a>
            ${r.email ? `<a class="btn contour petit" href="mailto:${esc(r.email)}?subject=${encodeURIComponent('Votre billet')}&body=${encodeURIComponent(msg)}">Envoyer par e-mail</a>` : `<button class="btn contour petit" type="button" data-action="copier-lien" data-lien="${esc(lien)}">Copier le lien</button>`}</div>
          ${r.email ? `<button class="lien" type="button" data-action="copier-lien" data-lien="${esc(lien)}">Copier le lien</button>` : ''}</div>`;
    }
    if (o.renvoiDemande === p.reference) {
      return `<span class="note">Un nouveau QR sera créé et l'ancien ne marchera plus.</span>
        <span style="display:flex;gap:8px"><button class="btn petit" type="button" data-action="org-renvoyer" data-ref="${esc(p.reference)}">Créer le nouveau billet</button><button class="btn contour petit" type="button" data-action="org-renvoyer-non">Garder</button></span>`;
    }
    return `<button class="lien-btn" type="button" data-action="org-renvoyer-demande" data-ref="${esc(p.reference)}">Renvoyer le billet (QR perdu)</button>`;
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
  function espace(t) {
    const ev = t.evenement;
    if (!peutEcrire()) return '<p class="vide">Réservé aux administrateurs de l\'organisation.</p>';
    return `<form data-form="org-espace" class="carte pile" style="gap:10px" novalidate>
      <p class="note" style="margin:0">Le titre, la date et la publication se décident avec L'Odyssée.</p>
      <label class="champ">Accroche<input name="resume" maxlength="300" value="${esc(ev.resume || '')}"></label>
      <label class="champ">Présentation<textarea name="description" rows="5" maxlength="5000">${esc(ev.description || '')}</textarea></label>
      <div class="grille2"><label class="champ">Date affichée<input name="date_texte" maxlength="80" placeholder="Ex. du 10 au 15 mai 2027" value="${esc(ev.date_texte || '')}"></label>
      <label class="champ">Lieu<input name="lieu" maxlength="140" value="${esc(ev.lieu || '')}"></label></div>
      <div class="grille2"><label class="champ">Couleur principale<input name="couleur" type="color" value="${esc(ev.couleur || '#0b4d2c')}"></label>
      <label class="champ">Couleur d'accent<input name="couleur_accent" type="color" value="${esc(ev.couleur_accent || '#f7c51e')}"></label></div>
      <label class="case"><input type="checkbox" name="sans_couleur"${ev.couleur ? '' : ' checked'}> <span>Garder les couleurs de L'Odyssée</span></label>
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
    if (o.erreur) contenu = `<p class="vide">${esc(o.erreur)}</p><button class="btn contour" type="button" data-action="org-actualiser">Réessayer</button>`;
    else if (!t) contenu = '<p class="vide">Chargement…</p>';
    else contenu = { tableau: () => (enLigne(t) ? carteVisio(o) : '') + tableau(e, t), inscrits: () => inscrits(o), programme: () => programme(e, t, o), espace: () => espace(t), equipe: () => equipe(o) }[S.orgOnglet]();
    return `${entete('Espace organisateur', retourEv(e), e.titre)}
      <div class="pad pile">
        <span class="note">Connecté comme ${esc({ owner: 'responsable', admin: 'administrateur', lecteur: 'lecteur', staff: "équipe de L'Odyssée" }[o.role] || o.role)}</span>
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
    const q = o.q; const n = o.reqInscrits; const r = await D.orgInscrits(o.evId, q, l.lignes.length);
    if (S.org !== o || o.q !== q || o.inscrits !== l || o.reqInscrits !== n) return 'change';
    const nouvelles = r.lignes || [];
    l.lignes = l.lignes.concat(nouvelles); l.total = r.total;
    if (l.lignes.length >= l.total) return 'fini';
    return nouvelles.length ? 'suite' : 'change';   // page vide alors qu'il en manque : liste modifiée pendant le chargement
  }
  async function exporter(o) {
    if (o.exportEnCours) return;
    o.exportEnCours = true; rendre(false);
    // Toutes les pages, sans plafond arbitraire ; on n'exporte JAMAIS une liste incomplète ou d'une autre recherche.
    let etatExport;
    try { do { etatExport = await chargerSuite(o); } while (etatExport === 'suite'); }
    catch (err) { o.exportEnCours = false; toast(err.utilisateur ? err.message : 'Export impossible : vérifiez votre réseau et réessayez.'); rendre(false); return; }
    o.exportEnCours = false;
    const complet = o.inscrits && o.inscrits.lignes.length >= o.inscrits.total;
    if (etatExport !== 'fini' || !complet) { toast("Export annulé : la liste a changé pendant le téléchargement. Relancez l'export."); rendre(false); return; }
    const l = (o.inscrits && o.inscrits.lignes) || [];
    // Protection contre l'injection de formules dans Excel : préfixer = + - @
    const cel = (v) => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const entetes = ['Référence', 'Inscrit le', 'Prénom', 'Nom', 'Téléphone', 'E-mail', 'Personnes', 'Activité', 'Statut', 'Arrivée'];
    const lignes = l.map((p) => [p.reference, fmtDate(p.created_at, true), p.prenom, p.nom, p.telephone, p.email || '', p.personnes, p.activite || '',
      STATUTS[p.statut === 'annule' ? 'annule' : p.arrivee_le ? 'present' : 'inscrit'], p.arrivee_le ? fmtDate(p.arrivee_le, true) : ''].map(cel).join(';'));
    const csv = '\ufeff' + [entetes.map(cel).join(';')].concat(lignes).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url;
    a.download = 'inscrits-' + (S.evContext && S.evContext.slug ? S.evContext.slug : 'evenement') + '-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    rendre(false);
  }

  // Retourne true si l'action a été traitée ici.
  function clic(a, b) {
    const o = S.org; if (!o) return false;
    const t = o.tableau;
    const act = async (fn) => { try { await fn(); o.confirme = null; await charger(o, 'tout'); } catch (err) { o.erreur = err.utilisateur ? err.message : 'Action impossible pour le moment.'; rendre(false); } };
    switch (a) {
      case 'org-actualiser': o.erreur = null; o.tableau = null; o.inscrits = null; rendre(false); charger(o, 'tout'); return true;
      case 'org-deconnexion': Promise.resolve(D.deconnexion()).finally(() => { S.org = null; S.pointeur = undefined; S.staff = false; rendre(false); }); return true;
      case 'org-export': exporter(o); return true;
      case 'org-plus':
        if (o.plusEnCours) return true;
        o.plusEnCours = true; rendre(false);
        chargerSuite(o).catch((err) => toast(err.utilisateur ? err.message : 'Chargement impossible : vérifiez votre réseau.'))
          .finally(() => { o.plusEnCours = false; if (S.org === o) rendre(false); });
        return true;
      case 'org-annuler-demande': case 'org-supprimer-demande': o.confirme = b.dataset.ref || b.dataset.id; rendre(false); return true;
      case 'org-annuler-non': o.confirme = null; rendre(false); return true;
      case 'org-annuler': act(() => D.orgAnnuler(o.evId, b.dataset.ref)); return true;
      case 'org-renvoyer-demande': o.renvoiDemande = b.dataset.ref; o.renvoye = null; rendre(false); return true;
      case 'org-renvoyer-non': o.renvoiDemande = null; rendre(false); return true;
      case 'org-renvoyer':
        Promise.resolve(D.orgRenvoyerBillet(o.evId, b.dataset.ref))
          .then((r) => { o.renvoye = r; o.renvoiDemande = null; o.erreur = null; rendre(false); })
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
    if (type === 'org-connexion') {
      const e = S.evContext; if (!e) return true;
      const role = await D.connexionEquipe(v.email, v.mdp, e.id);
      S.org = null; etat(e).role = role; S.pointeur = true; if (role !== 'scanner') await charger(S.org, 'tout'); else rendre(false);
      return true;
    }
    if (!o) return false;
    if (type === 'org-recherche') { o.q = String(v.q || '').trim(); o.inscrits = null; await charger(o, 'inscrits'); return true; }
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
    if (type === 'org-espace') {
      const sans = v.sans_couleur === 'on';
      await D.orgModifierEspace(o.evId, { resume: v.resume, description: v.description, date_texte: v.date_texte, lieu: v.lieu,
        couleur: sans ? null : v.couleur, couleur_accent: sans ? null : v.couleur_accent, logo_url: v.logo_url });
      S.espaceCharge = null; S.evsAJour = false;   // la page publique relira l'espace
      await charger(o, 'tout'); return true;
    }
    return false;
  }

  return { vue, clic, soumettre };
};
