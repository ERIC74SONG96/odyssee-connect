/*
 * Odyssée Event-Connect · fil photos (#fil) et publication d'une photo par l'équipe (#publier).
 * Séparé d'app.js le 29/12/2026 (découpage, étape 2) : app.js passe ses outils.
 */
window.ODC_FIL = function (x) {
  const { D, I, S, V, appareil, attente, dateFr, entete, esc, evsPublics, passe } = x;
  const rendre = (...a) => x.rendre(...a);
  const route = (...a) => x.route(...a);
  const CATS = [['', 'Tout'], ['collecte', 'Collectes'], ['reboisement', 'Reboisement'], ['evenement', 'Événements'], ['communaute', 'Communauté']];
  const LIB_CAT = { collecte: 'Collecte', reboisement: 'Reboisement', evenement: 'Événement', communaute: 'Communauté', autre: 'Autre' };
  const ilya = (d) => {
    const s2 = Math.max(0, (Date.now() - new Date(d)) / 1000);
    if (s2 < 60) return 'à l’instant'; if (s2 < 3600) return `il y a ${Math.floor(s2 / 60)} min`;
    if (s2 < 86400) return `il y a ${Math.floor(s2 / 3600)} h`; if (s2 < 7 * 86400) return `il y a ${Math.floor(s2 / 86400)} j`;
    return dateFr(d);
  };

  async function chargerFil() {
    try { S.fil = await D.fil(S.filCat, appareil); S.filErr = null; } catch (e) { S.filErr = e.message; S.fil = S.fil || []; }
    if (route() === 'fil') rendre(false); else if (route() === 'accueil' || route() === 'communaute') rendre(false);
  }

  function cartePublication(x) {
    const ouvert = S.comOuvert === x.id;
    return `<article class="pub" data-id="${esc(x.id)}">
      <header class="pub-tete"><span class="pub-av">${esc((x.auteur || '?').charAt(0).toUpperCase())}</span>
        <span class="pile" style="gap:0;flex:1"><b>${esc(x.auteur)}</b><span class="note">${esc([x.ville, ilya(x.created_at)].filter(Boolean).join(' · '))}</span></span>
        <span class="tag pub-cat">${esc(LIB_CAT[x.categorie] || x.categorie)}</span></header>
      ${x.statut === 'en_attente' ? `<div class="pub-attente">${I.info} En attente de validation par l'équipe. Vous seul la voyez.</div>` : ''}
      <img class="pub-photo" src="${esc(D.urlPhoto(x.photo))}" alt="${esc(x.texte || 'Photo publiée par ' + x.auteur)}" loading="lazy">
      ${x.statut === 'publie' ? `<div class="pub-actions">
        <button type="button" data-action="aimer" data-id="${esc(x.id)}" aria-pressed="${!!x.j_aime}" aria-label="J'aime">${x.j_aime ? I.coeurPlein : I.coeur}<span>${x.aimes || 0}</span></button>
        <button type="button" data-action="commentaires" data-id="${esc(x.id)}" aria-expanded="${ouvert}" aria-label="Commentaires">${I.bulle}<span>${x.commentaires || 0}</span></button>
        <button type="button" data-action="partager-pub" data-id="${esc(x.id)}" aria-label="Partager">${I.partage}</button>
        <button type="button" data-action="signaler" data-id="${esc(x.id)}" class="pub-signaler" aria-label="Signaler cette publication">${I.drapeau}</button>
      </div>` : ''}
      ${x.texte ? `<p class="pub-texte"><b>${esc(x.auteur)}</b> ${esc(x.texte)}</p>` : ''}
      ${x.lieu ? `<p class="pub-lieu">${I.lieu}${esc(x.lieu)}</p>` : ''}
      ${ouvert ? `<div class="pub-coms" id="coms-${esc(x.id)}">${(S.coms[x.id] || []).map((c) => `<p><b>${esc(c.auteur)}</b> ${esc(c.texte)} <span class="note">${ilya(c.created_at)}</span></p>`).join('') || '<p class="note">Soyez le premier à commenter.</p>'}
        <form data-form="commentaire" data-id="${esc(x.id)}" class="com-form" novalidate><input name="texte" maxlength="500" placeholder="Ajouter un commentaire…" aria-label="Votre commentaire" required><button class="btn petit" type="submit">Envoyer</button><p class="erreur" role="alert"></p></form></div>` : ''}
    </article>`;
  }

  V.fil = () => {
    if (!S.fil && !S.filCharge) { S.filCharge = true; chargerFil(); }
    return `<header class="barre-acc"><a class="rond-clair" href="#communaute" aria-label="Retour">${I.retour}</a><h1>Fil d'actualité</h1>${S.staff ? `<a class="rond-clair" href="#publier" aria-label="Publier une photo">${I.plus}</a>` : '<span style="width:40px"></span>'}</header>
      <div class="cats" role="group" aria-label="Catégories">${CATS.map(([k, t]) => `<button type="button" data-action="fil-cat" data-k="${k}" aria-pressed="${S.filCat === k}">${t}</button>`).join('')}</div>
      <div class="pile fil-liste">
        ${S.staff ? `<a class="publier-cta" href="#publier"><span class="pub-av">O</span><span>Publier une photo au nom de L'Odyssée…</span>${I.appareil}</a>`
          : `<p class="note" style="margin:0 16px">Les photos sont publiées par l'équipe de L'Odyssée de l'environnement. Aimez-les et commentez-les !</p>`}
        ${!S.fil ? '<p class="vide">Chargement…</p>' : S.filErr ? `<div class="info r">${I.info}<span>${esc(S.filErr)}</span></div>` : S.fil.length ? S.fil.map(cartePublication).join('') : '<p class="vide">Aucune publication dans cette catégorie pour l’instant.</p>'}
      </div>`;
  };

  V.publier = () => {
    if (!S.staff) return `${entete('Publier une photo', 'fil')}<div class="pad pile"><div class="info">${I.info}<span>Seule l'équipe de L'Odyssée de l'environnement publie des photos dans le fil. Vous avez une belle photo d'une action ? Envoyez-la à l'équipe, elle pourra la partager.</span></div><a class="btn" href="#fil">Retour au fil</a></div>`;
    if (S.pubFaite) return `${entete('Publier', 'fil')}<div class="pad pile"><div class="info">${I.ok}<span>Photo publiée dans le fil.</span></div><a class="btn" href="#fil" data-action="pub-retour">Voir le fil</a></div>`;
    const evs = evsPublics().filter((e) => !passe(e) || e.bilan);
    return `${entete('Publier une photo', 'fil')}
      <div class="pad">
        <form data-form="publication" novalidate>
          <div class="photo-choix">
            ${S.pubApercu ? `<img src="${esc(S.pubApercu)}" alt="Aperçu de la photo">` : `<span class="photo-vide">${I.appareil}<b>Ajoutez une photo</b><small>Collecte, plantation, événement…</small></span>`}
          </div>
          <div class="grille2">
            <label class="btn clair fichier">${I.appareil} Prendre une photo<input type="file" accept="image/*" capture="environment" data-photo-pub hidden></label>
            <label class="btn clair fichier">${I.image} Galerie<input type="file" accept="image/*" data-photo-pub hidden></label>
          </div>
          <label class="champ">Description<textarea name="texte" rows="3" maxlength="1000" placeholder="Que s'est-il passé ? Combien de sacs ramassés, d'arbres plantés ?"></textarea></label>
          <div class="grille2">
            <label class="champ">Catégorie<select name="categorie">${CATS.slice(1).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
            <label class="champ">Lieu<input name="lieu" maxlength="120" placeholder="Quartier, ville"></label>
          </div>
          ${evs.length ? `<label class="champ">Événement ou action <small>facultatif</small><select name="evenement_id"><option value="">Aucun</option>${evs.map((e) => `<option value="${esc(e.id)}">${esc(e.titre)}</option>`).join('')}</select></label>` : ''}
          <div class="grille2">
            <label class="champ">Signature<input name="auteur" required maxlength="80" value="L'Odyssée de l'environnement"></label>
            <label class="champ">Ville<input name="ville" maxlength="80" value="${esc((S.profil && S.profil.ville) || '')}"></label>
          </div>
          <label class="case"><input type="checkbox" name="accord" required> <span>Les personnes reconnaissables sur la photo sont d'accord pour être publiées. Pour un enfant, l'accord de ses parents a été donné.</span></label>
          <p class="erreur" role="alert"></p>
          <button class="btn vert-fonce" type="submit">Publier</button>
          <p class="note" style="margin:0;text-align:center">Chaque photo est vérifiée par l'équipe avant d'apparaître dans le fil.</p>
        </form>
      </div>`;
  };

  async function preparerPhoto(fichier) {
    const url = URL.createObjectURL(fichier);
    try {
      const img = new Image(); await new Promise((ok, ko) => { img.onload = ok; img.onerror = ko; img.src = url; });
      const max = D.mode === 'demo' ? 900 : 1600; const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const qualite = D.mode === 'demo' ? 0.7 : 0.82;
      const dataUrl = c.toDataURL('image/jpeg', qualite);
      const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', qualite));
      return { dataUrl, blob };
    } finally { URL.revokeObjectURL(url); }
  }

  return { LIB_CAT, chargerFil, preparerPhoto };
};
