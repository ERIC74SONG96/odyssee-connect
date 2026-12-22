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
  // Étoile à 4 branches avec halo (scintillement doré)
  function etoile(ctx, x, y, r, couleur) {
    ctx.save();
    const h = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
    h.addColorStop(0, rgb(couleur, 0.45)); h.addColorStop(1, rgb(couleur, 0));
    ctx.fillStyle = h; ctx.fillRect(x - r * 2.4, y - r * 2.4, r * 4.8, r * 4.8);
    ctx.fillStyle = rgb(eclaircir(couleur, 0.5));
    ctx.beginPath(); ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r * 0.62, y); ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r * 0.62, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill();
    ctx.restore();
  }
  // Repère de lieu (épingle) doré
  function epingle(ctx, x, y, couleur) {
    ctx.save(); ctx.strokeStyle = rgb(couleur); ctx.fillStyle = rgb(couleur); ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(x, y + 34, 26, 8, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y + 32); ctx.bezierCurveTo(x - 30, y + 2, x - 22, y - 26, x, y - 26);
    ctx.bezierCurveTo(x + 22, y - 26, x + 30, y + 2, x, y + 32); ctx.fill();
    ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.arc(x, y - 4, 8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // Texte doré (dégradé vertical clair → or → foncé), avec légère ombre
  function texteOr(ctx, texte, x, y, taille, or) {
    const g = ctx.createLinearGradient(0, y - taille, 0, y + taille * 0.15);
    g.addColorStop(0, rgb(eclaircir(or, 0.55))); g.addColorStop(0.55, rgb(or)); g.addColorStop(1, rgb(assombrir(or, 0.72)));
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
    ctx.fillStyle = g; ctx.fillText(texte, x, y); ctx.restore();
  }

  /* o : { photo (Image|null), zoom (≥1), dx, dy (décalage en px du visuel), logo (Image|null),
           titre, org, date, lieu, phrase, prenom, couleur, accent, qr (canvas|img|null), lien } */
  function dessiner(canvas, o) {
    canvas.width = L; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const fond = hexRgb(o.couleur, [11, 42, 107]); const or = hexRgb(o.accent, [201, 162, 39]);
    // Bleu ciel de l'anneau : pour un fond bleu, un ciel franc (comme les affiches CMCI) ; sinon la couleur éclaircie.
    const ciel = fond[2] > fond[0] && fond[2] > fond[1] ? fond.map((v, i) => Math.round(v + ([120, 182, 236][i] - v) * 0.72)) : eclaircir(fond, 0.42);

    // Fond : dégradé profond + grandes courbes plus claires + halo derrière la photo
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, rgb(assombrir(fond, 0.62))); g.addColorStop(0.5, rgb(assombrir(fond, 0.92))); g.addColorStop(1, rgb(assombrir(fond, 0.55)));
    ctx.fillStyle = g; ctx.fillRect(0, 0, L, H);
    ctx.save(); ctx.fillStyle = rgb(ciel, 0.07);
    ctx.beginPath(); ctx.moveTo(0, 700); ctx.bezierCurveTo(360, 520, 760, 760, L, 560); ctx.lineTo(L, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, 1500); ctx.bezierCurveTo(300, 1300, 700, 1640, L, 1380); ctx.lineTo(L, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.restore();
    const halo = ctx.createRadialGradient(L / 2, 930, 120, L / 2, 930, 640);
    halo.addColorStop(0, rgb(ciel, 0.28)); halo.addColorStop(1, rgb(ciel, 0));
    ctx.fillStyle = halo; ctx.fillRect(0, 0, L, H);

    // Filets dorés : cadre d'angle en haut, diagonales, coins du bas
    ctx.save(); ctx.strokeStyle = rgb(or, 0.85); ctx.lineWidth = 2.2;
    const filets = (sx) => {
      const X = (v) => (sx > 0 ? v : L - v);
      ctx.beginPath(); ctx.moveTo(X(52), 52); ctx.lineTo(X(380), 52); ctx.moveTo(X(52), 52); ctx.lineTo(X(52), 438);
      ctx.moveTo(X(70), 68); ctx.lineTo(X(305), 68); ctx.moveTo(X(70), 68); ctx.lineTo(X(70), 418); ctx.stroke();
    };
    filets(1); filets(-1);
    ctx.strokeStyle = rgb(or, 0.55); ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(0, 400); ctx.lineTo(330, 0); ctx.moveTo(L, 400); ctx.lineTo(L - 330, 0);
    ctx.moveTo(0, 230); ctx.lineTo(L * 0.62, 1180); ctx.moveTo(L, 230); ctx.lineTo(L * 0.38, 1180);
    ctx.moveTo(0, 1480); ctx.lineTo(230, 1920); ctx.moveTo(L, 1480); ctx.lineTo(L - 230, 1920);
    ctx.moveTo(0, 1660); ctx.lineTo(120, 1920); ctx.moveTo(L, 1660); ctx.lineTo(L - 120, 1920); ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    // Logo de l'organisation (si fourni et chargé)
    let y = 150;
    if (o.logo && o.logo.width) {
      const bw = 150, bh = 112; const k = Math.min(bw / o.logo.width, bh / o.logo.height);
      const w = o.logo.width * k, h = o.logo.height * k;
      try { ctx.drawImage(o.logo, L / 2 - w / 2, 34 + (bh - h) / 2, w, h); } catch (e) { /* logo illisible : ignoré */ }
      y = 194;
    }
    // Organisation, en capitales dorées, puis filet
    let tOrg = 36; ctx.font = `700 ${tOrg}px Inter, system-ui, sans-serif`;
    const org = String(o.org || '').toUpperCase().slice(0, 60);
    while (tOrg > 24 && ctx.measureText(org).width > 880) { tOrg -= 1; ctx.font = `700 ${tOrg}px Inter, system-ui, sans-serif`; }
    texteOr(ctx, org, L / 2, y, tOrg, or);
    ctx.fillStyle = rgb(or, 0.9); ctx.fillRect(L / 2 - 145, y + 30, 290, 3);
    y += 30;

    // Titre en lettres dorées ; une année finale (« … 2027 ») passe seule, en grand, sur la ligne suivante
    const m = /^(.*\S)\s+((?:19|20)\d{2})$/.exec(String(o.titre || '').trim());
    const corps = m ? m[1] : String(o.titre || ''); const annee = m ? m[2] : null;
    let tT = 84; ctx.font = `700 ${tT}px Georgia, "Times New Roman", serif`;
    let tl = lignes(ctx, corps, 900, 2);
    if (tl.length > 1) { tT = 70; ctx.font = `700 ${tT}px Georgia, "Times New Roman", serif`; tl = lignes(ctx, corps, 900, 2); }
    y += tT + 36;
    tl.forEach((l, i) => texteOr(ctx, l, L / 2, y + i * (tT + 10), tT, or));
    y += (tl.length - 1) * (tT + 10);
    if (annee) { ctx.font = '700 118px Georgia, "Times New Roman", serif'; y += 118; texteOr(ctx, annee, L / 2, y, 118, or); }
    // Date
    y += 76;
    ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.font = '600 40px Inter, system-ui, sans-serif';
    lignes(ctx, o.date, 940, 2).forEach((l, i) => ctx.fillText(l, L / 2, y + i * 50));

    // Photo ronde : couronne dorée, anneau bleu ciel, filet doré
    const cx = L / 2, cy = 935, r = 318;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 60;
    ctx.beginPath(); ctx.arc(cx, cy, r + 64, 0, Math.PI * 2); ctx.fillStyle = rgb(assombrir(fond, 0.8)); ctx.fill(); ctx.restore();
    const anneau = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    anneau.addColorStop(0, rgb(eclaircir(ciel, 0.35))); anneau.addColorStop(0.5, rgb(ciel)); anneau.addColorStop(1, rgb(assombrir(ciel, 0.75)));
    ctx.beginPath(); ctx.arc(cx, cy, r + 56, 0, Math.PI * 2); ctx.fillStyle = anneau; ctx.fill();
    const orRond = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    orRond.addColorStop(0, rgb(eclaircir(or, 0.5))); orRond.addColorStop(0.5, rgb(or)); orRond.addColorStop(1, rgb(assombrir(or, 0.7)));
    ctx.lineWidth = 7; ctx.strokeStyle = orRond; ctx.beginPath(); ctx.arc(cx, cy, r + 59, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, r + 22, 0, Math.PI * 2); ctx.fillStyle = orRond; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, r + 8, 0, Math.PI * 2); ctx.fillStyle = rgb(assombrir(fond, 0.7)); ctx.fill();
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
    // Scintillements (positions fixes : même rendu à chaque fois)
    [[cx - 255, cy - 300, 26], [cx + 300, cy + 245, 22], [cx + 285, cy - 260, 12], [cx - 300, cy + 260, 14],
     [880, 650, 30], [130, 385, 16], [960, 760, 12], [120, 1470, 22], [970, 1440, 22]].forEach(([x, yy, rr]) => etoile(ctx, x, yy, rr, or));

    // Bandeau doré « JE SERAI LÀ ! », « JE SUIS INVITÉ ! »…
    const by = 1322, bh = 126;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 28; ctx.shadowOffsetY = 6;
    rondRect(ctx, 108, by - bh / 2, L - 216, bh, bh / 2);
    const gb = ctx.createLinearGradient(0, by - bh / 2, 0, by + bh / 2);
    gb.addColorStop(0, rgb(eclaircir(or, 0.55))); gb.addColorStop(0.5, rgb(eclaircir(or, 0.15))); gb.addColorStop(1, rgb(assombrir(or, 0.78)));
    ctx.fillStyle = gb; ctx.fill(); ctx.restore();
    ctx.lineWidth = 3; ctx.strokeStyle = rgb(eclaircir(or, 0.6)); rondRect(ctx, 116, by - bh / 2 + 8, L - 232, bh - 16, (bh - 16) / 2); ctx.stroke();
    // Taille ajustée pour que la phrase tienne toujours dans le bandeau.
    const texteBandeau = o.phrase || 'JE SUIS INVITÉ !';
    let taille = 84; ctx.font = `800 ${taille}px Inter, system-ui, sans-serif`;
    while (taille > 40 && ctx.measureText(texteBandeau).width > L - 320) { taille -= 2; ctx.font = `800 ${taille}px Inter, system-ui, sans-serif`; }
    ctx.textBaseline = 'middle'; ctx.fillStyle = rgb(assombrir(fond, 0.55)); ctx.fillText(texteBandeau, L / 2, by + 3); ctx.textBaseline = 'alphabetic';

    // Prénom (facultatif), lieu avec épingle, filet
    y = by + bh / 2 + 66;
    if (o.prenom) {
      ctx.fillStyle = '#ffffff'; ctx.font = 'italic 600 52px Georgia, "Times New Roman", serif';
      ctx.fillText(String(o.prenom).slice(0, 40), L / 2, y); y += 40;
    }
    if (o.lieu) {
      epingle(ctx, L / 2, y + 26, or);
      ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.font = '500 40px Inter, system-ui, sans-serif';
      lignes(ctx, o.lieu, 900, 1).forEach((l) => ctx.fillText(l, L / 2, y + 122));
      y += 122;
    }
    ctx.fillStyle = rgb(or, 0.9); ctx.fillRect(L / 2 - 145, Math.min(y + 34, 1600), 290, 3);

    // Pied : carte blanche avec QR vers l'événement
    const py = 1640, ph = 214;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 24;
    rondRect(ctx, 70, py, L - 140, ph, 34); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.restore();
    if (o.qr) { try { ctx.drawImage(o.qr, 98, py + 20, 174, 174); } catch (e) { /* QR indisponible */ } }
    ctx.textAlign = 'left'; ctx.fillStyle = rgb(assombrir(fond, 0.6));
    ctx.font = '800 50px Inter, system-ui, sans-serif'; ctx.fillText('Viens avec moi !', 306, py + 86);
    ctx.font = '500 34px Inter, system-ui, sans-serif'; ctx.fillStyle = '#4a5560';
    ctx.fillText('Scanne le code pour t\'inscrire', 306, py + 136);
    ctx.fillText('sur Odyssée Connect', 306, py + 178);
    ctx.textAlign = 'center';
    return canvas;
  }

  window.ODC_CADRE = { dessiner, phrase, genree, LARGEUR: L, HAUTEUR: H };
})();
