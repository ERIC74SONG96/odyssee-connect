/*
 * Odyssée Event-Connect · plan de salle d'un événement (page plan-salle.html)
 *
 * Page séparée de l'appli : dessiner la salle, placer les inscrits, suivre les arrivées, exporter.
 * Elle s'ouvre depuis l'espace organisateur avec la même connexion, et ne charge que js/data.js.
 * Droits vérifiés par la base (migration 062) : responsable et administrateur écrivent, le lecteur consulte.
 */
(function () {
  'use strict';
const $ = (i) => document.getElementById(i);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const borne = (v, a, b) => Math.max(a, Math.min(b, v));
const clone = (x) => JSON.parse(JSON.stringify(x));
const pl = (n, s) => `${n} ${s}${n > 1 ? 's' : ''}`;
const ELEMENTS = [['Scène', 400, 200], ['Buffet', 300, 90], ['Entrée', 160, 60], ['Piste de danse', 400, 300], ['Toilettes', 200, 150], ['Autre', 200, 150], ['Issue de secours', 220, 50], ['Vestiaire', 200, 120], ['Zone VIP', 400, 300], ['Obstacle', 90, 60], ['Plante', 60, 60], ['Podium', 200, 150], ['Sortie', 160, 60], ['Espace réservé', 250, 200]];
const DEGAGE = 100;   // centimètres laissés libres devant une issue de secours

// E : salle, objets (tables, zones, murs), invites. Dimensions en centimètres.
let E = { salle: { w: 1400, h: 900 }, objets: {}, invites: {} };
const D = window.ODC_DATA ? window.ODC_DATA.creer() : { mode: 'indisponible' };
const EV = decodeURIComponent(location.hash.slice(1));   // plan-salle.html#<identifiant de l'événement>
let role = null, infos = {}, liste = [];                 // liste : inscriptions actives, lues dans la base
const peutEcrire = () => role === 'owner' || role === 'admin' || role === 'staff';

/* ---------- Plan enregistré ↔ plan affiché ----------
 * Le plan enregistré ne contient ni nom ni coordonnées des inscrits : référence, table et chaise.
 * Tout ce qui vient de la base est contrôlé ici (nombres, formes, longueurs) avant d'être dessiné. */
const nb = (v, a, b, d) => { const n = Number(v); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d; };
const mot = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const MAX_CH = 60;   // chaises par table
const FORMES = ['ronde', 'rect', 'carree', 'haute', 'rangee'];
function objetSur(o, id) {
  if (!o || typeof o !== 'object' || !/^[a-z0-9]{1,30}$/i.test(id)) return null;
  const c = { id, k: o.k, x: nb(o.x, -30000, 50000, 100), y: nb(o.y, -30000, 50000, 100), o: nb(o.o, 0, 1e6, 0) };
  if (o.k === 'table') {   // L, l : dimensions choisies (cm) ; pos : chaises posées à la main, autour du centre, table non tournée
    const t = { ...c, f: FORMES.includes(o.f) ? o.f : 'ronde', n: Math.round(nb(o.n, 1, MAX_CH, 8)), a: nb(o.a, 0, 360, 0), g: nb(o.g, 1, 1.5, 1), nom: mot(o.nom, 30) || 'Table', v: !!o.v, vip: !!o.vip, pmr: !!o.pmr };
    if (o.L) t.L = Math.round(nb(o.L, 30, 3000, 180)); if (o.l) t.l = Math.round(nb(o.l, 30, 3000, 80));
    if (Array.isArray(o.pos) && o.pos.length === t.n && o.pos.every((q) => Array.isArray(q))) t.pos = o.pos.map((q) => [Math.round(nb(q[0], -3000, 3000, 0)), Math.round(nb(q[1], -3000, 3000, 0))]);
    return t;
  }
  if (o.k === 'zone') return { ...c, w: nb(o.w, 20, 20000, 100), h: nb(o.h, 20, 20000, 100), nom: mot(o.nom, 30) || 'Élément', e: !!o.e };
  if (o.k === 'mur') return { ...c, x2: nb(o.x2, -30000, 50000, 100), y2: nb(o.y2, -30000, 50000, 100) };
  return null;
}
function versPlan(e) {
  const p = { salle: { w: e.salle.w, h: e.salle.h }, objets: Object.fromEntries(Object.keys(e.objets).sort().map((i) => [i, objetSur(e.objets[i], i)])), places: {}, cats: {}, ajouts: {} };
  for (const i of Object.keys(e.invites).sort()) { const x = e.invites[i]; if (x.t) p.places[i] = [x.t, x.s]; if (x.ajout) p.ajouts[i] = { nom: x.nom, o: x.o, a: !!x.a, cat: x.cat || '' }; else if (x.catLibre) p.cats[x.ref] = x.cat || ''; }
  return p;
}
function depuisPlan(p) {
  const e = { salle: { w: 1400, h: 900 }, objets: {}, invites: {} }; p = p && typeof p === 'object' ? p : {};
  if (p.salle) e.salle = { w: nb(p.salle.w, 200, 20000, 1400), h: nb(p.salle.h, 200, 20000, 900) };
  for (const [id, o] of Object.entries(p.objets || {}).slice(0, 800)) { const x = objetSur(o, id); if (x) e.objets[id] = x; }
  let n = 0;
  for (const l of liste) {
    const libre = p.cats && Object.hasOwn(p.cats, l.reference), qui = mot(`${l.prenom || ''} ${l.nom || ''}`, 80) || l.reference, k = Math.round(nb(l.personnes, 1, 100, 1));
    for (let i = 0; i < k; i++) { const id = l.reference + '/' + i; e.invites[id] = { id, ref: l.reference, nom: i ? `${qui} (+${i})` : qui, g: k > 1 ? l.reference : null, t: null, s: 0, o: ++n, cat: libre ? mot(p.cats[l.reference], 30) : mot(l.categorie, 30), catLibre: !!libre, a: !!l.arrivee_le }; }
  }
  for (const [id, x] of Object.entries(p.ajouts || {}).slice(0, 500)) if (/^m-[a-z0-9]{1,30}$/.test(id) && x) e.invites[id] = { id, ref: null, ajout: true, nom: mot(x.nom, 80) || 'Invité', g: null, t: null, s: 0, o: 1e6 + nb(x.o, 0, 1e7, 0) % 1e6, cat: mot(x.cat, 30), a: !!x.a };
  const pris = new Set();
  for (const [id, v] of Object.entries(p.places || {})) { const x = e.invites[id]; if (!x || !Array.isArray(v) || !e.objets[v[0]] || e.objets[v[0]].k !== 'table') continue; const s = Math.round(nb(v[1], 0, MAX_CH - 1, 0)), c = v[0] + '/' + s; if (s >= e.objets[v[0]].n || pris.has(c)) continue; pris.add(c); x.t = v[0]; x.s = s; }
  return e;
}
const photo = () => clone(versPlan(E));
const net = (p) => versPlan(depuisPlan(p));   // même forme pour tous les plans : on peut comparer élément par élément
/* Fusion de deux plans partis du même point (base) : ce qui a changé ici (moi) est gardé, le reste vient de l'autre appareil (eux).
 * Couvre aussi la réponse perdue : si la base a déjà reçu ces changements, la fusion redonne le même plan. */
function fusionObjet(b, m, x) {   // même élément modifié des deux côtés ; forme, nombre et position des chaises vont ensemble
  const d = (u, v, k) => JSON.stringify(u[k]) !== JSON.stringify(v[k]), ens = ['f', 'n', 'pos'], moi = ens.some((k) => d(m, b, k)), f = {};
  for (const k of new Set([...Object.keys(m), ...Object.keys(x)])) { const src = (ens.includes(k) ? moi : d(m, b, k)) ? m : x; if (k in src) f[k] = src[k]; }
  return objetSur(f, m.id) || m;
}
function fusion(base, moi, eux) {
  const b = net(base), m = net(moi), x = net(eux), pareil = (u, v) => JSON.stringify(u) === JSON.stringify(v), f = { salle: pareil(m.salle, b.salle) ? x.salle : m.salle };
  for (const k of ['objets', 'cats', 'ajouts', 'places']) {
    const ici = {}, la = {};
    for (const i of new Set([...Object.keys(b[k]), ...Object.keys(m[k]), ...Object.keys(x[k])])) { if (!pareil(m[k][i], b[k][i])) { if (i in m[k]) ici[i] = k === 'objets' && b[k][i] && x[k][i] ? fusionObjet(b[k][i], m[k][i], x[k][i]) : m[k][i]; } else if (i in x[k]) la[i] = x[k][i]; }
    f[k] = { ...ici, ...la };   // les changements d'ici d'abord : ils gardent leur chaise
  }
  const pris = new Set(), places = {};
  for (const [i, [t, s0]] of Object.entries(f.places)) {   // chaise prise deux fois : une autre chaise de la même table, sinon « à placer »
    const o = f.objets[t]; if (!o || o.k !== 'table') continue; let s = s0;
    if (s >= o.n || pris.has(t + '/' + s)) { s = 0; while (s < o.n && (pris.has(t + '/' + s) || Object.values(f.places).some((v) => v[0] === t && v[1] === s))) s++; }
    if (s < o.n) { pris.add(t + '/' + s); places[i] = [t, s]; }
  }
  f.places = places; return f;
}
let mode = 'salle', selObj = null, selInv = null, libreCh = false, selCh = null, multi = false, lot = new Set(), tracer = false, zoom = 0, pret = false, drag = null, apercu = null;
let passe = [], futur = [], minToast = 0, filtre = 'tous';

/* ---------- Lecture du plan ---------- */
const objets = () => Object.values(E.objets).sort((a, b) => (a.o || 0) - (b.o || 0));
const tables = () => objets().filter((o) => o.k === 'table');
const invites = () => Object.values(E.invites).sort((a, b) => (a.o || 0) - (b.o || 0));
const assis = (t) => { const r = []; for (const p of Object.values(E.invites)) if (p.t === t.id && p.s < t.n) r[p.s] = p; return r; };
const libres = (t) => { const a = assis(t), r = []; for (let i = 0; i < t.n; i++) if (!a[i]) r.push(i); return r; };
const etatTable = (t, nb) => t.v || t.vip ? 'reservee' : nb >= t.n ? 'pleine' : nb ? 'partielle' : 'vide';
const TEINTE = { reservee: ['#2563c9', '#fff'], pleine: ['#0f6b43', '#fff'], partielle: ['#f2a024', '#14251d'], vide: ['#fff', '#14251d'] };
const CATS = ['#8e3b9c', '#2c7680', '#b3261e', '#7a5a2b', '#c2408b', '#4b4f9e'];
const categories = () => [...new Set(Object.values(E.invites).map((p) => p.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
const actif = () => (mode === 'invites' || mode === 'jour') && !sim;
let sim = null, etatVu = '', filtreJ = 'tous', parCat = false;
const estPlace = (p) => !!(p.t && E.objets[p.t] && p.s < E.objets[p.t].n);
const famille = (p) => (p.g ? invites().filter((x) => x.g === p.g) : [p]);

/* ---------- Autres salles ----------
 * La grande salle va de (0, 0) à (w, h). Une autre salle (annexe, terrasse…) est un élément « zone » dont
 * l'identifiant commence par « espace » : elle se pose hors de la grande salle et emporte ce qu'elle contient. */
const estEspace = (o) => !!o && o.k === 'zone' && o.id.startsWith('espace');
const espaces = () => objets().filter(estEspace);
const rectE = (o) => ({ x: o.x - o.w / 2, y: o.y - o.h / 2, w: +o.w, h: +o.h, id: o.id });
const salles = () => [{ x: 0, y: 0, w: E.salle.w, h: E.salle.h, id: null }, ...espaces().map(rectE)];
const versRect = (r, x, y) => [borne(x, r.x, r.x + r.w), borne(y, r.y, r.y + r.h)];
function salleDe(x, y) {   // la salle qui contient ce point, sinon la plus proche
  let m = null, dm = Infinity; for (const r of salles()) { const [a, b] = versRect(r, x, y), d = Math.hypot(a - x, b - y); if (d < dm) { m = r; dm = d; } } return m;
}
const contraint = (x, y) => versRect(salleDe(x, y), x, y);
const milieu = (o) => (o.k === 'mur' ? [(o.x + o.x2) / 2, (o.y + o.y2) / 2] : [o.x, o.y]);
const contenu = (e) => objets().filter((o) => !estEspace(o) && salleDe(...milieu(o)).id === e.id);
function decaler(l, dx, dy) { for (const o of l) { o.x += dx; o.y += dy; if (o.k === 'mur') { o.x2 += dx; o.y2 += dy; } } }
/* Deux salles ne se recouvrent jamais : celle qu'on pose est poussée au plus court, sinon à droite de tout. */
function degager(e, dedans) {
  const autres = salles().filter((r) => r.id !== e.id), x0 = e.x, y0 = e.y, gene = () => { const r = rectE(e); return autres.find((b) => r.x < b.x + b.w - .5 && b.x < r.x + r.w - .5 && r.y < b.y + b.h - .5 && b.y < r.y + r.h - .5); };
  const r0 = rectE(e), ecart = (b) => [b.x > r0.x + r0.w ? b.x - r0.x - r0.w : Math.min(0, b.x + b.w - r0.x), b.y > r0.y + r0.h ? b.y - r0.y - r0.h : Math.min(0, b.y + b.h - r0.y)];   // 10 m au plus de la salle la plus proche
  const [vx, vy] = autres.map(ecart).sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0]; e.x += Math.sign(vx) * Math.max(0, Math.abs(vx) - 1000); e.y += Math.sign(vy) * Math.max(0, Math.abs(vy) - 1000);
  for (let i = 0, b; i < 12 && (b = gene()); i++) { const r = rectE(e), d = [[b.x - r.w - r.x, 0], [b.x + b.w - r.x, 0], [0, b.y - r.h - r.y], [0, b.y + b.h - r.y]].sort((p, s) => Math.abs(p[0] + p[1]) - Math.abs(s[0] + s[1]))[0]; e.x += d[0]; e.y += d[1]; }
  if (gene()) { e.x = Math.max(...autres.map((b) => b.x + b.w)) + e.w / 2; e.y = e.h / 2; }
  decaler(dedans, e.x - x0, e.y - y0);
}
/* Salle où vont les prochains ajouts : celle qui est choisie, ou celle de l'élément choisi. */
const salleActive = () => { const o = selObj && E.objets[selObj]; return estEspace(o) ? rectE(o) : o ? salleDe(...milieu(o)) : salles()[0]; };
/* Partie visible du plan : la grande salle seule, ou toutes les salles avec une marge pour les déplacer. */
function cadre() {
  if (drag && drag.cadre) return drag.cadre; const l = salles(); if (l.length < 2) return l[0];
  const m = mode === 'salle' ? 150 : 20, x = Math.min(...l.map((r) => r.x)) - m, y = Math.min(...l.map((r) => r.y)) - m;
  return { x, y, w: Math.max(...l.map((r) => r.x + r.w)) + m - x, h: Math.max(...l.map((r) => r.y + r.h)) + m - y };
}

const rond = (t) => t.f === 'ronde' || t.f === 'haute';
/* Issue de secours : collée au mur le plus proche ; signalée si une table, une chaise ou un élément est trop près. */
function auMur(o, x, y) {
  const { x: X, y: Y, w, h } = salleDe(x, y), d = [x - X, X + w - x, y - Y, Y + h - y], m = Math.min(...d); if (m > 90) return; const c = d.indexOf(m), L = Math.max(o.w, o.h), P = Math.min(o.w, o.h);
  if (c < 2) { o.w = P; o.h = L; o.x = X + (c ? w - P / 2 - 12 : P / 2 + 12); o.y = Y + borne(o.y - Y, L / 2 + 12, h - L / 2 - 12); } else { o.w = L; o.h = P; o.y = Y + (c === 3 ? h - P / 2 - 12 : P / 2 + 12); o.x = X + borne(o.x - X, L / 2 + 12, w - L / 2 - 12); }
}
function genee(o) {
  const loin = (x, y) => Math.hypot(Math.max(0, Math.abs(x - o.x) - o.w / 2), Math.max(0, Math.abs(y - o.y) - o.h / 2));
  return objets().some((b) => {
    if (b.id === o.id || b.e || estEspace(b) || b.nom === 'Entrée' || b.nom === 'Sortie') return false;
    if (b.k === 'table') { const g = chaises(b); return loin(b.x, b.y) < DEGAGE + (g.r || Math.min(g.L, g.H) / 2) || g.c.some(([x, y]) => loin(b.x + x, b.y + y) < DEGAGE + 25); }
    if (b.k === 'zone') return Math.abs(b.x - o.x) < (b.w + o.w) / 2 + DEGAGE && Math.abs(b.y - o.y) < (b.h + o.h) / 2 + DEGAGE;
    for (let i = 0; i <= 40; i++) if (loin(b.x + (b.x2 - b.x) * i / 40, b.y + (b.y2 - b.y) * i / 40) < 20) return true;
    return false;
  });
}

function chaises(t) {   // c : chaises autour du centre ; d : sens du dossier ; auto : chaises rangées, table non tournée
  let c = [], L, H, r = 0;
  if (rond(t)) {
    const pas = t.f === 'haute' ? 58 : 72; r = t.L ? t.L / 2 : Math.max(t.f === 'haute' ? 74 : 95, t.n * pas / (2 * Math.PI)) * (t.g || 1) - 36;
    for (let i = 0; i < t.n; i++) { const a = -Math.PI / 2 + 2 * Math.PI * i / t.n; c.push([(r + 36) * Math.cos(a), (r + 36) * Math.sin(a)]); }
  } else if (t.f === 'rangee') { L = t.L || t.n * 60; H = t.l || 34; for (let i = 0; i < t.n; i++) c.push([-L / 2 + L * (i + .5) / t.n, -H / 2 - 29]); }
  else if (t.f === 'rect') {
    const haut = Math.ceil(t.n / 2), bas = t.n - haut; L = t.L || Math.max(120, haut * 72) * (t.g || 1); H = t.l || 80 + 60 * ((t.g || 1) - 1);
    for (let i = 0; i < haut; i++) c.push([-L / 2 + L * (i + .5) / haut, -H / 2 - 32]);
    for (let i = 0; i < bas; i++) c.push([-L / 2 + L * (i + .5) / bas, H / 2 + 32]);
  } else {
    const cote = Math.max(90, Math.ceil(t.n / 4) * 76) * (t.g || 1), q = [0, 1, 2, 3].map((k) => Math.floor(t.n / 4) + (k < t.n % 4 ? 1 : 0)); L = t.L || cote; H = t.l || t.L || cote;
    q.forEach((m, k) => { for (let i = 0; i < m; i++) { const f = (i + .5) / m - .5; c.push([[f * L, -H / 2 - 32], [L / 2 + 32, f * H], [-f * L, H / 2 + 32], [-L / 2 - 32, -f * H]][k]); } });
  }
  const auto = c; if (t.pos && t.pos.length === t.n) c = t.pos;
  const a = rond(t) ? 0 : (t.a || 0) * Math.PI / 180, d = c.map(([x, y]) => rond(t) ? Math.atan2(y, x) : a + (t.f !== 'rangee' && Math.abs(x) - L / 2 > Math.abs(y) - H / 2 ? (x > 0 ? 0 : Math.PI) : y > 0 ? Math.PI / 2 : -Math.PI / 2));
  const fin = c.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]), ray = Math.max(rond(t) ? r + 64 : Math.hypot(L, H) / 2 + 60, ...(t.pos ? c.map(([x, y]) => Math.hypot(x, y) + 30) : []));
  return rond(t) ? { c: fin, d, auto, r, ray } : { c: fin, d, auto, L, H, ray };
}
/* Change le nombre de chaises en gardant celles qui ont été posées à la main. */
function nChaises(o, n) {
  n = borne(Math.round(n) || 1, 1, MAX_CH);
  if (o.pos) { o.pos = o.pos.slice(0, n); while (o.pos.length < n) { const [x, y] = o.pos[o.pos.length - 1] || [0, 0]; o.pos.push([borne(x + 62, -3000, 3000), y]); } }
  o.n = n; reduire(o);
}
function enleverChaise(o, i) {   // cette chaise précisément : les autres personnes gardent la leur
  if (o.n < 2 || i === null || i >= o.n) return; const g = o.pos || chaises(o).auto.map((q) => q.map(Math.round));
  for (const p of Object.values(E.invites)) if (p.t === o.id) { if (p.s === i) { p.t = null; p.s = 0; } else if (p.s > i) p.s--; }
  o.pos = g.filter((_, j2) => j2 !== i); o.n--;
}
const initiales = (n) => n.replace(/ \(\+\d+\)$/, '').split(/\s+/).filter(Boolean).slice(0, 2).map((m) => m[0]).join('').toUpperCase();
const court = (n) => { const s = / \((\+\d+)\)$/.exec(n), m = n.split(/\s+/)[0]; return (m.length > 9 ? m.slice(0, 8) + '…' : m) + (s ? ' ' + s[1] : ''); };

/* ---------- Dessin ---------- */
const F = 'font-family="Inter,system-ui,sans-serif" text-anchor="middle"';
/* Décor vu de dessus, selon le nom de l'élément. */
function decor(o) {
  const n = norme(o.nom), x = o.x - o.w / 2, y = o.y - o.h / 2, w = +o.w, h = +o.h, cadre = (f, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${f}" stroke="${c}" stroke-width="3"/>`; let d = '';
  if (/^(scene|podium)/.test(n)) { for (let v = y + 25; v < y + h - 5; v += 25) d += `M${x + 4} ${v}H${x + w - 4}`; return cadre('#dfb082', '#9a6a3c') + `<path d="${d}" stroke="#c59261" stroke-width="2.5"/>`; }
  if (/^piste/.test(n)) { let c = ''; const k = Math.max(50, Math.min(w, h) / 5); for (let i = 0; i * k < w; i++) for (let j2 = 0; j2 * k < h; j2++) if ((i + j2) % 2) c += `<rect x="${x + i * k}" y="${y + j2 * k}" width="${Math.min(k, w - i * k)}" height="${Math.min(k, h - j2 * k)}" fill="#dcd3ea"/>`; return cadre('#eee9f5', '#a99bc4') + c; }
  if (/^buffet|^bar/.test(n)) { const long = w >= h, m = Math.floor((long ? w : h) / 62); for (let i = 0; i < m; i++) { const u = (i + .5) / m, cx = long ? x + w * u : x + w * .28, cy = long ? y + h * .26 : y + h * u; d += `<circle cx="${cx}" cy="${cy}" r="17" fill="#fff" stroke="#b9a37c" stroke-width="2.5"/><circle cx="${cx}" cy="${cy}" r="10" fill="${['#e2803a', '#7fa650', '#d9b23c', '#b5523b'][i % 4]}"/>`; } return cadre('#f7ecd6', '#b9a37c') + d; }
  if (/^plante/.test(n)) { const R = Math.min(w, h) / 2; for (let i = 0; i < 8; i++) d += `<ellipse cx="${+o.x}" cy="${o.y - R * .55}" rx="${R * .22}" ry="${R * .5}" fill="${i % 2 ? '#3f9a5a' : '#2c7d45'}" transform="rotate(${i * 45} ${+o.x} ${+o.y})"/>`; return `<circle cx="${+o.x}" cy="${+o.y}" r="${R}" fill="#e4f3ea"/>${d}<circle cx="${+o.x}" cy="${+o.y}" r="${R * .2}" fill="#7a5a2b"/>`; }
  if (/^obstacle/.test(n)) { for (let v = 20; v < w + h; v += 20) d += `M${x + Math.min(v, w)} ${y + Math.max(0, v - w)}L${x + Math.max(0, v - h)} ${y + Math.min(v, h)}`; return cadre('#d5dbd7', '#7d8b84') + `<path d="${d}" stroke="#a5b1ab" stroke-width="3"/>`; }
  if (/^(zone|espace)/.test(n)) return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${/vip/.test(n) ? '#e8effc' : '#eaf5e4'}" stroke="${/vip/.test(n) ? '#2563c9' : '#5c9a4a'}" stroke-width="4" stroke-dasharray="14 10"/>`;
  if (/^(entree|sortie)/.test(n)) return cadre('#f3e2cb', '#9a6a3c');
  return cadre('#e9eeeb', '#a9b8b0');
}
const coupe = (t, n) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
function nomEntier(p, x, y, cx, cy, cote) {   // table en grand : prénom, puis le reste du nom
  const m = p.nom.split(' '), l = [coupe(m[0], 9), coupe(m.slice(1).join(' '), 10)], lat = cote && Math.abs(cx) > Math.abs(cy) * 1.3, y0 = lat ? y - 2 : cy < -10 ? y - 58 : y + 51, x0 = lat ? x + Math.sign(cx) * 44 : x;
  return l.map((t, i) => `<text font-family="Inter,system-ui,sans-serif" text-anchor="${lat ? (cx > 0 ? 'start' : 'end') : 'middle'}" x="${x0}" y="${y0 + i * 17}" font-size="${i ? 13 : 16}" font-weight="${i ? 500 : 700}" fill="#14251d" stroke="#fff" stroke-width="4" paint-order="stroke">${esc(t)}</text>`).join('');
}
function dessin(z, op = {}) {
  const { w, h } = E.salle, lc = categories(), choisi = op.seul ? E.invites[selL] : selInv && E.invites[selInv];
  let s = op.seul ? '' : `<rect x="6" y="6" width="${w - 12}" height="${h - 12}" fill="#fff" stroke="#8fa198" stroke-width="12"/>`;
  if (grille && !op.seul) for (let x = 100; x < w; x += 100) s += `<path d="M${x} 12V${h - 12}" stroke="#e6ece8" stroke-width="1.5"/>`;
  if (grille && !op.seul) for (let y = 100; y < h; y += 100) s += `<path d="M12 ${y}H${w - 12}" stroke="#e6ece8" stroke-width="1.5"/>`;
  const prise = mode === 'salle' && !tracer ? 'class="prise"' : '';
  for (const o of op.seul ? [] : espaces()) {
    const r = rectE(o), sel = o.id === selObj && mode === 'salle'; let d = '';
    if (grille) { for (let x = 100; x < r.w; x += 100) d += `M${r.x + x} ${r.y + 12}V${r.y + r.h - 12}`; for (let y = 100; y < r.h; y += 100) d += `M${r.x + 12} ${r.y + y}H${r.x + r.w - 12}`; }
    s += `<g ${prise} data-obj="${esc(o.id)}"><rect x="${r.x + 6}" y="${r.y + 6}" width="${r.w - 12}" height="${r.h - 12}" fill="#fff" stroke="${sel ? '#f2a024' : '#8fa198'}" stroke-width="12"/><path d="${d}" stroke="#e6ece8" stroke-width="1.5"/><text font-family="Inter,system-ui,sans-serif" x="${r.x + 24}" y="${r.y + 46}" font-size="${borne((r.w - 48) / (o.nom.length * .62), 12, 30)}" font-weight="700" fill="#55645c">${esc(o.nom)}</text></g>`;
    if (sel) s += `<circle class="prise" data-coin cx="${r.x + r.w}" cy="${r.y + r.h}" r="${18 / z}" fill="#f2a024" stroke="#fff" stroke-width="3"/>`;
  }
  for (const o of op.seul ? [] : objets().filter((x) => x.k !== 'table' && !estEspace(x))) {
    const sel = o.id === selObj && mode === 'salle';
    if (o.k === 'mur') {
      s += `<g ${prise} data-obj="${esc(o.id)}"><path d="M${+o.x} ${+o.y}L${+o.x2} ${+o.y2}" stroke="transparent" stroke-width="50"/><path d="M${+o.x} ${+o.y}L${+o.x2} ${+o.y2}" stroke="${sel ? '#f2a024' : '#8fa198'}" stroke-width="12" stroke-linecap="round"/></g>`;
      if (sel) s += [[o.x, o.y, 1], [o.x2, o.y2, 2]].map(([x, y, b]) => `<circle class="prise" data-bout="${b}" cx="${+x}" cy="${+y}" r="${18 / z}" fill="#f2a024" stroke="#fff" stroke-width="3"/>`).join('');
    } else {
      const debout = o.h > o.w * 1.6, tv = borne((debout ? o.h : o.w) / (String(o.nom).length * .62), 16, 38), mal = o.e && genee(o);
      if (o.e && !op.papier) s += `<rect x="${o.x - o.w / 2 - DEGAGE}" y="${o.y - o.h / 2 - DEGAGE}" width="${o.w + 2 * DEGAGE}" height="${o.h + 2 * DEGAGE}" rx="20" fill="${mal ? '#fbe3e1' : '#eaf7ef'}" stroke="${mal ? '#b3261e' : '#0b8a4b'}" stroke-width="3" stroke-dasharray="12 10"/>`;
      s += `<g ${prise} data-obj="${esc(o.id)}">${o.e ? `<rect x="${o.x - o.w / 2}" y="${o.y - o.h / 2}" width="${+o.w}" height="${+o.h}" rx="8" fill="#0b8a4b"/>` : decor(o)}${sel ? `<rect x="${o.x - o.w / 2}" y="${o.y - o.h / 2}" width="${+o.w}" height="${+o.h}" rx="8" fill="none" stroke="#f2a024" stroke-width="8"/>` : ''}<text ${F} x="${+o.x}" y="${o.y + tv * .35}" font-size="${tv}" font-weight="600" fill="${o.e ? '#fff' : '#3c4c44'}"${debout ? ` transform="rotate(-90 ${+o.x} ${+o.y})"` : ''} stroke="${o.e ? 'none' : '#fff'}" stroke-width="5" stroke-opacity=".75" paint-order="stroke">${/^(plante|obstacle)$/i.test(o.nom) ? '' : esc(o.nom)}</text></g>`;
      if (sel) s += `<circle class="prise" data-coin cx="${o.x + o.w / 2}" cy="${o.y + o.h / 2}" r="${18 / z}" fill="#f2a024" stroke="#fff" stroke-width="3"/>`;
    }
  }
  // Pendant un déplacement : les places libres ressortent, les tables pleines s'effacent.
  const enMain = actif() && !op.papier && !op.seul && (drag && drag.type === 'inv' && drag.bouge ? E.invites[drag.id] : multi && lot.size ? { t: null } : choisi);
  if (enMain) for (const t of tables()) {   // halos d'abord, pour ne jamais couvrir une table voisine
    if (t.id === enMain.t || !libres(t).length) continue; const g = chaises(t), st = 'fill="#e4f3ea" stroke="#0f6b43" stroke-width="3" stroke-dasharray="10 8"', dw = t.f === 'carree' ? 65 : 10;
    s += `<g data-table="${esc(t.id)}">` + (rond(t) ? `<circle cx="${+t.x}" cy="${+t.y}" r="${g.ray + 8}" ${st}/>` : `<rect x="${t.x - g.L / 2 - dw}" y="${t.y - g.H / 2 - 65}" width="${g.L + 2 * dw}" height="${g.H + 130}" rx="24" transform="rotate(${+t.a || 0} ${+t.x} ${+t.y})" ${st}/>`) + '</g>';
  }
  for (const t of op.seul ? [op.seul] : tables()) {
    const g = chaises(t), qui = assis(t), sel = t.id === selObj && mode === 'salle', nb = qui.filter(Boolean).length, [fond, enc] = op.public ? ['#0f6b43', '#fff'] : TEINTE[etatTable(t, nb)], cpt = op.public ? '' : `${nb}/${+t.n}`;
    const trait = `fill="${fond}" stroke="${sel ? '#14251d' : fond === '#fff' ? '#8fa198' : fond}" stroke-width="${sel ? 8 : 3}"`, ici = enMain && enMain.t === t.id;
    s += `<g${enMain && nb >= t.n && !ici ? ' opacity=".45"' : mode === 'jour' && etatVu && !enMain && etatTable(t, nb) !== etatVu ? ' opacity=".22"' : ''}><g ${prise} data-obj="${esc(t.id)}" data-table="${esc(t.id)}">`;
    s += rond(t) ? `<circle cx="${+t.x}" cy="${+t.y}" r="${g.r}" ${trait}/>` : `<rect x="${t.x - g.L / 2}" y="${t.y - g.H / 2}" width="${g.L}" height="${g.H}" rx="8" transform="rotate(${+t.a || 0} ${+t.x} ${+t.y})" ${trait}/>`;
    const nom = String(t.nom), tn = borne(104 / (Math.max(nom.length, 5) * .56), 12, 24);
    const bas = t.f === 'rect' && (t.vip || t.pmr) ? 11 : 0, pmr = `${t.vip ? 'VIP' : ''}${t.vip && t.pmr ? ' · ' : ''}${t.pmr ? 'PMR' : ''}`;
    if (t.f === 'rangee') s += `<text ${F} x="${+t.x}" y="${t.y + 7}" font-size="19" font-weight="600" fill="${enc}"${t.a ? ` transform="rotate(${t.a > 90 && t.a <= 270 ? t.a - 180 : +t.a} ${+t.x} ${+t.y})"` : ''}>${esc(nom)}  ${cpt}</text></g>`;
    else s += `<text ${F} x="${+t.x}" y="${t.y - (t.f === 'haute' ? 2 : 6) - bas}" font-size="${t.f === 'haute' ? 13 : tn}" font-weight="600" fill="${enc}">${esc(nom)}</text><text ${F} x="${+t.x}" y="${t.y + (t.f === 'haute' ? 20 : 26) - bas}" font-size="${t.f === 'haute' ? 20 : 30}" font-weight="700" fill="${enc}">${cpt}</text>${pmr ? `<text ${F} x="${+t.x}" y="${t.y + (t.f === 'haute' ? 33 : 42) - bas}" font-size="14" font-weight="600" fill="${enc}">${pmr}</text>` : ''}</g>`;
    g.c.forEach(([cx, cy], i) => {
      const p = op.public ? null : qui[i], x = t.x + cx, y = t.y + cy, or = p && (multi ? lot.has(p.id) : choisi && (p.id === choisi.id || (choisi.g && p.g === choisi.g))), trouve = p && q && norme(p.nom).includes(q);
      const plein = or || trouve, cf = parCat && p && mode !== 'export' ? (p.cat ? CATS[lc.indexOf(p.cat) % 6] : '#6d7b73') : fond === '#fff' ? '#0f6b43' : fond, ce = parCat && mode !== 'export' ? '#fff' : enc;
      s += `<g ${actif() && p ? 'class="prise"' : prise} data-obj="${esc(t.id)}" data-table="${esc(t.id)}" data-chaise="${i}"${p ? ` data-inv="${esc(p.id)}"` : ''}><title>${p ? esc(p.nom) : 'Chaise libre'}</title><rect x="${x + 25}" y="${y - 19}" width="9" height="38" rx="4" fill="${op.public || !p ? '#a9b8b0' : plein ? '#14251d' : cf}" transform="rotate(${g.d[i] * 180 / Math.PI} ${x} ${y})"/><circle cx="${x}" cy="${y}" r="25" fill="${plein ? '#ffd84d' : p ? cf : enMain ? '#bfe6cf' : '#eef2f0'}" stroke="${libreCh && t.id === selObj && i === selCh ? '#d6336c' : plein ? '#14251d' : p ? '#fff' : enMain ? '#0f6b43' : '#a9b8b0'}" stroke-width="3"/>`;
      if (p) s += `<text ${F} x="${x}" y="${y + 7.5}" font-size="21" font-weight="600" fill="${plein ? '#14251d' : fond === '#fff' ? '#fff' : ce}">${op.nums ? i + 1 : op.papier && !op.noms ? '' : esc(initiales(p.nom))}</text>${(op.papier ? op.arr : mode === 'jour') && p.a ? `<circle cx="${x + 19}" cy="${y - 19}" r="12" fill="#fff" stroke="#0f6b43" stroke-width="3"/><path d="M${x + 13} ${y - 19}l4 5 8-9" fill="none" stroke="#0f6b43" stroke-width="3.5"/>` : ''}${op.seul ? nomEntier(p, x, y, cx, cy, rond(t) || t.f === 'carree') : (op.papier ? op.noms : z >= .7) ? `<text ${F} x="${x}" y="${cy < -10 ? y - 42 : y + 52}" font-size="16" font-weight="500" fill="#14251d" stroke="#fff" stroke-width="4" paint-order="stroke">${esc(court(p.nom))}</text>` : ''}`;
      else if (op.nums) s += `<text ${F} x="${x}" y="${y + 7.5}" font-size="21" fill="#55645c">${i + 1}</text>`;
      s += '</g>';
    });
    s += '</g>';
  }
  if (op.seul) return s;
  for (const g of guides) s += `<path d="${g}" stroke="#d6336c" stroke-width="${2 / z}" stroke-dasharray="${8 / z} ${6 / z}"/>`;
  if (apercu) s += `<path d="M${apercu.x} ${apercu.y}L${apercu.x2} ${apercu.y2}" stroke="#f2a024" stroke-width="12" stroke-linecap="round"/>`;
  return s;
}
/* Vue 3D : projection isométrique dessinée en SVG, à regarder seulement. */
let v3 = false, tour = 0, grille = true, guides = [];
const en3d = () => v3 && mode !== 'export';
const taille3 = () => { const { w, h } = cadre(); return tour % 2 ? [h, w] : [w, h]; };
function dessin3d() {
  const { x: X0, y: Y0, w, h } = cadre(), [, H] = taille3(), C = .866, lc = categories();
  const rot = (a, b) => { const x = a - X0, y = b - Y0; return [[x, y], [h - y, x], [w - x, h - y], [y, w - x]][tour]; }, pt = (x, y, z) => { const [a, b] = rot(x, y); return [(a - b) * C + H * C + 40, (a + b) * .5 - z + 230]; };
  const f = (l) => l.map((q) => q.map((v) => v.toFixed(1)).join(',')).join(' '), prof = (x, y) => { const [a, b] = rot(x, y); return a + b; };
  const poly = (l, c, st = '') => `<polygon points="${f(l)}" fill="${c}" ${st}/>`;
  const prisme = (b, z0, z1, c, op = 1) => {   // faces tournées vers nous, puis le dessus
    let t = `<g opacity="${op}">`; const m = b.length, cx = b.reduce((n, q) => n + q[0], 0) / m, cy = b.reduce((n, q) => n + q[1], 0) / m, pc = prof(cx, cy);
    b.forEach((q, i) => { const n = b[(i + 1) % m], mx = (q[0] + n[0]) / 2, my = (q[1] + n[1]) / 2; if (prof(mx, my) < pc - .01) return; const l = [pt(...q, z0), pt(...n, z0), pt(...n, z1), pt(...q, z1)], [ra] = rot(mx, my), [rc] = rot(cx, cy); t += poly(l, c) + poly(l, '#0a1a12', `opacity="${ra > rc ? .3 : .16}"`); });
    return t + poly(b.map((q) => pt(...q, z1)), c) + '</g>';
  };
  const carre = (x, y, l, p, a = 0) => { const co = Math.cos(a), si = Math.sin(a); return [[-l / 2, -p / 2], [l / 2, -p / 2], [l / 2, p / 2], [-l / 2, p / 2]].map(([u, v]) => [x + u * co - v * si, y + u * si + v * co]); };
  const rondP = (x, y, R) => Array.from({ length: 22 }, (_, i) => [x + R * Math.cos(i * Math.PI / 11), y + R * Math.sin(i * Math.PI / 11)]);
  const txt = (x, y, z, t, k, c = '#14251d') => { const [a, b] = pt(x, y, z); return `<text ${F} x="${a}" y="${b}" font-size="${k}" font-weight="700" fill="${c}" stroke="#fff" stroke-width="6" paint-order="stroke">${esc(t)}</text>`; };
  let s = '';
  for (const r of salles().sort((a, b) => prof(a.x + a.w / 2, a.y + a.h / 2) - prof(b.x + b.w / 2, b.y + b.h / 2))) {
    const x1 = r.x + r.w, y1 = r.y + r.h; let d = ''; s += poly([pt(r.x, r.y, 0), pt(x1, r.y, 0), pt(x1, y1, 0), pt(r.x, y1, 0)], '#f4ead9', 'stroke="#8fa198" stroke-width="4"');
    if (grille) { for (let x = r.x + 100; x < x1; x += 100) d += `M${pt(x, r.y, 0)}L${pt(x, y1, 0)}`; for (let y = r.y + 100; y < y1; y += 100) d += `M${pt(r.x, y, 0)}L${pt(x1, y, 0)}`; s += `<path d="${d}" stroke="#e4d6be" stroke-width="2"/>`; }
    for (const [a, b] of [[[r.x, r.y], [x1, r.y]], [[x1, r.y], [x1, y1]], [[x1, y1], [r.x, y1]], [[r.x, y1], [r.x, r.y]]]) if (prof((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) < prof(r.x + r.w / 2, r.y + r.h / 2)) s += poly([pt(...a, 0), pt(...b, 0), pt(...b, 170), pt(...a, 170)], '#dfe7e2', 'stroke="#8fa198" stroke-width="3" opacity=".9"');
  }
  const L = [], noms = [];
  for (const o of objets()) {
    if (estEspace(o)) { noms.push(txt(o.x, o.y - o.h / 2 + 30, 6, o.nom, 30, '#3c4c44')); continue; }
    if (o.k === 'mur') { for (let i = 0; i < 6; i++) { const u = i / 6, v = (i + 1) / 6, q = (k) => [o.x + (o.x2 - o.x) * k, o.y + (o.y2 - o.y) * k]; L.push([prof(...q((u + v) / 2)), poly([pt(...q(u), 0), pt(...q(v), 0), pt(...q(v), 130), pt(...q(u), 130)], '#b8c6be', 'stroke="#8fa198" opacity=".85"')]); } continue; }
    if (o.k === 'zone') {
      const n = norme(o.nom), [z, c] = /^(scene|podium)/.test(n) ? [45, '#c98d55'] : /^buffet|^bar/.test(n) ? [90, '#f0dcb4'] : /^obstacle/.test(n) ? [170, '#b8c3bd'] : /^plante/.test(n) ? [40, '#a8703f'] : [4, o.e ? '#0b8a4b' : /^piste/.test(n) ? '#d8cbec' : /vip/.test(n) ? '#cfe0fb' : /^espace/.test(n) ? '#d5ecca' : /^(entree|sortie)/.test(n) ? '#d9a56f' : '#d5dbd7'];
      const R = salleDe(o.x, o.y), [x0, y0] = versRect(R, o.x - o.w / 2, o.y - o.h / 2), [x1, y1] = versRect(R, o.x + o.w / 2, o.y + o.h / 2), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      let g = prisme(carre(cx, cy, x1 - x0, y1 - y0), 0, z, c);
      if (/^plante/.test(n)) { const [a, b] = pt(cx, cy, 90); g += [[0, 0], [-20, 14], [20, 14], [-12, -18], [12, -18]].map(([u, v], i) => `<circle cx="${a + u}" cy="${b + v}" r="24" fill="${i % 2 ? '#3f9a5a' : '#2c7d45'}"/>`).join(''); } else if (!/^obstacle/.test(n)) noms.push(txt(cx, cy, z + 6, o.nom, 30, '#3c4c44'));
      L.push([z < 10 ? -1e6 + prof(cx, cy) : prof(cx, cy), g]); continue;
    }
    const g = chaises(o), qui = assis(o), nb = qui.filter(Boolean).length, [fond] = TEINTE[etatTable(o, nb)], a = (o.a || 0) * Math.PI / 180, haut = o.f === 'haute' ? 110 : 75;
    if (o.f !== 'rangee') { const b = rond(o) ? rondP(o.x, o.y, g.r) : carre(o.x, o.y, g.L, g.H, a); L.push([prof(o.x, o.y), prisme(rond(o) ? rondP(o.x, o.y, g.r * .3) : carre(o.x, o.y, g.L * .8, g.H * .6, a), 0, haut - 8, '#c9d2cd') + prisme(b, haut - 8, haut, fond === '#fff' ? '#fdfdfb' : fond)]); }
    g.c.forEach(([cx, cy], i) => {
      const x = o.x + cx, y = o.y + cy, p = qui[i], an = g.d[i], sg = o.f === 'haute' ? 75 : 45, dx = Math.cos(an) * 17, dy = Math.sin(an) * 17; const dossier = prisme(carre(x + dx, y + dy, 6, 38, an), sg, sg + 45, '#7d9086'), assise = prisme(carre(x, y, 40, 40, an), sg - 6, sg, '#94a69c') + '';
      let corps = ''; if (p) { const cl = parCat ? (p.cat ? CATS[lc.indexOf(p.cat) % 6] : '#6d7b73') : fond === '#fff' ? '#0f6b43' : fond, [u, v] = pt(x, y, sg), nt = fond === '#f2a024' && !parCat ? '#14251d' : '#fff'; corps = `<path d="M${u - 17} ${v}v-26q0-14 17-14t17 14v26z" fill="${cl}"/><circle cx="${u}" cy="${v - 56}" r="17" fill="${cl}" stroke="#fff" stroke-width="2.5"/><text ${F} x="${u}" y="${v - 51}" font-size="14" font-weight="700" fill="${nt}">${esc(initiales(p.nom))}</text>`; }
      const pied = prisme(carre(x, y, 26, 26, an), 0, sg - 6, '#b4c1ba'), devant = prof(x + dx, y + dy) > prof(x, y); L.push([prof(x, y), pied + (devant ? assise + corps + dossier : dossier + assise + corps)]);
    });
    noms.push(txt(o.x, o.y, haut + (o.f === 'rangee' ? 60 : 6), `${o.nom} · ${nb}/${o.n}`, 26));
  }
  return s + L.sort((a, b) => a[0] - b[0]).map((q) => q[1]).join('') + noms.join('');
}
const dims = () => { if (mode === 'export') return [2970, 2100]; if (!en3d()) { const c = cadre(); return [c.w, c.h]; } const [W, H] = taille3(); return [(W + H) * .866 + 80, (W + H) * .5 + 260]; };
const ajuste = () => { const d = $('defile'), [w, h] = dims(); return Math.min((d.clientWidth - 32) / w, (d.clientHeight - 32) / h); };
function rendrePlan() {
  const vrai = E; if (sim) E = sim;   // pendant une simulation, le plan montre le résultat proposé sans rien enregistrer
  const z = zoom || borne(ajuste(), .01, 2), v = $('sol'), [w, h] = dims();
  const c0 = mode === 'export' || en3d() ? { x: 0, y: 0 } : cadre(); v.setAttribute('viewBox', `${c0.x} ${c0.y} ${w} ${h}`); v.setAttribute('width', w * z); v.setAttribute('height', h * z);
  v.classList.toggle('mur', tracer); v.innerHTML = mode === 'export' ? feuille() : en3d() ? dessin3d() : dessin(z); E = vrai;
  const b = $('z-3d'); b.hidden = mode === 'export'; b.setAttribute('aria-pressed', v3); $('z-tour').hidden = !en3d(); $('z-grille').hidden = mode === 'export'; $('z-grille').setAttribute('aria-pressed', grille);
  $('z-tout').textContent = zoom ? `Tout voir (${Math.round(z * 100)} %)` : 'Tout voir'; autour();
  $('vide').hidden = !pret || objets().length > 0 || mode === 'export';
}

/* Actions rapides sous l'élément choisi, et petite carte quand le plan dépasse l'écran. */
function autour() {
  const d = $('defile'), f = $('flot'), m = $('mini'), o = mode === 'salle' && !en3d() && !drag && selObj && E.objets[selObj], sv = $('sol').getBoundingClientRect(), pr = d.parentElement.getBoundingClientRect(), dr = d.getBoundingClientRect(), k = sv.width / dims()[0];
  const { x: ox, y: oy } = cadre(); f.hidden = !o;
  if (o) {
    f.innerHTML = (o.k === 'table' ? '<button data-sel="moins" aria-label="Une chaise de moins">−</button><button data-sel="plus" aria-label="Une chaise de plus">+</button>' : '') + (o.k === 'mur' || (o.k === 'table' && rond(o)) ? '' : '<button data-sel="tourner">Tourner</button>') + `<button data-sel="copier">Copier</button><button data-sel="suppr">Supprimer</button>${o.k === 'table' ? '<button data-sel="grand">Voir en grand</button>' : ''}`;
    const g = o.k === 'table' ? chaises(o) : null, bas = g ? Math.max(...g.c.map((c) => c[1]), (g.r || g.H / 2)) + 40 : o.k === 'zone' ? o.h / 2 + 14 : 20, L = f.offsetWidth / 2 + 6, y = sv.top + (o.y - oy + bas) * k - pr.top, vu = sv.top + (o.y - oy) * k;
    f.style.left = borne(sv.left + (o.k === 'mur' ? (o.x + o.x2) / 2 - ox : o.x - ox) * k - pr.left, L, Math.max(L, pr.width - L)) + 'px'; f.style.top = Math.min(y, dr.bottom - pr.top - f.offsetHeight - 4) + 'px'; f.hidden = vu < dr.top || vu > dr.bottom;
  }
  const grand = !en3d() && mode !== 'export' && (sv.width > d.clientWidth + 40 || sv.height > d.clientHeight + 40); m.toggleAttribute('hidden', !grand);
  if (grand) {
    const { w, h } = cadre(); m.setAttribute('viewBox', `${ox} ${oy} ${w} ${h}`); const mh = m.clientWidth * h / w; m.style.height = mh + 'px'; m.style.top = dr.bottom - pr.top - mh - 10 + 'px';
    const x = ox + (dr.left - sv.left) / k, y = oy + (dr.top - sv.top) / k;
    m.innerHTML = salles().map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="#fff" stroke="#8fa198" stroke-width="12"/>`).join('') + objets().filter((q) => !estEspace(q)).map((q) => q.k === 'mur' ? `<path d="M${+q.x} ${+q.y}L${+q.x2} ${+q.y2}" stroke="#8fa198" stroke-width="16"/>` : q.k === 'zone' ? `<rect x="${q.x - q.w / 2}" y="${q.y - q.h / 2}" width="${+q.w}" height="${+q.h}" fill="#d5ded9"/>` : `<circle cx="${+q.x}" cy="${+q.y}" r="60" fill="#0f6b43"/>`).join('') + `<rect x="${x}" y="${y}" width="${d.clientWidth / k}" height="${d.clientHeight / k}" fill="#f2a02422" stroke="#f2a024" stroke-width="16"/>`;
  }
}
/* Repères : l'élément tenu s'aligne sur le centre des autres et de la salle. */
function aligner(o) {
  guides = []; if (o.k === 'mur' || o.e || estEspace(o)) return; const { x: X, y: Y, w, h } = salleDe(o.x, o.y), au = objets().filter((b) => b.id !== o.id && b.k !== 'mur' && !estEspace(b));
  const px = [X + w / 2, ...au.map((b) => b.x)].filter((v) => Math.abs(v - o.x) <= 12).sort((a, b) => Math.abs(a - o.x) - Math.abs(b - o.x))[0], py = [Y + h / 2, ...au.map((b) => b.y)].filter((v) => Math.abs(v - o.y) <= 12).sort((a, b) => Math.abs(a - o.y) - Math.abs(b - o.y))[0];
  if (px !== undefined) { o.x = px; guides.push(`M${px} ${Y}V${Y + h}`); } if (py !== undefined) { o.y = py; guides.push(`M${X} ${py}H${X + w}`); }
}

/* ---------- Panneaux ---------- */
const MODES = ['salle', 'invites', 'listes', 'jour', 'export'];
let q = '';
const norme = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const FILTRES = [['tous', 'Tous'], ['non', 'Non placés'], ['oui', 'Placés'], ['table', 'Par table']];
$('i-filtres').innerHTML = FILTRES.map(([k, t]) => `<button data-filtre="${k}">${t}</button>`).join('');
$('i-filtres').onclick = (e) => { const b = e.target.closest('[data-filtre]'); if (b) { filtre = b.dataset.filtre; rendre(); } };
const vite = (p) => `<div class="rangj">${rang(p)}${estPlace(p) ? `<button class="vite x" data-vite="${esc(p.id)}" aria-label="Enlever ${esc(p.nom)} de sa table">×</button>` : `<button class="vite" data-vite="${esc(p.id)}" aria-label="Placer ${esc(p.nom)}">+</button>`}</div>`;
const pris2 = (p) => multi ? lot.has(p.id) : p.id === selInv;
const rang = (p) => `<button class="rang${pris2(p) ? ' choisi' : ''}" data-inv="${esc(p.id)}" aria-pressed="${pris2(p)}"><span>${esc(p.nom)}</span>${filtre === 'table' && mode === 'invites' ? '' : estPlace(p) ? `<span class="tag mis">${esc(E.objets[p.t].nom)}</span>` : '<span class="tag">Non placé</span>'}</button>`;
function rendre() {
  if (selObj && !E.objets[selObj]) selObj = null;
  if (!selObj || mode !== 'salle' || E.objets[selObj].k !== 'table') { libreCh = false; selCh = null; } else if (selCh >= E.objets[selObj].n) selCh = null;
  if (selInv && !E.invites[selInv]) selInv = null;
  for (const i of lot) if (!E.invites[i]) lot.delete(i);
  if (!actif()) { multi = false; lot.clear(); }
  document.querySelector('.plan').hidden = document.querySelector('aside').hidden = mode === 'listes';
  if (mode !== 'listes') rendrePlan();
  $('mo-places').placeholder = invites().length || 40;
  const ti = tables(), inv = invites(), places = ti.reduce((n, t) => n + t.n, 0), att = inv.filter((p) => !estPlace(p)), manque = inv.length - places;
  const genees = objets().filter((o) => o.e && genee(o)).length;
  $('bilan').innerHTML = `<span><b>${inv.length}</b> invité${inv.length > 1 ? 's' : ''}</span><span class="ok"><b>${inv.length - att.length}</b> placé${inv.length - att.length > 1 ? 's' : ''}</span><span class="${att.length ? 'reste' : ''}"><b>${att.length}</b> à placer</span><span><b>${places}</b> chaise${places > 1 ? 's' : ''} sur ${pl(ti.length, 'table')}</span>${inv.length && manque > 0 ? `<span class="alerte">Il manque ${pl(manque, 'chaise')}</span>` : ''}${genees ? `<span class="alerte">${genees > 1 ? genees + ' issues de secours gênées' : 'Une issue de secours est gênée'}</span>` : ''}`;
  for (const m of MODES) { $('m-' + m).setAttribute('aria-pressed', mode === m); $('p-' + m).hidden = mode !== m; }
  $('annuler').disabled = !passe.length; $('refaire').disabled = !futur.length;
  for (const [i, v] of [['s-l', E.salle.w / 100], ['s-h', E.salle.h / 100]]) if (document.activeElement !== $(i)) $(i).value = v;
  $('barre').hidden = mode !== 'salle'; for (const b of $('barre').children) if (b.dataset.el === 'mur') b.setAttribute('aria-pressed', tracer);
  for (const b of $('i-filtres').children) b.setAttribute('aria-pressed', b.dataset.filtre === filtre);
  const vu = (p) => !q || norme(p.nom).includes(q);
  const l = inv.filter(vu).filter((p) => filtre === 'non' ? !estPlace(p) : filtre === 'oui' ? estPlace(p) : true).sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true }));
  $('i-liste').innerHTML = !inv.length ? '<p class="note">Aucun inscrit pour le moment.</p>'
    : filtre === 'table' ? ti.map((t) => { const a = assis(t).filter(Boolean), v = a.filter(vu); return q && !v.length ? '' : `<div class="tab" data-table="${esc(t.id)}"><button class="tete" data-vers="${esc(t.id)}">${esc(t.nom)}<span>${a.length}/${+t.n}</span></button>${v.map(vite).join('')}</div>`; }).join('') || '<p class="note">Aucune table ici.</p>'
      : l.map(vite).join('') || `<p class="note">${q ? 'Aucun nom ne correspond.' : filtre === 'non' ? 'Tout le monde a une place.' : 'Personne n\'est encore placé.'}</p>`;
  $('i-auto').disabled = !att.length || !ti.some((t) => !t.v); $('i-vider').disabled = att.length === inv.length;
  rendreVues(ti, inv, vu);
  const p = actif() && selInv && E.invites[selInv]; $('deplacer').hidden = !p;
  if (p) {
    const ou = estPlace(p) ? E.objets[p.t] : null, fam = $('i-famille').checked ? famille(p).length : 1; $('i-retirer').disabled = !ou; $('i-suppr').hidden = !p.ajout;
    $('d-nom').textContent = p.nom; $('d-ou').textContent = (ou ? ou.nom : 'Pas encore placé') + (fam > 1 ? ` · famille de ${fam}` : ''); $('d-titre').textContent = ou ? 'Déplacer vers' : 'Placer à';
    const gr = famille(p), tous = gr.every((x) => x.a); $('d-arrive').textContent = gr.length > 1 ? 'Famille arrivée' : 'Arrivé'; $('d-arrive').disabled = !peutEcrire(); $('d-arrive').setAttribute('aria-pressed', tous); $('d-message').disabled = !ou;
    for (const [i, v] of [['d-cat', p.cat]]) if (document.activeElement !== $(i)) $(i).value = v || '';
    $('d-tables').innerHTML = ti.filter((t) => !ou || t.id !== ou.id).map((t) => [t, libres(t).length]).filter(([, n]) => n).map(([t, n]) => `<button data-vers="${esc(t.id)}">${esc(t.nom)}<span>${pl(n, 'place')} libre${n > 1 ? 's' : ''}${t.v ? ', réservée' : ''}</span></button>`).join('') || '<p class="note">Aucune autre table n\'a de place. Touche une personne sur le plan pour échanger.</p>';
  }
  $('i-multi').setAttribute('aria-pressed', multi); $('lot').hidden = !multi || mode !== 'invites';
  if (multi) {
    $('l-titre').textContent = lot.size ? `${pl(lot.size, 'personne choisie').replace('personne choisies', 'personnes choisies')}` : 'Touche les personnes à déplacer'; $('l-enlever').disabled = !lot.size;
    $('l-tables').innerHTML = !lot.size ? '' : ti.map((t) => [t, t.n - assis(t).filter((x) => x && !lot.has(x.id)).length]).filter(([, n]) => n > 0).map(([t, n]) => `<button data-lot="${esc(t.id)}">${esc(t.nom)}<span>${pl(n, 'place')} libre${n > 1 ? 's' : ''}</span></button>`).join('') || '<p class="note">Aucune table n\'a de place.</p>';
  }
  const c = $('consigne'), texte = tracer ? 'Trace un trait sur le plan pour dessiner un mur.' : '';
  c.hidden = !texte; c.firstElementChild.textContent = texte;
  rendreSelection(); rendreListes(); rendreTable();
}
const barreH = (n, a, b) => `<div><span><b style="font-weight:500">${esc(n)}</b><span>${a}/${b}</span></span><div class="barre"><i style="width:${b ? 100 * a / b : 0}%"></i></div></div>`;
function rendreVues(ti, inv, vu) {
  const lc = categories(), ar = inv.filter((p) => p.a).length, de = (c) => inv.filter((p) => (p.cat || '') === c), tc = lc.concat(inv.some((p) => !p.cat) ? [''] : []);
  $('cats').innerHTML = [...new Set(['VIP', 'Famille', 'Étudiants', 'Partenaires', 'Équipe', ...lc])].map((c) => `<option value="${esc(c)}">`).join('');
  $('i-cats').hidden = $('j-cats').hidden = !lc.length; $('v-cats').checked = parCat;
  $('i-cats').lastElementChild.innerHTML = tc.map((c) => barreH(c || 'Sans catégorie', de(c).filter(estPlace).length, de(c).length).replace('<i style="', `<i style="background:${c ? CATS[lc.indexOf(c) % 6] : '#6d7b73'};`)).join('');
  $('j-cats').lastElementChild.innerHTML = tc.map((c) => barreH(c || 'Sans catégorie', de(c).filter((p) => p.a).length, de(c).length)).join('');
  $('j-titre').textContent = `Arrivées : ${ar} sur ${inv.length}${inv.some((p) => p.ajout) ? ` (dont ${inv.filter((p) => p.ajout).length} sans billet)` : ''}${inv.length ? ` (${Math.round(100 * ar / inv.length)} %)` : ''}`; $('j-jauge').style.width = (inv.length ? 100 * ar / inv.length : 0) + '%';
  const nb = (k) => ti.filter((t) => etatTable(t, assis(t).filter(Boolean).length) === k).length;
  $('j-etats').innerHTML = [['', 'Toutes', ti.length], ['pleine', 'Complètes', nb('pleine')], ['partielle', 'Places libres', nb('partielle')], ['reservee', 'Réservées', nb('reservee')], ['vide', 'Vides', nb('vide')]].map(([k, t, n]) => `<button data-etat="${k}" aria-pressed="${etatVu === k}">${t} : ${n}</button>`).join('');
  $('j-filtres').innerHTML = [['tous', 'Tous'], ['non', 'Attendus'], ['oui', 'Arrivés']].map(([k, t]) => `<button data-fj="${k}" aria-pressed="${filtreJ === k}">${t}</button>`).join('');
  $('j-liste').innerHTML = mode !== 'jour' ? '' : inv.filter(vu).filter((p) => filtreJ === 'tous' || (filtreJ === 'oui') === !!p.a).sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true }))
    .map((p) => `<div class="rangj">${rang(p)}<button data-arr="${esc(p.id)}" aria-pressed="${!!p.a}" aria-label="${esc(p.nom)} : arrivé">${p.a ? 'Arrivé' : 'À cocher'}</button></div>`).join('') || `<p class="note">${inv.length ? 'Personne ici.' : 'Aucun inscrit pour le moment.'}</p>`;
  $('simuler').hidden = !simOuvert || mode !== 'invites';
}
let simOuvert = false;
let cleSel = '';
function rendreSelection() {
  const o = selObj && E.objets[selObj], b = $('selection'), noms = o && o.k === 'table' ? assis(o).filter(Boolean).map((p) => p.nom) : [], cle = o ? JSON.stringify([o, noms, libreCh, selCh]) : '', geo = o && o.k === 'table' ? chaises(o) : null;
  b.hidden = !o; if (cle === cleSel) return; cleSel = cle; if (!o) { b.innerHTML = ''; return; }
  const foc = document.activeElement && b.contains(document.activeElement) ? document.activeElement.id : '';
  const titre = o.k === 'mur' ? 'Mur' : o.nom;
  b.innerHTML = `<h2>${esc(titre)}</h2>${o.k !== 'mur' ? `<label>Nom<input id="o-nom" maxlength="30" value="${esc(o.nom)}"></label>` : '<p class="note">Glisse les deux points orange pour changer le mur.</p>'}
    ${o.k === 'table' ? `<div class="deux"><div><label for="o-n">Chaises</label><div class="compte"><button data-sel="moins" aria-label="Une chaise de moins">−</button><input id="o-n" type="number" min="1" max="${MAX_CH}" value="${+o.n}" inputmode="numeric"><button data-sel="plus" aria-label="Une chaise de plus">+</button></div></div><label>Forme<select id="o-f">${[['ronde', 'Ronde'], ['rect', 'Longue'], ['carree', 'Carrée'], ['haute', 'Haute'], ['rangee', 'Rangée']].map(([v, t]) => `<option value="${v}"${o.f === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label></div><div class="${rond(o) ? 'deux' : 'trois'}"><label>${rond(o) ? 'Diamètre (cm)' : 'Longueur (cm)'}<input id="o-L" type="number" min="30" max="3000" step="5" value="${Math.round(rond(o) ? 2 * geo.r : geo.L)}" inputmode="numeric"></label>${rond(o) ? '' : `<label>Largeur (cm)<input id="o-l" type="number" min="30" max="3000" step="5" value="${Math.round(geo.H)}" inputmode="numeric"></label><label>Angle (°)<input id="o-a" type="number" min="0" max="359" step="5" value="${Math.round(o.a || 0)}" inputmode="numeric"></label>`}</div>
      <div class="deux"><button data-sel="chaises" aria-pressed="${libreCh}">${libreCh ? 'Terminer les chaises' : 'Placer les chaises'}</button>${libreCh && selCh !== null ? '<button data-sel="sanschaise">Enlever cette chaise</button>' : `<button data-sel="ranger"${o.pos || o.L || o.l ? '' : ' disabled'}>Remettre en ordre</button>`}</div>${libreCh ? '<p class="note">Glisse chaque chaise où tu veux. Touche une chaise pour pouvoir l\'enlever.</p>' : ''}<input type="range" id="o-r" aria-label="Nombre de chaises" min="1" max="${MAX_CH}" value="${+o.n}">
      <div><label class="ligne"><input type="checkbox" id="o-vip"${o.vip ? ' checked' : ''}> Table VIP</label><label class="ligne"><input type="checkbox" id="o-pmr"${o.pmr ? ' checked' : ''}> Accessible en fauteuil (PMR)</label><label class="ligne"><input type="checkbox" id="o-v"${o.v ? ' checked' : ''}> Table réservée</label></div>
      ${noms.length ? `<p><b>${pl(noms.length, 'personne')}</b> : ${esc(noms.join(', '))}</p><button data-sel="vider">Vider cette table</button>` : ''}` : ''}
    ${estEspace(o) ? `<div class="deux"><label>Longueur (m)<input id="o-w" type="number" min="2" max="200" step="0.5" value="${o.w / 100}" inputmode="decimal"></label><label>Largeur (m)<input id="o-h" type="number" min="2" max="200" step="0.5" value="${o.h / 100}" inputmode="decimal"></label></div><p class="note">Glisse cette salle où tu veux : ce qu'elle contient la suit. Tant qu'elle est choisie, les tables et les éléments ajoutés vont dedans.</p>` : o.e ? '<p class="note">Le contour en pointillés est l\'espace à laisser libre. Il devient rouge si une table, une chaise ou un élément est trop près.</p>' : o.k === 'zone' ? '<p class="note">Glisse le point orange pour changer la taille.</p>' : ''}
    <div class="${o.k === 'mur' || (o.k === 'table' && rond(o)) ? 'deux' : 'trois'}">${o.k === 'mur' || (o.k === 'table' && rond(o)) ? '' : '<button data-sel="tourner">Tourner</button>'}<button data-sel="copier">Copier</button><button data-sel="suppr">Supprimer</button></div>`;
  if (foc && $(foc)) $(foc).focus();
}
function toast(t) { const b = $('toast'); b.textContent = t; b.hidden = false; clearTimeout(minToast); minToast = setTimeout(() => { b.hidden = true; }, 4200); }

/* ---------- Modifications, annuler et refaire ---------- */
function changer(fn) {
  if (sim) { sim = null; simOuvert = false; }
  if (!pret) { toast('Le plan se charge encore, réessaie dans un instant.'); return; }
  if (!peutEcrire()) { toast('Ton accès permet de consulter le plan, pas de le modifier.'); return; }
  const avant = photo(); fn();
  if (JSON.stringify(avant) !== JSON.stringify(versPlan(E))) { passe.push(avant); if (passe.length > 60) passe.shift(); futur = []; enregistrer(); }
  rendre();
}
$('annuler').onclick = () => { if (!passe.length) return; futur.push(photo()); E = depuisPlan(passe.pop()); enregistrer(); rendre(); };
$('refaire').onclick = () => { if (!futur.length) return; passe.push(photo()); E = depuisPlan(futur.pop()); enregistrer(); rendre(); };
const nouvO = () => 1 + Math.max(0, ...Object.values(E.objets).map((o) => o.o || 0));

function ajouterTables(nb, n, f, S = salleActive()) {
  const pris = tables().map((t) => ({ x: t.x, y: t.y, r: chaises(t).ray })).concat(objets().filter((o) => o.k === 'zone' && !estEspace(o)).map((o) => ({ x: o.x, y: o.y, w: o.w / 2 + (o.e ? DEGAGE : 0), h: o.h / 2 + (o.e ? DEGAGE : 0) })));
  const g = chaises({ n, f, a: 0 }), rx = rond({ f }) ? g.ray : g.L / 2 + (f === 'carree' ? 60 : 12), ry = rond({ f }) ? g.ray : g.H / 2 + 60;
  const libre = (x, y) => pris.every((p) => p.w ? Math.abs(p.x - x) > p.w + rx || Math.abs(p.y - y) > p.h + ry : p.rx ? Math.abs(p.x - x) >= p.rx + rx || Math.abs(p.y - y) >= p.ry + ry : Math.hypot(p.x - x, p.y - y) > p.r + Math.max(rx, ry));
  let num = Math.max(0, ...tables().map((t) => +(/^(?:Table|Rangée) (\d+)$/.exec(t.nom) || [])[1] || 0)), serres = 0;
  const cols = Math.max(1, Math.floor((S.w - 60) / (2 * rx + 20))), ligs = Math.max(1, Math.floor((S.h - 60) / (2 * ry + 20))), cases = [];
  const uc = Math.min(cols, Math.max(1, Math.ceil(Math.sqrt(nb * S.w / S.h * ry / rx)))), ul = Math.min(ligs, Math.ceil(nb / uc));
  for (const [cc, ll] of [[uc, ul], [cols, ligs]]) for (let l = 0; l < ll; l++) for (let c = 0; c < cc; c++) cases.push([S.x + S.w * (c + .5) / cc, S.y + S.h * (l + .5) / ll]);
  for (let y = ry + 20; y < S.h - ry; y += 40) for (let x = rx + 20; x < S.w - rx; x += 40) cases.push([S.x + x, S.y + y]);
  for (let i = 0; i < nb; i++) {
    let c = cases.find(([x, y]) => libre(x, y)); if (!c) { serres++; c = versRect(S, S.x + S.w / 2 + (serres % 7) * 30 - 90, S.y + S.h / 2 + (serres % 5) * 30 - 60); }
    const id = nid(); E.objets[id] = { id, k: 'table', f, n, a: 0, x: Math.round(c[0]), y: Math.round(c[1]), nom: (f === 'rangee' ? 'Rangée ' : 'Table ') + (++num), o: nouvO() }; pris.push({ x: c[0], y: c[1], rx, ry });
  }
  return serres;
}
$('g-ajouter').onclick = () => {
  const nb = borne(Math.round(+$('g-tables').value) || 1, 1, 60), n = borne(Math.round(+$('g-chaises').value) || 1, 1, MAX_CH); let serres = 0;
  $('g-tables').value = nb; $('g-chaises').value = n; changer(() => { serres = ajouterTables(nb, n, $('g-forme').value); });
  if (serres) toast(`${pl(serres, 'table')} ne tien${serres > 1 ? 'nent' : 't'} pas dans la salle : elles sont au centre. Agrandis la salle ou déplace-les.`);
};
/* Modèles de salle : un point de départ, que l'organisateur modifie ensuite librement. Les tables sont remplacées, le reste du plan est gardé. */
function modele(type, places) {
  const S = salleActive(), ici = tables().filter((t) => salleDe(t.x, t.y).id === S.id), rang0 = new Map(ici.map((t, i) => [t.id, i])), assises = invites().filter((p) => estPlace(p) && rang0.has(p.t)).sort((a, b) => rang0.get(a.t) - rang0.get(b.t) || a.s - b.s);
  for (const o of ici) delete E.objets[o.id]; const reste = new Set(tables().map((t) => t.id)), { w, h } = S; let num = Math.max(0, ...tables().map((t) => +(/^(?:Table|Rangée) (\d+)$/.exec(t.nom) || [])[1] || 0)), serre = 0;
  const pose = (x, y, o) => { const id = nid(); if (x < 0 || y < 0 || x > w || y > h) serre++; E.objets[id] = { id, k: 'table', f: 'rect', a: 0, n: 1, x: Math.round(S.x + borne(x, 0, w)), y: Math.round(S.y + borne(y, 0, h)), nom: (o.f === 'rangee' ? 'Rangée ' : 'Table ') + (++num), o: nouvO(), ...o }; };
  const bord = (m, L, y) => Array.from({ length: m }, (_, i) => [Math.round(-L / 2 + L * (i + .5) / m), y]);
  const paquets = (n, k) => Array.from({ length: Math.ceil(n / k) }, (_, i) => Math.min(k, n - i * k));
  if (type === 'ronde' || type === 'rect') serre = ajouterTables(Math.ceil(places / 8), 8, type, S);
  if (type === 'haute') serre = ajouterTables(Math.ceil(places / 4), 4, 'haute', S);
  if (type === 'theatre') {   // rangées tournées vers le haut de la salle, allée centrale si la largeur le permet
    const max = Math.max(1, Math.min(MAX_CH, Math.floor((w - 160) / 60))), allee = max >= 8, k = allee ? Math.floor((max - 2) / 2) : max, col = allee ? 2 : 1;
    paquets(places, k).forEach((n, i) => { const c = i % col, L = n * 60; pose(allee ? (c ? w / 2 + 60 + L / 2 : w / 2 - 60 - L / 2) : w / 2, Math.min(300, h * .3) + Math.floor(i / col) * 110, { f: 'rangee', n, a: 180 }); });
  }
  if (type === 'classe') {   // tables de 3, chaises d'un seul côté
    const col = Math.max(1, Math.floor((w - 100) / 250)); paquets(places, 3).forEach((n, i) => pose(w * (i % col + .5) / col, Math.min(300, h * .3) + Math.floor(i / col) * 170, { n, L: 200, l: 60, pos: bord(n, 200, 62) }));
  }
  if (type === 'u') {   // trois côtés, chaises à l'extérieur
    const cote = places > 2 ? Math.min(MAX_CH, Math.round(places / 3)) : 0, haut = Math.min(MAX_CH, places - 2 * cote), LH = Math.max(160, haut * 65), LC = Math.max(80, cote * 65), y0 = Math.max(110, (h - LC) / 2 - 40);
    pose(w / 2, y0, { n: haut, L: LH, l: 70, pos: bord(haut, LH, -67) });
    if (cote) { pose(w / 2 - LH / 2 + 35, y0 + 35 + LC / 2, { n: cote, L: LC, l: 70, a: 90, pos: bord(cote, LC, 67) }); pose(w / 2 + LH / 2 - 35, y0 + 35 + LC / 2, { n: cote, L: LC, l: 70, a: 90, pos: bord(cote, LC, -67) }); if (y0 + LC > h || LH + 130 > w) serre++; }
  }
  if (type === 'tablee') paquets(places, MAX_CH).forEach((n, i) => { pose(w / 2, h * (i + 1) / (Math.ceil(places / MAX_CH) + 1), { n }); if (Math.ceil(n / 2) * 72 > w) serre++; });
  // Les personnes déjà placées sont rassises dans le même ordre : les voisins d'avant restent voisins autant que possible.
  const ou = tables().filter((t) => !reste.has(t.id)).flatMap((t) => Array.from({ length: t.n }, (_, i) => [t.id, i])); assises.forEach((p, i) => { [p.t, p.s] = ou[i] || [null, 0]; });
  selObj = S.id; return { serre, perdus: Math.max(0, assises.length - ou.length) };
}
$('mo-creer').onclick = () => {
  const type = $('mo-type').value, max = type === 'u' ? 3 * MAX_CH : 2000, voulu = Math.round(+$('mo-places').value) || invites().length || 40, n = borne(voulu, 1, max); $('mo-places').value = n; let x = { serre: 0, perdus: 0 }; changer(() => { x = modele(type, n); });
  if (!pret || !peutEcrire()) return;
  toast([voulu > max ? `Ce modèle va jusqu'à ${max} places.` : '', x.perdus ? `${pl(x.perdus, 'personne')} sans chaise : à replacer.` : '', x.serre ? 'Les tables dépassent ou se serrent : agrandis la salle ou déplace-les.' : '', 'Modèle posé, tu peux tout modifier. « Annuler » revient en arrière.'].filter(Boolean).join(' '));
};
const ch = (l) => l.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2"/>`).join('');
const ICONES = [['t:ronde', 'Table ronde', '<circle cx="14" cy="14" r="6"/>' + ch([[14, 4], [14, 24], [4, 14], [24, 14], [7, 7], [21, 7], [7, 21], [21, 21]])], ['t:rect', 'Table longue', '<rect x="4" y="10" width="20" height="8" rx="1"/>' + ch([[8, 5], [14, 5], [20, 5], [8, 23], [14, 23], [20, 23]])], ['t:carree', 'Table carrée', '<rect x="9" y="9" width="10" height="10" rx="1"/>' + ch([[14, 4], [14, 24], [4, 14], [24, 14]])],
  ['0', 'Scène', '<path d="M3 5h22M5 5c0 6-1 9-2 12M23 5c0 6 1 9 2 12M4 19h20v4H4z"/>'], ['1', 'Buffet', '<path d="M3 18h22M5 18v6M23 18v6M7 15a7 7 0 0 1 14 0zM14 8V6"/>'], ['2', 'Entrée', '<path d="M12 4h11v20H12M4 14h12M12 10l4 4-4 4"/>'], ['3', 'Piste de danse', '<path d="M4 4h20v20H4zM4 14h20M14 4v20M4 4l10 10M14 14l10 10"/>'],
  ['6', 'Issue de secours', '<circle cx="16" cy="5" r="2.2"/><path d="M15 9l-5 3-3 4M15 9l-2 8-6 6M13 17l5 2v5M15 9l4 5h5"/>'], ['mur', 'Mur', '<path d="M3 8h22v12H3zM3 14h22M10 8v6M18 8v6M14 14v6"/>'], ['salle', 'Autre salle', '<path d="M2 5h14v18H2zM19 11h7v12h-7zM22.500 14v6M19.500 17h6"/>'], ['4', 'Toilettes', '<circle cx="9" cy="5" r="2.2"/><circle cx="19" cy="5" r="2.2"/><path d="M9 9v14M6 10v6M12 10v6M19 9l-4 9h8zM17 18v5M21 18v5"/>'], ['t:haute', 'Table haute', '<circle cx="14" cy="8" r="5"/><path d="M14 13v10M9 24h10"/>'], ['t:rangee', 'Rangée de chaises', ch([[4, 11], [11, 11], [18, 11], [25, 11]]) + '<path d="M2 17h24"/>'], ['7', 'Vestiaire', '<path d="M14 10V8a2.5 2.5 0 1 0-2.5-2.5M14 10L3 19h22z"/>'], ['8', 'Zone VIP', '<path d="M14 3l3.3 7 7.7.9-5.700 5.200 1.600 7.600L14 20l-6.900 3.700 1.600-7.600L3 10.900l7.700-.9z"/>'], ['9', 'Obstacle', '<path d="M9 4h10v20H9zM9 10l10-6M9 17l10-7M9 24l10-7"/>'], ['10', 'Plante', '<path d="M14 24v-9M14 15c-6 0-8-4-8-8 5 0 8 3 8 8zM14 15c0-6 3-9 8-10 0 6-3 10-8 10zM9 24h10"/>'], ['11', 'Podium', '<path d="M3 24v-8h7v8M10 24V10h8v14M18 24v-6h7v6M2 24h24"/>'], ['12', 'Sortie', '<path d="M16 4H5v20h11M12 14h13M21 10l4 4-4 4"/>'], ['13', 'Espace réservé', '<path d="M4 9V4h5M19 4h5v5M24 19v5h-5M9 24H4v-5"/><path d="M14 9l1.500 3.200 3.500.4-2.600 2.400.7 3.500-3.100-1.700-3.100 1.700.7-3.500L9 12.600l3.500-.4z"/>'], ['5', 'Autre', '<path d="M5 5h18v18H5zM14 10v8M10 14h8"/>']];
$('barre').innerHTML = ICONES.map(([k, t, d]) => `<button data-el="${k}"${k === 'mur' ? ' aria-pressed="false"' : ''}><svg viewBox="0 0 28 28" aria-hidden="true">${d}</svg>${t}</button>`).join('');
$('barre').onclick = (e) => {
  const b = e.target.closest('[data-el]'); if (!b) return;
  if (b.dataset.el === 'mur') { tracer = !tracer; selObj = null; rendre(); return; }
  if (b.dataset.el === 'salle') {
    const id = 'espace' + nid(), l = salles(), n = espaces().length; tracer = false; zoom = 0;
    changer(() => { E.objets[id] = { id, k: 'zone', nom: 'Annexe' + (n ? ' ' + (n + 1) : ''), w: 800, h: 600, x: Math.max(...l.map((r) => r.x + r.w)) + 60 + 400, y: 300, o: nouvO() }; selObj = id; });
    if (pret && peutEcrire()) toast('Autre salle ajoutée à côté. Glisse-la où tu veux, puis ajoute ses tables.'); return;
  }
  if (b.dataset.el.startsWith('t:')) {
    const n = b.dataset.el === 't:haute' ? 4 : borne(Math.round(+$('g-chaises').value) || 8, 1, MAX_CH), av = new Set(Object.keys(E.objets)); let serre = 0; tracer = false;
    changer(() => { serre = ajouterTables(1, n, b.dataset.el.slice(2)); selObj = Object.keys(E.objets).find((k) => !av.has(k)); }); if (serre) toast('Pas assez de place libre : la table est au centre, glisse-la.'); return;
  }
  const [nom, w, h] = ELEMENTS[+b.dataset.el], id = nid(), S = salleActive(); tracer = false;
  if (nom === 'Issue de secours') {
    const o = { id, k: 'zone', e: true, nom, w, h }, pts = [.5, .25, .75, .1, .9].flatMap((f) => [[S.w, S.h * f], [0, S.h * f], [S.w * f, S.h], [S.w * f, 0]]).map(([x, y]) => [S.x + x, S.y + y]); let ok = false;
    for (const [x, y] of pts) { o.x = x; o.y = y; auMur(o, x, y); if (!genee(o) && objets().every((b) => b.k !== 'zone' || estEspace(b) || Math.abs(b.x - o.x) >= (b.w + o.w) / 2 || Math.abs(b.y - o.y) >= (b.h + o.h) / 2)) { ok = true; break; } }
    if (!ok) { o.x = S.x + S.w; o.y = S.y + S.h / 2; auMur(o, o.x, o.y); }
    changer(() => { E.objets[id] = { ...o, o: nouvO() }; selObj = id; }); toast(ok ? 'Glisse l\'issue à sa vraie place : elle se colle au mur.' : 'Issue ajoutée, mais quelque chose est trop près. Glisse-la ou déplace les tables.'); return;
  }
  // Première place sans table ni autre zone, en partant du bord ; sinon au centre, à déplacer à la main.
  const lib = (x, y) => objets().every((o) => o.k === 'mur' || estEspace(o) || (o.k === 'zone' ? Math.abs(o.x - x) >= (o.w + w) / 2 || Math.abs(o.y - y) >= (o.h + h) / 2 : Math.hypot(Math.max(0, Math.abs(o.x - x) - w / 2), Math.max(0, Math.abs(o.y - y) - h / 2)) > chaises(o).ray));
  const ys = [], xs = []; for (let y = h / 2 + 20; y <= S.h - h / 2 - 20; y += 20) ys.push(S.y + y); for (let d = 0; d <= S.w / 2 - w / 2 - 20; d += 20) xs.push(S.x + S.w / 2 - d, S.x + S.w / 2 + d);
  if (nom === 'Entrée' || nom === 'Sortie') ys.reverse(); let c = null; for (const y of ys) { const x = xs.find((v) => lib(v, y)); if (x !== undefined) { c = [x, y]; break; } }
  changer(() => { E.objets[id] = { id, k: 'zone', nom, w: Math.min(w, S.w), h: Math.min(h, S.h), x: c ? c[0] : S.x + S.w / 2, y: c ? c[1] : S.y + S.h / 2, o: nouvO() }; selObj = id; });
  if (!c) toast(`Pas assez de place libre pour « ${nom} » : il est au centre, glisse-le ou agrandis la salle.`);
};
for (const [i, k] of [['s-l', 'w'], ['s-h', 'h']]) $(i).onchange = () => changer(() => { const anc = E.salle, es = espaces().map((e) => [e, contenu(e)]), aCote = new Set(es.flatMap(([e, l]) => [e, ...l])); E.salle = { ...E.salle, [k]: Math.round(borne(+$(i).value || 10, 2, 200) * 100) }; for (const o of Object.values(E.objets)) { if (aCote.has(o)) continue; const colle = o.e && [o.x < 90 && 'x0', o.x > anc.w - 90 && 'x1', o.y < 90 && 'y0', o.y > anc.h - 90 && 'y1'].find(Boolean); dansSalle(o, salles()[0]); if (colle) auMur(o, colle === 'x0' ? 0 : colle === 'x1' ? E.salle.w : o.x, colle === 'y0' ? 0 : colle === 'y1' ? E.salle.h : o.y); } for (const [e, l] of es) degager(e, l); });
function dansSalle(o, r) { if (estEspace(o)) return; [o.x, o.y] = r ? versRect(r, o.x, o.y) : contraint(o.x, o.y); if (o.k === 'mur') [o.x2, o.y2] = r ? versRect(r, o.x2, o.y2) : contraint(o.x2, o.y2); }
/* Après un changement de taille ou de place d'une autre salle : son contenu reste dedans, et elle ne recouvre rien. */
function ranger(e, dedans) { for (const o of dedans) dansSalle(o, rectE(e)); degager(e, dedans); for (const o of dedans) if (o.e) auMur(o, o.x, o.y); }
function reduire(t) {   // moins de chaises : on garde les personnes à la même table si une place est libre
  for (const p of Object.values(E.invites).filter((x) => x.t === t.id && x.s >= t.n)) { const l = libres(t); if (l.length) p.s = l[0]; else { p.t = null; p.s = 0; } }
}
$('selection').onchange = (e) => {
  const v = e.target.value;
  changer(() => { const o = E.objets[selObj]; if (!o) return; if (e.target.id === 'o-w' || e.target.id === 'o-h') { const l = contenu(o), k = e.target.id === 'o-w' ? 'w' : 'h', av = o[k]; o[k] = Math.round(borne(+v || 5, 2, 200) * 100); o[k === 'w' ? 'x' : 'y'] += (o[k] - av) / 2; ranger(o, l); } if (e.target.id === 'o-nom') o.nom = v.trim().slice(0, 30) || o.nom; if (e.target.id === 'o-f') { o.f = v; delete o.pos; delete o.L; delete o.l; selCh = null; } if (e.target.id === 'o-L') o.L = borne(Math.round(+v) || 100, 30, 3000); if (e.target.id === 'o-l') o.l = borne(Math.round(+v) || 80, 30, 3000); if (e.target.id === 'o-a') o.a = ((Math.round(+v) || 0) % 360 + 360) % 360; for (const k of ['v', 'vip', 'pmr']) if (e.target.id === 'o-' + k) o[k] = e.target.checked; if (e.target.id === 'o-n' || e.target.id === 'o-r') nChaises(o, +v); }); cleSel = ''; rendreSelection();
};
function supprObj() { const id = selObj; if (!id) return; const l = estEspace(E.objets[id]) ? contenu(E.objets[id]) : []; changer(() => { delete E.objets[id]; for (const p of Object.values(E.invites)) if (p.t === id) { p.t = null; p.s = 0; } for (const o of l) { dansSalle(o); if (o.e) auMur(o, o.x, o.y); } selObj = null; }); toast(l.length ? 'Salle supprimée. Ce qu\'elle contenait est revenu au bord de la salle voisine, les personnes restent à leur table.' : 'Supprimé. « Annuler » le remet en place.'); }
$('selection').oninput = (e) => { if (e.target.id === 'o-r') $('o-n').value = e.target.value; };
$('selection').onclick = (e) => {
  const a = e.target.closest('[data-sel]')?.dataset.sel; if (!a) return;
  if (a === 'suppr') return supprObj(); if (a === 'grand') return ouvrirTable(selObj);
  if (a === 'chaises') { libreCh = !libreCh; selCh = null; rendre(); return; }
  changer(() => {
    const o = E.objets[selObj];
    if (a === 'vider') for (const p of Object.values(E.invites)) if (p.t === o.id) { p.t = null; p.s = 0; }
    if (a === 'moins' || a === 'plus') nChaises(o, o.n + (a === 'plus' ? 1 : -1));
    if (a === 'sanschaise') { enleverChaise(o, selCh); selCh = null; }
    if (a === 'ranger') { delete o.pos; delete o.L; delete o.l; selCh = null; }
    if (a === 'tourner') { if (estEspace(o)) { const l = contenu(o); [o.w, o.h] = [o.h, o.w]; ranger(o, l); } else if (o.k === 'zone') [o.w, o.h] = [o.h, o.w]; else o.a = ((o.a || 0) + 15) % 360; }
    if (a === 'copier') { const c = { ...o, id: (estEspace(o) ? 'espace' : '') + nid(), o: nouvO(), x: o.x + 60, y: o.y + 60 }; if (o.k === 'mur') { c.x2 += 60; c.y2 += 60; } if (o.k === 'table') c.nom = 'Table ' + (1 + Math.max(0, ...tables().map((t) => +(/^Table (\d+)$/.exec(t.nom) || [])[1] || 0))); E.objets[c.id] = c; if (estEspace(c)) { c.nom = mot('Copie ' + o.nom, 30); degager(c, []); } dansSalle(c); selObj = c.id; }
  });
};

/* ---------- Placer les invités ---------- */
function versChaise(p, t, s) {
  const occ = assis(t)[s]; if (occ && occ.id === p.id) return;
  changer(() => { if (occ) { if (estPlace(p)) { occ.t = p.t; occ.s = p.s; } else { occ.t = null; occ.s = 0; } } p.t = t.id; p.s = s; });
  toast(occ ? `${p.nom} et ${occ.nom} ont échangé leur place.` : `${p.nom} est à ${t.nom}.`);
}
function versTable(p, t) {
  const l = libres(t), fam = $('i-famille').checked ? famille(p).filter((x) => x.t !== t.id) : [];
  if (fam.length > 1 && fam.includes(p) && l.length >= fam.length) { changer(() => fam.forEach((x, i) => { x.t = t.id; x.s = l[i]; })); toast(`${pl(fam.length, 'personne')} de cette famille sont à ${t.nom}.`); return true; }
  if (p.t === t.id && estPlace(p)) return true;
  if (!l.length) { toast(`${t.nom} est pleine. Touche une personne de cette table pour échanger.`); return false; }
  changer(() => { p.t = t.id; p.s = l[0]; }); toast(fam.length > 1 ? `${p.nom} est à ${t.nom}. Il n'y avait pas assez de place pour toute la famille.` : `${p.nom} est à ${t.nom}.`); return true;
}
/* Répartit les personnes sans place. op : famille, equilibre, cat, hasard. Tables réservées jamais utilisées ; tables VIP pour la catégorie VIP. */
function repartir(op) {
  const faits = new Set(), gr = []; let separes = 0; const vip = (m) => m.every((p) => /^vip$/i.test(p.cat || ''));
  for (const p of invites()) { if (estPlace(p) || faits.has(p.id)) continue; const m = (op.famille ? famille(p) : [p]).filter((x) => !estPlace(x)); m.forEach((x) => faits.add(x.id)); gr.push(m); }
  const al = new Map(gr.map((m) => [m, Math.random()]));
  gr.sort((a, b) => (op.cat ? (a[0].cat || '~').localeCompare(b[0].cat || '~') : 0) || b.length - a.length || (op.hasard ? al.get(a) - al.get(b) : 0));
  const ouvertes = (m) => tables().filter((t) => !t.v && (!t.vip || vip(m))).map((t) => ({ t, l: libres(t), a: assis(t).filter(Boolean), h: Math.random() }));
  while (gr.length) {
    const m = gr.shift(), deja = m[0].g && op.famille ? famille(m[0]).find(estPlace) : null, c = m[0].cat || '';
    const mel = (x) => x.a.length ? (x.a.every((p) => (p.cat || '') === c) ? 0 : 2) : 1;   // même catégorie, puis table vide, puis mélange
    const poss = ouvertes(m).filter((x) => x.l.length >= m.length).sort((a, b) => (deja ? (b.t.id === deja.t) - (a.t.id === deja.t) : 0) || !!b.t.vip - !!a.t.vip || !!a.t.pmr - !!b.t.pmr
      || (op.cat ? mel(a) - mel(b) : 0) || (op.hasard && !op.cat ? a.h - b.h : 0) || (op.equilibre ? a.a.length / a.t.n - b.a.length / b.t.n : a.l.length - b.l.length))[0];
    if (poss) { m.forEach((p, i) => { p.t = poss.t.id; p.s = poss.l[i]; }); continue; }
    // Famille trop grande : on remplit la table la plus libre, et le reste attend la fin pour rester groupé.
    const x = ouvertes(m).filter((y) => y.l.length).sort((a, b) => b.l.length - a.l.length)[0]; if (!x) continue;
    m.splice(0, x.l.length).forEach((p, i) => { p.t = x.t.id; p.s = x.l[i]; }); if (m.length) gr.push(m);
  }
  if (op.famille) { const vues = new Map(); for (const p of invites()) if (p.g && estPlace(p)) vues.set(p.g, (vues.get(p.g) || new Set()).add(p.t)); separes = [...vues.values()].filter((v) => v.size > 1).length; }
  return separes;
}
/* Essaie la répartition demandée ; si une famille est séparée, essaie aussi de remplir table par table et garde le meilleur. */
function meilleur(op) {
  const dep = clone(E), perdu = () => invites().filter((p) => !estPlace(p)).length; let n = repartir(op); if (!n || !op.equilibre) return n;
  const un = E, p1 = perdu(); E = clone(dep); const n2 = repartir({ ...op, equilibre: false }); if (perdu() > p1 || n2 >= n) { E = un; return n; } return n2;
}
const critere = (i) => $('c-' + i).checked;
function simuler() {
  const vrai = E; E = clone(E); if (critere('tout')) for (const p of Object.values(E.invites)) if (!(estPlace(p) && E.objets[p.t].v)) { p.t = null; p.s = 0; }
  const sep = meilleur({ famille: critere('famille'), equilibre: critere('equilibre'), cat: critere('cat'), hasard: critere('hasard') });
  const n = invites().length, ok = invites().filter(estPlace).length, lc = categories(), mix = tables().filter((t) => new Set(assis(t).filter(Boolean).map((p) => p.cat || '')).size > 1).length; sim = E; E = vrai;
  $('c-bilan').textContent = `${ok} sur ${n} placés. ${sep ? pl(sep, 'famille') + ' séparée' + (sep > 1 ? 's' : '') + '.' : 'Aucune famille séparée.'}${lc.length ? ` ${pl(mix, 'table')} avec plusieurs catégories.` : ''}${ok < n ? ' Il manque des places ouvertes : ajoute des chaises.' : ''} Le plan montre le résultat, rien n'est encore enregistré.`;
  rendre();
}
$('i-simuler').onclick = () => { if (!pret || !invites().length || !tables().length) return toast('Il faut des tables et une liste d\'invités.'); selInv = null; simOuvert = true; $('c-famille').checked = $('i-famille').checked; simuler(); $('simuler').scrollIntoView({ block: 'nearest' }); };
$('simuler').onchange = simuler;
$('c-non').onclick = () => { sim = null; simOuvert = false; rendre(); };
$('c-ok').onclick = () => { const x = sim; sim = null; simOuvert = false; if (!x) return rendre(); changer(() => { for (const [i, p] of Object.entries(E.invites)) if (x.invites[i] && E.objets[x.invites[i].t || '']) { p.t = x.invites[i].t; p.s = x.invites[i].s; } else { p.t = null; p.s = 0; } }); toast('Placement appliqué. « Annuler » revient en arrière.'); };
$('i-auto').onclick = () => {
  let separes = 0; sim = null; simOuvert = false;
  changer(() => { separes = meilleur({ famille: $('i-famille').checked, equilibre: true }); });
  const r = invites().filter((p) => !estPlace(p)).length;
  toast(r ? `${pl(r, 'personne')} sans place : ajoute des chaises ou une table.` : separes ? `Tout le monde est placé. ${pl(separes, 'famille')} séparée${separes > 1 ? 's' : ''}, faute de place.` : 'Tout le monde est placé.');
};
$('i-vider').onclick = () => { changer(() => { for (const p of Object.values(E.invites)) { p.t = null; p.s = 0; } }); toast('Tables vidées. « Annuler » remet tout en place.'); };
$('i-retirer').onclick = () => { const p = E.invites[selInv]; if (p) changer(() => { p.t = null; p.s = 0; }); };
$('i-suppr').onclick = () => { const p = E.invites[selInv]; if (!p) return; changer(() => { delete E.invites[p.id]; selInv = null; }); toast(`${p.nom} est supprimé du plan.`); };
$('i-q').oninput = $('j-q').oninput = $('ls-q').oninput = (e) => { q = norme(e.target.value.trim()); rendre(); };
$('i-liste').addEventListener('click', (e) => {
  if (multi) return; const b = e.target.closest('[data-vite]'), p = b && E.invites[b.dataset.vite]; if (!p) return; if (sim) return toast('Applique ou annule d\'abord la simulation.');
  if (estPlace(p)) { const n = E.objets[p.t].nom; changer(() => { p.t = null; p.s = 0; }); return toast(`${p.nom} n'est plus à ${n}.`); }
  const fam = $('i-famille').checked ? famille(p) : [p], ok = tables().filter((t) => !t.v && (!t.vip || /^vip$/i.test(p.cat || ''))).map((t) => [t, libres(t).length, fam.some((x) => x.t === t.id)]).filter(([, n]) => n);
  const c = ok.sort((a, b2) => b2[2] - a[2] || (b2[1] >= fam.length) - (a[1] >= fam.length) || b2[1] - a[1])[0]; if (!c) return toast('Aucune table ouverte n\'a de place.'); versTable(p, c[0]);
});
$('v-cats').onchange = (e) => { parCat = e.target.checked; rendre(); };
$('j-etats').onclick = (e) => { const b = e.target.closest('[data-etat]'); if (b) { etatVu = b.dataset.etat; rendre(); } };
$('j-filtres').onclick = (e) => { const b = e.target.closest('[data-fj]'); if (b) { filtreJ = b.dataset.fj; rendre(); } };
$('j-liste').addEventListener('click', (e) => { const b = e.target.closest('[data-arr]'); if (!b) return; const p = E.invites[b.dataset.arr]; if (p) arriver([p], !p.a); });
const cible = () => { const p = E.invites[selInv]; return !p ? [] : $('i-famille').checked ? famille(p) : [p]; };
$('d-arrive').onclick = () => { const g = cible(); arriver(g, !g.every((p) => p.a)); };
let confirmeArr = '', occupeArr = false;
async function arriver(g, v) {   // inscrit : entrée enregistrée dans la base, pour toute l'inscription ; personne ajoutée : dans le plan
  if (!peutEcrire()) return toast('Ton accès permet de consulter, pas de faire entrer.'); if (occupeArr || !g.length) return;
  const cle = g[0].ref || g[0].id; if (!v && confirmeArr !== cle) { confirmeArr = cle; setTimeout(() => { if (confirmeArr === cle) confirmeArr = ''; }, 5000); return toast('Touche encore une fois pour annuler cette arrivée.'); }
  confirmeArr = ''; if (!g[0].ref) return changer(() => g.forEach((p) => { p.a = v; }));
  occupeArr = true;
  try { const x = await D.orgMarquerEntree(EV, g[0].ref, v), l = liste.find((y) => y.reference === g[0].ref); if (l) l.arrivee_le = x.arrivee_le; for (const p of Object.values(E.invites)) if (p.ref === g[0].ref) p.a = !!x.arrivee_le; toast(x.arrivee_le ? `Entrée enregistrée pour ${famille(g[0])[0].nom}.` : 'Arrivée annulée.'); rendre(); }
  catch (err) { toast(err.utilisateur ? err.message : 'Entrée non enregistrée : vérifie le réseau et réessaie.'); }
  occupeArr = false;
}
$('d-cat').onchange = (e) => { const v = e.target.value.trim().slice(0, 30); changer(() => cible().forEach((p) => { p.cat = v; p.catLibre = true; if (p.ref) famille(p).forEach((y) => { y.cat = v; y.catLibre = true; }); })); };
$('d-message').onclick = () => {
  const p = E.invites[selInv]; if (!p || !estPlace(p)) return; const g = cible().filter(estPlace), par = {}; g.forEach((x) => (par[x.t] = par[x.t] || []).push(x.s + 1));
  copier(`Bonjour ${p.nom.replace(/ \(\+\d+\)$/, '')}, ${g.length > 1 ? 'vos places sont prêtes' : 'ta place est prête'} : ${Object.entries(par).map(([t, n]) => `${E.objets[t].nom}, chaise${n.length > 1 ? 's' : ''} ${n.sort((a, b) => a - b).join(', ')}`).join(' ; ')}. À bientôt !`, 'Message copié. Tu peux le coller dans WhatsApp.');
};

$('i-ajout').onsubmit = (e) => { e.preventDefault(); const v = $('i-nom').value.trim(); if (!v || !pret) return; const id = 'm-' + nid(); changer(() => { E.invites[id] = { id, ref: null, ajout: true, nom: mot(v, 80), g: null, t: null, s: 0, o: 1 + Math.max(1e6, ...Object.values(E.invites).map((p) => p.o || 0)), cat: '', a: false }; selInv = id; }); $('i-nom').value = ''; };

/* ---------- Reprendre un plan copié (salle et tables seulement) ---------- */
const dErr = (t) => { $('d-erreur').textContent = t || ''; $('d-erreur').hidden = !t; };
$('s-reprendre').onclick = () => { dErr(''); $('d-import').showModal(); };
$('d-fermer').onclick = () => $('d-import').close();
$('d-ok').onclick = () => {
  let p = null; try { p = JSON.parse($('d-texte').value); } catch { /* texte non reconnu */ }
  const neuf = p && typeof p === 'object' && p.objets ? depuisPlan({ salle: p.salle, objets: p.objets }) : null;
  if (!neuf || !Object.keys(neuf.objets).length) return dErr('Ce texte n\'est pas un plan. Utilise « Copier le plan », puis colle tout.');
  $('d-texte').value = ''; $('d-import').close(); changer(() => { E.salle = neuf.salle; E.objets = neuf.objets; for (const x of Object.values(E.invites)) if (x.t && !E.objets[x.t]) { x.t = null; x.s = 0; } }); toast('Plan repris.');
};

/* ---------- Souris et doigt ---------- */
const auSol = (e) => { const r = $('sol').getBoundingClientRect(); const c = cadre(); return { x: c.x + (e.clientX - r.left) * c.w / r.width, y: c.y + (e.clientY - r.top) * c.h / r.height }; };
const pas = (v) => Math.round(v / 10) * 10;
function debutInv(e, id) { drag = { type: 'inv', id, x: e.clientX, y: e.clientY, pid: e.pointerId, bouge: false, sol: !!e.target.closest('#sol') }; }
$('sol').addEventListener('pointerdown', (e) => {
  if (en3d() || !peutEcrire()) return;
  if (e.button || drag || !pret) return; const c = e.target, m = auSol(e);
  if (mode !== 'salle') { const i = c.closest('[data-inv]'); if (i && actif()) debutInv(e, i.dataset.inv); return; }
  if (tracer) { drag = { type: 'trace', pid: e.pointerId }; const [x, y] = contraint(pas(m.x), pas(m.y)); apercu = { x, y, x2: x, y2: y }; return; }
  const bout = c.closest('[data-bout]'), coin = c.closest('[data-coin]'), o = c.closest('[data-obj]'), id = bout || coin ? selObj : o && o.dataset.obj;
  const chz = libreCh && id === selObj && c.closest('[data-chaise]');
  if (chz) { drag = { type: 'chaise', i: +chz.dataset.chaise, id, m, dep: clone(E.objets[id]), avant: photo(), x: e.clientX, y: e.clientY, pid: e.pointerId, bouge: false, sol: true }; return; }
  if (!id) return; const dedans = estEspace(E.objets[id]) ? contenu(E.objets[id]) : null; drag = { cadre: cadre(), dedans, places: dedans && clone(dedans), type: bout ? 'bout' : coin ? 'coin' : 'obj', b: bout && +bout.dataset.bout, id, m, dep: clone(E.objets[id]), avant: photo(), x: e.clientX, y: e.clientY, pid: e.pointerId, bouge: false, sol: true };
});
document.querySelector('aside').addEventListener('pointerdown', (e) => { const i = e.target.closest('[data-inv]'); if (i && !e.button && e.pointerType === 'mouse' && !drag && pret && actif() && peutEcrire()) debutInv(e, i.dataset.inv); });
// Au doigt : on empêche le défilement seulement quand un élément est tenu (le toucher simple reste un clic).
const tenir = (e) => { if (drag && e.cancelable) e.preventDefault(); };
$('sol').addEventListener('touchmove', tenir, { passive: false });
// Le plan est redessiné pendant le geste : l'élément touché quitte la page, il garde donc sa propre écoute.
$('sol').addEventListener('touchstart', (e) => e.target.addEventListener('touchmove', tenir, { passive: false }), { passive: true });
let img = 0;
addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.pid) return;
  if (drag.type === 'trace') { const m = auSol(e); let [x, y] = contraint(pas(m.x), pas(m.y)); if (Math.abs(x - apercu.x) < 30) x = apercu.x; if (Math.abs(y - apercu.y) < 30) y = apercu.y; apercu.x2 = x; apercu.y2 = y; }
  else {
    if (!drag.bouge && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return;
    if (!drag.bouge) { drag.bouge = true; if (drag.sol) { try { $('sol').setPointerCapture(e.pointerId); } catch { /* sans capture */ } } if (drag.type === 'inv') rendrePlan(); }
    if (drag.type === 'inv' || drag.type === 'liste') { if (drag.type === 'liste') viser(e.clientX, e.clientY); const f = $('fantome'), p = E.invites[drag.id]; if (!p) return; f.hidden = false; f.textContent = p.nom; f.style.left = e.clientX + 'px'; f.style.top = e.clientY + 'px'; e.preventDefault(); return; }
    const m = auSol(e), o = E.objets[drag.id], d = drag.dep; if (!o) return; const dx = m.x - drag.m.x, dy = m.y - drag.m.y;
    if (drag.type === 'obj' && estEspace(o)) { const vx = pas(d.x + dx) - d.x, vy = pas(d.y + dy) - d.y; o.x = d.x + vx; o.y = d.y + vy; drag.dedans.forEach((b, i) => { const p = drag.places[i]; b.x = p.x; b.y = p.y; if (b.k === 'mur') { b.x2 = p.x2; b.y2 = p.y2; } }); decaler(drag.dedans, vx, vy); }
    else if (drag.type === 'obj') { const [nx, ny] = contraint(pas(d.x + dx), pas(d.y + dy)), vx = nx - d.x, vy = ny - d.y; o.x = d.x + vx; o.y = d.y + vy; if (o.e) { o.w = d.w; o.h = d.h; auMur(o, ...contraint(d.x + dx, d.y + dy)); } if (o.k === 'mur') { o.x2 = d.x2 + vx; o.y2 = d.y2 + vy; } aligner(o); }
    if (drag.type === 'chaise') { const an = rond(o) ? 0 : -(o.a || 0) * Math.PI / 180, x = m.x - o.x, y = m.y - o.y; if (!o.pos) o.pos = chaises(o).auto.map((q) => q.map(Math.round)); o.pos[drag.i] = [x * Math.cos(an) - y * Math.sin(an), x * Math.sin(an) + y * Math.cos(an)].map((v) => borne(Math.round(v / 5) * 5, -3000, 3000)); selCh = drag.i; }
    if (drag.type === 'coin') { const g = d.x - d.w / 2, h = d.y - d.h / 2; const mn = estEspace(o) ? 200 : 40; o.w = borne(pas(d.w + dx), mn, 20000); o.h = borne(pas(d.h + dy), mn, 20000); o.x = g + o.w / 2; o.y = h + o.h / 2; }
    if (drag.type === 'bout') { const [x, y] = contraint(pas(m.x), pas(m.y)); if (drag.b === 1) { o.x = x; o.y = y; } else { o.x2 = x; o.y2 = y; } }
    selObj = drag.id;
  }
  if (!img) img = requestAnimationFrame(() => { img = 0; rendrePlan(); });
}, { passive: false });
let ignorerClic = 0;
function deposer(p, cible) {
  const ch = cible && cible.closest('[data-chaise]'), t = cible && cible.closest('[data-table]');
  if (ch) return versChaise(p, E.objets[ch.dataset.table], +ch.dataset.chaise);
  if (t) return versTable(p, E.objets[t.dataset.table]);
  if (cible && cible.closest('[data-bac]') && estPlace(p)) changer(() => { p.t = null; p.s = 0; });
}
function finir(e, annule) {
  if (!drag || e.pointerId !== drag.pid) return; const d = drag; drag = null; guides = []; $('fantome').hidden = true;
  if (d.type === 'trace') { const a = apercu; apercu = null; if (!annule && Math.hypot(a.x2 - a.x, a.y2 - a.y) >= 40) { const id = nid(); changer(() => { E.objets[id] = { id, k: 'mur', x: a.x, y: a.y, x2: a.x2, y2: a.y2, o: nouvO() }; }); } else rendrePlan(); return; }
  if (d.type === 'liste') { viser(); if (!d.bouge) return; ignorerClic = Date.now(); if (!annule && E.invites[d.id]) deposerListe(E.invites[d.id], document.elementFromPoint(e.clientX, e.clientY)); return; }
  if (d.type === 'inv') { if (!d.bouge) return; ignorerClic = Date.now(); if (!annule && E.invites[d.id]) deposer(E.invites[d.id], document.elementFromPoint(e.clientX, e.clientY)); rendrePlan(); return; }
  if (d.bouge) { ignorerClic = Date.now(); if (annule) { E = depuisPlan(d.avant); } else { if (d.dedans && E.objets[d.id]) ranger(E.objets[d.id], d.dedans); passe.push(d.avant); futur = []; enregistrer(); } rendre(); }
}
addEventListener('pointerup', (e) => finir(e, false)); addEventListener('pointercancel', (e) => finir(e, true));
$('sol').addEventListener('click', (e) => {
  if (en3d()) { if (mode !== 'export') toast('La vue 3D sert à regarder. Repasse en vue de dessus pour modifier.'); return; }
  if (Date.now() - ignorerClic < 250 || tracer || !pret) return; const c = e.target;
  if (mode === 'salle') { if (c.closest('[data-bout],[data-coin]')) return; const id = c.closest('[data-obj]')?.dataset.obj || null, cz = c.closest('[data-chaise]'); if (libreCh && id && id === selObj && cz) { selCh = +cz.dataset.chaise === selCh ? null : +cz.dataset.chaise; rendre(); return; } if (id !== selObj) { libreCh = false; selCh = null; } selObj = id; rendre(); return; }
  if (!actif()) return; if (multi) { const i = c.closest('[data-inv]'), t = c.closest('[data-table]'); if (i) basculer(i.dataset.inv); else if (t && lot.size) versLot(t.dataset.table); return; }
  const i = c.closest('[data-inv]'), p = selInv && E.invites[selInv];
  if (p && c.closest('[data-table]') && (!i || i.dataset.inv !== p.id)) { const plein = c.closest('[data-chaise]') || libres(E.objets[c.closest('[data-table]').dataset.table]).length; deposer(p, c); if (plein) { selInv = null; rendre(); } return; }
  if (!i && !p && c.closest('[data-table]')) return ouvrirTable(c.closest('[data-table]').dataset.table);
  selInv = i && (!p || i.dataset.inv !== p.id) ? i.dataset.inv : null; rendre();
});
$('sol').addEventListener('dblclick', (e) => { const t = e.target.closest('[data-table]'); if (t && mode === 'salle' && !tracer && !libreCh) ouvrirTable(t.dataset.table); });
document.querySelector('aside').addEventListener('click', (e) => {
  if (Date.now() - ignorerClic < 250) return;
  const i = e.target.closest('[data-inv]'), v = e.target.closest('[data-vers]');
  if (sim && (i || v)) return toast('Applique ou annule d\'abord la simulation.');
  if (i && multi) { basculer(i.dataset.inv); return; }
  if (i) { selInv = selInv === i.dataset.inv ? null : i.dataset.inv; const id = i.dataset.inv; rendre(); for (const b of document.querySelectorAll('aside [data-inv]')) if (b.dataset.inv === id) b.focus({ preventScroll: true }); }
  else if (v) { const p = selInv && E.invites[selInv]; if (!p) return ouvrirTable(v.dataset.vers); if (versTable(p, E.objets[v.dataset.vers])) { selInv = null; rendre(); } }
});
function basculer(id) { if (lot.has(id)) lot.delete(id); else lot.add(id); rendre(); }
function versLot(id) {   // seules les personnes qui ont une chaise bougent ; les autres gardent leur place et restent choisies
  const t = E.objets[id], g = [...lot].map((i) => E.invites[i]).filter(Boolean); if (!t || !g.length) return; if (!peutEcrire()) return changer(() => {});
  const deja = g.filter((p) => p.t === t.id && estPlace(p)), l = libres(t), vont = g.filter((p) => !deja.includes(p)).slice(0, l.length), n = deja.length + vont.length;
  changer(() => vont.forEach((p, i) => { p.t = t.id; p.s = l[i]; })); for (const p of [...deja, ...vont]) lot.delete(p.id);
  toast(lot.size ? `${pl(n, 'personne')} à ${t.nom}. ${pl(lot.size, 'personne')} n'${lot.size > 1 ? 'ont' : 'a'} pas bougé, faute de place : choisis une autre table.` : `${pl(n, 'personne')} à ${t.nom}.`); rendre();
}
$('i-multi').onclick = () => { multi = !multi; lot.clear(); selInv = null; if (sim) { sim = null; simOuvert = false; } rendre(); };
$('l-fin').onclick = () => { multi = false; lot.clear(); rendre(); };
$('l-enlever').onclick = () => { const g = [...lot]; changer(() => g.forEach((i) => { const p = E.invites[i]; if (p) { p.t = null; p.s = 0; } })); lot.clear(); rendre(); };
$('l-tables').onclick = (e) => { const b = e.target.closest('[data-lot]'); if (b) versLot(b.dataset.lot); };
$('d-non').onclick = () => { selInv = null; rendre(); }; $('i-famille').onchange = () => rendre();
$('lacher').onclick = () => { tracer = false; selInv = null; rendre(); };
for (const m of MODES) $('m-' + m).onclick = () => { mode = m; tracer = false; selObj = selInv = sim = selL = tableVue = null; q = ''; $('i-q').value = $('j-q').value = $('ls-q').value = ''; zoom = 0; rendre(); };
addEventListener('keydown', (e) => {
  const champ = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
  if (e.key === 'Escape') { if (drag && drag.pid !== undefined) finir({ pointerId: drag.pid }, true); tracer = false; if (selL) selL = null; else if (tableVue) tableVue = null; else selInv = selObj = null; rendre(); }
  if (champ) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); $(e.shiftKey ? 'refaire' : 'annuler').click(); }
  if ((e.key === 'Delete' || e.key === 'Backspace') && mode === 'salle' && selObj) { e.preventDefault(); supprObj(); }
  const f = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
  if (f && mode === 'salle' && selObj) { e.preventDefault(); changer(() => { const o = E.objets[selObj], l = estEspace(o) ? contenu(o) : []; decaler([o, ...l], ...f); if (estEspace(o)) degager(o, l); dansSalle(o); }); }
});
function zoomer(k) {   // garde le centre de la vue
  const d = $('defile'), z = zoom || ajuste(), n = borne(z * k, Math.min(.08, ajuste()), 3), cx = (d.scrollLeft + d.clientWidth / 2) / z, cy = (d.scrollTop + d.clientHeight / 2) / z; zoom = n; rendrePlan(); d.scrollLeft = cx * n - d.clientWidth / 2; d.scrollTop = cy * n - d.clientHeight / 2; }
$('z-plus').onclick = () => zoomer(1.3); $('z-moins').onclick = () => zoomer(1 / 1.3); $('z-tout').onclick = () => { zoom = 0; rendrePlan(); };
$('z-3d').onclick = () => { v3 = !v3; zoom = 0; tracer = false; rendre(); }; $('z-tour').onclick = () => { tour = (tour + 1) % 4; rendrePlan(); }; $('z-grille').onclick = () => { grille = !grille; rendrePlan(); };
$('flot').onclick = $('selection').onclick; $('defile').addEventListener('scroll', () => autour(), { passive: true });
$('mini').addEventListener('pointerdown', (e) => { const r = $('mini').getBoundingClientRect(), d = $('defile'), c = cadre(), k = $('sol').getBoundingClientRect().width / c.w; d.scrollLeft = (e.clientX - r.left) / r.width * c.w * k - d.clientWidth / 2; d.scrollTop = (e.clientY - r.top) / r.height * c.h * k - d.clientHeight / 2; });
const ro = new ResizeObserver(() => { if (!zoom && !drag) rendrePlan(); }); ro.observe($('defile'));

/* ---------- Listes par table et table en grand ----------
 * L'ordre des noms est l'ordre des chaises : changer l'ordre dans la liste change aussi la chaise sur le plan. */
let selL = null, tableVue = null;
const ligne = (p) => `<button class="lt-nom" data-li="${esc(p.id)}" aria-pressed="${p.id === selL}">${esc(p.nom)}</button>${p.a ? '<span class="la" title="Arrivé">✓</span>' : ''}<span class="poignee" data-li="${esc(p.id)}" aria-hidden="true">⠿</span>`;
function carte(t) {
  const a = assis(t), nb = a.filter(Boolean).length;
  return `<div class="lt" data-lt="${esc(t.id)}"><button class="lt-tete ${etatTable(t, nb)}">${esc(t.nom)}<span>${nb}/${+t.n}</span></button><ol>${Array.from({ length: t.n }, (_, i) => {
    const p = a[i]; return `<li data-ls="${i}" class="${!p ? 'libre' : p.id === selL ? 'choisi' : q && norme(p.nom).includes(q) ? 'trouve' : ''}"><i>${i + 1}</i>${p ? ligne(p) : '<button class="lt-nom">Place libre</button>'}</li>`;
  }).join('')}</ol></div>`;
}
/* Réécrit seulement si le contenu change, et rend le focus au même nom. */
function poser(b, h) {
  if (b.vu === h) return; b.vu = h; const f = document.activeElement, id = f && b.contains(f) && f.dataset.li; b.innerHTML = h;
  if (id) [...b.querySelectorAll('button[data-li]')].find((x) => x.dataset.li === id)?.focus({ preventScroll: true });
}
function rendreListes() {
  if (selL && !E.invites[selL]) selL = null; if (mode !== 'listes') return;
  const ti = tables(), hors = invites().filter((p) => !estPlace(p)).sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true })), p = E.invites[selL];
  $('ls-aide').textContent = p ? `${p.nom} : touche une place, le titre d'une table ou la zone « À placer ».` : 'Glisse un nom vers une autre place ou une autre table. Au doigt, tiens les points à droite du nom, ou touche le nom puis sa nouvelle place. L\'ordre de la liste est l\'ordre des chaises.';
  $('ls-hors-t').textContent = hors.length ? `À placer (${hors.length})` : invites().length ? 'Tout le monde est placé. Dépose un nom ici pour l\'enlever de sa table.' : 'Aucun inscrit pour le moment.'; $('ls-hors').parentElement.classList.toggle('fini', !hors.length);
  poser($('ls-hors'), hors.map((x) => `<span class="${x.id === selL ? 'choisi' : q && norme(x.nom).includes(q) ? 'trouve' : ''}">${ligne(x)}</span>`).join(''));
  poser($('ls-tables'), ti.map(carte).join('') || '<p class="note">Aucune table. Ajoute des tables dans « Dessiner ».</p>');
}
function ouvrirTable(id) { tableVue = id; selL = null; rendre(); $('gt-fermer').focus({ preventScroll: true }); }
function rendreTable() {
  const d = $('d-table'), t = tableVue && mode !== 'export' && E.objets[tableVue]; if (!t || t.k !== 'table') { tableVue = null; if (d.open) d.close(); return; }
  const a = assis(t).filter(Boolean), g = chaises(t), xs = g.c.map((c) => c[0]), ys = g.c.map((c) => c[1]), dx = Math.max(...xs.map(Math.abs), (g.r || 60)) + (rond(t) || t.f === 'carree' ? 125 : 62), dy = Math.max(...ys.map(Math.abs), (g.r || 40)) + 80, p = E.invites[selL];
  $('gt-titre').textContent = `${t.nom} · ${pl(a.length, 'personne')} sur ${t.n}`; $('gt-prec').disabled = $('gt-suiv').disabled = tables().length < 2;
  $('gt-dessin').setAttribute('viewBox', `${t.x - dx} ${t.y - dy} ${2 * dx} ${2 * dy}`); poser($('gt-dessin'), dessin(1, { seul: t })); poser($('gt-liste'), carte(t));
  const att = invites().filter((x) => !estPlace(x)).sort((x, y) => x.nom.localeCompare(y.nom, 'fr', { numeric: true })), autres = tables().filter((x) => x.id !== t.id && libres(x).length);
  poser($('gt-actions'), !peutEcrire() ? '' : p ? `<label>${esc(p.nom)} : envoyer à<select id="gt-vers"><option value="">Choisir une table</option>${autres.map((x) => `<option value="${esc(x.id)}">${esc(x.nom)} (${pl(libres(x).length, 'place')})</option>`).join('')}</select></label>${estPlace(p) ? '<button data-gt="enlever">Enlever de la table</button>' : ''}<button data-gt="non">Annuler le choix</button>`
    : `${att.length && a.length < t.n ? `<label>Ajouter à cette table<select id="gt-ajout"><option value="">Choisir une personne à placer</option>${att.map((x) => `<option value="${esc(x.id)}">${esc(x.nom)}</option>`).join('')}</select></label>` : ''}<p class="note">Touche un nom pour l'envoyer à une autre table. Glisse-le pour changer de chaise.</p>`);
  if (!d.open) d.show();
}
function sortir(p) { if (!estPlace(p)) return; const n = E.objets[p.t].nom; changer(() => { p.t = null; p.s = 0; }); toast(`${p.nom} n'est plus à ${n}.`); }
function aTable(p, t) {   // une seule personne, première place libre
  if (p.t === t.id && estPlace(p)) return; const l = libres(t); if (!l.length) return toast(`${t.nom} est pleine. Dépose le nom sur une personne pour échanger.`);
  changer(() => { p.t = t.id; p.s = l[0]; }); toast(`${p.nom} est à ${t.nom}.`);
}
/* Pose une personne à ce rang de la liste : les suivants se décalent jusqu'à la première place libre. Table pleine : échange. */
function inserer(p, t, s) {
  const a = assis(t); if (a[s] && a[s].id === p.id) return; if (!a[s]) { changer(() => { p.t = t.id; p.s = s; }); return toast(`${p.nom} est à ${t.nom}, chaise ${s + 1}.`); }
  let f = p.t === t.id && estPlace(p) ? p.s : -1;
  if (f < 0) { for (let i = s + 1; i < t.n && f < 0; i++) if (!a[i]) f = i; for (let i = s - 1; i >= 0 && f < 0; i--) if (!a[i]) f = i; }
  if (f < 0) return versChaise(p, t, s);
  changer(() => { const d = f > s ? 1 : -1; for (let i = f; i !== s; i -= d) if (a[i - d]) a[i - d].s = i; p.t = t.id; p.s = s; }); toast(`${p.nom} est à ${t.nom}, chaise ${s + 1}.`);
}
const cibleListe = (c) => c && (c.closest('[data-ls]') || c.closest('[data-chaise]') || c.closest('.lt-tete') || c.closest('[data-lt],[data-table]') || c.closest('[data-hors]'));
function deposerListe(p, el) {
  const c = cibleListe(el); if (!c) return; const li = c.dataset.ls !== undefined, t = E.objets[(li ? c.closest('[data-lt]').dataset.lt : c.dataset.table || c.closest('[data-lt]')?.dataset.lt) || ''];
  if (c.dataset.hors !== undefined) return sortir(p); if (!t) return;
  if (li) inserer(p, t, +c.dataset.ls); else if (c.dataset.chaise !== undefined) versChaise(p, t, +c.dataset.chaise); else aTable(p, t);
}
let vise = null, glisse = 0;
function viser(x, y) {   // montre où le nom va tomber, et fait défiler près des bords
  const c = x === undefined ? null : cibleListe(document.elementFromPoint(x, y)); if (c !== vise) { vise?.classList.remove('cible'); c?.classList.add('cible'); vise = c; }
  clearInterval(glisse); glisse = 0; if (x === undefined) return; const b = tableVue ? $('d-table') : $('p-listes'), r = b.getBoundingClientRect(), haut = Math.max(r.top, 0), bas = Math.min(r.bottom, innerHeight), v = y > bas - 50 ? 14 : y < haut + 50 ? -14 : 0;
  if (v) glisse = setInterval(() => { b.scrollTop += v; if (!tableVue) document.scrollingElement.scrollTop += v; }, 16);
}
for (const z of [$('p-listes'), $('d-table')]) {
  z.addEventListener('pointerdown', (e) => {
    const c = e.target.closest('[data-li],[data-inv]'); if (!c || e.button || drag || !pret || !peutEcrire() || (e.pointerType !== 'mouse' && !e.target.closest('.poignee'))) return;
    if (e.pointerType === 'mouse') e.preventDefault(); drag = { type: 'liste', id: c.dataset.li || c.dataset.inv, x: e.clientX, y: e.clientY, pid: e.pointerId, bouge: false };
  });
  z.addEventListener('click', (e) => {
    if (Date.now() - ignorerClic < 250 || !pret) return; const c = e.target.closest('[data-li],[data-inv]'), id = c && (c.dataset.li || c.dataset.inv), p = E.invites[selL], ou = cibleListe(e.target);
    if (p && id !== p.id && ou) { selL = null; if (peutEcrire()) deposerListe(p, e.target); else changer(() => {}); return rendre(); }
    if (id) { selL = id === selL ? null : id; return rendre(); }
    if (ou && z.id === 'p-listes' && ou.dataset.hors === undefined) ouvrirTable(ou.closest('[data-lt]').dataset.lt);
  });
}
$('gt-fermer').onclick = () => { tableVue = selL = null; rendre(); };
for (const [i, d] of [['prec', -1], ['suiv', 1]]) $('gt-' + i).onclick = () => { const l = tables(), k = l.findIndex((t) => t.id === tableVue); tableVue = l[(k + d + l.length) % l.length].id; rendre(); };
$('gt-actions').onchange = (e) => { const v = e.target.value; if (!v) return; if (e.target.id === 'gt-vers') { const p = E.invites[selL]; selL = null; if (p && E.objets[v]) aTable(p, E.objets[v]); } else if (E.invites[v] && E.objets[tableVue]) aTable(E.invites[v], E.objets[tableVue]); rendre(); };
$('gt-actions').onclick = (e) => { const a = e.target.closest('[data-gt]')?.dataset.gt; if (!a) return; const p = E.invites[selL]; selL = null; if (a === 'enlever' && p) sortir(p); rendre(); };

/* ---------- Sorties ---------- */
async function copier(t, ok) { try { await navigator.clipboard.writeText(t); toast(ok); } catch { toast('La copie a été refusée par le navigateur.'); } }
$('x-copier').onclick = () => {
  const att = invites().filter((p) => !estPlace(p));
  copier('Plan de salle\n\n' + tables().map((t) => { const a = assis(t).filter(Boolean); return `${t.nom} (${a.length}/${t.n})\n${a.map((p) => '- ' + p.nom).join('\n') || '- (vide)'}`; }).join('\n\n') + (att.length ? '\n\nÀ placer\n' + att.map((p) => '- ' + p.nom).join('\n') : ''), 'Liste copiée. Tu peux la coller dans WhatsApp ou un document.');
};
$('x-traiteur').onclick = () => {
  const inv = invites();
  copier(`Bonjour,\n\nVoici les nombres pour « ${infos.titre || 'notre événement'} » :\n- ${pl(inv.length, 'personne')}\n- ${pl(tables().length, 'table')}\n${tables().map((t) => `- ${t.nom} : ${pl(assis(t).filter(Boolean).length, 'personne')}`).join('\n')}\n\nMerci de me confirmer que c'est bien noté.`, 'Message copié pour le traiteur.');
};
const opt = (i) => $('e-' + i).checked, B = 'font-family="Inter,Arial,sans-serif"';
const pub = () => opt('public');
function feuille() {   // page 1, en dixièmes de millimètre (A4 paysage) ; l'A3 est la même feuille agrandie
  const { x: X, y: Y, w, h } = cadre(), leg = opt('leg'), H = leg ? 1590 : 1700, k = Math.min(2770 / w, H / h), L = w * k, x0 = (2970 - L) / 2, inv = invites();
  let s = `<rect width="2970" height="2100" fill="#fff"/><text ${B} x="100" y="150" font-size="84" font-weight="700" fill="#0f6b43">${esc($('e-titre').value || 'Plan de salle')}</text><text ${B} x="100" y="222" font-size="42" fill="#55645c">${esc(infos.date)}${pub() ? '' : ` · ${pl(tables().length, 'table')} · ${pl(tables().reduce((n, t) => n + t.n, 0), 'chaise')} · ${pl(inv.length, 'invité')}`}${opt('arr') && !pub() ? ` · ${pl(inv.filter((p) => p.a).length, 'arrivée')}` : ''}</text>`;
  s += `<svg x="${x0}" y="280" width="${L}" height="${h * k}" viewBox="${X} ${Y} ${w} ${h}">${dessin(1, { papier: true, noms: opt('noms') && !pub(), nums: opt('nums') && !pub(), arr: opt('arr') && !pub(), public: pub() })}</svg>`;
  if (leg) { if (!pub()) [['#0f6b43', 'Complète'], ['#f2a024', 'Places libres'], ['#2563c9', 'VIP ou réservée'], ['#ffffff', 'Vide']].forEach(([c, t], i) => { s += `<circle cx="${130 + i * 440}" cy="1995" r="24" fill="${c}" stroke="#8fa198" stroke-width="4"/><text ${B} x="${170 + i * 440}" y="2010" font-size="42" fill="#14251d">${t}</text>`; });
    const m = Math.min(5, Math.floor(w / 100)); s += `<path d="M${2870 - m * 100 * k} 1975v30h${m * 100 * k}v-30" fill="none" stroke="#14251d" stroke-width="5"/><text ${B} x="2870" y="1955" text-anchor="end" font-size="38" fill="#14251d">${m} mètres</text>`; }
  return s;
}
function feuillesListes() {   // paysage, trois tables par ligne, une ligne par chaise, autant de pages que nécessaire
  const cartes = [], MAX = 30, L = 923, RH = 56, TH = 72;
  const ajoute = (nom, d, l) => { for (let i = 0; i < Math.max(1, l.length); i += MAX) cartes.push({ nom: i ? nom + ' (suite)' : nom, d, l: l.slice(i, i + MAX), i }); };
  for (const t of tables()) { const a = assis(t); ajoute(t.nom, `${a.filter(Boolean).length}/${t.n}`, Array.from({ length: t.n }, (_, i) => a[i] || null)); }
  const att = invites().filter((p) => !estPlace(p)); if (att.length) ajoute('À placer', String(att.length), att);
  const tete = `<rect width="2970" height="2100" fill="#fff"/><text ${B} x="100" y="130" font-size="62" font-weight="700" fill="#0f6b43">Liste par table</text><text ${B} x="2869" y="130" text-anchor="end" font-size="38" fill="#55645c">${esc([infos.titre, infos.date].filter(Boolean).join(' · ').slice(0, 90))}</text>`;
  const pages = []; let s = tete, y = 180;
  for (let k = 0; k < cartes.length; k += 3) {
    const r = cartes.slice(k, k + 3), n = Math.max(...r.map((c) => c.l.length), 1), h = TH + n * RH; if (y + h > 2060 && y > 180) { pages.push(s); s = tete; y = 180; }
    r.forEach((c, j2) => {
      const x = 100 + j2 * L; s += `<rect x="${x}" y="${y}" width="${L}" height="${h}" fill="#fff" stroke="#14251d" stroke-width="6"/><rect x="${x + 3}" y="${y + 3}" width="${L - 6}" height="${TH - 6}" fill="#e4f3ea"/><path d="M${x} ${y + TH}h${L}" stroke="#14251d" stroke-width="6"/><text ${B} x="${x + 24}" y="${y + 50}" font-size="42" font-weight="700" fill="#0f6b43">${esc(c.nom)}</text><text ${B} x="${x + L - 24}" y="${y + 50}" text-anchor="end" font-size="38" fill="#0f6b43">${esc(c.d)}</text>`;
      c.l.forEach((p, i) => { const v = y + TH + i * RH; if (i) s += `<path d="M${x} ${v}h${L}" stroke="#87958d" stroke-width="3"/>`; s += `<text ${B} x="${x + 70}" y="${v + 40}" text-anchor="end" font-size="32" fill="#55645c">${c.i + i + 1}</text>`; if (p) s += `<text ${B} x="${x + 94}" y="${v + 41}" font-size="37" fill="#14251d">${esc(coupe(p.nom, 38))}</text>${opt('arr') && p.a ? `<path d="M${x + L - 60} ${v + 28}l12 13 22-25" fill="none" stroke="#0f6b43" stroke-width="7"/>` : ''}`; });
      if (c.l.length < n) s += `<path d="M${x} ${y + TH + c.l.length * RH}h${L}" stroke="#87958d" stroke-width="3"/>`;
    });
    y += h + 30;
  }
  pages.push(s); return pages;
}
async function peindre(corps, larg) {
  const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2970 2100" width="${larg}" height="${Math.round(larg * 2100 / 2970)}">${corps}</svg>`); await im.decode();
  const c = document.createElement('canvas'); c.width = larg; c.height = Math.round(larg * 2100 / 2970); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c;
}
const enBlob = (c, t, k) => new Promise((ok, non) => c.toBlob((b) => b ? ok(b) : non(new Error('image')), t, k));
async function pdf(pages, a3) {   // PDF minimal : une image par page
  const [W, H] = a3 ? [1190.55, 841.89] : [841.89, 595.28], larg = a3 ? 3600 : 2700, enc = new TextEncoder(), parts = [], pos = []; let n = 0;
  const met = (x) => { const u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); n += u.length; }, objet = (i, ...x) => { pos[i] = n; met(`${i} 0 obj\n`); x.forEach(met); met('\nendobj\n'); };
  met('%PDF-1.4\n'); objet(1, '<</Type/Catalog/Pages 2 0 R>>'); objet(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`);
  for (let i = 0; i < pages.length; i++) {
    const c = await peindre(pages[i], larg), u = new Uint8Array(await (await enBlob(c, 'image/jpeg', .92)).arrayBuffer()), k = 3 + i * 3, ct = `q ${W} 0 0 ${H} 0 0 cm /I Do Q`;
    objet(k, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Contents ${k + 1} 0 R/Resources<</XObject<</I ${k + 2} 0 R>>>>>>`); objet(k + 1, `<</Length ${ct.length}>>stream\n${ct}\nendstream`);
    objet(k + 2, `<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${u.length}>>stream\n`, u, '\nendstream');
  }
  const x = n, t = pos.length; met(`xref\n0 ${t}\n0000000000 65535 f \n` + pos.slice(1).map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer<</Size ${t}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}
function csv() {
  const cel = (v) => { let t = String(v ?? ''); if (/^\s*[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
  const l = invites().map((p) => { const ok = estPlace(p); return [p.nom, ok ? E.objets[p.t].nom : 'Non placé', ok ? p.s + 1 : '', p.cat, p.a ? 'Arrivé' : '']; }).sort((a, b) => String(a[1]).localeCompare(b[1], 'fr', { numeric: true }) || a[2] - b[2]);
  return '\ufeff' + [['Nom', 'Table', 'Chaise', 'Catégorie', 'Arrivée'], ...l].map((r) => r.map(cel).join(';')).join('\r\n');
}
const fichiers = { listes: async () => ['listes-par-table.pdf', await pdf(feuillesListes(), $('e-format').value === 'A3')], pdf: async () => ['plan-de-salle.pdf', await pdf([feuille(), ...(opt('noms') && !pub() ? feuillesListes() : [])], $('e-format').value === 'A3')], image: async () => ['plan-de-salle.png', await enBlob(await peindre(feuille(), 2700), 'image/png')], csv: async () => ['liste-par-table.csv', csv()] };
$('p-export').addEventListener('input', () => { for (const k of ['noms', 'nums', 'arr']) $('e-' + k).disabled = pub(); $('x-pdf').textContent = pub() ? 'PDF : plan à afficher' : 'PDF : plan et liste par table'; rendrePlan(); });
for (const k of ['pdf', 'image', 'csv', 'listes']) $('x-' + k).onclick = async (e) => {
  const b = e.currentTarget; b.disabled = true;
  try { const [nom, data] = await fichiers[k](), u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a'); a.href = u; a.download = nom; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); toast('Fichier prêt.'); }
  catch { toast('Le fichier n\'a pas pu être créé sur cet appareil. Essaie sur un ordinateur.'); }
  b.disabled = false;
};
$('x-plan').onclick = () => copier(JSON.stringify({ salle: E.salle, objets: E.objets }), 'Plan copié. Colle-le avec « Reprendre un plan existant ».');

/* ---------- Enregistrement, liste et arrivées ----------
 * Un seul envoi à la fois, avec le numéro de version lu : si un autre appareil a enregistré
 * entre-temps, la base refuse d'écraser et renvoie son plan : les deux sont fusionnés, puis renvoyés.
 * Réseau coupé ou réponse perdue : le plan reste sur l'appareil, avec son point de départ, et repart tout seul. */
const LOCAL = 'odc_plan_salle_' + EV;
let version = 0, envoye = '', sale = false, enCours = false, minuterie = 0, curseur = null, ecart = '';
const etat = (t) => { $('etat').textContent = t; };
const texteErreur = (err) => (err && err.utilisateur ? err.message : 'Connexion impossible. Vérifie le réseau.');
function garder() { try { localStorage.setItem(LOCAL, JSON.stringify({ version, base: envoye ? JSON.parse(envoye) : {}, plan: versPlan(E) })); } catch { /* stockage plein ou refusé */ } }
function enregistrer() {
  sale = true; etat('Envoi…'); garder(); clearTimeout(minuterie); minuterie = setTimeout(envoyer, 700);
}
async function envoyer() {
  if (enCours || !sale) return; if (drag) { clearTimeout(minuterie); minuterie = setTimeout(envoyer, 700); return; }
  const p = photo(), t = JSON.stringify(p); if (t === envoye) { sale = false; etat('Enregistré'); return; }
  enCours = true; let suite = 0;
  try {
    const r = await D.enregistrerPlanSalle(EV, p, version); if (r.conflit) await connaitre(r.plan);
    if (!r.conflit) { version = r.version; envoye = t; sale = JSON.stringify(versPlan(E)) !== t; if (sale) { garder(); suite = 300; } else etat('Enregistré'); }
    else if (drag) suite = 700;   // un élément est tenu : on reprend quand il est posé
    else {
      version = r.version;
      if (r.plan) { E = depuisPlan(fusion(envoye ? JSON.parse(envoye) : {}, photo(), r.plan)); envoye = JSON.stringify(net(r.plan)); toast('Un autre appareil a aussi modifié le plan : les deux versions ont été réunies.'); } else envoye = '';
      passe = []; futur = []; selObj = null; sale = JSON.stringify(versPlan(E)) !== envoye; if (sale) { garder(); suite = 300; } else etat('Enregistré'); rendre();
    }
    if (!sale) try { localStorage.removeItem(LOCAL); } catch { /* rien */ }
  } catch (err) { etat('Pas encore enregistré'); const refus = err && err.utilisateur && !/connexion|réseau/i.test(err.message); if (refus) toast(err.message); suite = refus ? 30000 : 6000; }
  enCours = false; if (suite) { clearTimeout(minuterie); minuterie = setTimeout(envoyer, suite); }
}
addEventListener('beforeunload', (e) => { if (sale) e.preventDefault(); });
async function lireListe() {
  const l = []; let total = 1; while (l.length < total) { const r = await D.orgInscrits(EV, null, l.length); total = r.total; if (!r.lignes || !r.lignes.length) break; l.push(...r.lignes); }
  return l.filter((x) => x.statut !== 'annule').sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
}
/* Le plan reçu place une inscription que cet appareil ne connaît pas encore (table donnée au scan) : on relit la liste
 * avant de le reprendre, sinon sa place disparaîtrait au prochain enregistrement. */
const inconnues = new Map();   // référence absente de la liste → heure du dernier essai (relu au plus une fois par minute)
async function connaitre(plan) {
  const l = [...new Set(Object.keys((plan && plan.places) || {}).filter((i) => i.includes('/')).map((i) => i.split('/')[0]))].filter((r) => Date.now() - (inconnues.get(r) || 0) > 60000 && !liste.some((x) => x.reference === r));
  if (!l.length) return; const neuve = await lireListe(); liste = neuve; for (const r of l) if (!neuve.some((x) => x.reference === r)) inconnues.set(r, Date.now());
}
async function actualiser(dire) {
  const l = await lireListe(); if (drag) return; const av = new Set(liste.map((x) => x.reference)); liste = l; sim = null; simOuvert = false; E = depuisPlan(versPlan(E)); rendre();
  if (dire) { const n = l.filter((x) => !av.has(x.reference)).length; toast(n ? `${pl(n, 'nouvelle inscription')}.` : 'La liste est à jour.'); }
}
$('i-actualiser').onclick = () => actualiser(true).catch((err) => toast(texteErreur(err)));
async function suivre() {   // toutes les 10 secondes, page visible : entrées scannées, inscriptions, plan d'un autre appareil
  if (!document.hidden && !drag && !sim) {
    try {
      const r = await D.accueilDirect(EV, curseur); curseur = r.curseur; let neuf = false;
      for (const a of r.arrivees || []) { const l = liste.find((x) => x.reference === a.reference); if (l && !l.arrivee_le) { l.arrivee_le = a.arrivee_le; neuf = true; for (const p of Object.values(E.invites)) if (p.ref === a.reference) p.a = true; } }
      const c = r.compteurs || {}, som = (f) => liste.filter(f).reduce((n, x) => n + (x.personnes || 1), 0), sg = `${c.inscrits}/${c.presents}`;
      if ((c.inscrits !== som(() => true) || c.presents !== som((x) => x.arrivee_le)) && sg !== ecart) { ecart = sg; await actualiser(false); } else if (neuf) rendre();
      if (!sale && !enCours) { const q2 = await D.planSalle(EV); if (q2.version > version) await connaitre(q2.plan); if (!sale && !enCours && !drag && q2.version > version) { version = q2.version; E = depuisPlan(q2.plan); envoye = JSON.stringify(versPlan(E)); passe = []; futur = []; rendre(); } }
    } catch { /* prochain passage */ }
  }
  setTimeout(suivre, 10000);
}
function refuser(t) { etat(''); $('refus').hidden = false; $('refus').firstElementChild.textContent = t; document.querySelector('main').hidden = true; $('bilan').hidden = true; document.querySelector('.modes').hidden = true; }
async function demarrer() {
  rendre();
  if (D.mode === 'indisponible') return refuser('Connexion au serveur impossible. Vérifie le réseau, puis recharge la page.');
  if (!/^[\w-]{1,64}$/.test(EV)) return refuser('Ouvre le plan de salle depuis l\'espace organisateur de ton événement.');
  try {
    role = await D.monRole(EV); if (!role) return refuser('Connecte-toi d\'abord dans l\'espace organisateur de ton événement, puis rouvre le plan de salle.');
    if (role === 'scanner') return refuser('Ton compte sert à l\'accueil des invités. Le plan de salle est réservé aux organisateurs.');
    const [t, p, l] = await Promise.all([D.orgTableau(EV), D.planSalle(EV), lireListe()]), e = t.evenement; liste = l;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(e.date_debut || ''); infos = { titre: e.titre, date: e.date_texte || (m ? new Date(+m[1], m[2] - 1, +m[3]).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '') };
    $('ev-titre').textContent = [infos.titre, infos.date].filter(Boolean).join(' · '); $('e-titre').value = `Plan de salle, ${infos.titre}`.slice(0, 60); if (e.slug) $('retour').href = `./#event/${encodeURIComponent(e.slug)}/organisateur`;
    version = p.version; let depart = p.plan, garde = null; try { garde = JSON.parse(localStorage.getItem(LOCAL)); } catch { /* rien */ }
    E = depuisPlan(depart); envoye = JSON.stringify(versPlan(E)); pret = true; etat(peutEcrire() ? 'Enregistré' : 'Consultation seule');
    if (garde && garde.plan && peutEcrire()) {   // changements restés sur cet appareil (réseau coupé, réponse perdue, page fermée)
      E = depuisPlan(garde.version === version || !depart ? garde.plan : fusion(garde.base, garde.plan, depart));
      if (JSON.stringify(versPlan(E)) !== envoye) { enregistrer(); toast('Tes derniers changements ont été retrouvés sur cet appareil.'); } else try { localStorage.removeItem(LOCAL); } catch { /* rien */ }
    }
    if (tables().length && invites().length) mode = 'invites'; rendre(); setTimeout(suivre, 4000);
  } catch (err) { refuser(texteErreur(err)); }
}
demarrer();
})();
