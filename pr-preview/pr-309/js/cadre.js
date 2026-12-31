/* Odyssée Event-Connect · générateur du visuel « Je suis invité ! » / « Je suis invitée ! »
   Tout se passe dans le navigateur : la photo de la personne n'est envoyée
   nulle part (ni serveur, ni stockage). Format 1080 × 1920 (statut WhatsApp,
   stories). Le visuel prend les couleurs de l'événement et contient un QR
   code vers sa page publique, pour que ceux qui le voient s'inscrivent. */
(function () {
  'use strict';
  const L = 1080, H = 1920;

  // Phrase selon le type d'événement et, pour l'invitation, selon le genre choisi par la
  // personne (« f » : JE SUIS INVITÉE ! ; sinon JE SUIS INVITÉ !). Jamais d'écriture inclusive avec parenthèses.
  const PHRASES = {
    course: 'JE COURS !', hackathon: 'JE PARTICIPE !', atelier: 'JE PARTICIPE !',
    collecte: "J'AGIS !", reboisement: "J'AGIS !", recyclage: "J'AGIS !", sensibilisation: "J'AGIS !"
  };
  const phrase = (type, genre) => PHRASES[type] || (genre === 'f' ? 'JE SUIS INVITÉE !' : 'JE SUIS INVITÉ !');
  // Vrai si la phrase de ce type d'événement dépend du genre (invitation).
  const genree = (type) => !PHRASES[type];

  function hexRgb(h, defaut) {
    const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return defaut;
    const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255];
  }
  const rgb = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a === undefined ? 1 : a})`;
  const assombrir = (c, k) => c.map((v) => Math.round(v * k));

  // Découpe un texte en lignes qui tiennent dans « largeur »
  function lignes(ctx, texte, largeur, max) {
    const mots = String(texte || '').split(/\s+/).filter(Boolean); const out = []; let l = '';
    for (const m of mots) {
      const essai = l ? l + ' ' + m : m;
      if (ctx.measureText(essai).width <= largeur || !l) l = essai; else { out.push(l); l = m; }
    }
    if (l) out.push(l);
    if (max && out.length > max) { const r = out.slice(0, max); r[max - 1] = r[max - 1].replace(/\s*\S*$/, '') + '…'; return r; }
    return out;
  }
  function rondRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  const eclaircir = (c, k) => c.map((v) => Math.round(v + (255 - v) * k));

  // ---------- Polices du visuel (fichiers locaux, licence SIL OFL) ----------
  // Playfair Display pour le titre (comme l'affiche), Inter pour le reste : même rendu sur tous les téléphones.
  const TITRE = '"ODC Playfair", Georgia, "Times New Roman", serif';
  const TEXTE = '"ODC Inter", Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  let polices = null;
  function chargerPolices() {
    if (polices) return polices;
    if (typeof FontFace === 'undefined' || !document.fonts) { polices = Promise.resolve(false); return polices; }
    const f = [['ODC Playfair', 'fonts/playfair-display-700.woff2', '700', 'normal'], ['ODC Playfair', 'fonts/playfair-display-700-italic.woff2', '700', 'italic'], ['ODC Inter', 'fonts/inter-500.woff2', '500', 'normal'],
      ['ODC Inter', 'fonts/inter-600.woff2', '600', 'normal'], ['ODC Inter', 'fonts/inter-800.woff2', '800', 'normal']];
    // Playfair : chiffres alignés (« 2027 » comme sur l'affiche) au lieu des chiffres elzéviriens par défaut.
    polices = Promise.all(f.map(([nom, url, poids, style]) => new FontFace(nom, `url(${url}) format("woff2")`,
      Object.assign({ weight: poids, style, display: 'swap' }, /Playfair/.test(nom) ? { featureSettings: '"lnum" 1' } : {}))
      .load().then((x) => { document.fonts.add(x); return true; }, () => false)))
      .then((r) => r.every(Boolean));
    return polices;
  }
  function surPolices(rappel) {
    const p = chargerPolices();
    p.then((ok) => { p.__pret = true; if (rappel) rappel(ok); });
    return p;
  }

  // ---------- Ornements ----------
  // Éclat lumineux : halo, fines raies en croix, étoile à 4 branches (comme les reflets de l'affiche)
  function eclat(ctx, x, y, r, or, rayons) {
    ctx.save();
    const h = ctx.createRadialGradient(x, y, 0, x, y, r * 2.2);
    h.addColorStop(0, 'rgba(255,246,214,0.55)'); h.addColorStop(0.35, rgb(or, 0.22)); h.addColorStop(1, rgb(or, 0));
    ctx.fillStyle = h; ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, Math.PI * 2); ctx.fill();
    if (rayons) {
      [[1, 0], [0, 1]].forEach(([dx, dy]) => {
        const lg = rayons * (dx ? 1 : 0.75);
        const g = ctx.createLinearGradient(x - dx * lg, y - dy * lg, x + dx * lg, y + dy * lg);
        g.addColorStop(0, 'rgba(255,240,200,0)'); g.addColorStop(0.5, 'rgba(255,248,225,0.9)'); g.addColorStop(1, 'rgba(255,240,200,0)');
        ctx.strokeStyle = g; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x - dx * lg, y - dy * lg); ctx.lineTo(x + dx * lg, y + dy * lg); ctx.stroke();
      });
    }
    ctx.fillStyle = 'rgba(255,250,232,0.96)';
    ctx.beginPath(); ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x + r * 0.12, y - r * 0.12, x + r * 0.62, y); ctx.quadraticCurveTo(x + r * 0.12, y + r * 0.12, x, y + r);
    ctx.quadraticCurveTo(x - r * 0.12, y + r * 0.12, x - r * 0.62, y); ctx.quadraticCurveTo(x - r * 0.12, y - r * 0.12, x, y - r); ctx.fill();
    ctx.restore();
  }
  function etoileOr(ctx, x, y, r, or) {   // petite étoile dorée, sans halo
    ctx.save(); ctx.fillStyle = rgb(eclaircir(or, 0.35));
    ctx.beginPath(); ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r * 0.6, y); ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r * 0.6, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill(); ctx.restore();
  }
  // Repère de lieu : épingle dorée au trait, avec son ellipse au sol (comme l'affiche)
  function epingle(ctx, x, y, or) {
    ctx.save();
    const g = ctx.createLinearGradient(x, y - 30, x, y + 40);
    g.addColorStop(0, rgb(eclaircir(or, 0.45))); g.addColorStop(1, rgb(assombrir(or, 0.85)));
    ctx.strokeStyle = g; ctx.lineWidth = 4.5; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.ellipse(x, y + 32, 30, 9, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y + 28); ctx.bezierCurveTo(x - 30, y - 2, x - 25, y - 32, x, y - 32);
    ctx.bezierCurveTo(x + 25, y - 32, x + 30, y - 2, x, y + 28); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y - 8, 9, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  // Dégradé « or métallique » vertical (reflet clair en haut, or, ombre, remontée claire)
  function orMetal(ctx, y0, y1, or) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, rgb(eclaircir(or, 0.72))); g.addColorStop(0.38, rgb(eclaircir(or, 0.35)));
    g.addColorStop(0.62, rgb(or)); g.addColorStop(0.86, rgb(assombrir(or, 0.72))); g.addColorStop(1, rgb(eclaircir(or, 0.2)));
    return g;
  }
  // Texte doré en relief : ombre portée, liseré sombre fin, remplissage métallique
  function texteOr(ctx, texte, x, y, taille, or) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,10,0.55)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 5;
    ctx.fillStyle = rgb(assombrir(or, 0.45)); ctx.fillText(texte, x, y + 2);
    ctx.restore();
    ctx.save();
    ctx.fillStyle = orMetal(ctx, y - taille * 0.78, y + taille * 0.08, or); ctx.fillText(texte, x, y);
    ctx.lineWidth = Math.max(1, taille / 70); ctx.strokeStyle = rgb(assombrir(or, 0.55), 0.55); ctx.strokeText(texte, x, y);
    ctx.restore();
  }
  // Taille de police la plus grande (≤ max) pour laquelle le texte tient dans la largeur
  function ajuster(ctx, texte, police, max, min, largeur) {
    let t = max; ctx.font = police(t);
    while (t > min && ctx.measureText(texte).width > largeur) { t -= 1; ctx.font = police(t); }
    return t;
  }

  // Bandeau « Contact : +32 … / +32 … » : fond bleu nuit, liseré doré, combiné téléphonique doré
  function contact(ctx, texte, y, fond, or) {
    const h = 72, x = 120, w = L - 240;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,10,0.45)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4;
    rondRect(ctx, x, y, w, h, h / 2); ctx.fillStyle = rgb(assombrir(fond, 0.6), 0.96); ctx.fill(); ctx.restore();
    ctx.lineWidth = 2.5; ctx.strokeStyle = orMetal(ctx, y, y + h, or); rondRect(ctx, x, y, w, h, h / 2); ctx.stroke();
    // combiné téléphonique (tracé 24 × 24 de l'icône « phone » de Feather, licence MIT), rempli d'or
    if (typeof Path2D !== 'undefined') {
      ctx.save(); ctx.translate(x + 30, y + h / 2 - 21); ctx.scale(1.75, 1.75);
      ctx.fillStyle = rgb(eclaircir(or, 0.25));
      ctx.fill(new Path2D('M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z'));
      ctx.restore();
    }
    ctx.fillStyle = '#ffffff';
    const t = ajuster(ctx, texte, (n) => `600 ${n}px ${TEXTE}`, 34, 22, w - 130);
    ctx.font = `600 ${t}px ${TEXTE}`; ctx.textBaseline = 'middle'; ctx.fillText(texte, x + 92 + (w - 92) / 2 - 20, y + h / 2 + 1); ctx.textBaseline = 'alphabetic';
  }

  /* o : { photo (Image|null), zoom (≥1), dx, dy (décalage en px du visuel), logo (Image|null),
           titre, org, date, lieu, phrase, prenom, contact (texte|vide), couleur, accent, qr (canvas|img|null), lien } */
  function dessiner(canvas, o) {
    canvas.width = L; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const fond = hexRgb(o.couleur, [11, 42, 107]);
    // Or « champagne » (plus doux que l'accent brut, comme le doré de l'affiche)
    const or = hexRgb(o.accent, [201, 162, 39]).map((v, i) => Math.round(v + ([226, 200, 140][i] - v) * 0.4));
    // Bleu ciel des reflets et de l'anneau : franc pour un fond bleu (affiche CMCI), sinon la couleur éclaircie.
    const bleu = fond[2] > fond[0] && fond[2] > fond[1];
    const ciel = bleu ? fond.map((v, i) => Math.round(v + ([96, 168, 228][i] - v) * 0.75)) : eclaircir(fond, 0.42);

    // 1. Fond : bleu nuit profond + grandes vagues satinées plus claires
    const g = ctx.createLinearGradient(0, 0, L, H);
    g.addColorStop(0, rgb(assombrir(fond, 0.72))); g.addColorStop(0.45, rgb(assombrir(fond, 0.95))); g.addColorStop(1, rgb(assombrir(fond, 0.62)));
    ctx.fillStyle = g; ctx.fillRect(0, 0, L, H);
    const vague = (pts, a0, a1, x0, y0, x1, y1) => {
      const v = ctx.createLinearGradient(x0, y0, x1, y1); v.addColorStop(0, rgb(ciel, a0)); v.addColorStop(1, rgb(ciel, a1));
      ctx.fillStyle = v; ctx.beginPath(); pts(); ctx.closePath(); ctx.fill();
    };
    // à droite, du haut vers le milieu
    vague(() => { ctx.moveTo(L, 0); ctx.lineTo(L - 250, 0); ctx.bezierCurveTo(L - 60, 260, L - 40, 520, L - 210, 760); ctx.bezierCurveTo(L - 120, 640, L, 560, L, 420); }, 0.22, 0.04, L, 0, L - 200, 760);
    vague(() => { ctx.moveTo(L, 620); ctx.bezierCurveTo(L - 260, 780, L - 300, 1180, L - 120, 1500); ctx.quadraticCurveTo(L - 40, 1620, L, 1700); }, 0.02, 0.11, L - 300, 700, L, 1400);
    // à gauche, au milieu
    vague(() => { ctx.moveTo(0, 520); ctx.bezierCurveTo(240, 700, 260, 1040, 90, 1380); ctx.bezierCurveTo(60, 1150, 40, 900, 0, 820); }, 0.12, 0.02, 0, 600, 260, 1300);
    vague(() => { ctx.moveTo(0, 1280); ctx.bezierCurveTo(200, 1420, 330, 1700, 300, H); ctx.lineTo(0, H); }, 0.12, 0.02, 0, 1300, 300, H);
    // halo derrière la photo
    const halo = ctx.createRadialGradient(L / 2, 920, 200, L / 2, 920, 620);
    halo.addColorStop(0, rgb(ciel, 0.22)); halo.addColorStop(1, rgb(ciel, 0));
    ctx.fillStyle = halo; ctx.fillRect(0, 300, L, 1300);

    // 2. Filets dorés : doubles équerres en haut, diagonales et arcs d'angle, arcs du bas
    ctx.save(); ctx.lineCap = 'round';
    const trait = (a, lw, f) => { ctx.strokeStyle = rgb(eclaircir(or, 0.15), a); ctx.lineWidth = lw; ctx.beginPath(); f(); ctx.stroke(); };
    [1, -1].forEach((sx) => {
      const X = (v) => (sx > 0 ? v : L - v);
      trait(0.9, 2.4, () => { ctx.moveTo(X(48), 432); ctx.lineTo(X(48), 46); ctx.lineTo(X(380), 46); });
      trait(0.85, 2, () => { ctx.moveTo(X(68), 412); ctx.lineTo(X(68), 66); ctx.lineTo(X(330), 66); });
      trait(0.75, 2, () => { ctx.moveTo(X(0), 440); ctx.lineTo(X(310), 0); });
      trait(0.55, 1.6, () => { ctx.moveTo(X(0), 600); ctx.quadraticCurveTo(X(70), 170, X(410), 0); });
      trait(0.6, 1.8, () => { ctx.moveTo(X(0), 1500); ctx.quadraticCurveTo(X(110), 1720, X(260), H); });
      trait(0.45, 1.5, () => { ctx.moveTo(X(0), 1680); ctx.quadraticCurveTo(X(70), 1800, X(150), H); });
      trait(0.5, 1.6, () => { ctx.moveTo(X(150), H); ctx.quadraticCurveTo(X(330), 1820, X(470), H); });
    });
    ctx.restore();
    // reflets aux croisements des filets du haut
    eclat(ctx, 118, 118, 13, or, 52); eclat(ctx, L - 118, 118, 13, or, 52);

    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    // 3. Logo de l'organisation (si fourni et chargé)
    let y = 150;
    if (o.logo && o.logo.width) {
      const bw = 140, bh = 104; const k = Math.min(bw / o.logo.width, bh / o.logo.height);
      const w = o.logo.width * k, h = o.logo.height * k;
      try { ctx.drawImage(o.logo, L / 2 - w / 2, 30 + (bh - h) / 2, w, h); } catch (e) { /* logo illisible : ignoré */ }
      y = 172;
    }
    // 4. Organisation, en capitales dorées, puis long filet
    const org = String(o.org || '').toUpperCase().slice(0, 60);
    const tOrg = ajuster(ctx, org, (t) => `600 ${t}px ${TEXTE}`, 35, 22, 700);
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 8; ctx.fillStyle = orMetal(ctx, y - tOrg, y, or); ctx.fillText(org, L / 2, y); ctx.restore();
    ctx.fillStyle = rgb(eclaircir(or, 0.15), 0.95); ctx.fillRect(L / 2 - 195, y + 30, 390, 3);

    // 5. Titre en lettres dorées (Playfair) ; une année finale (« … 2027 ») passe seule, en grand, dessous
    const m = /^(.*\S)\s+((?:19|20)\d{2})$/.exec(String(o.titre || '').trim());
    const corps = m ? m[1] : String(o.titre || ''); const annee = m ? m[2] : null;
    let tT = ajuster(ctx, corps, (t) => `italic 700 ${t}px ${TITRE}`, 102, 78, 820);
    let tl = [corps];
    if (ctx.measureText(corps).width > 820) { tT = 76; ctx.font = `italic 700 ${tT}px ${TITRE}`; tl = lignes(ctx, corps, 880, 2); }
    y += 30 + tT + (annee ? 18 : 24);
    tl.forEach((l, i) => texteOr(ctx, l, L / 2, y + i * (tT + 8), tT, or));
    y += (tl.length - 1) * (tT + 8);
    if (annee) { ctx.font = `700 142px ${TITRE}`; y += 128; texteOr(ctx, annee, L / 2, y, 142, or); }
    // 6. Date
    y += 76;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 6;
    ctx.fillStyle = '#ffffff'; ctx.font = `600 ${ajuster(ctx, String(o.date || ''), (t) => `600 ${t}px ${TEXTE}`, 44, 30, 960)}px ${TEXTE}`;
    lignes(ctx, o.date, 980, 2).forEach((l, i) => ctx.fillText(l, L / 2, y + i * 52));
    ctx.restore();

    // 7. Photo ronde : liseré doré, anneau bleu ciel lumineux, liseré doré contre la photo
    const cx = L / 2, cy = 950, r = 326;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,15,0.55)'; ctx.shadowBlur = 50;
    ctx.beginPath(); ctx.arc(cx, cy, r + 46, 0, Math.PI * 2); ctx.fillStyle = rgb(assombrir(fond, 0.8)); ctx.fill(); ctx.restore();
    const anneau = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    anneau.addColorStop(0, rgb(eclaircir(ciel, 0.45))); anneau.addColorStop(0.45, rgb(ciel)); anneau.addColorStop(1, rgb(assombrir(ciel, 0.7)));
    ctx.beginPath(); ctx.arc(cx, cy, r + 44, 0, Math.PI * 2); ctx.fillStyle = anneau; ctx.fill();
    const orRond = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    orRond.addColorStop(0, rgb(eclaircir(or, 0.7))); orRond.addColorStop(0.35, rgb(eclaircir(or, 0.2))); orRond.addColorStop(0.7, rgb(assombrir(or, 0.75))); orRond.addColorStop(1, rgb(eclaircir(or, 0.4)));
    ctx.strokeStyle = orRond;
    ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(cx, cy, r + 44, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(cx, cy, r + 4, 0, Math.PI * 2); ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
    if (o.photo && o.photo.width) {
      const im = o.photo; const z = Math.max(1, o.zoom || 1);
      const base = Math.max((2 * r) / im.width, (2 * r) / im.height) * z;
      const w = im.width * base, h = im.height * base;
      ctx.drawImage(im, cx - w / 2 + (o.dx || 0), cy - h / 2 + (o.dy || 0), w, h);
    } else {
      ctx.fillStyle = rgb(assombrir(fond, 0.85)); ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath(); ctx.arc(cx, cy - 70, 110, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx, cy + 210, 200, 150, 0, Math.PI, 0); ctx.fill();
    }
    ctx.restore();
    // reflets sur la couronne et étoiles (positions fixes : même rendu à chaque fois)
    eclat(ctx, cx - 278, cy - 222, 20, or, 150); eclat(ctx, cx + 300, cy + 280, 18, or, 120);
    eclat(ctx, cx - 300, cy + 268, 11, or, 70); eclat(ctx, cx + 262, cy - 240, 9, or, 60);
    [[904, 644, 22], [972, 760, 11], [140, 380, 11], [130, 1462, 15], [968, 1436, 15]].forEach(([x, yy, rr]) => etoileOr(ctx, x, yy, rr, or));
    ctx.fillStyle = rgb(eclaircir(or, 0.3), 0.9);
    [[134, 808], [96, 1076], [982, 1180]].forEach(([x, yy]) => { ctx.beginPath(); ctx.arc(x, yy, 4, 0, Math.PI * 2); ctx.fill(); });

    // 8. Bandeau doré « JE SERAI LÀ ! », « JE SUIS INVITÉ ! »…
    const by = 1322, bh = 124, bx = 108, bw = L - 216;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,10,0.5)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 8;
    rondRect(ctx, bx, by - bh / 2, bw, bh, bh / 2); ctx.fillStyle = rgb(assombrir(or, 0.6)); ctx.fill(); ctx.restore();
    rondRect(ctx, bx, by - bh / 2, bw, bh, bh / 2); ctx.fillStyle = orMetal(ctx, by - bh / 2, by + bh / 2, or); ctx.fill();
    // reflets horizontaux : bords plus sombres, centre éclairé
    const gh = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    gh.addColorStop(0, 'rgba(70,45,0,0.35)'); gh.addColorStop(0.18, 'rgba(255,255,255,0)'); gh.addColorStop(0.5, 'rgba(255,250,225,0.22)');
    gh.addColorStop(0.82, 'rgba(255,255,255,0)'); gh.addColorStop(1, 'rgba(70,45,0,0.35)');
    rondRect(ctx, bx, by - bh / 2, bw, bh, bh / 2); ctx.fillStyle = gh; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = rgb(assombrir(or, 0.7)); rondRect(ctx, bx, by - bh / 2, bw, bh, bh / 2); ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = rgb(eclaircir(or, 0.7), 0.9); rondRect(ctx, bx + 7, by - bh / 2 + 7, bw - 14, bh - 14, (bh - 14) / 2); ctx.stroke();
    // Taille ajustée pour que la phrase tienne toujours dans le bandeau.
    const texteBandeau = o.phrase || 'JE SUIS INVITÉ !';
    ajuster(ctx, texteBandeau, (t) => `800 ${t}px ${TEXTE}`, 78, 40, bw - 230);
    ctx.textBaseline = 'middle'; ctx.fillStyle = rgb(assombrir(fond, 0.5)); ctx.fillText(texteBandeau, L / 2, by + 4); ctx.textBaseline = 'alphabetic';

    // 9. Prénom (facultatif), lieu avec épingle, filet (plus serrés quand un contact doit tenir en bas)
    const avecContact = !!String(o.contact || '').trim();
    y = by + bh / 2 + (avecContact ? 44 : 50);
    if (o.prenom) {
      ctx.fillStyle = '#ffffff'; ctx.font = `700 48px ${TITRE}`;
      ctx.fillText(String(o.prenom).slice(0, 40), L / 2, y); y += avecContact ? 30 : 34;
    }
    if (o.lieu) {
      epingle(ctx, L / 2, y + 12, or);
      ctx.fillStyle = '#ffffff'; ctx.font = `500 ${ajuster(ctx, String(o.lieu), (t) => `500 ${t}px ${TEXTE}`, 40, 28, 920)}px ${TEXTE}`;
      const dl = avecContact ? (o.prenom ? 92 : 96) : 104;
      lignes(ctx, o.lieu, 940, 1).forEach((l) => ctx.fillText(l, L / 2, y + dl));
      y += dl;
    }
    ctx.fillStyle = rgb(eclaircir(or, 0.15), 0.95); ctx.fillRect(L / 2 - 195, Math.min(y + (avecContact ? 20 : 30), avecContact ? 1572 : 1606), 390, 3);

    // 10. Pied : carte blanche avec QR vers l'événement
    // Avec un contact : carte un peu plus haute et plus compacte, bandeau « Contact » dessous (comme l'affiche).
    const py = avecContact ? 1590 : 1640, ph = avecContact ? 196 : 220, k = ph / 220;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,10,0.4)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 6;
    rondRect(ctx, 70, py, L - 140, ph, 34); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.restore();
    const qr = 176 * k;
    if (o.qr) { try { ctx.drawImage(o.qr, 100, py + (ph - qr) / 2, qr, qr); } catch (e) { /* QR indisponible */ } }
    const tx = 100 + qr + 36;
    ctx.textAlign = 'left'; ctx.fillStyle = rgb(assombrir(fond, 0.55));
    ctx.font = `800 ${Math.round(52 * k)}px ${TEXTE}`; ctx.fillText('Viens avec moi !', tx, py + 92 * k);
    ctx.font = `500 ${Math.round(34 * k)}px ${TEXTE}`; ctx.fillStyle = '#56606c';
    ctx.fillText('Scanne le code pour t’inscrire', tx, py + 146 * k);
    ctx.fillText('sur Odyssée Event-Connect', tx, py + 190 * k);
    ctx.textAlign = 'center';
    if (avecContact) contact(ctx, String(o.contact).trim().slice(0, 60), 1808, fond, or);
    return canvas;
  }

  window.ODC_CADRE = { dessiner, phrase, genree, polices: surPolices, LARGEUR: L, HAUTEUR: H };
})();
