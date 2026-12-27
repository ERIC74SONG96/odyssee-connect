/*
 * Odyssée Event-Connect · application
 * Écrans : accueil, course, inscription, paiement, dossard, fonds, don,
 * boutique, produits partenaires, espace organisateurs.
 */
{
  const C = window.ODC_CONFIG;
  const D = window.ODC_DATA.creer();
  const vue = document.getElementById('vue');

  // Relevé des erreurs (revue 1 n°96, migration 058) : en production seulement, au plus 5 par
  // ouverture de page, uniquement pour les scripts de l'application ; pas de donnée personnelle
  // (le serveur masque aussi e-mails et numéros). Lecture par les administrateurs dans Odyris.
  if (D.mode === 'production' && D.signalerErreur) {
    let nbErreurs = 0;
    const versionApp = () => (window.caches && caches.keys ? caches.keys().then((k) => k.find((x) => /^odc-v/.test(x)) || '').catch(() => '') : Promise.resolve(''));
    const signaler = (message, source) => {
      message = String(message || '').trim();
      if (!message || nbErreurs >= 5 || /Failed to fetch|NetworkError|Load failed|réseau|AbortError/i.test(message)) return;
      nbErreurs += 1;
      versionApp().then((version) => D.signalerErreur({
        message: message.slice(0, 300), source: String(source || '').slice(0, 200), version,
        page: (location.hash.slice(1).split(/[?&=]/)[0] || 'accueil').slice(0, 80), navigateur: navigator.userAgent.slice(0, 120)
      })).catch(() => { /* le relevé ne doit jamais gêner l'application */ });
    };
    window.addEventListener('error', (e) => {
      if (!e || !e.filename || e.filename.indexOf(location.origin + '/') !== 0) return;   // extensions, scripts tiers
      signaler(e.message, e.filename.replace(location.origin, '') + ':' + (e.lineno || 0) + ':' + (e.colno || 0));
    });
    window.addEventListener('unhandledrejection', (e) => {
      const r = e && e.reason; const pile = r && r.stack ? String(r.stack).split('\n').find((l) => l.indexOf(location.origin + '/') >= 0) || '' : '';
      if (!pile) return;   // promesse rejetée hors du code de l'application
      signaler('Promesse rejetée : ' + ((r && r.message) || String(r)), pile.trim().replace(location.origin, ''));
    });
  }

  // ---------------------------------------------------------------
  // Outils
  // ---------------------------------------------------------------
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Audit S13 : images d'événement ou d'organisation acceptées seulement depuis l'application ou le
  // stockage de la base (pas d'image d'un autre site qui verrait l'adresse IP des visiteurs).
  const imgSure = (u) => {
    const v = String(u || '').trim(); if (!v) return '';
    if (/^images\/[A-Za-z0-9/_.%-]+$/.test(v) && v.indexOf('..') < 0) return v;
    const base = ((window.ODC_CONFIG || {}).supabaseUrl || '').replace(/\/$/, '');
    const ok = [location.origin + '/', 'https://inscription.odyssee-env.com/', base ? base + '/storage/v1/object/public/' : null].filter(Boolean);
    return /^https:\/\/[^\s"'<>]+$/.test(v) && ok.some((o) => v.startsWith(o)) ? v : '';
  };
  window.ODC_IMG_SURE = imgSure;
  // Lien venu des données (organisateur, base) : seule une adresse https:// bien formée est acceptée.
  // esc() empêche l'injection HTML mais pas un « javascript: » ; on remplace tout autre protocole par « # ».
  const lienSur = (u) => {
    const t = String(u == null ? '' : u).trim();
    try {
      const url = new URL(t);
      if (url.protocol === 'https:' && url.hostname && !url.username && !url.password && !/\s/.test(t)) return t;
    } catch (e) { /* adresse invalide */ }
    return '#';
  };
  const fcfa = (n) => (Number(n) || 0).toLocaleString('fr-FR').replace(/ | /g, ' ') + ' FCFA';
  const dateFr = (d, h) => { try { return new Date(d).toLocaleDateString('fr-FR', h ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; } };
  // Version du texte de consentement affiché à l'inscription (enregistrée avec chaque inscription)
  const CONSENTEMENT_VERSION = '2026-11-25';
  // Version du règlement de la course acceptée à l'inscription (gardée par le serveur, migration 040)
  const REGLEMENT_VERSION = '10km-2027-v1';
  const dateLimiteEffacement = () => { const j = new Date(C.evenement.depart); j.setMonth(j.getMonth() + 3); return j.toISOString().slice(0, 10); };
  // Mineur le jour de la course ? (accord parental obligatoire)
  // Âge minimum de 10 ans apprécié le jour de la course
  const dateMaxNaissance = () => { const j = new Date(C.evenement.depart); j.setFullYear(j.getFullYear() - 10); return j.toISOString().slice(0, 10); };
  const mineurLeJourJ = (ddn) => {
    if (!ddn) return false;
    const jour = new Date(C.evenement.depart); const n = new Date(ddn);
    if (isNaN(n)) return false;
    const majorite = new Date(n); majorite.setFullYear(n.getFullYear() + 18);
    return majorite > jour;
  };
  const distance = (id) => C.distances.find((d) => d.id === id) || C.distances[C.distances.length - 1];
  const CAT = { etudiant: 'Étudiant', travailleur: 'Travailleur' };
  const STATUT_PAR = { inscrit: 'Inscrit', present: 'Présent', absent: 'Absent', annule: 'Annulé' };
  const STATUT_CAND = { nouveau: 'Nouveau', en_cours: 'En cours', accepte: 'Accepté', refuse: 'Refusé' };
  const STATUT_BEN = { nouveau: 'Nouveau', contacte: 'Contacté', retenu: 'Retenu', decline: 'Non retenu' };
  const STATUT = { en_attente: 'Paiement à effectuer', paiement_declare: 'Paiement en vérification', paye: 'Inscription validée', annule: 'Annulée', valide: 'Validé', nouvelle: 'Nouvelle', confirmee: 'Confirmée', payee: 'Payée', livree: 'Livrée', annulee: 'Annulée' };
  const stockage = {
    lire(cle) { try { return JSON.parse(localStorage.getItem(cle)); } catch (e) { return null; } },
    ecrire(cle, v) { try { localStorage.setItem(cle, JSON.stringify(v)); } catch (e) { /* navigateur sans stockage */ } },
    effacer(cle) { try { localStorage.removeItem(cle); } catch (e) { /* idem */ } }
  };

  // Inscriptions (049) : e-mail et téléphone obligatoires, comme côté serveur.
  const emailValide = (x) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(x || '').trim()) && String(x || '').trim().length <= 120;
  window.ODC_EMAIL_VALIDE = emailValide;
  // QR avec sa marge blanche DANS l'image (zone calme) : en mode sombre forcé du navigateur, le fond blanc
  // autour du QR devenait sombre et aucun scanner n'arrivait plus à le lire. Noir pur sur blanc pur.
  function qrAvecMarge(el, texte, taille) {
    const tmp = document.createElement('div');
    new window.QRCode(tmp, { text: texte, width: taille, height: taille, colorDark: '#000000', colorLight: '#ffffff', correctLevel: window.QRCode.CorrectLevel.M });
    const src = tmp.querySelector('canvas');
    if (!src) { el.innerHTML = ''; el.appendChild(tmp); return; }
    const m = Math.round(taille * 0.12);
    const cv = document.createElement('canvas'); cv.width = taille + 2 * m; cv.height = taille + 2 * m;
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(src, m, m);
    const img = new Image(); img.src = cv.toDataURL('image/png'); img.alt = el.getAttribute('aria-label') || 'Code QR';
    img.width = cv.width; img.height = cv.height; img.className = 'qr-img';
    el.innerHTML = ''; el.appendChild(img);
  }
  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), 3200);
  }

  const I = {
    ampoule: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z"/></svg>',
    loupe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    retour: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
    lieu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/></svg>',
    coeur: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/></svg>',
    coureur: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="14" cy="4" r="2"/><path d="m6 22 4-7 3 2v5M8 11l3-3 4 2 3 3M11 8l-1 5"/></svg>',
    dossard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 10h4M7 14h10"/></svg>',
    sac: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>',
    ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    bouclier: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    maillot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3c0 1.7-1.8 3-4 3S8 4.7 8 3z"/></svg>',
    short: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h14l1 15-6 1-2-8-2 8-6-1z"/></svg>',
    casquette: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M3 15c0-5 4-9 9-9s9 4 9 9H3zM3 15h18l-2 3H3z"/></svg>',
    eau: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2h4v3l2 3v12a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V8l2-3z"/><path d="M8 12h8"/></svg>',
    gel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2h5M12 2v4M9 6h6v3"/><path d="M8 9h8l1 11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z"/></svg>',
    mouchoir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="10" width="18" height="11" rx="2"/><path d="M9 10c0-3 1-6 3-7 2 1 3 4 3 7"/></svg>',
    feuille: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10z"/><path d="M2 21c0-3 1.9-5.4 5.1-6"/></svg>',
    groupe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="7" r="3"/><circle cx="17" cy="9" r="2"/><path d="M3 21a6 6 0 0 1 12 0M14 21a4 4 0 0 1 7 0"/></svg>',
    coupe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>',
    graphe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3v18h18"/><path d="M8 17v-5M13 17V8M18 17v-9"/></svg>',
    poignee: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m11 17 2 2a1 1 0 1 0 3-3"/><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.9-3.9a2 2 0 0 0-2.8 0l-.9.9a1 1 0 1 1-3-3l2.8-2.8a5 5 0 0 1 6 .8L21 7"/><path d="m21 3 1 11h-2M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3M3 4h8"/></svg>',
    livre: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 4h7a3 3 0 0 1 3 3v14a2 2 0 0 0-2-2H2zM22 4h-7a3 3 0 0 0-3 3v14a2 2 0 0 1 2-2h8z"/></svg>',
    journal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10M7 12h10M7 16h6"/></svg>',
    lecture: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m10 8 6 4-6 4z"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    cloche: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
    chapeau: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 10-10-5-10 5 10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>',
    chariot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.6L21 7H6"/></svg>',
    telephone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/></svg>',
    enveloppe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
    carte: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/></svg>',
    banque: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10h18L12 4zM5 10v8M9 10v8M15 10v8M19 10v8M3 20h18"/></svg>',
    cadenas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    fleche: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    personne: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
    partage: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>',
    telecharger: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 21h16"/></svg>',
    arbre: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22v-7M8 15h8a4 4 0 0 0 1-7.9A5 5 0 0 0 7.1 7 4 4 0 0 0 8 15z"/></svg>',
    recycle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 19H4.8a1.8 1.8 0 0 1-1.6-2.7L7.2 9.6M11 19h8.2a1.8 1.8 0 0 0 1.6-2.7l-1.2-2M14 16l-3 3 3 3M8.3 13.6 7.2 9.6l-4 1.1M9.3 5.6l1.1-1.8a1.8 1.8 0 0 1 3.1 0l3.9 6.8M13.4 10.4l4-1.1-1.1-4"/></svg>',
    reglages: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    crayon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z"/></svg>',
    logoGrand: '<svg width="56" height="56" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="57" fill="none" stroke="#f7c51e" stroke-width="5"/><circle cx="60" cy="60" r="47" fill="#f7c51e"/><path d="M36 84c0-30 21-46 49-49-3 30-21 49-49 49z" fill="#0b4d2c"/><path d="M42 78l34-34" stroke="#f7c51e" stroke-width="5" stroke-linecap="round"/></svg>',
    coeurPlein: '<svg viewBox="0 0 24 24" fill="#c62828" stroke="#c62828" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/></svg>',
    bulle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12z"/></svg>',
    drapeau: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 22V4M4 4h13l-2 4 2 4H4"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    appareil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8a2 2 0 0 1 2-2h2l2-3h6l2 3h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="4"/></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/></svg>',
    carteIco: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/></svg>',
    logo: '<svg width="40" height="40" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="17" fill="#f7c51e"/><path d="M10 26c0-10 7-15 16-16-1 10-7 16-16 16z" fill="#0b4d2c"/><path d="M12 24l11-11" stroke="#f7c51e" stroke-width="1.6" stroke-linecap="round"/></svg>'
  };

  // ---------------------------------------------------------------
  // État
  // ---------------------------------------------------------------
  const S = {
    etat: null,
    choix: { distance: '10', categorie: 'etudiant', don: 0, taille: null },
    moi: null,                              // inscription affichée { reference, telephone, prenom }
    mes: (() => { const l = stockage.lire('odc_mes'); if (Array.isArray(l)) return l; const m = stockage.lire('odc_moi'); return m ? [m] : []; })(),
    annonces: [],
    evContext: null,                        // événement actif (espace #event/<slug>), ou null = Hub
    evType: null,                           // type choisi dans le sélecteur de type (#evliste)
    ongletHack: 'presentation',             // onglet actif de l'interface hackathon (événement sans slug)
    evOnglet: null,                         // onglet de la barre de l'événement : accueil | programme | communaute | pass
    evs: null, evFiltre: 'avenir', acFiltre: 'toutes', resDist: '10', resSexe: 'tous', resTout: false, rapport: false, insEtape: 1, insData: null, fmFiltre: 'tous', evSel: null, contSel: null,
    impact: null, groupes: null, contenus: null, quiz: null,
    profil: stockage.lire('odc_profil'),
    cpt: undefined,   // compte personnel connecté (045) : { email, profil } ; null = pas connecté ; undefined = pas encore lu
    couches: { evenements: true, actions: true, points: true, coureurs: true }, points: null, suiviEtat: null, maPos: null,
    fil: null, filCat: '', coms: {}, comOuvert: null, pubApercu: null, pubPhoto: null,
    parts: stockage.lire('odc_parts') || [], cands: stockage.lire('odc_cands') || [], quizFaits: stockage.lire('odc_quiz') || {},
    don: stockage.lire('odc_don'),          // { reference, telephone, montant }
    op: 'mtn',
    panier: {},
    staff: false,
    adm: { onglet: 'tous', orgs: [], ins: [], dons: [], cmd: [], ben: [], ann: [], evs: [], par: [], cand: [], grs: [], cts: [], q: '', statut: '', dist: '' }
  };
  S.moi = S.mes[0] || null;

  // Compte personnel : billets et courses retrouvés sur tout appareil (045).
  // À la connexion, les billets et inscriptions déjà sur ce téléphone sont rattachés au compte,
  // puis ceux du compte sont ajoutés ici (marqués « compte » : retirés de l'appareil à la déconnexion).
  // Génération de session : augmentée à chaque déconnexion ou changement de compte. Une réponse
  // arrivée après coup (compte précédent, réseau lent) est ignorée : elle n'écrit jamais dans l'état.
  S.cptGen = S.cptGen || 0;
  async function lireCompte() {
    const gen = S.cptGen;
    let c = null;
    try { c = D.monCompte ? await D.monCompte() : null; } catch (e) { c = null; }
    if (gen !== S.cptGen) return S.cpt;
    S.cpt = c;
    if (S.cpt && S.cpt.profil) { S.profil = Object.assign({}, S.profil || {}, S.cpt.profil); stockage.ecrire('odc_profil', S.profil); }
    if (S.cpt) await synchroniserCompte(gen);
    return S.cpt;
  }
  async function synchroniserCompte(gen) {
    if (gen === undefined) gen = S.cptGen;
    if (!S.cpt || !D.mesBillets || gen !== S.cptGen) return;
    try {
      const locaux = S.parts.filter((p) => p.jeton && !p.compte).slice(0, 20).map((p) => ({ reference: p.reference, jeton: p.jeton, prenom: p.prenom, personnes: p.personnes, evenement_id: p.evenement_id }));
      const encore = () => gen === S.cptGen && !!S.cpt;   // session inchangée depuis le début
      if (locaux.length) { await D.rattacherBillets(locaux); if (!encore()) return; toast(`${locaux.length} billet${locaux.length > 1 ? 's' : ''} de ce téléphone ajouté${locaux.length > 1 ? 's' : ''} à votre compte`); }
      try { await D.rattacherMesCourses(); } catch (e) { /* adresse pas encore confirmée */ }
      if (!encore()) return;
      const [billets, courses] = await Promise.all([D.mesBillets(), D.mesCourses()]);
      if (!encore()) return;   // compte changé ou déconnecté pendant la lecture
      for (const b of billets || []) {
        const ev = b.evenement || {}; const x = S.parts.find((p) => p.reference === b.reference);
        const ligne = { reference: b.reference, jeton: b.jeton || (x && x.jeton) || null, personnes: b.personnes || 1, prenom: b.prenom, evenement_id: ev.id || b.evenement_id, titre: ev.titre || '', compte: true };
        if (x) Object.assign(x, ligne); else S.parts.push(ligne);
      }
      for (const c of courses || []) {
        const x = S.mes.find((m) => m.reference === c.reference);
        if (x) x.compte = true; else S.mes.push({ reference: c.reference, telephone: c.telephone, prenom: c.prenom, compte: true });
      }
      S.parts = S.parts.slice(0, 50); S.mes = S.mes.slice(0, 10); S.moi = S.moi || S.mes[0] || null; S.billetEtat = {};
      stockage.ecrire('odc_parts', S.parts); stockage.ecrire('odc_mes', S.mes);
      if (S.cptUid) stockage.ecrire('odc_cpt_uid', S.cptUid);   // propriétaire des données du compte gardées ici
    } catch (e) { /* hors ligne : on garde ce qui est sur l'appareil */ }
  }
  // Même session pour l'équipe et le compte personnel : toute déconnexion passe par ici.
  function oublierCompteLocal() {
    S.cptGen = (S.cptGen || 0) + 1;
    S.cpt = null; S.cptUid = null;
    S.parts = S.parts.filter((p) => !p.compte); S.mes = S.mes.filter((m) => !m.compte); S.moi = S.mes[0] || null; S.billetEtat = {};
    stockage.ecrire('odc_parts', S.parts); stockage.ecrire('odc_mes', S.mes); stockage.effacer('odc_cpt_uid');
  }
  window.ODC_OUBLIER_COMPTE = oublierCompteLocal;   // utilisé par l'espace organisateur (js/organisateur.js)
  async function quitterCompte() {
    oublierCompteLocal();   // invalide la génération avant même la réponse du serveur
    try { await D.compteDeconnexion(); } catch (e) { /* déjà déconnecté */ }
    S.compteEquipe = null; S.staff = false;
  }


  function ajouterMoi(m) {
    S.mes = [m].concat(S.mes.filter((x) => x.reference !== m.reference)).slice(0, 10);
    S.moi = m; S.recherche = false; stockage.ecrire('odc_mes', S.mes); stockage.effacer('odc_moi');
  }
  function retirerMoi() {
    if (S.moi) S.mes = S.mes.filter((x) => x.reference !== S.moi.reference);
    S.moi = S.mes[0] || null; S.consult = null; stockage.ecrire('odc_mes', S.mes);
  }

  // Ouverture des inscriptions (réglée par l'équipe). Sans réponse du serveur, on laisse essayer :
  // c'est le serveur qui refuse avec un message clair.
  function etatInscriptions() {
    const e = S.etat && S.etat.inscriptions;
    if (!e) return { ouvert: true, complet: false, restantes: null, message: '' };
    return { ouvert: !!e.ouvertes, complet: e.ouvertes && e.restantes <= 0, restantes: e.restantes, quota: e.quota,
             message: (e.message || '').trim() || "Les inscriptions ne sont pas encore ouvertes. Suivez nos annonces." };
  }
  function boutonInscription(d, classe) {
    const e = etatInscriptions();
    if (!e.ouvert) return `<button class="btn ${classe}" disabled>Inscriptions fermées</button><p class="note" style="margin:6px 0 0;text-align:center">${esc(e.message)}</p>`;
    if (e.complet) return `<button class="btn ${classe}" disabled>Complet</button><p class="note" style="margin:6px 0 0;text-align:center">Toutes les places de cette vague sont prises. Suivez nos annonces pour la prochaine ouverture.</p>`;
    const peu = e.restantes != null && e.restantes <= 300 ? `<p class="note" style="margin:6px 0 0;text-align:center">Plus que ${e.restantes.toLocaleString('fr-FR')} place${e.restantes > 1 ? 's' : ''} dans cette vague.</p>` : '';
    return `<a class="btn ${classe}" href="#inscription" data-action="ins-debut">S'inscrire au ${esc(d.km)}${classe === 'vert-fonce' ? ' ' + I.fleche : ''}</a>${peu}`;
  }
  // Clé d'envoi : la même pour toutes les tentatives d'un même formulaire (évite les doubles inscriptions).
  // Gardée pour la session de l'onglet : après un rechargement, les mêmes informations renvoient la même référence.
  const CLE_ENVOI = 'odc_cle_envoi';
  const cleSession = {
    lire() { try { return sessionStorage.getItem(CLE_ENVOI); } catch (e) { return null; } },
    ecrire(v) { try { sessionStorage.setItem(CLE_ENVOI, v); } catch (e) { /* stockage indisponible : mémoire seule */ } },
    effacer() { try { sessionStorage.removeItem(CLE_ENVOI); } catch (e) { /* idem */ } }
  };
  function cleEnvoi() {
    if (!S.cleEnvoi) S.cleEnvoi = cleSession.lire() || nouvelleCle();
    cleSession.ecrire(S.cleEnvoi);
    return S.cleEnvoi;
  }
  function nouvelleCle() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  // ---------- Événements privés (migration 060) ----------
  // Un événement privé n'est dans aucune liste publique ; il s'ouvre par #inv/<code>. Les codes ouverts sur cet
  // appareil sont gardés (au plus 20) pour retrouver l'événement, son pass et son espace après un rechargement.
  const RX_INV = /^[a-z0-9]{24}$/;
  const estPrive = (e) => !!(e && e.visibilite === 'prive');
  const evsPublics = () => (S.evs || []).filter((e) => !estPrive(e));
  function enregistrerPrive(ev, code) {
    ev.invitation = code;
    window.ODC_CODES_INVITATION = window.ODC_CODES_INVITATION || {};
    if (ev.slug) window.ODC_CODES_INVITATION[ev.slug] = code;
    return ev;
  }
  async function evenementsPrives() {
    const codes = (stockage.lire('odc_invitations') || []).filter((c) => RX_INV.test(c));
    if (!codes.length || !D.evenementInvitation) return [];
    const res = await Promise.all(codes.map((c) => D.evenementInvitation(c).then((ev) => ({ c, ev }), () => ({ c, ev: undefined }))));
    // Code remplacé par les organisateurs (ou événement retiré) : on l'oublie ; erreur réseau : on le garde.
    const gardes = res.filter((x) => x.ev !== null).map((x) => x.c);
    if (gardes.length !== codes.length) stockage.ecrire('odc_invitations', gardes);
    return res.filter((x) => x.ev).map((x) => enregistrerPrive(x.ev, x.c));
  }
  // Membre d'une organisation : ses événements privés restent ouvrables depuis « Mes événements à gérer ».
  function garderInvitationsEquipe(l) {
    const codes = stockage.lire('odc_invitations') || [];
    const nouveaux = (l || []).map((x) => x.code_invitation).filter((c) => RX_INV.test(c || '') && !codes.includes(c));
    if (!nouveaux.length) return;
    stockage.ecrire('odc_invitations', nouveaux.concat(codes).slice(0, 20));
    chargerEtat();
  }
  window.ODC_GARDER_INVITATION = (code) => garderInvitationsEquipe([{ code_invitation: code }]);
  async function ouvrirInvitation(code) {
    if (S.invOuverture === code) return; S.invOuverture = code; S.invErreur = null;
    try {
      const ev = await D.evenementInvitation(code);
      if (!ev) { S.invErreur = 'introuvable'; rendre(false); return; }
      const codes = [code].concat((stockage.lire('odc_invitations') || []).filter((c) => c !== code && RX_INV.test(c))).slice(0, 20);
      stockage.ecrire('odc_invitations', codes);
      enregistrerPrive(ev, code);
      S.evs = (S.evs || []).filter((x) => x.id !== ev.id).concat([ev]);
      location.replace('#event/' + encodeURIComponent(ev.slug));
    } catch (e) { S.invErreur = 'reseau'; S.invOuverture = null; rendre(false); }
  }
  const vueInvitation = () => `${entete('Invitation', 'accueil')}<div class="pad pile">${S.invErreur === 'introuvable'
      ? `<div class="info r">${I.info}<span>Cette invitation n'est plus valable : les organisateurs ont peut-être changé le lien. Demandez-leur le nouveau lien.</span></div>`
      : S.invErreur === 'reseau' ? `<div class="info r">${I.info}<span>Connexion impossible. Vérifiez votre réseau, puis rouvrez le lien d'invitation.</span></div>`
      : '<p class="vide">Ouverture de l\'invitation…</p>'}</div>`;

  async function chargerEtat() {
    try {
      // Chaque source est indépendante : une panne de l'une ne bloque plus les autres. Si la liste des événements
      // ne se charge pas, on garde l'état précédent (jamais un faux « aucun événement ») et on réessaie.
      const [etat, ann, evs] = await Promise.all([
        D.etatPublic().catch(() => S.etat),
        D.annonces().catch(() => S.annonces),
        D.evenements().then((x) => x || [], () => null)
      ]);
      S.etat = etat; S.annonces = ann || [];
      if (evs) S.evs = evs.concat(await evenementsPrives());
      else { clearTimeout(S.relanceEvs); S.relanceEvs = setTimeout(chargerEtat, 6000); }
      const v = route();
      if (['accueil', 'fonds', 'course', 'actualites', 'resultats', 'evenements', 'explorer', 'actions', 'evenement', 'espace', 'organisation'].includes(v)) rendre(false);
    } catch (e) { /* hors ligne : les écrans affichent sans chiffres */ }
  }

  // ---------------------------------------------------------------
  // Morceaux réutilisables
  // ---------------------------------------------------------------
  const entete = (titre, retour, sous) => `
    <header class="entete">
      ${retour ? `<a class="rond" href="#${retour}" aria-label="Retour">${I.retour}</a>` : I.logo}
      <h1>${esc(titre)}${sous ? `<small>${esc(sous)}</small>` : ''}</h1>
    </header>`;

  const etapes = (n) => `<ol class="etapes2" aria-label="Étape ${n} sur 4">${['Profil', 'Course', 'Paiement', 'Confirmation'].map((t, i) =>
    `<li class="${i + 1 < n ? 'fait' : i + 1 === n ? 'actuel' : ''}"><span>${i + 1 < n ? '✓' : i + 1}</span>${t}</li>`).join('')}</ol>`;

  const compte = () => `
    <div class="compte" role="timer" aria-label="Compte à rebours avant le départ" data-cd="${esc(C.evenement.depart)}">
      <div><b class="j" data-u="j">–</b><span>Jours</span></div>
      <div><b data-u="h">–</b><span>Heures</span></div>
      <div><b data-u="m">–</b><span>Min</span></div>
      <div><b data-u="s">–</b><span>Sec</span></div>
    </div>`;

  const dateCourse = () => `${C.evenement.dateTexte} · départ à ${C.evenement.heureTexte}${C.evenement.dateProvisoire ? ' · date provisoire' : ''}`;


  function blocPaiement(type, ref, tel, montant) {
    const mm = C.mobileMoney;
    // On ne propose que les opérateurs dont le numéro est connu (tous si aucun ne l'est encore).
    const avecNumero = ['mtn', 'orange'].filter((k) => mm[k] && mm[k].numero);
    const ops = avecNumero.length ? avecNumero : ['mtn', 'orange'];
    if (!ops.includes(S.op)) S.op = ops[0];
    const o = mm[S.op];
    return `
      <div class="pad pile">
        <h2 class="titre-centre">${type === 'don' ? 'Montant du don' : 'Frais d’inscription'}</h2>
        <div class="frais"><span>${fcfa(montant)}</span><small>Référence <b>${esc(ref)}</b></small></div>
        <h2 class="titre-centre">Choisissez un moyen de paiement</h2>
        <div class="pile" role="radiogroup" aria-label="Moyen de paiement">
          <div class="moyen actif" role="radio" aria-checked="true"><span class="m-ico">${I.telephone}</span><span class="pile" style="gap:0;flex:1"><b>Mobile Money</b><span>${ops.map((k) => (k === 'mtn' ? 'MTN' : 'Orange')).join(', ')}</span></span><span class="radio-o on"></span></div>
          <div class="moyen bientot" role="radio" aria-checked="false" aria-disabled="true"><span class="m-ico">${I.carte}</span><span class="pile" style="gap:0;flex:1"><b>Carte bancaire</b><span>Visa · bientôt</span></span><span class="radio-o"></span></div>
          <div class="moyen bientot" role="radio" aria-checked="false" aria-disabled="true"><span class="m-ico">${I.banque}</span><span class="pile" style="gap:0;flex:1"><b>Paiement en agence</b><span>Partenaires agréés · bientôt</span></span><span class="radio-o"></span></div>
        </div>
        <div class="carte pile" style="gap:10px">
          <div class="ops" role="radiogroup" aria-label="Opérateur">${ops.map((k) => `<button type="button" class="op-choix" data-action="op" data-op="${k}" role="radio" aria-checked="${S.op === k}"><span class="op ${k}">${k === 'mtn' ? 'MoMo' : 'OM'}</span>${esc(mm[k].nom)}</button>`).join('')}</div>
          <ol class="etp">
            <li>Composez <b>${esc(o.code)}</b> sur votre téléphone.</li>
            <li>Envoyez <b>${fcfa(montant)}</b> ${o.numero ? `au <b>${esc(o.numero)}</b> (${esc(mm.beneficiaire)})` : `au numéro de l'association <b>(communiqué à l'ouverture des inscriptions)</b>`}.</li>
            <li>En motif, indiquez <span class="ref">${esc(ref)}</span>.</li>
            <li>Recopiez l'identifiant reçu par SMS.</li>
          </ol>
          <form data-form="declarer" data-type="${type}" data-ref="${esc(ref)}" data-tel="${esc(tel)}" class="pile" novalidate>
            <label class="champ">Identifiant de la transaction <small>Exemple : MP261124.1532.A12345</small>
              <input name="tx" required minlength="4" maxlength="60" autocomplete="off"></label>
            <p class="erreur" role="alert"></p>
            <button class="btn vert-fonce" type="submit">${I.cadenas} Payer ${fcfa(montant)}</button>
          </form>
        </div>
        <p class="note" style="text-align:center;margin:0">L'équipe vérifie chaque paiement avant de valider ${type === 'don' ? 'le don' : 'le dossard'}.</p>
      </div>`;
  }

  // ---------------------------------------------------------------
  // Écrans
  // ---------------------------------------------------------------
  const V = {};
  V.invitation = () => vueInvitation();

  const couleurDist = { vert: ['#e6f2e3', '#0b4d2c'], jaune: ['#fdf3cf', '#13241a'], rouge: ['#fde8e8', '#c62828'] };
  function lignesDistances(choisi, action) {
    return `<div class="pile" role="radiogroup" aria-label="Distance">${C.distances.map((d) => {
      const [fond, enc] = couleurDist[d.couleur] || couleurDist.vert; const on = d.id === choisi;
      return `<button type="button" class="dist-ligne${on ? ' on' : ''}" data-action="${action}" data-id="${d.id}" role="radio" aria-checked="${on}" style="background:${fond};--c:${enc}">
        <img class="dist-ico" src="images/coureur-vert.webp" alt="">
        <span class="pile" style="gap:0;flex:1;text-align:left"><b>${esc(d.km.toUpperCase())} – ${esc(d.nom)}</b><span>${esc(d.public)}</span></span>
        <span class="radio-o${on ? ' on' : ''}" style="--c:${enc}"></span></button>`;
    }).join('')}</div>`;
  }

  const prenomActuel = () => (S.profil && S.profil.prenom) || (S.moi && S.moi.prenom) || '';

  // ---------- Hub « Découvrir » (étape 1 du modèle multi-organisations) ----------
  // Catégories du catalogue : un clic filtre tous les événements, quelle que soit l'organisation.
  // Types réels de public.evenements : webinaire, conference, forum, atelier, soiree, hackathon, course
  // (+ types d'actions). « __enligne » : tout événement en ligne (lieu « En ligne », migration 026).
  const HUB_CATS = [
    ['tous', 'Tous', I.groupe, null, ''],
    ['webinaire', 'Webinaires', I.lecture, ['webinaire', '__enligne'], ''],
    ['hackathon', 'Hackathons', I.ampoule, ['hackathon'], ''],
    ['course', 'Marathons', I.coureur, ['course'], ''],
    ['conference', 'Conférences', I.bulle, ['conference', 'forum'], ''],
    ['formation', 'Ateliers', I.chapeau, ['atelier'], 'Guides, vidéos et quiz : voir la rubrique <a href="#formations">Formations</a>.']
  ];
  const HUB_MAX = 6;
  const lienEv = (e) => (e.slug ? `href="#event/${encodeURIComponent(e.slug)}"` : `href="#evenement" data-action="ouvrir-ev" data-id="${esc(e.id)}"`);
  const orgEv = (e) => e.organisation_nom || "L'Odyssée de l'environnement";
  function hubCatalogue() {
    if (!S.evs) return '<p class="vide">Chargement…</p>';
    const cat = HUB_CATS.find((c) => c[0] === (S.hubCat || 'tous')) || HUB_CATS[0];
    const q = (S.hubQ || '').trim().toLowerCase();
    const l = evsPublics().filter((e) => e.rubrique !== 'action' && !passe(e))
      .filter((e) => !cat[3] || cat[3].includes(e.type) || (cat[3].includes('__enligne') && estEnLigne(e)))
      .filter((e) => !q || [e.titre, e.ville, e.resume, orgEv(e)].filter(Boolean).join(' ').toLowerCase().includes(q));
    const aide = cat[4] ? `<p class="note" style="margin:0">${cat[4]}</p>` : '';
    const filtre = q || (S.hubCat && S.hubCat !== 'tous');
    if (!l.length) {
      return `${aide}<div class="carte pile" style="gap:8px;text-align:center"><p class="vide" style="margin:0">${q ? 'Aucun événement ne correspond à « ' + esc(S.hubQ) + ' ».' : cat[0] === 'webinaire' ? 'Aucun webinaire à venir pour le moment. Revenez bientôt.' : 'Aucun événement de ce type pour le moment. Revenez bientôt.'}</p>
        ${filtre ? '<button type="button" class="btn contour" data-action="hub-reset">Réinitialiser la recherche</button>' : ''}</div>`;
    }
    const tout = S.hubTout || l.length <= HUB_MAX;
    const cartes = (tout ? l : l.slice(0, HUB_MAX)).map((e) => `<a class="carte hub-ev" ${lienEv(e)}>
        ${visuelEv(e, 'ev-vignette')}
        <span class="pile" style="gap:2px;flex:1;min-width:0">
          <b>${esc(e.titre)}</b>
          <span class="note">${esc(orgEv(e))}</span>
          <span class="note" style="display:flex;gap:6px;align-items:center">${I.cal}${esc(quand(e))}${e.ville ? ' · ' + esc(e.ville) : ''}</span>
        </span><span class="chevron" aria-hidden="true">›</span></a>`).join('');
    return `<p class="note" style="margin:0">${l.length} événement${l.length > 1 ? 's' : ''}${filtre ? ' trouvé' + (l.length > 1 ? 's' : '') : ' à venir'}</p>${aide}${cartes}
      ${tout ? '' : `<button type="button" class="btn contour" data-action="hub-tout">Voir les ${l.length} événements</button>`}`;
  }
  function hubUne() {
    const evs = evsPublics().filter((e) => e.rubrique !== 'action' && !passe(e) && e.inscription !== 'course20km').slice(0, 6);
    const dixKm = `<a class="une-carte" href="#course"><img src="images/coureurs.webp" alt="" loading="lazy"><span class="une-voile"></span>
        <span class="une-txt"><b>10 KM de Yaoundé 2027</b><span>${esc(C.evenement.dateTexte)} · Yaoundé</span><em>L'Odyssée de l'environnement</em></span></a>`;
    return dixKm + evs.map((e) => {
      const img = imageCarteEv(e);
      return `<a class="une-carte" ${lienEv(e)}>${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span class="une-fond" style="background:${esc(e.couleur || 'var(--vert)')}"></span>`}<span class="une-voile"></span>
        <span class="une-txt"><b>${esc(e.titre)}</b><span>${esc(quand(e))}${e.ville ? ' · ' + esc(e.ville) : ''}</span><em>${esc(orgEv(e))}</em></span></a>`;
    }).join('');
  }
  function hubOrganisations() {
    const vues = new Map();
    for (const e of evsPublics().filter((x) => x.rubrique !== 'action')) { const n = orgEv(e); if (!vues.has(n)) vues.set(n, { nom: n, n: 0, slug: e.organisation_slug || 'odyssee' }); vues.get(n).n += 1; }
    // La recherche de l'accueil filtre aussi les organisations (nom).
    const q = (S.hubQ || '').trim().toLowerCase();
    const l = [...vues.values()].filter((o) => !q || o.nom.toLowerCase().includes(q));
    if (!l.length) return '';
    return `<h2 class="titre" style="margin:16px 0 2px">Organisations</h2><p class="note" style="margin:0 0 8px">${q ? 'Organisations correspondant à votre recherche.' : 'Organisations qui ont des événements publiés.'}</p>
      <div class="hub-orgs">${l.map((o) => `<a class="hub-org" href="#organisation/${encodeURIComponent(o.slug)}">
        <span class="hub-org-ico">${esc(o.nom.replace(/^L'/, '').charAt(0))}</span><b>${esc(o.nom)}</b><span class="note">${o.n} événement${o.n > 1 ? 's' : ''}</span></a>`).join('')}
        <a class="hub-org hub-org-plus" href="#partenariat"><span class="hub-org-ico">${I.plus}</span><b>Votre organisation ?</b><span class="note">Créer votre espace</span></a></div>`;
  }

  V.accueil = () => {
    const prochains = S.evs ? evsPublics().filter((e) => !passe(e)) : [];
    const course = prochains.find((e) => e.inscription === 'course20km');
    const jours = Math.max(0, Math.floor((new Date(C.evenement.depart) - Date.now()) / 86400000));
    const tuiles = [
      ['evenements', 'Événements', I.cal, 't1'], ['actions', 'Actions environnementales', I.feuille, 't2'], ['communaute', 'Communauté', I.groupe, 't3'],
      ['formations', 'Formations', I.chapeau, 't4'], ['boutique', 'Boutique', I.chariot, 't5'], ['impact', 'Impact', I.graphe, 't6']
    ];
    return `
      <header class="barre-acc">
        <a class="rond-clair" href="#services" aria-label="Tous les services">${I.menu}</a>
        <h1>Accueil</h1>
        <a class="rond-clair" href="#actualites" aria-label="Actualités">${I.cloche}${S.annonces.length ? '<i class="pastille-rouge"></i>' : ''}</a>
      </header>
      <section class="hub-tete">
        <h2>Découvrir les événements</h2>
        <p>Webinaires, hackathons, courses et conférences de toutes les organisations, au même endroit.</p>
        <label class="hub-recherche">${I.loupe}<input type="search" data-hub="q" placeholder="Rechercher un événement, une organisation…" value="${esc(S.hubQ || '')}" aria-label="Rechercher un événement ou une organisation"></label>
      </section>
      <nav class="hub-cats" aria-label="Types d'événements">${HUB_CATS.map(([v, t, ico]) => `<button type="button" data-action="hub-cat" data-v="${v}" aria-pressed="${(S.hubCat || 'tous') === v}"><span>${ico}</span>${t}</button>`).join('')}</nav>
      <h2 class="titre" style="margin:14px 16px 2px">À la une</h2>
      <p class="note" style="margin:0 16px 8px">Notre sélection du moment. La recherche et les catégories filtrent la liste plus bas.</p>
      <div class="une-boite"><div class="une-carrousel" id="une-carrousel" tabindex="0" aria-label="Événements à la une (faites glisser)">${hubUne()}</div>
        <button type="button" class="une-fleche g" data-action="une-defiler" data-d="-1" aria-label="Événements précédents">‹</button>
        <button type="button" class="une-fleche d" data-action="une-defiler" data-d="1" aria-label="Événements suivants">›</button>
        <div class="une-points" id="une-points" aria-hidden="true"></div></div>
      <div class="pad pile hub-liste" style="padding-bottom:0">
        <h2 class="titre" style="margin:6px 0 0">${esc(!S.hubCat || S.hubCat === 'tous' ? 'Tous les événements' : (HUB_CATS.find((c) => c[0] === S.hubCat) || HUB_CATS[0])[1])}</h2>
        <div id="hub-res" class="pile" aria-live="polite">${hubCatalogue()}</div>
        <div id="hub-orgs-zone">${hubOrganisations()}</div>
        <h2 class="titre" style="margin:16px 0 0">Odyssée Event-Connect</h2>
      </div>
      <nav class="tuiles" aria-label="Services principaux">${tuiles.map(([h, t, ico, c]) => `<a href="#${h}" class="${c}"><span>${ico}</span>${t}</a>`).join('')}</nav>
      <a class="tous-services" href="#services">Tous les services ›</a>
      ${S.fil && S.fil.filter((x) => x.statut === 'publie').length ? `<div style="display:flex;justify-content:space-between;align-items:baseline;padding:0 16px"><h2 class="titre" style="margin:14px 0 8px">Dernières photos</h2><a href="#fil" class="lien-plus">Voir le fil</a></div>
      <div class="bande-photos">${S.fil.filter((x) => x.statut === 'publie').slice(0, 6).map((x) => `<a href="#fil"><img src="${esc(D.urlPhoto(x.photo))}" alt="${esc(x.texte || 'Photo de ' + x.auteur)}" loading="lazy"><span>${esc(x.auteur)}</span></a>`).join('')}</div>` : ''}
      <div class="pad pile">
        ${S.etat && S.etat.resultats ? `<a class="carte lien-carte" href="#resultats" style="background:var(--jaune);border-color:var(--jaune)"><b>Résultats de la course</b><span>Voir</span></a>` : ''}
        ${S.annonces.length ? `
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:6px"><h2 class="titre" style="margin:0">Actualités</h2><a href="#actualites" style="font-weight:700;font-size:14px">Tout voir</a></div>
        ${S.annonces.slice(0, 2).map((a) => carteAnnonce(a, true)).join('')}` : ''}
        <p class="note" style="text-align:center;margin-top:6px"><a href="${esc(C.siteUrl)}" rel="noopener">Site officiel des 10 KM</a> · <a href="#admin">Espace organisateurs</a></p>
      </div>`;
  };

  V.services = () => `${entete('Tous les services', 'accueil')}
    <nav class="modules" aria-label="Services" style="padding-top:16px">${MODULES.map(([h, t, ico, c]) => `<a href="#${h}" class="m-${c}"><span>${ico}</span>${t}</a>`).join('')}</nav>
    <div class="pad pile">
      <a class="carte lien-carte" href="#inscriptions"><b>Mes inscriptions et mes billets</b><span>Voir</span></a>
      <a class="carte lien-carte" href="#partenariat"><b>Devenir partenaire</b><span>Voir</span></a>
    </div>`;

  // Écran d'ouverture
  V.bienvenue = () => `
    <section class="ouverture">
      <div class="ouv-haut">
        <svg class="ouv-logo" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="57" fill="none" stroke="#f7c51e" stroke-width="4"/><circle cx="60" cy="60" r="48" fill="#f7c51e"/><path d="M36 84c0-30 21-46 49-49-3 30-21 49-49 49z" fill="#0b4d2c"/><path d="M42 78l34-34" stroke="#f7c51e" stroke-width="5" stroke-linecap="round"/></svg>
        <h1><span>ODYSSÉE</span><small>EVENT-CONNECT</small></h1>
        <svg class="ouv-trait" viewBox="0 0 220 24" aria-hidden="true"><path d="M6 18 C70 2 150 0 214 8" fill="none" stroke="#f7c51e" stroke-width="5" stroke-linecap="round"/></svg>
        <p class="ouv-slogan">Vos événements, inscriptions<br>et billets QR, partout dans le monde.</p>
      </div>
      <svg class="ouv-paysage" viewBox="0 0 390 170" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <g fill="#2f7a46" opacity=".55"><rect x="196" y="58" width="18" height="70"/><rect x="218" y="38" width="22" height="90"/><rect x="244" y="66" width="16" height="62"/><rect x="264" y="48" width="20" height="80"/><rect x="288" y="72" width="14" height="56"/><rect x="306" y="56" width="18" height="72"/></g>
        <path d="M0 120 C80 96 160 104 230 112 C300 120 350 104 390 98 L390 170 L0 170 Z" fill="#3d8b3d"/>
        <path d="M0 140 C90 120 200 128 270 136 C330 142 360 130 390 126 L390 170 L0 170 Z" fill="#5aa83f"/>
        <g fill="#1f5f33"><path d="M40 118 C10 116 6 92 30 86 C30 66 66 64 72 80 C96 78 100 104 80 112 Z"/><rect x="50" y="108" width="6" height="26"/><path d="M110 124 C92 122 92 104 106 100 C108 88 130 88 132 100 C146 102 144 122 128 124 Z"/><rect x="117" y="120" width="4" height="16"/></g>
        <g fill="#1f5f33"><path d="M330 120 c-6-20 6-40 14-46 c8 6 20 26 14 46 z"/><rect x="342" y="116" width="4" height="18"/></g>
        <path d="M0 158 C120 146 260 150 390 160" fill="none" stroke="#f7c51e" stroke-width="5" opacity=".9"/>
      </svg>
      <div class="ouv-boutons">
        <a class="btn j" href="#compte" data-action="vu">Créer un compte</a>
        <a class="btn ouv-contour" href="#connexion" data-action="vu">Se connecter</a>
        <a class="ouv-passer" href="#accueil" data-action="vu">Découvrir l'application</a>
      </div>
    </section>`;

  V.compte = () => {
    if (S.cpt) return `${entete('Mon profil', 'profil')}<div class="pad pile"><div class="info">${I.ok}<span>Vous êtes connecté avec <b>${esc(S.cpt.email)}</b>.</span></div><a class="btn" href="#profil">Aller à mon profil</a></div>`;
    if (S.cptAttente) return `${entete('Confirmez votre adresse', 'bienvenue')}
      <div class="pad pile"><div class="info">${I.enveloppe}<span>Un e-mail de confirmation vient d'être envoyé à <b>${esc(S.cptAttente)}</b>. Ouvrez le lien qu'il contient, puis connectez-vous : vos inscriptions vous suivront sur tous vos appareils.</span></div>
        <p class="note" style="margin:0">Rien reçu après quelques minutes ? Regardez dans les courriers indésirables. Si un compte existe déjà avec cette adresse, aucun nouvel e-mail n'est envoyé : connectez-vous, ou utilisez « Mot de passe oublié ».</p>
        <a class="btn" href="#connexion">Se connecter</a>
        ${D.renvoyerConfirmation ? `<button class="btn contour" type="button" data-action="compte-renvoyer"${S.cptRenvoye ? ' disabled' : ''}>${S.cptRenvoye ? 'E-mail renvoyé' : 'Renvoyer l\'e-mail de confirmation'}</button>` : ''}</div>`;
    const P = S.profil || {};
    return `${entete('Créer un compte', 'bienvenue')}
    <div class="pad">
      <form data-form="compte-creer" novalidate>
        <p class="note" style="margin:0">Un compte pour retrouver vos événements, vos billets (QR codes) et vos inscriptions sur n'importe quel téléphone ou ordinateur.</p>
        <div class="grille2"><label class="champ">Prénom<input name="prenom" required maxlength="80" autocomplete="given-name" value="${esc(P.prenom || '')}"></label>
        <label class="champ">Nom<input name="nom" required maxlength="80" autocomplete="family-name" value="${esc(P.nom || '')}"></label></div>
        <label class="champ">E-mail<input name="email" required type="email" maxlength="120" autocomplete="email"></label>
        <label class="champ">Mot de passe <small>12 caractères, avec lettres et chiffres</small><input name="mdp" required type="password" minlength="12" maxlength="72" autocomplete="new-password"></label>
        <label class="champ">Téléphone <small>avec l'indicatif du pays</small><input name="telephone" required type="tel" inputmode="tel" maxlength="20" autocomplete="tel" placeholder="+32 … ou +237 …" value="${esc(P.telephone || '')}"></label>
        <label class="champ">Ville <small>facultatif</small><input name="ville" maxlength="80" autocomplete="address-level2" placeholder="Bruxelles, Yaoundé…" value="${esc(P.ville || '')}"></label>
        <label class="case"><input type="checkbox" name="consentement" required> <span>J'accepte qu'Odyssée Event-Connect garde ces informations pour gérer mon compte et mes inscriptions, conformément au RGPD et aux lois de protection des données du pays où je me trouve. Je peux les consulter, les corriger ou supprimer mon compte à tout moment (Paramètres, ou contact@odyssee-env.org). <a href="#confidentialite" target="_blank" rel="noopener">Confidentialité</a> · <a href="#conditions" target="_blank" rel="noopener">conditions</a>.</span></label>
        <p class="erreur" role="alert"></p>
        <button class="btn" type="submit">Créer mon compte</button>
        <a class="btn contour" href="#connexion">J'ai déjà un compte : me connecter</a>
      </form>
    </div>`;
  };

  V.connexion = () => S.cpt ? V.compte() : `${entete('Se connecter', 'bienvenue')}
    <div class="pad pile">
      <form data-form="compte-connexion" class="carte" novalidate>
        <b>Mon compte</b>
        <label class="champ">E-mail<input name="email" required type="email" maxlength="120" autocomplete="username"></label>
        <label class="champ">Mot de passe<input name="mdp" required type="password" maxlength="72" autocomplete="current-password"></label>
        <p class="erreur" role="alert"></p>
        <button class="btn" type="submit">Se connecter</button>
        ${D.mode !== 'demo' ? '<a class="lien-equipe" href="#motdepasse-oubli">Mot de passe oublié ?</a>' : ''}
      </form>
      <a class="btn contour" href="#compte">Pas encore de compte ? En créer un</a>
      <details class="carte">
        <summary><b>Inscrit au 10 KM sans compte ?</b></summary>
        <p class="note">Retrouvez votre inscription avec sa référence (elle commence par ODY) et votre téléphone.</p>
        <form data-form="retrouver" novalidate>
          <label class="champ">Référence<input name="reference" required placeholder="ODY-XXXXXX" maxlength="20" autocapitalize="characters" autocomplete="off"></label>
          <label class="champ">Téléphone<input name="telephone" required type="tel" inputmode="tel" maxlength="20"></label>
          <p class="erreur" role="alert"></p>
          <button class="btn contour" type="submit">Retrouver mon inscription</button>
        </form>
      </details>
    </div>`;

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

  V.fonds = () => {
    const publics = [
      ['Veuves', 'Femmes ayant perdu leur conjoint dans une catastrophe'],
      ['Enfants et orphelins', 'Scolarité et soins des plus jeunes'],
      ['Familles sinistrées', 'Inondations, glissements de terrain'],
      ['Malades de la pollution', 'Accès aux soins des personnes touchées']
    ];
    return `
      <div class="fonds-tete" style="padding:0 0 22px">
        ${entete('Fonds de solidarité', 'accueil')}
        <div class="pile" style="padding:6px 20px 0;gap:8px">
          <span style="color:var(--pale);font-size:14px">Nous courons pour celles et ceux que la dégradation de l'environnement a frappés.</span>
        </div>
      </div>
      <h2 class="titre">Qui le Fonds soutient</h2>
      <div class="grille2" style="padding:0 16px">${publics.map(([t, d]) => `<div class="carte pile" style="gap:4px"><b>${t}</b><span class="note">${d}</span></div>`).join('')}</div>
      <div class="pad pile">
        <div class="info">${I.bouclier}<span>Chaque don est vérifié par l'équipe. L'association publiera l'usage des fonds après la course.</span></div>
        <a class="btn r" href="#don">Faire un don</a>
      </div>`;
  };

  V.don = () => {
    if (S.don && S.don.etape === 'payer') {
      return `${entete('Faire un don', 'fonds')}${blocPaiement('don', S.don.reference, S.don.telephone, S.don.montant)}
        <div class="pad"><button class="btn contour petit" data-action="nouveau-don">Faire un autre don</button></div>`;
    }
    if (S.don && S.don.etape === 'fait') {
      return `${entete('Merci !', 'fonds')}<div class="pad pile"><div class="info">${I.ok}<span>Votre don de ${fcfa(S.don.montant)} (référence ${esc(S.don.reference)}) est enregistré. L'équipe vérifiera le paiement.</span></div>
        <a class="btn" href="#fonds">Voir le Fonds</a><button class="btn contour" data-action="nouveau-don">Faire un autre don</button></div>`;
    }
    const m = S.donMontant || 2000;
    const vals = [1000, 2000, 5000, 10000, 25000];
    return `
      ${entete('Faire un don', 'fonds', 'Fonds de solidarité environnementale')}
      <div class="pad">
        <form data-form="don" novalidate>
          <fieldset style="border:0;padding:0;margin:0" class="pile"><legend style="font-size:13px;font-weight:700;margin-bottom:6px">Montant</legend>
            <div class="puces">${vals.map((v) => `<button type="button" class="puce" data-action="don-montant" data-v="${v}" aria-pressed="${m === v}">${fcfa(v).replace(' FCFA', '')}</button>`).join('')}</div>
            <label class="champ">Ou un autre montant (FCFA)<input name="montant" type="number" min="100" max="10000000" step="100" inputmode="numeric" value="${m}"></label>
          </fieldset>
          <label class="champ">Votre nom <small>facultatif, jamais publié</small><input name="nom" maxlength="80" autocomplete="name"></label>
          <label class="champ">Téléphone Mobile Money<input name="telephone" required type="tel" inputmode="tel" maxlength="20" value="${esc(S.moi ? S.moi.telephone : '')}"></label>
          <p class="erreur" role="alert"></p>
          <button class="btn r" type="submit">Continuer vers le paiement</button>
        </form>
      </div>`;
  };

  function prixPanier() {
    let total = 0; let inconnu = false; let n = 0;
    for (const [id, l] of Object.entries(S.panier)) {
      const a = C.boutique.articles.find((x) => x.id === id); if (!a || !l.qte) continue;
      n += l.qte; if (a.prix == null) inconnu = true; else total += a.prix * l.qte;
    }
    return { total, inconnu, n };
  }

  V.boutique = () => {
    if (S.commandeFaite) {
      return `<div style="background:var(--vert)">${entete('Boutique Odyssée', 'accueil')}</div><div class="pad pile">
        <div class="info">${I.ok}<span>Précommande enregistrée, référence <span class="ref">${esc(S.commandeFaite)}</span>. L'équipe vous appelle pour confirmer le prix, le paiement et le retrait.</span></div>
        <button class="btn" data-action="nouvelle-commande">Faire une autre commande</button></div>`;
    }
    const tailles = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
    const cartes = C.boutique.articles.map((a) => {
      const l = S.panier[a.id] || { qte: 0, taille: 'M' };
      return `<div class="produit">
        <div class="p-visuel">${a.image ? `<img src="${esc(a.image)}" alt="${esc(a.nom)}" loading="lazy" width="640" height="480">` : (VISUELS[a.visuel || a.id] || VISUELS.tshirt)}</div>
        <b>${esc(a.nom)}</b>
        <div class="p-bas"><span>${a.prix == null ? 'Prix à venir' : fcfa(a.prix)}</span>
          ${l.qte ? `<span class="qte petit-qte"><button type="button" data-action="qte" data-id="${a.id}" data-d="-1" aria-label="Retirer">−</button><output>${l.qte}</output><button type="button" data-action="qte" data-id="${a.id}" data-d="1" aria-label="Ajouter">+</button></span>`
            : a.prix == null ? '' : `<button type="button" class="p-panier" data-action="qte" data-id="${a.id}" data-d="1" aria-label="Ajouter ${esc(a.nom)} au panier">${I.chariot}</button>`}</div>
        ${a.tailles && l.qte ? `<div class="tailles" role="group" aria-label="Taille">${tailles.map((t) => `<button type="button" data-action="taille" data-id="${a.id}" data-t="${t}" aria-pressed="${l.taille === t}">${t}</button>`).join('')}</div>` : ''}
      </div>`;
    }).join('');
    const p = prixPanier();
    return `
      <div style="background:var(--vert);padding-bottom:2px">${entete('Boutique Odyssée', 'accueil')}
        <nav class="onglets" aria-label="Rayons"><a class="onglet" href="#boutique" aria-current="page">Tenue et goodies</a><a class="onglet" href="#produits">Produits partenaires</a></nav></div>
      <div class="grille-produits">${cartes}</div>
      <p class="note pad" style="padding-bottom:0">Achat facultatif, séparé de l'inscription.</p>
      ${p.n ? `
      <div class="pad">
        <form data-form="commande" class="carte" novalidate>
          <b>Mon panier · ${p.n} article${p.n > 1 ? 's' : ''}</b>
          <label class="champ">Nom<input name="nom" required maxlength="80" value="${esc(prenomActuel())}"></label>
          <label class="champ">Téléphone<input name="telephone" required type="tel" inputmode="tel" maxlength="20" value="${esc((S.profil && S.profil.telephone) || (S.moi ? S.moi.telephone : ''))}"></label>
          <label class="champ">Référence d'inscription <small>facultatif, pour un retrait avec le dossard</small><input name="inscription_ref" maxlength="20" value="${esc(S.moi ? S.moi.reference : '')}"></label>
          <p class="erreur" role="alert"></p>
          <div class="recap"><span>Total</span><b>${p.inconnu ? 'Prix à confirmer' : fcfa(p.total)}</b></div>
          <button class="btn" type="submit">Envoyer ma précommande</button>
        </form>
      </div>` : ''}`;
  };

  const VISUELS = {
    tshirt: '<svg viewBox="0 0 120 100" aria-hidden="true"><path d="M38 10 14 24l10 20 10-5v52h52V39l10 5 10-20-24-14c0 8-9 14-22 14S38 18 38 10z" fill="#fff" stroke="#0b4d2c" stroke-width="3"/><path d="M14 24l10 20 10-5" fill="#c62828"/><circle cx="60" cy="50" r="10" fill="#f7c51e"/><path d="M55 55c0-6 4-9 10-10-1 6-4 10-10 10z" fill="#0b4d2c"/></svg>',
    pack: '<svg viewBox="0 0 120 100" aria-hidden="true"><path d="M30 14 10 26l8 16 8-4v46h40V38l8 4 8-16-20-12c0 6-7 11-18 11S30 20 30 14z" fill="#0b4d2c"/><circle cx="48" cy="48" r="8" fill="#f7c51e"/><path d="M70 66c0-14 11-24 25-24s25 10 25 24z" fill="#f7c51e" transform="translate(-14 4)"/><path d="M56 70h52l-6 6H56z" fill="#0b4d2c" transform="translate(-14 4)"/></svg>',
    short: '<svg viewBox="0 0 120 100" aria-hidden="true"><path d="M30 14h60l8 70-28 4-10-38-10 38-28-4z" fill="#13241a"/><path d="M30 14h60v10H30z" fill="#f7c51e"/></svg>',
    casquette: '<svg viewBox="0 0 120 100" aria-hidden="true"><path d="M24 64c0-24 16-40 36-40s36 16 36 40z" fill="#0b4d2c"/><path d="M14 64h92l-10 12H14z" fill="#0b4d2c" opacity=".8"/><circle cx="60" cy="48" r="9" fill="#f7c51e"/></svg>',
    gourde: '<svg viewBox="0 0 120 100" aria-hidden="true"><rect x="46" y="6" width="28" height="12" rx="3" fill="#13241a"/><path d="M42 18h36v8c6 4 8 10 8 16v44a8 8 0 0 1-8 8H42a8 8 0 0 1-8-8V42c0-6 2-12 8-16z" fill="#0b4d2c"/><rect x="40" y="48" width="40" height="18" fill="#f7c51e"/></svg>',
    sac: '<svg viewBox="0 0 120 100" aria-hidden="true"><path d="M40 32c0-14 8-22 20-22s20 8 20 22" fill="none" stroke="#c9a35a" stroke-width="5"/><path d="M26 32h68l-6 60H32z" fill="#efe4cc"/><circle cx="60" cy="60" r="10" fill="#f7c51e"/><path d="M55 65c0-6 4-9 10-10-1 6-4 10-10 10z" fill="#0b4d2c"/></svg>'
  };

  // Noms des anciens articles retirés du catalogue, pour afficher lisiblement
  // les précommandes passées avant le changement de collection (espace organisateurs).
  const ANCIENS_ARTICLES = { pack: 'Pack coureur', short: 'Short de course', gourde: 'Gourde réutilisable', sac: 'Sac écologique' };
  const nomArticle = (id) => { const a = C.boutique.articles.find((x) => x.id === id); return a ? a.nom : (ANCIENS_ARTICLES[id] || id); };

  // Données réelles seulement : les produits d'exemple ne s'affichent qu'en démonstration (revue 1 n°22).
  const prodPart = () => (C.partenaires || []).filter((p) => D.mode === 'demo' || !p.exemple);
  V.produits = () => `
    <div style="background:var(--vert);padding-bottom:2px">${entete('Boutique Odyssée', 'accueil')}
      <nav class="onglets" aria-label="Rayons"><a class="onglet" href="#boutique">Tenue et goodies</a><a class="onglet" href="#produits" aria-current="page">Produits partenaires</a></nav></div>
    <h2 class="titre">Produits partenaires du ${esc(C.evenement.nom)}</h2>
    ${prodPart().length ? '<p class="sous">Proposés par nos partenaires, au village de la course et aux ravitaillements.</p>' : `<div class="pad"><div class="info">${I.info}<span>Les partenaires du ${esc(C.evenement.nom)} seront annoncés ici dès la signature des accords.</span></div></div>`}
    <div class="pile" style="padding:0 16px">${prodPart().map((p) => `
      <div class="carte article">
        <span class="vignette" style="background:${p.icone === 'eau' ? '#e3f0fb' : p.icone === 'gel' ? 'var(--vert-c)' : 'var(--jaune-c)'};color:${p.icone === 'eau' ? '#1d5f99' : p.icone === 'gel' ? 'var(--vert)' : '#7a5b00'}">${I[p.icone] || I.sac}</span>
        <div style="flex:1;display:flex;flex-direction:column;gap:4px">
          <span style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><b>${esc(p.nom)}</b>${p.badge ? `<span class="tag">${esc(p.badge)}</span>` : ''}${p.exemple ? '<span class="tag ex">Exemple</span>' : ''}</span>
          <span class="note">${esc(p.texte)}</span>
        </div>
      </div>`).join('')}</div>
    <div class="pad pile">
      ${prodPart().length ? `<div class="info">${I.lieu}<span>Retrouvez ces produits au village de la course, sur les ravitaillements et dans le sac du coureur.</span></div>` : ''}
      <a class="btn contour" href="${esc(C.siteUrl)}#partenaires" rel="noopener">Devenir partenaire de la course</a>
    </div>`;


  // ---------------------------------------------------------------
  // Actualités, bénévoles, résultats
  // ---------------------------------------------------------------
  function carteAnnonce(a, court) {
    return `<article class="carte pile annonce${court ? ' court' : ''}" style="gap:4px">
      <span class="note">${dateFr(a.created_at)}</span><b>${esc(a.titre)}</b><p>${esc(a.texte)}</p></article>`;
  }

  V.actualites = () => `${entete('Actualités', 'accueil')}
    <div class="pad pile">${S.annonces.length ? S.annonces.map((a) => carteAnnonce(a)).join('') : `<p class="vide" style="margin:0">Aucune actualité pour le moment.</p><p class="note" style="margin:0">Les annonces de L'Odyssée (nouveaux événements, résultats, appels à bénévoles) paraîtront ici. En attendant, découvrez les événements à venir.</p><a class="btn" href="#evenements">Voir les événements</a>`}</div>`;

  const MISSIONS = [
    ['retrait', 'Accueil et inscriptions', 'Accueillir le public, scanner les billets, remettre les badges ou les dossards'],
    ['ravitaillement', 'Restauration et ravitaillement', "Servir l'eau, les repas et les collations"],
    ['securite', 'Sécurité et orientation', 'Guider le public, signaler les parcours, aider les secours'],
    ['dechets', 'Tri et ramassage des déchets', 'Pour des événements et des actions zéro déchet'],
    ['village', 'Logistique et installation', 'Monter les stands, les salles, le matériel'],
    ['animation', 'Animation, photo et communication', 'Animer, photographier, relayer sur les réseaux']
  ];

  V.benevoles = () => {
    if (S.benevoleFait) return `${entete('Merci !', 'communaute')}<div class="pad pile">
      <div class="info">${I.ok}<span>Votre candidature est enregistrée, référence <span class="ref">${esc(S.benevoleFait)}</span>. L'équipe vous contactera pour confirmer votre mission.</span></div>
      <a class="btn" href="#accueil">Retour à l'accueil</a></div>`;
    const evsOdy = evsPublics().filter((e) => e.rubrique !== 'action' && !passe(e) && !e.organisation_id);
    return `${entete('Devenir bénévole', 'communaute', "L'Odyssée de l'environnement")}
      <div class="pad">
        <form data-form="benevole" novalidate>
          <p class="note" style="margin:0">Événements, hackathons, courses, actions de terrain : partout où L'Odyssée agit, en Belgique, au Cameroun ou ailleurs. Choisissez où et comment aider ; l'équipe vous forme et vous accompagne.</p>
          <label class="champ">Pour quel événement ?<select name="evenement"><option value="">Tous les événements</option>${evsOdy.map((e) => `<option value="${esc(e.titre)}">${esc(e.titre)}${e.ville ? ' · ' + esc(e.ville) : ''}</option>`).join('')}</select></label>
          <fieldset style="border:0;padding:0;margin:0" class="pile"><legend style="font-size:13px;font-weight:700;margin-bottom:6px">Missions qui m'intéressent</legend>
            ${MISSIONS.map(([id, t, d]) => `<label class="case carte" style="padding:12px"><input type="checkbox" name="missions" value="${id}"><span><b>${t}</b><br><span class="note">${d}</span></span></label>`).join('')}
          </fieldset>
          <fieldset style="border:0;padding:0;margin:0" class="pile"><legend style="font-size:13px;font-weight:700;margin-bottom:6px">Mes disponibilités</legend>
            ${['Avant l’événement (préparation)', 'Le jour J, une demi-journée', 'Le jour J, toute la journée', 'Régulièrement (actions de terrain)'].map((t) => `<label class="case"><input type="checkbox" name="dispo" value="${esc(t)}"><span>${t}</span></label>`).join('')}
          </fieldset>
          <div class="grille2">
            <label class="champ">Nom<input name="nom" required maxlength="80" autocomplete="family-name"></label>
            <label class="champ">Prénom<input name="prenom" required maxlength="80" autocomplete="given-name"></label>
          </div>
          <label class="champ">Téléphone (avec l'indicatif du pays)<input name="telephone" required type="tel" inputmode="tel" maxlength="20" autocomplete="tel" placeholder="+32 … ou +237 …"></label>
          <div class="grille2">
            <label class="champ">E-mail<input name="email" required type="email" inputmode="email" maxlength="120" autocomplete="email"></label>
            <label class="champ">Taille de t-shirt<select name="taille_tshirt"><option value="">Choisir</option>${['XS', 'S', 'M', 'L', 'XL', 'XXL'].map((t) => `<option>${t}</option>`).join('')}</select></label>
          </div>
          <label class="champ">Ville ou quartier<input name="ville" maxlength="80" autocomplete="address-level2" placeholder="Bruxelles, Yaoundé…"></label>
          <label class="case"><input type="checkbox" name="consentement" required> <span>J'accepte que L'Odyssée de l'environnement garde mes coordonnées pour organiser le bénévolat, conformément au RGPD et aux lois de protection des données du pays où je me trouve. Je peux demander à tout moment leur consultation ou leur suppression à contact@odyssee-env.org. <a href="#confidentialite" target="_blank" rel="noopener">Confidentialité</a> · <a href="#conditions" target="_blank" rel="noopener">conditions</a>.</span></label>
          <p class="erreur" role="alert"></p>
          <button class="btn" type="submit">Envoyer ma candidature</button>
        </form>
      </div>`;
  };

  async function chercherResultats(q) {
    S.resQ = q === '*' ? '' : q; S.resChargement = true; if (route() === 'resultats') majResultats();
    try { S.res = await D.resultats(q); S.resErreur = null; } catch (e) { S.resErreur = e.message; S.res = []; }
    S.resChargement = false; if (route() === 'resultats') majResultats();
  }
  function majResultats() { const el = document.getElementById('res-liste'); if (el) el.innerHTML = listeResultats(); }
  function listeResultats() {
    if (S.resChargement) return '<p class="vide">Chargement…</p>';
    if (S.resErreur) return `<div class="info r">${I.info}<span>${esc(S.resErreur)}</span></div>`;
    const mesDossards = S.mes.map((m) => m.dossard).filter(Boolean);
    let res = (S.res || []).filter((r) => r.distance === S.resDist);
    if (S.resSexe !== 'tous') res = res.filter((r) => r.sexe === S.resSexe);
    if (!res.length) return `<p class="vide">${S.resQ ? 'Aucun coureur trouvé.' : 'Aucun résultat pour cette distance.'}</p>`;
    const rangDe = (r) => (S.resSexe === 'tous' ? r.rang : r.rang_sexe);
    const med = (n) => (n <= 3 ? `<span class="medaille m${n}">${n}</span>` : `<span class="rang-num">${n}</span>`);
    const top = res.filter((r) => S.resTout || S.resQ || rangDe(r) <= 10);
    const moi = res.filter((r) => mesDossards.includes(r.dossard) && !top.includes(r));
    const ligne = (r) => `<div class="cl-ligne${mesDossards.includes(r.dossard) ? ' moi' : ''}">${med(rangDe(r))}<span class="cl-nom">${esc(r.prenom)} ${esc(r.nom_initiale)}<small>Dossard ${esc(r.dossard)}</small></span><span class="cl-temps">${esc(r.temps)}</span></div>`;
    return `<div class="carte cl">${top.map(ligne).join('')}${moi.length ? '<div class="cl-sep"></div>' + moi.map(ligne).join('') : ''}</div>
      ${!S.resTout && !S.resQ ? '<button class="btn clair" data-action="res-complet">Voir le classement complet</button>' : ''}`;
  }

  V.resultats = () => {
    const publie = S.etat && S.etat.resultats;
    const d = distance(S.resDist);
    return `${entete('Classement – ' + d.km.toUpperCase(), 'evenements')}
      <div class="pad pile">
        <div class="onglets-dist">${C.distances.map((x) => `<button type="button" data-action="res-dist" data-id="${x.id}" aria-pressed="${x.id === S.resDist}" class="od-${x.couleur}">${esc(x.km.toUpperCase())}</button>`).join('')}</div>
        ${publie || (S.res && S.res.length) ? `
        ${segments('resSexe', [['tous', 'Général'], ['M', 'Hommes'], ['F', 'Femmes']])}
        <form data-form="resultats" class="filtres" role="search" novalidate>
          <input name="q" type="search" placeholder="Dossard, prénom ou nom" value="${esc(S.resQ || '')}" aria-label="Rechercher un coureur">
          <button class="btn petit" type="submit">Chercher</button>
          ${S.resQ ? '<button class="btn contour petit" type="button" data-action="res-tout">Effacer</button>' : ''}
        </form>
        <div id="res-liste" class="pile">${listeResultats()}</div>` : `
        <div class="info">${I.info}<span>Le classement sera publié ici après la course. Votre ligne sera surlignée en jaune.</span></div>`}
      </div>`;
  };

  // ---------------------------------------------------------------
  // Scan des QR codes (retrait des dossards)
  // ---------------------------------------------------------------
  let scan = null; let scanGen = 0;
  function chargerScript(src) {
    return new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = ko; document.head.appendChild(sc); });
  }
  async function demarrerScan(rappel) {
    const zone = document.getElementById('scan-zone'); if (!zone) return;
    const cb = rappel || surQR;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { zone.innerHTML = `<div class="info r">${I.info}<span>Caméra indisponible sur cet appareil. Tapez la référence ou le numéro.</span></div>`; return; }
    zone.innerHTML = `<div class="scanner"><video playsinline muted></video><span class="cadre"></span></div><button class="btn contour petit" data-action="scan-stop">Arrêter la caméra</button>`;
    const video = zone.querySelector('video');
    // Chaque tentative a son numéro : une ouverture de caméra plus ancienne, qui répond en retard, ne peut jamais
    // prendre la place (ni couper) le scanner ouvert après elle ; elle coupe seulement son propre flux.
    const gen = ++scanGen; let flux = null;
    const perime = () => gen !== scanGen || !zone.isConnected;
    try {
      flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      if (perime()) { flux.getTracks().forEach((t) => t.stop()); return; }
      scan = { flux, actif: false, gen };
      video.srcObject = flux; await video.play();
      // Lecteur natif (BarcodeDetector) s'il gère vraiment les QR, ET jsQR en secours : sur certains téléphones
      // le lecteur natif existe mais ne trouve jamais rien. Les deux sont essayés à tour de rôle.
      let detecteur = null;
      if ('BarcodeDetector' in window) {
        try {
          const formats = window.BarcodeDetector.getSupportedFormats ? await window.BarcodeDetector.getSupportedFormats() : ['qr_code'];
          if (formats.includes('qr_code')) detecteur = new window.BarcodeDetector({ formats: ['qr_code'] });
        } catch (e) { detecteur = null; }
      }
      if (!window.jsQR) { try { await chargerScript('js/vendor/jsQR.js'); } catch (e) { /* lecteur natif seul */ } }
      const canvas = document.createElement('canvas'); const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (perime() || !scan || scan.flux !== flux) { flux.getTracks().forEach((t) => t.stop()); if (scan && scan.flux === flux) scan = null; return; }
      scan.actif = true;
      let tour = 0; let lents = 0;
      const boucle = async () => {
        if (!scan || !scan.actif) return;
        let texte = null; tour++;
        // Lecteur natif borné à 400 ms : sur certains Android, detect() ne répond plus jamais et la boucle
        // restait bloquée (caméra ouverte, aucune lecture). Après 2 blocages, on passe à jsQR seul.
        if (detecteur) {
          try {
            const r = await Promise.race([detecteur.detect(video), new Promise((ok, ko) => setTimeout(() => ko(new Error('lent')), 400))]);
            if (r && r.length) texte = r[0].rawValue;
          } catch (e) { if (e && e.message === 'lent' && ++lents >= 2 && window.jsQR) detecteur = null; }
        }
        // jsQR : à chaque image sans lecteur natif, une image sur deux sinon ; image réduite (≤ 800 px) pour rester rapide.
        if (!texte && window.jsQR && video.videoWidth && (!detecteur || tour % 2 === 0)) {
          try {
            const k = Math.min(1, 800 / Math.max(video.videoWidth, video.videoHeight));
            canvas.width = Math.round(video.videoWidth * k); canvas.height = Math.round(video.videoHeight * k);
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const r = window.jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' }); if (r) texte = r.data;
          } catch (e) { /* image suivante */ }
        }
        if (texte && cb(texte) !== 'ignore') return;   // 'ignore' : même billet qu'à l'instant, on continue
        setTimeout(boucle, texte ? 600 : 200);
      };
      boucle();
    } catch (e) {
      if (gen !== scanGen) { if (flux) flux.getTracks().forEach((t) => t.stop()); return; }   // tentative dépassée : rien d'autre à toucher
      arreterScan();
      const z = document.getElementById('scan-zone');
      if (z) z.innerHTML = `<div class="info r">${I.info}<span>La caméra n'a pas pu s'ouvrir (autorisation refusée ou non disponible ici). Tapez la référence ou le numéro.</span></div>`;
    }
  }
  function arreterScan() {
    scanGen++;   // annule toute ouverture de caméra encore en attente
    if (scan) { scan.actif = false; scan.flux.getTracks().forEach((t) => t.stop()); scan = null; }
    const z = document.getElementById('scan-zone'); if (z) z.innerHTML = z.dataset.mode === 'pointage' ? boutonPointage() : boutonScan();
  }
  function surQR(texte) {
    arreterScan();
    const m = /^ODC\|([A-Z0-9-]+)\|/.exec(String(texte));
    const cle = m ? m[1] : String(texte).trim();
    S.adm.r = cle;
    const champ = document.querySelector('[data-filtre=retrait]'); if (champ) champ.value = cle;
    const liste = document.getElementById('adm-liste'); if (liste) liste.innerHTML = admRetrait();
    if (navigator.vibrate) { try { navigator.vibrate(120); } catch (e) { /* sans vibreur */ } }
    toast(m ? 'QR code lu' : 'Ce QR code ne vient pas de l’appli');
  }
  const boutonScan = () => `<button class="btn j" data-action="scan">Scanner le QR code du coureur</button>`;
  const boutonPointage = () => `<button class="btn j grand-scan" data-action="scan-pt">${I.appareil} Scanner un pass</button>`;

  // ---------------------------------------------------------------
  // Accueil des invités : pointage des pass QR à l'entrée
  // ---------------------------------------------------------------
  const RES_PT = {
    accepte: ['ok', 'Entrée autorisée'], deja: ['deja', 'Déjà entré'], invalide: ['ko', 'Pass invalide'],
    autre_evenement: ['ko', 'Pass d\'un autre événement'], annule: ['ko', 'Inscription annulée'],
    expire: ['ko', 'Billet expiré : l\'événement est terminé'],
    desactive: ['ko', 'Billet bloqué par l\'organisateur'],
    verification: ['ko', 'Vérification refusée : référence ou chiffres du téléphone incorrects'],
    bloque: ['ko', 'Trop d\'essais pour cette référence : demandez le QR code ou réessayez dans 15 minutes'],
    hors_ligne: ['attente', 'Pas de réseau : billet gardé, vérifié dès le retour du réseau'],
    hors_ligne_deja: ['deja', 'Déjà scanné (pas de réseau)']
  };
  // ---------- Scan sans réseau (revue 2, n°26) ----------
  // Si le réseau tombe à l'entrée, les QR codes de billet sont gardés sur le téléphone (file d'attente)
  // et la personne entre ; ils sont envoyés au serveur dès le retour du réseau. Les refus éventuels
  // (billet invalide, déjà utilisé ailleurs…) sont alors affichés à l'agent. La saisie manuelle
  // (référence + 4 chiffres) exige le réseau : elle n'est pas mise en file.
  const FILE_PT = 'odc_pt_file';
  const RX_BILLET = /^ODC\|B\|[0-9a-f]{64}\|?$/;
  const RX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const fileLire = () => { const f = stockage.lire(FILE_PT); return (Array.isArray(f) ? f : []).filter((x) => x && typeof x.code === 'string' && RX_BILLET.test(x.code) && typeof x.ev === 'string' && (RX_UUID.test(x.ev) || D.mode === 'demo')); };
  const reseauKo = (e) => (typeof navigator !== 'undefined' && navigator.onLine === false) || /Connexion impossible|Failed to fetch|NetworkError|network|réseau/i.test(String((e && e.message) || ''));
  let fileEnCours = false;
  // Envoi seulement depuis l'écran d'accueil de CET événement, compte d'accueil connecté : un billet
  // n'est jamais rejoué pour un autre événement. Une erreur (réseau ou serveur) garde le billet en file.
  async function envoyerFile() {
    if (fileEnCours || !S.pointeur || !S.ptEv || ongletEv() !== 'pointage') return;
    const ev = S.ptEv; if (!fileLire().some((x) => x.ev === ev)) return;
    fileEnCours = true; const refus = []; let ok = 0; S.ptFileErreur = null;
    try {
      for (;;) {
        const x = fileLire().find((y) => y.ev === ev); if (!x || S.ptEv !== ev) break;
        let r;
        try { r = await D.pointerBillet(x.code, x.ev, null); }
        catch (e) { if (!reseauKo(e)) S.ptFileErreur = e.utilisateur ? e.message : 'Envoi des billets en attente impossible pour le moment : nouvel essai automatique.'; break; }
        stockage.ecrire(FILE_PT, fileLire().filter((y) => !(y.code === x.code && y.ev === x.ev)));
        if (r.resultat === 'accepte') ok++; else refus.push(Object.assign({ le: x.le }, r));
      }
    } finally { fileEnCours = false; }
    if (S.ptFileErreur) { const z = document.getElementById('pt-file'); if (z) z.innerHTML = htmlFile(); }
    if (ok || refus.length) {
      S.ptFileRefus = refus.concat(S.ptFileRefus || []).slice(0, 20);
      toast(`Réseau revenu : ${ok} entrée${ok > 1 ? 's' : ''} enregistrée${ok > 1 ? 's' : ''}${refus.length ? `, ${refus.length} refus à vérifier` : ''}`);
      if (S.evContext && S.ptEv === S.evContext.id) { try { S.ptResume = await D.pointageResume(S.evContext.id); } catch (e) { /* plus tard */ } }
      if (ongletEv() === 'pointage') { const z = document.getElementById('pt-file'); if (z) z.innerHTML = htmlFile(); const c = document.getElementById('pt-compteurs'); if (c) c.innerHTML = compteursPointage(); }
    }
  }
  function htmlFile() {
    const f = S.evContext ? fileLire().filter((x) => x.ev === S.evContext.id) : [];
    const rf = S.ptFileRefus || [];
    return `${S.ptFileErreur && f.length ? `<div class="info r">${I.info}<span>${esc(S.ptFileErreur)}</span></div>` : ''}${f.length ? `<div class="info j">${I.info}<span><b>${f.length} billet${f.length > 1 ? 's' : ''} scanné${f.length > 1 ? 's' : ''} sans réseau</b>, envoyé${f.length > 1 ? 's' : ''} automatiquement au retour du réseau. Gardez l'application ouverte.</span></div>` : ''}
      ${rf.length ? `<div class="carte pile" style="gap:6px;border-color:#b3261e"><b style="color:#b3261e">Refusés après coup (scannés sans réseau)</b>${rf.map((r) => `<div class="org-ligne"><span>${esc((RES_PT[r.resultat] || RES_PT.invalide)[1])}${r.prenom ? ' · ' + esc(r.prenom) + ' ' + esc(r.initiale || '') + '.' : ''}</span><span class="note">${r.le ? esc(new Date(r.le).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })) : ''}</span></div>`).join('')}
        <button class="lien" type="button" data-action="pt-file-vu">Effacer cette liste</button></div>` : ''}`;
  }
  window.addEventListener('online', () => { envoyerFile(); });
  // Champs à copier (liens d'invitation, clé de double authentification) : un clic sélectionne tout le texte.
  document.addEventListener('click', (ev) => { const t = ev.target; if (t && t.matches && t.matches('input[data-selectionner]')) { try { t.select(); } catch (x) { /* rien */ } } });
  setInterval(() => { if (fileLire().length && navigator.onLine !== false) envoyerFile(); }, 20000);
  function surPointage(texte, tel4) {
    // Le scanner se relance seul après un résultat : si le même QR est encore devant la caméra,
    // on ne le renvoie pas au serveur (sinon « Accepté » est aussitôt remplacé par « Déjà entré »).
    const code = String(texte || '');
    if (!tel4 && S.ptCode === code && Date.now() - (S.ptCodeLe || 0) < 10000) {
      S.ptCodeLe = Date.now();
      return 'ignore';
    }
    S.ptCode = tel4 ? null : code; S.ptCodeLe = Date.now();
    pointerCode(code, tel4);
    return 'envoye';
  }
  async function pointerCode(texte, tel4) {
    arreterScan();
    const ev = S.evContext; if (!ev) return;
    try {
      const r = await D.pointerBillet(String(texte || ''), ev.id, tel4);
      if (S.ptEv !== ev.id) return;   // on a changé d'événement pendant la vérification
      S.ptDernier = r;
      if (navigator.vibrate) { try { navigator.vibrate(r.resultat === 'accepte' ? 150 : [90, 60, 90, 60, 250]); } catch (e) { /* sans vibreur */ } }
      try { const res = await D.pointageResume(ev.id); if (S.ptEv === ev.id) S.ptResume = res; } catch (e) { /* compteurs plus tard */ }
    } catch (e) {
      if (S.ptEv !== ev.id) return;   // erreur tardive d'un autre événement : rien à afficher ici
      const code = String(texte || '').trim();
      if (!tel4 && reseauKo(e) && RX_BILLET.test(code)) {
        const f = fileLire(); const deja = f.some((x) => x.code === code && x.ev === ev.id);
        if (!deja) { f.push({ code, ev: ev.id, le: new Date().toISOString() }); stockage.ecrire(FILE_PT, f.slice(-500)); }
        S.ptDernier = { resultat: deja ? 'hors_ligne_deja' : 'hors_ligne' };
        if (navigator.vibrate) { try { navigator.vibrate(deja ? [90, 60, 90] : 150); } catch (x) { /* sans vibreur */ } }
        const zf = document.getElementById('pt-file'); if (zf) zf.innerHTML = htmlFile();
      } else S.ptDernier = { resultat: 'erreur', message: e.message || 'Erreur réseau : réessayez.' };
    }
    if (fileLire().length) envoyerFile();
    if (S.ptEv !== ev.id) return;
    const z = document.getElementById('pt-res'); if (z) z.innerHTML = resultatPointage();
    const c = document.getElementById('pt-compteurs'); if (c) c.innerHTML = compteursPointage();
    clearTimeout(S.ptRelance);
    if (S.ptAuto !== false && S.ptDernier.resultat !== 'erreur') S.ptRelance = setTimeout(() => { if (document.getElementById('scan-zone') && ongletEv() === 'pointage' && !scan) demarrerScan(surPointage); }, 2200);
  }
  function resultatPointage() {
    const r = S.ptDernier; if (!r) return '';
    if (r.resultat === 'erreur') return `<div class="pt-res ko"><b>Erreur</b><span>${esc(r.message)}</span></div>`;
    const [cls, titre] = RES_PT[r.resultat] || RES_PT.invalide;
    const qui = r.prenom ? `${esc(r.prenom)} ${esc(r.initiale || '')}.${r.personnes > 1 ? ` · <b>${esc(r.personnes)} personnes</b>` : ''}` : '';
    const heure = r.arrivee_le ? new Date(r.arrivee_le).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '';
    return `<div class="pt-res ${cls}" role="status"><b>${titre}${r.resultat === 'deja' && heure ? ` à ${heure}` : ''}</b>${qui ? `<span>${qui}</span>` : ''}${r.reference ? `<span class="ref">${esc(r.reference)}</span>` : ''}</div>`;
  }
  const compteursPointage = () => S.ptResume
    ? `<div class="stat"><b>${esc(S.ptResume.presents)}</b><span>présents</span></div><div class="stat"><b>${esc(S.ptResume.inscrits)}</b><span>inscrits</span></div>`
    : '';
  function vuePointage(e) {
    if (S.pointeur === undefined) {
      (D.connecte ? D.connecte() : Promise.resolve(false)).then((ok) => { S.pointeur = !!ok; if (ongletEv() === 'pointage') rendre(false); }).catch(() => { S.pointeur = false; rendre(false); });
      return `${entete('Accueil des invités', retourEv(e), e.titre)}<p class="vide">Chargement…</p>`;
    }
    if (!S.pointeur) {
      return `${entete('Accueil des invités', retourEv(e), e.titre)}
        <div class="pad pile">
          <p class="note" style="margin:0">Réservé à l'équipe d'accueil de l'événement. Connectez-vous avec votre compte (celui de votre invitation).</p>
          <form data-form="connexion-pointage" class="carte" novalidate>
            <label class="champ">E-mail<input name="email" type="email" required autocomplete="username"></label>
            <label class="champ">Mot de passe<input name="mdp" type="password" required autocomplete="current-password"></label>
            <p class="erreur" role="alert"></p>
            <button class="btn" type="submit">Se connecter</button>
          </form>
          ${lienOubliMdp()}
        </div>`;
    }
    if (S.ptEv !== e.id) { S.ptEv = e.id; S.ptResume = null; S.ptDernier = null; S.ptRefus = null; S.ptCharge = false; }
    if (!S.ptResume && !S.ptCharge) {
      S.ptCharge = true;
      const evId = e.id;   // une réponse tardive d'un autre événement est ignorée
      D.pointageResume(evId).then((r) => { if (S.ptEv === evId) { S.ptResume = r; S.ptRefus = null; } }).catch((x) => { if (S.ptEv === evId) S.ptRefus = x.message || 'Accès refusé'; })
        .finally(() => { if (S.ptEv === evId) { S.ptCharge = false; if (ongletEv() === 'pointage') rendre(false); } });
    }
    if (S.ptRefus) {
      return `${entete('Accueil des invités', retourEv(e), e.titre)}
        <div class="pad pile"><div class="info r">${I.info}<span>Ce compte n'a pas accès à l'accueil de cet événement. Demandez à l'organisateur de vous ajouter comme « scanner ».</span></div>
        <button class="btn contour" data-action="pt-deconnexion">Changer de compte</button></div>`;
    }
    if (fileLire().some((x) => x.ev === e.id)) setTimeout(envoyerFile, 500);
    return `${entete('Accueil des invités', retourEv(e), e.titre)}
      <div class="pad pile">
        <div class="stats" id="pt-compteurs">${compteursPointage()}</div>
        <div id="pt-res" aria-live="assertive">${resultatPointage()}</div>
        <div id="pt-file">${htmlFile()}</div>
        <div id="scan-zone" data-mode="pointage">${boutonPointage()}</div>
        <form data-form="pointage-manuel" class="carte" novalidate style="gap:8px">
          <b>Pas de QR ?</b>
          <div class="grille2"><label class="champ">Référence du pass<input name="code" required maxlength="80" placeholder="PAR-XXXXXX" autocapitalize="characters" autocomplete="off"></label>
          <label class="champ">4 derniers chiffres du téléphone<input name="tel4" maxlength="4" inputmode="numeric" pattern="[0-9]{4}" placeholder="0000" autocomplete="off"></label></div>
          <span class="note" style="margin:0">Demandez-les à la personne : l'application ne les affiche jamais.</span>
          <p class="erreur" role="alert"></p>
          <button class="btn contour" type="submit">Vérifier la référence</button>
        </form>
        <a class="btn contour petit" href="${lienOnglet(e, 'organisateur')}">Chercher un invité par son nom (responsable)</a>
        <span class="note" style="margin:-4px 0 0">Liste des inscrits : recherche par nom, « Faire entrer », liste d'entrée imprimable en cas de panne.</span>
        <button class="btn contour petit" data-action="pt-deconnexion">Se déconnecter</button>
      </div>`;
  }

  // ---------------------------------------------------------------
  // Visuel « Je suis invité ! » / « Je suis invitée ! » (photo traitée uniquement sur l'appareil)
  // ---------------------------------------------------------------
  // Phrase choisie par l'organisateur pour son événement (ex. « JE SERAI LÀ ! ») : remplace la phrase par type
  // et supprime le choix invité / invitée.
  const phraseEv = (e) => { const p = String((e && e.cadre_phrase) || '').replace(/\s+/g, ' ').trim(); return p ? p.slice(0, 24).toUpperCase() : ''; };
  // Contact affiché en bas du visuel (ex. « Contact : +32 466 14 31 24 / +32 485 07 94 39 ») : seulement chiffres,
  // espaces, +, /, ., -, () ; préfixé de « Contact : » s'il ne l'est pas déjà.
  const contactCadre = (e) => {
    const c = String((e && e.cadre_contact) || '').replace(/[^0-9+\s/.()\-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 48);
    return /\d{6}/.test(c.replace(/\D/g, '')) ? 'Contact : ' + c : '';
  };
  const cadreGenre = (e) => !phraseEv(e) && !!window.ODC_CADRE && window.ODC_CADRE.genree(e.type);
  const phraseCadre = (e, genre) => phraseEv(e) || (window.ODC_CADRE ? window.ODC_CADRE.phrase(e.type, genre) : (genre === 'f' ? 'JE SUIS INVITÉE !' : 'JE SUIS INVITÉ !'));
  // Visuel « Je participe » : réservé aux personnes inscrites quand l'inscription se fait dans l'appli
  // (événements et hackathons). Pour une inscription ailleurs (site externe, course), pas de contrôle possible.
  const inscritA = (e) => S.parts.some((p) => p.evenement_id === e.id && p.statut !== 'annule');
  const peutVisuel = (e) => (e.inscription === 'participation' || e.type === 'hackathon' ? inscritA(e) : true);
  // Étiquette de la page d'un événement (maquette 24/12)
  const CHIP_EV = { soiree: 'Fête & Convivialité', hackathon: 'Innovation & Hackathon', webinaire: 'Webinaire en ligne', conference: 'Conférence',
    forum: 'Forum', atelier: 'Atelier', course: 'Sport & Environnement' };
  // Programme (activités publiées par l'organisateur dans son espace, onglet « Programme ») en accordéon.
  function programmeEv(e) {
    if (!e.organisation_slug || !e.slug || !D.espace) return '';
    S.progEv = S.progEv || {};
    if (S.progEv[e.slug] === undefined) {
      S.progEv[e.slug] = null;
      D.espace(e.slug).then((x) => { S.progEv[e.slug] = (x && x.activites) || []; }, () => { S.progEv[e.slug] = []; })
        .then(() => { if (route() === 'evenement' && ongletEv() === 'accueil' && S.evContext && S.evContext.slug === e.slug) rendre(false); });
      return '';
    }
    const l = (S.progEv[e.slug] || []).filter((a) => a.titre).slice(0, 12);
    if (!l.length) return '';
    const h = (d) => { try { return new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h'); } catch (x) { return ''; } };
    return `<div class="ev2-prog"><h3>Le programme</h3>${l.map((a, i) => `<details class="ev2-prog-item"${i === 0 ? ' open' : ''}><summary><b>${a.debut ? esc(h(a.debut)) + ' - ' : ''}${esc(a.titre)}</b></summary>${a.resume || a.lieu ? `<p>${esc(a.resume || '')}${a.lieu ? `${a.resume ? ' · ' : ''}${esc(a.lieu)}` : ''}</p>` : ''}</details>`).join('')}</div>`;
  }
  // Date limite d'inscription choisie par l'organisateur (051)
  const inscriptionsCloses = (e) => !!(e && e.inscriptions_fin && Date.now() > new Date(e.inscriptions_fin).getTime());
  const fmtLimite = (x) => { try { return new Date(x).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); } catch (err) { return ''; } };
  // Fichier agenda (.ics) d'un événement : ouvert par Google Agenda, Outlook, le calendrier du téléphone.
  function telechargerIcs(e) {
    const z = (n) => String(n).padStart(2, '0');
    const echIcs = (t) => String(t || '').replace(/[\\;,]/g, (c) => '\\' + c).replace(/\r?\n/g, '\\n');
    const [an, mo, jo] = String(e.date_debut).split('-').map(Number);
    const h = String(e.heure_debut || '').match(/^(\d{1,2}):(\d{2})/);
    let debut, fin;
    if (h) { const d = new Date(an, mo - 1, jo, +h[1], +h[2]); const f = new Date(d.getTime() + 3 * 3600e3);
      const loc = (x) => `${x.getFullYear()}${z(x.getMonth() + 1)}${z(x.getDate())}T${z(x.getHours())}${z(x.getMinutes())}00`;
      debut = `DTSTART:${loc(d)}`; fin = `DTEND:${loc(f)}`; }
    else { const f = new Date(an, mo - 1, jo + 1); debut = `DTSTART;VALUE=DATE:${an}${z(mo)}${z(jo)}`; fin = `DTEND;VALUE=DATE:${f.getFullYear()}${z(f.getMonth() + 1)}${z(f.getDate())}`; }
    const url = urlAppli() + (e.slug ? '#event/' + encodeURIComponent(e.slug) : '');
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Odyssee Event-Connect//FR', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
      `UID:${e.id}@odyssee-env.com`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}`, debut, fin,
      `SUMMARY:${echIcs(e.titre)}`, `LOCATION:${echIcs([e.lieu, e.ville].filter(Boolean).join(', '))}`, `DESCRIPTION:${echIcs((e.resume ? e.resume + '\n' : '') + url)}`, `URL:${url}`,
      'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const u = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a'); a.href = u; a.download = (e.slug || 'evenement') + '.ics'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 3000);
  }
  function vueCadre(e) {
    if (!peutVisuel(e)) return `${entete('Mon visuel', retourEv(e), e.titre)}
      <div class="pad pile"><div class="info">${I.info}<span>Le visuel « ${esc(cadreGenre(e) ? 'Je suis invité / invitée !' : phraseCadre(e))} » est réservé aux personnes inscrites. Inscrivez-vous d'abord : vous pourrez ensuite créer votre visuel.</span></div>
        <a class="btn j" href="${lienOnglet(e, 'pass')}">M'inscrire</a><a class="btn contour" href="${lienOnglet(e)}">Retour à l'événement</a></div>`;
    if (!S.cadre || S.cadre.ev !== e.id) S.cadre = { ev: e.id, img: null, zoom: 1, dx: 0, dy: 0, prenom: (S.moi && S.moi.prenom) || '', blob: null, genre: stockage.lire('odc_genre_visuel') === 'f' ? 'f' : 'm' };
    const ph = phraseCadre(e, S.cadre.genre);
    const choixGenre = cadreGenre(e)
      ? `<div class="grille2" role="radiogroup" aria-label="Accord de la phrase">
          <button class="btn ${S.cadre.genre === 'f' ? 'contour' : 'j'} petit" type="button" role="radio" aria-checked="${S.cadre.genre !== 'f'}" data-action="cadre-genre" data-genre="m">Je suis invité</button>
          <button class="btn ${S.cadre.genre === 'f' ? 'j' : 'contour'} petit" type="button" role="radio" aria-checked="${S.cadre.genre === 'f'}" data-action="cadre-genre" data-genre="f">Je suis invitée</button>
        </div>` : '';
    return `${entete('Mon visuel', retourEv(e), e.titre)}
      <div class="pad pile">
        <p class="note" style="margin:0">Créez votre image « ${esc(ph)} » pour votre statut WhatsApp. <b>Votre photo reste sur votre téléphone</b> : elle n'est envoyée nulle part.</p>
        ${choixGenre}
        <b class="cadre-etape">1. Ajoutez votre photo</b>
        <div class="grille2">
          <label class="btn ${S.cadre.img ? 'clair' : 'j'} fichier">${I.appareil} Selfie<input type="file" accept="image/*" capture="user" data-cadre-photo hidden></label>
          <label class="btn ${S.cadre.img ? 'clair' : 'j'} fichier">${I.image} Mes photos<input type="file" accept="image/*" data-cadre-photo hidden></label>
        </div>
        <div class="cadre-apercu${S.cadre.img ? ' avec-photo' : ''}">
          <canvas id="cadre-canvas" width="1080" height="1920" role="img" aria-label="Aperçu de votre visuel « ${esc(ph)} »"></canvas>
          <label class="cadre-ajout">${I.image}<span>Touchez ici pour<br>ajouter votre photo</span><input type="file" accept="image/*" data-cadre-photo hidden></label>
        </div>
        <b class="cadre-etape">2. Ajustez puis partagez</b>
        <label class="champ">Zoom<input type="range" min="1" max="3" step="0.01" value="${esc(S.cadre.zoom)}" data-cadre="zoom"></label>
        <span class="note" style="margin:0">Faites glisser la photo dans l'aperçu pour la placer.</span>
        <label class="champ">Votre prénom <small>facultatif</small><input maxlength="40" data-cadre="prenom" value="${esc(S.cadre.prenom)}"></label>
        <button class="btn wa" type="button" data-action="cadre-partager">${I.partage} Partager (statut WhatsApp)</button>
        <button class="btn contour" type="button" data-action="cadre-telecharger">Télécharger l'image</button>
      </div>`;
  }
  function dessinerCadre() {
    const cv = document.getElementById('cadre-canvas'); const e = S.evContext; if (!cv || !e || !window.ODC_CADRE || !S.cadre) return;
    // Polices du visuel (Playfair Display, Inter) : chargées une fois, puis le visuel est redessiné avec elles.
    if (!S.policesCadre && window.ODC_CADRE.polices) { S.policesCadre = true; window.ODC_CADRE.polices(() => dessinerCadre()); }
    if (!S.cadreQR || S.cadreQR.slug !== e.slug) {
      const div = document.createElement('div');
      try { new window.QRCode(div, { text: lienPublicEv(e), width: 240, height: 240, colorDark: '#13241a', colorLight: '#ffffff', correctLevel: window.QRCode.CorrectLevel.M }); } catch (x) { /* sans QR */ }
      S.cadreQR = { slug: e.slug, el: div.querySelector('canvas') };
    }
    // Logo de l'événement ou de son organisation : chargé une fois, puis le visuel est redessiné.
    // Image d'un autre site : demandée en CORS, sinon elle « salirait » le canvas et bloquerait le partage ;
    // si le site refuse, le visuel se fait simplement sans logo.
    const logoUrl = /^(https:\/\/|images\/)/.test(e.logo_url || '') ? e.logo_url : '';
    if (!S.cadreLogo || S.cadreLogo.url !== logoUrl) {
      S.cadreLogo = { url: logoUrl, img: null };
      if (logoUrl) {
        const im = new Image(); const etat = S.cadreLogo;
        if (/^https:/.test(logoUrl) && new URL(logoUrl).origin !== location.origin) im.crossOrigin = 'anonymous';
        im.onload = () => { if (S.cadreLogo === etat) { etat.img = im; dessinerCadre(); } };
        im.src = logoUrl;
      }
    }
    window.ODC_CADRE.dessiner(cv, { photo: S.cadre.img, zoom: S.cadre.zoom, dx: S.cadre.dx, dy: S.cadre.dy, titre: e.titre,
      org: e.organisation_nom || "L'Odyssée de l'environnement", date: quand(e), lieu: [e.lieu, e.lieu && e.ville && e.lieu.indexOf(e.ville) >= 0 ? '' : e.ville].filter(Boolean).join(', '),
      phrase: phraseCadre(e, S.cadre.genre), prenom: S.cadre.prenom, logo: S.cadreLogo.img, contact: contactCadre(e), couleur: e.couleur || '#0e6b3c', accent: e.couleur_accent || '#f7c51e', qr: S.cadreQR.el });
    // Image prête d'avance : le partage part tout de suite au toucher (exigence d'iPhone)
    clearTimeout(S.cadreT); S.cadre.blob = null;
    S.cadreT = setTimeout(() => cv.toBlob((b) => { if (S.cadre) S.cadre.blob = b; }, 'image/jpeg', 0.9), 120);
  }
  // Lien court /e/<slug> sur l'hôte public : page d'aperçu générée au dépôt (deploiement/generer_apercus.py)
  // avec le titre, la date et l'affiche de l'événement pour WhatsApp et les réseaux (revue 1 n°100) ;
  // sans page (événement tout récent), le serveur renvoie vers #event/<slug>. partageCourt: false le coupe.
  // Lien court choisi par l'organisateur (migration 056), sinon le nom de l'événement.
  const lienPublicEv = (e) => estPrive(e) ? location.origin + location.pathname + '#inv/' + e.invitation : (C.partageCourt !== false && location.hostname === 'inscription.odyssee-env.com' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(e.slug || '')
    ? location.origin + '/e/' + (/^[a-z0-9]{3,20}$/.test(e.raccourci || '') ? e.raccourci : e.slug) : location.origin + location.pathname + '#event/' + encodeURIComponent(e.slug));
  function texteInvitation(e) {
    const lieu = [e.lieu, e.lieu && e.ville && e.lieu.indexOf(e.ville) >= 0 ? '' : e.ville].filter(Boolean).join(', ');
    return `${e.titre}\n${quand(e)}${lieu ? '\n' + lieu : ''}\n${e.inscription === 'participation' ? 'Inscription gratuite et pass QR' : 'Toutes les infos'} sur Odyssée Event-Connect : ${lienPublicEv(e)}`;
  }
  async function partagerFichier(fichier, e) {
    const texte = texteInvitation(e);
    if (fichier && navigator.canShare && navigator.canShare({ files: [fichier] })) {
      try { await navigator.share({ files: [fichier], text: texte }); return true; } catch (x) { if (x && x.name === 'AbortError') return true; }
    }
    return false;
  }
  function telecharger(blob, nom) {
    const u = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = u; a.download = nom; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(u); a.remove(); }, 1500);
  }
  const ouvrirWhatsApp = (e) => window.open('https://wa.me/?text=' + encodeURIComponent(texteInvitation(e)), '_blank', 'noopener');


  // ---------------------------------------------------------------
  // Plateforme communautaire : modules
  // ---------------------------------------------------------------
  const TYPES = {
    course: ['Course', I.coureur], hackathon: ['Hackathon', I.info], forum: ['Forum', I.info], atelier: ['Atelier', I.info],
    collecte: ['Collecte de déchets', I.sac], reboisement: ['Reboisement', I.feuille], recyclage: ['Recyclage', I.feuille],
    sensibilisation: ['Sensibilisation', I.info], autre: ['Autre', I.info],
    soiree: ['Soirée', I.info], conference: ['Conférence', I.info], webinaire: ['Webinaire', I.info]
  };
  const MODULES = [
    ['evenements', 'Événements', I.cal, 'vert'], ['course', '10 KM de Yaoundé', '<img src="images/coureur-vert.webp" alt="" class="m-coureur">', 'jaune'], ['explorer', 'Trouver un événement', I.loupe, 'clair'],
    ['actions', 'Actions', I.feuille, 'clair'], ['communaute', 'Communauté', I.groupe, 'clair'], ['creer', 'Créer un événement', I.plus, 'clair'],
    ['impact', 'Impact', I.graphe, 'clair'], ['boutique', 'Boutique', I.sac, 'jaune'], ['partenaires', 'Partenaires', I.poignee, 'clair'],
    ['formations', 'Formations', I.livre, 'clair'], ['actualites', 'Actualités', I.journal, 'clair'],
    ['carte', 'Carte', I.carteIco, 'vert'], ['fil', 'Fil photos', I.appareil, 'jaune']
  ];
  const aujourdhui = () => new Date().toISOString().slice(0, 10);
  const passe = (e) => { const f = e.date_fin || e.date_debut; return !!f && f < aujourdhui(); };
  const quand = (e) => e.date_texte || (e.date_debut ? dateFr(e.date_debut) + (e.date_fin && e.date_fin !== e.date_debut ? ' au ' + dateFr(e.date_fin) : '') : 'Date à confirmer');

  async function chargerListe(cle, fn) {
    try { S[cle] = await fn(); S[cle + 'Err'] = null; } catch (e) { S[cle + 'Err'] = (e && e.message) || 'erreur réseau'; }
    rendre(false);
  }
  // Pendant un chargement : « Chargement… » ; après un échec : le message et un bouton Réessayer
  // (au lieu d'un « Chargement… » qui ne finit jamais).
  const attente = (cle) => S[cle + 'Err']
    ? `<div class="pile" style="gap:8px"><p class="vide" style="margin:0">Chargement impossible : ${esc(S[cle + 'Err'])}</p><button class="btn contour petit" style="align-self:center" data-action="reessayer-liste" data-cle="${esc(cle)}">Réessayer</button></div>`
    : '<p class="vide">Chargement…</p>';

  const BANNIERES = { course: ['#0b4d2c', '#f7c51e'], hackathon: ['#1d4f80', '#f7c51e'], forum: ['#5b3f99', '#f7c51e'], atelier: ['#0b4d2c', '#fdf1c4'],
    collecte: ['#0b4d2c', '#f7c51e'], reboisement: ['#2f7a46', '#e7f3dc'], recyclage: ['#1f6b5a', '#dcf0ec'], sensibilisation: ['#7a5b00', '#fdf1c4'], autre: ['#0b4d2c', '#e3f1e6'] };
  function visuelEv(e, cls) {
    if (imgSure(e.image)) return `<img class="${cls}" src="${esc(imgSure(e.image))}" alt="" loading="lazy">`;
    if (imageCarteEv(e)) return `<img class="${cls}" src="${esc(imageCarteEv(e))}" alt="" loading="lazy">`;
    if (e.type === 'course') return `<img class="${cls}" src="images/hero-accueil.webp" alt="" loading="lazy">`;
    const [fond, clair] = BANNIERES[e.type] || BANNIERES.autre;
    return `<span class="${cls} ev-motif" style="background:${fond};color:${clair}">${(TYPES[e.type] || TYPES.autre)[1]}</span>`;
  }
  const enCours = (e) => { const t = aujourdhui(); return !!e.date_debut && e.date_debut <= t && (e.date_fin || e.date_debut) >= t; };
  function carteEv(e, style) {
    const [lib] = TYPES[e.type] || TYPES.autre;
    const plein = e.places && e.inscrits >= e.places;
    const sous = e.type === 'course' ? '3 KM • 5 KM • 10 KM' : `${lib}${e.ville ? ' · ' + e.ville : ''}`;
    if (style === 'banniere') {
      return `<button type="button" class="carte ev-banniere" data-action="ouvrir-ev" data-id="${esc(e.id)}">${visuelEv(e, 'ev-img')}
        <span class="ev-texte"><span class="pile" style="gap:1px;flex:1;text-align:left"><b>${esc(e.titre)}</b><span>${esc(sous)}</span><span class="note">${esc(quand(e))}</span></span><span class="chevron" aria-hidden="true">›</span></span></button>`;
    }
    return `<button type="button" class="carte ev" data-action="ouvrir-ev" data-id="${esc(e.id)}">
      ${visuelEv(e, 'ev-vignette')}
      <span class="pile" style="gap:2px;flex:1;text-align:left">
        <b>${esc(e.titre)}</b>
        <span class="note">${esc([e.ville, quand(e)].filter(Boolean).join(' – '))}${e.places ? ` · ${plein ? 'complet' : `${Math.max(0, e.places - e.inscrits)} places`}` : ''}</span>
      </span>
      <span class="chevron" aria-hidden="true">›</span>
    </button>`;
  }

  function listeEvs(rubrique, filtre, style) {
    if (!S.evs) return '<p class="vide">Chargement…</p>';
    let l = evsPublics().filter((e) => e.rubrique === rubrique);
    if (filtre === 'avenir') l = l.filter((e) => !passe(e) && !enCours(e));
    if (filtre === 'encours') l = l.filter(enCours);
    if (filtre === 'passes') l = l.filter(passe).reverse();
    if (filtre === 'realisees') l = l.filter((e) => passe(e) || e.bilan || e.dechets_kg > 0 || e.arbres > 0 || e.sensibilises > 0).reverse();
    return l.length ? l.map((e) => carteEv(e, style)).join('') : `<p class="vide">${filtre === 'avenir' ? 'Rien de prévu pour le moment. Revenez bientôt.' : filtre === 'encours' ? 'Rien en cours aujourd’hui.' : 'Aucun élément.'}</p>`;
  }

  function segments(cle, opts) {
    return `<div class="segments" role="group">${opts.map(([v, t]) => `<button type="button" data-action="segment" data-cle="${cle}" data-v="${v}" aria-pressed="${S[cle] === v}">${t}</button>`).join('')}</div>`;
  }

  function typeCarte(type, titre, sous, ico) {
    return `<button type="button" class="carte lien-carte" style="width:100%;text-align:left;border:0;cursor:pointer" data-action="type-ev" data-type="${type}">
      <span style="display:flex;gap:12px;align-items:center;flex:1">
        <span class="type-ico" style="width:40px;height:40px;flex:0 0 40px;border-radius:12px;display:grid;place-items:center;background:var(--vert);color:#fff">${ico}</span>
        <span class="pile" style="gap:2px"><b>${titre}</b><span class="note">${sous}</span></span>
      </span><span style="color:var(--vert)">${I.fleche}</span></button>`;
  }
  V.evenements = () => `${entete('Événements', 'accueil')}
    <div class="pad pile">
      <form class="recherche-ev" role="search" data-pc-cherche><label class="sr" for="rech-ev">Rechercher un événement</label>
        <span class="recherche-ev-ico" aria-hidden="true">${I.loupe || ''}</span><input id="rech-ev" type="search" name="q" maxlength="80" placeholder="Rechercher un événement, une ville…" enterkeyhint="search">
        <button class="btn petit" type="submit">Rechercher</button></form>
      <h2 class="titre-centre" style="margin:2px 0 6px">Choisissez un type d'événement</h2>
      ${typeCarte('course', 'Courses et marches vertes', 'Sport, santé et environnement', I.coureur)}
      ${typeCarte('hackathon', 'Hackathons', 'Innovation et solutions durables', I.ampoule)}
      ${typeCarte('forum', 'Forums et conférences', 'Échanges et sensibilisation', I.groupe)}
      ${typeCarte('action', "Campagnes d'action", 'Actions terrain et engagement citoyen', I.feuille)}
      ${typeCarte('espaces', 'Espaces des organisations', 'Webinaires, ateliers, hackathons de nos partenaires', I.poignee)}
      <a class="btn contour" href="#creer">${I.plus} Vous organisez ? Créer un événement</a>
    </div>`;

  V.evliste = () => {
    const t = S.evType || 'hackathon';
    const T = { course: 'Courses et marches vertes', hackathon: 'Hackathons', forum: 'Forums et conférences', action: "Campagnes d'action", espaces: 'Espaces des organisations' };
    const rubrique = t === 'action' ? 'action' : 'evenement';
    const l = t === 'espaces' ? evsPublics().filter((e) => e.mini_app && e.slug)
      : evsPublics().filter((e) => e.rubrique === rubrique && (rubrique === 'action' || e.type === t));
    const carte = (e) => `<a class="carte lien-carte" href="${e.slug ? '#event/' + encodeURIComponent(e.slug) : '#evenement'}"${e.slug ? '' : ` data-action="ouvrir-ev" data-id="${e.id}"`}>
        <span class="pile" style="gap:2px"><b>${esc(e.titre)}</b>${t === 'espaces' && e.organisation_nom ? `<span class="note">${esc(e.organisation_nom)}</span>` : ''}<span class="note">${esc(quand(e))}${e.ville ? ' · ' + esc(e.ville) : ''}</span></span><span style="color:var(--vert)">${I.fleche}</span></a>`;
    return `${entete(T[t] || 'Événements', 'evenements')}
      <div class="pad pile">
        ${!S.evs ? '<p class="vide">Chargement…</p>' : (l.length ? l.map(carte).join('') : '<p class="vide">Rien de prévu pour le moment. Revenez bientôt.</p>')}
      </div>`;
  };

  // ---------------------------------------------------------------
  // Explorer : tous les événements publiés, avec recherche et filtres (type, ville, période).
  // Sur ordinateur : grille de cartes façon plateforme d'événements ; sur téléphone : liste.
  // ---------------------------------------------------------------
  const normaliser = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function exFiltrer() {
    const q = normaliser(S.exQ), v = S.exVille || '', ty = S.exType || '', p = S.exQuand || 'avenir', auj = aujourdhui();
    return evsPublics().filter((e) => e.rubrique === 'evenement').filter((e) => {   // les actions environnementales ont leur page « Nos actions »
      const fin = e.date_fin || e.date_debut;
      if (p === 'avenir' && fin && fin < auj) return false;
      if (p === 'passes' && (!fin || fin >= auj)) return false;
      if (v && normaliser(e.ville).indexOf(normaliser(v)) !== 0) return false;
      if (ty && e.type !== ty) return false;
      if (q && normaliser([e.titre, e.resume, e.lieu, e.ville, e.organisation_nom, (TYPES[e.type] || TYPES.autre)[0]].join(' ')).indexOf(q) < 0) return false;
      return true;
    }).sort((a, b) => (p === 'passes' ? -1 : 1) * String(a.date_debut || '9999').localeCompare(String(b.date_debut || '9999')));
  }
  function exCarte(e) {
    const [lib] = TYPES[e.type] || TYPES.autre;
    const lien = e.slug ? `href="#event/${encodeURIComponent(e.slug)}"` : `href="#evenement" data-action="ouvrir-ev" data-id="${esc(e.id)}"`;
    const plein = e.places && e.inscrits >= e.places;
    return `<a class="ex-carte" ${lien}>
        <span class="ex-visuel">${visuelEv(e, 'ex-img')}<span class="ex-type">${esc(lib)}</span></span>
        <span class="ex-corps">
          <span class="ex-date">${esc(quand(e))}</span>
          <b class="ex-titre">${esc(e.titre)}</b>
          <span class="ex-lieu">${esc(lieuComplet(e) || 'Lieu à confirmer')}</span>
          <span class="ex-orga">${esc(e.organisation_nom || "L'Odyssée de l'environnement")}${plein ? ' · <b>Complet</b>' : ''}</span>
        </span></a>`;
  }
  function exResultats() {
    if (!S.evs) return '<p class="vide">Chargement…</p>';
    const l = exFiltrer();
    // 24 cartes à la fois, puis « Voir plus » (revue 2 n°63) : la page reste légère avec des centaines d'événements.
    const n = Math.max(24, S.exNb || 24), vus = l.slice(0, n);
    return `<p class="ex-compte">${l.length} événement${l.length > 1 ? 's' : ''}</p>${l.length ? `<div class="ex-grille">${vus.map(exCarte).join('')}</div>
      ${l.length > n ? `<button class="btn contour ex-plus" type="button" data-action="ex-plus">Voir plus d'événements (${l.length - n} autres)</button>` : ''}`
      : '<p class="vide">Aucun événement ne correspond. Essayez une autre ville ou une autre période.</p>'}`;
  }
  V.explorer = () => {
    const villes = [...new Set(evsPublics().map((e) => String(e.ville || '').split(',')[0].trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
    const types = [...new Set(evsPublics().filter((e) => e.rubrique === 'evenement').map((e) => e.type))].filter((t) => TYPES[t]);
    const sel = (k, val) => (S[k] || '') === val ? ' selected' : '';
    return `${entete('Trouver un événement', 'evenements')}
      <div class="ex-recherche">
        <h2>Trouvez votre prochain événement</h2>
        <div class="ex-champs">
          <label class="ex-champ ex-q"><span>Quoi</span><input type="search" data-ex="exQ" value="${esc(S.exQ || '')}" placeholder="Hackathon, course, conférence…" maxlength="80"></label>
          <label class="ex-champ"><span>Où</span><select data-ex="exVille"><option value="">Toutes les villes</option>${villes.map((v) => `<option value="${esc(v)}"${sel('exVille', v)}>${esc(v)}</option>`).join('')}</select></label>
          <label class="ex-champ"><span>Type</span><select data-ex="exType"><option value="">Tous les types</option>${types.map((t) => `<option value="${esc(t)}"${sel('exType', t)}>${esc(TYPES[t][0])}</option>`).join('')}</select></label>
          <label class="ex-champ"><span>Quand</span><select data-ex="exQuand"><option value="avenir"${(S.exQuand || 'avenir') === 'avenir' ? ' selected' : ''}>À venir</option><option value="tout"${sel('exQuand', 'tout')}>Tous</option><option value="passes"${sel('exQuand', 'passes')}>Passés</option></select></label>
        </div>
      </div>
      <div class="pad" id="ex-res">${exResultats()}</div>`;
  };

  V.actions = () => `${entete('Nos actions', 'accueil')}
    <div class="pad pile">
      ${segments('acFiltre', [['toutes', 'Toutes'], ['encours', 'En cours'], ['realisees', 'Réalisées']])}
      ${listeEvs('action', S.acFiltre === 'toutes' ? 'toutes' : S.acFiltre)}
      <a class="carte lien-carte" href="#impact" style="background:var(--vert);border-color:var(--vert);color:#fff"><span class="pile" style="gap:2px"><b>Notre impact</b><span style="color:var(--pale);font-size:13px">Déchets collectés, arbres plantés, personnes sensibilisées</span></span><span style="color:var(--jaune)">Voir</span></a>
      <a class="btn contour" href="#projet">Proposer une action</a>
    </div>`;

  // ---------------------------------------------------------------
  // Mode événement (« appli dans l'appli ») : dans #event/<slug>[/<onglet>], la barre du bas,
  // l'en-tête et les couleurs deviennent ceux de l'événement. Même structure pour chaque
  // événement : Accueil, Programme, Communauté, Mon pass, plus « Odyssée » pour revenir au Hub.
  // ---------------------------------------------------------------
  const EV_ONGLETS = ['accueil', 'programme', 'communaute', 'pass', 'cadre', 'pointage', 'organisateur'];
  // Affiches supplémentaires (ex. dress code), par événement
  const AFFICHES_SUP = { 'cmci-nouvel-an-2027': 'images/cmci-nouvel-an-2027-dresscode.jpg' };
  const lienOnglet = (ev, o) => '#event/' + encodeURIComponent(ev.slug) + (!o || o === 'accueil' ? '' : '/' + o);
  const ongletEv = () => (S.evContext && S.evContext.slug ? S.evOnglet || 'accueil' : 'tout');
  // Retour de l'en-tête : depuis un sous-onglet, vers l'accueil de l'événement ; depuis l'accueil, vers le Hub.
  const retourEv = (ev) => (ev && ev.slug && ongletEv() !== 'accueil' ? lienOnglet(ev).slice(1) : 'accueil');
  const SVG = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICO_NAV = {
    odyssee: SVG('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
    accueil: SVG('<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
    programme: SVG('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h3M8 18h6"/>'),
    communaute: SVG('<circle cx="9" cy="7" r="3"/><circle cx="17" cy="9" r="2"/><path d="M3 21a6 6 0 0 1 12 0M14 21a4 4 0 0 1 7 0"/>'),
    pass: SVG('<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>')
  };
  function navEvenement(ev) {
    const items = [['odyssee', 'Odyssée'], ['accueil', 'Accueil'], ['programme', 'Programme'], ['communaute', 'Communauté'], ['pass', 'Mon pass']];
    return items.map(([k, t]) => k === 'odyssee'
      ? `<a href="#accueil" data-tab="ev-sortie" class="tab-sortie" title="Revenir à Odyssée Event-Connect"><span class="tab-ico">${ICO_NAV[k]}</span>${t}<span class="sr">, quitter l'événement</span></a>`
      : `<a href="${lienOnglet(ev, k)}" data-tab="ev-${k}"${k === ({ cadre: 'communaute', pointage: 'communaute', organisateur: 'communaute' }[S.evOnglet] || S.evOnglet || 'accueil') ? ' aria-current="page"' : ''}><span class="tab-ico">${ICO_NAV[k]}</span>${t}</a>`).join('');
  }
  // Pass QR d'une inscription (dessiné après rendu par apresRendu → [data-qr]).
  // Fin de validité des billets QR (même règle que _fin_billets, migration 025) : lendemain du dernier
  // jour à 06:00, heure de Bruxelles. Le serveur fait foi au scan ; ici, on masque seulement le QR.
  function billetExpire(e) {
    if (!e) return false;
    const fin = window.ODC_DATA.finBillets(e);
    return fin !== null && Date.now() >= fin;
  }
  // Événement en ligne (webinaire) : pas de QR, un bouton « Rejoindre » qui demande le lien à la base
  // avec le jeton du billet gardé sur ce téléphone (le lien Zoom / Meet n'est jamais public).
  // « En ligne » = drapeau en_ligne (quand il est connu) ou lieu « En ligne », que la base pose pour tout événement en ligne (026).
  const lieuComplet = (e) => (e.lieu && e.ville && normaliser(e.lieu).includes(normaliser(e.ville)) ? e.lieu : [e.lieu, e.ville].filter(Boolean).join(', '));
  const auCameroun = (e) => /cameroun|yaound|douala|bafoussam|garoua|kribi|bamenda|buea|limbe/i.test(normaliser([e.lieu, e.ville].join(' ')));
  const telsContact = (e) => { const t = (C.contact && C.contact.telephones) || {}; return (auCameroun(e) ? t.cameroun : t.belgique) || []; };
  const estEnLigne = (e) => !!e && (e.en_ligne === true || /^en ligne/i.test(e.lieu || ''));
  function blocVisio(e) {
    if (billetExpire(e)) return `<div class="info j">${I.info}<span>Le webinaire est terminé.</span></div>`;
    const v = S.visio && S.visio.id === e.id ? S.visio : null;
    return `<div class="carte pile visio" style="gap:8px">
        <b>Webinaire en ligne</b><span class="note">${esc(quand(e))}</span>
        <button class="btn j" type="button" data-action="rejoindre-visio" data-id="${esc(e.id)}">${I.fleche} Rejoindre le webinaire</button>
        ${v && v.lien ? `<span class="note">Si rien ne s'ouvre : <a href="${esc(lienSur(v.lien))}" target="_blank" rel="noopener noreferrer">ouvrir le lien de connexion</a>.</span>` : ''}
        ${v && v.message ? `<div class="info j">${I.info}<span>${esc(v.message)}</span></div>` : ''}
      </div>`;
  }
  // Lien personnel du billet : à s'envoyer (WhatsApp, e-mail) pour le retrouver sur n'importe quel appareil.
  const lienBillet = (x) => urlAppli() + '#billet/' + encodeURIComponent(x.reference) + '/' + x.jeton;
  function garderBillet(x, e) {
    const l = lienBillet(x);
    const msg = `Mon billet pour « ${(e && e.titre) || x.titre || ''} » (${x.reference}) : ${l}`;
    return `<div class="carte pile" style="gap:8px"><b>Garder mon billet</b>
        <span class="note">Ce lien ouvre votre billet sur n'importe quel téléphone (nouveau téléphone, autre navigateur, appli installée). Envoyez-le-vous maintenant. Ne le partagez pas : il donne accès à votre entrée.</span>
        <div class="grille2"><a class="btn wa petit" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">M'envoyer sur WhatsApp</a>
          <a class="btn contour petit" href="mailto:?subject=${encodeURIComponent('Mon billet · ' + ((e && e.titre) || ''))}&body=${encodeURIComponent(msg)}">M'envoyer par e-mail</a></div>
        <button class="lien" type="button" data-action="copier-lien" data-lien="${esc(l)}">Copier le lien</button></div>`;
  }
  // État réel des billets gardés sur ce téléphone (annulé par l'organisateur, remplacé par un renvoi) :
  // vérifié une fois par session auprès du serveur, sans révéler de coordonnées (billet_public).
  // Sans jeton (inscription d'avant les billets QR, migration 021) : rien ne permet de la vérifier ni de la scanner.
  const etatBillet = (p) => (!p.jeton && D.creerBillet ? 'ancien' : (S.billetEtat || {})[p.reference]);
  const BILLET_INVALIDE = ['annule', 'remplace', 'ancien'];
  const billetValableIci = (p) => !BILLET_INVALIDE.includes(etatBillet(p));
  // e : un événement (ses billets) ; sans e : tous les billets du téléphone (page « Mes inscriptions »).
  function verifierBillets(e) {
    if (!D.billetPublic) return;
    S.billetEtat = S.billetEtat || {};
    S.parts.filter((p) => (!e || p.evenement_id === e.id) && p.jeton && S.billetEtat[p.reference] === undefined).forEach((p) => {
      S.billetEtat[p.reference] = 'verification';
      Promise.resolve(D.billetPublic(p.reference, p.jeton))
        .then((r) => { S.billetEtat[p.reference] = !r ? 'inconnu' : !r.valide ? 'remplace' : r.annule ? 'annule' : 'ok'; })
        .catch(() => { S.billetEtat[p.reference] = 'inconnu'; })   // hors ligne : on garde le billet affiché, le scan fait foi
        .then(() => {
          if (!e) { if (route() === 'inscriptions') rendre(false); }   // la liste affichait « vérification… »
          else if (['annule', 'remplace'].includes(S.billetEtat[p.reference]) && S.evContext && S.evContext.id === e.id) rendre(false);
        });
    });
  }
  function billetPlusValable(x) {
    return `<div class="carte pile" style="gap:6px"><b>${esc(x.titre || 'Inscription')} · <span class="ref">${esc(x.reference)}</span></b>
      <div class="info j">${I.info}<span>${etatBillet(x) === 'annule'
        ? "Cette inscription a été annulée par l'organisateur : ce billet n'est plus valable."
        : etatBillet(x) === 'ancien'
        ? "Ancienne inscription sans QR code : elle ne permet pas d'entrer. Inscrivez-vous à nouveau ci-dessous, ou demandez un billet à l'organisateur."
        : "Ce billet a été remplacé par un nouveau : ouvrez le lien le plus récent envoyé par l'organisateur."}</span></div>
      <button class="lien" type="button" data-action="oublier-billet" data-ref="${esc(x.reference)}">Retirer de ce téléphone</button></div>`;
  }
  function passVisio(x, e) {
    return `<div class="carte pile pass-ev"><b>Mon inscription · ${esc(x.prenom || e.titre)}</b><span class="ref">${esc(x.reference)}</span></div>${blocVisio(e)}`;
  }
  // Dons d'un événement privé (060) : déclarés ici, versés par l'invité lui-même (l'application ne touche pas l'argent).
  // Moyens de paiement des organisateurs (061). L'argent va directement chez eux ; l'application ouvre
  // seulement le bon écran avec le montant. Aucun code de TRANSFERT n'est prérempli (les menus Mobile Money
  // changent) : seul le paiement marchand MoMoPay a un code documenté avec le montant.
  const NOMS_MOYENS = { orange_money: 'Orange Money', mtn_momo: 'MTN MoMo', mtn_marchand: 'MTN MoMoPay', lien: 'Paiement en ligne', iban: 'Virement bancaire' };
  const fmtNum = (n) => (n.length === 9 ? n.replace(/^(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/, '$1 $2 $3 $4 $5') : n);
  const copier = (texte, libelle) => `<button class="lien" type="button" data-action="copier-texte" data-texte="${esc(texte)}" data-libelle="${esc(libelle)}">Copier</button>`;
  function payerAvec(m, montant, devise, nom) {
    const mt = Math.round(Number(montant) || 0); const titu = m.titulaire ? ` (${esc(m.titulaire)})` : '';
    if (m.type === 'orange_money' || m.type === 'mtn_momo') {
      const om = m.type === 'orange_money'; const code = om ? '#150#' : '*126#';
      return `<div class="carte pile paiement" style="gap:8px"><b>Payer avec ${esc(NOMS_MOYENS[m.type])}</b>
        <span>Numéro : <b>${esc(fmtNum(m.valeur))}</b>${titu} ${copier(m.valeur, 'Numéro copié')}</span>
        <span>Montant : <b>${esc(mt.toLocaleString('fr-FR'))} ${esc(devise)}</b> ${copier(String(mt), 'Montant copié')}</span>
        <a class="btn" href="tel:${encodeURIComponent(code)}">Ouvrir ${esc(NOMS_MOYENS[m.type])} (${code})</a>
        <span class="note">Dans le menu, choisissez « ${om ? 'Transfert d\'argent' : 'Envoi d\'argent'} », saisissez le numéro et le montant ci-dessus, vérifiez le nom du bénéficiaire puis validez avec votre code secret. Sur iPhone, composez ${code} vous-même.</span></div>`;
    }
    if (m.type === 'mtn_marchand') {
      const code = `*126*4*${m.valeur}*${mt}#`;
      return `<div class="carte pile paiement" style="gap:8px"><b>Payer avec MTN MoMoPay</b>
        <a class="btn" href="tel:${encodeURIComponent(code)}">Payer ${esc(mt.toLocaleString('fr-FR'))} ${esc(devise)} avec MoMoPay</a>
        <span class="note">Le téléphone compose ${esc(code)}${titu} : vérifiez le nom du marchand affiché, puis validez avec votre code secret. Sur iPhone, composez ce code vous-même.</span></div>`;
    }
    if (m.type === 'lien') {
      return `<div class="carte pile paiement" style="gap:8px"><b>Payer en ligne</b>
        <a class="btn" href="${esc(lienSur(m.valeur))}" target="_blank" rel="noopener noreferrer">Ouvrir la page de paiement${titu}</a>
        <span class="note">Indiquez ${esc(mt.toLocaleString('fr-FR'))} ${esc(devise)} sur la page de paiement si le montant n'est pas déjà rempli.</span></div>`;
    }
    if (m.type === 'iban') {
      const motif = 'Don ' + String(nom || '').slice(0, 60);
      return `<div class="carte pile paiement" style="gap:8px"><b>Virement bancaire</b>
        <span>IBAN : <b>${esc(m.valeur.replace(/(.{4})/g, '$1 ').trim())}</b> ${copier(m.valeur, 'IBAN copié')}</span>
        ${m.titulaire ? `<span>Bénéficiaire : <b>${esc(m.titulaire)}</b></span>` : ''}
        <span>Montant : <b>${esc(mt.toLocaleString('fr-FR'))} ${esc(devise)}</b> · Communication : <b>${esc(motif)}</b> ${copier(motif, 'Communication copiée')}</span></div>`;
    }
    return '';
  }
  // Dons d'un événement privé (060-061) : l'invité indique son don puis paie avec le moyen des organisateurs.
  function blocDons(e, fini) {
    if (!estPrive(e) || !e.dons_actifs || !e.dons_devise || fini) return '';
    S.donsFaits = S.donsFaits || {};
    const moyens = Array.isArray(e.dons_moyens) ? e.dons_moyens : [];
    const fait = S.donsFaits[e.id];
    if (fait) {
      const m = moyens[fait.i];
      return `<div class="carte pile" style="gap:8px"><b>Merci ! Il reste à payer</b>
        <div class="info">${I.ok}<span>Les organisateurs voient votre don de ${esc(Math.round(fait.montant).toLocaleString('fr-FR'))} ${esc(e.dons_devise)}. Payez-le maintenant :</span></div>
        ${m ? payerAvec(m, fait.montant, e.dons_devise, fait.nom) : ''}
        ${moyens.length > 1 ? `<details><summary>Payer autrement</summary>${moyens.map((x, k) => (k === fait.i ? '' : payerAvec(x, fait.montant, e.dons_devise, fait.nom))).join('')}</details>` : ''}
        ${e.dons_instructions ? `<p class="note" style="margin:0;white-space:pre-line">${esc(e.dons_instructions)}</p>` : ''}
        <button class="btn contour petit" type="button" data-action="don-autre">Faire un autre don</button></div>`;
    }
    return `<form data-form="contribution" class="carte pile" style="gap:8px" novalidate>
      <b>Faire un don aux organisateurs</b>
      <div class="grille2"><label class="champ">Votre nom<input name="nom" required maxlength="80" value="${esc(S.moi ? [S.moi.prenom, S.moi.nom].filter(Boolean).join(' ') : '')}"></label>
        <label class="champ">Montant (${esc(e.dons_devise)})<input name="montant" required type="number" min="1" step="any" inputmode="decimal"></label></div>
      <label class="champ">Un mot pour eux <small>facultatif</small><input name="message" maxlength="300"></label>
      ${moyens.length ? `<fieldset class="choix-categories"><legend>Payer avec</legend>${moyens.map((m, k) => `<label class="case categorie"><input type="radio" name="moyen" value="${k}" required${k === 0 ? ' checked' : ''}> <span><b>${esc(NOMS_MOYENS[m.type] || m.type)}</b>${m.titulaire ? `<small>${esc(m.titulaire)}</small>` : ''}</span></label>`).join('')}</fieldset>` : ''}
      ${e.dons_instructions ? `<p class="don-instructions">${esc(e.dons_instructions)}</p>` : ''}
      <p class="note" style="margin:0">L'argent va directement aux organisateurs : l'application ne le reçoit pas et ne voit pas vos codes.</p>
      <p class="erreur" role="alert"></p>
      <button class="btn" type="submit">${moyens.length ? 'Continuer vers le paiement' : 'Indiquer mon don'}</button></form>`;
  }
  // Catégories de billets (migration 059) : choix obligatoire quand l'événement en a.
  function choixCategories(e) {
    const cats = Array.isArray(e.categories) ? e.categories : [];
    if (!cats.length) return '';
    const libres = cats.filter((c) => c.restantes == null || c.restantes > 0);
    return `<fieldset class="choix-categories"><legend>Catégorie de billet</legend>
      ${cats.map((c) => { const complet = c.restantes != null && c.restantes <= 0;
        return `<label class="case categorie${complet ? ' complet' : ''}"><input type="radio" name="categorie" value="${esc(c.id)}" required${complet ? ' disabled' : ''}${libres.length === 1 && libres[0] === c ? ' checked' : ''}>
          <span><b>${esc(c.nom)}</b>${c.personnes ? `<small>Billet pour ${esc(c.personnes)} personne${c.personnes > 1 ? 's' : ''}</small>` : ''}${c.description ? `<small>${esc(c.description)}</small>` : ''}${c.restantes != null ? `<small>${complet ? 'Complet' : esc(c.restantes) + ' place' + (c.restantes > 1 ? 's' : '') + ' restante' + (c.restantes > 1 ? 's' : '')}</small>` : ''}</span></label>`; }).join('')}
    </fieldset>`;
  }
  function passQR(ref, titre, sous, jeton, personnes, expire, categorie) {
    if (jeton && expire) return `<div class="carte pile pass-ev pass-expire">
        <b>Mon pass${titre ? ' · ' + esc(titre) : ''}</b>
        <span class="statut">Billet expiré</span>
        <span class="ref">${esc(ref)}</span>
        <span class="note">L'événement est terminé : ce billet n'est plus valable à l'entrée.</span>
      </div>`;
    if (jeton && !sous) sous = 'Présentez ce QR code à l\'entrée : l\'équipe d\'accueil le scanne.' + (personnes > 1 ? ` Valable pour ${personnes} personnes.` : '');
    return `<div class="carte pile pass-ev">
        <b>Mon pass${titre ? ' · ' + esc(titre) : ''}</b>
        ${categorie ? `<span class="pass-categorie">Billet ${esc(categorie)}</span>` : ''}
        ${jeton ? `<div class="qr-pass" data-qr="${esc('ODC|B|' + jeton)}" role="img" aria-label="Code QR de l'inscription ${esc(ref)}"></div>` : ''}
        <span class="ref">${esc(ref)}</span>
        <span class="note">${sous || 'Référence de votre inscription, enregistrée sur cet appareil. Gardez-la : l\'équipe peut vous la demander à l\'accueil.'}</span>
        ${jeton ? '<button class="lien pass-imprimer" type="button" data-action="imprimer-billet">Imprimer mon billet</button>' : ''}
      </div>`;
  }
  // Bloc « Communauté » commun à tous les événements de L'Odyssée.
  function communauteEv(e, off) {
    const odyssee = !e.organisation_slug || e.organisation_slug === 'odyssee';
    const orga = e.organisation_nom || "L'Odyssée de l'environnement";
    return `<div class="carte pile" style="gap:10px">
        <b>Faire grandir la communauté</b>
        <span class="note">Invitez vos amis, collègues ou camarades à rejoindre ${esc(e.titre)}.</span>
        <button class="btn wa" type="button" data-action="partager-wa">${I.partage} Partager sur WhatsApp</button>
        ${e.date_debut && !passe(e) ? `<button class="btn contour" type="button" data-action="ajouter-agenda">${I.cal} Ajouter à mon agenda</button>` : ''}
        ${e.slug && peutVisuel(e) ? `<a class="btn j" href="${lienOnglet(e, 'cadre')}">Créer mon visuel « ${esc(cadreGenre(e) ? 'Je suis invité / invitée !' : phraseCadre(e))} »</a>` : ''}
        <button class="btn contour" type="button" data-action="partager-ev">Partager ailleurs (e-mail, Messenger…)</button>
        ${off ? `<a class="btn contour" href="${esc(off.site)}" rel="noopener" target="_blank">Site officiel ${I.fleche}</a>` : ''}
      </div>
      <div class="carte pile" style="gap:6px">
        <b>Organisé par</b><span>${esc(orga)}</span>
        ${odyssee && C.contact && C.contact.email ? `<a href="mailto:${esc(C.contact.email)}" style="display:flex;align-items:center;gap:8px;color:inherit;text-decoration:none"><span class="mp-ico">${I.enveloppe}</span>${esc(C.contact.email)}</a>` : ''}
        ${odyssee && C.contact && telsContact(e).length ? telsContact(e).map((t) => `<a href="tel:${esc(t.replace(/\s/g, ''))}" style="display:flex;align-items:center;gap:8px;color:inherit;text-decoration:none"><span class="mp-ico">${I.telephone}</span>${esc(t)}</a>`).join('') : ''}
      </div>
      ${e.slug ? `<details class="acces-equipe"><summary>Vous faites partie de l'équipe de cet événement ?</summary>
        ${e.inscription === 'participation' ? `<a class="lien-equipe" href="${lienOnglet(e, 'pointage')}">Accueil des invités : scanner les billets</a>` : ''}
        <a class="lien-equipe" href="${lienOnglet(e, 'organisateur')}">Espace organisateur</a></details>` : ''}`;
  }

  // Interface dédiée d'un hackathon : héros thématisé + onglets + candidature.
  // Visuels de héros par événement : fonctionne en démo (champ hero) comme en prod (mappage par slug, sans colonne en base).
  const HEROS = {
    'yaounde-green-hackathon-2027': 'images/hero-hackathon-yaounde.webp'
  };
  // Photos réelles en arrière-plan (sous un voile aux couleurs de l'événement), choix de Gédéon le 26/12 :
  // moins d'images générées. Servent aussi de visuel aux cartes de l'événement.
  const FONDS = {
    'brussels-hackathon-2027': { src: 'images/fond-brussels-hackathon.jpg', credit: 'Photo : François Genon / Unsplash' }
  };
  const imageCarteEv = (e) => imgSure(e.image) || (e.slug && (HEROS[e.slug] || (FONDS[e.slug] && FONDS[e.slug].src))) || null;
  // Informations des pages officielles odyssee-env.org, par slug (Bruxelles : page mise à jour le 23/12/2026).
  const OFFICIELS = {
    'brussels-hackathon-2027': {
      site: 'https://www.odyssee-env.org/hackathon-bruxelles/',
      cloture: '15 février 2027',
      public: 'Étudiants des universités et hautes écoles de toute la Belgique, toutes disciplines. Pas étudiant ? Rejoignez l\'aventure comme coach, membre du jury ou bénévole',
      selection: '10 équipes sélectionnées',
      lieu: 'ULB, Campus du Solbosch, Bruxelles',
      accroche: 'Du 20 février à la finale du 24 avril 2027 : enquête de terrain, rapport et prototype pour un vrai problème environnemental de Bruxelles.',
      defi: 'Un <b>problème environnemental réel de Bruxelles</b>, le même pour toutes les équipes, publié en février 2027. Enquête de terrain, rapport et prototype.',
      finale: 'Finale le <b>samedi 24 avril 2027 à l\'ULB</b> (Campus du Solbosch) : présentations, défi surprise, délibération, remise des prix et réception.',
      evaluation: 'Sur 100 points : 70 pour le travail préparé (rapport, prototype, présentation) et 30 pour le défi surprise.',
      calendrier: [['Jusqu\'au 15 février 2027', 'Candidatures'], ['Février 2027', 'Sélection des équipes et publication du défi'], ['20 février 2027', 'Début de l\'accompagnement par les coachs'],
        ['Février à avril 2027', 'Terrain, rapport et prototype'], ['24 avril 2027', 'Finale à l\'ULB : présentations, défi surprise, prix et réception']],
      candidature: { type: 'formulaire', lien: 'https://forms.cloud.microsoft/e/c7bAQcTKGP',
        texte: 'Candidature sur le formulaire officiel, jusqu\'au 15 février 2027 : votre équipe ou votre profil, votre motivation et vos disponibilités de février à avril 2027. Réponse par e-mail après la clôture.' },
      prix: 'Accompagnement des meilleures équipes vers l\'incubation et l\'expérimentation.'
    },
    'yaounde-green-hackathon-2027': {
      site: 'https://www.odyssee-env.org/cameroun/hackathon-2027/',
      cloture: '28 février 2027',
      public: 'Étudiants des universités et grandes écoles du Cameroun, toutes disciplines',
      candidature: { type: 'formulaire', lien: 'https://forms.cloud.microsoft/e/PWVp22ZkW8', texte: 'Candidature sur le formulaire officiel (environ 5 minutes).' },
      prix: '1er prix 500 000 FCFA, 2e prix 300 000 FCFA, 3e prix 150 000 FCFA, et prix des partenaires.'
    }
  };
  // Textes du hackathon : ceux de la page officielle quand ils existent, sinon le texte général.
  // (accroche/defi/finale sont écrits dans ce fichier, pas venus des données : HTML simple autorisé)
  const texteAccroche = (o) => (o && o.accroche ? esc(o.accroche) : '<b>90 jours</b> pour transformer une idée en solution pour la ville durable.');
  const texteDefi = (o) => (o && o.defi ? o.defi : 'Un <b>problème environnemental réel</b> de la ville. Enquête de terrain, rapport et prototype — une maquette ou un schéma suffisent.');
  const texteFinale = (o) => (o && o.finale ? o.finale : 'Présentation devant un <b>jury de professionnels</b>, et un défi surprise révélé le jour même.');
  function infosOfficielles(o) {
    if (!o) return '';
    return `<div class="carte pile" style="gap:6px;margin-top:10px">
        <b>L'essentiel</b>
        <span><b>Candidatures :</b> jusqu'au ${esc(o.cloture)} · gratuit</span>
        <span><b>Pour qui :</b> ${esc(o.public)}</span>
        <span><b>Équipes :</b> 5 personnes${o.selection ? ` · ${esc(o.selection)}` : ''}. Seul ou seule ? Candidatez quand même : l'équipe d'organisation forme les équipes.</span>
        ${o.lieu ? `<span><b>Finale :</b> ${esc(o.lieu)}</span>` : ''}
        <span><b>Prix :</b> ${esc(o.prix)}</span>
        ${o.evaluation ? `<span><b>Évaluation :</b> ${esc(o.evaluation)}</span>` : ''}
        ${o.calendrier ? `<b style="margin-top:6px">Calendrier</b>${o.calendrier.map(([q, t]) => `<span><b>${esc(q)} :</b> ${esc(t)}</span>`).join('')}` : ''}
        <a class="btn contour" href="${esc(o.site)}" rel="noopener" target="_blank">Site officiel ${I.fleche}</a>
      </div>`;
  }
  function interfaceHackathon(e) {
    const off = e.slug ? OFFICIELS[e.slug] : null;
    const onglet = S.ongletHack || 'presentation';
    const c = e.couleur || '#0b4d2c';
    const fondH = imgSure(e.image) || e.hero || !e.slug ? null : FONDS[e.slug] || null;
    const hero = e.hero || (e.slug && HEROS[e.slug]) || null;
    const rvb = rgbHex(c) || [11, 77, 44];
    const lieu = lieuComplet(e);
    const form = `<form data-form="participation" class="carte" novalidate>
        <b>${off ? 'Pré-inscription : rester informé (ne remplace pas la candidature officielle)' : 'Candidater au hackathon'}</b>
        <div class="grille2"><label class="champ">Prénom<input name="prenom" required maxlength="80"></label><label class="champ">Nom<input name="nom" required maxlength="80"></label></div>
        <label class="champ">Téléphone / WhatsApp<input name="telephone" required type="tel" inputmode="tel" maxlength="20"></label>
        ${choixCategories(e)}
        <div class="grille2"><label class="champ">Taille de l'équipe <small>vous compris</small><input name="personnes" type="number" min="1" max="20" required placeholder="Ex. 4" inputmode="numeric"></label><label class="champ">E-mail<input name="email" required type="email" inputmode="email" maxlength="120" autocomplete="email"></label></div>
        <label class="champ">Message <small>facultatif</small><input name="message" maxlength="500" placeholder="École, discipline, idée…"></label>
        <label class="case"><input type="checkbox" name="consentement" required> <span>J'accepte que L'Odyssée de l'environnement garde mes coordonnées pour ${off ? 'm\'informer sur' : 'organiser'} le hackathon. Ces données sont traitées conformément au RGPD et aux lois de protection des données du pays où je me trouve ; je peux demander leur consultation ou leur suppression à contact@odyssee-env.org. <a href="#confidentialite" target="_blank" rel="noopener">Confidentialité</a> · <a href="#conditions" target="_blank" rel="noopener">conditions</a>.</span></label>
        <p class="erreur" role="alert"></p>
        <button class="btn" type="submit">${off ? 'Me pré-inscrire' : 'Envoyer ma candidature'}</button>
      </form>`;
    const officiel = off ? `<div class="info">${I.info}<span>${esc(off.candidature.texte)}</span></div>
        <a class="btn" href="${esc(off.candidature.lien)}" rel="noopener"${off.candidature.type === 'formulaire' ? ' target="_blank"' : ''}>${off.candidature.type === 'email' ? 'Écrire ma candidature' : 'Ouvrir le formulaire officiel'} ${I.fleche}</a>` : '';
    const noteOff = off ? `<p class="note" style="margin:4px 0 0"><b>Important :</b> seule la candidature officielle ci-dessus compte pour la sélection. Le formulaire ci-dessous sert à rester informé dans l'application.</p>` : '';
    const insTab = officiel + noteOff + ((e.inscription === 'externe' && e.lien)
      ? `<div class="info">${I.info}<span>Les candidatures se font sur le formulaire officiel.</span></div><a class="btn" href="${esc(lienSur(e.lien))}" rel="noopener">Ouvrir le formulaire ${I.fleche}</a>`
      : (S.partFaite === e.id ? `<div class="info">${I.ok}<span>${off ? 'Pré-inscription enregistrée. N\'oubliez pas d\'envoyer votre candidature officielle ci-dessus.' : 'Candidature envoyée ! L\'équipe vous recontacte.'}</span></div>` : form));
    const contenu = {
      presentation: `${e.resume ? `<p style="margin:0 0 8px">${esc(e.resume)}</p>` : ''}${!e.resume || !off || !off.accroche ? `<p style="margin:0">${texteAccroche(off)}</p>` : ''}${e.description ? `<p style="margin:8px 0 0;white-space:pre-line">${esc(e.description)}</p>` : ''}${infosOfficielles(off)}`,
      equipes: `<p style="margin:0">Des équipes de <b>5 personnes</b>, idéalement de disciplines différentes. Seul ou seule ? Candidatez quand même : nous vous aidons à trouver une équipe.</p>${off ? `<p style="margin:8px 0 0"><b>Pour qui :</b> ${esc(off.public)}.</p>` : ''}`,
      defis: `<p style="margin:0">${texteDefi(off)}</p>`,
      finale: `<p style="margin:0 0 8px">${texteFinale(off)}</p>
        <div class="carte pile" style="gap:6px"><span style="display:flex;gap:10px;align-items:center;color:var(--vert)">${I.cal}<span style="color:var(--encre)">${esc(quand(e))}</span></span>${lieu ? `<span style="display:flex;gap:10px;align-items:center;color:var(--vert)">${I.lieu}<span style="color:var(--encre)">${esc(lieu)}</span></span>` : ''}</div>`,
      inscription: insTab
    }[onglet] || '';
    const bouton = (e.inscription === 'externe' && e.lien)
      ? `<a class="btn j" href="${esc(lienSur(e.lien))}" rel="noopener">S'inscrire au Hackathon ${I.fleche}</a>`
      : `<button class="btn j" type="button" data-action="segment" data-cle="ongletHack" data-v="inscription">S'inscrire au Hackathon ${I.fleche}</button>`;
    const metaDL = `<span>${I.cal}<span>${esc(quand(e))}</span></span>${lieu ? `<span>${I.lieu}<span>${esc(lieu)}</span></span>` : ''}`;
    const heroBloc = hero
      ? `<img class="hero-hack-img" src="${esc(hero)}" alt="${esc(e.titre)}">
      <div class="hack-meta"><div class="hack-datelieu">${metaDL}</div><span class="hack-pill">Le défi de l'innovation verte</span></div>`
      : `<div class="hero-hack-grad${fondH ? ' avec-photo' : ''}" style="background:${fondH
          ? `linear-gradient(135deg, rgba(${rvb.join(',')},.66) 0%, rgba(10,44,34,.8) 100%), url('${esc(fondH.src)}') 50% 35%/cover no-repeat`
          : `linear-gradient(135deg, ${esc(c)} 0%, #0a2c22 100%)`}">
        <span class="hack-pill">Le défi de l'innovation verte</span>
        <h2>${esc(e.titre)}</h2>
        <div class="hack-datelieu clair">${metaDL}</div>
        ${fondH ? `<span class="credit-photo">${esc(fondH.credit)}</span>` : ''}
      </div>`;
    const mode = ongletEv();
    if (mode !== 'tout') {
      verifierBillets(e);
      const deja = S.parts.find((p) => p.evenement_id === e.id && billetValableIci(p));
      const cta = (e.inscription === 'externe' && e.lien)
        ? bouton
        : `<a class="btn j" href="${lienOnglet(e, 'pass')}">S'inscrire au Hackathon ${I.fleche}</a>`;
      const sec = {
        accueil: () => `${entete(e.titre, 'accueil', 'Hackathon')}${heroBloc}
          <div class="pad pile"><div class="carte">${`${e.resume ? `<p style="margin:0 0 8px">${esc(e.resume)}</p>` : ''}${!e.resume || !off || !off.accroche ? `<p style="margin:0">${texteAccroche(off)}</p>` : ''}${e.description ? `<p style="margin:8px 0 0;white-space:pre-line">${esc(e.description)}</p>` : ''}${infosOfficielles(off)}`}</div></div>
          <div class="barre-bas">${cta}</div>`,
        programme: () => `${entete('Programme', retourEv(e), e.titre)}
          <div class="pad pile">
            ${off ? `<div class="carte pile" style="gap:6px"><b>Candidatures</b><span>Jusqu'au ${esc(off.cloture)} · gratuit</span></div>` : ''}
            <div class="carte pile" style="gap:6px"><b>Les défis</b><p style="margin:0">${texteDefi(off)}</p></div>
            <div class="carte pile" style="gap:6px"><b>La finale</b><p style="margin:0">${texteFinale(off)}</p>
              <span style="display:flex;gap:10px;align-items:center;color:var(--vert)">${I.cal}<span style="color:var(--encre)">${esc(quand(e))}</span></span>${lieu ? `<span style="display:flex;gap:10px;align-items:center;color:var(--vert)">${I.lieu}<span style="color:var(--encre)">${esc(lieu)}</span></span>` : ''}</div>
            ${off ? `<div class="carte pile" style="gap:6px"><b>Prix</b><span>${esc(off.prix)}</span></div>` : ''}
          </div>`,
        communaute: () => `${entete('Communauté', retourEv(e), e.titre)}
          <div class="pad pile">
            <div class="carte pile" style="gap:6px"><b>Les équipes</b><p style="margin:0">Des équipes de <b>5 personnes</b>, idéalement de disciplines différentes. Seul ou seule ? Candidatez quand même : nous vous aidons à trouver une équipe.</p>${off ? `<p style="margin:0"><b>Pour qui :</b> ${esc(off.public)}.</p>` : ''}</div>
            ${communauteEv(e, off)}
          </div>`,
        pass: () => `${entete('Mon pass', retourEv(e), e.titre)}
          <div class="pad pile">
            ${deja ? passQR(deja.reference, off ? 'pré-inscription' : 'candidature', off ? 'Pré-inscription enregistrée dans l\'application. Seule la candidature officielle compte pour la sélection.' : 'Candidature enregistrée. Gardez cette référence : l\'équipe peut vous la demander.', deja.jeton, deja.personnes, billetExpire(e)) + (deja.jeton && !billetExpire(e) ? garderBillet(deja, e) : '') : ''}
            ${deja && e.slug && !billetExpire(e) ? `<div class="carte pile" style="gap:8px"><b>Dites-le à vos proches</b><span class="note">Créez votre visuel « ${esc(phraseCadre(e))} » avec votre photo et partagez-le sur votre statut WhatsApp.</span>
              <div class="grille2"><a class="btn j" href="${lienOnglet(e, 'cadre')}">Mon visuel</a><button class="btn wa" type="button" data-action="partager-wa">${I.partage} WhatsApp</button></div></div>` : ''}
            ${deja ? officiel : insTab}
          </div>`
      };
      return (sec[mode] || sec.accueil)();
    }
    return `${entete(e.titre, 'evliste')}
      ${heroBloc}
      <div class="pad pile">
        ${segments('ongletHack', [['presentation', 'Présentation'], ['equipes', 'Équipes'], ['defis', 'Défis'], ['finale', 'Finale']])}
        <div class="carte">${contenu}</div>
      </div>
      <div class="barre-bas">${bouton}</div>`;
  }

  V.evenement = () => {
    const e = S.evs && S.evs.find((x) => x.id === S.evSel);
    const retour = e && e.rubrique === 'action' ? 'actions' : 'evenements';
    if (!e) return `${entete('Événement', retour)}${S.evs ? `<div class="pad pile"><p class="vide" style="margin:0">Événement introuvable. Le lien est peut-être incomplet, ou l'événement n'est plus publié.</p><a class="btn contour" href="#evenements">Voir les événements</a></div>` : '<p class="vide">Chargement…</p>'}`;
    if (ongletEv() === 'cadre') return vueCadre(e);
    if (ongletEv() === 'pointage') return vuePointage(e);
    if (ongletEv() === 'organisateur' && ORG) return ORG.vue(e);
    if (e.type === 'hackathon') return interfaceHackathon(e);
    const [lib] = TYPES[e.type] || TYPES.autre;
    const fini = passe(e); const plein = e.places && e.inscrits >= e.places;
    verifierBillets(e);
    const deja = S.parts.find((p) => p.evenement_id === e.id && billetValableIci(p));
    const enLigne = estEnLigne(e);
    let action = '';
    if (e.inscription === 'course20km') action = `<a class="btn j" href="#course">S'inscrire à la course</a>`;
    else if (e.inscription === 'externe' && e.lien) action = `<a class="btn" href="${esc(lienSur(e.lien))}" rel="noopener">S'inscrire sur le site de l'événement</a>`;
    else if (e.inscription === 'participation' && !fini) {
      if (S.partFaite === e.id) action = e.rubrique === 'action'
        ? `<div class="info">${I.ok}<span>C'est noté ! Référence <span class="ref">${esc(deja ? deja.reference : '')}</span>. L'équipe vous contactera avant l'action.</span></div>`
        : enLigne ? `${blocVisio(e)}<div class="info">${I.ok}<span>Inscription confirmée ! Le jour J, touchez « Rejoindre le webinaire » pour vous connecter. Le bouton reste aussi dans « Mon pass ».</span></div>
           ${e.slug ? `<a class="btn j" href="${lienOnglet(e, 'cadre')}">Créer mon visuel pour mon statut</a>` : ''}
           <button class="btn contour" type="button" data-action="part-autre">Inscrire une autre personne</button>`
        : `<div class="info">${I.ok}<span>Inscription confirmée ! Votre pass QR est ci-dessus : présentez-le à l'entrée.</span></div>
           ${e.slug ? `<a class="btn j" href="${lienOnglet(e, 'cadre')}">Créer mon visuel pour mon statut</a>` : ''}
           <button class="btn contour" type="button" data-action="part-autre">Inscrire une autre personne</button>`;
      else if (inscriptionsCloses(e)) action = `<div class="info j">${I.info}<span>Les inscriptions sont closes depuis le ${esc(fmtLimite(e.inscriptions_fin))}.</span></div>`;
      else if (plein) action = `<div class="info j">${I.info}<span>Complet. Suivez les actualités pour la prochaine date.</span></div>`;
      else action = `${deja && enLigne ? blocVisio(e) : ''}${deja ? `<div class="info">${I.ok}<span>Vous êtes inscrit (${esc(deja.reference)}). Vous pouvez inscrire une autre personne.</span></div>` : ''}
        <form data-form="participation" class="carte" novalidate>
          <b>Je participe</b>${e.inscriptions_fin ? `<span class="note" style="margin:0">Inscriptions ouvertes jusqu'au ${esc(fmtLimite(e.inscriptions_fin))}.</span>` : ''}
          <div class="grille2"><label class="champ">Prénom<input name="prenom" required maxlength="80" value="${esc(S.moi && !deja ? S.moi.prenom || '' : '')}"></label><label class="champ">Nom<input name="nom" required maxlength="80"></label></div>
          <label class="champ">Téléphone<input name="telephone" required type="tel" inputmode="tel" maxlength="20" value="${esc(S.moi ? S.moi.telephone : '')}"></label>
          ${choixCategories(e)}
          <div class="grille2"><label class="champ">Nombre de personnes${(e.categories || []).some((c) => c.personnes) ? ' <small>sauf pack : nombre fixé par le pack</small>' : ''}<input name="personnes" type="number" min="1" max="20" value="1" inputmode="numeric"></label><label class="champ">E-mail<input name="email" required type="email" inputmode="email" maxlength="120" autocomplete="email" value="${esc((S.cpt && S.cpt.email) || '')}"></label></div>
          <label class="champ">Message <small>facultatif</small><input name="message" maxlength="500" placeholder="École, association, matériel apporté…"></label>
          <label class="case"><input type="checkbox" name="consentement" required> <span>${!e.organisation_slug || e.organisation_slug === 'odyssee'
            ? 'J\'accepte que L\'Odyssée de l\'environnement garde mes coordonnées pour organiser cette action, conformément au RGPD et aux lois de protection des données du pays où je me trouve ; je peux demander leur consultation ou leur suppression à contact@odyssee-env.org.'
            : `J'accepte que ${esc(e.organisation_nom)} reçoive mes coordonnées, via Odyssée Event-Connect, pour organiser cet événement et m'accueillir à l'entrée. Ces données sont traitées conformément au RGPD et aux lois de protection des données du pays où je me trouve ; je peux demander leur consultation ou leur suppression à contact@odyssee-env.org.`} <a href="#confidentialite" target="_blank" rel="noopener">Confidentialité</a> · <a href="#conditions" target="_blank" rel="noopener">conditions</a>.</span></label>
          <p class="erreur" role="alert"></p>
          <button class="btn" type="submit">${e.rubrique === 'action' ? 'Confirmer ma participation' : enLigne ? 'M\'inscrire au webinaire' : 'M\'inscrire et recevoir mon pass QR'}</button>
        </form>`;
    } else if (!fini) action = `<div class="info">${I.info}<span>Pas d'inscription nécessaire. Les informations pratiques seront publiées dans les actualités.</span></div>`;
    const bilan = e.bilan || e.dechets_kg > 0 || e.arbres > 0 || e.sensibilises > 0;
    const mode = ongletEv();
    if (mode !== 'tout') {
      const infos = `<div class="carte pile" style="gap:8px">
          <span style="display:flex;gap:10px;align-items:center;color:var(--vert)">${I.cal}<span style="color:var(--encre)">${esc(quand(e))}</span></span>
          ${e.lieu || e.ville ? `<span style="display:flex;gap:10px;align-items:center;color:var(--vert)">${I.lieu}<span style="color:var(--encre)">${esc(lieuComplet(e))}</span></span>` : ''}
          ${e.places ? `<span style="display:flex;gap:10px;align-items:center;color:var(--vert)">${I.groupe}<span style="color:var(--encre)">${esc(e.inscrits)} inscrit${e.inscrits > 1 ? 's' : ''} sur ${esc(e.places)} places</span></span>` : ''}
        </div>`;
      const bilanBloc = bilan ? `<div class="carte pile" style="gap:6px;border-color:var(--vert)"><b>Bilan</b>
          <div class="stats">${e.dechets_kg > 0 ? `<div class="stat"><b>${esc(fmtKg(e.dechets_kg))}</b><span>de déchets collectés</span></div>` : ''}${e.arbres > 0 ? `<div class="stat"><b>${esc(e.arbres)}</b><span>arbres plantés</span></div>` : ''}${e.sensibilises > 0 ? `<div class="stat"><b>${esc(e.sensibilises)}</b><span>personnes sensibilisées</span></div>` : ''}</div>
          ${e.bilan ? `<p style="margin:0;white-space:pre-line">${esc(e.bilan)}</p>` : ''}</div>` : '';
      const ouvert = !fini && e.inscription && e.inscription !== 'aucune';
      const visioIci = enLigne && deja && deja.jeton && !fini;   // inscrit à un webinaire : « Rejoindre » dès l'accueil
      const cta = e.inscription === 'course20km' ? `<a class="btn j" href="#course">S'inscrire à la course ${I.fleche}</a>`
        : visioIci ? ''
        : ouvert ? `<a class="btn j" href="${lienOnglet(e, 'pass')}">${e.inscription === 'externe' ? 'Comment s\'inscrire' : e.rubrique === 'action' ? 'Je participe' : 'Je m\'inscris gratuitement'} ${I.fleche}</a>` : '';
      const sec = {
        accueil: () => {
          // Page d'un événement (maquette 24/12) : fil d'Ariane, titre, affiche + partage à gauche,
          // informations à droite, barre d'inscription en bas. Uniquement des données réelles.
          const affiche = imgSure(e.image) || HEROS[e.slug];
          // Heure : celle du texte de date (« … · 20h00 ») si elle y est, sinon heure_debut ; jamais inventée.
          const [jour, heureTexte] = String(quand(e)).split(' · ');
          const hd = /^(\d{2}):(\d{2})/.exec(e.heure_debut || '');
          const heure = heureTexte || (hd ? `${+hd[1]}h${hd[2]}` : '');
          const org = e.organisation_nom && e.organisation_slug !== 'odyssee' ? e.organisation_nom : "L'Odyssée de l'environnement";
          const retourListe = e.organisation_slug && e.organisation_slug !== 'odyssee' ? '#organisation/' + encodeURIComponent(e.organisation_slug) : '#explorer';
          const restantes = e.places ? Math.max(0, e.places - (e.inscrits || 0)) : null;
          const ligneContact = (String(e.description || '').split('\n').find((l) => /^\s*contact/i.test(l)) || '').replace(/^\s*contact\s*:?\s*/i, '').trim();
          const contact = ligneContact || (!e.organisation_slug || e.organisation_slug === 'odyssee' ? telsContact(e).join(' / ') : '');
          const description = String(e.description || '').split('\n').filter((l) => !/^\s*contact/i.test(l)).join('\n').trim();
          const lienCarte = e.lat && e.lng ? `https://www.openstreetmap.org/?mlat=${e.lat}&mlon=${e.lng}#map=17/${e.lat}/${e.lng}`
            : (e.lieu || e.ville) && !enLigne ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(lieuComplet(e)) : '';
          const entree = e.inscription === 'course20km' ? ['Inscription payante', 'Voir les tarifs']
            : e.inscription === 'participation' ? ['Entrée gratuite', 'Sur inscription']
            : e.inscription === 'externe' ? ['Inscription', 'Sur le site de l\'événement'] : ['Entrée libre', 'Sans inscription'];
          const urlEv = e.slug ? lienPublicEv(e) : '';
          const partage = e.slug && !fini ? `<div class="carte ev2-partage">
              <span class="note">Partager l'événement</span>
              <span class="ev2-reseaux">
                <a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(urlEv)}" target="_blank" rel="noopener" aria-label="Partager sur Facebook"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.5V4.4c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.4H8v3h2.6V21h2.9z"/></svg></a>
                <a href="https://twitter.com/intent/tweet?url=${encodeURIComponent(urlEv)}&text=${encodeURIComponent(e.titre)}" target="_blank" rel="noopener" aria-label="Partager sur X"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8L17.8 3zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5z"/></svg></a>
                <a href="mailto:?subject=${encodeURIComponent(e.titre)}&body=${encodeURIComponent(e.titre + ' : ' + urlEv)}" aria-label="Partager par e-mail"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg></a>
              </span>
            </div>` : '';
          return `${entete(e.titre, 'accueil', lib)}
          <div class="pad ev2">
            <nav class="ev2-fil" aria-label="Fil d'Ariane"><a class="ev2-retour" href="${retourListe}">${I.retour} Tous les événements</a><span class="note">Événements › <b>${esc(e.titre)}</b></span></nav>
            <span class="ev2-chip">${esc(CHIP_EV[e.type] || lib)}</span>
            <h2 class="ev2-titre">${esc(e.titre)}</h2>
            ${e.resume ? `<p class="ev2-resume">${esc(e.resume)}</p>` : ''}
            ${estPrive(e) ? `<div class="info j">${I.info}<span><b>Événement privé.</b> Il n'apparaît pas dans l'application : seules les personnes qui ont reçu le lien d'invitation peuvent le voir et s'inscrire. Ne partagez ce lien qu'avec les invités.</span></div>` : ''}
            <div class="ev2-grille">
              <div class="ev2-gauche">
                ${affiche ? `<figure class="ev2-affiche"><img class="affiche-ev" src="${esc(affiche)}" alt="${esc('Affiche : ' + [e.titre, quand(e), [e.lieu, e.ville].filter(Boolean).join(', ')].filter(Boolean).join(' · '))}" width="1086" height="1448"><figcaption>Affiche officielle</figcaption></figure>`
                  : e.inscription === 'course20km' ? `<img class="hero-course" src="images/hero-accueil.webp" alt="" width="1200" height="500">` : ''}
                ${partage}
              </div>
              <div class="ev2-droite">
                <span class="ev2-org">${imgSure(e.logo_url) ? `<img class="ev2-avatar" src="${esc(imgSure(e.logo_url))}" alt="" width="28" height="28">` : `<span class="ev2-avatar ev2-initiale" aria-hidden="true">${esc(org.replace(/^L'/, '').charAt(0).toUpperCase())}</span>`}Organisé par <b>${esc(org)}</b></span>
                <div class="ev2-infos">
                  <div class="carte ev2-info"><span class="ico">${I.cal}</span><span><b>${esc(jour || quand(e))}</b>${heure ? `<small>${/^(à partir|dès|de )/i.test(heure) ? esc(heure.charAt(0).toUpperCase() + heure.slice(1)) : 'Dès ' + esc(heure)}</small>` : ''}</span></div>
                  ${e.lieu || e.ville ? `<div class="carte ev2-info"><span class="ico">${I.lieu}</span><span><b>${esc(lieuComplet(e))}</b>${lienCarte ? `<a href="${esc(lienCarte)}" target="_blank" rel="noopener">Voir sur la carte</a>` : ''}</span></div>` : ''}
                  <div class="carte ev2-info"><span class="ico">${I.groupe}</span><span><b>${esc(entree[0])}</b><small>${esc(entree[1])}</small></span></div>
                </div>
                ${e.inscription === 'course20km' && !fini ? compte() : ''}
                ${(e.inscrits || 0) > 0 || e.places ? `<div class="carte ev2-places"><span>${(e.inscrits || 0) > 0 ? `Déjà <b>${esc(e.inscrits)}</b> participant${e.inscrits > 1 ? 's' : ''} inscrit${e.inscrits > 1 ? 's' : ''}${e.places ? ` sur ${esc(e.places)} places` : ''}` : `${esc(e.places)} places`}</span>
                  <span class="ev2-droite-places">${(e.inscrits || 0) > 0 ? `<span class="ev2-pastilles" aria-hidden="true">${Array.from({ length: Math.min(5, e.inscrits) }, () => `<span>${I.personne}</span>`).join('')}</span>` : ''}
                  ${e.places && !fini ? `<span class="ev2-badge${restantes <= Math.max(5, e.places * 0.2) ? ' chaud' : ''}">${!restantes ? 'Complet' : restantes <= Math.max(5, e.places * 0.2) ? 'Dernières places disponibles' : esc(restantes) + ' places restantes'}</span>` : ''}</span></div>` : ''}
                ${programmeEv(e)}
                ${visioIci ? blocVisio(e) : ''}
                ${description ? `<div class="carte ev2-desc"><b>À propos de l'événement</b><p>${esc(description)}</p></div>` : ''}
                ${bilanBloc}
                ${e.slug && !fini ? (() => {
                  const wa = /^https:\/\/(chat\.whatsapp\.com|(www\.)?whatsapp\.com\/channel|wa\.me)\/[A-Za-z0-9]+\/?$/.test(e.lien_whatsapp || '') ? `<a class="btn wa-contour" href="${esc(e.lien_whatsapp)}" target="_blank" rel="noopener">${I.bulle} Rejoindre le groupe WhatsApp de l'événement</a>`
                    : `<button class="btn wa" type="button" data-action="partager-wa">${I.partage} Partager sur WhatsApp</button>`;
                  const vis = peutVisuel(e) ? `<a class="btn contour" href="${lienOnglet(e, 'cadre')}">${I.image} Mon visuel</a>` : '';
                  return vis ? `<div class="grille2 ev2-actions">${wa}${vis}</div>` : wa;
                })() : ''}
                ${!fini && e.date_debut ? `<button class="btn contour" type="button" data-action="ajouter-agenda">${I.cal} Ajouter à mon agenda</button>` : ''}
                ${contact ? `<div class="carte ev2-contact"><span class="ico">${I.telephone}</span><span>Contact organisateur : ${esc(contact)}</span></div>` : ''}
                ${blocDons(e, fini)}
              </div>
            </div>
            ${piedInfo()}
          </div>${cta ? `<div class="barre-bas ev2-barre"><span class="ev2-barre-titre"><b>${esc(e.titre)}</b><small>${esc(jour || quand(e))}</small></span>${restantes !== null && !fini && restantes <= 20 ? `<span class="ev2-badge chaud">${restantes ? 'Dernières places : ' + esc(restantes) + ' restante' + (restantes > 1 ? 's' : '') : 'Complet'}</span>` : ''}${cta}</div>` : ''}`;
        },
        programme: () => `${entete('Programme', retourEv(e), e.titre)}
          <div class="pad pile">${infos}${e.inscription === 'course20km' ? `<a class="carte lien-carte" href="#parcours"><b>Le parcours</b><span>Voir</span></a><a class="carte lien-carte" href="#suivi"><b>Carte et suivi des coureurs en direct</b><span>Voir</span></a>` : ''}${e.description ? `<div class="carte"><p style="margin:0;white-space:pre-line">${esc(e.description)}</p></div>` : '<p class="vide">Le programme détaillé sera publié bientôt.</p>'}
            ${AFFICHES_SUP[e.slug] ? `<img class="affiche-ev" src="${esc(AFFICHES_SUP[e.slug])}" alt="Affiche complémentaire : ${esc(e.titre)}" loading="lazy">` : ''}</div>`,
        communaute: () => `${entete('Communauté', retourEv(e), e.titre)}<div class="pad pile">${communauteEv(e, null)}</div>`,
        pass: () => `${entete('Mon pass', retourEv(e), e.titre)}
          <div class="pad pile">
            ${e.inscription === 'course20km'
              ? (S.mes.length
                ? `<div class="carte pile" style="gap:8px"><b>Mes inscriptions à la course</b>${S.mes.map((m) => `<span style="display:flex;justify-content:space-between;gap:8px"><span>${esc(m.prenom || 'Inscription')}</span><span class="ref">${esc(m.reference)}</span></span>`).join('')}
                  <span class="note">Le QR code officiel (celui que l'équipe scanne au retrait du dossard) s'affiche dans « Mon dossard » une fois le paiement confirmé.</span></div>
                  <a class="btn" href="#dossard">Afficher mon dossard et mon QR code ${I.fleche}</a>`
                : `<p class="vide">Pas encore d'inscription à la course sur cet appareil.</p><a class="btn j" href="#course">S'inscrire à la course ${I.fleche}</a><a class="btn contour" href="#dossard">Déjà inscrit ? Retrouver mon dossard</a>`)
              : `${S.parts.filter((x) => x.evenement_id === e.id).map((x) => !billetValableIci(x) ? billetPlusValable(x)
                  : (estEnLigne(e) && x.jeton ? passVisio(x, e) : passQR(x.reference, x.prenom || e.titre, null, x.jeton, x.personnes, billetExpire(e), x.categorie)) + (x.jeton && !billetExpire(e) ? garderBillet(x, e) : '')).join('')}${action || (fini ? '<p class="vide">Cet événement est terminé.</p>' : '<p class="vide">Pas d\'inscription nécessaire pour cet événement.</p>')}
                ${deja && !fini && e.slug ? `<div class="carte pile" style="gap:8px"><b>Dites-le à vos proches</b><span class="note">Partagez l'affiche et votre visuel sur votre statut WhatsApp : ceux qui le voient peuvent s'inscrire en un clic.</span>
                  <div class="grille2"><button class="btn wa" type="button" data-action="partager-wa">${I.partage} WhatsApp</button><a class="btn j" href="${lienOnglet(e, 'cadre')}">Mon visuel</a></div></div>` : ''}`}
          </div>`
      };
      return (sec[mode] || sec.accueil)();
    }
    return `${entete(lib, retour)}
      <div class="pad pile">
        <h2 style="margin:0;font-size:24px;line-height:1.2">${esc(e.titre)}</h2>
        ${e.resume ? `<p style="margin:0;color:var(--doux)">${esc(e.resume)}</p>` : ''}
        <div class="carte pile" style="gap:8px">
          <span style="display:flex;gap:10px;align-items:center;color:var(--vert)">${I.cal}<span style="color:var(--encre)">${esc(quand(e))}</span></span>
          ${e.lieu || e.ville ? `<span style="display:flex;gap:10px;align-items:center;color:var(--vert)">${I.lieu}<span style="color:var(--encre)">${esc(lieuComplet(e))}</span></span>` : ''}
          ${e.places ? `<span style="display:flex;gap:10px;align-items:center;color:var(--vert)">${I.groupe}<span style="color:var(--encre)">${esc(e.inscrits)} inscrit${e.inscrits > 1 ? 's' : ''} sur ${esc(e.places)} places</span></span>` : ''}
        </div>
        ${e.description ? `<p style="margin:0;white-space:pre-line">${esc(e.description)}</p>` : ''}
        ${bilan ? `<div class="carte pile" style="gap:6px;border-color:var(--vert)"><b>Bilan</b>
          <div class="stats">${e.dechets_kg > 0 ? `<div class="stat"><b>${esc(fmtKg(e.dechets_kg))}</b><span>de déchets collectés</span></div>` : ''}${e.arbres > 0 ? `<div class="stat"><b>${esc(e.arbres)}</b><span>arbres plantés</span></div>` : ''}${e.sensibilises > 0 ? `<div class="stat"><b>${esc(e.sensibilises)}</b><span>personnes sensibilisées</span></div>` : ''}</div>
          ${e.bilan ? `<p style="margin:0;white-space:pre-line">${esc(e.bilan)}</p>` : ''}</div>` : ''}
        ${action}
      </div>`;
  };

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

  function badgesListe() {
    return [
      ['Coureur solidaire', 'Inscrit à une course', S.mes.length > 0],
      ['Éco-citoyen', 'A participé à une action', S.parts.length > 0],
      ['Esprit vert', 'A réussi un quiz', Object.values(S.quizFaits).some((q) => q.score / q.total >= 0.7)],
      ['Engagé', 'Bénévole, ambassadeur ou porteur de projet', S.cands.length > 0 || !!S.benevoleFait]
    ];
  }

  V.profil = () => {
    const prenom = prenomActuel();
    const nom = (S.profil && S.profil.nom) || '';
    const photo = stockage.lire('odc_photo');
    // Profil général : rien de propre à un événement ici (le dossard, les résultats de la course, etc. sont dans l'événement).
    const items = [
      ['inscriptions', 'Mes inscriptions', I.dossard],
      ['badges', 'Mes badges', I.coupe], ['ecoactions', 'Mes éco-actions', I.feuille], ['parametres', 'Paramètres', I.reglages]
    ];
    return `<div class="profil-tete">${entete('Mon profil', 'accueil')}<svg class="profil-vague" viewBox="0 0 390 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0 H390 V18 C300 42 90 42 0 18 Z" fill="#0b4d2c"/></svg></div>
      <div class="profil-id">
        <label class="avatar2" title="Changer ma photo">${photo ? `<img src="${esc(photo)}" alt="Ma photo">` : `<span>${prenom ? esc(prenom.charAt(0).toUpperCase()) : I.appareil}</span>`}
          <span class="crayon">${I.crayon}</span><input type="file" accept="image/*" data-photo hidden></label>
        <b>${prenom ? esc((nom ? nom + ' ' : '') + prenom) : 'Bienvenue'}</b>
        <span>${S.cpt ? esc(S.cpt.email) : S.profil || S.mes.length || S.parts.length ? 'Profil gardé sur ce téléphone · <a href="#connexion">se connecter</a>' : '<a href="#compte">Créer mon compte</a> · <a href="#connexion">Se connecter</a>'}</span>
        ${prenom && S.compteEquipe ? '<span class="note">Profil membre gardé sur ce téléphone (inscriptions, badges) : il est distinct de votre compte d\'équipe ci-dessous.</span>' : ''}
      </div>
      <div class="pad" style="padding-top:6px">
        <nav class="menu-profil">${items.map(([h, t, ico]) => `<a href="#${h}"><span class="mp-ico">${ico}</span>${t}<span class="chevron">›</span></a>`).join('')}</nav>
        ${S.compteEquipe ? `<div class="carte pile" id="profil-equipe" style="margin-top:12px;gap:8px"><b>Espace de l'équipe</b>
          <span class="note">Connecté avec ${esc(S.compteEquipe)}</span>
          <button class="btn contour petit" style="align-self:flex-start" type="button" data-action="deconnexion-equipe">Se déconnecter</button></div>` : ''}
        ${S.cpt ? blocMesEvenementsGeres() : ''}
        ${S.cpt ? `<div class="carte pile" id="profil-compte" style="margin-top:12px;gap:8px"><b>Mon compte</b>
          <span class="note">Vos inscriptions et vos billets vous suivent sur tous vos appareils.</span>
          <button class="btn contour petit" style="align-self:flex-start" type="button" data-action="compte-sortir">Se déconnecter</button></div>` : ''}
        ${!S.cpt && (S.profil || S.moi || S.mes.length) ? `<div class="carte pile" id="profil-sortie" style="margin-top:12px;gap:8px"><b>Quitter mon compte sur ce téléphone</b>
          <span class="note">Votre compte est gardé sur ce téléphone. En le quittant, votre profil, vos inscriptions et vos badges sont effacés de cet appareil. Gardez d'abord le lien de chaque billet (« Garder mon billet » dans l'événement) ; une inscription à la course se retrouve avec sa référence et votre téléphone.</span>
          <button class="btn contour petit" style="align-self:flex-start" type="button" data-action="effacer-local">Se déconnecter de ce téléphone</button></div>` : ''}
        ${(C.contact && (C.contact.email || C.contact.telephone)) ? `<div class="carte" style="margin-top:12px;display:flex;flex-direction:column;gap:10px">
          <b>Nous contacter</b>
          ${[['Belgique', 'belgique'], ['Cameroun', 'cameroun']].map(([pays, k]) => ((C.contact.telephones || {})[k] || []).map((t) => `<a href="tel:${esc(t.replace(/\s/g, ''))}" style="display:flex;align-items:center;gap:8px;color:inherit;text-decoration:none"><span class="mp-ico">${I.telephone}</span><span>${esc(t)} <span class="note">· ${pays}</span></span></a>`).join('')).join('')}
          ${C.contact.email ? `<a href="mailto:${esc(C.contact.email)}" style="display:flex;align-items:center;gap:8px;color:inherit;text-decoration:none"><span class="mp-ico">${I.enveloppe}</span>${esc(C.contact.email)}</a>` : ''}
        </div>` : ''}
      </div>`;
  };

  // Toutes mes inscriptions, tous événements confondus. Chaque ligne ouvre le pass DANS son événement.
  V.inscriptions = () => {
    const evs = S.evs || [];
    const evDe = (id) => evs.find((e) => e.id === id);
    const course = evs.find((e) => e.inscription === 'course20km' && e.slug);
    const ligne = (href, titre, ref, note) => `<a class="carte ev lien-carte" href="${esc(href)}"><span class="ev-vignette ev-motif" style="background:var(--vert);color:var(--jaune)">${I.dossard}</span>
        <span class="pile" style="gap:2px;flex:1;text-align:left"><b>${esc(titre)}</b><span class="note">${esc(ref)}${note ? ' · ' + esc(note) : ''}</span></span><span class="chevron">›</span></a>`;
    verifierBillets(null);   // état réel de chaque billet (annulé, remplacé) : tant qu'il n'est pas connu, on ne le dit pas valable
    const enCours = (p) => p.jeton && D.billetPublic && ['verification', undefined].includes((S.billetEtat || {})[p.reference]);
    const dateEv = (p) => { const e = evDe(p.evenement_id); return e && e.date_debut ? new Date(e.date_debut).getTime() : 0; };
    const fini = (p) => { const e = evDe(p.evenement_id); return e ? passe(e) : false; };
    const ligneBillet = (p) => {
      const e = evDe(p.evenement_id);
      const note = !billetValableIci(p) ? 'plus valable' : enCours(p) ? 'vérification…' : '';
      return ligne(e && e.slug ? lienOnglet(e, 'pass') : '#evenements', (e && e.titre) || p.titre || 'Événement', p.reference, note);
    };
    const avenir = S.parts.filter((p) => !fini(p)).sort((a, b) => (dateEv(a) || 9e15) - (dateEv(b) || 9e15)).map(ligneBillet);
    const passes = S.parts.filter(fini).sort((a, b) => dateEv(b) - dateEv(a)).map(ligneBillet);
    const billets = avenir.concat(passes.length ? [`<h2 class="titre" style="margin:10px 0 0">Événements passés</h2>`].concat(passes) : []);
    const coureurs = S.mes.map((m) => ligne(course ? lienOnglet(course, 'pass') : '#dossard', (course && course.titre) || 'Course', m.reference, m.prenom || ''));
    const cands = S.cands.map((c) => `<div class="carte ev"><span class="ev-vignette ev-motif" style="background:var(--vert);color:var(--jaune)">${I.feuille}</span>
        <span class="pile" style="gap:2px;flex:1"><b>Candidature${c.type ? ' · ' + esc(c.type) : ''}</b><span class="note">${esc(c.reference || '')}</span></span></div>`);
    const tout = coureurs.concat(billets, cands);
    return `${entete('Mes inscriptions', 'profil')}
      <div class="pad pile">
        ${tout.length ? tout.join('') : `<p class="vide">${S.cpt ? 'Aucune inscription pour le moment.' : 'Aucune inscription sur ce téléphone pour le moment.'}</p>`}
        ${S.cpt ? '' : '<div class="info">' + I.info + '<span>Inscrit avec un compte sur un autre appareil ? <a href="#connexion">Connectez-vous</a> : vos billets et vos QR codes vous suivent.</span></div>'}
        <a class="btn" href="#evenements">Voir les événements</a>
      </div>`;
  };

  V.badges = () => `${entete('Mes badges', 'profil')}
    <div class="pad"><div class="badges">${badgesListe().map(([t, d, ok]) => `<div class="badge ${ok ? 'ok' : ''}"><span>${ok ? I.ok : I.coupe}</span><b>${t}</b><small>${d}</small></div>`).join('')}</div>
    <p class="note">Les badges se débloquent en participant à la vie de la communauté.</p></div>`;

  V.ecoactions = () => `${entete('Mes éco-actions', 'profil')}
    <div class="pad pile">
      ${S.parts.length ? S.parts.map((p) => `<button type="button" class="carte ev" data-action="ouvrir-ev" data-id="${esc(p.evenement_id)}"><span class="ev-vignette ev-motif" style="background:var(--vert);color:var(--jaune)">${I.feuille}</span><span class="pile" style="gap:2px;flex:1;text-align:left"><b>${esc(p.titre)}</b><span class="note">${esc(p.reference)}</span></span><span class="chevron">›</span></button>`).join('')
        : '<p class="vide">Vous n’avez pas encore participé à une action.</p>'}
      <a class="btn" href="#actions">Voir les actions</a>
      ${Object.keys(S.quizFaits).length ? `<a class="carte lien-carte" href="#formations"><b>Mes quiz et attestations</b><span>${Object.keys(S.quizFaits).length}</span></a>` : ''}
    </div>`;

  // Compte connecté : modifier ses informations, son mot de passe ou son adresse e-mail (revue 2, n°6 et 7).
  function blocMonCompte() {
    const P = (S.cpt && S.cpt.profil) || S.profil || {};
    return `<form data-form="mon-profil" class="carte pile" style="gap:8px" novalidate><b>Mes informations</b>
        <div class="grille2"><label class="champ">Prénom<input name="prenom" required maxlength="80" autocomplete="given-name" value="${esc(P.prenom || '')}"></label>
        <label class="champ">Nom<input name="nom" required maxlength="80" autocomplete="family-name" value="${esc(P.nom || '')}"></label></div>
        <label class="champ">Téléphone <small>avec l'indicatif du pays</small><input name="telephone" required type="tel" inputmode="tel" maxlength="20" autocomplete="tel" value="${esc(P.telephone || '')}"></label>
        <label class="champ">Ville <small>facultatif</small><input name="ville" maxlength="80" autocomplete="address-level2" value="${esc(P.ville || '')}"></label>
        <p class="erreur" role="alert"></p><button class="btn petit" type="submit">Enregistrer</button></form>
      ${D.changerMotDePasse ? `<details class="carte"><summary><b>Changer mon mot de passe</b></summary>
        <form data-form="mon-mdp" class="pile" style="gap:8px;margin-top:8px" novalidate>
          <label class="champ">Mot de passe actuel<input name="ancien" type="password" required maxlength="72" autocomplete="current-password"></label>
          <label class="champ">Nouveau mot de passe <small>12 caractères, avec lettres et chiffres</small><input name="mdp" type="password" required minlength="12" maxlength="72" autocomplete="new-password"></label>
          <label class="champ">Encore une fois<input name="mdp2" type="password" required minlength="12" maxlength="72" autocomplete="new-password"></label>
          <p class="erreur" role="alert"></p><button class="btn contour petit" type="submit">Changer le mot de passe</button></form></details>` : ''}
      ${D.changerEmail ? `<details class="carte"><summary><b>Changer mon adresse e-mail</b></summary>
        <form data-form="mon-email" class="pile" style="gap:8px;margin-top:8px" novalidate>
          <span class="note">Adresse actuelle : ${esc(S.cpt.email || '')}. Un lien de confirmation est envoyé à la nouvelle adresse ; le changement se fait quand vous l'ouvrez.</span>
          <label class="champ">Nouvelle adresse<input name="email" type="email" required maxlength="120" autocomplete="email"></label>
          <label class="champ">Mot de passe actuel<input name="ancien" type="password" required maxlength="72" autocomplete="current-password"></label>
          <p class="erreur" role="alert"></p><button class="btn contour petit" type="submit">Changer l'adresse</button></form></details>` : ''}`;
  }
  // Profil : événements que ce compte gère (revue 2, n°20 et 21), avec son rôle, lien direct vers l'espace organisateur.
  const ROLES_LIB = { owner: 'Responsable', admin: 'Administrateur', scanner: 'Accueil des invités', lecteur: 'Lecteur' };
  function blocMesEvenementsGeres() {
    if (S.mesEvsOrg === undefined && D.mesEvenementsOrganisateur) {
      S.mesEvsOrg = null;
      D.mesEvenementsOrganisateur().then((l) => { S.mesEvsOrg = (l || []).filter((x) => x && x.slug); garderInvitationsEquipe(S.mesEvsOrg); }, () => { S.mesEvsOrg = []; }).then(() => { if (route() === 'profil') rendre(false); });
    }
    const l = S.mesEvsOrg || [];
    if (!l.length) return '';
    const auj = aujourdhui();
    const tri = l.slice().sort((a, b) => ((a.date_debut || '') < auj) - ((b.date_debut || '') < auj) || String(a.date_debut || '').localeCompare(String(b.date_debut || '')));
    return `<div class="carte pile" style="margin-top:12px;gap:6px"><b>Mes événements à gérer</b>
      ${tri.slice(0, 12).map((x) => `<a class="org-ligne" href="#event/${encodeURIComponent(x.slug)}/${x.role === 'scanner' ? 'pointage' : 'organisateur'}"><span><b>${esc(x.titre)}</b><span class="note"> · ${esc(x.organisation || '')}${x.date_debut ? ' · ' + esc(new Date(x.date_debut).toLocaleDateString('fr-FR')) : ''}</span></span><span class="note">${esc(ROLES_LIB[x.role] || x.role)} ›</span></a>`).join('')}</div>`;
  }
  V.parametres = () => `${entete('Paramètres', 'profil')}
    <div class="pad pile">
      ${S.profil ? `<a class="carte lien-carte" href="#compte"><span class="pile" style="gap:2px"><b>Modifier mon compte</b><span class="note">${esc(S.profil.prenom)} ${esc(S.profil.nom)} · ${esc(S.profil.telephone)}</span></span><span>Modifier</span></a>` : '<div class="grille2"><a class="btn j" href="#compte">Créer mon compte</a><a class="btn contour" href="#connexion">Se connecter</a></div>'}
      ${S.cpt ? blocMonCompte() : ''}
      ${S.cpt ? `<div class="carte pile" style="gap:8px"><b>Supprimer mon compte</b><span class="note">Connecté avec ${esc(S.cpt.email)}. Supprimer le compte efface votre profil ; vos inscriptions restent valables mais ne sont plus rattachées à un compte.</span>
        <button class="btn ${S.cptSuppr ? 'rouge' : 'contour'} petit" style="align-self:flex-start" type="button" data-action="compte-supprimer">${S.cptSuppr ? 'Confirmer : supprimer définitivement mon compte' : 'Supprimer mon compte'}</button></div>` : ''}
      <div class="carte pile" style="gap:8px"><b>Mes données</b>
        <span class="note">${S.cpt ? 'Vos inscriptions et vos billets suivent votre compte sur tous vos appareils. Une copie est aussi gardée sur ce téléphone.' : 'Vos inscriptions, billets et badges sont gardés sur ce téléphone. Créez un compte ou connectez-vous pour les retrouver sur vos autres appareils.'}</span>
        <button class="btn contour petit" style="align-self:flex-start" data-action="effacer-local">Effacer mes données de ce téléphone</button></div>
      ${piedInfo()}
      <a class="lien-equipe" href="#admin">Espace organisateurs</a>
    </div>`;


  // ---------------------------------------------------------------
  // Carte interactive
  // ---------------------------------------------------------------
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

  // ---------------------------------------------------------------
  // Fil d'actualité
  // ---------------------------------------------------------------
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

  // ---------------------------------------------------------------
  // Espace organisateurs
  // ---------------------------------------------------------------
  V.admin = () => {
    if (!S.staff) {
      return `${entete('Espace organisateurs', 'accueil')}
        <div class="pad">
          <form data-form="connexion" class="carte" novalidate>
            <b>Connexion de l'équipe</b>
            <label class="champ">Adresse e-mail<input name="email" type="email" required autocomplete="username"></label>
            <label class="champ">Mot de passe<input name="mdp" type="password" required autocomplete="current-password"></label>
            <p class="erreur" role="alert"></p>
            <button class="btn" type="submit">Se connecter</button>
            ${D.mode === 'demo' ? '<p class="note">Démonstration : n’importe quelle adresse, mot de passe <b>odyssee2027</b>.</p>' : ''}
          </form>
          ${lienOubliMdp()}
        </div>`;
    }
    return `${entete('Espace organisateurs', 'accueil', D.mode === 'demo' ? 'Mode démonstration' : 'Connecté')}
      <div class="onglets-adm" id="adm-onglets" role="group" aria-label="Rubriques">${ongletsAdm()}</div>
      <div class="pad pile" id="adm">${admContenu()}</div>
      <div class="pad" style="display:flex;gap:8px;flex-wrap:wrap;padding-top:0">
        <button class="btn contour petit" data-action="adm-charger">Actualiser</button>
        <button class="btn contour petit" data-action="deconnexion">Se déconnecter</button>
      </div>`;
  };

  // Console de l'équipe : tous les événements, quel que soit l'organisateur.
  const urlAppli = () => location.origin + location.pathname.replace(/index\.html$/, '');
  const lienOrganisateur = (e) => urlAppli() + '#event/' + encodeURIComponent(e.slug) + '/organisateur';
  // Équipe d'un événement (super-admin) : la personne reçoit un compte (e-mail + mot de passe saisis ici,
  // créé par la fonction serveur organisation-creer-acces) et un rôle dans l'organisation de l'événement.
  const ROLES_EQUIPE = [['owner', 'Responsable (tous les droits)'], ['admin', 'Administrateur'], ['scanner', 'Accueil des invités (scan)'], ['lecteur', 'Lecteur (consultation)']];
  function blocEquipe(e, A) {
    const q = A.equipe;
    const liste = !q ? '<p class="vide">Chargement…</p>' : q.erreur ? `<p class="erreur">${esc(q.erreur)}</p>`
      : (q.membres || []).length ? (q.membres || []).map((m) => `<div class="org-ligne"><span>${esc(m.email)} <em class="note">· ${esc((ROLES_EQUIPE.find((r) => r[0] === m.role) || [0, m.role])[1])}</em></span>
          ${A.equipeConf === m.user_id ? `<span style="display:flex;gap:6px;align-items:center"><button class="btn r petit" type="button" data-action="adm-equipe-retirer" data-id="${esc(e.id)}" data-user="${esc(m.user_id)}">Confirmer</button><button class="btn contour petit" type="button" data-action="adm-equipe-non">Non</button></span>`
            : `<button class="lien" type="button" data-action="adm-equipe-retirer-demande" data-user="${esc(m.user_id)}">Retirer</button>`}</div>`).join('')
      : '<p class="note" style="margin:0">Personne pour le moment.</p>';
    return `<div class="carte pile equipe-ev" style="gap:8px;background:#f7f8f7">
        <b>Équipe de ${esc(q && q.organisation ? q.organisation.nom : 'l\'organisation')}</b>
        ${liste}
        <form data-form="adm-equipe" data-id="${esc(e.id)}" class="pile" style="gap:8px" novalidate autocomplete="off">
          <label class="champ">Adresse e-mail<input name="email" type="email" required maxlength="254" autocomplete="off"></label>
          <label class="champ">Mot de passe <small>12 caractères, avec lettres et chiffres · facultatif si la personne a déjà un compte</small><input name="password" type="password" minlength="12" maxlength="72" autocomplete="new-password"></label>
          <label class="champ">Rôle<select name="role">${ROLES_EQUIPE.map(([k, t]) => `<option value="${k}"${k === 'admin' ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
          <p class="erreur" role="alert"></p>
          <button class="btn petit" type="submit">Ajouter à l'équipe</button>
          <span class="note">La personne se connecte ensuite avec cet e-mail et ce mot de passe (bouton « Copier le lien organisateur »). Les droits valent pour tous les événements de cette organisation. Un compte qui existe déjà garde son mot de passe.</span>
        </form>
        ${blocInvitation(e, A)}
      </div>`;
  }
  // Invitation par lien : la personne crée elle-même son compte et confirme son adresse.
  function blocInvitation(e, A) {
    const q = A.equipe || {}; const lien = A.invitLien && A.invitLien.id === e.id ? A.invitLien : null;
    const nomRole = (k) => (ROLES_EQUIPE.find((r) => r[0] === k) || [0, k])[1];
    const msg = lien ? `Bonjour, voici ton invitation à rejoindre l'équipe de « ${e.titre} » sur Odyssée Event-Connect (${nomRole(lien.role)}).\nCrée ton compte ici (lien personnel, valable 7 jours, à usage unique) : ${lien.url}` : '';
    return `<div class="pile" style="gap:8px;border-top:1px solid var(--ligne,#d7dcd9);padding-top:10px">
        <b>Ou inviter par lien</b>
        <span class="note" style="margin:0">La personne ouvre le lien, crée son compte (e-mail + mot de passe) et confirme son adresse par e-mail : son accès est alors activé.</span>
        ${lien ? `<div class="carte pile" style="gap:8px"><b>Lien d'invitation · ${esc(nomRole(lien.role))}</b>
            <input class="champ-lien" readonly value="${esc(lien.url)}" aria-label="Lien d'invitation" data-selectionner>
            <div class="grille2"><button class="btn petit" type="button" data-action="adm-lien-copier" data-lien="${esc(lien.url)}">Copier le lien</button>
              <a class="btn wa petit" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp</a></div>
            <a class="btn contour petit" href="mailto:?subject=${encodeURIComponent('Invitation : équipe « ' + e.titre + ' »')}&body=${encodeURIComponent(msg)}">Envoyer par e-mail</a>
            <span class="note">Ce lien ne sera plus affiché : copiez-le maintenant. Usage unique, valable 7 jours.</span></div>` : ''}
        <form data-form="adm-invitation" data-id="${esc(e.id)}" class="pile" style="gap:8px" novalidate autocomplete="off">
          <label class="champ">Rôle<select name="role">${ROLES_EQUIPE.map(([k, t]) => `<option value="${k}"${k === 'admin' ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
          <label class="champ">Réserver à l'adresse <small>facultatif : seule cette adresse pourra utiliser le lien</small><input name="email" type="email" maxlength="254" autocomplete="off"></label>
          <p class="erreur" role="alert"></p>
          <button class="btn contour petit" type="submit">Créer un lien d'invitation</button>
        </form>
        ${(q.invitations || []).length ? `<span class="note" style="margin:0"><b>Invitations en attente</b></span>${q.invitations.map((i) => `<div class="org-ligne"><span>${esc(nomRole(i.role))}${i.email ? ' · ' + esc(i.email) : ''} <em class="note">· expire le ${esc(new Date(i.expire_le).toLocaleDateString('fr-BE'))}</em></span>
            <button class="lien" type="button" data-action="adm-invitation-annuler" data-id="${esc(e.id)}" data-inv="${esc(i.id)}">Annuler</button></div>`).join('')}` : ''}
      </div>`;
  }
  async function chargerEquipe(id) {
    const A = S.adm; A.equipe = null; majAdm();
    try { A.equipe = await D.equipeEvenement(id); } catch (err) { A.equipe = { erreur: err.message || 'Chargement impossible' }; }
    if (A.equipeEv === id) majAdm();
  }
  function vueTousEvenements(A) {
    const orgs = {}; (A.orgs || []).forEach((o) => { orgs[o.id] = o.nom; });
    const ajd = aujourdhui();
    const evs = (A.evs || []).filter((e) => e.rubrique !== 'action')
      .sort((a, b) => { const pa = (a.date_fin || a.date_debut || '9999') < ajd, pb = (b.date_fin || b.date_debut || '9999') < ajd;
        return pa !== pb ? (pa ? 1 : -1) : String(a.date_debut || '9999').localeCompare(String(b.date_debut || '9999')) * (pa ? -1 : 1); });
    const somme = (l) => l.reduce((x, p) => x + (Number(p.personnes) || 1), 0);
    const aVerifier = (A.ins || []).filter((i) => i.statut === 'paiement_declare').length;
    const carte = (e) => {
      const fini = (e.date_fin || e.date_debut || '9999') < ajd;
      let chiffres;
      if (e.inscription === 'course20km') {
        const act = (A.ins || []).filter((i) => i.statut !== 'annule');
        chiffres = `<div class="stat"><b>${act.length}</b><span>inscrits</span></div><div class="stat"><b>${act.filter((i) => i.statut === 'paye').length}</b><span>payés</span></div>`;
      } else {
        const ps = (A.par || []).filter((p) => p.evenement_id === e.id && p.statut !== 'annule');
        // Même règle que pointage_resume (021) : un pass de groupe scanné fait entrer tout le groupe.
        const scannes = ps.filter((p) => p.arrivee_le);
        chiffres = `<div class="stat"><b>${somme(ps)}</b><span>inscrits (${ps.length} pass)</span></div><div class="stat"><b>${somme(scannes)}</b><span>entrés (${scannes.length} pass scanné${scannes.length > 1 ? 's' : ''})</span></div>`;
      }
      const msg = `Bonjour, voici ton espace organisateur pour « ${e.titre} » dans Odyssée Event-Connect : ${e.slug ? lienOrganisateur(e) : ''}\nConnecte-toi avec l'adresse e-mail que tu nous as donnée (mot de passe oublié ? le lien est sous le formulaire de connexion).`;
      return `<article class="carte pile adm-ev" style="gap:8px">
        <span style="display:flex;justify-content:space-between;gap:8px;align-items:baseline">
          <b style="font-size:17px">${esc(e.titre)}</b>
          <span class="org-badge ${e.publie ? 'present' : ''}">${fini ? 'Terminé' : e.publie ? 'Publié' : 'Brouillon'}</span>
        </span>
        <span class="note">${esc(orgs[e.organisation_id] || "L'Odyssée de l'environnement")}${quand(e) ? ' · ' + esc(quand(e)) : ''}${e.ville ? ' · ' + esc(e.ville) : ''}</span>
        <div class="stats">${chiffres}</div>
        ${e.inscription === 'course20km' && aVerifier ? `<button class="btn r petit" type="button" data-action="adm-onglet" data-k="verification">${aVerifier} paiement${aVerifier > 1 ? 's' : ''} à vérifier</button>` : ''}
        ${e.slug ? `<div class="grille2">
            <a class="btn petit" href="#event/${encodeURIComponent(e.slug)}/organisateur">Gérer</a>
            <a class="btn contour petit" href="#event/${encodeURIComponent(e.slug)}/pointage">Accueil des invités</a>
            <button class="btn contour petit" type="button" data-action="adm-lien-copier" data-lien="${esc(lienOrganisateur(e))}">Copier le lien organisateur</button>
            <a class="btn wa petit" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Envoyer sur WhatsApp</a>
          </div>
          <a class="lien-equipe" href="#event/${encodeURIComponent(e.slug)}">Voir la page publique</a>`
          : '<p class="note" style="margin:0">Pas encore d\'adresse d\'espace (slug) : cet événement n\'a pas de page ni d\'espace organisateur.</p>'}
        ${e.organisation_id ? `<button class="btn contour petit" type="button" data-action="adm-equipe" data-id="${esc(e.id)}" aria-expanded="${A.equipeEv === e.id}">${A.equipeEv === e.id ? 'Fermer l\'équipe' : 'Équipe : ajouter un organisateur'}</button>
          ${A.equipeEv === e.id ? blocEquipe(e, A) : ''}` : ''}
        ${e.inscription === 'course20km' ? '<button class="lien" type="button" data-action="adm-onglet" data-k="tableau">Outils du 10 KM (quota, paiements, dossards) ›</button>' : ''}
      </article>`;
    };
    return `<p class="note" style="margin:0 0 10px">Tous les événements, quel que soit l'organisateur. « Gérer » ouvre l'espace organisateur de l'événement (votre compte d'équipe y a tous les droits). Le lien organisateur est à envoyer à la personne qui organise : elle se connecte avec son propre compte.</p>
      <div class="pile">${evs.length ? evs.map(carte).join('') : '<p class="vide">Aucun événement.</p>'}</div>
      <p class="note" style="margin-top:10px">Créer ou modifier un événement : onglet <button class="lien" type="button" data-action="adm-onglet" data-k="evenements">Créer et modifier</button>.</p>`;
  }

  function ongletsAdm() {
    const aVerifier = (S.adm.ins || []).filter((i) => i.statut === 'paiement_declare').length;
    const tabs = [['tous', 'Tous les événements'], ['evenements', 'Créer et modifier'], ['participations', 'Participations'],
      ['tableau', '10 KM · tableau de bord'], ['verification', `10 KM · paiements à vérifier${aVerifier ? ` (${aVerifier})` : ''}`], ['inscriptions', '10 KM · inscriptions'], ['retrait', '10 KM · retrait dossards'], ['dons', 'Dons'], ['commandes', 'Boutique'], ['benevoles', 'Bénévoles'], ['candidatures', 'Ambassadeurs et demandes'], ['groupes', 'Groupes locaux'], ['contenus', 'Formations'], ['fil', 'Fil et photos'], ['carte', 'Carte et suivi'], ['annonces', 'Actualités'], ['resultats', 'Résultats'], ['fonds', 'Fonds']];
    return tabs.map(([k, t]) => `<button type="button" data-action="adm-onglet" data-k="${k}" aria-pressed="${S.adm.onglet === k}">${t}</button>`).join('');
  }

  function admContenu() {
    const A = S.adm;
    if (A.chargement) return '<p class="vide">Chargement…</p>';
    if (A.erreur) return `<div class="info r">${I.info}<span>${esc(A.erreur)}</span></div>`;
    if (A.onglet === 'tous') return vueTousEvenements(A);
    const ins = A.ins; const actifs = ins.filter((i) => i.statut !== 'annule');
    if (A.onglet === 'tableau') {
      const payes = ins.filter((i) => i.statut === 'paye');
      const par = (k) => `${payes.filter((i) => i.distance === k).length} / ${actifs.filter((i) => i.distance === k).length}`;
      const stat = (v, t) => `<div class="stat"><b>${v}</b><span>${t}</span></div>`;
      const enRetard = ins.filter((i) => i.statut === 'paiement_declare' && Date.now() - new Date(i.paiement_declare_at).getTime() > 24 * 3600e3).length;
      const alerteVerif = enRetard ? `<div class="info r" style="margin-bottom:12px">${I.info}<span><b>${enRetard} paiement${enRetard > 1 ? 's' : ''} déclaré${enRetard > 1 ? 's' : ''} depuis plus de 24 h</b> attend${enRetard > 1 ? 'ent' : ''} une vérification. <button class="lien" type="button" data-action="adm-onglet" data-k="verification">Les vérifier</button></span></div>` : '';
      const ei = (S.etat && S.etat.inscriptions) || null;
      const expirees = ins.filter(delaiDepasse).length;
      const reglages = ei ? `
        <form data-form="reglages" class="carte pile" novalidate style="gap:6px;margin-bottom:12px">
          <b>Ouverture des inscriptions</b>
          <span class="note">${ei.ouvertes ? '<b style="color:var(--vert)">Ouvertes</b>' : '<b style="color:var(--rouge)">Fermées</b>'} · ${(ei.quota - ei.restantes).toLocaleString('fr-FR')} places tenues sur ${ei.quota.toLocaleString('fr-FR')} · ${ei.restantes.toLocaleString('fr-FR')} restantes${expirees ? ` · ${expirees.toLocaleString('fr-FR')} inscription${expirees > 1 ? 's' : ''} non payée${expirees > 1 ? 's' : ''} hors délai (place libérée)` : ''}.</span>
          ${actifs.length > ei.quota ? `<div class="info r">${I.info}<span>Le quota est inférieur au nombre d'inscriptions déjà faites (${actifs.length.toLocaleString('fr-FR')}) : aucune nouvelle inscription ne passera, celles déjà faites sont conservées.</span></div>` : ''}
          <span class="radios" role="radiogroup" aria-label="Inscriptions">
            <label><input type="radio" name="ouvertes" value="oui" ${ei.ouvertes ? 'checked' : ''}> Ouvertes</label>
            <label><input type="radio" name="ouvertes" value="non" ${ei.ouvertes ? '' : 'checked'}> Fermées</label></span>
          <label class="champ">Quota de la vague (places, annulées non comptées)<input name="quota" type="number" min="0" max="100000" step="1" inputmode="numeric" required value="${esc(ei.quota)}"></label>
          <label class="champ">Délai pour payer (heures) <span class="note">au-delà, une inscription non payée libère sa place</span><input name="delai" type="number" min="1" max="720" step="1" inputmode="numeric" required value="${esc(ei.delai_paiement_heures || 48)}"></label>
          <label class="champ">Message affiché quand c'est fermé <span class="note">facultatif</span><textarea name="message" maxlength="300" rows="2" placeholder="Ex. : Inscriptions suspendues pour maintenance, reprise à 18 h.">${esc(ei.message || '')}</textarea></label>
          <p class="note">En cas d'incident (paiements anormaux, panne), fermer ici suspend aussitôt les nouvelles inscriptions ; celles déjà faites restent consultables et payables.</p>
          <p class="erreur" role="alert"></p>
          <button class="btn petit" type="submit">Enregistrer</button>
        </form>` : '';
      return `${alerteVerif}${reglages}
        <div class="stats">
          ${stat(actifs.length, 'inscriptions (hors annulées)')}
          ${stat(payes.length, 'validées, dossard attribué')}
          ${stat(ins.filter((i) => i.statut === 'paiement_declare').length, 'paiements à vérifier')}
          ${stat(ins.filter((i) => i.statut === 'en_attente').length, 'en attente de paiement')}
          ${stat(par('3'), '3 km : validées / total')}
          ${stat(par('5'), '5 km : validées / total')}
          ${stat(par('10'), '10 km : validées / total')}
          ${stat(payes.filter((i) => i.retire).length, 'dossards retirés')}
          ${stat(fcfa(payes.reduce((a, i) => a + i.montant, 0)), 'inscriptions encaissées')}
          ${stat(fcfa((S.etat && S.etat.fonds.collecte) || 0), 'Fonds de solidarité')}
          ${stat(A.ben.filter((b) => b.statut !== 'decline').length, 'bénévoles candidats')}
          ${stat(A.ben.filter((b) => b.statut === 'retenu').length, 'bénévoles retenus')}
          ${stat(A.evs.filter((e) => e.publie).length, 'événements et actions publiés')}
          ${stat(A.par.filter((p) => p.statut !== 'annule').reduce((s2, p) => s2 + p.personnes, 0), 'participants aux actions')}
          ${stat(A.cand.filter((c) => c.type === 'ambassadeur').length, 'candidatures ambassadeur')}
          ${stat(A.cand.filter((c) => c.statut === 'nouveau').length, 'demandes à traiter')}
          ${stat((A.pubs || []).filter((x) => x.statut === 'en_attente').length, 'photos à valider')}
        </div>
        <div class="carte pile"><b>Exporter</b>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn petit" data-action="csv" data-k="ins">Inscriptions (CSV)</button>
            <button class="btn petit" data-action="csv" data-k="dons">Dons (CSV)</button>
            <button class="btn petit" data-action="csv" data-k="cmd">Boutique (CSV)</button>
            <button class="btn petit" data-action="csv" data-k="ben">Bénévoles (CSV)</button>
          </div>
          <p class="note">Le fichier s'ouvre dans Excel ou Google Sheets.</p>
        </div>`;
    }
    if (A.onglet === 'verification') {
      return `
        <div class="info">${I.info}<span>Pour chaque paiement déclaré, retrouvez l'identifiant de transaction sur le relevé Mobile Money de l'association (MTN ou Orange) et vérifiez le montant. <b>Trouvé et juste</b> : Valider (le dossard est attribué). <b>Introuvable ou montant faux</b> : Refuser avec un motif ; le coureur le voit et peut déclarer le bon identifiant.</span></div>
        <div class="filtres">
          <input type="search" data-filtre="vq" placeholder="Identifiant de transaction, référence, téléphone" value="${esc(A.vq || '')}" aria-label="Rechercher un paiement">
          <select data-filtre="vop" aria-label="Opérateur"><option value="">MTN et Orange</option><option value="mtn" ${A.vop === 'mtn' ? 'selected' : ''}>MTN</option><option value="orange" ${A.vop === 'orange' ? 'selected' : ''}>Orange</option></select>
        </div>
        <div id="adm-liste" class="pile">${admVerification()}</div>`;
    }
    if (A.onglet === 'inscriptions') {
      return `
        <div class="filtres">
          <input type="search" data-filtre="q" placeholder="Nom, référence, téléphone, dossard" value="${esc(A.q)}" aria-label="Rechercher">
          <select data-filtre="statut" aria-label="Statut"><option value="">Tous les statuts</option>${['paiement_declare', 'en_attente', 'paye', 'annule'].map((s) => `<option value="${s}" ${A.statut === s ? 'selected' : ''}>${STATUT[s]}</option>`).join('')}</select>
          <select data-filtre="dist" aria-label="Distance"><option value="">Toutes distances</option>${C.distances.map((d) => `<option value="${d.id}" ${A.dist === d.id ? 'selected' : ''}>${d.km}</option>`).join('')}</select>
        </div>
        <div id="adm-liste" class="pile">${admListe()}</div>
        <div class="carte pile" style="gap:6px;margin-top:12px"><b>Après la course : effacer les coordonnées</b>
          <span class="note">Efface noms complets, téléphones, e-mails, contacts d'urgence, dates de naissance précises et identifiants de transaction. Garde, pour les résultats : prénom, initiale du nom, année de naissance, sexe, épreuve, catégorie, dossard et résultat ; pour la comptabilité : référence, statut, montants et dates. Irréversible. Possible seulement après le jour de la course ; à faire <b>au plus tard le ${esc(dateFr(dateLimiteEffacement()))}</b> (fait automatiquement ce jour-là si la planification est activée dans Supabase).</span>
          ${A.anonConfirm ? `<div class="info r">${I.info}<span>Confirmer l'effacement des coordonnées de toutes les inscriptions ? Cette action ne peut pas être annulée.</span></div>
          <div style="display:flex;gap:8px"><button class="btn petit" data-action="adm-anonymiser-ok">Oui, effacer</button><button class="btn contour petit" data-action="adm-anonymiser-non">Annuler</button></div>`
          : `<button class="btn contour petit" data-action="adm-anonymiser" ${new Date() <= new Date(C.evenement.depart) ? 'disabled' : ''}>Effacer les coordonnées…</button>`}</div>`;
    }
    if (A.onglet === 'retrait') {
      return `
        <div class="carte pile"><b>Retrait des dossards</b>
          <label class="champ">Référence, numéro de dossard ou téléphone<input type="search" data-filtre="retrait" value="${esc(A.r || '')}" inputmode="search" autocomplete="off"></label>
          <p class="note">Scannez le QR code affiché sur le téléphone du coureur, ou tapez sa référence, son numéro ou son téléphone.</p>
          <div id="scan-zone" class="pile">${boutonScan()}</div></div>
        <div id="adm-liste" class="pile">${admRetrait()}</div>`;
    }
    if (A.onglet === 'dons') {
      if (!A.dons.length) return '<p class="vide">Aucun don pour l’instant.</p>';
      return A.dons.slice(0, 300).map((d) => `
        <div class="carte ligne-adm">
          <div class="haut"><b>${fcfa(d.montant)}</b><span class="statut s-${esc(d.statut)}">${esc(STATUT[d.statut] || d.statut)}</span></div>
          <span class="meta">${esc(d.reference)} · ${esc(d.nom || 'Anonyme')} · ${esc(d.telephone)} · ${dateFr(d.created_at, true)}</span>
          ${d.transaction_id ? `<span class="meta">${d.operateur === 'orange' ? 'Orange Money' : 'MTN MoMo'} · transaction <b>${esc(d.transaction_id)}</b></span>` : ''}
          <div class="actions">${['en_attente', 'paiement_declare'].includes(d.statut) ? `<button class="btn petit" data-action="valider-don" data-id="${esc(d.id)}">Valider le don</button><button class="btn contour petit" data-action="annuler-don" data-id="${esc(d.id)}">Annuler</button>` : ''}</div>
        </div>`).join('');
    }
    if (A.onglet === 'commandes') {
      if (!A.cmd.length) return '<p class="vide">Aucune précommande pour l’instant.</p>';
      return A.cmd.slice(0, 300).map((c) => `
        <div class="carte ligne-adm">
          <div class="haut"><b>${esc(c.nom)}</b><span class="statut s-${esc(c.statut)}">${esc(STATUT[c.statut] || c.statut)}</span></div>
          <span class="meta">${esc(c.reference)} · ${esc(c.telephone)}${c.inscription_ref ? ` · inscription ${esc(c.inscription_ref)}` : ''} · ${dateFr(c.created_at, true)}</span>
          <span>${(c.articles || []).map((a) => `${esc(a.qte)} × ${esc(nomArticle(a.id))}${a.taille ? ` (${esc(a.taille)})` : ''}`).join(' · ')}</span>
          <label class="champ" style="max-width:240px">Statut<select data-action-change="statut-commande" data-id="${esc(c.id)}">${['nouvelle', 'confirmee', 'payee', 'livree', 'annulee'].map((s) => `<option value="${s}" ${c.statut === s ? 'selected' : ''}>${STATUT[s]}</option>`).join('')}</select></label>
        </div>`).join('');
    }


    if (A.onglet === 'evenements') {
      const edit = A.evEdit && (A.evEdit === 'nouveau' ? { rubrique: 'action', type: 'collecte', inscription: 'participation', publie: false } : A.evs.find((e) => e.id === A.evEdit));
      if (edit) {
        const opt = (liste, v) => liste.map(([k, t]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${t}</option>`).join('');
        return `<form data-form="evenement" data-id="${esc(edit.id || '')}" class="carte" novalidate>
          <b>${edit.id ? 'Modifier' : 'Créer'} un événement ou une action</b>
          <div class="grille2">
            <label class="champ">Rubrique<select name="rubrique">${opt([['evenement', 'Événement'], ['action', 'Action environnementale']], edit.rubrique)}</select></label>
            <label class="champ">Type<select name="type">${opt(Object.entries(TYPES).map(([k, [t]]) => [k, t]), edit.type)}</select></label>
          </div>
          <label class="champ">Titre<input name="titre" required maxlength="140" value="${esc(edit.titre || '')}"></label>
          <label class="champ">Résumé <small>une phrase</small><input name="resume" maxlength="300" value="${esc(edit.resume || '')}"></label>
          <label class="champ">Description<textarea name="description" rows="4" maxlength="5000">${esc(edit.description || '')}</textarea></label>
          <div class="grille2">
            <label class="champ">Date de début<input name="date_debut" type="date" value="${esc(edit.date_debut || '')}"></label>
            <label class="champ">Date de fin <small>facultatif</small><input name="date_fin" type="date" value="${esc(edit.date_fin || '')}"></label>
          </div>
          <label class="champ">Date en texte <small>remplace l'affichage, ex. « Date à confirmer »</small><input name="date_texte" maxlength="80" value="${esc(edit.date_texte || '')}"></label>
          <div class="grille2">
            <label class="champ">Lieu<input name="lieu" maxlength="140" value="${esc(edit.lieu || '')}"></label>
            <label class="champ">Ville<input name="ville" maxlength="80" value="${esc(edit.ville || '')}"></label>
          </div>
          <div class="grille2">
            <label class="champ">Inscription<select name="inscription">${opt([['participation', 'Dans l’appli'], ['externe', 'Lien externe'], ['aucune', 'Pas d’inscription'], ['course20km', 'Course 10 KM']], edit.inscription)}</select></label>
            <label class="champ">Places <small>vide = illimité</small><input name="places" type="number" min="1" value="${esc(edit.places || '')}"></label>
          </div>
          <label class="champ">Lien externe <small>https://…</small><input name="lien" type="url" maxlength="300" value="${esc(edit.lien || '')}"></label>
          <label class="champ">Photo <small>adresse d'une image en ligne (https://…)</small><input name="image" type="url" maxlength="500" value="${esc(edit.image || '')}"></label>
          <div class="grille2"><label class="champ">Latitude <small>pour la carte</small><input name="lat" inputmode="decimal" value="${esc(edit.lat == null ? '' : edit.lat)}" placeholder="3.8667"></label>
          <label class="champ">Longitude<input name="lng" inputmode="decimal" value="${esc(edit.lng == null ? '' : edit.lng)}" placeholder="11.5167"></label></div>
          <fieldset class="carte pile" style="margin:0;gap:10px"><legend style="font-weight:800;font-size:14px;padding:0 4px">Bilan, après l'action</legend>
            <div class="grille2">
              <label class="champ">Déchets collectés (kg)<input name="dechets_kg" type="number" min="0" step="0.1" value="${esc(edit.dechets_kg || '')}"></label>
              <label class="champ">Arbres plantés<input name="arbres" type="number" min="0" value="${esc(edit.arbres || '')}"></label>
            </div>
            <label class="champ">Déchets recyclés (kg)<input name="recycles_kg" type="number" min="0" step="0.1" value="${esc(edit.recycles_kg || '')}"></label>
            <label class="champ">Personnes sensibilisées<input name="sensibilises" type="number" min="0" value="${esc(edit.sensibilises || '')}"></label>
            <label class="champ">Compte rendu<textarea name="bilan" rows="3" maxlength="2000">${esc(edit.bilan || '')}</textarea></label>
          </fieldset>
          <label class="case"><input type="checkbox" name="publie" ${edit.publie ? 'checked' : ''}> <span>Publier dans l'appli</span></label>
          <p class="erreur" role="alert"></p>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn petit" type="submit">Enregistrer</button><button class="btn contour petit" type="button" data-action="ev-annuler">Annuler</button></div>
        </form>`;
      }
      const nb = (id) => A.par.filter((p) => p.evenement_id === id && p.statut !== 'annule').reduce((s2, p) => s2 + p.personnes, 0);
      return `<button class="btn" data-action="ev-nouveau">Créer un événement ou une action</button>` + (A.evs.length ? A.evs.map((e) => `
        <div class="carte ligne-adm">
          <div class="haut"><b>${esc(e.titre)}</b><span class="statut ${e.publie ? 's-paye' : 's-nouvelle'}">${e.publie ? 'Publié' : 'Brouillon'}</span></div>
          <span class="meta">${e.rubrique === 'action' ? 'Action' : 'Événement'} · ${esc((TYPES[e.type] || TYPES.autre)[0])} · ${esc(quand(e))}${e.ville ? ' · ' + esc(e.ville) : ''}</span>
          <span class="meta">${nb(e.id)} inscrit(s)${e.places ? ' sur ' + esc(e.places) : ''}${e.dechets_kg > 0 || e.arbres > 0 || e.sensibilises > 0 ? ' · bilan saisi' : ''}</span>
          <div class="actions"><button class="btn petit" data-action="ev-modifier" data-id="${esc(e.id)}">Modifier</button><button class="btn contour petit" data-action="ev-participants" data-id="${esc(e.id)}">Participants</button><button class="btn contour petit" data-action="ev-supprimer" data-id="${esc(e.id)}">Supprimer</button></div>
        </div>`).join('') : '<p class="vide">Aucun événement.</p>');
    }
    if (A.onglet === 'participations') {
      const l = A.par.filter((p) => !A.parEv || p.evenement_id === A.parEv);
      const titre = (id) => { const e = A.evs.find((x) => x.id === id); return e ? e.titre : '—'; };
      return `<div class="filtres"><select data-filtre="parEv" aria-label="Événement"><option value="">Tous les événements</option>${A.evs.map((e) => `<option value="${esc(e.id)}" ${A.parEv === e.id ? 'selected' : ''}>${esc(e.titre)}</option>`).join('')}</select>
        <button class="btn petit" data-action="csv" data-k="par">Exporter (CSV)</button></div>
        <p class="note">${l.filter((p) => p.statut !== 'annule').reduce((s2, p) => s2 + p.personnes, 0)} personne(s) inscrite(s) · ${l.filter((p) => p.statut === 'present').reduce((s2, p) => s2 + p.personnes, 0)} présente(s)</p>
        <div id="adm-liste" class="pile">${l.length ? l.slice(0, 300).map((p) => `
        <div class="carte ligne-adm">
          <div class="haut"><b>${esc(p.prenom)} ${esc(p.nom)}${p.personnes > 1 ? ` + ${p.personnes - 1}` : ''}</b><span class="statut s-par-${esc(p.statut)}">${esc(STATUT_PAR[p.statut])}</span></div>
          <span class="meta">${esc(p.reference)} · ${esc(titre(p.evenement_id))} · ${esc(p.telephone)}${p.email ? ' · ' + esc(p.email) : ''}</span>
          ${p.message ? `<span class="meta">« ${esc(p.message)} »</span>` : ''}
          <label class="champ" style="max-width:240px">Présence<select data-action-change="statut-participation" data-id="${esc(p.id)}">${Object.entries(STATUT_PAR).map(([k, t]) => `<option value="${k}" ${p.statut === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        </div>`).join('') : '<p class="vide">Aucune participation.</p>'}</div>`;
    }
    if (A.onglet === 'candidatures') {
      const l = A.cand.filter((c) => !A.candType || c.type === A.candType);
      const LIB = { ambassadeur: 'Ambassadeur', projet: 'Projet', partenaire: 'Partenaire' };
      return `<div class="filtres"><select data-filtre="candType" aria-label="Type"><option value="">Toutes les demandes</option>${Object.entries(LIB).map(([k, t]) => `<option value="${k}" ${A.candType === k ? 'selected' : ''}>${t}s</option>`).join('')}</select>
        <button class="btn petit" data-action="csv" data-k="cand">Exporter (CSV)</button></div>
        <div id="adm-liste" class="pile">${l.length ? l.slice(0, 300).map((c) => `
        <div class="carte ligne-adm">
          <div class="haut"><b>${esc(c.organisation || [c.prenom, c.nom].filter(Boolean).join(' '))}</b><span class="statut s-cand-${esc(c.statut)}">${esc(STATUT_CAND[c.statut])}</span></div>
          <span class="meta">${LIB[c.type]} · ${esc(c.reference)} · ${esc(c.telephone)}${c.email ? ' · ' + esc(c.email) : ''}${c.ville ? ' · ' + esc(c.ville) : ''} · ${dateFr(c.created_at, true)}</span>
          ${c.titre ? `<b>${esc(c.titre)}</b>` : ''}<span style="white-space:pre-line">${esc(c.message)}</span>
          <label class="champ" style="max-width:240px">Suivi<select data-action-change="statut-candidature" data-id="${esc(c.id)}">${Object.entries(STATUT_CAND).map(([k, t]) => `<option value="${k}" ${c.statut === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        </div>`).join('') : '<p class="vide">Aucune demande.</p>'}</div>`;
    }
    if (A.onglet === 'groupes') {
      const g = A.grEdit && (A.grEdit === 'nouveau' ? { publie: true } : A.grs.find((x) => x.id === A.grEdit));
      return `${g ? `<form data-form="groupe" data-id="${esc(g.id || '')}" class="carte" novalidate><b>${g.id ? 'Modifier' : 'Créer'} un groupe local</b>
          <div class="grille2"><label class="champ">Nom<input name="nom" required maxlength="100" value="${esc(g.nom || '')}"></label><label class="champ">Ville<input name="ville" required maxlength="80" value="${esc(g.ville || '')}"></label></div>
          <label class="champ">Description<input name="description" maxlength="500" value="${esc(g.description || '')}"></label>
          <label class="champ">Lien pour rejoindre <small>groupe WhatsApp, Telegram… (https://)</small><input name="lien" type="url" maxlength="300" value="${esc(g.lien || '')}"></label>
          <label class="case"><input type="checkbox" name="publie" ${g.publie !== false ? 'checked' : ''}> <span>Afficher dans l'appli</span></label>
          <p class="erreur" role="alert"></p>
          <div style="display:flex;gap:8px"><button class="btn petit" type="submit">Enregistrer</button><button class="btn contour petit" type="button" data-action="gr-annuler">Annuler</button></div></form>`
        : '<button class="btn" data-action="gr-nouveau">Créer un groupe local</button>'}
        ${A.grs.map((x) => `<div class="carte ligne-adm"><div class="haut"><b>${esc(x.nom)}</b><span class="meta">${esc(x.ville)}</span></div>${x.lien ? `<span class="meta">${esc(x.lien)}</span>` : ''}
          <div class="actions"><button class="btn petit" data-action="gr-modifier" data-id="${esc(x.id)}">Modifier</button><button class="btn contour petit" data-action="gr-supprimer" data-id="${esc(x.id)}">Supprimer</button></div></div>`).join('')}`;
    }
    if (A.onglet === 'contenus') {
      const c = A.ctEdit && (A.ctEdit === 'nouveau' ? { type: 'guide', publie: false } : A.cts.find((x) => x.id === A.ctEdit));
      if (c) {
        return `<form data-form="contenu" data-id="${esc(c.id || '')}" class="carte" novalidate><b>${c.id ? 'Modifier' : 'Créer'} un contenu</b>
          <div class="grille2"><label class="champ">Type<select name="type">${[['guide', 'Guide'], ['video', 'Vidéo'], ['quiz', 'Quiz']].map(([k, t]) => `<option value="${k}" ${c.type === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <label class="champ">Thème<input name="theme" maxlength="60" value="${esc(c.theme || '')}" placeholder="Déchets, climat, eau…"></label></div>
          <label class="champ">Titre<input name="titre" required maxlength="140" value="${esc(c.titre || '')}"></label>
          <label class="champ">Résumé<input name="resume" maxlength="300" value="${esc(c.resume || '')}"></label>
          <label class="champ">Texte <small>guide ou présentation de la vidéo</small><textarea name="corps" rows="6" maxlength="20000">${esc(c.corps || '')}</textarea></label>
          <label class="champ">Lien <small>vidéo YouTube, document… (https://)</small><input name="lien" type="url" maxlength="300" value="${esc(c.lien || '')}"></label>
          <label class="champ">Questions du quiz <small>« ? » question, « - » mauvaise réponse, « * » bonne réponse, « > » explication</small>
            <textarea name="quiz" rows="9" placeholder="? Que faire des épluchures ?&#10;- Les brûler&#10;* Les composter&#10;> Le compost devient un engrais naturel.">${esc(c.quiz ? quizTexte(c.quiz) : '')}</textarea></label>
          <label class="case"><input type="checkbox" name="publie" ${c.publie ? 'checked' : ''}> <span>Publier dans l'appli</span></label>
          <p class="erreur" role="alert"></p>
          <div style="display:flex;gap:8px"><button class="btn petit" type="submit">Enregistrer</button><button class="btn contour petit" type="button" data-action="ct-annuler">Annuler</button></div></form>`;
      }
      return `<button class="btn" data-action="ct-nouveau">Créer un guide, une vidéo ou un quiz</button>` + A.cts.map((x) => `<div class="carte ligne-adm"><div class="haut"><b>${esc(x.titre)}</b><span class="statut ${x.publie ? 's-paye' : 's-nouvelle'}">${x.publie ? 'Publié' : 'Brouillon'}</span></div>
        <span class="meta">${({ guide: 'Guide', video: 'Vidéo', quiz: 'Quiz' })[x.type]}${x.theme ? ' · ' + esc(x.theme) : ''}${x.quiz ? ` · ${x.quiz.length} question(s)` : ''}</span>
        <div class="actions"><button class="btn petit" data-action="ct-modifier" data-id="${esc(x.id)}">Modifier</button><button class="btn contour petit" data-action="ct-supprimer" data-id="${esc(x.id)}">Supprimer</button></div></div>`).join('');
    }

    if (A.onglet === 'fil') {
      const l = A.pubs || [];
      const bouton = '<a class="btn petit" href="#publier" style="align-self:flex-start;margin-bottom:8px">Publier une photo</a>';
      if (!l.length) return bouton + '<p class="vide">Aucune publication pour l’instant.</p>';
      const LIB = { en_attente: 'À valider', publie: 'Publiée', masque: 'Masquée' };
      return bouton + `<p class="note">Avant de publier : pas d'enfant reconnaissable sans l'accord de ses parents, personnes d'accord pour être prises en photo, contenu conforme à la charte.</p>` + l.map((x) => `
        <div class="carte ligne-adm">
          <div class="haut"><b>${esc(x.auteur)}${x.ville ? ' · ' + esc(x.ville) : ''}</b><span class="statut ${x.statut === 'publie' ? 's-paye' : x.statut === 'masque' ? 's-annule' : 's-en_attente'}">${LIB[x.statut]}</span></div>
          <img src="${esc(D.urlPhoto(x.photo))}" alt="" style="width:100%;max-height:260px;object-fit:cover;border-radius:12px">
          <span class="meta">${esc(LIB_CAT[x.categorie] || x.categorie)} · ${dateFr(x.created_at, true)}${x.lieu ? ' · ' + esc(x.lieu) : ''}${x.signalements ? ` · <b style="color:var(--rouge)">${esc(x.signalements)} signalement(s)</b>` : ''}</span>
          ${x.texte ? `<span>${esc(x.texte)}</span>` : ''}
          <div class="actions">${x.statut !== 'publie' ? `<button class="btn petit" data-action="moderer" data-id="${esc(x.id)}" data-v="publie">Publier</button>` : ''}${x.statut !== 'masque' ? `<button class="btn contour petit" data-action="moderer" data-id="${esc(x.id)}" data-v="masque">Masquer</button>` : ''}</div>
          ${(x.commentaires || []).length ? `<div class="pile" style="gap:4px;border-top:1px solid var(--ligne);padding-top:8px">${x.commentaires.map((c) => `<span class="meta" style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span><b>${esc(c.auteur)}</b> ${esc(c.texte)}${c.statut === 'masque' ? ' (masqué)' : ''}</span>${c.statut !== 'masque' ? `<button class="btn contour petit" data-action="masquer-com" data-id="${esc(c.id)}">Masquer</button>` : ''}</span>`).join('')}</div>` : ''}
        </div>`).join('');
    }
    if (A.onglet === 'carte') {
      const actif = A.suivi && A.suivi.actif;
      const pt = A.ptEdit && (A.ptEdit === 'nouveau' ? { type: 'collecte', publie: true } : (A.pts || []).find((x) => x.id === A.ptEdit));
      return `<div class="carte pile" style="gap:8px"><b>Suivi des coureurs en direct</b>
          <span class="note">${actif ? 'Ouvert : les coureurs qui l’acceptent partagent leur position.' : 'Fermé. Ouvrez-le le matin de la course : il se ferme tout seul après 8 heures, et les positions sont effacées à la fermeture.'}</span>
          <button class="btn ${actif ? 'contour' : ''} petit" style="align-self:flex-start" data-action="suivi" data-v="${actif ? 0 : 1}">${actif ? 'Fermer le suivi' : 'Ouvrir le suivi pour 8 heures'}</button></div>
        ${pt ? `<form data-form="point" data-id="${esc(pt.id || '')}" class="carte" novalidate><b>${pt.id ? 'Modifier' : 'Ajouter'} un point de collecte</b>
            <label class="champ">Nom<input name="nom" required maxlength="120" value="${esc(pt.nom || '')}"></label>
            <div class="grille2"><label class="champ">Type<select name="type">${Object.entries(TYPES_POINT).map(([k, t]) => `<option value="${k}" ${pt.type === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
            <label class="champ">Horaires<input name="horaires" maxlength="200" value="${esc(pt.horaires || '')}"></label></div>
            <label class="champ">Adresse<input name="adresse" maxlength="200" value="${esc(pt.adresse || '')}"></label>
            <div class="grille2"><label class="champ">Latitude<input name="lat" required inputmode="decimal" value="${esc(pt.lat == null ? '' : pt.lat)}" placeholder="3.8667"></label>
            <label class="champ">Longitude<input name="lng" required inputmode="decimal" value="${esc(pt.lng == null ? '' : pt.lng)}" placeholder="11.5167"></label></div>
            <button type="button" class="btn clair petit" data-action="ma-position">${I.lieu} Utiliser ma position actuelle</button>
            <p class="note" style="margin:0">Ou sur openstreetmap.org : clic droit sur le lieu, « Afficher l'adresse », puis copiez les deux nombres.</p>
            <label class="case"><input type="checkbox" name="publie" ${pt.publie !== false ? 'checked' : ''}> <span>Afficher sur la carte</span></label>
            <p class="erreur" role="alert"></p>
            <div style="display:flex;gap:8px"><button class="btn petit" type="submit">Enregistrer</button><button class="btn contour petit" type="button" data-action="pt-annuler">Annuler</button></div></form>`
          : '<button class="btn" data-action="pt-nouveau">Ajouter un point de collecte</button>'}
        ${(A.pts || []).map((x) => `<div class="carte ligne-adm"><div class="haut"><b>${esc(x.nom)}</b><span class="meta">${esc(TYPES_POINT[x.type] || x.type)}</span></div>
          <span class="meta">${esc([x.adresse, x.horaires].filter(Boolean).join(' · '))} · ${esc(Number(x.lat).toFixed(5))}, ${esc(Number(x.lng).toFixed(5))}</span>
          <div class="actions"><button class="btn petit" data-action="pt-modifier" data-id="${esc(x.id)}">Modifier</button><button class="btn contour petit" data-action="pt-supprimer" data-id="${esc(x.id)}">Supprimer</button></div></div>`).join('')}
        <p class="note">Pour placer un événement ou une action sur la carte, renseignez sa latitude et sa longitude dans « Événements et actions ».</p>`;
    }
    if (A.onglet === 'benevoles') {
      if (!A.ben.length) return '<p class="vide">Aucune candidature pour l’instant.</p>';
      const lib = Object.fromEntries(MISSIONS.map(([id, t]) => [id, t]));
      const parMission = MISSIONS.map(([id, t]) => `${t} : ${A.ben.filter((b) => b.statut !== 'decline' && (b.missions || []).includes(id)).length}`).join(' · ');
      return `<p class="note">${parMission}</p>` + A.ben.slice(0, 300).map((b) => `
        <div class="carte ligne-adm">
          <div class="haut"><b>${esc(b.prenom)} ${esc(b.nom)}</b><span class="statut s-ben-${esc(b.statut)}">${esc(STATUT_BEN[b.statut] || b.statut)}</span></div>
          <span class="meta">${esc(b.reference)} · ${esc(b.telephone)}${b.email ? ' · ' + esc(b.email) : ''}${b.ville ? ' · ' + esc(b.ville) : ''}${b.taille_tshirt ? ' · t-shirt ' + esc(b.taille_tshirt) : ''}</span>
          <span>${(b.missions || []).map((m) => esc(lib[m] || m)).join(' · ')}</span>
          ${b.disponibilites ? `<span class="meta">${esc(b.disponibilites)}</span>` : ''}
          <label class="champ" style="max-width:240px">Statut<select data-action-change="statut-benevole" data-id="${esc(b.id)}">${Object.entries(STATUT_BEN).map(([k, t]) => `<option value="${k}" ${b.statut === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        </div>`).join('');
    }
    if (A.onglet === 'annonces') {
      return `
        <form data-form="annonce" class="carte" novalidate>
          <b>Publier une actualité</b>
          <label class="champ">Titre<input name="titre" required maxlength="120"></label>
          <label class="champ">Texte<textarea name="texte" required maxlength="2000" rows="5"></textarea></label>
          <p class="erreur" role="alert"></p>
          <button class="btn" type="submit">Publier</button>
          <p class="note">L'actualité apparaît tout de suite sur l'accueil de l'appli.</p>
        </form>
        ${A.ann.length ? A.ann.map((a) => `<div class="carte ligne-adm"><div class="haut"><b>${esc(a.titre)}</b><span class="meta">${dateFr(a.created_at, true)}</span></div><span style="white-space:pre-line">${esc(a.texte)}</span><div class="actions"><button class="btn contour petit" data-action="supprimer-annonce" data-id="${esc(a.id)}">Supprimer</button></div></div>`).join('') : '<p class="vide">Aucune actualité publiée.</p>'}`;
    }
    if (A.onglet === 'resultats') {
      const n = (S.etat && S.etat.resultats) || 0;
      return `
        <div class="info">${I.info}<span>${n ? `${n} temps publiés. Ils sont visibles dans l'écran « Résultats ».` : 'Aucun résultat publié.'}</span></div>
        <form data-form="import-resultats" class="carte" novalidate>
          <b>Importer les temps</b>
          <p class="note">Collez une ligne par coureur : numéro de dossard puis temps (h:mm:ss ou mm:ss), séparés par un point-virgule, une virgule, une tabulation ou une espace. Vous pouvez copier deux colonnes depuis Excel. Un dossard déjà importé est mis à jour.</p>
          <label class="champ">Dossards et temps<textarea name="lignes" rows="8" placeholder="1;1:05:42&#10;2;1:07:10&#10;5001;42:18"></textarea></label>
          <label class="champ">Ou un fichier CSV<input name="fichier" type="file" accept=".csv,.txt,text/csv,text/plain"></label>
          <p class="erreur" role="alert"></p>
          <button class="btn" type="submit">Importer</button>
        </form>
        ${n ? '<button class="btn contour petit" data-action="vider-resultats">Effacer tous les résultats</button>' : ''}`;
    }
    if (A.onglet === 'fonds') {
      const f = (S.etat && S.etat.fonds) || { collecte: 0, donateurs: 0, objectif: C.fonds.objectif };
      return `
        <form data-form="fonds" class="carte" novalidate>
          <b>Ajuster le Fonds</b>
          <p class="note">Les dons et les dons ajoutés aux inscriptions s'ajoutent tout seuls à la validation. Ce formulaire sert aux versements reçus autrement (espèces, virement d'un sponsor).</p>
          <label class="champ">Montant collecté (FCFA)<input name="collecte" type="number" min="0" step="1" required value="${esc(f.collecte)}"></label>
          <label class="champ">Nombre de donateurs<input name="donateurs" type="number" min="0" step="1" required value="${esc(f.donateurs)}"></label>
          <p class="erreur" role="alert"></p>
          <button class="btn" type="submit">Enregistrer</button>
        </form>`;
    }
    return '';
  }

  function carteInscription(i, retrait) {
    const d = distance(i.distance);
    const actions = [];
    if (['en_attente', 'paiement_declare'].includes(i.statut)) actions.push(`<button class="btn petit" data-action="valider" data-id="${esc(i.id)}">Valider le paiement</button>`, `<button class="btn contour petit" data-action="annuler" data-id="${esc(i.id)}">Annuler</button>`);
    if (i.statut === 'paye') actions.push(i.retire ? `<button class="btn contour petit" data-action="retrait" data-id="${esc(i.id)}" data-v="0">Annuler le retrait</button>` : `<button class="btn ${retrait ? 'j' : ''} petit" data-action="retrait" data-id="${esc(i.id)}" data-v="1">Remettre le dossard</button>`);
    return `
      <div class="carte ligne-adm">
        <div class="haut"><b>${esc(i.prenom)} ${esc(i.nom)}</b><span class="statut s-${esc(i.statut)}">${esc(STATUT[i.statut] || i.statut)}${delaiDepasse(i) ? ' · délai dépassé' : ''}</span></div>
        ${i.dossard ? `<span style="font-size:${retrait ? 40 : 20}px;font-weight:800;line-height:1.1">Dossard ${esc(i.dossard)}${i.retire ? ' · retiré' : ''}</span>` : ''}
        <span class="meta">${esc(i.reference)} · ${esc(d.km)} · ${CAT[i.categorie] || ''} · ${fcfa(i.montant)}${i.don ? ` + don ${fcfa(i.don)}` : ''}</span>
        <span class="meta">${esc(i.telephone)} · ${i.sexe === 'F' ? 'Femme' : 'Homme'} · né(e) le ${dateFr(i.date_naissance)} · urgence : ${esc(i.urgence_nom)} ${esc(i.urgence_tel)}</span>
        ${i.transaction_id ? `<span class="meta">${i.operateur === 'orange' ? 'Orange Money' : 'MTN MoMo'} · transaction <b>${esc(i.transaction_id)}</b></span>` : ''}
        ${i.categorie === 'etudiant' && retrait ? `<div class="info j">${I.info}<span>Vérifier la carte d'étudiant.</span></div>` : ''}
        <div class="actions">${actions.join('')}</div>
      </div>`;
  }

  function admListe() {
    const A = S.adm; const q = A.q.trim().toLowerCase(); const qn = window.ODC_DATA.chiffres(q);
    const res = A.ins.filter((i) => (!A.statut || i.statut === A.statut) && (!A.dist || i.distance === A.dist) && (!q ||
      `${i.nom} ${i.prenom} ${i.reference}`.toLowerCase().includes(q) || (qn && (window.ODC_DATA.chiffres(i.telephone).includes(qn) || String(i.dossard || '') === qn))));
    if (!res.length) return `<p class="vide">${A.ins.length ? 'Aucun résultat.' : 'Aucune inscription pour l’instant.'}</p>`;
    return `<p class="note">${res.length} résultat${res.length > 1 ? 's' : ''}${res.length > 200 ? ' · 200 premiers affichés' : ''}</p>` + res.slice(0, 200).map((i) => carteInscription(i)).join('');
  }

  // Paiements déclarés, du plus ancien au plus récent (les plus urgents d'abord)
  function admVerification() {
    const A = S.adm; const q = String(A.vq || '').trim().toLowerCase(); const qn = window.ODC_DATA.chiffres(q);
    const tous = A.ins.filter((i) => i.statut === 'paiement_declare');
    const res = tous.filter((i) => (!A.vop || i.operateur === A.vop) && (!q || String(i.transaction_id || '').toLowerCase().includes(q)
        || String(i.reference || '').toLowerCase().includes(q) || (qn.length >= 6 && window.ODC_DATA.chiffres(i.telephone).includes(qn))))
      .sort((a, b) => String(a.paiement_declare_at || '').localeCompare(String(b.paiement_declare_at || '')));
    if (!tous.length) return '<p class="vide">Aucun paiement à vérifier. Tout est à jour.</p>';
    if (!res.length) return '<p class="vide">Aucun paiement ne correspond.</p>';
    const vieux = tous.filter((i) => Date.now() - new Date(i.paiement_declare_at).getTime() > 24 * 3600e3).length;
    return `<p class="note">${res.length} paiement${res.length > 1 ? 's' : ''} à vérifier${vieux ? ` · <b style="color:var(--rouge)">${vieux} en attente depuis plus de 24 h</b>` : ''}</p>`
      + res.slice(0, 200).map((i) => {
        const d = distance(i.distance); const age = Date.now() - new Date(i.paiement_declare_at).getTime();
        const ageTxt = age < 3600e3 ? `il y a ${Math.max(1, Math.round(age / 60000))} min` : age < 48 * 3600e3 ? `il y a ${Math.round(age / 3600e3)} h` : `il y a ${Math.round(age / 86400e3)} jours`;
        const refus = A.refus === i.id;
        return `
        <div class="carte ligne-adm">
          <div class="haut"><b>${esc(i.prenom)} ${esc(i.nom)}</b><span class="statut s-paiement_declare"${age > 24 * 3600e3 ? ' style="background:#fde2e1;color:var(--rouge)"' : ''}>${ageTxt}</span></div>
          <span><b style="font-size:17px">${fcfa((i.montant || 0) + (i.don || 0))}</b> · ${esc(i.operateur === 'orange' ? 'Orange Money' : 'MTN MoMo')} · transaction <span class="ref">${esc(i.transaction_id || '')}</span></span>
          <span class="note">Réf. ${esc(i.reference)} · ${esc(d ? d.km : i.distance)} · ${esc(i.telephone || '')}${i.refus_nombre ? ` · déjà refusé ${i.refus_nombre} fois` : ''}</span>
          ${refus ? `
          <form data-form="refus" data-id="${esc(i.id)}" class="pile" style="gap:6px" novalidate>
            <label class="champ">Motif (le coureur le verra)
              <select name="motif">
                <option>Identifiant de transaction introuvable sur notre relevé</option>
                <option>Montant reçu différent du montant à payer</option>
                <option>Paiement reçu sur un autre numéro que celui de l'association</option>
                <option value="autre">Autre motif…</option>
              </select></label>
            <label class="champ">Autre motif <span class="note">si « Autre motif »</span><input name="autre" maxlength="200"></label>
            <p class="erreur" role="alert"></p>
            <div style="display:flex;gap:8px"><button class="btn petit" type="submit">Confirmer le refus</button><button class="btn contour petit" type="button" data-action="refus-non">Annuler</button></div>
          </form>` : `
          <div class="actions"><button class="btn petit" data-action="valider" data-id="${esc(i.id)}">Valider le paiement</button><button class="btn contour petit" data-action="refus" data-id="${esc(i.id)}">Refuser…</button></div>`}
        </div>`;
      }).join('');
  }

  function admRetrait() {
    const q = String(S.adm.r || '').trim(); if (!q) return '';
    const up = q.toUpperCase(); const qn = window.ODC_DATA.chiffres(q);
    const res = S.adm.ins.filter((i) => i.reference === up || (qn && (String(i.dossard || '') === qn || (qn.length >= 8 && window.ODC_DATA.chiffres(i.telephone).endsWith(qn.slice(-9))))));
    if (!res.length) return '<p class="vide">Aucun coureur trouvé.</p>';
    return res.slice(0, 10).map((i) => carteInscription(i, true)).join('');
  }

  async function admCharger() {
    S.adm.chargement = true; S.adm.erreur = null; majAdm();
    try {
      const [ins, dons, cmd, ben, ann, evs, par, cand, grs, cts] = await Promise.all([D.inscriptions(), D.dons(), D.commandes(), D.benevoles(), D.annonces(),
        D.evenementsAdmin(), D.participations(), D.candidatures(), D.groupesAdmin(), D.contenusAdmin()]);
      const [pubs, pts, suivi] = await Promise.all([D.publicationsAdmin(), D.pointsAdmin(), D.suiviEtat()]);
      Object.assign(S.adm, { ins, dons, cmd, ben, ann, evs, par, cand, grs, cts, pubs, pts, suivi });
      try { S.adm.orgs = D.organisationsAdmin ? await D.organisationsAdmin() : []; } catch (e) { S.adm.orgs = []; }
      S.etat = await D.etatPublic(); S.annonces = ann;
    } catch (e) { S.adm.erreur = e.message; }
    S.adm.chargement = false; majAdm();
  }
  function majAdm() {
    const el = document.getElementById('adm'); if (el) el.innerHTML = admContenu(); else if (route() === 'admin') rendre(false);
    const o = document.getElementById('adm-onglets'); if (o) o.innerHTML = ongletsAdm();
  }


  // Quiz : format texte de l'espace organisateurs
  function lireQuiz(t) {
    const qs = []; let cur = null;
    for (const brut of String(t || '').split(/\r?\n/)) {
      const l = brut.trim(); if (!l) continue;
      if (l.startsWith('?')) { cur = { q: l.slice(1).trim(), choix: [], bonne: -1, explication: '' }; qs.push(cur); }
      else if (!cur) throw new Error('Commencez chaque question par « ? »');
      else if (l.startsWith('*')) { cur.bonne = cur.choix.length; cur.choix.push(l.slice(1).trim()); }
      else if (l.startsWith('-')) cur.choix.push(l.slice(1).trim());
      else if (l.startsWith('>')) cur.explication = l.slice(1).trim();
      else throw new Error('Ligne non comprise : ' + l);
    }
    qs.forEach((q, i) => { if (q.choix.length < 2 || q.bonne < 0) throw new Error(`Question ${i + 1} : il faut au moins 2 réponses dont une marquée « * »`); });
    return qs;
  }
  const quizTexte = (qs) => qs.map((q) => [`? ${q.q}`, ...q.choix.map((c, k) => `${k === q.bonne ? '*' : '-'} ${c}`), q.explication ? `> ${q.explication}` : ''].filter(Boolean).join('\n')).join('\n\n');

  // Lecture d'une liste « dossard ; temps »
  function lireTemps(texteBrut) {
    const lignes = []; const rejets = []; const vus = new Set();
    for (const brut of String(texteBrut).split(/\r?\n/)) {
      const l = brut.trim(); if (!l) continue;
      const m = /^(\d{1,5})[\s;,\t]+(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[.,]\d+)?$/.exec(l);
      if (!m) { if (!/dossard/i.test(l)) rejets.push(l); continue; }
      const sec = (Number(m[2] || 0) * 3600) + Number(m[3]) * 60 + Number(m[4]);
      if (Number(m[4]) > 59 || (m[2] && Number(m[3]) > 59) || sec < 60 || sec > 36000) { rejets.push(l); continue; }
      const dossard = Number(m[1]); if (vus.has(dossard)) { rejets.push(l + ' (doublon)'); continue; }
      vus.add(dossard); lignes.push({ dossard, secondes: sec });
    }
    return { lignes, rejets };
  }

  function csv(k) {
    const A = S.adm;
    const tables = {
      ins: [A.ins, ['reference', 'created_at', 'statut', 'dossard', 'retire', 'nom', 'prenom', 'sexe', 'date_naissance', 'telephone', 'email', 'ville', 'distance', 'categorie', 'montant', 'don', 'operateur', 'transaction_id', 'urgence_nom', 'urgence_tel']],
      dons: [A.dons, ['reference', 'created_at', 'statut', 'montant', 'nom', 'telephone', 'operateur', 'transaction_id']],
      cmd: [A.cmd, ['reference', 'created_at', 'statut', 'nom', 'telephone', 'inscription_ref', 'articles']],
      ben: [A.ben, ['reference', 'created_at', 'statut', 'nom', 'prenom', 'telephone', 'email', 'ville', 'missions', 'disponibilites', 'taille_tshirt']],
      par: [A.par.filter((p) => !A.parEv || p.evenement_id === A.parEv).map((p) => ({ ...p, evenement: (A.evs.find((e) => e.id === p.evenement_id) || {}).titre })), ['reference', 'created_at', 'evenement', 'statut', 'prenom', 'nom', 'telephone', 'email', 'personnes', 'message']],
      cand: [A.cand.filter((c) => !A.candType || c.type === A.candType), ['reference', 'created_at', 'type', 'statut', 'organisation', 'prenom', 'nom', 'telephone', 'email', 'ville', 'titre', 'message']]
    };
    const [rows, cols] = tables[k];
    const cell = (v) => { let s = v == null ? '' : Array.isArray(v) ? v.map((a) => (typeof a === 'object' ? `${a.qte}x ${a.id}${a.taille ? ' ' + a.taille : ''}` : a)).join(' | ') : String(v); if (/^\s*[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const texte = '﻿' + [cols.join(';')].concat(rows.map((r) => cols.map((c) => cell(r[c])).join(';'))).join('\r\n');
    const nom = `odyssee-${({ ins: 'inscriptions', dons: 'dons', cmd: 'boutique', ben: 'benevoles', par: 'participations', cand: 'demandes' })[k]}-${new Date().toISOString().slice(0, 10)}.csv`;
    try {
      const url = URL.createObjectURL(new Blob([texte], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a'); a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e) { /* téléchargement bloqué */ }
    // Pas de copie automatique dans le presse-papiers : il contiendrait des données personnelles
    // accessibles à d'autres applications du poste.
    toast('Fichier téléchargé : ' + rows.length + ' ligne' + (rows.length > 1 ? 's' : '') + '.');
  }

  // ---------------------------------------------------------------
  // Rendu et navigation
  // ---------------------------------------------------------------
  // Espaces des organisations (js/espaces.js) : « application dans l'application »
  // Espace privé (060) : bandeau « privé » et dons, comme sur la page d'un événement.
  const blocPrive = (slug) => {
    const e = (S.evs || []).find((x) => x.slug === slug);
    if (!e || !estPrive(e)) return '';
    return `<div class="info j">${I.info}<span><b>Événement privé.</b> Seules les personnes qui ont reçu le lien d'invitation peuvent le voir et s'inscrire.</span></div>${blocDons(e, passe(e))}`;
  };
  const ESP = window.ODC_ESPACES ? window.ODC_ESPACES({ S, D, esc, entete, I, segments, lienOnglet, passQR, rendre: (h) => rendre(h), blocPrive }) : null;
  V.espace = () => (S.evOnglet === 'organisateur' && ORG && S.evContext ? ORG.vue(S.evContext)
    : ESP ? ESP.vue() : `${entete('Espace', 'evenements')}<p class="vide">Indisponible.</p>`);
  // Espace organisateur (js/organisateur.js) : l'organisation gère son événement
  const ORG = window.ODC_ORGANISATEUR ? window.ODC_ORGANISATEUR({ S, D, esc, entete, segments, lienOnglet, retourEv, rendre: (h) => rendre(h), toast: (m) => toast(m), avecMfa: (f) => avecMfa(f), rechargerEvs: () => chargerEtat() }) : null;

  // Mot de passe de l'équipe et des organisateurs (js/motdepasse.js)
  const CRE = window.ODC_CREATION ? window.ODC_CREATION({ S, D, esc, entete, quand, I, toast: (m) => toast(m), chargerEtat: () => chargerEtat(), rendre: (h) => rendre(h) }) : null;
  V.organisation = () => (CRE ? CRE.vue() : `${entete('Organisation', 'accueil')}<p class="vide">Indisponible.</p>`);
  const REJ = window.ODC_REJOINDRE ? window.ODC_REJOINDRE({ S, D, esc, entete, I, rendre: (h) => rendre(h), route: () => route() }) : null;
  // Billet ouvert depuis son lien personnel : vérifié par le serveur, puis gardé sur cet appareil.
  V.billet = () => {
    const b = S.billetLien || {};
    if (b.etat === undefined) {
      b.etat = null;
      Promise.resolve(D.billetPublic ? D.billetPublic(b.ref, b.jeton) : { valide: false })
        .then((r) => {
          b.etat = r || { valide: false };
          if (r && r.valide && !r.annule) {
            S.parts = [{ reference: r.reference, jeton: b.jeton, personnes: r.personnes, prenom: r.prenom, evenement_id: r.evenement.id, titre: r.evenement.titre }]
              .concat(S.parts.filter((x) => x.reference !== r.reference)).slice(0, 50);
            stockage.ecrire('odc_parts', S.parts);
            // Adresse propre (le jeton ne reste pas dans l'historique) : on ouvre le pass de l'événement.
            if (r.evenement.slug) { history.replaceState(null, '', location.pathname + '#event/' + encodeURIComponent(r.evenement.slug) + '/pass'); rendre(true); return; }
          }
          // Billet invalide, annulé ou sans page : le jeton ne reste pas non plus dans l'adresse ni l'historique.
          if (/^#billet\//.test(location.hash)) history.replaceState(null, '', location.pathname + '#billet');
          if (route() === 'billet') rendre(false);
        })
        .catch(() => {
          b.etat = { erreur: true };
          // Erreur réseau : le jeton ne reste pas non plus dans l'adresse (la personne rouvre le lien reçu).
          if (/^#billet\//.test(location.hash)) history.replaceState(null, '', location.pathname + '#billet');
          if (route() === 'billet') rendre(false);
        });
    }
    const r = b.etat;
    const corps = !r ? '<p class="vide">Vérification du billet…</p>'
      : r.erreur ? `<div class="info j">${I.info}<span>Connexion impossible. Vérifiez votre réseau, puis rouvrez le lien.</span></div>`
      : !r.valide ? `<div class="info j">${I.info}<span>Ce lien de billet n'est pas valable, ou il a été remplacé par un nouveau. Si l'organisateur vous a renvoyé votre billet, utilisez le lien le plus récent.</span></div>`
      : r.annule ? `<div class="info j">${I.info}<span>L'inscription ${esc(r.reference)} a été annulée : ce billet n'est plus valable.</span></div>`
      : passQR(r.reference, r.prenom || r.evenement.titre, null, b.jeton, r.personnes, false);
    return `${entete('Mon billet', 'accueil')}<div class="pad pile">${corps}<a class="btn contour" href="#evenements">Voir les événements</a></div>`;
  };

  // ---------- Pages d'information (revue 1 n°39 et 90 ; revue 2 n°76 à 78) ----------
  const ASSO = { nom: "L'Odyssée de l'environnement ASBL", bce: '1040.785.551', siege: 'boulevard de la Cambre 32 boîte 48, 1000 Bruxelles (Belgique)' };
  const mailContact = () => (C.contact && C.contact.email ? `<a href="mailto:${esc(C.contact.email)}">${esc(C.contact.email)}</a>` : "l'éditeur de l'application");
  const piedInfo = () => `<nav class="pied-info" aria-label="Informations"><span>Odyssée Event-Connect © ${new Date().getFullYear()}</span><a href="#apropos">Mentions légales</a><a href="#confidentialite">Politique de confidentialité</a><a href="#conditions">Conditions d'utilisation</a>${C.contact && C.contact.email ? `<a href="mailto:${esc(C.contact.email)}">Contactez-nous</a>` : ''}</nav>`;
  V.apropos = () => `${entete('À propos', 'accueil')}
    <div class="pad pile texte-info">
      <p><b>Odyssée Event-Connect</b> est une application d'événements ouverte à toutes les organisations — associations, écoles, entreprises, clubs — partout dans le monde : inscriptions, billets QR, programme et accueil des invités.</p>
      <div class="carte pile" style="gap:4px"><b>Éditeur de l'application</b> <span class="note">(mention légale)</span><span>${esc(ASSO.nom)}</span><span class="note">Numéro d'entreprise (BCE) : ${esc(ASSO.bce)}</span><span class="note">Siège : ${esc(ASSO.siege)}</span>
        ${mailContact()}${C.contact && C.contact.telephone ? `<a href="tel:${esc(C.contact.telephone.replace(/\s/g, ''))}">${esc(C.contact.telephone)}</a>` : ''}</div>
      <p class="note">Chaque événement indique son organisateur (« Organisé par »). L'organisateur est responsable du contenu et du déroulement de son événement.</p>
      ${piedInfo()}
    </div>`;
  V.confidentialite = () => `${entete('Confidentialité', 'accueil')}
    <div class="pad pile texte-info">
      <p>Cette page explique quelles données l'application utilise et pourquoi. Responsable du traitement : <b>${esc(ASSO.nom)}</b> (BCE ${esc(ASSO.bce)}), ${esc(ASSO.siege)}. Pour un événement organisé par une autre organisation (indiquée par « Organisé par »), cette organisation est responsable des données de ses inscrits ; l'éditeur de l'application les héberge pour son compte.</p>
      <h2 class="titre">Données utilisées</h2>
      <ul><li><b>Inscription à un événement</b> : prénom, nom, téléphone, e-mail, nombre de personnes, et les informations demandées par l'événement (par exemple une taille de t-shirt). Elles servent à vous inscrire, à vous envoyer votre billet et à vous accueillir.</li>
        <li><b>Compte</b> (facultatif) : adresse e-mail, mot de passe (jamais lisible par personne, même pas par l'éditeur), prénom, nom, téléphone, ville. Il sert à retrouver vos billets sur tous vos appareils.</li>
        <li><b>Entrée à l'événement</b> : l'heure de votre arrivée et le membre de l'équipe d'accueil qui a scanné le billet.</li>
        <li><b>Sur votre téléphone</b> : vos billets, votre profil et vos réglages sont gardés dans l'application ; « Paramètres → Effacer mes données de ce téléphone » les supprime.</li></ul>
      <h2 class="titre">Pourquoi (base légale)</h2>
      <p>Les données nécessaires à votre inscription (nom, prénom, téléphone, e-mail, nombre de personnes) sont traitées pour exécuter ce que vous demandez : vous inscrire, vous envoyer votre billet et vous accueillir. Les informations facultatives (par exemple la ville ou une photo) ne sont utilisées qu'avec votre accord, que vous pouvez retirer à tout moment sans conséquence sur votre inscription.</p>
      <h2 class="titre">Qui y a accès</h2>
      <p>L'organisateur de l'événement et son équipe voient la liste de leurs inscrits. L'équipe d'accueil ne voit ni votre téléphone ni votre e-mail. L'équipe d'Odyssée Event-Connect y a accès pour gérer la plateforme. Les données ne sont ni vendues ni utilisées pour de la publicité.</p>
      <h2 class="titre">Prestataires</h2>
      <p>Base de données et comptes : Supabase. Envoi des e-mails de billet : Resend. Hébergement du site : LWS. Fonds de carte : OpenStreetMap. Certains de ces prestataires peuvent traiter des données en dehors de l'Union européenne.</p>
      <h2 class="titre">Durée de conservation</h2>
      <p>10 KM de Yaoundé : les données d'inscription sont effacées au plus tard trois mois après la course. Autres événements : les inscriptions sont gardées le temps de l'organisation de l'événement et de son suivi (présences, bilan). Un compte est gardé jusqu'à sa suppression. Vous pouvez demander l'effacement de vos données à tout moment ; certaines informations peuvent toutefois devoir être conservées plus longtemps lorsque la loi l'impose (par exemple les pièces comptables d'un paiement).</p>
      <h2 class="titre">Vos droits</h2>
      <p>Conformément au RGPD et aux lois du pays où vous vous trouvez, vous pouvez accéder à vos données, les corriger, les faire effacer (sauf conservation imposée par la loi), en limiter l'utilisation et, lorsque la loi le prévoit, vous y opposer. Avec un compte : « Paramètres » (modifier ses informations, supprimer le compte). Sinon, écrivez à ${mailContact()}. Vous pouvez aussi introduire une réclamation auprès de l'Autorité de protection des données (Belgique) : rue de la Presse 35, 1000 Bruxelles — autoriteprotectiondonnees.be.</p>
      ${piedInfo()}
    </div>`;
  V.conditions = () => `${entete("Conditions d'utilisation", 'accueil')}
    <div class="pad pile texte-info">
      <p>En utilisant Odyssée Event-Connect, vous acceptez les règles suivantes.</p>
      <ul><li><b>Billets</b> : un billet est réservé aux personnes inscrites (il peut valoir pour plusieurs personnes, comme indiqué sur le billet). Son QR code et son lien donnent accès à l'entrée : ne les partagez pas avec d'autres. Un billet peut être refusé s'il a déjà servi, s'il a été annulé ou bloqué par l'organisateur, ou après la fin de l'événement.</li>
        <li><b>Informations exactes</b> : inscrivez-vous avec vos vraies coordonnées ; l'organisateur peut annuler une inscription fausse ou en double.</li>
        <li><b>Événements</b> : chaque organisateur est responsable de son événement (programme, horaires, lieu, accueil) et peut fixer ses propres conditions (annulation, accès), indiquées sur la page de l'événement. Les changements sont publiés dans l'application.</li>
        <li><b>Compte</b> : gardez votre mot de passe pour vous. Vous pouvez supprimer votre compte dans « Paramètres ».</li>
        <li><b>Usage correct</b> : il est interdit de tenter de contourner les contrôles, de créer de faux billets ou de perturber le service.</li>
        <li><b>Service</b> : l'application est fournie gratuitement par une association ; nous faisons de notre mieux pour qu'elle fonctionne, sans pouvoir garantir l'absence de panne.</li></ul>
      <p class="note">Questions : ${mailContact()}.</p>
      ${piedInfo()}
    </div>`;

  V.introuvable = () => `${entete('Page introuvable', 'accueil')}
    <div class="pad pile"><p class="vide" style="margin:0">Cette page n'existe pas ou plus. Le lien est peut-être incomplet.</p>
      <form class="pile" style="gap:8px" data-pc-cherche role="search"><label class="champ">Rechercher un événement<input name="q" type="search" maxlength="80" placeholder="Nom, ville, organisation…"></label><button class="btn contour" type="submit">Rechercher</button></form>
      <a class="btn" href="#accueil">Revenir à l'accueil</a><a class="btn contour" href="#evenements">Voir les événements</a></div>`;

  V.rejoindre = () => (REJ ? REJ.vue() : `${entete("Rejoindre l'équipe", 'accueil')}<p class="vide">Indisponible.</p>`);
  const MDP = window.ODC_MOTDEPASSE ? window.ODC_MOTDEPASSE({ S, D, esc, entete, rendre: (h) => rendre(h) }) : null;
  V.motdepasse = () => (MDP ? MDP.vue() : `${entete('Mot de passe', 'accueil')}<p class="vide">Indisponible.</p>`);
  V['motdepasse-oubli'] = () => (MDP ? MDP.vueOubli() : `${entete('Mot de passe', 'accueil')}<p class="vide">Indisponible.</p>`);
  const lienOubliMdp = () => (MDP && D.mode !== 'demo' ? MDP.lienOubli : '');

  const ROUTES = Object.keys(V);
  function route() {
    const h = location.hash.replace('#', '');
    // Lien d'invitation d'équipe (?invitation=…), y compris au retour de l'e-mail de confirmation.
    if (h === 'rejoindre' || (window.ODC_INVITATION && (!h || /access_token=|error_code=|type=/.test(h)))) { S.evContext = null; S.evOnglet = null; return 'rejoindre'; }
    if (MDP && MDP.actif(h)) { S.evContext = null; S.evOnglet = null; return 'motdepasse'; }
    if (/(^|&)type=(signup|email_change|email)(&|$)/.test(h) || (/access_token=/.test(h) && !window.ODC_INVITATION)) { S.evContext = null; S.evOnglet = null; return 'profil'; }   // retour d'un lien d'invitation
    if (!h && !stockage.lire('odc_vu')) return 'bienvenue';
    // Lien personnel d'un billet : #billet/<référence>/<jeton> (à garder par la personne, ouvrable sur n'importe quel appareil).
    if (h.indexOf('billet/') === 0) {
      const m = h.slice(7).split('/'); let ref = m[0] || ''; try { ref = decodeURIComponent(ref); } catch (e) { /* lien abîmé */ }
      if (!S.billetLien || S.billetLien.ref !== ref || S.billetLien.jeton !== (m[1] || '')) S.billetLien = { ref, jeton: m[1] || '' };
      S.evContext = null; S.evOnglet = null; S.evGarde = null; return 'billet';
    }
    // Invitation à un événement privé : #inv/<code> (migration 060).
    if (h.indexOf('inv/') === 0) {
      const code = h.slice(4).split(/[/?&]/)[0].toLowerCase();
      S.evContext = null; S.evOnglet = null; S.evGarde = null;
      if (!RX_INV.test(code)) S.invErreur = 'introuvable'; else setTimeout(() => ouvrirInvitation(code), 0);
      return 'invitation';
    }
    // Espace d'un événement : #event/<slug> ouvre l'événement et met l'app à ses couleurs.
    if (h.indexOf('event/') === 0) {
      const morceaux = h.slice(6).split('/');
      let slug = morceaux[0] || ''; try { slug = decodeURIComponent(slug); } catch (e) { /* lien abîmé */ }
      S.evOnglet = EV_ONGLETS.includes(morceaux[1]) ? morceaux[1] : 'accueil';
      const evRaccourci = (S.evs || []).find((e) => e.raccourci && e.raccourci === slug && !(S.evs || []).some((x) => x.slug === slug));
      if (evRaccourci) {   // lien court (056) arrivé avant que sa page d'aperçu existe : on remet le nom de l'événement
        history.replaceState(null, '', location.pathname + '#event/' + encodeURIComponent(evRaccourci.slug) + (morceaux[1] ? '/' + morceaux[1] : ''));
        slug = evRaccourci.slug;
      }
      const ev = (S.evs || []).find((e) => e.slug === slug);
      if (ev && ev.mini_app && ESP) {                  // espace multi-activités : couleurs de l'espace ou de son organisation
        const esp = S.espace && S.espace.slug === ev.slug ? S.espace : null;
        S.evContext = esp ? Object.assign({}, ev, { couleur: esp.couleur || ev.couleur, couleur_accent: esp.couleur_accent || ev.couleur_accent }) : ev;
        S.evSel = ev.id; S.evGarde = null; return 'espace';
      }
      if (ev) { if (ev.id !== S.evSel) S.ongletHack = 'presentation'; S.evContext = ev; S.evSel = ev.id; S.evGarde = ev.inscription === 'course20km' ? ev : null; return 'evenement'; }
      S.evContext = null; S.evGarde = null;
      if (S.evs) { S.evSel = null; S.evOnglet = null; return 'evenement'; }   // slug inconnu : « Événement introuvable »
      return 'accueil';                                 // événements pas encore chargés → Hub, puis nouvelle lecture du lien
    }
    // « Créer un événement » : choix de l'organisation (ou connexion, ou demande d'espace)
    if (h === 'fonds' || h === 'don') { history.replaceState(null, '', '#accueil'); S.evContext = null; S.evOnglet = null; return 'accueil'; }
    if (h === 'creer') { S.orgPage = { slug: '__choix', mode: 'choix' }; S.evGarde = null; S.evContext = null; S.evOnglet = null; return 'organisation'; }
    // Page d'une organisation : #organisation/<slug>[/creer]
    if (h.indexOf('organisation/') === 0) {
      const m = h.slice(13).split('/'); let slug = m[0] || 'odyssee'; try { slug = decodeURIComponent(slug); } catch (e) { /* lien abîmé */ }
      S.orgPage = { slug: /^[a-z0-9-]{2,60}$/.test(slug) ? slug : 'odyssee', mode: m[1] === 'creer' ? 'creer' : null };
      S.evGarde = null; S.evContext = null; S.evOnglet = null; return 'organisation';
    }
    // Pages de la course (inscription, paiement, dossard…) ouvertes depuis l'événement 10 KM : on reste dans l'événement.
    const OC = { course: 'accueil', inscription: 'pass', paiement: 'pass', confirmation: 'pass', dossard: 'pass', parcours: 'programme', resultats: 'programme', suivi: 'programme' };
    if (!S.evGarde && OC[h] && S.evs) S.evGarde = S.evs.find((e) => e.inscription === 'course20km' && e.slug && !passe(e)) || null;
    if (S.evGarde && OC[h]) { S.evContext = S.evGarde; S.evOnglet = OC[h]; return h; }
    S.evGarde = null;
    S.evContext = null; S.evOnglet = null;            // hors espace événement : thème par défaut
    if (ROUTES.includes(h)) return h;
    // Lien inconnu (faute de frappe, ancienne page) : on le dit, au lieu de renvoyer à l'accueil sans explication.
    // Les fragments techniques (retours de connexion « …=… ») et l'adresse vide gardent l'accueil.
    return h && !/[=&]/.test(h) ? 'introuvable' : 'accueil';
  }

  // Theming dynamique : surcharge les variables CSS déjà utilisées partout dans l'app.
  const THEME_DEFAUT = { '--vert': '#0b4d2c', '--vert-f': '#083b22', '--jaune': '#f7c51e' };
  // Revue 1 n°69 : contrastes lisibles quelles que soient les couleurs de l'organisation.
  // La couleur principale porte du texte blanc (≥ 4,5:1) ; l'accent écrit sur fond clair
  // (compte à rebours…) passe par --jaune-texte, assombri jusqu'à 4,5:1 sur blanc.
  const rgbHex = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '').trim()); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const luminance = (c) => { const l = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
  const contrasteBlanc = (c) => 1.05 / (luminance(c) + 0.05);
  const hexRgb = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  function assombrirPourBlanc(h, cible) {
    let c = rgbHex(h); if (!c) return h;
    for (let i = 0; i < 40 && contrasteBlanc(c) < cible; i++) c = c.map((v) => v * 0.94);
    return hexRgb(c);
  }
  function appliquerTheme(ev) {
    const r = document.documentElement.style;
    if (ev && ev.couleur && rgbHex(ev.couleur)) {
      const vert = assombrirPourBlanc(ev.couleur, 4.5);
      r.setProperty('--vert', vert);
      r.setProperty('--vert-f', vert);
      const acc = rgbHex(ev.couleur_accent) ? ev.couleur_accent : THEME_DEFAUT['--jaune'];
      r.setProperty('--jaune', acc);
      r.setProperty('--jaune-texte', assombrirPourBlanc(acc, 4.5));
    } else {
      for (const k in THEME_DEFAUT) r.setProperty(k, THEME_DEFAUT[k]);
      r.setProperty('--jaune-texte', assombrirPourBlanc(THEME_DEFAUT['--jaune'], 4.5));
    }
  }

  // Barre du bas : celle d'Odyssée, ou celle de l'événement en mode événement.
  const navTabs = document.querySelector('nav.tabs');
  const NAV_ODC = navTabs ? navTabs.innerHTML : '';
  const NAV_ODC_LABEL = navTabs ? navTabs.getAttribute('aria-label') : '';
  function majNav(r) {
    const ev = S.evContext;
    const enEv = !!(ev && ev.slug && (r === 'evenement' || r === 'espace' || (S.evGarde && ev === S.evGarde)));
    document.body.classList.toggle('mode-ev', enEv);
    if (!navTabs) return enEv;
    if (enEv) {
      navTabs.innerHTML = navEvenement(ev);
      navTabs.setAttribute('aria-label', 'Navigation de l\'événement ' + ev.titre);
      navTabs.dataset.mode = 'ev';
    } else if (navTabs.dataset.mode === 'ev') {
      navTabs.innerHTML = NAV_ODC; navTabs.setAttribute('aria-label', NAV_ODC_LABEL); delete navTabs.dataset.mode;
    }
    return enEv;
  }

  // Changement de page annoncé aux lecteurs d'écran (région discrète, hors de la zone qui change).
  function annoncer(t) {
    let z = document.getElementById('annonce-page');
    if (!z) { z = document.createElement('div'); z.id = 'annonce-page'; z.className = 'sr'; z.setAttribute('aria-live', 'polite'); document.body.appendChild(z); }
    z.textContent = ''; setTimeout(() => { z.textContent = 'Page : ' + t; }, 60);
  }
  // Fenêtres de double authentification : le focus reste dedans (Tab) et revient où il était à la fermeture.
  function pieger(fond) {
    const avant = document.activeElement;
    fond.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const f = [...fond.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select,textarea')].filter((x) => x.offsetParent);
      if (!f.length) return; const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    });
    return () => { try { if (avant && avant.focus && document.contains(avant)) avant.focus(); } catch (e) { /* rien */ } };
  }
  // Barre de recherche de l'ordinateur : suggestions (événements à venir, villes, organisations) (revue 1 n°40).
  let suggCle = '';
  function suggestionsRecherche() {
    const dl = document.getElementById('pc-suggestions'); if (!dl || !S.evs) return;
    const evs = evsPublics().filter((e) => !passe(e));
    const cle = evs.map((e) => e.id).join(','); if (cle === suggCle) return; suggCle = cle;
    const vus = new Set(), l = [];
    for (const v of [...evs.map((e) => e.titre), ...evs.map((e) => e.ville), ...evs.map((e) => e.organisation_nom)]) {
      const t = String(v || '').trim(); if (t && !vus.has(t.toLowerCase())) { vus.add(t.toLowerCase()); l.push(t); }
    }
    dl.innerHTML = l.slice(0, 60).map((t) => `<option value="${esc(t)}"></option>`).join('');
  }
  // Carrousel « À la une » : petits points qui montrent la carte visible (revue 1 n°47).
  function pointsUne() {
    const c = document.getElementById('une-carrousel'), p = document.getElementById('une-points');
    if (!c || !p) return;
    const cartes = [...c.children].filter((x) => x.classList.contains('une-carte'));
    if (cartes.length < 2) { p.innerHTML = ''; return; }
    p.innerHTML = cartes.map(() => '<i></i>').join('');
    const maj = () => {
      const x = c.scrollLeft; let k = 0, d = Infinity;
      cartes.forEach((el, i) => { const e = Math.abs(el.offsetLeft - c.offsetLeft - x); if (e < d) { d = e; k = i; } });
      if (c.scrollLeft + c.clientWidth >= c.scrollWidth - 4) k = cartes.length - 1;
      [...p.children].forEach((el, i) => el.classList.toggle('actif', i === k));
    };
    if (!c.dataset.points) { c.dataset.points = '1'; c.addEventListener('scroll', () => requestAnimationFrame(maj), { passive: true }); }
    maj();
  }
  function rendre(haut) {
    const r = route();
    appliquerTheme(S.evContext);
    vue.innerHTML = V[r]();
    document.body.classList.toggle('plein-ecran', r === 'bienvenue');
    if (['accueil', 'explorer', 'evenements', 'profil'].includes(r)) vue.insertAdjacentHTML('beforeend', `<footer class="pad pied-page">${piedInfo()}</footer>`);
    const pcc = document.querySelector('.pc-compte');
    if (pcc) { pcc.textContent = S.cpt ? 'Mon profil' : 'Se connecter'; pcc.setAttribute('href', S.cpt ? '#profil' : '#connexion'); }
    const enEv = majNav(r);
    if (!enEv) document.querySelectorAll('.tabs a').forEach((a) => {
      const groupes = { accueil: ['accueil', 'services', 'actualites', 'partenaires', 'formations', 'contenu', 'boutique', 'produits', 'fonds', 'don'],
        evenements: ['evenements', 'explorer', 'course', 'inscription', 'paiement', 'confirmation', 'parcours', 'resultats', 'carte', 'suivi'], actions: ['actions', 'impact'],
        communaute: ['communaute', 'benevoles', 'ambassadeurs', 'projet', 'groupes', 'partenariat', 'fil', 'publier'], profil: ['profil', 'inscriptions', 'dossard', 'admin', 'compte', 'connexion', 'badges', 'ecoactions', 'parametres'] };
      const t = a.dataset.tab; let actif = (groupes[t] || []).includes(r);
      if (r === 'espace') actif = t === 'evenements';
      if (r === 'evenement') { const e = S.evs && S.evs.find((x) => x.id === S.evSel); actif = t === (e && e.rubrique === 'action' ? 'actions' : 'evenements'); }
      if (actif) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    const titres = { accueil: '', course: 'La course', inscription: 'Inscription', paiement: 'Paiement', dossard: 'Mon dossard', fonds: 'Fonds de solidarité', don: 'Faire un don', boutique: 'Boutique', produits: 'Produits partenaires', admin: 'Espace organisateurs', actualites: 'Actualités', benevoles: 'Bénévoles', resultats: 'Résultats', evenements: 'Événements', evenement: 'Événement', espace: S.evContext ? S.evContext.titre : 'Espace', actions: 'Actions', impact: 'Impact', communaute: 'Communauté', ambassadeurs: 'Ambassadeurs', projet: 'Proposer un projet', partenariat: 'Devenir partenaire', groupes: 'Groupes locaux', partenaires: 'Partenaires', parcours: 'Parcours', formations: 'Formations', contenu: 'Formation', profil: 'Profil', inscriptions: 'Mes inscriptions', services: 'Tous les services', bienvenue: 'Bienvenue', compte: 'Créer un compte', connexion: 'Se connecter', confirmation: 'Inscription confirmée', badges: 'Mes badges', ecoactions: 'Mes éco-actions', parametres: 'Paramètres', carte: 'Carte des événements', suivi: 'Carte du 10 KM', fil: "Fil d'actualité", publier: 'Publier une photo', motdepasse: 'Mot de passe', 'motdepasse-oubli': 'Mot de passe oublié' };
    document.title = enEv ? S.evContext.titre + ' · Odyssée Event-Connect' : (titres[r] ? titres[r] + ' · ' : '') + 'Odyssée Event-Connect';
    if (haut) { window.scrollTo(0, 0); vue.focus({ preventScroll: true }); annoncer(document.title.replace(/ · Odyssée Event-Connect$/, '') || 'Accueil'); }
    // Liens qui ouvrent une nouvelle fenêtre : on le dit aux lecteurs d'écran.
    vue.querySelectorAll('a[target=_blank]:not([data-nf])').forEach((a) => { a.dataset.nf = '1'; a.insertAdjacentHTML('beforeend', '<span class="sr"> (nouvelle fenêtre)</span>'); });
    pointsUne(); suggestionsRecherche();
    apresRendu(r);
    tic();
  }

  function apresRendu(r) {
    const evc = S.evContext;
    if (evc && evc.slug && (evc.image || HEROS[evc.slug]) && (!S.affiche || S.affiche.slug !== evc.slug)) {
      const src = evc.image || HEROS[evc.slug]; S.affiche = { slug: evc.slug, fichier: null };
      fetch(src).then((x) => x.blob()).then((b) => { if (S.affiche && S.affiche.slug === evc.slug) S.affiche.fichier = new File([b], evc.slug + '.jpg', { type: b.type || 'image/jpeg' }); }).catch(() => { /* partage du lien seul */ });
    }
    const cv = document.getElementById('cadre-canvas');
    if (cv) {
      dessinerCadre();
      let glisse = null;
      cv.addEventListener('pointerdown', (x) => { if (!S.cadre || !S.cadre.img) return; glisse = { x: x.clientX, y: x.clientY, dx: S.cadre.dx, dy: S.cadre.dy }; cv.setPointerCapture(x.pointerId); });
      cv.addEventListener('pointermove', (x) => {
        if (!glisse) return; const k = 1080 / cv.clientWidth;
        S.cadre.dx = glisse.dx + (x.clientX - glisse.x) * k; S.cadre.dy = glisse.dy + (x.clientY - glisse.y) * k; dessinerCadre();
      });
      const fin = () => { glisse = null; }; cv.addEventListener('pointerup', fin); cv.addEventListener('pointercancel', fin);
    }
    document.querySelectorAll('[data-qr]').forEach((el) => {
      const t = el.dataset.qr;
      if (window.QRCode) { try { qrAvecMarge(el, t, 200); return; } catch (e) { /* repli texte */ } }
      el.textContent = t.replace(/^ODC\|/, '').replace(/\|$/, ''); el.style.fontWeight = '800';
    });
    if (r === 'carte' || r === 'suivi') initCarte(r === 'suivi');
    if (r === 'admin') { const o = document.querySelector('.onglets-adm [aria-pressed=true]'); if (o) o.scrollIntoView({ inline: 'center', block: 'nearest' }); }
    if (r === 'dossard' && S.consult && S.consult.statut === 'paye') {
      const el = document.getElementById('qr');
      if (el && window.QRCode) {
        try { qrAvecMarge(el, `ODC|${S.consult.reference}|${S.consult.dossard}`, 200); }
        catch (e) { el.textContent = S.consult.reference; }
      } else if (el) { el.textContent = S.consult.reference; el.style.fontWeight = '800'; }
    }
  }

  window.addEventListener('hashchange', async () => {
    const r = route();
    if (scan) arreterScan();
    if (r !== 'carte' && r !== 'suivi') arreterCarte();
    if (r === 'fil' || r === 'accueil') { S.filCharge = true; chargerFil(); }
    if (r === 'carte') { S.pointsCharge = false; S.points = null; }
    if (r === 'suivi') S.suiviEtat = null;
    if (['dossard', 'paiement', 'confirmation'].includes(r)) S.consult = null;
    if (r === 'admin' && !S.staff) { try { S.staff = await D.session(); } catch (e) { S.staff = false; } }
    rendre(true);
    if (r === 'profil') majCompteEquipe();
    if (r === 'admin' && S.staff) admCharger();
    if (['accueil', 'fonds', 'course', 'actualites', 'resultats', 'evenements', 'explorer', 'actions', 'evenement', 'organisation'].includes(r)) chargerEtat();
    if (r === 'impact') { S.impact = null; S.impactCharge = false; rendre(false); }
    if (r === 'groupes') { S.groupesCharge = true; chargerListe('groupes', D.groupes); }
    if (r === 'formations') { S.contenusCharge = true; chargerListe('contenus', D.contenus); }
    if (r === 'resultats') chercherResultats(S.resQ || '');
  });

  // Session d'équipe (super-admin, organisateur, accueil) visible dans le profil, pour pouvoir s'en déconnecter.
  async function majCompteEquipe() {
    let c = null; try { c = await D.compteConnecte(); } catch (e) { c = null; }
    if (c !== S.compteEquipe) { S.compteEquipe = c; if (route() === 'profil') rendre(false); }
  }

  // Compte à rebours
  function tic() {
    document.querySelectorAll('[data-cd]').forEach((el) => {
      const reste = Math.max(0, Math.floor((new Date(el.dataset.cd) - Date.now()) / 1000));
      const p = (n) => String(n).padStart(2, '0');
      const v = { j: Math.floor(reste / 86400), h: p(Math.floor((reste % 86400) / 3600)), m: p(Math.floor((reste % 3600) / 60)), s: p(reste % 60) };
      el.querySelectorAll('[data-u]').forEach((b) => { b.textContent = v[b.dataset.u]; });
    });
  }
  setInterval(tic, 1000);

  // ---------------------------------------------------------------
  // Actions (clics)
  // ---------------------------------------------------------------
  document.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-action]'); if (!b) return;
    const a = b.dataset.action;
    if (ESP && a.indexOf('esp-') === 0 && ESP.clic(a, b)) return;
    if (ORG && a.indexOf('org-') === 0 && ORG.clic(a, b)) return;
    if (CRE && a.indexOf('cre-') === 0 && CRE.clic(a, b)) return;
    if (REJ && a.indexOf('rej-') === 0 && REJ.clic(a, b)) return;
    if (a === 'hub-cat') { S.hubCat = b.dataset.v; S.hubTout = false; rendre(false); const c = document.querySelector(`[data-action=hub-cat][data-v="${S.hubCat}"]`); if (c) c.focus({ preventScroll: true }); return; }
    if (a === 'hub-tout') { S.hubTout = true; const r = document.getElementById('hub-res'); if (r) r.innerHTML = hubCatalogue(); return; }
    if (a === 'hub-reset') { S.hubCat = 'tous'; S.hubQ = ''; S.hubTout = false; rendre(false); const i = document.querySelector('[data-hub=q]'); if (i) i.focus(); return; }
    const garderForm = () => { const f = vue.querySelector('form[data-form="inscription"]'); return f ? Object.fromEntries(new FormData(f)) : null; };
    const restaurer = (vals) => { if (!vals) return; const f = vue.querySelector('form[data-form="inscription"]'); if (!f) return; for (const [k, v] of Object.entries(vals)) { const el = f.elements[k]; if (!el) continue; if (el.type === 'checkbox') el.checked = v === 'on'; else el.value = v; } };
    if (a === 'distance') { const vals = garderForm(); S.choix.distance = b.dataset.id; rendre(false); restaurer(vals); }
    else if (a === 'categorie') { const vals = garderForm(); S.choix.categorie = b.dataset.cat; rendre(false); restaurer(vals); }
    else if (a === 'op') { const f = vue.querySelector('form[data-form="declarer"]'); const tx = f ? f.elements.tx.value : ''; S.op = b.dataset.op; rendre(false); const g = vue.querySelector('form[data-form="declarer"]'); if (g) g.elements.tx.value = tx; }
    else if (a === 'oublier') { retirerMoi(); rendre(true); }
    else if (a === 'oublier-billet') {
      // Seulement un billet qui n'est plus valable (annulé, remplacé, ancien) : un billet valable ne se retire pas par erreur.
      const x = S.parts.find((p) => p.reference === b.dataset.ref);
      if (x && !billetValableIci(x)) { S.parts = S.parts.filter((p) => p !== x); stockage.ecrire('odc_parts', S.parts); toast('Retiré de ce téléphone'); rendre(false); }
    }
    else if (a === 'ajout') { S.recherche = true; rendre(true); }
    else if (a === 'annuler-recherche') { S.recherche = false; rendre(true); }
    else if (a === 'choisir-moi') { const m = S.mes.find((x) => x.reference === b.dataset.ref); if (m) { S.moi = m; S.consult = null; rendre(false); } }
    else if (a === 'res-tout') { S.resQ = ''; S.resTout = false; chercherResultats(''); }
    else if (a === 'vu') { stockage.ecrire('odc_vu', true); }
    else if (a === 'couche') { S.couches[b.dataset.k] = !S.couches[b.dataset.k]; rendre(false); }
    else if (a === 'voir-point') { const p = (S.points || []).find((x) => x.id === b.dataset.id); if (p) toast([p.nom, TYPES_POINT[p.type], p.adresse, p.horaires].filter(Boolean).join(' · ')); }
    else if (a === 'partager-position') demarrerPosition();
    else if (a === 'carte-pres') positionAutour();
    else if (a === 'compte-sortir') { quitterCompte().then(() => { toast('Vous êtes déconnecté'); location.hash = 'accueil'; rendre(true); }); }
    else if (a === 'compte-supprimer') {
      if (!S.cptSuppr) { S.cptSuppr = true; rendre(false); return; }
      S.cptSuppr = false;
      D.supprimerMonCompte().then(() => quitterCompte()).then(() => { toast('Compte supprimé'); location.hash = 'accueil'; rendre(true); })
        .catch((e) => toast(e.message || 'Suppression impossible'));
    }
    else if (a === 'stop-position') arreterPosition();
    else if (a === 'fil-cat') { S.filCat = b.dataset.k; S.fil = null; rendre(false); chargerFil(); }
    else if (a === 'aimer') {
      try { const n = await D.aimer(b.dataset.id, appareil); const x = S.fil.find((o) => o.id === b.dataset.id); if (x) { x.j_aime = !x.j_aime; x.aimes = n; } rendre(false); } catch (e) { toast(e.message); }
    }
    else if (a === 'commentaires') {
      const id = b.dataset.id; S.comOuvert = S.comOuvert === id ? null : id; rendre(false);
      if (S.comOuvert) { try { S.coms[id] = await D.commentaires(id); rendre(false); } catch (e) { toast(e.message); } }
    }
    else if (a === 'partager-pub') {
      const x = (S.fil || []).find((o) => o.id === b.dataset.id) || {};
      const texte = `${x.auteur} sur Odyssée Event-Connect : ${x.texte || 'une action pour l’environnement'} ${C.siteUrl}`;
      try { if (navigator.share) { await navigator.share({ title: 'Odyssée Event-Connect', text: texte }); return; } } catch (e) { /* annulé */ }
      try { await navigator.clipboard.writeText(texte); toast('Texte copié : collez-le dans WhatsApp ou Facebook.'); } catch (e) { toast(texte); }
    }
    else if (a === 'signaler') {
      if (b.dataset.confirme !== '1') { b.dataset.confirme = '1'; toast('Touchez encore le drapeau pour signaler cette publication à l’équipe.'); return; }
      try { await D.signaler(b.dataset.id, appareil); toast('Merci, l’équipe va vérifier cette publication.'); } catch (e) { toast(e.message); }
    }
    else if (a === 'pub-retour') { S.pubFaite = false; S.pubApercu = null; S.pubPhoto = null; }
    else if (a === 'moderer') { try { await D.modererPublication(b.dataset.id, b.dataset.v); toast('Publication mise à jour'); S.fil = null; await admCharger(); } catch (e) { toast(e.message); } }
    else if (a === 'masquer-com') { try { await D.masquerCommentaire(b.dataset.id); toast('Commentaire masqué'); await admCharger(); } catch (e) { toast(e.message); } }
    else if (a === 'suivi') { try { await D.reglerSuivi(b.dataset.v === '1', 8); toast(b.dataset.v === '1' ? 'Suivi en direct ouvert pour 8 heures' : 'Suivi en direct fermé'); await admCharger(); } catch (e) { toast(e.message); } }
    else if (a === 'pt-nouveau') { S.adm.ptEdit = 'nouveau'; majAdm(); }
    else if (a === 'pt-modifier') { S.adm.ptEdit = b.dataset.id; majAdm(); }
    else if (a === 'pt-annuler') { S.adm.ptEdit = null; majAdm(); }
    else if (a === 'pt-supprimer') {
      if (b.dataset.confirme !== '1') { b.dataset.confirme = '1'; b.textContent = 'Confirmer la suppression'; return; }
      try { await D.supprimerPoint(b.dataset.id); toast('Supprimé'); await admCharger(); } catch (e) { toast(e.message); }
    }
    else if (a === 'ma-position') {
      const f = b.closest('form'); if (!navigator.geolocation) { toast('Localisation indisponible'); return; }
      navigator.geolocation.getCurrentPosition((p) => { f.elements.lat.value = p.coords.latitude.toFixed(6); f.elements.lng.value = p.coords.longitude.toFixed(6); },
        () => toast('Autorisez la localisation, ou copiez les coordonnées depuis openstreetmap.org.'), { enableHighAccuracy: true, timeout: 15000 });
    }
    else if (a === 'ins-debut') { S.insEtape = 1; }
    else if (a === 'ins-retour') { const vals = garderForm(); S.insEtape = 1; rendre(true); restaurer(vals); }
    else if (a === 'taille-ins') { const vals = garderForm(); S.choix.taille = b.dataset.t; rendre(false); restaurer(vals); }
    else if (a === 'res-dist') { S.resDist = b.dataset.id; S.resTout = false; rendre(false); }
    else if (a === 'res-complet') { S.resTout = true; S.resQ = ''; chercherResultats('*'); }
    else if (a === 'rapport') { S.rapport = !S.rapport; rendre(false); }
    else if (a === 'lien') { window.open(b.dataset.url, '_blank', 'noopener'); }
    else if (a === 'pdf') {
      try { window.print(); } catch (e) { toast("Le téléchargement en PDF fonctionne dans l'application installée."); }
    }
    else if (a === 'partager') {
      const x = S.consult || {}; const texte = `Je cours les ${C.evenement.nom} (${distance(x.distance || S.choix.distance).km}) avec L'Odyssée de l'environnement ! Rejoins-moi : ${C.siteUrl}`;
      try { if (navigator.share) { await navigator.share({ title: C.evenement.nom, text: texte, url: C.siteUrl }); return; } } catch (e) { /* partage annulé */ }
      try { await navigator.clipboard.writeText(texte); toast('Message copié : collez-le dans WhatsApp ou Facebook.'); } catch (e) { toast(texte); }
    }
    else if (a === 'partager-ev') {
      const ev = S.evContext; if (!ev || !ev.slug) return;
      const url = lienPublicEv(ev);
      if (navigator.share) { try { await navigator.share({ title: ev.titre, text: ev.titre + ' sur Odyssée Event-Connect', url }); } catch (e) { /* partage annulé */ } return; }
      try { await navigator.clipboard.writeText(url); toast('Lien copié : collez-le dans WhatsApp ou Facebook.'); } catch (e) { toast(url); }
    }
    else if (a === 'ouvrir-ev') {
      const e = S.evs && S.evs.find((x) => x.id === b.dataset.id);
      if (e && e.inscription === 'course20km') { location.hash = 'course'; return; }
      S.evSel = b.dataset.id; S.partFaite = null; if (location.hash === '#evenement') rendre(true); else location.hash = 'evenement';
    }
    else if (a === 'segment') { S[b.dataset.cle] = b.dataset.v; rendre(false); }
    else if (a === 'type-ev') { S.evType = b.dataset.type; location.hash = 'evliste'; }
    else if (a === 'ouvrir-ev') { S.evSel = b.dataset.id; location.hash = 'evenement'; }
    else if (a === 'ouvrir-contenu') { S.contSel = b.dataset.id; S.quiz = null; location.hash = 'contenu'; }
    else if (a === 'quiz-rep') {
      // Revue 1 n°79 : la bonne réponse n'est plus dans la page ; le serveur corrige question par question.
      const c = S.contenus.find((x) => x.id === S.contSel); const k = Number(b.dataset.k); const Q = S.quiz;
      if (!c || !Q || Q.rep != null || Q.attente) return;
      Q.attente = true; rendre(false);
      D.verifierReponseQuiz(c.id, Q.i, k).then((r) => {
        if (S.quiz !== Q) return;
        Q.rep = k; Q.corr = { bonne: Number(r && r.bonne), juste: !!(r && r.juste), explication: (r && r.explication) || '' };
        if (Q.corr.juste) Q.score += 1;
      }).catch(() => { toast('Connexion impossible. Vérifiez votre réseau, puis choisissez à nouveau.'); })
        .finally(() => { Q.attente = false; if (S.quiz === Q) rendre(false); });
    }
    else if (a === 'quiz-suivant') {
      const c = S.contenus.find((x) => x.id === S.contSel);
      if (S.quiz.i + 1 < c.quiz.length) { S.quiz.i += 1; S.quiz.rep = null; S.quiz.corr = null; }
      else {
        S.quiz.fini = true;
        const avant = S.quizFaits[c.id];
        if (!avant || S.quiz.score >= avant.score) { S.quizFaits[c.id] = { score: S.quiz.score, total: c.quiz.length, date: new Date().toISOString() }; stockage.ecrire('odc_quiz', S.quizFaits); }
      }
      rendre(true);
    }
    else if (a === 'deconnexion-equipe') {
      try { await D.deconnexion(); } catch (x) { /* déjà déconnecté */ }
      oublierCompteLocal();
      Object.assign(S, { staff: false, org: null, pointeur: undefined, compteEquipe: null, cre: null }); S.adm.ins = [];
      if (S.rej) Object.assign(S.rej, { compte: null, erreur: null, mauvaisCompte: false, mode: 'creer' });   // invitation : on repart du formulaire
      toast('Vous êtes déconnecté de l’espace de l’équipe'); rendre(false);
    }
    else if (a === 'rejoindre-visio') {
      const e = (S.evs || []).find((x) => x.id === b.dataset.id); if (!e) return;
      const p = S.parts.find((x) => x.evenement_id === e.id && x.jeton);
      if (!p) { S.visio = { id: e.id, message: 'Inscription introuvable sur ce téléphone : inscrivez-vous pour recevoir le lien.' }; rendre(false); return; }
      const w = window.open('', '_blank');   // ouvert tout de suite (sinon bloqué), rempli quand le lien arrive
      let r = null; try { r = await D.lienVisio(e.id, p.jeton); } catch (x) { r = { lien: null, raison: 'erreur' }; }
      if (r && r.lien) {
        if (w) { try { w.opener = null; w.location.href = r.lien; } catch (x) { /* fenêtre fermée */ } }
        S.visio = { id: e.id, lien: r.lien };
      } else {
        if (w) try { w.close(); } catch (x) { /* déjà fermée */ }
        S.visio = { id: e.id, message: ({ termine: 'Le webinaire est terminé.', pas_de_lien: "L'organisateur n'a pas encore ajouté le lien de connexion. Réessayez un peu plus tard.",
          invalide: 'Cette inscription n\'est plus valable (annulée ?). Contactez l\'organisateur.' })[r && r.raison] || 'Connexion impossible : vérifiez votre réseau et réessayez.' };
      }
      rendre(false);
    }
    else if (a === 'quiz-recommencer') { S.quiz = null; rendre(true); }
    else if (a === 'effacer-local') {
      if (b.dataset.confirme !== '1') { b.dataset.confirme = '1'; b.textContent = 'Confirmer : tout effacer de ce téléphone'; return; }
      if (carteEtat.suivi) await arreterPosition();   // partage de position arrêté avant d'annoncer l'effacement
      // Toutes les données de l'appli sur ce téléphone (y compris l'identifiant d'appareil et les préférences du visuel)
      ['odc_mes', 'odc_moi', 'odc_don', 'odc_parts', 'odc_cands', 'odc_quiz', 'odc_profil', 'odc_vu', 'odc_photo', 'odc_genre_visuel', 'odc_appareil'].forEach((k) => stockage.effacer(k));
      try { Object.keys(sessionStorage).filter((k) => /^odc_/.test(k)).forEach((k) => sessionStorage.removeItem(k)); } catch (e) { /* stockage indisponible */ }
      Object.assign(S, { profil: null, mes: [], moi: null, don: null, parts: [], cands: [], quizFaits: {}, consult: null, benevoleFait: null, cadre: null, billetEtat: {} });
      toast('Vous êtes déconnecté : données effacées de ce téléphone'); rendre(true);
    }
    else if (a === 'ev-nouveau') { S.adm.evEdit = 'nouveau'; majAdm(); window.scrollTo(0, 0); }
    else if (a === 'ev-modifier') { S.adm.evEdit = b.dataset.id; majAdm(); window.scrollTo(0, 0); }
    else if (a === 'ev-annuler') { S.adm.evEdit = null; majAdm(); }
    else if (a === 'ev-participants') { S.adm.parEv = b.dataset.id; S.adm.onglet = 'participations'; rendre(false); }
    else if (a === 'gr-nouveau') { S.adm.grEdit = 'nouveau'; majAdm(); }
    else if (a === 'gr-modifier') { S.adm.grEdit = b.dataset.id; majAdm(); }
    else if (a === 'gr-annuler') { S.adm.grEdit = null; majAdm(); }
    else if (a === 'ct-nouveau') { S.adm.ctEdit = 'nouveau'; majAdm(); window.scrollTo(0, 0); }
    else if (a === 'ct-modifier') { S.adm.ctEdit = b.dataset.id; majAdm(); window.scrollTo(0, 0); }
    else if (a === 'ct-annuler') { S.adm.ctEdit = null; majAdm(); }
    else if (['ev-supprimer', 'gr-supprimer', 'ct-supprimer'].includes(a)) {
      if (b.dataset.confirme !== '1') { b.dataset.confirme = '1'; b.textContent = 'Confirmer la suppression'; return; }
      try {
        if (a === 'ev-supprimer') await D.supprimerEvenement(b.dataset.id);
        if (a === 'gr-supprimer') await D.supprimerGroupe(b.dataset.id);
        if (a === 'ct-supprimer') await D.supprimerContenu(b.dataset.id);
        toast('Supprimé'); await admCharger();
      } catch (e) { toast(e.message); }
    }
    else if (a === 'scan') demarrerScan();
    else if (a === 'scan-pt') { clearTimeout(S.ptRelance); demarrerScan(surPointage); }
    else if (a === 'pt-deconnexion') { clearTimeout(S.ptRelance); arreterScan(); oublierCompteLocal(); try { await D.deconnexion(); } catch (x) { /* déjà déconnecté */ } S.pointeur = false; S.staff = false; S.org = null; S.ptResume = null; S.ptRefus = null; S.ptDernier = null; rendre(true); }
    else if (a === 'part-autre') { S.partFaite = null; rendre(false); }
    else if (a === 'don-autre') { if (S.donsFaits) delete S.donsFaits[S.evSel]; rendre(false); }
    else if (a === 'partager-wa') {
      const e = S.evContext; if (!e || !e.slug) return;
      if (!(await partagerFichier(S.affiche && S.affiche.slug === e.slug ? S.affiche.fichier : null, e))) ouvrirWhatsApp(e);
    }
    else if (a === 'cadre-genre') {
      if (!S.cadre) return; S.cadre.genre = b.dataset.genre === 'f' ? 'f' : 'm'; stockage.ecrire('odc_genre_visuel', S.cadre.genre);
      const y = window.scrollY; rendre(false); window.scrollTo(0, y);
    }
    else if (a === 'cadre-partager' || a === 'cadre-telecharger') {
      const e = S.evContext; if (!e || !S.cadre) return;
      if (!S.cadre.img) { toast('Ajoutez d\'abord votre photo (selfie ou galerie).'); return; }
      let blob = S.cadre.blob;
      if (!blob) { const cv = document.getElementById('cadre-canvas'); blob = cv ? await new Promise((ok) => { try { cv.toBlob(ok, 'image/jpeg', 0.9); } catch (x) { ok(null); } }) : null; }
      if (!blob) { toast("L'image n'a pas pu être créée sur ce téléphone : réessayez, ou faites une capture d'écran de l'aperçu."); return; }
      const nom = 'je-serai-la-' + e.slug + '.jpg';
      if (a === 'cadre-partager' && await partagerFichier(new File([blob], nom, { type: 'image/jpeg' }), e)) return;
      telecharger(blob, nom);
      toast(a === 'cadre-partager' ? 'Image enregistrée : ajoutez-la à votre statut WhatsApp.' : 'Image enregistrée dans vos téléchargements.');
      if (a === 'cadre-partager') setTimeout(() => ouvrirWhatsApp(e), 600);
    }
    else if (a === 'scan-stop') arreterScan();
    else if (a === 'supprimer-annonce') { b.disabled = true; try { await D.supprimerAnnonce(b.dataset.id); toast('Actualité supprimée'); await admCharger(); } catch (e) { toast(e.message); b.disabled = false; } }
    else if (a === 'vider-resultats') {
      if (b.dataset.confirme !== '1') { b.dataset.confirme = '1'; b.textContent = 'Confirmer : tout effacer'; return; }
      try { await D.viderResultats(); toast('Résultats effacés'); await admCharger(); } catch (e) { toast(e.message); }
    }
    else if (a === 'recharger') { S.consult = null; rendre(false); }
    else if (a === 'don-montant') { S.donMontant = Number(b.dataset.v); const f = vue.querySelector('form[data-form="don"]'); const tel = f ? f.elements.telephone.value : ''; const nom = f ? f.elements.nom.value : ''; rendre(false); const g = vue.querySelector('form[data-form="don"]'); if (g) { g.elements.telephone.value = tel; g.elements.nom.value = nom; } }
    else if (a === 'nouveau-don') { S.don = null; stockage.effacer('odc_don'); rendre(true); }
    else if (a === 'qte') {
      const id = b.dataset.id; const l = S.panier[id] || { qte: 0, taille: 'M' };
      l.qte = Math.max(0, Math.min(10, l.qte + Number(b.dataset.d))); S.panier[id] = l; rendreBoutique();
    }
    else if (a === 'compte-renvoyer') { if (S.cptAttente && D.renvoyerConfirmation) { try { await D.renvoyerConfirmation(S.cptAttente); S.cptRenvoye = true; toast('E-mail de confirmation renvoyé'); } catch (x) { toast(x.message); } rendre(false); } }
    else if (a === 'imprimer-billet') { const p = b.closest('.pass-ev'); if (p) { document.querySelectorAll('.pass-a-imprimer').forEach((x) => x.classList.remove('pass-a-imprimer')); p.classList.add('pass-a-imprimer'); window.addEventListener('afterprint', () => p.classList.remove('pass-a-imprimer'), { once: true }); window.print(); } }
    else if (a === 'ajouter-agenda') { const e = S.evContext || (S.evs || []).find((x) => x.id === S.evSel); if (e) telechargerIcs(e); }
    else if (a === 'pt-file-vu') { S.ptFileRefus = []; const z = document.getElementById('pt-file'); if (z) z.innerHTML = htmlFile(); }
    else if (a === 'ex-plus') { const avant = Math.max(24, S.exNb || 24); S.exNb = avant + 24; const r = document.getElementById('ex-res'); if (r) { r.innerHTML = exResultats(); const c = r.querySelectorAll('.ex-grille > *')[avant]; const f = c && (c.matches('a,button') ? c : c.querySelector('a,button')); if (f) f.focus(); } }
    else if (a === 'une-defiler') { const c = document.getElementById('une-carrousel'); if (c) c.scrollBy({ left: Number(b.dataset.d) * c.clientWidth * 0.8, behavior: 'smooth' }); }
    else if (a === 'taille') { S.panier[b.dataset.id].taille = b.dataset.t; rendreBoutique(); }
    else if (a === 'nouvelle-commande') { S.commandeFaite = null; S.panier = {}; rendre(true); }
    else if (a === 'adm-onglet') { if (scan) arreterScan(); S.adm.onglet = b.dataset.k; rendre(false); }
    else if (a === 'adm-equipe') { const id = b.dataset.id; S.adm.equipeConf = null; S.adm.equipeEv = S.adm.equipeEv === id ? null : id; if (S.adm.equipeEv) chargerEquipe(id); else majAdm(); }
    else if (a === 'adm-invitation-annuler') {
      try { await avecMfa(() => D.annulerInvitation(b.dataset.inv)); toast('Invitation annulée : le lien ne fonctionne plus'); }
      catch (err) { toast(err.message); }
      if (S.adm.invitLien) S.adm.invitLien = null; chargerEquipe(b.dataset.id);
    }
    else if (a === 'adm-equipe-retirer-demande') { S.adm.equipeConf = b.dataset.user; majAdm(); }
    else if (a === 'adm-equipe-non') { S.adm.equipeConf = null; majAdm(); }
    else if (a === 'adm-equipe-retirer') {
      try { await avecMfa(() => D.retirerEquipe(b.dataset.id, b.dataset.user)); toast('Personne retirée de l\'équipe'); }
      catch (err) { toast(err.message); }
      S.adm.equipeConf = null; chargerEquipe(b.dataset.id);
    }
    else if (a === 'copier-texte') {
      const t = b.dataset.texte || ''; const l = b.dataset.libelle || 'Copié';
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast(l)).catch(() => toast('Copie impossible : ' + t));
    }
    else if (a === 'copier-lien') {
      const l = b.dataset.lien;
      (navigator.clipboard ? navigator.clipboard.writeText(l) : Promise.reject()).then(() => toast('Lien copié')).catch(() => toast('Copie impossible. Lien : ' + l));
    }
    else if (a === 'adm-lien-copier') {
      const l = b.dataset.lien;
      (navigator.clipboard ? navigator.clipboard.writeText(l) : Promise.reject()).then(() => toast('Lien organisateur copié')).catch(() => toast('Copie impossible. Lien : ' + l));
    }
    else if (a === 'adm-charger') admCharger();
    else if (a === 'adm-anonymiser') { S.adm.anonConfirm = true; majAdm(); }
    else if (a === 'adm-anonymiser-non') { S.adm.anonConfirm = false; majAdm(); }
    else if (a === 'adm-anonymiser-ok') {
      S.adm.anonConfirm = false;
      avecMfa(() => D.anonymiserInscriptions()).then((n) => { toast(`Coordonnées effacées pour ${n} inscription(s).`); admCharger(); }).catch((e) => { toast(e.message); majAdm(); });
    }
    else if (a === 'deconnexion') { await D.deconnexion(); oublierCompteLocal(); S.staff = false; S.adm.ins = []; S.org = null; S.pointeur = undefined; rendre(true); }
    else if (a === 'csv') csv(b.dataset.k);
    else if (a === 'reessayer-liste' && ['groupes', 'contenus', 'impact'].includes(b.dataset.cle)) { const k = b.dataset.cle; S[k + 'Err'] = null; S[k + 'Charge'] = false; rendre(false); }
    else if (a === 'recharger-confirmation') { S.consult = null; rendre(false); }
    else if (a === 'refus') { S.adm.refus = b.dataset.id; document.getElementById('adm-liste').innerHTML = admVerification(); }
    else if (a === 'refus-non') { S.adm.refus = null; document.getElementById('adm-liste').innerHTML = admVerification(); }
    else if (['valider', 'annuler', 'retrait', 'valider-don', 'annuler-don'].includes(a)) {
      b.disabled = true;
      try {
        if (a === 'valider') { const n = await avecMfa(() => D.validerPaiement(b.dataset.id)); toast(`Paiement validé · dossard ${n}`); }
        if (a === 'annuler') { await avecMfa(() => D.annulerInscription(b.dataset.id)); toast('Inscription annulée'); }
        if (a === 'retrait') {
          // Remise : rapide (agent d'accueil). Annulation d'une remise : correction sensible → double authentification.
          if (b.dataset.v === '1') { await D.retrait(b.dataset.id, true); toast('Dossard remis'); }
          else { await avecMfa(() => D.retrait(b.dataset.id, false)); toast('Retrait annulé'); }
        }
        if (a === 'valider-don') { await avecMfa(() => D.validerDon(b.dataset.id)); toast('Don validé et ajouté au Fonds'); }
        if (a === 'annuler-don') { await avecMfa(() => D.annulerDon(b.dataset.id)); toast('Don annulé'); }
        await admCharger();
      } catch (e) { toast(e.message); b.disabled = false; }
    }
  });

  function rendreBoutique() { const y = window.scrollY; const vals = {}; const f = vue.querySelector('form[data-form="commande"]'); if (f) Object.assign(vals, Object.fromEntries(new FormData(f))); rendre(false); const g = vue.querySelector('form[data-form="commande"]'); if (g) for (const [k, v] of Object.entries(vals)) if (g.elements[k]) g.elements[k].value = v; window.scrollTo(0, y); }

  document.addEventListener('input', (ev) => {
    const t = ev.target;
    if (t.dataset.cadre === 'zoom' && S.cadre) { S.cadre.zoom = parseFloat(t.value) || 1; dessinerCadre(); return; }
    if (t.dataset.cadre === 'prenom' && S.cadre) { S.cadre.prenom = t.value.slice(0, 40); dessinerCadre(); return; }
    if (t.dataset.ex) S.exNb = 24;
    if (t.dataset.ex === 'exQ') { S.exQ = t.value.slice(0, 80); const r = document.getElementById('ex-res'); if (r) r.innerHTML = exResultats(); return; }
    if (t.dataset.hub === 'q') {
      S.hubQ = t.value.slice(0, 80); S.hubTout = false;
      const r = document.getElementById('hub-res'); if (r) r.innerHTML = hubCatalogue();
      const o = document.getElementById('hub-orgs-zone'); if (o) o.innerHTML = hubOrganisations();
      return;
    }
    if (t.dataset.filtre === 'retrait') { S.adm.r = t.value; document.getElementById('adm-liste').innerHTML = admRetrait(); return; }
    if (t.dataset.filtre === 'vq' || t.dataset.filtre === 'vop') { S.adm[t.dataset.filtre] = t.value; document.getElementById('adm-liste').innerHTML = admVerification(); return; }
    if (t.dataset.filtre === 'parEv' || t.dataset.filtre === 'candType') return;
    if (t.dataset.filtre) { S.adm[t.dataset.filtre] = t.value; document.getElementById('adm-liste').innerHTML = admListe(); return; }
    if (t.name === 'nom_attestation') { S.nomAttestation = t.value.slice(0, 80); const n = document.querySelector('[data-nom-attestation]'); if (n) n.textContent = S.nomAttestation || 'Votre nom'; return; }
  });

  // ---------- Double authentification à la volée (actions sensibles de l'équipe, migration 037) ----------
  // Le serveur refuse l'action si le code n'a pas été présenté depuis 15 minutes : on le demande alors
  // dans une petite fenêtre, on le vérifie auprès de Supabase, puis on relance la même action une fois.
  function demanderCodeMfa() {
    return new Promise((ok) => {
      const fond = document.createElement('div'); fond.className = 'mfa-fond';
      fond.innerHTML = `<form class="mfa-boite carte pile" role="dialog" aria-modal="true" aria-labelledby="mfa-titre" novalidate>
        <b id="mfa-titre">Double authentification</b>
        <p class="note" style="margin:0">Action protégée : entrez le code de votre application d'authentification. Il ne sera plus demandé pendant 15 minutes.</p>
        <label class="champ">Code à 6 chiffres<input name="code_mfa" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}"></label>
        <p class="erreur" role="alert" hidden></p>
        <div class="grille2"><button class="btn contour" type="button" data-mfa-non>Annuler</button><button class="btn" type="submit">Confirmer</button></div>
      </form>`;
      const rendreFocus = pieger(fond);
      const fin = (v) => { fond.remove(); document.removeEventListener('keydown', echap); rendreFocus(); ok(v); };
      const echap = (e) => { if (e.key === 'Escape') fin(null); };
      document.addEventListener('keydown', echap);
      fond.querySelector('[data-mfa-non]').addEventListener('click', () => fin(null));
      fond.querySelector('form').addEventListener('submit', (e) => {
        e.preventDefault(); e.stopPropagation();
        const c = fond.querySelector('input').value.replace(/\s/g, '');
        if (!/^\d{6}$/.test(c)) { const er = fond.querySelector('.erreur'); er.textContent = 'Le code a 6 chiffres.'; er.hidden = false; return; }
        fin(c);
      });
      document.body.appendChild(fond); setTimeout(() => fond.querySelector('input').focus(), 30);
    });
  }
  // Pas encore de double authentification : on l'active ici même (QR code ou clé à copier dans
  // l'application d'authentification, puis premier code). Le compte est alors confirmé pour 15 minutes.
  async function demanderActivationMfa() {
    const f = await D.activerMfaDebut();
    return new Promise((ok) => {
      const fond = document.createElement('div'); fond.className = 'mfa-fond';
      fond.innerHTML = `<form class="mfa-boite carte pile" role="dialog" aria-modal="true" aria-labelledby="mfa-titre" novalidate>
        <b id="mfa-titre">Activer la double authentification</b>
        <p class="note" style="margin:0">Une seule fois pour ce compte. Dans Google Authenticator, Microsoft Authenticator ou une application semblable : ajoutez un compte, scannez ce code (ou copiez la clé), puis entrez le code à 6 chiffres affiché.</p>
        ${/^data:image\//.test(f.qr || '') ? `<img class="mfa-qr" alt="QR code à scanner avec l'application d'authentification" src="${esc(f.qr)}">` : ''}
        ${/^otpauth:\/\//.test(f.uri || '') ? `<a class="btn contour petit" href="${esc(f.uri)}">Ouvrir l'application d'authentification (sur ce téléphone)</a>` : ''}
        <label class="champ">Clé à copier si vous ne pouvez pas scanner<input readonly value="${esc(f.secret || '')}" data-selectionner></label>
        <label class="champ">Code à 6 chiffres<input name="code_mfa" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}"></label>
        <p class="erreur" role="alert" hidden></p>
        <div class="grille2"><button class="btn contour" type="button" data-mfa-non>Annuler</button><button class="btn" type="submit">Activer</button></div>
      </form>`;
      const rendreFocus = pieger(fond);
      const fin = (v) => { fond.remove(); document.removeEventListener('keydown', echap); rendreFocus(); ok(v); };
      const echap = (e) => { if (e.key === 'Escape') fin(false); };
      document.addEventListener('keydown', echap);
      fond.querySelector('[data-mfa-non]').addEventListener('click', () => fin(false));
      fond.querySelector('form').addEventListener('submit', async (e) => {
        e.preventDefault(); e.stopPropagation();
        const er = fond.querySelector('.erreur'); const bt = fond.querySelector('button[type=submit]');
        bt.disabled = true;
        try { await D.activerMfaFin(f.id, fond.querySelector('input[name=code_mfa]').value); toast('Double authentification activée'); fin(true); }
        catch (err) { er.textContent = err.utilisateur ? err.message : 'Activation impossible. Réessayez.'; er.hidden = false; bt.disabled = false; }
      });
      document.body.appendChild(fond); setTimeout(() => fond.querySelector('input[name=code_mfa]').focus(), 30);
    });
  }
  const estDemandeMfa = (e) => /double authentification|Reconfirmez votre code MFA|code à 6 chiffres/i.test(String((e && e.message) || ''));
  // Action protégée : on la tente directement ; le code n'est demandé que si le serveur l'exige
  // (pas de confirmation depuis 15 minutes), et la double authentification s'active ici si besoin.
  async function avecMfa(action) {
    try { return await action(); } catch (e) {
      if (!estDemandeMfa(e) || !D.confirmerMfa) throw e;
      const etat = D.etatMfa ? await D.etatMfa().catch(() => ({ actif: true })) : { actif: true };
      if (!etat.actif) {
        if (!(await demanderActivationMfa())) throw new Error('Action annulée : la double authentification est nécessaire pour cette action.');
      } else {
        const code = await demanderCodeMfa();
        if (!code) throw new Error('Action annulée : le code de double authentification est demandé pour cette action.');
        await D.confirmerMfa(code);
      }
      return action();
    }
  }

  document.addEventListener('change', async (ev) => {
    const t = ev.target;
    if (t.dataset && ['exVille', 'exType', 'exQuand'].includes(t.dataset.ex)) { S[t.dataset.ex] = t.value; S.exNb = 24; const r = document.getElementById('ex-res'); if (r) r.innerHTML = exResultats(); return; }
    if (t.matches && t.matches('input[data-cadre-photo]') && t.files && t.files[0] && S.cadre) {
      // Lecture locale uniquement : l'image n'est envoyée nulle part.
      // Les photos de téléphone (12 Mpx et plus) sont réduites à 1 600 px : le visuel reste net et la mémoire tient sur les petits téléphones.
      const url = URL.createObjectURL(t.files[0]); const im = new Image();
      im.onload = () => {
        URL.revokeObjectURL(url);
        let src = im; const cote = Math.max(im.naturalWidth || im.width, im.naturalHeight || im.height);
        if (cote > 1600) {
          const k = 1600 / cote; const c = document.createElement('canvas');
          c.width = Math.round((im.naturalWidth || im.width) * k); c.height = Math.round((im.naturalHeight || im.height) * k);
          try { c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); src = c; } catch (e) { src = im; }
        }
        S.cadre.img = src; S.cadre.zoom = 1; S.cadre.dx = 0; S.cadre.dy = 0; const z = vue.querySelector('[data-cadre=zoom]'); if (z) z.value = 1;
        const ap = vue.querySelector('.cadre-apercu'); if (ap) ap.classList.add('avec-photo');
        vue.querySelectorAll('label.fichier.j').forEach((l) => { l.classList.remove('j'); l.classList.add('clair'); });
        dessinerCadre();
      };
      im.onerror = () => { URL.revokeObjectURL(url); toast('Image illisible : essayez une autre photo (JPEG ou PNG).'); }; im.src = url; t.value = '';
      return;
    }
    if (t.matches && t.matches('input[data-photo-pub]') && t.files && t.files[0]) {
      const f = vue.querySelector('form[data-form="publication"]'); const vals = f ? Object.fromEntries(new FormData(f)) : {};
      try { const r = await preparerPhoto(t.files[0]); S.pubPhoto = r; S.pubApercu = r.dataUrl; } catch (e) { toast('Image illisible'); return; }
      rendre(false);
      const g = vue.querySelector('form[data-form="publication"]');
      if (g) for (const [k, v] of Object.entries(vals)) { const el = g.elements[k]; if (el && el.type !== 'file') { if (el.type === 'checkbox') el.checked = v === 'on'; else el.value = v; } }
      return;
    }
    if (t.matches && t.matches('input[data-photo]') && t.files && t.files[0]) {
      try {
        const img = new Image(); const url = URL.createObjectURL(t.files[0]);
        await new Promise((ok, ko) => { img.onload = ok; img.onerror = ko; img.src = url; });
        const c = document.createElement('canvas'); const cote = 240; c.width = c.height = cote;
        const k = Math.min(img.width, img.height); c.getContext('2d').drawImage(img, (img.width - k) / 2, (img.height - k) / 2, k, k, 0, 0, cote, cote);
        stockage.ecrire('odc_photo', c.toDataURL('image/jpeg', 0.8)); URL.revokeObjectURL(url); rendre(false);
      } catch (e) { toast('Image illisible'); }
      return;
    }
    if (t.dataset.filtre === 'parEv' || t.dataset.filtre === 'candType') { S.adm[t.dataset.filtre] = t.value; majAdm(); return; }
    if (CRE && t.dataset.actionChange && t.dataset.actionChange.indexOf('cre-') === 0 && CRE.change(t)) return;
    if (t.dataset.actionChange === 'statut-participation') {
      try { await D.majParticipation(t.dataset.id, t.value); toast('Présence mise à jour'); await admCharger(); } catch (e) { toast(e.message); }
    }
    if (t.dataset.actionChange === 'statut-candidature') {
      try { await D.majCandidature(t.dataset.id, t.value); toast('Suivi mis à jour'); await admCharger(); } catch (e) { toast(e.message); }
    }
    if (t.dataset.actionChange === 'statut-benevole') {
      try { await D.majBenevole(t.dataset.id, t.value); toast('Statut mis à jour'); await admCharger(); } catch (e) { toast(e.message); }
    }
    if (t.dataset.actionChange === 'statut-commande') {
      try { await avecMfa(() => D.majCommande(t.dataset.id, t.value)); toast('Statut mis à jour'); await admCharger(); } catch (e) { toast(e.message); }
    }
  });

  // ---------------------------------------------------------------
  // Formulaires
  // ---------------------------------------------------------------
  // Barre de l'ordinateur : la recherche ouvre « Trouver un événement » avec le texte saisi.
  document.addEventListener('submit', (ev) => {
    const f = ev.target; if (!f.matches || !f.matches('form[data-pc-cherche]')) return;
    ev.preventDefault(); S.exQ = String(new FormData(f).get('q') || '').slice(0, 80);
    if (route() === 'explorer') rendre(false); else location.hash = 'explorer';
  });
  document.addEventListener('submit', async (ev) => {
    const f = ev.target; const type = f.dataset.form; if (!type) return;
    ev.preventDefault();
    if (f.classList.contains('charge')) return;   // envoi déjà en cours : pas de double soumission (Entrée, double clic)
    const err = f.querySelector('.erreur'); const btn = f.querySelector('[type=submit]');
    const v = Object.fromEntries(new FormData(f));
    const echec = (m) => { if (err) err.textContent = m; if (btn) btn.disabled = false; f.classList.remove('charge'); };
    if (err) err.textContent = '';
    const manquant = [...f.querySelectorAll('[required]')].find((el) => (el.type === 'checkbox' ? !el.checked : !String(el.value).trim()));
    if (manquant) { manquant.focus(); return echec(manquant.type === 'checkbox' ? 'Merci de cocher les cases obligatoires.' : 'Merci de remplir tous les champs obligatoires.'); }
    if (btn) btn.disabled = true; f.classList.add('charge');
    try {
      if (MDP && type.indexOf('mdp-') === 0) {
        await MDP.soumettre(type, f, v, echec);
      } else if (ORG && type.indexOf('org-') === 0) {
        await ORG.soumettre(type, f, v, echec);
      } else if (CRE && type.indexOf('cre-') === 0) {
        await CRE.soumettre(type, f, v, echec);
      } else if (REJ && type.indexOf('rej-') === 0) {
        await REJ.soumettre(type, f, v, echec);
      } else if (type === 'adm-invitation') {
        const r = await avecMfa(() => D.creerInvitation(f.dataset.id, v.role, String(v.email || '').trim() || null));
        S.adm.invitLien = { id: f.dataset.id, url: location.origin + location.pathname + '?invitation=' + r.jeton, role: v.role, expire_le: r.expire_le };
        await chargerEquipe(f.dataset.id); return;
      } else if (type === 'adm-equipe') {
        const mdp = String(v.password || '');
        if (mdp && !/^(?=.*[A-Za-z])(?=.*\d)[\s\S]{12,72}$/.test(mdp)) return echec('Mot de passe : 12 à 72 caractères, avec lettres et chiffres.');
        const r = await avecMfa(() => D.creerAccesEquipe({ evenement_id: f.dataset.id, email: String(v.email).trim(), role: v.role, password: mdp || null }));
        toast(r.cree ? 'Compte créé et ajouté à l\'équipe' : 'Compte existant ajouté à l\'équipe (mot de passe inchangé)');
        await chargerEquipe(f.dataset.id); return;
      } else if (type === 'ins1') {
        if (!window.ODC_DATA.telValide(v.telephone) || !window.ODC_DATA.telValide(v.urgence_tel)) return echec('Vérifiez les numéros de téléphone (8 à 15 chiffres).');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email || '')) return echec("L'adresse e-mail n'est pas valide.");
        S.insData = v; S.insEtape = 2; cleEnvoi(); rendre(true); return;
      }
      if (type === 'inscription') {
        const don = 0; // Fonds retiré de l'application publique (décision du 23/12/2026)
        const P = S.insData || {};
        if (!P.nom) { S.insEtape = 1; rendre(true); return; }
        const r = await D.creerInscription({ lier_compte: !!S.cpt,
          nom: P.nom, prenom: P.prenom, telephone: P.telephone, email: P.email, date_naissance: P.date_naissance, sexe: P.sexe,
          distance: S.choix.distance, categorie: S.choix.categorie, urgence_nom: P.urgence_nom, urgence_tel: P.urgence_tel, consentement: true,
          consentement_parental: v.consentement_parental === 'on', consentement_version: CONSENTEMENT_VERSION, don,
          taille_tshirt: S.choix.taille, cle_envoi: cleEnvoi(),
          reglement: v.reglement === 'on', reglement_version: REGLEMENT_VERSION
        });
        S.cleEnvoi = null; cleSession.effacer();
        ajouterMoi({ reference: r.reference, telephone: P.telephone, prenom: P.prenom });
        S.insData = null; S.insEtape = 1;
        S.choix.don = 0;
        toast(`Inscription enregistrée · référence ${r.reference}`);
        location.hash = 'paiement';
        chargerEtat();
      } else if (type === 'declarer') {
        const tx = String(v.tx || '').trim();
        if (tx.length < 4) return echec("L'identifiant de transaction semble incomplet.");
        if (f.dataset.type === 'don') {
          await D.declarerDon(f.dataset.ref, f.dataset.tel, S.op, tx);
          S.don.etape = 'fait'; stockage.ecrire('odc_don', S.don); rendre(true);
        } else {
          await D.declarerPaiement(f.dataset.ref, f.dataset.tel, S.op, tx);
          S.consult = null; toast('Paiement déclaré, merci !'); location.hash = 'confirmation'; if (route() === 'confirmation') rendre(true);
        }
      } else if (type === 'retrouver') {
        const r = await D.consulter(v.reference, v.telephone);
        if (!r) return echec('Aucune inscription ne correspond. Vérifiez la référence et le téléphone.');
        ajouterMoi({ reference: r.reference, telephone: v.telephone, prenom: r.prenom });
        S.consult = r; stockage.ecrire('odc_vu', true);
        if (route() === 'connexion') { toast(`Bienvenue ${r.prenom} !`); location.hash = 'dossard'; } else rendre(true);
      } else if (type === 'don') {
        const m = parseInt(v.montant, 10) || 0;
        if (m < 100) return echec('Le don minimum est de 100 FCFA.');
        if (!window.ODC_DATA.telValide(v.telephone)) return echec('Vérifiez le numéro de téléphone.');
        const r = await D.creerDon({ montant: m, nom: v.nom, telephone: v.telephone });
        S.don = { reference: r.reference, telephone: v.telephone, montant: r.montant, etape: 'payer' };
        stockage.ecrire('odc_don', S.don); rendre(true);
      } else if (type === 'commande') {
        if (!window.ODC_DATA.telValide(v.telephone)) return echec('Vérifiez le numéro de téléphone.');
        const articles = Object.entries(S.panier).filter(([, l]) => l.qte > 0).map(([id, l]) => {
          const a = C.boutique.articles.find((x) => x.id === id); return { id, qte: l.qte, taille: a && a.tailles ? l.taille : null };
        });
        if (!articles.length) return echec('Votre panier est vide.');
        S.commandeFaite = await D.creerCommande({ nom: v.nom, telephone: v.telephone, inscription_ref: v.inscription_ref, articles });
        S.panier = {}; rendre(true);
      } else if (type === 'benevole') {
        const missions = new FormData(f).getAll('missions');
        if (!missions.length) return echec('Choisissez au moins une mission.');
        if (!window.ODC_DATA.telValide(v.telephone)) return echec('Le numéro de téléphone est obligatoire : vérifiez-le.');
        if (!emailValide(v.email)) return echec("L'adresse e-mail est obligatoire : vérifiez-la.");
        S.benevoleFait = await D.creerBenevole({ nom: v.nom, prenom: v.prenom, telephone: v.telephone, email: v.email, ville: v.ville,
          missions, disponibilites: [v.evenement ? 'Événement : ' + v.evenement : 'Tous les événements', ...new FormData(f).getAll('dispo')].join(' · ').slice(0, 300), taille_tshirt: v.taille_tshirt || null });
        rendre(true);
      } else if (type === 'resultats') {
        S.resTout = false; await chercherResultats(String(v.q || '').trim()); rendre(false);
      } else if (type === 'annonce') {
        await D.publierAnnonce(v.titre, v.texte); toast('Actualité publiée'); await admCharger();
      } else if (type === 'import-resultats') {
        let texteBrut = String(v.lignes || '');
        const fichier = f.elements.fichier && f.elements.fichier.files[0];
        if (fichier) texteBrut += '\n' + await fichier.text();
        const { lignes, rejets } = lireTemps(texteBrut);
        if (!lignes.length) return echec('Aucune ligne valide. Format attendu : 1;1:05:42');
        const n = await D.importerResultats(lignes);
        toast(`${n} temps importés${rejets.length ? ` · ${rejets.length} ligne(s) ignorée(s)` : ''}`);
        await admCharger();
        if (rejets.length) { const e2 = document.querySelector('form[data-form="import-resultats"] .erreur'); if (e2) e2.textContent = 'Lignes ignorées : ' + rejets.slice(0, 8).join(' | '); }
      } else if (type === 'compte-creer') {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email || '')) return echec("L'adresse e-mail n'est pas valide.");
        if (!/^(?=.*[A-Za-z])(?=.*\d)[\s\S]{12,72}$/.test(String(v.mdp || ''))) return echec('Mot de passe : au moins 12 caractères, avec lettres et chiffres.');
        if (!window.ODC_DATA.telValide(v.telephone)) return echec('Le numéro de téléphone est obligatoire : vérifiez-le (avec l’indicatif du pays).');
        if (!v.consentement) return echec('Cochez la case d’accord pour créer le compte.');
        S.profil = { prenom: v.prenom.trim(), nom: v.nom.trim(), telephone: (v.telephone || '').trim(), ville: (v.ville || '').trim() };
        stockage.ecrire('odc_profil', S.profil); stockage.ecrire('odc_vu', true);
        const r = await D.compteCreer(v.email, v.mdp);
        if (r && r.session) {
          await D.enregistrerMonProfil(S.profil); await lireCompte();
          toast(`Bienvenue ${S.profil.prenom} !`); location.hash = 'profil';
        } else { S.cptAttente = v.email.trim(); rendre(true); }
      } else if (type === 'compte-connexion') {
        await D.compteConnexion(v.email, v.mdp);
        S.cptAttente = null; stockage.ecrire('odc_vu', true);
        await lireCompte();
        if (S.cpt && !S.cpt.profil && S.profil && S.profil.prenom && S.profil.nom) { try { await D.enregistrerMonProfil(S.profil); } catch (e) { /* profil incomplet */ } }
        toast(S.profil && S.profil.prenom ? `Bonjour ${S.profil.prenom} !` : 'Connecté'); location.hash = 'profil';
      } else if (type === 'mon-profil') {
        if (!String(v.prenom || '').trim() || !String(v.nom || '').trim()) return echec('Prénom et nom sont obligatoires.');
        if (!window.ODC_DATA.telValide(v.telephone)) return echec('Vérifiez le numéro de téléphone (avec l’indicatif du pays).');
        const p = { prenom: v.prenom.trim(), nom: v.nom.trim(), telephone: v.telephone.trim(), ville: (v.ville || '').trim() };
        await D.enregistrerMonProfil(p); S.profil = Object.assign({}, S.profil || {}, p); stockage.ecrire('odc_profil', S.profil);
        await lireCompte(); toast('Informations enregistrées'); rendre(false);
      } else if (type === 'mon-mdp') {
        if (!/^(?=.*[A-Za-z])(?=.*\d)[\s\S]{12,72}$/.test(String(v.mdp || ''))) return echec('Mot de passe : au moins 12 caractères, avec lettres et chiffres.');
        if (v.mdp !== v.mdp2) return echec('Les deux mots de passe ne sont pas identiques.');
        await D.changerMotDePasse(v.mdp, v.ancien); toast('Mot de passe changé'); f.reset(); f.closest('details').open = false;
      } else if (type === 'mon-email') {
        if (!emailValide(v.email)) return echec("L'adresse e-mail n'est pas valide.");
        await D.changerEmail(v.email.trim(), v.ancien); f.reset();
        const e2 = f.querySelector('.erreur'); if (e2) { e2.style.color = 'var(--vert)'; e2.textContent = 'Lien envoyé : ouvrez-le depuis la nouvelle adresse pour confirmer le changement.'; }
      } else if (type === 'profil') {
        if (!window.ODC_DATA.telValide(v.telephone)) return echec('Vérifiez le numéro de téléphone.');
        S.profil = { prenom: v.prenom.trim(), nom: v.nom.trim(), telephone: v.telephone.trim(), ville: (v.ville || '').trim() };
        stockage.ecrire('odc_profil', S.profil); stockage.ecrire('odc_vu', true);
        toast(`Bienvenue ${S.profil.prenom} !`); location.hash = 'accueil';
      } else if (type === 'publication') {
        if (!S.pubPhoto) return echec('Ajoutez une photo.');
        await D.creerPublication({ appareil, auteur: v.auteur, ville: v.ville, categorie: v.categorie, evenement_id: v.evenement_id || null, texte: v.texte, lieu: v.lieu }, S.pubPhoto.blob, S.pubPhoto.dataUrl);
        S.pubFaite = true; S.pubPhoto = null; S.pubApercu = null; S.fil = null; rendre(true);
      } else if (type === 'commentaire') {
        const id = f.dataset.id;
        await D.commenter(id, appareil, prenomActuel() || 'Membre', v.texte);
        S.coms[id] = await D.commentaires(id); const x = (S.fil || []).find((o) => o.id === id); if (x) x.commentaires = S.coms[id].length; rendre(false);
      } else if (type === 'point') {
        const fd = new FormData(f); const p2 = Object.fromEntries(fd); p2.publie = fd.get('publie') === 'on'; p2.id = f.dataset.id || null;
        await D.enregistrerPoint(p2); S.adm.ptEdit = null; S.points = null; toast('Enregistré'); await admCharger();
      } else if (type === 'esp-participation') {
        if (!window.ODC_DATA.telValide(v.telephone)) return echec('Le numéro de téléphone est obligatoire : vérifiez-le.');
        if (!emailValide(v.email)) return echec("L'adresse e-mail est obligatoire : vérifiez-la.");
        await ESP.soumettre(f, v);
      } else if (type === 'contribution') {
        const e = (S.evs || []).find((x) => x.id === S.evSel) || S.evContext;
        if (!e || !estPrive(e)) return echec('Événement introuvable : rouvrez le lien d\'invitation.');
        const m = Number(String(v.montant || '').replace(',', '.'));
        if (!String(v.nom || '').trim()) return echec('Indiquez votre nom.');
        if (!(m > 0)) return echec('Indiquez un montant.');
        const moyens = Array.isArray(e.dons_moyens) ? e.dons_moyens : [];
        const k = Math.max(0, Math.min(Number(v.moyen) || 0, moyens.length - 1));
        await D.declarerContribution({ evenement_id: e.id, invitation: e.invitation, nom: v.nom, montant: m, message: v.message, moyen: moyens[k] ? moyens[k].type : null });
        S.donsFaits = S.donsFaits || {}; S.donsFaits[e.id] = { montant: m, i: k, nom: String(v.nom || '').trim() };
        toast('Merci ! Les organisateurs sont prévenus de votre don.'); rendre(false);
      } else if (type === 'participation') {
        if (!window.ODC_DATA.telValide(v.telephone)) return echec('Le numéro de téléphone est obligatoire : vérifiez-le.');
        if (!emailValide(v.email)) return echec("L'adresse e-mail est obligatoire : vérifiez-la (votre billet y est envoyé).");
        const e = S.evs.find((x) => x.id === S.evSel);
        const cats = e && Array.isArray(e.categories) ? e.categories : [];
        const cat = cats.find((c) => c.id === v.categorie) || null;
        if (cats.length && !cat) return echec('Choisissez une catégorie de billet.');
        // consentement : la case est obligatoire dans le formulaire ; le serveur en garde la date (033).
        const champs = { evenement_id: S.evSel, nom: v.nom, prenom: v.prenom, telephone: v.telephone, email: v.email, personnes: cat && cat.personnes ? cat.personnes : v.personnes, message: v.message, consentement: !!v.consentement, lier_compte: !!S.cpt };
        if (cat) champs.categorie = cat.id;
        if (e && estPrive(e)) champs.invitation = e.invitation;
        let ref, jeton = null;
        if (D.creerBillet) { const b = await D.creerBillet(champs); ref = b.reference; jeton = b.jeton; } else ref = await D.creerParticipation(champs);
        const n = cat && cat.personnes ? cat.personnes : Math.max(1, Math.min(parseInt(v.personnes, 10) || 1, 20));
        S.parts = [{ reference: ref, jeton, personnes: n, prenom: v.prenom, evenement_id: S.evSel, titre: e ? e.titre : '', compte: !!S.cpt, categorie: cat ? cat.nom : null }].concat(S.parts).slice(0, 50); stockage.ecrire('odc_parts', S.parts);
        S.partFaite = S.evSel; chargerEtat();
        // Petit retour au toucher sur téléphone quand l'inscription réussit (revue 2 n°60), si l'appareil le permet.
        try { if (navigator.vibrate && !matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate(60); } catch (x) { /* sans vibration */ }
        // Billet aussi envoyé par e-mail si une adresse a été donnée (sans bloquer l'inscription).
        if (jeton && v.email && D.envoyerBillet) {
          Promise.resolve(D.envoyerBillet(ref, jeton)).then((r) => { if (r && r.ok) toast('Billet envoyé aussi à ' + String(v.email).trim()); }).catch(() => {});
        }
        if (e && e.slug && S.evContext && S.evOnglet !== 'pass') location.hash = lienOnglet(e, 'pass'); else rendre(true);
      } else if (type === 'candidature') {
        if (!window.ODC_DATA.telValide(v.telephone)) return echec('Vérifiez le numéro de téléphone.');
        if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) return echec("L'adresse e-mail n'est pas valide.");
        const ref = await D.creerCandidature({ type: f.dataset.type, nom: v.nom, prenom: v.prenom, organisation: v.organisation, telephone: v.telephone, email: v.email, ville: v.ville, titre: v.titre, message: v.message });
        S.candFaite = { type: f.dataset.type, reference: ref }; S.cands = [S.candFaite].concat(S.cands).slice(0, 20); stockage.ecrire('odc_cands', S.cands); rendre(true);
      } else if (type === 'evenement') {
        const fd = new FormData(f); const p = Object.fromEntries(fd); p.publie = fd.get('publie') === 'on'; p.id = f.dataset.id || null;
        await D.enregistrerEvenement(p); S.adm.evEdit = null; toast('Enregistré'); await admCharger(); S.evs = null; chargerEtat();
      } else if (type === 'groupe') {
        const fd = new FormData(f); const p = Object.fromEntries(fd); p.publie = fd.get('publie') === 'on'; p.id = f.dataset.id || null;
        await D.enregistrerGroupe(p); S.adm.grEdit = null; S.groupes = null; toast('Enregistré'); await admCharger();
      } else if (type === 'contenu') {
        const fd = new FormData(f); const p = Object.fromEntries(fd); p.publie = fd.get('publie') === 'on'; p.id = f.dataset.id || null;
        if (p.type === 'quiz') { try { p.quiz = lireQuiz(p.quiz); } catch (e) { return echec(e.message); } if (!p.quiz.length) return echec('Ajoutez au moins une question.'); }
        else p.quiz = null;
        await D.enregistrerContenu(p); S.adm.ctEdit = null; S.contenus = null; toast('Enregistré'); await admCharger();
      } else if (type === 'connexion-pointage') {
        // Membre de l'organisation (scanner, admin…) ou équipe Odyssée : rôle vérifié pour CET événement.
        const role = D.connexionEquipe && S.evContext ? await D.connexionEquipe(v.email, v.mdp, S.evContext.id) : await D.connexion(v.email, v.mdp);
        if (role === 'lecteur') return echec("Ce compte peut consulter les inscrits, mais pas scanner les pass. Demandez un compte « accueil » à l'organisateur.");
        S.pointeur = true; S.ptResume = null; S.org = null; rendre(true);
      } else if (type === 'pointage-manuel') {
        await pointerCode(v.code, v.tel4); f.reset();
      } else if (type === 'connexion') {
        // Une seule session pour la console et les espaces organisateurs : on oublie les droits mémorisés
        // (sinon un espace ouvert avant la connexion redemanderait de se connecter).
        await D.connexion(v.email, v.mdp); S.staff = true; S.org = null; S.pointeur = undefined; rendre(true); admCharger();
      } else if (type === 'refus') {
        const motif = v.motif === 'autre' ? String(v.autre || '').trim() : v.motif;
        if (!motif || motif.length < 3) return echec('Indiquez le motif du refus.');
        await avecMfa(() => D.refuserPaiement(f.dataset.id, motif)); S.adm.refus = null;
        toast('Paiement refusé · le coureur verra le motif'); await admCharger();
      } else if (type === 'reglages') {
        const quota = parseInt(v.quota, 10);
        if (!Number.isInteger(quota) || quota < 0 || quota > 100000) return echec('Le quota doit être un nombre entre 0 et 100 000.');
        const delai = parseInt(v.delai, 10);
        if (!Number.isInteger(delai) || delai < 1 || delai > 720) return echec('Le délai pour payer doit être entre 1 et 720 heures.');
        let e = await D.reglerInscriptions(v.ouvertes === 'oui', quota, v.message);
        if (delai !== (e.delai_paiement_heures || 48)) e = await D.reglerDelaiPaiement(delai);
        if (S.etat) S.etat.inscriptions = e;
        toast(e.ouvertes ? `Inscriptions ouvertes · ${e.restantes.toLocaleString('fr-FR')} places restantes` : 'Inscriptions fermées');
        await admCharger();
      } else if (type === 'fonds') {
        await avecMfa(() => D.majFonds(Math.max(0, parseInt(v.collecte, 10) || 0), Math.max(0, parseInt(v.donateurs, 10) || 0)));
        toast('Fonds mis à jour'); await admCharger();
      }
    } catch (e) {
      let m = e.message || 'Une erreur est survenue. Réessayez.';
      if (type === 'inscription' && /^Connexion impossible/.test(m)) m += " Vous pouvez renvoyer sans crainte : l'inscription ne sera pas créée deux fois.";
      return echec(m);
    }
    if (btn) btn.disabled = false; f.classList.remove('charge');
  });

  // ---------------------------------------------------------------
  // Démarrage
  // ---------------------------------------------------------------
  if (D.mode === 'demo') {
    const bd = document.getElementById('bandeau-demo');
    bd.hidden = false;
    bd.innerHTML = 'Version de démonstration : les données restent sur cet appareil. <button type="button" id="reset-demo">Tout effacer</button>';
    document.getElementById('reset-demo').addEventListener('click', () => { D.reinitialiser(); S.fil = null; S.points = null; S.coms = {}; S.profil = null; stockage.effacer('odc_profil'); stockage.effacer('odc_vu'); S.moi = null; S.mes = []; stockage.effacer('odc_mes'); S.annonces = []; S.evs = null; S.parts = []; S.cands = []; S.quizFaits = {}; ['odc_parts', 'odc_cands', 'odc_quiz'].forEach((k) => stockage.effacer(k)); S.don = null; S.consult = null; S.staff = false; S.adm.ins = []; stockage.effacer('odc_moi'); stockage.effacer('odc_don'); toast('Démonstration remise à zéro'); location.hash = 'accueil'; rendre(true); chargerEtat(); });
  }
  (async () => {
    if (route() === 'admin') { try { S.staff = await D.session(); } catch (e) { S.staff = false; } }
    rendre(false);
    if (route() === 'admin' && S.staff) admCharger();
    if (route() === 'profil') majCompteEquipe();
    if (D.surSession && !S.sessionSuivie) {
      S.sessionSuivie = true;
      D.surSession(async (ev, uid) => {
        if (ev === 'SIGNED_OUT') { const avait = !!S.cpt; oublierCompteLocal(); if (avait) rendre(false); return; }   // invalide aussi une lecture en cours
        // Identité de la session dès le démarrage : sert à reconnaître un changement de compte.
        if (ev === 'INITIAL_SESSION') {
          // Données du compte gardées sur l'appareil : propriétaire noté (odc_cpt_uid). Autre identité
          // (ou plus de session) au démarrage : on les retire avant de charger quoi que ce soit.
          const proprietaire = stockage.lire('odc_cpt_uid');
          // Anciennes données de compte sans propriétaire noté (versions précédentes) : impossible de savoir
          // à qui elles sont, on les retire aussi ; celles du compte connecté reviennent du serveur.
          const sansProprietaire = !proprietaire && (S.parts || []).concat(S.mes || []).some(x => x && x.compte);
          if ((proprietaire && proprietaire !== uid) || sansProprietaire) { oublierCompteLocal(); rendre(false); }
          if (uid !== S.cptUid) S.cptGen = (S.cptGen || 0) + 1;
          S.cptUid = uid || null; if (uid) lireCompte().then(() => rendre(false)); return;
        }
        // Autre compte (ou premier compte connu) sur cette session : toute lecture en cours devient périmée,
        // et ce qui venait de l'ancien compte est effacé de l'appareil.
        if (uid !== S.cptUid) { if (S.cpt) oublierCompteLocal(); else S.cptGen = (S.cptGen || 0) + 1; S.cptLu = 0; }
        const avant = S.cpt;
        // Même compte, SIGNED_IN répété (retour sur l'onglet) dans les 30 s : pas de relecture.
        if (avant && uid && uid === S.cptUid && Date.now() - (S.cptLu || 0) < 30000) return;
        S.cptUid = uid || null; S.cptLu = Date.now();
        const gen = S.cptGen;
        await lireCompte();
        if (gen !== S.cptGen) return;   // session changée pendant la lecture
        if (S.cpt && !S.cpt.profil && S.profil && S.profil.prenom && S.profil.nom) { try { await D.enregistrerMonProfil(S.profil); await lireCompte(); } catch (e) { /* profil incomplet */ } }
        if (S.cpt && !avant && /(^|&)type=signup/.test(String(window.ODC_HASH_INITIAL || '').replace('#', ''))) {
          window.ODC_HASH_INITIAL = ''; toast('Adresse confirmée : votre compte est prêt'); history.replaceState(null, '', location.pathname + '#profil'); rendre(true);
        } else rendre(false);
      });
    }
    lireCompte().then(() => { if (['profil', 'inscriptions', 'compte', 'connexion', 'parametres'].includes(route()) || S.evOnglet === 'pass') rendre(false); });
    if (route() === 'resultats') chercherResultats('');
    chargerEtat();
    if (['accueil', 'fil'].includes(route())) { S.filCharge = true; chargerFil(); }
  })();

  if ('serviceWorker' in navigator && location.protocol === 'https:' && window.top === window.self) {
    try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) { /* non disponible */ }
  }
}
