/*
 * Odyssée Event-Connect · cartes : #carte (événements et points autour de moi) et #suivi (10 KM :
 * tracé, ravitaillements, position des coureurs en direct, partage de position).
 * Leaflet est chargé seulement à l'ouverture d'une carte. Séparé d'app.js le 27/12/2026
 * (découpage recommandé par la revue d'architecture) : app.js passe ses outils.
 */
window.ODC_CARTES = function (x) {
  const { C, D, I, S, TYPES, V, chargerScript, entete, esc, estEnLigne, evsPublics, normaliser, passe, prenomActuel, quand, stockage } = x;
  const rendre = (h) => x.rendre(h);
  const route = () => x.route();
  const toast = (m) => x.toast(m);
  const appareil = (() => {
    let a = stockage.lire('odc_appareil');
    if (!a) { a = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)).replace(/[^A-Za-z0-9-]/g, '').slice(0, 40).padEnd(16, '0'); stockage.ecrire('odc_appareil', a); }
    return a;
  })();
  const CARTE = { centre: [3.868, 11.515], zoom: 14, bbox: [3.845, 11.489, 3.895, 11.548] };
  // Deux cartes distinctes :
  //  - #carte : la carte générale d'Odyssée Event-Connect (événements, actions, points de collecte, « autour de moi ») ;
  //  - #suivi : la carte du 10 KM (tracé, ravitaillements, coureurs en direct), dans l'espace de la course.
  const COUCHES = [['evenements', 'Événements', '#0b4d2c'], ['actions', 'Actions', '#2f7a46'], ['points', 'Points de collecte', '#c9a400']];
  const COUCHES_COURSE = [['coureurs', 'Coureurs en direct', '#c62828']];
  const TYPES_POINT = { collecte: 'Point de collecte', tri: 'Bac de tri', compost: 'Compostage', depot: 'Dépôt de déchets' };
  // Centre approximatif des villes, pour placer les événements créés sans coordonnées précises.
  const VILLES = { yaounde: [3.8667, 11.5167], douala: [4.0511, 9.7679], bafoussam: [5.4778, 10.4176], garoua: [9.3014, 13.3977], bamenda: [5.9597, 10.1460],
    kribi: [2.9373, 9.9077], limbe: [4.0186, 9.2043], buea: [4.1527, 9.2410], ngaoundere: [7.3277, 13.5847], bertoua: [4.5774, 13.6846], ebolowa: [2.9000, 11.1500],
    bruxelles: [50.8467, 4.3525], brussels: [50.8467, 4.3525], ixelles: [50.8275, 4.3720], schaerbeek: [50.8676, 4.3737], etterbeek: [50.8361, 4.3861], 'saint-gilles': [50.8268, 4.3456],
    anderlecht: [50.8333, 4.3072], uccle: [50.8030, 4.3364], molenbeek: [50.8550, 4.3220], 'woluwe-saint-lambert': [50.8470, 4.4280], liege: [50.6326, 5.5797], namur: [50.4674, 4.8720],
    charleroi: [50.4108, 4.4446], mons: [50.4542, 3.9567], 'louvain-la-neuve': [50.6681, 4.6118], leuven: [50.8798, 4.7005], louvain: [50.8798, 4.7005], gand: [51.0543, 3.7174], gent: [51.0543, 3.7174],
    anvers: [51.2194, 4.4025], antwerpen: [51.2194, 4.4025], seraing: [50.5833, 5.5000], bastogne: [50.0000, 5.7167], arlon: [49.6833, 5.8167], wavre: [50.7167, 4.6000],
    kinshasa: [-4.3217, 15.3125], lubumbashi: [-11.6609, 27.4794], brazzaville: [-4.2634, 15.2429], libreville: [0.4162, 9.4673], dakar: [14.7167, -17.4677], abidjan: [5.3600, -4.0083],
    lome: [6.1319, 1.2228], cotonou: [6.3703, 2.3912], paris: [48.8566, 2.3522], lille: [50.6292, 3.0573], lyon: [45.7640, 4.8357], luxembourg: [49.6116, 6.1319] };
  function positionEv(e) {
    // Coordonnées vérifiées avant affichage (revue 1 n°76) : nombres finis, dans les bornes, pas 0,0.
    const la = Number(e.lat), lo = Number(e.lng);
    if (e.lat != null && e.lng != null && Number.isFinite(la) && Number.isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180 && !(la === 0 && lo === 0)) return { lat: la, lng: lo, approx: false };
    const v = normaliser(e.ville).trim().replace(/\s+/g, '-');
    const c = VILLES[v] || VILLES[v.split(/[-,(]/)[0]];
    return c ? { lat: c[0], lng: c[1], approx: true } : null;
  }
  function distanceKm(a, b) {
    const r = Math.PI / 180; const dLa = (b.lat - a.lat) * r; const dLo = (b.lng - a.lng) * r;
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2;
    return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  const fmtDist = (km) => km < 1 ? 'à moins d’1 km' : `à ${km < 10 ? km.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) : Math.round(km).toLocaleString('fr-FR')} km`;
  let carteEtat = { leaflet: null, calques: null, minuterie: null, anim: null, suivi: null };

  function arreterCarte() {
    if (carteEtat.minuterie) clearInterval(carteEtat.minuterie);
    if (carteEtat.anim) cancelAnimationFrame(carteEtat.anim);
    if (carteEtat.leaflet) { try { carteEtat.leaflet.remove(); } catch (e) { /* déjà retirée */ } }
    carteEtat = { leaflet: null, calques: null, minuterie: null, anim: null, suivi: carteEtat.suivi };
  }
  const surCarte = () => ['carte', 'suivi'].includes(route());

  const ligneCarte = (e) => `<button type="button" class="carte ev" data-action="${e.action}" data-id="${esc(e.id)}"><span class="pastille-carte" style="background:${e.couleur}">${e.ico}</span><span class="pile" style="gap:1px;flex:1;text-align:left"><b>${esc(e.titre)}</b><span class="note">${esc(e.sous)}${e.dist != null ? ' · ' + esc(fmtDist(e.dist)) : ''}</span></span><span class="chevron">›</span></button>`;
  const boutonsCouches = (liste) => `<div class="couches" role="group" aria-label="Afficher sur la carte">${liste.map(([k, t, c]) => `<button type="button" data-action="couche" data-k="${k}" aria-pressed="${S.couches[k]}" style="--c:${c}"><i></i>${t}</button>`).join('')}</div>`;

  // Carte générale : où se passent les événements, autour de moi
  V.carte = () => {
    if (!S.points && !S.pointsCharge) { S.pointsCharge = true; D.points().then((l) => { S.points = l; if (route() === 'carte') rendre(false); }).catch(() => { S.points = []; }); }
    const demo = D.mode === 'demo';
    const elements = elementsCarte();
    const enLigne = evsPublics().filter((e) => e.rubrique !== 'action' && !passe(e) && estEnLigne(e)).length;
    return `${entete('Carte des événements', 'accueil', demo ? 'Plan de démonstration' : 'OpenStreetMap')}
      ${boutonsCouches(COUCHES)}
      <div class="carte-mise"><div class="carte-boite"><div id="carte" class="carte-zone" role="application" aria-label="Carte des événements"></div>
        ${demo ? '<span class="badge-simu">Simulation</span>' : ''}</div>
      <div class="pad pile carte-liste">
        <button class="btn ${S.maPos ? 'contour' : 'vert-fonce'}" type="button" data-action="carte-pres">${I.lieu} ${S.maPos ? 'Actualiser ma position' : 'Autour de moi'}</button>
        ${S.maPos ? '<span class="note" style="margin:0">Classés du plus proche au plus éloigné. Votre position reste sur cet appareil : elle n’est ni envoyée ni enregistrée.</span>' : ''}
        <h2 class="titre" style="margin:6px 0 0">${S.maPos ? 'Les plus proches' : 'Sur la carte'}</h2>
        ${elements.length ? elements.map(ligneCarte).join('') : '<p class="vide">Aucun lieu à afficher. Activez une couche ci-dessus.</p>'}
        ${elements.some((e) => e.approx) ? '<p class="note" style="margin:0">Certains événements sont placés au centre de leur ville : l’adresse exacte est sur leur page.</p>' : ''}
        ${enLigne ? `<a class="carte lien-carte" href="#explorer"><b>${enLigne} événement${enLigne > 1 ? 's' : ''} en ligne</b><span>Voir</span></a>` : ''}
        ${demo ? '<div class="info j">' + I.info + '<span>Démonstration : le fond de plan est simulé. Sur le site, la vraie carte OpenStreetMap s’affiche avec les événements, les actions et les points de collecte.</span></div>' : ''}
      </div></div>`;
  };

  // Carte du 10 KM : tracé, ravitaillements, suivi des coureurs en direct
  V.suivi = () => {
    if (!S.suiviEtat) D.suiviEtat().then((e) => { S.suiviEtat = e || { actif: false }; if (route() === 'suivi') majPanneauPosition(); }).catch(() => {});
    const demo = D.mode === 'demo';
    const tr = (window.ODC_TRACES || {})['10'];
    return `${entete('Carte du 10 KM', 'parcours', demo ? 'Plan de démonstration · positions simulées' : 'Parcours et coureurs en direct')}
      ${boutonsCouches(COUCHES_COURSE)}
      <div class="carte-boite"><div id="carte" class="carte-zone" role="application" aria-label="Carte du parcours du 10 KM"></div>
        ${demo ? '<span class="badge-simu">Simulation</span>' : ''}</div>
      <div class="pad pile">
        <div class="legende-course"><span><i style="background:#0b4d2c"></i>Départ${tr ? ' · ' + esc(tr.depart) : ''}</span><span><i style="background:#c62828"></i>Arrivée · Musée national</span><span><i style="background:#1d5f99"></i>Ravitaillement</span><span><i style="background:#e0a800"></i>Tracé</span></div>
        <div id="panneau-position">${panneauPosition()}</div>
        <a class="carte lien-carte" href="#parcours"><b>Détail du parcours, étapes et tracé GPX</b><span>Voir</span></a>
        ${demo ? '<div class="info j">' + I.info + '<span>Démonstration : le fond de plan et les coureurs sont simulés ; le tracé jaune est la proposition du 10 km (boulevard du 20 Mai → Musée national). Sur le site, la vraie carte OpenStreetMap s’affiche avec les positions réelles des coureurs qui l’acceptent.</span></div>' : ''}
      </div>`;
  };

  function elementsCarte() {
    const l = [];
    if (S.evs) for (const e of evsPublics()) {
      if (passe(e) || estEnLigne(e)) continue;
      const k = e.rubrique === 'action' ? 'actions' : 'evenements'; if (!S.couches[k]) continue;
      const p = positionEv(e); if (!p) continue;
      l.push({ id: e.id, lien: e.slug ? '#event/' + encodeURIComponent(e.slug) : '', action: 'ouvrir-ev', titre: e.titre, sous: `${(TYPES[e.type] || TYPES.autre)[0]} · ${quand(e)}${e.ville ? ' · ' + e.ville : ''}`, lat: p.lat, lng: p.lng, approx: p.approx, couleur: k === 'actions' ? '#2f7a46' : '#0b4d2c', ico: e.type === 'course' ? I.coureur : (TYPES[e.type] || TYPES.autre)[1] });
    }
    if (S.couches.points && S.points) for (const p of S.points) if (p.lat != null && p.lng != null && p.lat !== '' && p.lng !== '' && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180) l.push({ id: p.id, action: 'voir-point', titre: p.nom, sous: [TYPES_POINT[p.type], p.horaires].filter(Boolean).join(' · '), lat: p.lat, lng: p.lng, couleur: '#c9a400', ico: I.recycle });
    if (S.maPos) { for (const e of l) e.dist = distanceKm(S.maPos, e); l.sort((a, b) => a.dist - b.dist); }
    return l;
  }

  async function positionAutour() {
    if (D.mode === 'demo') { S.maPos = { lat: CARTE.centre[0], lng: CARTE.centre[1] }; toast('Démonstration : position simulée au centre de Yaoundé.'); rendre(false); return; }
    if (!navigator.geolocation) { toast('La localisation n’est pas disponible sur cet appareil.'); return; }
    toast('Recherche de votre position…');
    navigator.geolocation.getCurrentPosition((p) => { S.maPos = { lat: p.coords.latitude, lng: p.coords.longitude }; if (route() === 'carte') rendre(false); },
      () => toast('Position indisponible : autorisez la localisation pour ce site dans les réglages.'), { enableHighAccuracy: false, maximumAge: 300000, timeout: 15000 });
  }

  function panneauPosition() {
    const e = S.suiviEtat || {};
    if (!e.actif) return `<div class="carte pile" style="gap:4px"><b>Suivi des coureurs en direct</b><span class="note">Il sera ouvert le jour de la course. Les coureurs qui le souhaitent pourront partager leur position pendant la course uniquement.</span></div>`;
    if (carteEtat.suivi) return `<div class="carte pile suivi-on" style="gap:8px"><b><i class="point-vivant"></i> Vous partagez votre position</b><span class="note">Visible par les autres sous le nom « ${esc(prenomPublic())} ». Le partage s'arrête quand vous touchez le bouton, quand vous fermez l'appli, ou à la fin du suivi.</span><button class="btn contour" data-action="stop-position">Arrêter le partage</button></div>`;
    return `<div class="carte pile" style="gap:8px"><b>Suivi des coureurs en direct</b>
      <span class="note">Partagez votre position pendant la course : vos proches vous suivent sur la carte. Seuls votre prénom et votre numéro de dossard sont affichés.</span>
      <label class="case"><input type="checkbox" id="accord-position"> <span>J'accepte de partager ma position pendant la course. Je peux l'arrêter à tout moment.</span></label>
      <button class="btn vert-fonce" data-action="partager-position">${I.lieu} Partager ma position</button></div>`;
  }
  function majPanneauPosition() { const el = document.getElementById('panneau-position'); if (el) el.innerHTML = panneauPosition(); }
  const prenomPublic = () => { const p = prenomActuel() || 'Coureur'; return p; };

  async function initCarte(course) {
    arreterCarte();
    const zone = document.getElementById('carte'); if (!zone) return;
    if (D.mode === 'demo') return planSimule(zone, course);
    try {
      if (!window.L) {
        const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'js/vendor/leaflet/leaflet.css'; document.head.appendChild(css);
        await chargerScript('js/vendor/leaflet/leaflet.js');
      }
      const L = window.L;
      const m = L.map(zone, { zoomControl: true, attributionControl: true }).setView(CARTE.centre, CARTE.zoom);
      const fc = C.carte || {};
      L.tileLayer(fc.tuiles || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: fc.zoomMax || 19, attribution: fc.attribution || '© contributeurs OpenStreetMap' }).addTo(m);
      // Taille recalculée quand la zone change (disposition ordinateur, rotation du téléphone).
      try { if (carteEtat.ro) carteEtat.ro.disconnect(); if (window.ResizeObserver) { carteEtat.ro = new ResizeObserver(() => { if (carteEtat.leaflet === m) m.invalidateSize(); }); carteEtat.ro.observe(zone); } else setTimeout(() => m.invalidateSize(), 300); } catch (x) { /* sans recalcul */ }
      carteEtat.leaflet = m; carteEtat.calques = L.layerGroup().addTo(m); const coureurs = L.layerGroup().addTo(m);
      const tr = course ? (window.ODC_TRACES || {})['10'] : null;
      if (tr) {
        L.polyline(tr.coords, { color: '#ffffff', weight: 9, opacity: 0.9 }).addTo(carteEtat.calques);
        L.polyline(tr.coords, { color: '#e0a800', weight: 5 }).addTo(carteEtat.calques).bindPopup(`<b>${esc(tr.nom)}</b><br>${esc(tr.statut)}`);
        L.circleMarker(tr.coords[0], { radius: 9, color: '#fff', weight: 2, fillColor: '#0b4d2c', fillOpacity: 1 }).bindTooltip('Départ · ' + tr.depart).addTo(carteEtat.calques);
        L.circleMarker(tr.coords[tr.coords.length - 1], { radius: 9, color: '#fff', weight: 2, fillColor: '#c62828', fillOpacity: 1 }).bindTooltip('Arrivée · Musée national').addTo(carteEtat.calques);
        for (const k of tr.ravitaillements) L.circleMarker(tr.km[k], { radius: 7, color: '#fff', weight: 2, fillColor: '#1d5f99', fillOpacity: 1 }).bindTooltip(`Ravitaillement km ${k}`).addTo(carteEtat.calques);
      }
      const icone = (couleur, ico) => L.divIcon({ className: 'repere', html: `<span style="background:${couleur}">${ico}</span>`, iconSize: [34, 34], iconAnchor: [17, 34] });
      if (!course) {
        const els = elementsCarte();
        for (const e of els) {
          // Repères utilisables au clavier (Tab puis Entrée) et nommés pour les lecteurs d'écran (revue 1 n°67).
          const mk = L.marker([e.lat, e.lng], { icon: icone(e.couleur, e.ico), title: e.titre, alt: e.titre, keyboard: true }).addTo(carteEtat.calques)
            .bindPopup(`<b>${esc(e.titre)}</b><br>${esc(e.sous)}${e.approx ? '<br><i>Position approximative (centre de la ville)</i>' : ''}${e.lien ? `<br><a href="${esc(e.lien)}">Voir l'événement</a>` : ''}`);
          const elm = mk.getElement(); if (elm) { elm.setAttribute('role', 'button'); elm.setAttribute('aria-label', e.titre + (e.sous ? ', ' + e.sous : '')); }
        }
        if (S.maPos) {
          L.circleMarker([S.maPos.lat, S.maPos.lng], { radius: 9, color: '#fff', weight: 3, fillColor: '#1d5f99', fillOpacity: 1 }).bindTooltip('Vous êtes ici').addTo(carteEtat.calques);
          const proches = els.filter((e) => e.dist < 60).slice(0, 8);
          if (proches.length) m.fitBounds(L.latLngBounds([[S.maPos.lat, S.maPos.lng], ...proches.map((e) => [e.lat, e.lng])]), { padding: [30, 30], maxZoom: 14 });
          else m.setView([S.maPos.lat, S.maPos.lng], 12);
        } else if (els.length) m.fitBounds(L.latLngBounds(els.map((e) => [e.lat, e.lng])), { padding: [30, 30], maxZoom: 13 });
        else m.setView([20, 10], 2);
        return;
      }
      const majCoureurs = async () => {
        coureurs.clearLayers(); if (!S.couches.coureurs) return;
        try {
          const ps = await D.positions();
          for (const p of ps) L.circleMarker([p.lat, p.lng], { radius: 7, color: '#fff', weight: 2, fillColor: '#c62828', fillOpacity: 1 })
            .bindTooltip(`${esc(p.prenom)}${p.dossard ? ' · ' + esc(p.dossard) : ''}`).addTo(coureurs);
        } catch (e) { /* réseau */ }
      };
      majCoureurs(); carteEtat.minuterie = setInterval(majCoureurs, 15000);
    } catch (e) {
      zone.innerHTML = `<div class="info r" style="margin:16px">${I.info}<span>La carte n'a pas pu se charger. Vérifiez votre connexion.</span></div>`;
    }
  }

  // Plan simulé pour la démonstration (aucune donnée géographique réelle)
  function planSimule(zone, course) {
    // Plan simulé : seulement les lieux à moins de 60 km du point de référence (vous, ou Yaoundé), sinon tout se tasse.
    const ref = S.maPos || { lat: CARTE.centre[0], lng: CARTE.centre[1] };
    const els = course ? [] : elementsCarte().filter((e) => distanceKm(ref, e) < 60);
    let [la0, lo0, la1, lo1] = CARTE.bbox; const W = 390, H = 330;
    if (!course && els.length) {               // carte générale : cadre ajusté aux lieux affichés
      const la = els.map((e) => e.lat).concat(S.maPos ? [S.maPos.lat] : []); const lo = els.map((e) => e.lng).concat(S.maPos ? [S.maPos.lng] : []);
      const dLa = Math.max(Math.max(...la) - Math.min(...la), 0.02) * 0.2; const dLo = Math.max(Math.max(...lo) - Math.min(...lo), 0.02) * 0.2;
      [la0, lo0, la1, lo1] = [Math.min(...la) - dLa, Math.min(...lo) - dLo, Math.max(...la) + dLa, Math.max(...lo) + dLo];
    }
    const xy = (lat, lng) => [((lng - lo0) / (lo1 - lo0)) * W, H - ((lat - la0) / (la1 - la0)) * H];
    const tr = (window.ODC_TRACES || {})['10'];
    const route = tr ? tr.coords.map((p, i) => { const [x, y] = xy(p[0], p[1]); return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; }).join(' ') : 'M70 240 C70 150 130 90 200 80 S330 90 330 160 S280 270 200 270 S90 290 70 240 Z';
    const [rdx, rdy] = tr ? xy(tr.coords[0][0], tr.coords[0][1]) : [70, 240];
    const [rax, ray] = tr ? xy(tr.coords[tr.coords.length - 1][0], tr.coords[tr.coords.length - 1][1]) : [70, 240];
    const reperes = els.map((e) => { const [x, y] = xy(e.lat, e.lng); return `<g class="repere-svg" data-action="${e.action}" data-id="${esc(e.id)}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" role="button" tabindex="0" aria-label="${esc(e.titre)}"><path d="M0 0 C-12 -14 -14 -20 -14 -26 a14 14 0 0 1 28 0 c0 6 -2 12 -14 26z" fill="${e.couleur}" stroke="#fff" stroke-width="2"/><circle cy="-26" r="6" fill="#fff"/></g>`; }).join('');
    zone.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" class="plan">
      <rect width="${W}" height="${H}" fill="#e8efe3"/>
      <g fill="#d3e5c8"><rect x="10" y="10" width="90" height="60" rx="8"/><rect x="250" y="210" width="120" height="100" rx="8"/><circle cx="300" cy="60" r="40"/><rect x="20" y="270" width="80" height="50" rx="8"/></g>
      <path d="M0 200 C80 210 120 180 180 190 S300 230 390 210" fill="none" stroke="#9cc5e8" stroke-width="10" opacity=".7"/>
      <g stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round"><path d="M0 120 L390 100"/><path d="M150 0 L170 330"/><path d="M0 300 L390 280"/><path d="M280 0 L250 330"/></g>
      <g stroke="#fff" stroke-width="4" fill="none"><path d="M0 50 L390 40"/><path d="M60 0 L80 330"/><path d="M350 0 L330 330"/><path d="M0 170 L390 160"/><path d="M215 0 L210 330"/></g>
      ${course ? `<path id="trace" d="${route}" fill="none" stroke="#f7c51e" stroke-width="6" stroke-linejoin="round"/><path d="${route}" fill="none" stroke="#0b4d2c" stroke-width="2" stroke-dasharray="6 6"/>
      <g transform="translate(${rdx.toFixed(1)} ${rdy.toFixed(1)})"><circle r="9" fill="#0b4d2c" stroke="#fff" stroke-width="2"/><text y="4" text-anchor="middle" font-size="9" font-weight="800" fill="#fff">D</text></g>
      <g transform="translate(${rax.toFixed(1)} ${ray.toFixed(1)})"><circle r="9" fill="#c62828" stroke="#fff" stroke-width="2"/><text y="4" text-anchor="middle" font-size="9" font-weight="800" fill="#fff">A</text></g>` : `<path id="trace" d="${route}" fill="none" stroke="none"/>`}
      ${reperes}
      ${!course && S.maPos ? (() => { const [x, y] = xy(S.maPos.lat, S.maPos.lng); return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="8" fill="#1d5f99" stroke="#fff" stroke-width="3"/></g>`; })() : ''}
      <g id="coureurs-simu"></g>
    </svg>`;
    const trace = zone.querySelector('#trace'); const g = zone.querySelector('#coureurs-simu');
    if (!course || !S.couches.coureurs || !trace.getTotalLength) return;
    const long = trace.getTotalLength(); const noms = ['Thierry', 'Alice', 'Michel', 'Carine', 'Paul', 'Awa', 'Joël', 'Linda', 'Eric', 'Sandrine', 'Moi'];
    const vit = noms.map((_, i) => 0.012 + (i % 5) * 0.002); const pos = noms.map((_, i) => (i * 0.07) % 1);
    g.innerHTML = noms.map((n, i) => `<g class="coureur-simu"><circle r="${n === 'Moi' ? 7 : 5}" fill="${n === 'Moi' ? '#1d5f99' : '#c62828'}" stroke="#fff" stroke-width="2"/>${n === 'Moi' ? '<text y="-10" text-anchor="middle" font-size="10" font-weight="800" fill="#1d5f99">Moi</text>' : ''}</g>`).join('');
    const pts = [...g.children]; let t0 = performance.now();
    const pas = (t) => {
      const dt = (t - t0) / 1000; t0 = t;
      pts.forEach((el, i) => { pos[i] = (pos[i] + vit[i] * dt) % 1; const p = trace.getPointAtLength(pos[i] * long); el.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`); });
      carteEtat.anim = requestAnimationFrame(pas);
    };
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) carteEtat.anim = requestAnimationFrame(pas);
    else pas(performance.now());
  }

  async function demarrerPosition() {
    const accord = document.getElementById('accord-position');
    if (!accord || !accord.checked) { toast('Cochez d’abord la case pour accepter le partage.'); return; }
    if (D.mode === 'demo') { carteEtat.suivi = { demo: true }; majPanneauPosition(); toast('Démonstration : votre position est simulée (point bleu).'); return; }
    if (!navigator.geolocation) { toast('La localisation n’est pas disponible sur cet appareil.'); return; }
    let dernier = 0;
    const id = navigator.geolocation.watchPosition(async (p) => {
      if (Date.now() - dernier < 20000) return; dernier = Date.now();
      try { await D.partagerPosition(appareil, prenomPublic(), (S.mes.find((m) => m.dossard) || {}).dossard, p.coords.latitude, p.coords.longitude); }
      catch (e) { toast(e.message); arreterPosition(); }
    }, () => { toast('Autorisez la localisation dans les réglages du téléphone.'); arreterPosition(); }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
    carteEtat.suivi = { id }; majPanneauPosition();
  }
  async function arreterPosition() {
    if (carteEtat.suivi && carteEtat.suivi.id != null && navigator.geolocation) navigator.geolocation.clearWatch(carteEtat.suivi.id);
    carteEtat.suivi = null; majPanneauPosition();
    try { await D.arreterPosition(appareil); } catch (e) { /* hors ligne */ }
  }

  return { TYPES_POINT, appareil, arreterCarte, arreterPosition, demarrerPosition, initCarte, positionAutour, etatCarte: () => carteEtat };
};
