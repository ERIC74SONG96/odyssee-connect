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

  /* o : { photo (Image|null), zoom (≥1), dx, dy (décalage en px du visuel),
           titre, org, date, lieu, phrase, prenom, couleur, accent, qr (canvas|img|null), lien } */
  function dessiner(canvas, o) {
    canvas.width = L; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const fond = hexRgb(o.couleur, [11, 42, 107]); const or = hexRgb(o.accent, [201, 162, 39]);

    // Fond : dégradé de la couleur de l'événement + halo
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, rgb(assombrir(fond, 0.55))); g.addColorStop(0.45, rgb(fond)); g.addColorStop(1, rgb(assombrir(fond, 0.45)));
    ctx.fillStyle = g; ctx.fillRect(0, 0, L, H);
    const halo = ctx.createRadialGradient(L / 2, 900, 60, L / 2, 900, 760);
    halo.addColorStop(0, 'rgba(255,255,255,0.22)'); halo.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = halo; ctx.fillRect(0, 0, L, H);
    // Petites étincelles (positions fixes : même rendu à chaque fois)
    ctx.fillStyle = rgb(or, 0.55);
    [[120, 300], [960, 260], [80, 1180], [1000, 1120], [200, 620], [880, 640], [540, 140], [150, 1460], [930, 1440]].forEach(([x, y], i) => {
      ctx.beginPath(); ctx.arc(x, y, 3 + (i % 3) * 2, 0, Math.PI * 2); ctx.fill();
    });

    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    // Organisation
    ctx.fillStyle = rgb(or); ctx.font = '600 34px Inter, system-ui, sans-serif';
    ctx.fillText(String(o.org || '').toUpperCase().slice(0, 48), L / 2, 150);
    ctx.fillRect(L / 2 - 90, 178, 180, 4);
    // Titre
    ctx.fillStyle = '#ffffff'; ctx.font = '700 78px Georgia, "Times New Roman", serif';
    const t = lignes(ctx, o.titre, 920, 2); t.forEach((l, i) => ctx.fillText(l, L / 2, 280 + i * 92));
    let y = 280 + t.length * 92 + 6;
    // Date
    ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.font = '600 40px Inter, system-ui, sans-serif';
    lignes(ctx, o.date, 940, 2).forEach((l, i) => ctx.fillText(l, L / 2, y + i * 50));

    // Photo ronde
    const cx = L / 2, cy = 960, r = 330;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 50;
    ctx.beginPath(); ctx.arc(cx, cy, r + 22, 0, Math.PI * 2); ctx.fillStyle = rgb(or); ctx.fill(); ctx.restore();
    ctx.beginPath(); ctx.arc(cx, cy, r + 8, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
    if (o.photo && o.photo.width) {
      const im = o.photo; const z = Math.max(1, o.zoom || 1);
      const base = Math.max((2 * r) / im.width, (2 * r) / im.height) * z;
      const w = im.width * base, h = im.height * base;
      ctx.drawImage(im, cx - w / 2 + (o.dx || 0), cy - h / 2 + (o.dy || 0), w, h);
    } else {
      ctx.fillStyle = rgb(assombrir(fond, 0.8)); ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(cx, cy - 70, 110, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx, cy + 210, 200, 150, 0, Math.PI, 0); ctx.fill();
    }
    ctx.restore();

    // Bandeau « JE SUIS INVITÉ ! » / « JE SUIS INVITÉE ! »
    const by = 1350;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 24;
    rondRect(ctx, 110, by - 92, L - 220, 132, 66);
    const gb = ctx.createLinearGradient(110, 0, L - 110, 0);
    gb.addColorStop(0, rgb(assombrir(or, 0.85))); gb.addColorStop(0.5, rgb(or)); gb.addColorStop(1, rgb(assombrir(or, 0.85)));
    ctx.fillStyle = gb; ctx.fill(); ctx.restore();
    // Taille ajustée pour que la phrase tienne toujours dans le bandeau.
    const texteBandeau = o.phrase || 'JE SUIS INVITÉ !';
    let taille = 76; ctx.font = `800 ${taille}px Inter, system-ui, sans-serif`;
    while (taille > 40 && ctx.measureText(texteBandeau).width > L - 300) { taille -= 2; ctx.font = `800 ${taille}px Inter, system-ui, sans-serif`; }
    ctx.fillStyle = rgb(assombrir(fond, 0.6));
    ctx.fillText(texteBandeau, L / 2, by);
    y = by + 110;
    if (o.prenom) {
      ctx.fillStyle = '#ffffff'; ctx.font = 'italic 600 54px Georgia, "Times New Roman", serif';
      ctx.fillText(String(o.prenom).slice(0, 40), L / 2, y); y += 66;
    }
    if (o.lieu) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = '500 34px Inter, system-ui, sans-serif';
      lignes(ctx, o.lieu, 920, 1).forEach((l) => ctx.fillText(l, L / 2, y)); y += 40;
    }

    // Pied : carte blanche avec QR vers l'événement
    const py = 1640, ph = 220;
    rondRect(ctx, 70, py, L - 140, ph, 36); ctx.fillStyle = '#ffffff'; ctx.fill();
    if (o.qr) { try { ctx.drawImage(o.qr, 96, py + 20, 180, 180); } catch (e) { /* QR indisponible */ } }
    ctx.textAlign = 'left'; ctx.fillStyle = rgb(assombrir(fond, 0.7));
    ctx.font = '800 44px Inter, system-ui, sans-serif'; ctx.fillText('Viens avec moi !', 310, py + 84);
    ctx.font = '500 32px Inter, system-ui, sans-serif'; ctx.fillStyle = '#3d4a42';
    ctx.fillText('Scanne le code pour t\'inscrire', 310, py + 132);
    ctx.fillText('sur Odyssée Event-Connect', 310, py + 172);
    ctx.textAlign = 'center';
    return canvas;
  }

  window.ODC_CADRE = { dessiner, phrase, genree, LARGEUR: L, HAUTEUR: H };
})();
