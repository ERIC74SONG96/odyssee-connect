/*
 * Odyssée Event-Connect · rubriques communautaires : impact, communauté, ambassadeurs, projets,
 * partenariat, groupes locaux, partenaires, parcours du 10 KM, formations et quiz.
 * Rubriques propres à L'Odyssée de l'environnement, à déplacer dans sa page d'organisation après
 * le 31/12 (décision B). Séparé d'app.js le 29/12/2026 (découpage, étape 2).
 */
window.ODC_COMMUNAUTE = function (x) {
  const { C, D, I, S, V, attente, boutonInscription, chargerListe, dateFr, distance, entete, esc, etapes, lienSur, prenomActuel, segments } = x;
  const fmtKg = (kg) => (kg >= 1000 ? (Math.round(kg / 100) / 10).toLocaleString('fr-FR') + ' t' : Math.round(kg).toLocaleString('fr-FR') + ' kg');

  V.impact = () => {
    const m = S.impact;
    if (!m) { if (!S.impactCharge) { S.impactCharge = true; chargerListe('impact', D.impact); } return `${entete('Notre impact', 'actions')}${attente('impact')}`; }
    const nb = (v) => Number(v || 0).toLocaleString('fr-FR');
    const lignes = [
      [fmtKg(m.dechets_kg), 'de déchets collectés', I.feuille], [nb(m.arbres), 'arbres plantés', I.arbre],
      [nb(m.sensibilises), 'citoyens sensibilisés', I.groupe], [fmtKg(m.recycles_kg || 0), 'de déchets recyclés', I.recycle]
    ];
    const petits = [[m.actions, 'actions réalisées'], [m.participants, 'participants présents'], [m.benevoles, 'bénévoles mobilisés'], [m.ambassadeurs, 'ambassadeurs']];
    const rien = ![m.dechets_kg, m.recycles_kg, m.arbres, m.sensibilises, m.actions, m.participants].some((v) => Number(v) > 0);
    return `${entete('Notre impact', 'actions')}
      <div class="pad pile">
        ${rien ? `<div class="info">${I.info}<span>Les premiers chiffres seront publiés après les premières actions de terrain : ils sont saisis par l'équipe à partir des pesées et des comptages.</span></div><a class="btn" href="#actions">Voir les prochaines actions</a>` : `
        ${lignes.map(([v, t, ico]) => `<div class="imp-ligne"><span class="imp-ico">${ico}</span><span class="pile" style="gap:0"><b>${esc(v)}</b><span>${t}</span></span></div>`).join('')}
        <div class="imp-petits">${petits.map(([v, t]) => `<div><b>${esc(v)}</b><span>${t}</span></div>`).join('')}</div>`}
        ${rien ? '' : `<button class="btn clair" data-action="rapport">${S.rapport ? 'Masquer le rapport' : 'Voir le rapport complet'} ${I.fleche}</button>`}
        ${S.rapport ? `<div class="pile" id="rapport">
          <div class="info">${I.bouclier}<span>Chaque chiffre est saisi par l'équipe après une action, à partir des pesées et des comptages sur le terrain. Aucune estimation.</span></div>
          ${m.bilans && m.bilans.length ? m.bilans.map((b) => `<div class="carte pile" style="gap:4px"><b>${esc(b.titre)}</b><span class="note">${esc(b.date ? (String(b.date).length === 10 ? dateFr(b.date) : b.date) : '')}${b.ville ? ' · ' + esc(b.ville) : ''}</span>
            <span class="note">${[b.dechets_kg > 0 ? fmtKg(b.dechets_kg) + ' collectés' : '', b.recycles_kg > 0 ? fmtKg(b.recycles_kg) + ' recyclés' : '', b.arbres > 0 ? b.arbres + ' arbres' : '', b.sensibilises > 0 ? b.sensibilises + ' personnes sensibilisées' : ''].filter(Boolean).map(esc).join(' · ')}</span>
            ${b.bilan ? `<p style="margin:0;white-space:pre-line">${esc(b.bilan)}</p>` : ''}</div>`).join('') : '<p class="vide">Les premiers bilans apparaîtront après les premières actions.</p>'}
        </div>` : ''}
        <svg class="foret" viewBox="0 0 390 90" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path d="M0 70 C90 50 200 56 280 62 C330 66 360 58 390 54 L390 90 L0 90 Z" fill="#5aa83f"/><g fill="#2f7a46"><path d="M60 64c-16 0-20-18-6-22 0-12 22-12 24 0 14 4 10 22-6 22z"/><rect x="64" y="60" width="4" height="14"/><path d="M300 60c-6-18 4-34 10-40 6 6 16 22 10 40z"/><rect x="308" y="56" width="4" height="12"/><path d="M150 66c-10 0-12-12-4-14 0-8 14-8 16 0 8 2 6 14-4 14z"/></g></svg>
      </div>`;
  };

  V.communaute = () => `${entete('Communauté', 'accueil')}
    <div class="pad pile">
      <p style="margin:0;color:var(--doux)">Rejoignez celles et ceux qui agissent pour l'environnement, à Yaoundé, Douala, Bruxelles et ailleurs.</p>
      ${[['fil', "Fil d'actualité", 'Les photos des membres : collectes, plantations, événements', I.appareil],
         ['carte', 'Carte', 'Les événements, actions et points de collecte autour de vous', I.carteIco],
         ['ambassadeurs', 'Ambassadeurs Odyssée', 'Représenter Odyssée dans votre ville ou votre école', I.groupe],
         ['benevoles', 'Bénévolat', 'Aider lors des événements et des actions', I.coeur],
         ['groupes', 'Groupes locaux', 'Échanger avec les membres près de chez vous', I.lieu],
         ['projet', 'Proposer un projet', 'Une idée d’action ? Présentez-la à l’équipe', I.feuille],
         ['partenariat', 'Devenir partenaire', 'Entreprises et institutions : soutenir Odyssée', I.poignee]]
        .map(([h, t, d, ico]) => `<a class="carte module-ligne" href="#${h}"><span class="vignette v-ev">${ico}</span><span class="pile" style="gap:2px;flex:1"><b>${t}</b><span class="note">${d}</span></span><span aria-hidden="true" style="color:var(--vert);font-size:22px">›</span></a>`).join('')}
    </div>`;

  function formCandidature(type) {
    const champs = {
      ambassadeur: `<div class="grille2"><label class="champ">Prénom<input name="prenom" required maxlength="80"></label><label class="champ">Nom<input name="nom" required maxlength="80"></label></div>
        <label class="champ">Ville ou école<input name="ville" required maxlength="80"></label>
        <label class="champ">Pourquoi voulez-vous devenir ambassadeur ?<textarea name="message" required maxlength="3000" rows="4"></textarea></label>`,
      projet: `<div class="grille2"><label class="champ">Prénom<input name="prenom" required maxlength="80"></label><label class="champ">Nom<input name="nom" required maxlength="80"></label></div>
        <label class="champ">Titre du projet<input name="titre" required maxlength="140"></label>
        <label class="champ">Ville<input name="ville" maxlength="80"></label>
        <label class="champ">Décrivez votre projet : objectif, lieu, besoins<textarea name="message" required maxlength="3000" rows="6"></textarea></label>`,
      partenaire: `<label class="champ">Entreprise ou institution<input name="organisation" required maxlength="120"></label>
        <div class="grille2"><label class="champ">Nom du contact<input name="nom" required maxlength="80"></label><label class="champ">Fonction <small>facultatif</small><input name="titre" maxlength="140"></label></div>
        <label class="champ">Votre intérêt : sponsoring, mécénat, dons en nature, appel à projets…<textarea name="message" required maxlength="3000" rows="5"></textarea></label>`
    }[type];
    return `<form data-form="candidature" data-type="${type}" class="pile" novalidate>
      ${champs}
      <label class="champ">Téléphone<input name="telephone" required type="tel" inputmode="tel" maxlength="20" value="${esc(S.moi ? S.moi.telephone : '')}"></label>
      <label class="champ">E-mail <small>${type === 'partenaire' ? '' : 'facultatif'}</small><input name="email" type="email" maxlength="120" ${type === 'partenaire' ? 'required' : ''}></label>
      <label class="case"><input type="checkbox" name="consentement" required> <span>J'accepte que L'Odyssée de l'environnement garde ces informations pour traiter ma demande, conformément au RGPD et aux lois de protection des données du pays où je me trouve. Je peux demander à tout moment leur consultation ou leur suppression à contact@odyssee-env.org. <a href="#confidentialite" target="_blank" rel="noopener">Confidentialité</a> · <a href="#conditions" target="_blank" rel="noopener">conditions</a>.</span></label>
      <p class="erreur" role="alert"></p>
      <button class="btn" type="submit">Envoyer</button>
    </form>`;
  }
  const merciCandidature = (t) => `<div class="info">${I.ok}<span>Demande envoyée, référence <span class="ref">${esc(S.candFaite.reference)}</span>. ${t}</span></div><a class="btn" href="#communaute">Retour à la communauté</a>`;

  V.ambassadeurs = () => `${entete('Ambassadeurs Odyssée', 'communaute')}
    <div class="pad pile">${S.candFaite && S.candFaite.type === 'ambassadeur' ? merciCandidature("L'équipe vous rappelle pour un premier échange.") : `
      <p style="margin:0">Un ambassadeur fait vivre Odyssée près de chez lui : il relaie les actions, mobilise son quartier ou son école et organise des activités avec l'équipe.</p>
      ${formCandidature('ambassadeur')}`}</div>`;

  V.projet = () => `${entete('Proposer un projet', 'communaute')}
    <div class="pad pile">${S.candFaite && S.candFaite.type === 'projet' ? merciCandidature("L'équipe étudie chaque proposition et vous répond.") : `
      <p style="margin:0">Collecte, reboisement, atelier dans une école, idée innovante… Présentez votre projet : les plus solides peuvent être accompagnés par Odyssée.</p>
      ${formCandidature('projet')}`}</div>`;

  V.partenariat = () => `${entete('Devenir partenaire', 'communaute')}
    <div class="pad pile">${S.candFaite && S.candFaite.type === 'partenaire' ? merciCandidature("L'équipe vous envoie le dossier de partenariat.") : `
      <p style="margin:0">Soutenez les événements et les actions environnementales de L'Odyssée de l'environnement, en Belgique, au Cameroun et ailleurs — Brussels Green Hackathon, Green Hackathons, 10 KM, actions de terrain : sponsoring, mécénat, dons en nature, prêt de salle ou de matériel, appel à projets.</p>
      <a class="carte lien-carte" href="${esc(C.siteUrl)}#partenaires" rel="noopener"><b>Voir les offres de partenariat</b><span>Ouvrir</span></a>
      ${formCandidature('partenaire')}`}</div>`;

  V.groupes = () => {
    if (!S.groupes && !S.groupesCharge) { S.groupesCharge = true; chargerListe('groupes', D.groupes); }
    const l = S.groupes || [];
    return `${entete('Groupes locaux', 'communaute')}
      <div class="pad pile">
        ${!S.groupes ? attente('groupes') : l.length ? l.map((g) => `<div class="carte pile" style="gap:6px"><span class="note">${esc(g.ville)}</span><b>${esc(g.nom)}</b>${g.description ? `<span class="note">${esc(g.description)}</span>` : ''}${g.lien ? `<a class="btn petit" href="${esc(lienSur(g.lien))}" rel="noopener" style="align-self:flex-start">Rejoindre le groupe</a>` : ''}</div>`).join('')
          : `<p class="vide">Les groupes locaux seront annoncés ici.</p><a class="btn contour" href="#ambassadeurs">Devenir ambassadeur et lancer un groupe</a>`}
        <div class="info">${I.info}<span>Les groupes locaux rassemblent les personnes d'une même ville autour des actions de L'Odyssée. Pour en lancer un, devenez ambassadeur : nous vous accompagnons.</span></div>
      </div>`;
  };

  V.partenaires = () => `${entete('Partenaires et financement', 'accueil')}
    <div class="pad pile">
      <div class="info">${I.poignee}<span>Les partenaires d'Odyssée seront présentés ici dès la signature des conventions.</span></div>
      ${[['partenariat', 'Sponsoring et mécénat', 'Soutenir les événements et les actions de L’Odyssée'],
         ['benevoles', 'Bénévolat', 'Donner de son temps lors des événements et des actions'],
         ['projet', 'Appel à projets', 'Proposer une action à financer ou accompagner']]
        .map(([h, t, d]) => `<a class="carte lien-carte" href="#${h}"><span class="pile" style="gap:2px"><b>${t}</b><span class="note">${d}</span></span><span>Voir</span></a>`).join('')}
    </div>`;

  V.parcours = () => {
    const pc = C.parcours || {};
    const d = distance(S.choix.distance);
    const infos = pc[d.id] || {};
    const trace = (window.ODC_TRACES || {})[d.id];
    return `${entete('Parcours', 'course', C.evenement.nom)}
      <div class="pad pile">
        <div class="onglets-dist">${C.distances.map((x) => `<button type="button" data-action="distance" data-id="${x.id}" aria-pressed="${x.id === d.id}" class="od-${x.couleur}">${esc(x.km.toUpperCase())}</button>`).join('')}</div>
        ${trace ? planTrace(trace) : infos.image ? `<img src="${esc(infos.image)}" alt="Carte du parcours ${esc(d.km)}" style="border-radius:16px;width:100%">` : `
        <div class="carte-parcours">
          <svg viewBox="0 0 360 230" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <rect width="360" height="230" fill="#dfe8d8"/>
            <g fill="#c9dcbd"><path d="M0 0h120v70H0z"/><path d="M210 140h150v90H210z"/><path d="M40 150h90v80H40z"/></g>
            <g fill="#b7d3a8"><circle cx="300" cy="50" r="38"/><circle cx="70" cy="110" r="26"/></g>
            <g stroke="#ffffff" stroke-width="7" fill="none" stroke-linecap="round"><path d="M0 120 C80 110 140 130 220 112 S330 90 360 96"/><path d="M150 0 C160 70 140 140 170 230"/><path d="M260 0 C250 60 280 120 250 230"/></g>
            <g stroke="#f3f6f1" stroke-width="3" fill="none"><path d="M0 40 L360 60"/><path d="M0 190 L360 170"/><path d="M60 0 L90 230"/><path d="M320 0 L300 230"/></g>
          </svg>
          <div class="cp-voile"><span>${I.lieu}</span><b>Tracé du ${esc(d.km)} en préparation</b><small>Il sera affiché ici après validation par les autorités de Yaoundé.</small></div>
          <div class="cp-legende"><span><i class="l-arrivee"></i>Départ</span><span><i class="l-croix"></i>Arrivée</span><span><i class="l-eau"></i>Ravitaillement</span><span><i class="l-croix"></i>Poste médical</span></div>
        </div>`}
        <div class="cp-stats">
          <div>${I.lieu}<b>${esc(d.km)}</b><span>Distance</span></div>
          <div>${I.graphe}<b>${esc(infos.denivele || '—')}</b><span>Dénivelé</span></div>
          <div>${I.cal}<b>Yaoundé</b><span>Ville</span></div>
        </div>
        ${trace ? `
        <div class="info j">${I.info}<span><b>${esc(trace.statut)}.</b> Longueur calculée : ${(trace.longueur_m / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} km sur les rues, calculée avec OSRM et OpenStreetMap. La distance officielle sera fixée par un mesureur agréé, et le tracé par les autorités de Yaoundé.</span></div>
        <h2 class="titre" style="margin:6px 0 0">Itinéraire</h2>
        <ol class="etapes-tr">${trace.etapes.map((e, i) => `<li class="${i === 0 ? 'dep' : i === trace.etapes.length - 1 ? 'arr' : ''}"><span class="km-tr">${e.km.toLocaleString('fr-FR')} km</span><span class="pile" style="gap:1px"><b>${esc(e.nom)}</b><span class="note">${esc(e.par)}</span></span></li>`).join('')}</ol>
        <p class="note">${!trace.ravitaillements.length ? 'Pas de ravitaillement sur le parcours : eau au départ et au village d’arrivée.' : trace.ravitaillements.length > 1 ? `Ravitaillements prévus aux km ${trace.ravitaillements.join(', ')} (emplacements indicatifs).` : `Ravitaillement prévu au km ${trace.ravitaillements[0]} (emplacement indicatif).`}</p>
        <a class="btn contour" href="#suivi">${I.lieu} Carte et suivi des coureurs</a>
        <a class="btn contour" href="parcours/parcours-${esc(d.id)}km.gpx" download>Télécharger le tracé (GPX)</a>` : `
        <button class="btn vert-fonce" ${infos.detail ? `data-action="lien" data-url="${esc(infos.detail)}"` : 'disabled'}>Voir le détail du parcours</button>`}
        ${boutonInscription(d, 'j')}
      </div>`;
  };

  // Dessin du tracé à partir des vraies coordonnées (sans fond de carte)
  function projeter(coords, W, H, marge) {
    let la0 = 90, la1 = -90, lo0 = 180, lo1 = -180;
    for (const [la, lo] of coords) { la0 = Math.min(la0, la); la1 = Math.max(la1, la); lo0 = Math.min(lo0, lo); lo1 = Math.max(lo1, lo); }
    const kx = Math.cos(((la0 + la1) / 2) * Math.PI / 180);
    const e = Math.min((W - 2 * marge) / ((lo1 - lo0) * kx), (H - 2 * marge) / (la1 - la0));
    const ox = (W - (lo1 - lo0) * kx * e) / 2, oy = (H - (la1 - la0) * e) / 2;
    return ([la, lo]) => [ox + (lo - lo0) * kx * e, H - oy - (la - la0) * e];
  }
  function planTrace(t) {
    const W = 360, H = 300; const xy = projeter(t.coords, W, H, 26);
    const d = t.coords.map((p, i) => { const [x, y] = xy(p); return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; }).join(' ');
    const [dx, dy] = xy(t.coords[0]); const [ax, ay] = xy(t.coords[t.coords.length - 1]);
    const bornes = Object.entries(t.km).map(([k, p]) => { const [x, y] = xy(p); const r = t.ravitaillements.includes(+k);
      return r ? `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="9" fill="#1d5f99" stroke="#fff" stroke-width="2"/><text y="3.5" text-anchor="middle" font-size="9" font-weight="800" fill="#fff">${k}</text></g>`
        : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" fill="#0b4d2c"/>`; }).join('');
    return `<div class="carte-parcours trace-reel" style="height:auto">
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Tracé proposé du ${esc(t.id)} km, de ${esc(t.depart)} à ${esc(t.arrivee)}" style="position:static;display:block">
        <rect width="${W}" height="${H}" fill="#eef3ea"/>
        <path d="${d}" fill="none" stroke="#fff" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/>
        <path d="${d}" fill="none" stroke="#f7c51e" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>
        <path d="${d}" fill="none" stroke="#0b4d2c" stroke-width="1.4" stroke-dasharray="5 5"/>
        ${bornes}
        <g transform="translate(${dx.toFixed(1)} ${dy.toFixed(1)})"><circle r="11" fill="#0b4d2c" stroke="#fff" stroke-width="2.5"/><text y="4" text-anchor="middle" font-size="10" font-weight="800" fill="#fff">${t.boucle ? 'D/A' : 'D'}</text></g>
        ${t.boucle ? '' : `<g transform="translate(${ax.toFixed(1)} ${ay.toFixed(1)})"><circle r="11" fill="#c62828" stroke="#fff" stroke-width="2.5"/><text y="4" text-anchor="middle" font-size="10" font-weight="800" fill="#fff">A</text></g>`}
        <text x="10" y="${H - 10}" font-size="9" fill="#5b6b5f">Données © contributeurs OpenStreetMap</text>
        <g transform="translate(${W - 30} 30)"><path d="M0 -14 L6 4 L0 0 L-6 4Z" fill="#0b4d2c"/><text y="16" text-anchor="middle" font-size="9" font-weight="700" fill="#0b4d2c">N</text></g>
      </svg>
      <div class="cp-legende" style="position:static">${t.boucle ? `<span><i style="background:#0b4d2c"></i>Départ et arrivée · ${esc(t.depart)}</span>` : `<span><i style="background:#0b4d2c"></i>Départ · ${esc(t.depart)}</span><span><i style="background:#c62828"></i>Arrivée · ${esc(t.arrivee)}</span>`}${t.ravitaillements.length ? '<span><i style="background:#1d5f99"></i>Ravitaillement</span>' : ''}</div>
    </div>`;
  }

  V.formations = () => {
    if (!S.contenus && !S.contenusCharge) { S.contenusCharge = true; chargerListe('contenus', D.contenus); }
    const l = (S.contenus || []).filter((c) => S.fmFiltre === 'tous' || c.type === S.fmFiltre);
    const lib = { guide: 'Guide', video: 'Vidéo', quiz: 'Quiz' };
    return `${entete('Formations et sensibilisation', 'accueil')}
      <div class="pad pile">
        <p style="margin:0;color:var(--doux)">Guides pratiques, vidéos et quiz pour agir au quotidien. Réussissez un quiz pour obtenir votre attestation.</p>
        ${segments('fmFiltre', [['tous', 'Tout'], ['guide', 'Guides'], ['video', 'Vidéos'], ['quiz', 'Quiz']])}
        ${!S.contenus ? attente('contenus') : l.length ? l.map((c) => `<button type="button" class="carte ev" data-action="ouvrir-contenu" data-id="${esc(c.id)}">
          <span class="vignette v-ev">${c.type === 'quiz' ? I.coupe : c.type === 'video' ? I.lecture : I.livre}</span>
          <span class="pile" style="gap:2px;flex:1;text-align:left"><span class="note">${lib[c.type]}${c.theme ? ' · ' + esc(c.theme) : ''}${S.quizFaits[c.id] ? ` · ${S.quizFaits[c.id].score}/${S.quizFaits[c.id].total}` : ''}</span><b>${esc(c.titre)}</b>${c.resume ? `<span class="note">${esc(c.resume)}</span>` : ''}</span>
          <span aria-hidden="true" style="color:var(--vert);font-size:22px">›</span></button>`).join('') : '<p class="vide">Les premiers contenus arrivent bientôt.</p>'}
      </div>`;
  };

  V.contenu = () => {
    const c = S.contenus && S.contenus.find((x) => x.id === S.contSel);
    if (!c) return `${entete('Formation', 'formations')}<p class="vide">Contenu introuvable.</p>`;
    if (c.type === 'guide') return `${entete('Guide', 'formations')}<div class="pad pile"><h2 style="margin:0;font-size:24px;line-height:1.2">${esc(c.titre)}</h2>${c.resume ? `<p class="note" style="margin:0">${esc(c.resume)}</p>` : ''}<div class="carte" style="white-space:pre-line;line-height:1.6">${esc(c.corps || '')}</div>${c.lien ? `<a class="btn contour" href="${esc(lienSur(c.lien))}" rel="noopener">En savoir plus</a>` : ''}</div>`;
    if (c.type === 'video') return `${entete('Vidéo', 'formations')}<div class="pad pile"><h2 style="margin:0;font-size:24px;line-height:1.2">${esc(c.titre)}</h2>${c.resume ? `<p style="margin:0">${esc(c.resume)}</p>` : ''}${c.corps ? `<div class="carte" style="white-space:pre-line">${esc(c.corps)}</div>` : ''}${c.lien ? `<a class="btn" href="${esc(lienSur(c.lien))}" rel="noopener">${I.lecture} Regarder la vidéo</a>` : ''}</div>`;
    // Quiz
    const Q = S.quiz && S.quiz.id === c.id ? S.quiz : (S.quiz = { id: c.id, i: 0, score: 0, rep: null, fini: false });
    const total = c.quiz.length;
    if (Q.fini) {
      const reussi = Q.score / total >= 0.7;
      return `${entete('Quiz', 'formations')}<div class="pad pile">
        <div class="carte pile" style="align-items:center;text-align:center;gap:6px"><span class="gros">${Q.score} / ${total}</span><b>${reussi ? 'Bravo, quiz réussi !' : 'Encore un effort'}</b><span class="note">${reussi ? 'Vous obtenez votre attestation.' : 'Il faut 70 % de bonnes réponses pour l’attestation.'}</span></div>
        ${reussi ? `<div class="attestation" id="attestation">
          <div class="bandes"><i style="background:var(--vert)"></i><i style="background:var(--rouge)"></i><i style="background:var(--jaune)"></i></div>
          <div class="pile" style="align-items:center;text-align:center;gap:6px;padding:18px">${I.logo}<span class="note" style="text-transform:uppercase;letter-spacing:.06em;font-weight:800;color:var(--vert)">Attestation de réussite</span>
          <b style="font-size:22px" data-nom-attestation>${esc(S.nomAttestation || prenomActuel() || 'Votre nom')}</b><span>a réussi le quiz</span><b>${esc(c.titre)}</b><span class="note">Score ${Q.score}/${total} · ${dateFr(new Date())}</span>
          <span class="note">L'Odyssée de l'environnement</span></div></div>` : ''}
        ${reussi ? `<label class="champ">Nom à inscrire sur l'attestation<input name="nom_attestation" maxlength="80" value="${esc(S.nomAttestation || prenomActuel() || '')}"></label>
        <p class="note" style="margin:0">Faites une capture d'écran pour garder votre attestation.</p>` : ''}
        <button class="btn" data-action="quiz-recommencer">Recommencer</button><a class="btn contour" href="#formations">Autres formations</a></div>`;
    }
    const q = c.quiz[Q.i];
    return `${entete('Quiz', 'formations', c.titre)}
      <div class="pad pile">
        <div class="jauge" aria-hidden="true"><i style="width:${Math.round((Q.i / total) * 100)}%"></i></div>
        <span class="note">Question ${Q.i + 1} sur ${total}</span>
        <h2 style="margin:0;font-size:20px;line-height:1.3">${esc(q.q)}</h2>
        <div class="pile">${q.choix.map((t, k) => {
          const etat = Q.rep == null || !Q.corr ? '' : k === Q.corr.bonne ? 'bonne' : k === Q.rep ? 'fausse' : '';
          return `<button type="button" class="choix reponse ${etat}" data-action="quiz-rep" data-k="${k}" ${Q.rep != null || Q.attente ? 'disabled' : ''}><span class="txt"><b>${esc(t)}</b></span></button>`;
        }).join('')}</div>
        ${Q.rep != null && Q.corr ? `<div class="info ${Q.corr.juste ? '' : 'r'}" role="status">${Q.corr.juste ? I.ok : I.info}<span><b>${Q.corr.juste ? 'Bonne réponse.' : 'Pas tout à fait.'}</b> ${esc(Q.corr.explication || '')}</span></div>
          <button class="btn" data-action="quiz-suivant">${Q.i + 1 < total ? 'Question suivante' : 'Voir mon résultat'}</button>` : ''}
      </div>`;
  };

  return { fmtKg };
};
