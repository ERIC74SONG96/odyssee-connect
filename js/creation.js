/*
 * Odyssée Event-Connect · page d'une organisation et création d'événements
 *
 *   #organisation/<slug>        : les événements publiés de l'organisation ;
 *   #organisation/<slug>/creer  : un responsable (owner/admin) de l'organisation,
 *                                 ou l'équipe Odyssée, crée un événement : webinaire
 *                                 en ligne (lien Zoom / Meet / Teams), conférence,
 *                                 atelier, soirée…
 * Après la création : un modèle de page simple est publié aussitôt (couleurs de
 * l'organisation, date, description, inscription), avec le lien à partager.
 * Le lien de visio n'est jamais public : il est remis aux seules personnes
 * inscrites (« Rejoindre le webinaire »), jusqu'à la fin de l'événement.
 * Toutes les vérifications de droits sont faites par la base (migration 026).
 */
window.ODC_CREATION = function (x) {
  const { S, D, esc, entete, rendre, quand, I, toast, chargerEtat } = x;

  const TYPES = [['webinaire', 'Webinaire en ligne'], ['conference', 'Conférence'], ['atelier', 'Atelier'],
    ['forum', 'Forum'], ['soiree', 'Soirée'], ['autre', 'Autre']];
  const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const urlAppli = () => location.origin + location.pathname;
  const lienPublic = (slug) => urlAppli() + '#event/' + encodeURIComponent(slug);
  const auj = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };

  // « Mardi 12 janvier 2027 · 19h30 »
  function dateTexte(date, heure) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || ''); if (!m) return '';
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    const h = /^(\d{2}):(\d{2})/.exec(heure || '');
    return `${JOURS[d.getUTCDay()]} ${+m[3]} ${MOIS[+m[2] - 1]} ${m[1]}${h ? ` · ${+h[1]}h${h[2]}` : ''}`;
  }

  // Une organisation telle que l'appli la connaît (événements publiés) ; « odyssee » = L'Odyssée elle-même.
  function infosOrg(slug) {
    const evs = (S.evs || []).filter((e) => e.visibilite !== 'prive' && e.rubrique !== 'action' && (slug === 'odyssee' ? !e.organisation_slug || e.organisation_slug === 'odyssee' : e.organisation_slug === slug));
    const nom = slug === 'odyssee' ? "L'Odyssée de l'environnement" : (evs[0] && evs[0].organisation_nom)
      || ((S.cre && S.cre.orgs || []).find((o) => o.slug === slug) || {}).nom || 'Organisation';
    return { slug, nom, evs, connue: slug === 'odyssee' || nom !== 'Organisation' };
  }

  // ---------- Page de l'organisation ----------
  function vueOrganisation(slug) {
    const o = infosOrg(slug);
    const ajd = auj();
    const avenir = o.evs.filter((e) => (e.date_fin || e.date_debut || '9999') >= ajd);
    const passes = o.evs.filter((e) => (e.date_fin || e.date_debut || '9999') < ajd);
    const carte = (e) => `<a class="carte lien-carte" ${e.slug ? `href="#event/${encodeURIComponent(e.slug)}"` : `href="#evenement" data-action="ouvrir-ev" data-id="${esc(e.id)}"`}>
        <span class="pile" style="gap:2px"><b>${esc(e.titre)}</b><span class="note">${esc(quand(e))}${e.lieu ? ' · ' + esc(e.lieu) : e.ville ? ' · ' + esc(e.ville) : ''}</span></span><span style="color:var(--vert)">${I.fleche}</span></a>`;
    // Adresse inconnue : aucun événement publié et nom introuvable → on le dit, sans proposer la création en grand.
    if (S.evs && !o.connue) {
      return `${entete('Organisation', 'accueil')}
        <div class="pad pile">
          <p class="vide" style="margin:0">Organisation introuvable, ou sans événement publié pour le moment. Vérifiez le lien reçu.</p>
          <a class="btn contour" href="#evenements">Voir les événements</a>
          <a class="lien-equipe" href="#organisation/${encodeURIComponent(slug)}/creer">Vous en êtes responsable ? Créer son premier événement</a>
        </div>`;
    }
    return `${entete(o.nom, 'accueil')}
      <div class="pad pile">
        ${!S.evs ? '<p class="vide">Chargement…</p>' : `
        <h2 class="titre" style="margin:0">À venir</h2>
        ${avenir.length ? avenir.map(carte).join('') : '<p class="vide">Aucun événement à venir pour le moment.</p>'}
        ${passes.length ? `<h2 class="titre" style="margin:8px 0 0">Passés</h2>${passes.map(carte).join('')}` : ''}`}
        ${slug !== 'odyssee' ? `<div class="carte pile" style="gap:8px;margin-top:8px"><b>Vous organisez avec ${esc(o.nom)} ?</b>
          <span class="note">Créez un webinaire, une conférence ou un atelier : la page est publiée tout de suite, prête à partager.</span>
          <a class="btn j" href="#organisation/${encodeURIComponent(slug)}/creer">${I.plus} Créer un événement</a></div>` : ''}
      </div>`;
  }

  // ---------- Création ----------
  function etat(slug) {
    if (!S.cre || S.cre.slug !== slug) S.cre = { slug, compte: undefined, orgs: undefined, erreur: null, fait: null, format: 'en_ligne', type: 'webinaire' };
    return S.cre;
  }

  async function charger(c) {
    try {
      c.compte = await D.compteConnecte();
      c.orgs = c.compte ? await D.mesOrganisations() : [];
      c.erreur = null;
    } catch (err) { c.orgs = []; c.erreur = err.utilisateur ? err.message : 'Connexion impossible. Vérifiez votre réseau et réessayez.'; }
    if (S.orgPage && (S.orgPage.mode === 'creer' || S.orgPage.mode === 'choix')) rendre(false);
  }

  function connexion(c, o) {
    return `${entete('Créer un événement', '#organisation/' + c.slug, o.nom)}
      <div class="pad pile">
        <p class="note" style="margin:0">Réservé aux responsables de ${esc(o.nom)}. Connectez-vous avec votre compte de responsable (celui de votre invitation).</p>
        <form data-form="cre-connexion" class="carte" novalidate>
          <label class="champ">E-mail<input name="email" type="email" required autocomplete="username"></label>
          <label class="champ">Mot de passe<input name="mdp" type="password" required autocomplete="current-password"></label>
          <p class="erreur" role="alert">${c.erreur ? esc(c.erreur) : ''}</p>
          <button class="btn" type="submit">Se connecter</button>
        </form>
        ${D.mode !== 'demo' ? '<a class="lien-equipe" href="#motdepasse-oubli">Mot de passe oublié ?</a>' : ''}
        <span class="note">Pas encore de compte pour votre organisation ? <a href="#creer">Ouvrez votre espace organisateur</a>.</span>
      </div>`;
  }

  function formulaire(c, o, org) {
    const enLigne = c.format !== 'presentiel';
    return `${entete('Créer un événement', '#organisation/' + c.slug, org.nom)}
      <div class="pad pile">
        <form data-form="cre-evenement" data-org="${esc(org.id)}" class="carte pile" novalidate>
          <label class="champ">Type<select name="type" data-action-change="cre-type">${TYPES.map(([k, t]) => `<option value="${k}" ${c.type === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <span class="note cre-note-webinaire" ${c.type === 'webinaire' ? '' : 'hidden'}>Un webinaire se fait en ligne. Pour un événement sur place, choisissez « Conférence », « Atelier »…</span>
          <label class="champ">Titre<input name="titre" required maxlength="140" placeholder="Ex. : Webinaire — Réussir sa première année"></label>
          <div class="grille2"><label class="champ">Date<input name="date_debut" type="date" required min="${auj()}"></label>
            <label class="champ">Heure (Bruxelles)<input name="heure_debut" type="time" value="19:00"></label></div>
          <fieldset class="choix-format" style="border:0;padding:0;margin:0;display:flex;gap:16px">
            <label class="case"><input type="radio" name="format" value="en_ligne" data-action-change="cre-format" ${enLigne ? 'checked' : ''}> <span>En ligne</span></label>
            <label class="case"><input type="radio" name="format" value="presentiel" data-action-change="cre-format" ${enLigne ? '' : 'checked'} ${c.type === 'webinaire' ? 'disabled' : ''}> <span>Sur place</span></label>
          </fieldset>
          <div class="pile cre-en-ligne" ${enLigne ? '' : 'hidden'} style="gap:6px">
            <label class="champ">Lien Zoom, Google Meet ou Teams<input name="lien_visio" type="url" inputmode="url" maxlength="500" placeholder="https://meet.google.com/…"></label>
            <span class="note">Ce lien n'est jamais affiché publiquement : seules les personnes inscrites le reçoivent, avec un bouton « Rejoindre le webinaire ».</span>
          </div>
          <div class="grille2 cre-presentiel" ${enLigne ? 'hidden' : ''}>
            <label class="champ">Lieu<input name="lieu" maxlength="140" placeholder="Salle, adresse"></label>
            <label class="champ">Ville<input name="ville" maxlength="80"></label></div>
          <label class="champ">Présentation <small>ce que les invités vont apprendre ou vivre</small><textarea name="description" rows="5" maxlength="5000"></textarea></label>
          <label class="champ">Places <small>facultatif</small><input name="places" type="number" min="1" max="100000" inputmode="numeric"></label>
          <p class="erreur" role="alert"></p>
          <button class="btn j" type="submit">Créer et publier</button>
          <span class="note">La page est publiée au nom de ${esc(org.nom)}. Vous pourrez la modifier, voir les inscrits et les exporter dans votre espace organisateur.</span>
        </form>
      </div>`;
  }

  function cree(c, org) {
    const f = c.fait; const url = lienPublic(f.slug);
    const msg = `${f.titre}\n${f.date_texte}${f.en_ligne ? ' · en ligne' : ''}\nInscris-toi ici (gratuit) : ${url}`;
    return `${entete('Événement publié', '#organisation/' + c.slug, org ? org.nom : '')}
      <div class="pad pile">
        <div class="info">${I.ok}<span><b>${esc(f.titre)}</b> est en ligne. Partagez le lien : les invités s'inscrivent dans l'appli${f.en_ligne ? ' puis touchent « Rejoindre le webinaire » pour se connecter' : ' et reçoivent leur pass QR'}.</span></div>
        <div class="carte pile" style="gap:8px">
          <b>Lien à partager</b>
          <input class="champ-lien" readonly value="${esc(url)}" aria-label="Lien de l'événement" data-selectionner>
          <div class="grille2">
            <button class="btn" type="button" data-action="cre-copier" data-url="${esc(url)}">Copier le lien</button>
            <a class="btn wa" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">${I.partage} WhatsApp</a>
          </div>
        </div>
        <a class="btn j" href="#event/${encodeURIComponent(f.slug)}">Voir la page de l'événement</a>
        <a class="btn contour" href="#event/${encodeURIComponent(f.slug)}/organisateur">Espace organisateur : inscrits, textes, couleurs</a>
        <div class="carte pile" style="gap:6px"><b>Aller plus loin</b>
          <span class="note">Cette page suit le modèle simple d'Odyssée Event-Connect. Pour un design sur mesure (visuels, programme détaillé, intervenants, enregistrement du webinaire…), demandez à L'Odyssée : nous l'améliorons avec vous.</span></div>
        <a class="lien-equipe" href="#organisation/${encodeURIComponent(c.slug)}/creer" data-action="cre-nouveau">Créer un autre événement</a>
      </div>`;
  }

  function vueCreer(slug) {
    const c = etat(slug); const o = infosOrg(slug);
    if (c.compte === undefined) { charger(c); return `${entete('Créer un événement', '#organisation/' + slug, o.nom)}<p class="vide">Chargement…</p>`; }
    if (!c.compte) return connexion(c, o);
    const org = (c.orgs || []).find((x) => x.slug === slug);
    if (c.fait) return cree(c, org);
    if (!org) return `${entete('Créer un événement', '#organisation/' + slug, o.nom)}
      <div class="pad pile"><div class="info j">${I.info}<span>${c.erreur ? esc(c.erreur) : `Le compte ${esc(c.compte)} ne gère pas ${esc(o.nom)}. Seuls ses responsables peuvent y créer un événement.`}</span></div>
        <button class="btn contour" type="button" data-action="deconnexion-equipe">Changer de compte</button></div>`;
    return formulaire(c, o, org);
  }

  // ---------- « Créer un événement » (#creer) : point d'entrée général ----------
  // Visiteur : explication + connexion + demande d'espace. Responsable connecté : ses organisations,
  // chacune avec son bouton de création. Les droits restent vérifiés par la base à la création.
  // Demande d'espace (064) : l'équipe accepte ou refuse dans Odyris ; aucun compte n'est créé ici.
  const TYPES_DEMANDE = [['conference', 'Conférence, forum, webinaire'], ['formation', 'Atelier, formation'], ['fete', 'Fête, soirée, cérémonie'], ['sport', 'Course, sport'], ['hackathon', 'Hackathon, concours'], ['spectacle', 'Concert, spectacle'], ['autre', 'Autre']];
  function blocDemande(c) {
    if (c.demandeFaite) return `<div class="info">${I.ok}<span><b>Demande envoyée (${esc(c.demandeFaite.reference)}).</b> Notre équipe l'étudie. Si elle est acceptée, vous recevrez à l'adresse <b>${esc(c.demandeFaite.email)}</b> un lien personnel pour créer votre accès et publier votre premier événement.</span></div>`;
    if (!c.demande) return `<div class="carte pile" style="gap:6px"><b>Vous n'avez pas encore d'espace ?</b>
        <span class="note">Association, école, entreprise, club, groupe d'amis : demandez votre espace organisateur en une minute.</span>
        <button class="btn j" type="button" data-action="cre-demande">Ouvrir mon espace organisateur</button></div>`;
    // La page peut se redessiner pendant la saisie (données reçues en retard) : on reprend ce qui est déjà écrit, et le champ actif.
    const avant = document.querySelector('form[data-form="cre-demande"]');
    const v = avant ? Object.fromEntries(new FormData(avant)) : { email: c.compte || '' };
    const err = avant ? avant.querySelector('.erreur').textContent : '';
    const actif = avant && avant.contains(document.activeElement) ? document.activeElement.name : '';
    if (actif) setTimeout(() => { const f = document.querySelector('form[data-form="cre-demande"]'); if (f && f[actif] && !f.contains(document.activeElement)) f[actif].focus({ preventScroll: true }); }, 0);
    const val = (k) => `value="${esc(v[k] || '')}"`;
    return `<form data-form="cre-demande" class="carte pile" style="gap:10px" novalidate>
        <b>Ouvrir mon espace organisateur</b>
        <label class="champ">Votre nom<input name="nom" required maxlength="120" autocomplete="name" ${val('nom')}></label>
        <label class="champ">Organisation <small>association, école, entreprise, groupe…</small><input name="organisation" required maxlength="140" autocomplete="organization" ${val('organisation')}></label>
        <label class="champ">E-mail<input name="email" type="email" required maxlength="254" autocomplete="email" inputmode="email" ${val('email')}></label>
        <label class="champ">Type d'événement<select name="type_evenement" required><option value="">Choisir</option>${TYPES_DEMANDE.map(([k, t]) => `<option value="${k}"${v.type_evenement === k ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <p class="erreur" role="alert">${esc(err)}</p>
        <button class="btn j" type="submit">Envoyer ma demande</button>
        <span class="note">Ces informations servent seulement à étudier votre demande et à vous répondre. Vérifiez bien l'adresse e-mail : l'accès lui sera réservé.</span>
      </form>`;
  }

  function vueChoix() {
    const c = etat('__choix');
    const tete = entete('Créer un événement', 'accueil');
    if (c.compte === undefined) { charger(c); return `${tete}<p class="vide">Chargement…</p>`; }
    const intro = `<div class="carte pile" style="gap:6px"><b>Publiez votre événement sur Odyssée Event-Connect</b>
        <span class="note">Webinaire, conférence, atelier, forum, soirée… La page de l'événement est publiée tout de suite, avec les inscriptions, les billets QR et le pointage à l'entrée.</span></div>`;
    const demande = blocDemande(c);
    if (!c.compte) {
      return `${tete}<div class="pad pile">${intro}
        <form data-form="cre-connexion" class="carte" novalidate>
          <b>Vous êtes responsable d'une organisation ? Connectez-vous</b>
          <label class="champ">E-mail<input name="email" type="email" required autocomplete="username"></label>
          <label class="champ">Mot de passe<input name="mdp" type="password" required autocomplete="current-password"></label>
          <p class="erreur" role="alert">${c.erreur ? esc(c.erreur) : ''}</p>
          <button class="btn" type="submit">Se connecter</button>
        </form>
        ${D.mode !== 'demo' ? '<a class="lien-equipe" href="#motdepasse-oubli">Mot de passe oublié ?</a>' : ''}
        ${demande}</div>`;
    }
    const orgs = c.orgs || [];
    return `${tete}<div class="pad pile">${intro}
      ${c.erreur ? `<div class="info j">${I.info}<span>${esc(c.erreur)}</span></div>` : ''}
      ${orgs.length ? `<b style="margin-top:4px">Pour quelle organisation ?</b>${orgs.map((o) => `<a class="carte lien-carte" href="#organisation/${encodeURIComponent(o.slug)}/creer">
          <span class="pile" style="gap:2px"><b>${esc(o.nom)}</b><span class="note">Créer un événement</span></span><span style="color:var(--vert)">${I.plus}</span></a>`).join('')}`
        : `<div class="info j">${I.info}<span>Le compte ${esc(c.compte)} n'est responsable d'aucune organisation pour le moment.</span></div>${demande}`}
      <button class="btn contour" type="button" data-action="deconnexion-equipe">Changer de compte</button></div>`;
  }

  function vue() {
    const p = S.orgPage || { slug: 'odyssee' };
    if (p.mode === 'choix') return vueChoix();
    return p.mode === 'creer' ? vueCreer(p.slug) : vueOrganisation(p.slug);
  }

  // ---------- Actions ----------
  function clic(a, b) {
    switch (a) {
      case 'cre-copier': {
        const url = b.dataset.url;
        (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast('Lien copié'), () => toast(url));
        return true;
      }
      case 'cre-demande': if (S.cre) { S.cre.demande = true; rendre(false); setTimeout(() => { const f = document.querySelector('form[data-form="cre-demande"]'); if (f) { f.scrollIntoView({ block: 'start' }); f.nom.focus({ preventScroll: true }); } }, 60); } return true;
      case 'cre-nouveau': if (S.cre) { S.cre.fait = null; S.cre.format = 'en_ligne'; S.cre.type = 'webinaire'; } rendre(true); return true;
      default: return false;
    }
  }
  function change(t) {
    if (t.dataset.actionChange === 'cre-format') {
      const f = t.form; const enLigne = t.value === 'en_ligne'; if (S.cre) S.cre.format = t.value;
      f.querySelector('.cre-en-ligne').hidden = !enLigne; f.querySelector('.cre-presentiel').hidden = enLigne; return true;
    }
    if (t.dataset.actionChange === 'cre-type') {
      // Webinaire ⇒ toujours en ligne (« Sur place » désactivé) ; les autres types : au choix.
      const f = t.form; const web = t.value === 'webinaire'; if (S.cre) S.cre.type = t.value;
      const surPlace = f.querySelector('input[name=format][value=presentiel]'); surPlace.disabled = web;
      f.querySelector('.cre-note-webinaire').hidden = !web;
      const r = f.querySelector(`input[name=format][value=${web ? 'en_ligne' : 'presentiel'}]`);
      if (r && !r.checked) { r.checked = true; change(r); }
      return true;
    }
    return false;
  }

  async function soumettre(type, f, v, echec) {
    if (type === 'cre-demande') {
      const c = S.cre; if (!c) return true;
      const d = { nom: String(v.nom || '').trim(), organisation: String(v.organisation || '').trim(), email: String(v.email || '').trim().toLowerCase(), type_evenement: v.type_evenement };
      if (!d.nom) return echec('Indiquez votre nom.'), true;
      if (d.organisation.length < 2) return echec('Indiquez le nom de votre organisation.'), true;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return echec("L'adresse e-mail n'est pas valide."), true;
      if (!d.type_evenement) return echec("Choisissez le type d'événement."), true;
      const r = await D.demanderEspace(d); c.demandeFaite = { reference: r.reference, email: d.email }; c.demande = false; rendre(true); return true;
    }
    if (type === 'cre-connexion') {
      const c = S.cre; if (!c) return true;
      await D.connexionCompte(v.email, v.mdp);
      c.compte = undefined; c.erreur = null; rendre(false); return true;
    }
    if (type === 'cre-evenement') {
      const c = S.cre; if (!c) return true;
      const enLigne = v.type === 'webinaire' || v.format !== 'presentiel';
      if (!String(v.titre || '').trim()) return echec('Indiquez le titre.'), true;
      if (!v.date_debut) return echec('Indiquez la date.'), true;
      if (enLigne && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(String(v.lien_visio || '').trim())) return echec('Collez le lien Zoom, Google Meet ou Teams (il commence par https://).'), true;
      if (!enLigne && !String(v.lieu || '').trim()) return echec('Indiquez le lieu.'), true;
      const dt = dateTexte(v.date_debut, v.heure_debut);
      const desc = String(v.description || '').trim();
      const r = await D.orgCreerEvenement(f.dataset.org, {
        type: v.type, titre: String(v.titre).trim(), date_debut: v.date_debut, heure_debut: v.heure_debut || null, date_texte: dt,
        description: desc || null, resume: desc ? desc.split('\n')[0].slice(0, 300) : null,
        en_ligne: enLigne, lien_visio: enLigne ? String(v.lien_visio).trim() : null,
        lieu: enLigne ? null : v.lieu, ville: enLigne ? null : v.ville, places: v.places || null });
      c.fait = { slug: r.slug, titre: String(v.titre).trim(), date_texte: dt, en_ligne: enLigne };
      S.evs = null; chargerEtat(); rendre(true);
      return true;
    }
    return false;
  }

  return { vue, clic, change, soumettre, dateTexte };
};
