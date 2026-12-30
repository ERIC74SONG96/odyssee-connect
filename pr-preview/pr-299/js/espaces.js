/*
 * Odyssée Event-Connect · espaces des organisations (« application dans l'application »)
 *
 * Un espace = un événement d'une organisation (L'Odyssée, un club, une école…)
 * qui regroupe plusieurs activités : webinaire, hackathon, course, atelier…
 * Il s'ouvre par #event/<slug> et prend les couleurs de l'organisateur.
 *
 * Ce fichier est séparé d'app.js (découpage progressif décidé avec ChatGPT et
 * Gemini) : app.js lui passe ses outils et ne fait que le brancher.
 */
window.ODC_ESPACES = function (x) {
  // Liens venus de l'organisateur : https: seulement (défense en profondeur, la base l'exige aussi).
  const lienSurE = (u) => {
    const t = String(u == null ? '' : u).trim();
    try { const url = new URL(t); if (url.protocol === 'https:' && url.hostname && !url.username && !url.password && !/\s/.test(t)) return t; } catch (e) { /* invalide */ }
    return '#';
  };
  const { S, D, esc, entete, I, rendre, lienOnglet, passQR } = x;

  const TYPES = {
    webinaire: ['Webinaire', '#6d4bc7'], hackathon: ['Hackathon', '#0b7a4b'], course: ['Course', '#e07b1a'],
    atelier: ['Atelier', '#0f8c8c'], conference: ['Conférence', '#1d4f80'], concours: ['Concours', '#b8860b'],
    billetterie: ['Billetterie', '#c62828'], autre: ['Activité', '#4a5a50']
  };
  const dateAct = (a) => {
    if (a.date_texte) return a.date_texte;
    if (!a.debut) return 'Date à confirmer';
    try { return new Date(a.debut).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; }
  };
  const restantes = (a) => (a.places ? Math.max(0, a.places - (a.inscrits || 0)) : null);

  // Inscriptions faites dans un espace : gardées sur l'appareil (référence + activité), pour « Mon pass ».
  const cleFaits = (slug) => 'odc_esp_' + slug;
  function lireFaits(slug) { try { const v = JSON.parse(localStorage.getItem(cleFaits(slug)) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
  function ecrireFaits(slug, v) { try { localStorage.setItem(cleFaits(slug), JSON.stringify(v)); } catch (e) { /* stockage indisponible */ } }

  async function charger(slug) {
    if (S.espaceCharge === slug) return;
    S.espaceCharge = slug; S.espace = null; S.espErreur = null; S.espAct = null; S.espFait = lireFaits(slug);
    try {
      S.espace = await D.espace(slug);
      if (!S.espace) S.espErreur = 'Cet espace n\'est pas (ou plus) disponible.';
    } catch (e) { S.espErreur = e.utilisateur ? e.message : 'Connexion impossible. Vérifiez votre réseau et réessayez.'; S.espaceCharge = null; }
    if (location.hash.indexOf('#event/' + encodeURIComponent(slug)) === 0) rendre(false);
  }

  function formulaire(a, esp) {
    return `<form data-form="esp-participation" data-activite="${esc(a.id)}" class="pile" style="gap:10px;margin-top:10px" novalidate>
      <div class="grille2"><label class="champ">Prénom<input name="prenom" required maxlength="80" autocomplete="given-name" value="${esc((S.profil && S.profil.prenom) || '')}"></label>
      <label class="champ">Nom<input name="nom" required maxlength="80" autocomplete="family-name" value="${esc((S.profil && S.profil.nom) || '')}"></label></div>
      <label class="champ">Téléphone / WhatsApp<input name="telephone" required type="tel" inputmode="tel" maxlength="20" autocomplete="tel" value="${esc((S.profil && S.profil.telephone) || '')}"></label>
      <label class="champ">E-mail<input name="email" required type="email" inputmode="email" maxlength="120" autocomplete="email"></label>
      <label class="case"><input type="checkbox" name="consentement" required> <span>J'accepte que mes coordonnées soient transmises à <b>${esc(esp.organisation.nom)}</b> pour organiser cette activité. Ces données sont traitées conformément au RGPD et aux lois de protection des données du pays où je me trouve ; je peux demander leur consultation ou leur suppression à contact@odyssee-env.org. <a href="#confidentialite" target="_blank" rel="noopener">Confidentialité</a> · <a href="#conditions" target="_blank" rel="noopener">conditions</a>.</span></label>
      <p class="erreur" role="alert"></p>
      <button class="btn" type="submit">Confirmer mon inscription</button>
    </form>`;
  }

  function carteActivite(a, esp) {
    const [lib, coul] = TYPES[a.type] || TYPES.autre;
    const reste = restantes(a);
    const complet = reste === 0;
    const fait = S.espFait[a.id];
    let action = '';
    if (fait) action = `<div class="info">${I.ok}<span>Inscription enregistrée. Référence : <b>${esc(fait)}</b>${a.en_ligne ? '. Le lien de connexion vous sera communiqué par l\'organisateur.' : ''}</span></div>`;
    else if (a.mode_inscription === 'course') action = `<a class="btn j" href="#course">S'inscrire ${I.fleche}</a>`;
    else if (a.mode_inscription === 'externe' && a.lien_inscription) action = `<a class="btn contour" href="${esc(lienSurE(a.lien_inscription))}" rel="noopener" target="_blank">S'inscrire sur le site de l'organisateur ${I.fleche}</a>`;
    else if (a.mode_inscription === 'participation') {
      action = complet ? '<p class="note" style="margin:0">Complet</p>'
        : (S.espAct === a.id ? formulaire(a, esp) : `<button class="btn" type="button" data-action="esp-inscrire" data-id="${esc(a.id)}">S'inscrire</button>`);
    }
    return `<article class="carte pile esp-act" style="gap:8px;border-left:5px solid ${coul}">
      <span style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <span class="esp-badge" style="background:${coul}">${esc(lib)}</span>
        ${a.gratuit ? '<span class="esp-badge clair">Gratuit</span>' : ''}
        ${a.en_ligne ? '<span class="esp-badge clair">En ligne</span>' : ''}
      </span>
      <b style="font-size:17px">${esc(a.titre)}</b>
      ${a.resume ? `<span>${esc(a.resume)}</span>` : ''}
      <span class="note" style="display:flex;gap:6px;align-items:center">${I.cal}${esc(dateAct(a))}</span>
      ${!a.en_ligne && a.lieu ? `<span class="note" style="display:flex;gap:6px;align-items:center">${I.lieu}${esc(a.lieu)}</span>` : ''}
      ${reste !== null && !complet ? `<span class="note">${reste} place${reste > 1 ? 's' : ''} restante${reste > 1 ? 's' : ''}</span>` : ''}
      ${action}
    </article>`;
  }

  function vue() {
    const ev = S.evContext;
    const slug = ev && ev.slug;
    if (slug && S.espaceCharge !== slug) charger(slug);
    const esp = S.espace;
    if (!esp) {
      return `${entete(ev ? ev.titre : 'Espace', 'accueil')}
        <div class="pad">${S.espErreur ? `<p class="vide">${esc(S.espErreur)}</p><button class="btn contour" type="button" data-action="esp-recharger">Réessayer</button>` : '<p class="vide">Chargement…</p>'}</div>`;
    }
    const acts = esp.activites || [];
    const lieu = [esp.lieu, esp.ville].filter(Boolean).join(', ');
    const onglet = S.evOnglet || 'accueil';
    const quand = esp.date_texte || (esp.date_debut ? new Date(esp.date_debut).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
    const evl = { slug: esp.slug };
    const accueilRetour = lienOnglet(evl).slice(1);
    const org = esp.organisation;
    const apropos = `<div class="carte pile" style="gap:8px">${esp.resume ? `<b>${esc(esp.resume)}</b>` : ''}${esp.description ? `<p style="margin:0;white-space:pre-line">${esc(esp.description)}</p>` : ''}
          <p class="note" style="margin:0">Organisé par ${esc(org.nom)}${org.site_web ? ` · <a href="${esc(lienSurE(org.site_web))}" rel="noopener" target="_blank">site web</a>` : ''}</p></div>`;
    const pied = '<p class="note" style="text-align:center;margin:6px 0 0">Espace propulsé par Odyssée Event-Connect</p>';
    if (onglet === 'programme') {
      return `${entete('Programme', accueilRetour, esp.titre)}
        <div class="pad pile">${acts.length ? acts.map((a) => carteActivite(a, esp)).join('') : '<p class="vide">Le programme sera publié bientôt.</p>'}${pied}</div>`;
    }
    if (onglet === 'communaute') {
      return `${entete('Communauté', accueilRetour, esp.titre)}
        <div class="pad pile">
          <div class="carte pile" style="gap:10px"><b>Faire grandir la communauté</b>
            <span class="note">Invitez vos amis, collègues ou camarades à rejoindre ${esc(esp.titre)}.</span>
            <button class="btn" type="button" data-action="partager-ev">${I.partage} Partager l'événement</button>
            ${org.site_web ? `<a class="btn contour" href="${esc(lienSurE(org.site_web))}" rel="noopener" target="_blank">Site de ${esc(org.nom)} ${I.fleche}</a>` : ''}
          </div>
          <div class="carte pile" style="gap:6px"><b>Organisé par</b><span>${esc(org.nom)}</span></div>
          <a class="lien-equipe" href="${lienOnglet(evl, 'organisateur')}">Espace organisateur</a>
          ${pied}
        </div>`;
    }
    if (onglet === 'pass') {
      const faits = acts.filter((a) => S.espFait[a.id]);
      return `${entete('Mon pass', accueilRetour, esp.titre)}
        <div class="pad pile">
          ${faits.length ? faits.map((a) => passQR(S.espFait[a.id], a.titre)).join('')
            : `<p class="vide">Pas encore d'inscription à cet événement sur cet appareil.</p><a class="btn" href="${lienOnglet(evl, 'programme')}">Voir le programme et s'inscrire</a>`}
          ${pied}
        </div>`;
    }
    return `${entete(esp.titre, 'accueil', org.nom)}
      <section class="esp-hero">
        ${(window.ODC_IMG_SURE || ((x) => x))(esp.logo_url || org.logo_url) ? `<img class="esp-logo" src="${esc((window.ODC_IMG_SURE || ((x) => x))(esp.logo_url || org.logo_url))}" alt="">` : ''}
        <span class="esp-org">${esc(org.nom)}</span>
        <h2>${esc(esp.titre)}</h2>
        ${esp.resume ? `<p>${esc(esp.resume)}</p>` : ''}
        <span class="esp-meta">${quand ? `<span>${I.cal}${esc(quand)}</span>` : ''}${lieu ? `<span>${I.lieu}${esc(lieu)}</span>` : ''}</span>
        <span class="esp-compte">${acts.length} activité${acts.length > 1 ? 's' : ''}</span>
      </section>
      <div class="pad pile">
        ${x.blocPrive ? x.blocPrive(esp.slug) : ''}
        ${apropos}
        <a class="btn" href="${lienOnglet(evl, 'programme')}">Voir le programme ${I.fleche}</a>
        ${pied}
      </div>`;
  }

  // Retourne true si l'action a été traitée ici.
  function clic(a, b) {
    if (a === 'esp-inscrire') { S.espAct = b.dataset.id; rendre(false); const f = document.querySelector('form[data-form="esp-participation"] input'); if (f) f.focus(); return true; }
    if (a === 'esp-recharger') { S.espaceCharge = null; rendre(false); return true; }
    return false;
  }

  async function soumettre(f, v) {
    const r = await D.creerParticipationActivite({ activite_id: f.dataset.activite, prenom: v.prenom, nom: v.nom, telephone: v.telephone,
      email: v.email, consentement: v.consentement === 'on' });
    S.espFait[f.dataset.activite] = r; S.espAct = null; ecrireFaits(S.espace.slug, S.espFait);
    // Rafraîchir le nombre de places sans perdre la page
    try { const e = await D.espace(S.espace.slug); if (e) S.espace = e; } catch (e) { /* on garde l'affichage */ }
    rendre(false);
  }

  return { vue, clic, soumettre, charger };
};
