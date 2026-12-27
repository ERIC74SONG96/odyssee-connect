/*
 * Odyssée Event-Connect · parcours d'inscription au 10 KM de Yaoundé
 *
 * Écrans #course, #inscription, #paiement, #confirmation et #dossard (inscription payante par
 * Mobile Money, suivi du paiement, dossard et QR de retrait). Séparé d'app.js le 27/12/2026
 * (découpage recommandé par la revue d'architecture) : app.js passe ses outils.
 */
window.ODC_COURSE = function (x) {
  const { C, CAT, D, I, S, STATUT, V, blocPaiement, boutonInscription, compte, dateCourse, dateMaxNaissance, distance, entete, esc, etapes, etatInscriptions, fcfa, lignesDistances, mineurLeJourJ, stockage } = x;
  const rendre = (h) => x.rendre(h);
  const route = () => x.route();
  V.course = () => {
    const n = (S.etat && S.etat.inscrits) || {};
    const d = distance(S.choix.distance);
    const total = Object.values(n).reduce((a, b) => a + b, 0);
    return `
      ${entete(C.evenement.nom, 'evenements')}
      <img src="images/hero-accueil.webp" alt="" style="width:100%;height:170px;object-fit:cover;object-position:50% 25%">
      <div class="pad pile">
        <div class="carte pile" style="margin-top:-40px;position:relative;box-shadow:var(--ombre);gap:8px">
          <span style="display:flex;gap:10px;align-items:center;color:var(--vert)">${I.cal}<span style="color:var(--encre)">${esc(dateCourse())}</span></span>
          <span style="display:flex;gap:10px;align-items:center;color:var(--vert)">${I.lieu}<span style="color:var(--encre)">${esc(C.evenement.lieu)}</span></span>
          ${total ? `<span style="display:flex;gap:10px;align-items:center;color:var(--vert)">${I.groupe}<span style="color:var(--encre)">${total.toLocaleString('fr-FR')} inscrit${total > 1 ? 's' : ''}</span></span>` : ''}
        </div>
        ${new Date(C.evenement.depart) > new Date() ? compte() : ''}
        <h2 class="titre-centre" style="margin-top:6px">Choisissez votre distance</h2>
        ${lignesDistances(d.id, 'distance')}
        <div class="carte pile" style="gap:4px"><b>Tarif ${esc(d.km)}</b><span class="note">${d.tarifs.etudiant === d.tarifs.travailleur ? `${fcfa(d.tarifs.etudiant)} pour tous` : `Étudiants ${fcfa(d.tarifs.etudiant)} · Travailleurs ${fcfa(d.tarifs.travailleur)}`}. Tarifs provisoires jusqu'à la validation de la course.</span></div>
        <a class="carte lien-carte" href="#parcours"><b>Voir le parcours</b><span>Voir</span></a>
        <a class="carte lien-carte" href="#suivi"><b>Carte et suivi des coureurs en direct</b><span>Voir</span></a>
      </div>
      <div class="barre-bas">${boutonInscription(d, 'vert-fonce')}</div>`;
  };

  V.inscription = () => {
    const ei = etatInscriptions();
    if (!ei.ouvert || ei.complet) {
      return `${entete('Inscription', 'course')}<div class="pad pile">
        <div class="info r">${I.info}<span>${esc(!ei.ouvert ? ei.message : 'Complet : toutes les places de cette vague sont prises. Suivez nos annonces pour la prochaine ouverture.')}</span></div>
        <a class="btn contour" href="#dossard">Retrouver mon inscription</a><a class="btn contour" href="#actualites">Voir les annonces</a></div>`;
    }
    const D0 = S.insData || {};
    const pf = S.profil || {};
    const val = (k, def) => esc(D0[k] != null ? D0[k] : (pf[k] != null ? pf[k] : (def || '')));
    if ((S.insEtape || 1) === 1) {
      return `${entete('Inscription', 'course')}
        ${etapes(1)}
        <div class="pad">
          <form data-form="ins1" novalidate>
            <h2 class="titre-form">Mes informations</h2>
            <label class="champ ico-champ"><span class="i">${I.personne}</span><span class="pile" style="gap:4px;flex:1">Nom *<input name="nom" required maxlength="80" autocomplete="family-name" value="${val('nom')}"></span></label>
            <label class="champ ico-champ"><span class="i">${I.personne}</span><span class="pile" style="gap:4px;flex:1">Prénom *<input name="prenom" required maxlength="80" autocomplete="given-name" value="${val('prenom')}"></span></label>
            <label class="champ ico-champ"><span class="i">${I.cal}</span><span class="pile" style="gap:4px;flex:1">Date de naissance * <small>jour, mois, année (touchez l'année pour la changer)</small><input name="date_naissance" required type="date" max="${dateMaxNaissance()}" value="${val('date_naissance')}"></span></label>
            <div class="champ ico-champ" role="group" aria-label="Sexe"><span class="i">${I.personne}</span><span class="pile" style="gap:4px;flex:1"><span>Sexe *</span>
              <span class="radios" role="radiogroup" aria-label="Sexe">${[['M', 'Homme'], ['F', 'Femme']].map(([k, t]) => `<label><input type="radio" name="sexe" value="${k}" required ${D0.sexe === k ? 'checked' : ''}> ${t}</label>`).join('')}</span></span></div>
            <label class="champ ico-champ"><span class="i">${I.telephone}</span><span class="pile" style="gap:4px;flex:1">Téléphone Mobile Money *<input name="telephone" required type="tel" inputmode="tel" autocomplete="tel" placeholder="+237 6XX XX XX XX" maxlength="20" value="${val('telephone')}"></span></label>
            <label class="champ ico-champ"><span class="i">${I.info}</span><span class="pile" style="gap:4px;flex:1">E-mail *<input name="email" required type="email" inputmode="email" autocomplete="email" maxlength="120" value="${val('email')}"></span></label>
            <div class="grille2">
              <label class="champ">Contact d'urgence *<input name="urgence_nom" required maxlength="80" placeholder="Nom" value="${val('urgence_nom')}"></label>
              <label class="champ">Son téléphone *<input name="urgence_tel" required type="tel" inputmode="tel" maxlength="20" placeholder="+237" value="${val('urgence_tel')}"></label>
            </div>
            <p class="erreur" role="alert"></p>
            <button class="btn vert-fonce" type="submit">Suivant ${I.fleche}</button>
          </form>
        </div>`;
    }
    const d = distance(S.choix.distance);
    const prix = d.tarifs[S.choix.categorie];
    S.choix.don = 0; // Fonds retiré de l'application publique : aucun don dans l'inscription
    const tailles = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
    return `${entete('Choix de la course', null)}
      ${etapes(2)}
      <div class="pad">
        <form data-form="inscription" novalidate>
          <h2 class="titre-centre">Choisissez votre distance</h2>
          ${lignesDistances(d.id, 'distance')}
          <h2 class="titre-form">Je m'inscris en tant que</h2>
          <div class="grille2">${['etudiant', 'travailleur'].map((c) => `
            <button type="button" class="choix" data-action="categorie" data-cat="${c}" aria-pressed="${S.choix.categorie === c}" style="flex-direction:column;align-items:flex-start;gap:2px">
              <b>${CAT[c]}</b><span class="note">${fcfa(d.tarifs[c])}</span></button>`).join('')}</div>
          ${S.choix.categorie === 'etudiant' ? `<div class="info j">${I.info}<span>Carte d'étudiant à présenter au retrait du dossard.</span></div>` : ''}
          <h2 class="titre-form">Taille du t-shirt</h2>
          <div class="tailles-ins" role="radiogroup" aria-label="Taille du t-shirt">${tailles.map((t) => `<button type="button" data-action="taille-ins" data-t="${t}" role="radio" aria-checked="${S.choix.taille === t}">${t}</button>`).join('')}</div>
          <label class="case"><input type="checkbox" name="reglement" required> <span>J'accepte le règlement de la course et je certifie être apte à la course à pied.</span></label>
          ${mineurLeJourJ((S.insData || {}).date_naissance) ? `<label class="case"><input type="checkbox" name="consentement_parental" required> <span><b>Moins de 18 ans le jour de la course :</b> un parent ou représentant légal autorise cette inscription et le traitement de ces données.</span></label>` : ''}
          <label class="case"><input type="checkbox" name="consentement" required> <span>J'accepte que L'Odyssée de l'environnement utilise mes données pour organiser la course (inscription, paiement, dossard, sécurité, résultats), conformément au RGPD et aux lois de protection des données du pays où je me trouve. Elles sont hébergées sur des serveurs en Europe (Supabase). Elles ne sont jamais vendues ni louées, et ne sont communiquées qu'aux prestataires techniques nécessaires (hébergement, paiement). Mes coordonnées (nom complet, téléphone, e-mail, contact d'urgence, date de naissance précise) sont effacées au plus tard trois mois après la course. Sont alors conservés : pour les résultats, mon prénom, l'initiale de mon nom, mon année de naissance, mon sexe, mon épreuve, ma catégorie, mon dossard et mon résultat ; pour la comptabilité, la référence de l'inscription, son statut, les montants payés et leurs dates. Pour consulter, corriger ou faire supprimer mes données : contact@odyssee-env.org. <a href="#confidentialite" target="_blank" rel="noopener">Confidentialité</a> · <a href="#conditions" target="_blank" rel="noopener">conditions</a>.</span></label>
          <p class="erreur" role="alert"></p>
          <div class="barre-bas" style="margin:0 -16px;bottom:72px">
            <div class="recap"><span>${esc(d.km)} · ${CAT[S.choix.categorie]}${S.choix.taille ? ' · ' + S.choix.taille : ''}</span><b data-total>${fcfa(prix)}</b></div>
            <div style="display:flex;gap:8px"><button class="btn contour" type="button" data-action="ins-retour" style="flex:0 0 auto;width:auto">${I.retour}</button><button class="btn vert-fonce" type="submit">Continuer ${I.fleche}</button></div>
          </div>
        </form>
      </div>`;
  };

  // Délai pendant lequel une inscription non payée garde sa place (réglé par l'équipe)
  const delaiPaiementH = () => Number(S.etat && S.etat.inscriptions && S.etat.inscriptions.delai_paiement_heures) || 48;
  const limitePaiement = (x) => new Date(x.paiement_avant || (new Date(x.created_at).getTime() + delaiPaiementH() * 3600e3));
  const delaiDepasse = (x) => x.statut === 'en_attente' && (x.paiement_avant || x.created_at) && limitePaiement(x) < new Date();

  V.paiement = () => {
    if (!S.moi) return `${entete('Paiement', 'accueil')}<div class="pad pile"><p class="vide">Aucune inscription en cours sur ce téléphone.</p><a class="btn" href="#course">S'inscrire</a><a class="btn contour" href="#dossard">Retrouver mon inscription</a></div>`;
    const x = S.consult;
    if (!x) { consulterMoi().then(() => route() === 'paiement' && rendre(false)); return `${entete('Paiement', 'dossard')}<p class="vide">Chargement…</p>`; }
    if (x.statut !== 'en_attente') { location.hash = x.statut === 'paiement_declare' ? 'confirmation' : 'dossard'; return ''; }
    const lim = (x.paiement_avant || x.created_at) ? limitePaiement(x) : null;
    const refus = x.motif_refus ? `<div class="pad" style="padding-bottom:0"><div class="info r">${I.info}<span><b>Votre paiement n'a pas été retrouvé par l'équipe :</b> ${esc(x.motif_refus)}. Vérifiez l'identifiant de transaction dans le SMS de confirmation Mobile Money et déclarez-le à nouveau ci-dessous.</span></div></div>` : '';
    const avis = !lim ? '' : delaiDepasse(x)
      ? `<div class="pad" style="padding-bottom:0"><div class="info r">${I.info}<span>Le délai de paiement est dépassé : votre place n'est plus réservée. Vous pouvez encore payer s'il reste des places.</span></div></div>`
      : `<div class="pad" style="padding-bottom:0"><div class="info">${I.info}<span>Votre place est réservée jusqu'au ${esc(lim.toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }))}.</span></div></div>`;
    return `${entete('Paiement', 'dossard')}${etapes(3)}${refus}${avis}${blocPaiement('inscription', x.reference, S.moi.telephone, x.montant + x.don)}`;
  };

  V.confirmation = () => {
    if (!S.moi) { location.hash = 'dossard'; return ''; }
    const x = S.consult;
    if (!x) { consulterMoi().then(() => route() === 'confirmation' && rendre(false)); return `${entete('Mon inscription', 'accueil')}<p class="vide">Chargement…</p>`; }
    // Jamais de « Félicitations » sans inscription vérifiée : erreur réseau, inscription introuvable,
    // paiement pas encore déclaré ou inscription annulée ont chacun leur écran.
    if (x.erreur) return `${entete('Mon inscription', 'accueil')}<div class="pad pile"><div class="info">${I.info}<span>Impossible de vérifier votre inscription pour le moment (${esc(x.erreur)}). Vérifiez votre connexion.</span></div><button class="btn" data-action="recharger-confirmation">Réessayer</button><a class="btn clair" href="#dossard">Retrouver mon dossard</a></div>`;
    if (x.introuvable) return `${entete('Mon inscription', 'accueil')}<div class="pad pile"><p class="vide">Inscription introuvable. Elle a peut-être été annulée ou a expiré.</p><a class="btn" href="#dossard">Retrouver mon dossard</a></div>`;
    if (x.statut === 'en_attente') { location.hash = 'paiement'; return ''; }
    if (x.statut === 'annule') return `${entete('Mon inscription', 'accueil')}<div class="pad pile"><div class="info">${I.info}<span>Cette inscription (${esc(x.reference)}) a été annulée. Contactez l'organisation si c'est une erreur.</span></div><a class="btn" href="#course">Retour à la course</a></div>`;
    const d = distance(x.distance);
    const debut = new Date(C.evenement.depart);
    const fmt = (t) => t.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const agenda = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(C.evenement.nom + ' · ' + d.km)
      + '&dates=' + fmt(debut) + '/' + fmt(new Date(debut.getTime() + 4 * 3600e3)) + '&location=' + encodeURIComponent(C.evenement.lieu)
      + '&details=' + encodeURIComponent('Dossard : référence ' + x.reference + '. Date provisoire.');
    return `${entete(x.statut === 'paye' ? 'Inscription confirmée' : 'Paiement en vérification', 'accueil')}
      ${etapes(4)}
      <div class="pad pile" style="align-items:stretch">
        <div class="bravo">
          <svg class="confettis" viewBox="0 0 300 70" aria-hidden="true">${[[20,30,'#c62828',20],[48,12,'#f7c51e',-30],[70,44,'#0b4d2c',45],[230,14,'#c62828',-20],[256,40,'#f7c51e',30],[280,20,'#0b4d2c',-45],[96,18,'#f7c51e',15],[204,50,'#0b4d2c',60]].map(([x0, y0, c, r]) => `<rect x="${x0}" y="${y0}" width="12" height="5" rx="2" fill="${c}" transform="rotate(${r} ${x0} ${y0})"/>`).join('')}</svg>
          <span class="bravo-ok">${I.ok}</span>
          <h2>${x.statut === 'paye' ? 'Félicitations !' : 'Merci !'}</h2>
          <p>Votre inscription au ${esc(C.evenement.nom)} est ${x.statut === 'paye' ? 'confirmée' : 'enregistrée : le paiement déclaré est en cours de vérification'}.</p>
        </div>
        <div class="recap-liste">
          <span>${I.personne}<b>${esc(x.prenom)} ${esc(x.nom)}</b></span>
          <span>${I.coureur}Distance : ${esc(d.km.toUpperCase())}</span>
          <span>${I.maillot}Taille : ${esc(x.taille_tshirt || 'non indiquée')}</span>
          <span>${I.cal}${esc(C.evenement.dateTexte)}${C.evenement.dateProvisoire ? ' (provisoire)' : ''}</span>
        </div>
        ${x.statut === 'paiement_declare' ? `<div class="info">${I.info}<span>Paiement en cours de vérification. Votre dossard s'active dès validation par l'équipe.</span></div>` : ''}
        <a class="btn clair" href="${esc(agenda)}" rel="noopener">${I.cal} Ajouter au calendrier</a>
        <button class="btn clair" data-action="partager">${I.partage} Partager</button>
        <a class="btn vert-fonce" href="#dossard">Voir mon dossard</a>
      </div>`;
  };

  async function consulterMoi() {
    if (!S.moi) { S.consult = null; return null; }
    try {
      S.consult = await D.consulter(S.moi.reference, S.moi.telephone);
      if (!S.consult) S.consult = { introuvable: true };
      else if (S.consult.dossard && S.moi.dossard !== S.consult.dossard) { S.moi.dossard = S.consult.dossard; S.moi.distance = S.consult.distance; stockage.ecrire('odc_mes', S.mes); }
    } catch (e) { S.consult = { erreur: e.message }; }
    return S.consult;
  }

  V.dossard = () => {
    const recherche = `
      <form data-form="retrouver" class="carte" novalidate>
        <b>Retrouver une inscription</b>
        <label class="champ">Référence<input name="reference" required placeholder="ODY-XXXXXX" maxlength="20" autocapitalize="characters" autocomplete="off"></label>
        <label class="champ">Téléphone utilisé à l'inscription<input name="telephone" required type="tel" inputmode="tel" maxlength="20"></label>
        <p class="erreur" role="alert"></p>
        <button class="btn" type="submit">Afficher</button>
      </form>`;
    if (!S.moi || S.recherche) return `${entete('Retrouver mon inscription', 'accueil')}<div class="pad pile"><p class="note">Votre référence commence par ODY. Elle s'affiche à la fin de l'inscription.</p>${recherche}${S.moi ? '<button class="btn contour" data-action="annuler-recherche">Retour à mes inscriptions</button>' : '<a class="btn contour" href="#course">Je ne suis pas encore inscrit</a>'}</div>`;
    const x = S.consult;
    if (!x) { consulterMoi().then(() => route() === 'dossard' && rendre(false)); return `${entete('Mon dossard', 'accueil')}<p class="vide">Chargement…</p>`; }
    if (x.erreur) return `${entete('Mon dossard', 'accueil')}<div class="pad pile"><div class="info r">${I.info}<span>${esc(x.erreur)}</span></div><button class="btn" data-action="recharger">Réessayer</button></div>`;
    if (x.introuvable) return `${entete('Mon dossard', 'accueil')}<div class="pad pile"><div class="info r">${I.info}<span>Inscription introuvable. Vérifiez la référence et le téléphone.</span></div>${recherche}</div>`;
    const d = distance(x.distance);
    const oublier = `
      <div class="pile" style="gap:8px">
        <a class="btn contour" href="#course">Inscrire une autre personne</a>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">
          <button class="btn contour petit" data-action="ajout">Retrouver une autre inscription</button>
          <button class="btn contour petit" data-action="oublier">Retirer de ce téléphone</button>
        </div>
      </div>`;
    const selecteur = S.mes.length > 1 ? `<div class="pad" style="padding-bottom:0"><p class="note" style="margin:0 0 6px">Mes inscriptions sur ce téléphone</p><div class="puces">${S.mes.map((m) => `<button type="button" class="puce" data-action="choisir-moi" data-ref="${esc(m.reference)}" aria-pressed="${m.reference === S.moi.reference}">${esc(m.prenom || m.reference)}</button>`).join('')}</div></div>` : '';
    if (x.statut !== 'paye') {
      return `${entete('Mon inscription', 'accueil')}${selecteur}
        <div class="pad pile">
          <div class="carte pile" style="gap:6px">
            <span class="statut s-${esc(x.statut)}">${esc(STATUT[x.statut] || x.statut)}</span>
            <b style="font-size:20px">${esc(x.prenom)} ${esc(x.nom)}</b>
            <span class="note">${esc(d.km)} · ${esc(d.nom)} · ${CAT[x.categorie] || ''}</span>
            <span class="note">Référence <span class="ref">${esc(x.reference)}</span></span>
            <span class="note">Montant : ${fcfa(x.montant + x.don)}${x.don ? ` dont ${fcfa(x.don)} de don` : ''}</span>
          </div>
          ${x.statut === 'en_attente' && x.motif_refus ? `<div class="info r">${I.info}<span><b>Paiement non retrouvé :</b> ${esc(x.motif_refus)}. Déclarez à nouveau le bon identifiant de transaction.</span></div>` : ''}
          ${x.statut === 'en_attente' ? `<a class="btn j" href="#paiement">${x.motif_refus ? 'Déclarer à nouveau mon paiement' : 'Payer maintenant'}</a>` : ''}
          ${x.statut === 'paiement_declare' ? `<div class="info">${I.info}<span>Votre paiement est en cours de vérification. Revenez plus tard : votre numéro de dossard s'affichera ici.</span></div><button class="btn contour" data-action="recharger">Actualiser</button>` : ''}
          ${x.statut === 'annule' ? `<div class="info r">${I.info}<span>Cette inscription a été annulée. Contactez l'organisation si c'est une erreur.</span></div>` : ''}
          ${oublier}
        </div>`;
    }
    return `
      ${entete('Mon dossard', 'accueil')}
      ${selecteur}
      <div class="pad pile">
        <div class="dossard2" id="dossard-imprimable">
          <div class="d2-logo">${I.logoGrand}<span><b>L'ODYSSÉE</b><small>DE L'ENVIRONNEMENT</small></span></div>
          <span class="d2-numero">${esc(x.dossard)}</span>
          <b class="d2-nom">${esc(x.nom.toUpperCase())} ${esc(x.prenom)}</b>
          <span class="d2-dist">${esc(d.km.toUpperCase())} – ${esc(d.nom)}</span>
          <div id="qr" role="img" aria-label="QR code du dossard ${esc(x.dossard)}"></div>
          <span class="d2-note">Présentez ce QR code le jour de la course.</span>
          <span class="note">Réf. ${esc(x.reference)}${x.retire ? ' · dossard retiré' : ''}</span>
          <svg class="d2-bandes" viewBox="0 0 360 46" preserveAspectRatio="none" aria-hidden="true"><path d="M0 46 L0 18 L150 46 Z" fill="#0b4d2c"/><path d="M120 46 L360 6 L360 26 L230 46 Z" fill="#f7c51e"/><path d="M250 46 L360 28 L360 46 Z" fill="#c62828"/></svg>
        </div>
        <button class="btn clair" data-action="pdf">${I.telecharger} Imprimer ou enregistrer en PDF</button>
        ${oublier}
      </div>`;
  };

  return { delaiDepasse };
};
