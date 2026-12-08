/*
 * YA-FE Connect · application du festival Yaoundé en Fête
 * Construite sur la base d'Odyssée Connect (L'Odyssée de l'environnement).
 * JavaScript sans framework : léger, rapide sur réseau mobile, fonctionne hors connexion.
 */
(function () {
  'use strict';

  var C = window.YAFE_CONFIG, D = window.YAFE_DONNEES;
  // Démonstration intégrée dans une autre page (cadre de téléphone) :
  // window.YAFE_HOTE = l'élément qui contient l'appli ; les calques s'y affichent et
  // la navigation se fait sans toucher à l'adresse de la page.
  var HOTE = window.YAFE_HOTE || null;
  var RACINE = C.racine || '';
  var hashDemo = '#accueil';
  // Fichiers intégrés (démo autonome) : window.YAFE_FICHIERS['images/…'] = data URI
  function fichier(p) { return (window.YAFE_FICHIERS && window.YAFE_FICHIERS[p]) || RACINE + p; }
  function hash() { return HOTE ? hashDemo : location.hash; }
  function aller(h) { if (HOTE) { hashDemo = h; changement(); } else location.hash = h; }
  function calque(el) { (HOTE || document.body).appendChild(el); }
  function hautDePage() { if (HOTE) { var a = HOTE.querySelector('.app'); if (a) a.scrollTop = 0; } else window.scrollTo(0, 0); }
  var vue = document.getElementById('vue');
  var TZ = 'Africa/Douala';

  // ============ Stockage local ============
  var S = {
    lire: function (k, d) { try { var v = localStorage.getItem('yafe.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    ecrire: function (k, v) { try { localStorage.setItem('yafe.' + k, JSON.stringify(v)); } catch (e) {} }
  };

  // ============ Thème (sombre / clair) ============
  var themeChoisi = S.lire('theme', null);
  function themeActif() { return themeChoisi || (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'sombre' : 'clair'); }
  function appliquerTheme() {
    var th = themeActif(); document.documentElement.dataset.theme = th;
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.content = th === 'sombre' ? '#07081e' : '#f4f6fa';
  }
  appliquerTheme();
  if (window.matchMedia) { var mq = matchMedia('(prefers-color-scheme: dark)'); if (mq.addEventListener) mq.addEventListener('change', function () { if (!themeChoisi) { appliquerTheme(); route(); } }); }

  // ============ Langue ============
  var langue = S.lire('langue', (window.YAFE_CONFIG && YAFE_CONFIG.langue) || ((navigator.language || 'fr').slice(0, 2) === 'en' ? 'en' : 'fr'));
  var T = {
    fr: {
      accueil: 'Accueil', programme: 'Programme', plan: 'Plan', exposants: 'Exposants', infos: 'Infos',
      billets: 'Billets', eco: 'Éco-festival', contact: 'Contact', ouverture: 'Ouverture officielle dans',
      j: 'jours', h: 'heures', m: 'min', s: 's', jourN: 'Jour', sur: 'sur', enCours: 'Le festival bat son plein',
      merci: 'Merci d\'avoir fêté avec nous ! À l\'année prochaine.', ceSoir: 'Ce soir au Grand Podium', ouvertureJour: 'Le jour de l\'ouverture',
      voirTout: 'Tout voir', aConfirmer: 'À confirmer', vedette: 'Temps fort', favoris: 'Mes favoris', tout: 'Tout',
      aucunFavori: 'Touchez l\'étoile d\'un spectacle pour le retrouver ici.', rienCeJour: 'Rien de prévu pour ce filtre ce jour-là.',
      agenda: 'Agenda', partager: 'Partager', voirPlan: 'Sur le plan', programmeZone: 'Programme de cet espace',
      itineraire: 'Itinéraire jusqu\'au festival', planIndicatif: 'Plan indicatif : touchez un espace pour le détail.',
      pointsTri: 'Points de tri', chercher: 'Rechercher un exposant, un produit…', devenirExposant: 'Devenir exposant',
      expoVide: 'La liste des exposants sera publiée ici dès leur confirmation par l\'organisation.', aucunResultat: 'Aucun exposant ne correspond.',
      entreprise: 'Nom de l\'entreprise ou de l\'activité', nomContact: 'Votre nom', tel: 'Téléphone (WhatsApp de préférence)',
      categorie: 'Catégorie', message: 'Votre activité en quelques mots', envoyer: 'Envoyer ma demande',
      demandeOk: 'Demande envoyée ! L\'organisation vous recontacte.', demandeWa: 'Votre message WhatsApp est prêt : il ne reste qu\'à l\'envoyer.',
      champsManquants: 'Merci de remplir les champs obligatoires.', telInvalide: 'Numéro de téléphone invalide.',
      passJour: 'Pass journée', passJourTxt: 'Accès à tous les espaces pour la journée', braceletT: 'Bracelet multi-entrées', braceletTxt: 'Entrées illimitées du 18 décembre au 3 janvier',
      gratuit: 'Gratuit', gratuitTxt: 'Enfants de moins de 10 ans accompagnés d\'un adulte', calcul: 'Calculer pour ma famille',
      adultes: 'Adultes et enfants de 10 ans et +', petits: 'Enfants de moins de 10 ans', visites: 'Nombre de visites prévues',
      parPers: 'par personne', conseilBracelet: 'Le bracelet est plus avantageux : vous économisez', conseilPass: 'Le pass journée suffit pour vos visites.',
      totalPour: 'Total pour', personnes: 'personnes', personne: 'personne', egal: 'Pass et bracelet reviennent au même : le bracelet vous laisse revenir sans compter.',
      billetsOu: 'Achat à la billetterie de l\'entrée. Les autres points de vente seront annoncés par l\'organisation.',
      quand: 'Dates', ou: 'Lieu', horaires: 'Horaires', horairesAC: 'Horaires quotidiens à confirmer par l\'organisation',
      faq: 'Questions fréquentes', appeler: 'Appeler l\'organisation', ecrireWa: 'Écrire sur WhatsApp', ecrireMail: 'Écrire un e-mail', siteOfficiel: 'Site officiel',
      avis: 'Votre avis compte', avisTxt: 'Comment se passe votre YA-FE ?', avisCom: 'Un commentaire ? (facultatif)', avisOk: 'Merci pour votre avis !',
      installer: 'Installer l\'application', installerTxt: 'Accès direct depuis l\'écran d\'accueil, même avec peu de réseau.',
      installerIos: 'Sur iPhone : touchez Partager, puis « Sur l\'écran d\'accueil ».', partagerApp: 'Partager l\'appli', langueNom: 'English',
      orga: 'Espace organisation', triTitre: 'Je trie, je gagne', triTxt: 'Un festival propre, c\'est l\'affaire de tous. Voici où va chaque déchet.',
      quizTitre: 'Défi éco : 3 questions', quizBravo: 'Bravo, vous êtes Éco-festivalier !', quizRate: 'Presque ! Réessayez pour obtenir le badge.',
      recommencer: 'Recommencer', signaler: 'Signaler un problème de propreté', signalerTxt: 'Poubelle pleine, déchets au sol, toilettes : l\'équipe éco intervient.',
      zone: 'Espace concerné', typeSig: 'Problème', details: 'Précisions (facultatif)', signalOk: 'Merci ! L\'équipe est prévenue.',
      dechets: 'Déchets au sol', poubelle_pleine: 'Poubelle pleine', toilettes: 'Toilettes', securite: 'Sécurité', autre: 'Autre',
      ecoPar: 'Volet éco porté par', horsLigne: 'Hors connexion : affichage des dernières informations enregistrées.',
      realisePar: 'Application réalisée par', pour: 'pour YA-FE 2026', copie: 'Lien copié', lienPartage: 'Découvrez le programme de YA-FE 2026 :',
      ajoutFavori: 'Ajouté à vos favoris', retraitFavori: 'Retiré de vos favoris', depuis: 'depuis', fermer: 'Fermer',
      galerie: 'Galerie', plus: 'Plus', gastronomie: 'Gastronomie', maneges: 'Jeux & Manèges', famille: 'Activités familiales', pass: 'Pass & Accès',
      menu: 'Menu', notifications: 'Annonces', aucuneAnnonce: 'Aucune annonce pour le moment.', modes: 'Mode d\'affichage', sombre: 'Mode sombre', clair: 'Mode clair',
      langueTitre: 'Langue', editionRuban: 'Édition 2026', voirExposants: 'Voir les exposants', voirSurPlan: 'Voir sur le plan', aVenir: 'À venir dans cet espace',
      galerieTxt: 'Les images de YA-FE. Touchez une photo pour l\'agrandir.', galerieSite: 'Plus de photos sur ya-fe.com', infosPratiques: 'Infos pratiques'
    },
    en: {
      accueil: 'Home', programme: 'Programme', plan: 'Map', exposants: 'Exhibitors', infos: 'Info',
      billets: 'Tickets', eco: 'Eco-festival', contact: 'Contact', ouverture: 'Official opening in',
      j: 'days', h: 'hours', m: 'min', s: 's', jourN: 'Day', sur: 'of', enCours: 'The festival is in full swing',
      merci: 'Thank you for celebrating with us! See you next year.', ceSoir: 'Tonight on the Main Stage', ouvertureJour: 'On opening day',
      voirTout: 'See all', aConfirmer: 'TBC', vedette: 'Highlight', favoris: 'My favourites', tout: 'All',
      aucunFavori: 'Tap the star on a show to find it here.', rienCeJour: 'Nothing scheduled for this filter on that day.',
      agenda: 'Calendar', partager: 'Share', voirPlan: 'On the map', programmeZone: 'What\'s on here',
      itineraire: 'Directions to the festival', planIndicatif: 'Indicative map: tap an area for details.',
      pointsTri: 'Sorting points', chercher: 'Search an exhibitor, a product…', devenirExposant: 'Become an exhibitor',
      expoVide: 'The exhibitor list will be published here once confirmed by the organisers.', aucunResultat: 'No matching exhibitor.',
      entreprise: 'Business or activity name', nomContact: 'Your name', tel: 'Phone (WhatsApp preferred)',
      categorie: 'Category', message: 'Your activity in a few words', envoyer: 'Send my request',
      demandeOk: 'Request sent! The organisers will get back to you.', demandeWa: 'Your WhatsApp message is ready: just send it.',
      champsManquants: 'Please fill in the required fields.', telInvalide: 'Invalid phone number.',
      passJour: 'Day pass', passJourTxt: 'Access to all areas for the day', braceletT: 'Multi-entry wristband', braceletTxt: 'Unlimited entry from 18 December to 3 January',
      gratuit: 'Free', gratuitTxt: 'Children under 10 with an adult', calcul: 'Work it out for my family',
      adultes: 'Adults and children aged 10+', petits: 'Children under 10', visites: 'Planned visits',
      parPers: 'per person', conseilBracelet: 'The wristband is the better deal: you save', conseilPass: 'Day passes are enough for your visits.',
      totalPour: 'Total for', personnes: 'people', personne: 'person', egal: 'Passes and wristband cost the same: the wristband lets you come back as often as you like.',
      billetsOu: 'On sale at the entrance ticket desk. Other sales points will be announced by the organisers.',
      quand: 'Dates', ou: 'Venue', horaires: 'Opening hours', horairesAC: 'Daily hours to be confirmed by the organisers',
      faq: 'FAQ', appeler: 'Call the organisers', ecrireWa: 'Message on WhatsApp', ecrireMail: 'Send an email', siteOfficiel: 'Official website',
      avis: 'Your opinion matters', avisTxt: 'How is your YA-FE going?', avisCom: 'Any comment? (optional)', avisOk: 'Thanks for your feedback!',
      installer: 'Install the app', installerTxt: 'One tap from your home screen, even with a weak signal.',
      installerIos: 'On iPhone: tap Share, then “Add to Home Screen”.', partagerApp: 'Share the app', langueNom: 'Français',
      orga: 'Organisers area', triTitre: 'Sort it, win it', triTxt: 'A clean festival is everyone\'s job. Here is where each item goes.',
      quizTitre: 'Eco challenge: 3 questions', quizBravo: 'Well done, you are an Eco-festivalgoer!', quizRate: 'Almost! Try again to earn the badge.',
      recommencer: 'Try again', signaler: 'Report a cleanliness issue', signalerTxt: 'Full bin, litter, toilets: the eco team will step in.',
      zone: 'Area', typeSig: 'Issue', details: 'Details (optional)', signalOk: 'Thank you! The team has been alerted.',
      dechets: 'Litter', poubelle_pleine: 'Full bin', toilettes: 'Toilets', securite: 'Safety', autre: 'Other',
      ecoPar: 'Eco programme run by', horsLigne: 'Offline: showing the latest saved information.',
      realisePar: 'App built by', pour: 'for YA-FE 2026', copie: 'Link copied', lienPartage: 'Check out the YA-FE 2026 programme:',
      ajoutFavori: 'Added to favourites', retraitFavori: 'Removed from favourites', depuis: 'from', fermer: 'Close',
      galerie: 'Gallery', plus: 'More', gastronomie: 'Food', maneges: 'Games & Rides', famille: 'Family activities', pass: 'Passes & Entry',
      menu: 'Menu', notifications: 'Announcements', aucuneAnnonce: 'No announcements yet.', modes: 'Display mode', sombre: 'Dark mode', clair: 'Light mode',
      langueTitre: 'Language', editionRuban: '2026 Edition', voirExposants: 'See exhibitors', voirSurPlan: 'See on the map', aVenir: 'Coming up here',
      galerieTxt: 'YA-FE in pictures. Tap a photo to enlarge it.', galerieSite: 'More photos on ya-fe.com', infosPratiques: 'Practical info'
    }
  };
  function t(k) { return (T[langue] && T[langue][k]) || T.fr[k] || k; }
  function L(o) { if (!o) return ''; if (typeof o === 'string') return o; return o[langue] || o.fr || ''; }

  // ============ Utilitaires ============
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fcfa(n) { return Number(n).toLocaleString('fr-FR').replace(/ | /g, ' ') + ' FCFA'; }
  function $(sel, r) { return (r || document).querySelector(sel); }
  function $$(sel, r) { return Array.prototype.slice.call((r || document).querySelectorAll(sel)); }
  var toastT;
  function toast(msg) {
    var old = $('.toast'); if (old) old.remove();
    var d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = msg;
    calque(d); clearTimeout(toastT); toastT = setTimeout(function () { d.remove(); }, 2800);
  }
  // Date du jour et heure à Yaoundé, quel que soit le fuseau du téléphone
  function maintenantYaounde() {
    var p = {}; new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return { jour: p.year + '-' + p.month + '-' + p.day, hm: p.hour + ':' + p.minute };
  }
  function jours() {
    var r = [], d = new Date(C.evenement.debut + 'T12:00:00Z'), fin = new Date(C.evenement.fin + 'T12:00:00Z');
    while (d <= fin) { r.push(d.toISOString().slice(0, 10)); d = new Date(d.getTime() + 864e5); }
    return r;
  }
  var JOURS = jours();
  function fmtJour(iso, opts) {
    return new Date(iso + 'T12:00:00Z').toLocaleDateString(langue === 'en' ? 'en-GB' : 'fr-FR', Object.assign({ timeZone: 'UTC' }, opts || { weekday: 'long', day: 'numeric', month: 'long' }));
  }
  function zone(id) { for (var i = 0; i < D.zones.length; i++) if (D.zones[i].id === id) return D.zones[i]; return null; }
  function visuel(k) { var v = C.visuels || {}; return v[k] ? (/^(https?:|images\/)/.test(v[k]) ? v[k] : v.base + v[k]) : ''; }
  function photo(k, cls, alt) { var u = visuel(k); return u ? '<img class="' + cls + '" src="' + esc(u) + '" alt="' + esc(alt || '') + '" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">' : ''; }
  function wa(numero, texte) { return 'https://wa.me/' + numero + '?text=' + encodeURIComponent(texte); }

  // ============ Icônes ============
  var P = {
    accueil: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    programme: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    plan: '<path d="M9 3 3 6v15l6-3 6 3 6-3V3l-6 3z"/><path d="M9 3v15M15 6v15"/>',
    exposants: '<path d="M3 9 5 3h14l2 6"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 12v9h14v-9"/>',
    infos: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-5M12 8h.01"/>',
    ticket: '<path d="M3 8a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4v2h18v-2a2 2 0 0 1 0-4 2 2 0 0 0 0-4V6H3z"/><path d="M13 6v2M13 11v2M13 16v2"/>',
    micro: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5"/>',
    roue: '<circle cx="12" cy="10" r="7"/><circle cx="12" cy="10" r="1.5"/><path d="M12 3v14M5 10h14M7 5l10 10M17 5 7 15M8 22l4-5 4 5"/>',
    boutique: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>',
    plat: '<path d="M3 13h18M5 13a7 7 0 0 1 14 0M12 6V4M4 17h16"/>',
    ballon: '<path d="M12 2a6 6 0 0 1 6 6c0 4-3 7-6 7s-6-3-6-7a6 6 0 0 1 6-6z"/><path d="M12 15l-1 2h2zM12 17c0 2-2 3-2 5"/>',
    feuille: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10z"/><path d="M2 21c0-3 1.9-5.4 5.1-6"/>',
    croix: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-5M12 8h.01"/>',
    etoile: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
    tel: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
    wa: '<path d="M3 21l1.7-5A9 9 0 1 1 8 19.3z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 1c-1-.5-2-1.5-2.5-2.5l1-1-1-2z"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 6-10 7L2 6"/>',
    web: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20"/>',
    fleche: '<path d="m9 18 6-6-6-6"/>', retour: '<path d="m15 18-6-6 6-6"/>',
    cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M12 14v4M10 16h4"/>',
    partage: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
    loupe: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
    alerte: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    megaphone: '<path d="m3 11 18-5v12L3 14z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
    installer: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>',
    cadenas: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    medaille: '<circle cx="12" cy="9" r="6"/><path d="m9 14-2 8 5-3 5 3-2-8"/>',
    poubelle: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
    bracelet: '<ellipse cx="12" cy="12" rx="9" ry="5"/><path d="M3 12v2c0 2.8 4 5 9 5s9-2.2 9-5v-2"/>',
    famille: '<circle cx="9" cy="7" r="3"/><circle cx="17" cy="9" r="2"/><path d="M3 21a6 6 0 0 1 12 0M14 21a4 4 0 0 1 7 0"/>',
    sortie: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    cible: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 17h4v4h-4"/>',
    scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10"/>',
    valide: '<circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/>',
    cloche: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
    couverts: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/>',
    lune: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/>',
    soleil: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    langue: '<path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6"/>'
  };
  function ico(n, extra) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || '') + '>' + (P[n] || '') + '</svg>'; }
  function icoPlein(n) { return '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + P[n] + '</svg>'; }

  // ============ Données : base en ligne ou contenus intégrés ============
  var db = null;
  if (C.supabaseUrl && C.supabaseAnonKey && window.supabase) {
    db = window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, { auth: { persistSession: true } });
  }
  function programmeIntegre() {
    var r = [];
    JOURS.forEach(function (j) {
      (D.tempsForts[j] || []).concat(D.quotidien).forEach(function (x, i) {
        r.push({ id: 'p-' + j + '-' + x.h.replace(':', '') + '-' + x.zone + '-' + i, jour: j, h: x.h, zone: x.zone, cat: x.cat, titre: x.titre, texte: x.texte || null, vedette: !!x.vedette, aConfirmer: !!x.aConfirmer });
      });
    });
    return r;
  }
  function deLigneProgramme(x) {
    return { id: x.id, jour: x.jour, h: String(x.heure).slice(0, 5), zone: x.zone, cat: x.categorie, titre: { fr: x.titre_fr, en: x.titre_en || x.titre_fr },
      texte: x.texte_fr ? { fr: x.texte_fr, en: x.texte_en || x.texte_fr } : null, vedette: x.vedette, aConfirmer: x.a_confirmer };
  }
  function deLigneExposant(x) {
    return { id: x.id, cat: x.categorie, stand: x.stand, nom: x.nom, texte: x.texte_fr ? { fr: x.texte_fr, en: x.texte_en || x.texte_fr } : null, telephone: x.telephone, lat: x.lat, lng: x.lng };
  }
  var contenu = S.lire('contenu', null) || { programme: programmeIntegre(), exposants: D.exposants, annonces: [{ id: 'a0', texte: D.annonce, urgente: false }] };
  var horsLigne = false;

  function avecDelai(p, ms) { return Promise.race([p, new Promise(function (_, rej) { setTimeout(function () { rej(new Error('delai')); }, ms); })]); }
  function charger() {
    if (!db) { contenu = { programme: programmeIntegre(), exposants: D.exposants, annonces: [{ id: 'a0', texte: D.annonce, urgente: false }] }; return Promise.resolve(); }
    return avecDelai(Promise.all([
      db.from('programme').select('*').eq('publie', true).order('jour').order('heure'),
      db.from('exposants').select('*').eq('publie', true).order('nom'),
      db.from('annonces').select('*').eq('publie', true).order('cree_le', { ascending: false }).limit(3)
    ]), 9000).then(function (r) {
      if (r[0].error || r[1].error || r[2].error) throw (r[0].error || r[1].error || r[2].error);
      contenu = {
        // Programme encore vide en base : on garde le programme de départ
        programme: r[0].data.length ? r[0].data.map(deLigneProgramme) : programmeIntegre(),
        exposants: r[1].data.map(deLigneExposant),
        annonces: r[2].data.length ? r[2].data.map(function (a) { return { id: a.id, texte: { fr: a.texte_fr, en: a.texte_en || a.texte_fr }, urgente: a.urgente }; }) : [{ id: 'a0', texte: D.annonce, urgente: false }]
      };
      S.ecrire('contenu', contenu); horsLigne = false;
    }).catch(function () { horsLigne = true; });
  }

  // ============ Favoris ============
  var favoris = S.lire('favoris', []);
  function estFavori(id) { return favoris.indexOf(id) !== -1; }
  function basculerFavori(id) {
    var i = favoris.indexOf(id);
    if (i === -1) { favoris.push(id); toast(t('ajoutFavori')); } else { favoris.splice(i, 1); toast(t('retraitFavori')); }
    S.ecrire('favoris', favoris);
  }

  // ============ Gabarits communs ============
  function logoTheme() { return fichier('images/logo-' + themeActif() + '.webp'); }
  function annonceNonLue() { var a = contenu.annonces[0]; return !!(a && S.lire('annonceVue', '') !== String(a.id) + L(a.texte).length); }
  function boutonCloche() {
    return '<a class="icone-tete" href="#annonces" aria-label="' + esc(t('notifications')) + '">' + ico('cloche') + (annonceNonLue() ? '<span class="pastille-nb"></span>' : '') + '</a>';
  }
  // grand : logo centré (accueil) ; sinon titre ; retour : flèche de retour
  function entete(titre, sous, retour, grand) {
    var bandeau = horsLigne ? '<div class="hors-ligne">' + esc(t('horsLigne')) + '</div>' : '';
    if (retour) {
      return '<header class="entete retour"><a class="rond" href="' + retour + '" aria-label="Retour">' + ico('retour') + '</a><h1>' + esc(titre) + (sous ? '<small>' + esc(sous) + '</small>' : '') + '</h1>' + boutonCloche() + '</header>' + bandeau;
    }
    return '<header class="entete maquette"><button class="icone-tete" type="button" data-menu aria-label="' + esc(t('menu')) + '">' + ico('menu') + '</button>' +
      (grand ? '<a class="logo" href="#accueil" aria-label="YA-FE, Yaoundé en Fête"><img src="' + logoTheme() + '" alt="YA-FE, Yaoundé en Fête" width="240" height="118"></a><h1 class="sr">' + esc(titre) + '</h1>'
             : '<h1 style="margin:0;text-align:center;font-size:19px;font-weight:800">' + esc(titre) + '</h1>') +
      boutonCloche() + '</header>' + bandeau;
  }
  function confettis() {
    var c = ['#e31b23', '#54b847', '#ffffff', '#e5007d', '#f6b928', '#2b3fd6'], r = '', g = 7;
    for (var i = 0; i < 38; i++) {
      g = (g * 9301 + 49297) % 233280; var x = (g / 233280) * 100;
      g = (g * 9301 + 49297) % 233280; var y = (g / 233280) * 100;
      g = (g * 9301 + 49297) % 233280; var a = Math.round((g / 233280) * 180);
      r += '<rect x="' + x.toFixed(1) + '%" y="' + y.toFixed(1) + '%" width="' + (i % 3 ? 6 : 4) + '" height="' + (i % 3 ? 3 : 9) + '" rx="1" fill="' + c[i % c.length] + '" opacity="' + (i % 4 ? .55 : .9) + '" transform="rotate(' + a + ')" transform-origin="center"/>';
    }
    return '<svg class="confettis" aria-hidden="true" preserveAspectRatio="none">' + r + '</svg>';
  }
  function pied() {
    return '<footer class="pied"><div>' + esc(t('realisePar')) + ' <b>' + esc(C.eco.partenaire) + '</b> ' + esc(t('pour')) + '.</div>' +
      '<div>' + esc(C.evenement.nomLong) + ' · ' + esc(langue === 'en' ? C.evenement.lieuEn : C.evenement.lieu) + ' · <a href="' + C.evenement.siteWeb + '" target="_blank" rel="noopener">ya-fe.com</a></div></footer>';
  }
  function badgeZone(z) { var o = zone(z); return o ? '<a class="lien-zone" href="#plan/' + o.id + '"><i style="background:' + o.couleur + '"></i>' + esc(L(o.nom)) + '</a>' : ''; }

  function creneau(x, opts) {
    opts = opts || {};
    var now = maintenantYaounde(), etat = '';
    if (x.jour < now.jour || (x.jour === now.jour && x.h < now.hm && !opts.sansEtat)) etat = (x.jour === now.jour && heurePlus(x.h, 90) > now.hm) ? ' encours' : ' passe';
    var tags = (x.vedette ? '<span class="tag rouge">' + esc(t('vedette')) + '</span>' : '') + (x.aConfirmer ? '<span class="tag conf">' + esc(t('aConfirmer')) + '</span>' : '');
    return '<article class="carte creneau' + (x.vedette ? ' vedette' : '') + etat + '">' +
      '<div class="heure">' + esc(x.h.replace(':', 'h')) + (opts.avecJour ? '<small>' + esc(fmtJour(x.jour, { weekday: 'short', day: 'numeric', month: 'short' })) + '</small>' : '') + '</div>' +
      '<div class="txt">' + (tags ? '<div class="tags">' + tags + '</div>' : '') + '<b>' + esc(L(x.titre)) + '</b>' + (x.texte ? '<p>' + esc(L(x.texte)) + '</p>' : '') + badgeZone(x.zone) +
      '<div class="mini"><button type="button" data-ics="' + esc(x.id) + '">' + ico('cal') + esc(t('agenda')) + '</button><button type="button" data-partage="' + esc(x.id) + '">' + ico('partage') + esc(t('partager')) + '</button></div></div>' +
      '<button class="etoile" type="button" data-favori="' + esc(x.id) + '" aria-pressed="' + estFavori(x.id) + '" aria-label="' + esc(t('favoris')) + '">' + icoPlein('etoile') + '</button></article>';
  }
  function heurePlus(hm, min) { var p = hm.split(':'), t2 = +p[0] * 60 + +p[1] + min; return ('0' + Math.floor(t2 / 60) % 24).slice(-2) + ':' + ('0' + t2 % 60).slice(-2); }
  function trouverCreneau(id) { for (var i = 0; i < contenu.programme.length; i++) if (contenu.programme[i].id === id) return contenu.programme[i]; return null; }

  // Les quatre univers présentés sur ya-fe.com
  var UNIVERS = [
    { img: 'concert', lien: '#programme', titre: { fr: 'Concert & animations', en: 'Concerts & shows' },
      texte: { fr: 'Concerts live, danses et spectacles chaque soir sur le Grand Podium.', en: 'Live concerts, dance and shows every night on the Main Stage.' } },
    { img: 'gastronomie', lien: '#plan/saveurs', titre: { fr: 'Gastronomie', en: 'Food' },
      texte: { fr: 'Les saveurs du Cameroun, de l\'Afrique et du monde.', en: 'Flavours of Cameroon, Africa and the world.' } },
    { img: 'manèges', lien: '#plan/foraine', titre: { fr: 'Jeux & manèges', en: 'Games & rides' },
      texte: { fr: 'Grande roue, montagnes russes, autos tamponneuses, carrousels.', en: 'Ferris wheel, roller coaster, bumper cars, carousels.' } },
    { img: 'commerce', lien: '#exposants', titre: { fr: 'Commerce', en: 'Shopping' },
      texte: { fr: 'Le Village des Exposants : produits locaux, artisanat, bonnes affaires.', en: 'The Exhibitors Village: local products, crafts, great deals.' } }
  ];
  var PHOTO_ZONE = { podium: 'spectacle', saveurs: 'gastronomie', foraine: 'jeux', exposants: 'shopping' };

  // ============ Écrans ============
  var ecrans = {};

  // ---- Accueil ----
  ecrans.accueil = function () {
    var now = maintenantYaounde(), avant = now.jour < C.evenement.debut, apres = now.jour > C.evenement.fin;
    var etat;
    if (avant) {
      etat = '<p style="font-weight:700;color:#fff">' + esc(t('ouverture')) + '</p><div class="compte" id="compte">' + ['j', 'h', 'm', 's'].map(function (k) { return '<div><b data-c="' + k + '">–</b><span>' + esc(t(k)) + '</span></div>'; }).join('') + '</div>';
    } else if (apres) {
      etat = '<p style="font-weight:700;color:#fff">' + esc(t('merci')) + '</p>';
    } else {
      var n = JOURS.indexOf(now.jour) + 1;
      etat = '<div class="jour-fete"><b>' + n + '</b><span>' + esc(t('jourN')) + ' ' + n + ' ' + esc(t('sur')) + ' ' + JOURS.length + '<br><span class="direct"><i></i>' + esc(t('enCours')) + '</span></span></div>';
    }
    var jourRef = avant ? C.evenement.debut : (apres ? C.evenement.fin : now.jour);
    var ceSoir = contenu.programme.filter(function (x) { return x.jour === jourRef && x.zone === 'podium'; }).sort(function (a, b) { return a.h < b.h ? -1 : 1; });
    var ann = contenu.annonces[0];
    var tuiles = [
      { h: '#programme', i: 'programme', c: 't-vert', l: t('programme') },
      { h: '#exposants', i: 'exposants', c: 't-rouge', l: t('exposants') },
      { h: '#gastronomie', i: 'couverts', c: 't-jaune', l: t('gastronomie') },
      { h: '#maneges', i: 'roue', c: 't-bleu', l: t('maneges') },
      { h: '#famille', i: 'famille', c: 't-vert', l: t('famille') },
      { h: '#billets', i: 'ticket', c: 't-rouge2', l: t('pass') }
    ];
    vue.innerHTML = entete(t('accueil'), '', '', true) +
      '<section class="banniere"><span class="ruban">' + esc(t('editionRuban')) + '</span><img src="' + fichier('images/hero-' + themeActif() + '.webp') + '" alt="' + esc(langue === 'en' ? 'A family enjoying YA-FE' : 'Une famille à YA-FE') + '" width="800" height="548"></section>' +
      '<div class="repere"><div>' + ico('programme') + '<span>' + esc(fmtJour(C.evenement.debut, { day: 'numeric', month: 'short', year: 'numeric' })) + '<br>&gt; ' + esc(fmtJour(C.evenement.fin, { day: '2-digit', month: 'short', year: 'numeric' })) + '</span></div>' +
      '<div>' + ico('pin') + '<span>' + esc(langue === 'en' ? 'Yaoundé Conference Centre' : 'Palais des Congrès de Yaoundé') + '</span></div></div>' +
      '<nav class="tuiles" aria-label="Rubriques">' + tuiles.map(function (x) { return '<a class="' + x.c + '" href="' + x.h + '">' + ico(x.i) + esc(x.l) + '</a>'; }).join('') + '</nav>' +
      (modeBilletterie() ? blocAchat() : '') +
      (ann ? '<div class="annonce' + (ann.urgente ? ' urgente' : '') + '" role="note">' + ico('megaphone') + '<span>' + esc(L(ann.texte)) + '</span></div>' : '') +
      '<section class="une compacte">' + confettis() + '<div class="corps">' + etat + '</div></section>' +
      '<h2 class="titre">' + esc(avant ? t('ouvertureJour') : t('ceSoir')) + '<a href="#programme/' + jourRef + '">' + esc(t('voirTout')) + '</a></h2>' +
      '<div class="pile pad" style="padding-top:0">' + (ceSoir.length ? ceSoir.map(function (x) { return creneau(x); }).join('') : '<div class="carte vide">' + esc(t('rienCeJour')) + '</div>') + '</div>' +
      '<div class="acces"><h3>🎟️ ' + esc(langue === 'en' ? 'Entry' : 'Modalités d\'accès') + '</h3><div class="grille2">' +
      '<a href="#billets"><small>' + esc(t('passJour')) + '</small><b>' + fcfa(C.tarifs.passJour) + '</b><em>' + esc(langue === 'en' ? 'per person · 1 day' : 'par personne · 1 jour') + '</em></a>' +
      '<a href="#billets"><small>' + esc(t('braceletT')) + '</small><b>' + fcfa(C.tarifs.bracelet) + '</b><em>' + esc(langue === 'en' ? 'whole festival · best deal ⭐' : 'toute la période · le plus avantageux ⭐') + '</em></a></div>' +
      '<p>🎉 ' + esc(t('gratuit')) + ' : ' + esc(t('gratuitTxt').toLowerCase()) + '.</p></div>' +
      '<h2 class="titre">' + esc(langue === 'en' ? 'The YA-FE worlds' : 'Les univers de YA-FE') + '</h2>' +
      '<div class="univers">' + UNIVERS.map(function (u) { return '<a href="' + u.lien + '">' + photo(u.img, '', '') + '<b>' + esc(L(u.titre)) + '</b><p>' + esc(L(u.texte)) + '</p><span>' + esc(langue === 'en' ? 'Discover' : 'Découvrir') + '</span></a>'; }).join('') + '</div>' +
      blocInstaller() + pied();
    if (avant) demarrerCompte();
  };
  var compteT;
  function demarrerCompte() {
    clearInterval(compteT);
    var cible = new Date(C.evenement.ouverture).getTime();
    function maj() {
      var el = $('#compte'); if (!el) { clearInterval(compteT); return; }
      var d = Math.max(0, cible - Date.now()), v = { j: Math.floor(d / 864e5), h: Math.floor(d / 36e5) % 24, m: Math.floor(d / 6e4) % 60, s: Math.floor(d / 1e3) % 60 };
      Object.keys(v).forEach(function (k) { var b = el.querySelector('[data-c=' + k + ']'); if (b) b.textContent = k === 'j' ? v[k] : ('0' + v[k]).slice(-2); });
      if (d === 0) { clearInterval(compteT); route(); }
    }
    maj(); compteT = setInterval(maj, 1000);
  }

  // ---- Programme ----
  var filtreCat = 'tout';
  ecrans.programme = function (param) {
    var now = maintenantYaounde();
    var choix = param === 'favoris' ? 'favoris' : (JOURS.indexOf(param) !== -1 ? param : (JOURS.indexOf(now.jour) !== -1 ? now.jour : JOURS[0]));
    var liste;
    if (choix === 'favoris') {
      liste = contenu.programme.filter(function (x) { return estFavori(x.id); });
    } else {
      liste = contenu.programme.filter(function (x) { return x.jour === choix && (filtreCat === 'tout' || x.cat === filtreCat); });
    }
    liste.sort(function (a, b) { return (a.jour + a.h) < (b.jour + b.h) ? -1 : 1; });
    var chips = '<a class="jour" href="#programme/favoris" aria-pressed="' + (choix === 'favoris') + '" style="width:64px">' + '<small>★</small><b style="font-size:14px;line-height:1.6">' + favoris.length + '</b><em>' + esc(langue === 'en' ? 'Faves' : 'Favoris') + '</em></a>' +
      JOURS.map(function (j) {
        var d = new Date(j + 'T12:00:00Z');
        return '<a class="jour" href="#programme/' + j + '" aria-pressed="' + (choix === j) + '"' + (j === now.jour ? ' aria-current="date"' : '') + '><small>' + esc(fmtJour(j, { weekday: 'short' }).replace('.', '')) + '</small><b>' + d.getUTCDate() + '</b><em>' + esc(fmtJour(j, { month: 'short' }).replace('.', '')) + '</em></a>';
      }).join('');
    var cats = choix === 'favoris' ? '' : '<div class="puces" role="group" aria-label="Filtrer">' + ['tout'].concat(Object.keys(D.cats)).map(function (k) {
      return '<button class="puce" type="button" data-cat="' + k + '" aria-pressed="' + (filtreCat === k) + '">' + esc(k === 'tout' ? t('tout') : L(D.cats[k])) + '</button>';
    }).join('') + '</div>';
    vue.innerHTML = entete(t('programme')) +
      '<div class="jours" id="jours">' + chips + '</div>' + cats +
      '<h2 class="titre" style="margin-top:12px">' + esc(choix === 'favoris' ? t('favoris') : fmtJour(choix)) + '</h2>' +
      '<div class="pile pad" style="padding-top:0">' + (liste.length ? liste.map(function (x) { return creneau(x, { avecJour: choix === 'favoris' }); }).join('')
        : '<div class="carte vide">' + ico('etoile') + esc(choix === 'favoris' ? t('aucunFavori') : t('rienCeJour')) + '</div>') + '</div>' +
      (liste.some(function (x) { return x.aConfirmer; }) ? '<p class="note pad" style="padding-top:0">' + esc(langue === 'en' ? 'Items marked TBC are awaiting final confirmation by the organisers.' : 'Les éléments « À confirmer » attendent la validation finale de l\'organisation.') + '</p>' : '');
    var actif = $('#jours [aria-pressed=true]'); if (actif && actif.scrollIntoView) actif.scrollIntoView({ inline: 'center', block: 'nearest' });
  };

  // ---- Plan ----
  ecrans.plan = function (param, arg) {
    if (!param || param === 'ami' || param === 'lieu') return ecranCarte(param || null, arg);
    return planSite(param);
  };
  function planSite(param) {
    var sel = zone(param);
    var svg = '<svg viewBox="0 0 360 480" role="img" aria-label="' + esc(t('plan')) + '">' +
      '<rect x="4" y="4" width="352" height="472" rx="22" fill="#f1eff8" stroke="#d8d4ea" stroke-width="2"/>' +
      D.zones.map(function (z) {
        return '<g class="zone' + (sel && sel.id === z.id ? ' active' : '') + '" data-zone="' + z.id + '" tabindex="0" role="button" aria-label="' + esc(L(z.nom)) + '">' +
          '<rect x="' + z.x + '" y="' + z.y + '" width="' + z.l + '" height="' + z.h + '" rx="12" fill="' + z.couleur + '"/>' +
          '<g transform="translate(' + (z.x + z.l / 2 - 11) + ',' + (z.y + z.h / 2 - (z.h > 60 ? 20 : 15)) + ')" stroke="#fff" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + P[z.icone] + '</g>' +
          '<text x="' + (z.x + z.l / 2) + '" y="' + (z.y + z.h / 2 + (z.h > 60 ? 18 : 16)) + '" text-anchor="middle" font-size="' + (z.l < 100 ? 10 : 12) + '" font-weight="800" fill="#fff" font-family="Inter,sans-serif">' + esc(L(z.nom).length > 18 && z.l < 130 ? L(z.nom).split(' ')[0] : L(z.nom)) + '</text></g>';
      }).join('') +
      D.pointsTri.map(function (p) { return '<g aria-hidden="true"><circle cx="' + p[0] + '" cy="' + p[1] + '" r="9" fill="#0f8a4a" stroke="#fff" stroke-width="2.5"/><path d="M' + (p[0] - 3.5) + ' ' + p[1] + 'l2.5 2.5 4.5-5" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/></g>'; }).join('') +
      '</svg>';
    var prog = sel ? contenu.programme.filter(function (x) { var now = maintenantYaounde(); return x.zone === sel.id && x.jour >= (now.jour < C.evenement.debut ? C.evenement.debut : now.jour); }).sort(function (a, b) { return (a.jour + a.h) < (b.jour + b.h) ? -1 : 1; }).slice(0, 4) : [];
    vue.innerHTML = entete(t('plan')) + ongletsPlan('site') +
      '<div class="plan' + (sel ? ' choisi' : '') + '">' + svg + '</div>' +
      '<p class="note pad" style="padding-bottom:0">' + esc(t('planIndicatif')) + ' <span style="color:var(--vert);font-weight:700">● ' + esc(t('pointsTri')) + '</span></p>' +
      (sel ? '<section class="carte fiche-zone" aria-live="polite">' + (PHOTO_ZONE[sel.id] ? photo(PHOTO_ZONE[sel.id], 'photo-zone', L(sel.nom)) : '') + '<h3><i style="background:' + sel.couleur + '"></i>' + esc(L(sel.nom)) + '</h3><p>' + esc(L(sel.texte)) + '</p>' +
        (prog.length ? '<div class="pile">' + prog.map(function (x) { return '<div class="note"><b style="color:var(--encre)">' + esc(fmtJour(x.jour, { weekday: 'short', day: 'numeric', month: 'short' })) + ' · ' + esc(x.h.replace(':', 'h')) + '</b> — ' + esc(L(x.titre)) + '</div>'; }).join('') + '</div>' : '') +
        (sel.id === 'exposants' || sel.id === 'saveurs' ? '<a class="btn petit contour" style="margin-top:10px" href="#exposants">' + esc(t('exposants')) + '</a>' : '') +
        (sel.id === 'eco' ? '<a class="btn petit vert" style="margin-top:10px" href="#eco">' + esc(t('eco')) + '</a>' : '') +
        '</section>' : '') +
      '<div class="legende">' + D.zones.map(function (z) { return '<button type="button" data-zone="' + z.id + '"><i style="background:' + z.couleur + '"></i>' + esc(L(z.nom)) + '</button>'; }).join('') + '</div>' +
      '<div class="pad"><a class="btn" href="' + C.evenement.itineraire + '" target="_blank" rel="noopener">' + ico('pin') + esc(t('itineraire')) + '</a></div>';
  }


  // ---- Exposants ----
  var rechercheExpo = '', catExpo = 'tout';
  var couleurCat = { artisanat: '#e07b1a', mode: '#7b2cbf', local: '#8a5a2b', beaute: '#d63384', saveurs: '#0f8a4a', services: '#4a5568', eco: '#2e9e5b' };
  var icoCat = { artisanat: 'boutique', mode: 'boutique', local: 'feuille', beaute: 'etoile', saveurs: 'plat', services: 'tel', eco: 'feuille' };
  ecrans.exposants = function (param) {
    if (param === 'demande') return ecranDemandeExposant();
    vue.innerHTML = entete(t('exposants'), '', '#accueil') +
      '<div class="recherche">' + ico('loupe') + '<label class="sr" for="q">' + esc(t('chercher')) + '</label><input id="q" type="search" placeholder="' + esc(t('chercher')) + '" value="' + esc(rechercheExpo) + '" autocomplete="off"></div>' +
      '<div class="puces" role="group" aria-label="Catégories" style="margin-top:8px">' + ['tout'].concat(Object.keys(D.catsExposants)).map(function (k) {
        return '<button class="puce" type="button" data-catexpo="' + k + '" aria-pressed="' + (catExpo === k) + '">' + esc(k === 'tout' ? t('tout') : L(D.catsExposants[k])) + '</button>';
      }).join('') + '</div>' +
      '<div class="pile pad" id="liste-expo"></div>' +
      '<div class="pad" style="padding-top:0"><div class="carte pile"><b style="font-size:16px">' + esc(t('devenirExposant')) + '</b><p class="note" style="margin:0">' + esc(langue === 'en' ? 'Showcase your products to thousands of families over the holidays.' : 'Présentez vos produits à des milliers de familles pendant les fêtes.') + '</p><a class="btn or" href="#exposants/demande">' + esc(t('devenirExposant')) + '</a></div></div>';
    listerExposants();
    $('#q').addEventListener('input', function (e) { rechercheExpo = e.target.value; listerExposants(); });
  };
  function sansAccents(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function listerExposants() {
    var q = sansAccents(rechercheExpo.trim());
    var l = contenu.exposants.filter(function (x) {
      return (catExpo === 'tout' || x.cat === catExpo) && (!q || sansAccents(L(x.nom) + ' ' + L(x.texte) + ' ' + (x.stand || '') + ' ' + L(D.catsExposants[x.cat])).indexOf(q) !== -1);
    });
    var cible = $('#liste-expo'); if (!cible) return;
    if (!contenu.exposants.length) { cible.innerHTML = '<div class="carte vide">' + ico('exposants') + esc(t('expoVide')) + '</div>'; return; }
    cible.innerHTML = l.length ? l.map(function (x) {
      var zid = D.zoneDeCat[x.cat] || 'exposants';
      return '<article class="carte expo"><span class="ico" style="background:' + (couleurCat[x.cat] || 'var(--nuit)') + '">' + ico(icoCat[x.cat] || 'boutique') + '</span><div class="txt"><b>' + esc(L(x.nom)) + '</b>' +
        '<span class="meta">' + esc(L(D.catsExposants[x.cat])) + '</span>' + (x.texte ? '<p>' + esc(L(x.texte)) + '</p>' : '') +
        '<div class="mini">' + (x.lat != null && x.lng != null ? '<a href="#plan/lieu/' + x.lat + ',' + x.lng + ',' + encodeURIComponent(L(x.nom)) + '">' + ico('cible') + esc(TT('Y aller', 'Go there')) + '</a>' : '<a href="#plan/site">' + ico('pin') + esc(t('voirPlan')) + '</a>') + (x.telephone ? '<a href="tel:' + esc(x.telephone.replace(/\s/g, '')) + '">' + ico('tel') + esc(x.telephone) + '</a>' : '') + '</div></div>' +
        (x.stand ? '<span class="stand">' + esc(x.stand) + '</span>' : '') + '</article>';
    }).join('') : '<div class="carte vide">' + esc(t('aucunResultat')) + '</div>';
  }
  function ecranDemandeExposant() {
    vue.innerHTML = entete(t('devenirExposant'), 'YA-FE 2026', '#exposants') +
      '<form class="pad" id="f-expo" novalidate>' +
      champ('entreprise', t('entreprise'), 'text', true, 120) + champ('contact', t('nomContact'), 'text', true, 80) + champ('telephone', t('tel'), 'tel', true, 20, '+237 6XX XX XX XX') +
      '<label class="champ">' + esc(t('categorie')) + ' *<select name="categorie" required>' + Object.keys(D.catsExposants).map(function (k) { return '<option value="' + k + '">' + esc(L(D.catsExposants[k])) + '</option>'; }).join('') + '</select></label>' +
      '<label class="champ">' + esc(t('message')) + '<textarea name="message" maxlength="600"></textarea></label>' +
      '<p class="erreur" id="err" role="alert"></p><button class="btn or" type="submit">' + esc(t('envoyer')) + '</button>' +
      '<p class="note">' + esc(langue === 'en' ? 'Your request goes directly to the YA-FE organisers.' : 'Votre demande est transmise directement à l\'organisation de YA-FE.') + '</p></form>';
    $('#f-expo').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = e.target, v = donneesForm(f), err = $('#err');
      if (!v.entreprise || !v.contact || !v.telephone) { err.textContent = t('champsManquants'); return; }
      var tel = v.telephone.replace(/[^+0-9 ]/g, '').trim();
      if (!/^[+0-9 ]{8,20}$/.test(tel)) { err.textContent = t('telInvalide'); return; }
      err.textContent = '';
      var texte = 'Demande exposant YA-FE 2026\nEntreprise : ' + v.entreprise + '\nContact : ' + v.contact + '\nTéléphone : ' + tel + '\nCatégorie : ' + L(D.catsExposants[v.categorie]) + (v.message ? '\nActivité : ' + v.message : '');
      envoyer('demandes_exposant', { entreprise: v.entreprise, contact: v.contact, telephone: tel, categorie: v.categorie, message: v.message || null }, f,
        function () { succes(t('demandeOk'), '#exposants'); },
        function () { window.open(wa(C.contact.whatsapp, texte), '_blank', 'noopener'); succes(t('demandeWa'), '#exposants'); });
    });
  }
  function champ(nom, label, type, requis, max, ph) {
    return '<label class="champ">' + esc(label) + (requis ? ' *' : '') + '<input name="' + nom + '" type="' + type + '"' + (requis ? ' required' : '') + ' maxlength="' + max + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + (type === 'tel' ? ' inputmode="tel" autocomplete="tel"' : '') + '></label>';
  }
  function donneesForm(f) { var o = {}; new FormData(f).forEach(function (v, k) { o[k] = typeof v === 'string' ? v.trim() : v; }); return o; }
  // Envoi en base si elle est branchée ; sinon (ou en cas d'échec) repli WhatsApp
  function envoyer(table, ligne, form, ok, repli) {
    var b = form && form.querySelector('[type=submit]'); if (b) b.disabled = true;
    if (!db) { repli(); return; }
    avecDelai(db.from(table).insert(ligne), 9000).then(function (r) { if (r.error) throw r.error; ok(); })
      .catch(function () { if (b) b.disabled = false; repli(); });
  }
  function succes(msg, retour) {
    vue.innerHTML = entete('', '', retour) + '<div class="pad"><div class="carte badge-eco"><div class="medaille" style="background:var(--nuit);box-shadow:0 0 0 6px var(--nuit-c),0 0 0 9px var(--or)">' + ico('etoile') + '</div><b style="font-size:18px">' + esc(msg) + '</b><a class="btn" href="' + retour + '">OK</a></div></div>';
  }

  // ---- Billets ----
  var calc = S.lire('calc', { a: 2, p: 1, v: 2 });
  ecrans.billets = function () {
    vue.innerHTML = entete(t('pass'), C.evenement.nom, '#accueil') +
      '<div class="pile pad">' + (modeBilletterie() ? '<div class="rangee"><a class="btn or" style="flex:1" href="#acheter">' + ico('ticket') + esc(TT('Acheter mon pass', 'Buy my pass')) + '</a>' + (mesBillets.length ? '<a class="btn contour" style="flex:1" href="#mesbillets">' + ico('qr') + esc(TT('Mes billets', 'My tickets')) + '</a>' : '') + '</div>' : '') +
      '<div class="carte tarif"><span class="bracelet" style="background:var(--nuit-c);color:var(--nuit)">' + ico('ticket') + '</span><div class="txt"><b>' + esc(t('passJour')) + '</b><span>' + esc(t('passJourTxt')) + '</span></div><div class="prix">' + Number(C.tarifs.passJour).toLocaleString('fr-FR') + '<small> FCFA</small></div></div>' +
      '<div class="carte tarif"><span class="bracelet" style="background:var(--or-c);color:#8a6200">' + ico('bracelet') + '</span><div class="txt"><b>' + esc(t('braceletT')) + '</b><span>' + esc(t('braceletTxt')) + '</span></div><div class="prix">' + Number(C.tarifs.bracelet).toLocaleString('fr-FR') + '<small> FCFA</small></div></div>' +
      '<div class="carte tarif"><span class="bracelet" style="background:var(--vert-c);color:var(--vert)">' + ico('famille') + '</span><div class="txt"><b>' + esc(t('gratuit')) + '</b><span>' + esc(t('gratuitTxt')) + '</span></div><div class="prix" style="color:var(--vert)">0<small> FCFA</small></div></div>' +
      '<div class="info">' + ico('info') + '<p>' + esc(t('billetsOu')) + '</p></div></div>' +
      '<h2 class="titre">' + esc(t('calcul')) + '</h2>' +
      '<div class="pad" style="padding-top:0"><div class="carte">' +
      compteur('a', t('adultes'), fcfa(C.tarifs.passJour) + ' / ' + (langue === 'en' ? 'visit' : 'visite')) + compteur('p', t('petits'), t('gratuit')) + compteur('v', t('visites'), '1 → ' + JOURS.length) +
      '</div><div class="resultat" id="res" style="margin-top:10px" aria-live="polite"></div></div>';
    majCalc();
  };
  function compteur(k, label, sous) {
    return '<div class="compteur"><div>' + esc(label) + '<small>' + esc(sous) + '</small></div><div class="qte"><button type="button" data-moins="' + k + '" aria-label="−">−</button><output id="o-' + k + '">' + calc[k] + '</output><button type="button" data-plus="' + k + '" aria-label="+">+</button></div></div>';
  }
  function majCalc() {
    ['a', 'p', 'v'].forEach(function (k) { var o = $('#o-' + k); if (o) o.textContent = calc[k]; });
    var res = $('#res'); if (!res) return;
    var pass = calc.a * calc.v * C.tarifs.passJour, brac = calc.a * C.tarifs.bracelet, best = Math.min(pass, brac), n = calc.a + calc.p;
    var conseil = calc.a === 0 ? '' : (brac < pass ? t('conseilBracelet') + ' ' + fcfa(pass - brac) + '.' : (brac === pass ? t('egal') : t('conseilPass')));
    res.innerHTML = '<p>' + esc(t('totalPour')) + ' ' + n + ' ' + esc(n > 1 ? t('personnes') : t('personne')) + '</p><div class="total">' + fcfa(best) + '</div>' +
      (conseil ? '<p>' + esc(conseil) + '</p>' : '') + (calc.p ? '<p>' + calc.p + ' × ' + esc(t('gratuit').toLowerCase()) + ' (−' + C.tarifs.gratuitMoinsDe + ' ' + (langue === 'en' ? 'yrs' : 'ans') + ')</p>' : '');
    S.ecrire('calc', calc);
  }

  // ---- Infos ----
  ecrans.infos = function () {
    var e = C.evenement;
    vue.innerHTML = entete(t('infosPratiques'), C.evenement.nom, '#plus') +
      '<div class="pile pad">' +
      '<div class="carte pile" style="gap:8px">' +
      '<div><span class="meta">' + esc(t('quand')) + '</span><br><b>' + esc(fmtJour(e.debut, { day: 'numeric', month: 'long', year: 'numeric' })) + ' → ' + esc(fmtJour(e.fin, { day: 'numeric', month: 'long', year: 'numeric' })) + '</b></div>' +
      '<div><span class="meta">' + esc(t('ou')) + '</span><br><b>' + esc(langue === 'en' ? e.lieuEn : e.lieu) + '</b></div>' +
      '<div><span class="meta">' + esc(t('horaires')) + '</span><br><b>' + esc(e.horaires ? L(e.horaires) : t('horairesAC')) + '</b></div>' +
      '<a class="btn petit contour" style="width:100%" href="' + e.itineraire + '" target="_blank" rel="noopener">' + ico('pin') + esc(t('itineraire')) + '</a></div>' +
      lienLigne('#billets', 'ticket', t('billets'), fcfa(C.tarifs.passJour) + ' · ' + fcfa(C.tarifs.bracelet)) +
      lienLigne('#eco', 'feuille', t('eco'), t('triTitre')) +
      '</div>' +
      '<h2 class="titre">' + esc(t('contact')) + '</h2><div class="pile pad" style="padding-top:0">' +
      lienLigne('tel:' + C.contact.telephone.replace(/\s/g, ''), 'tel', t('appeler'), C.contact.telephone) +
      lienLigne(wa(C.contact.whatsapp, 'Bonjour YA-FE, '), 'wa', t('ecrireWa'), C.contact.telephone, true) +
      lienLigne('mailto:' + C.contact.email, 'mail', t('ecrireMail'), C.contact.email) +
      lienLigne(e.siteWeb, 'web', t('siteOfficiel'), 'ya-fe.com', true) + '</div>' +
      '<h2 class="titre">' + esc(t('faq')) + '</h2><div class="pile pad" style="padding-top:0">' +
      D.faq.map(function (f) { return '<details class="faq"><summary>' + esc(L(f.q)) + '</summary><p>' + esc(L(f.r)) + '</p></details>'; }).join('') + '</div>' +
      '<h2 class="titre">' + esc(t('avis')) + '</h2><div class="pad" style="padding-top:0">' + blocAvis() + '</div>' +
      blocInstaller() +
      '<div class="pad"><a class="ligne-lien" href="#orga"><span class="ico">' + ico('cadenas') + '</span><span class="txt"><b>' + esc(t('orga')) + '</b></span>' + ico('fleche') + '</a></div>' +
      pied();
    brancherAvis();
  };
  function lienLigne(href, i, titre, sous, externe) {
    return '<a class="ligne-lien" href="' + esc(href) + '"' + (externe ? ' target="_blank" rel="noopener"' : '') + '><span class="ico">' + ico(i) + '</span><span class="txt"><b>' + esc(titre) + '</b>' + (sous ? '<span>' + esc(sous) + '</span>' : '') + '</span>' + ico('fleche') + '</a>';
  }
  function blocAvis() {
    if (S.lire('avisDonne', false)) return '<div class="carte vide">' + ico('etoile') + esc(t('avisOk')) + '</div>';
    return '<form class="carte" id="f-avis"><p style="margin:0;text-align:center;font-weight:700">' + esc(t('avisTxt')) + '</p><div class="etoiles" role="radiogroup">' +
      [1, 2, 3, 4, 5].map(function (n) { return '<button type="button" data-note="' + n + '" aria-pressed="false" aria-label="' + n + '/5">' + icoPlein('etoile') + '</button>'; }).join('') + '</div>' +
      '<label class="champ">' + esc(t('avisCom')) + '<textarea name="commentaire" maxlength="500" rows="2"></textarea></label><button class="btn" type="submit" disabled>' + esc(t('envoyer')) + '</button></form>';
  }
  function brancherAvis() {
    var f = $('#f-avis'); if (!f) return; var note = 0;
    $$('[data-note]', f).forEach(function (b) {
      b.addEventListener('click', function () {
        note = +b.dataset.note;
        $$('[data-note]', f).forEach(function (x) { x.setAttribute('aria-pressed', +x.dataset.note <= note); });
        f.querySelector('[type=submit]').disabled = false;
      });
    });
    f.addEventListener('submit', function (e) {
      e.preventDefault(); if (!note) return;
      var com = f.commentaire.value.trim();
      function fin() { S.ecrire('avisDonne', true); toast(t('avisOk')); f.outerHTML = blocAvis(); }
      envoyer('avis', { note: note, commentaire: com || null, langue: langue }, f, fin, function () {
        if (com || note <= 2) window.open(wa(C.contact.whatsapp, 'Avis YA-FE 2026 : ' + note + '/5' + (com ? '\n' + com : '')), '_blank', 'noopener');
        fin();
      });
    });
  }

  // ---- Installer / partager ----
  var invite = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); invite = e; });
  function estInstallee() { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone; }
  function blocInstaller() {
    if (estInstallee()) return '<div class="pad"><button class="btn contour" type="button" data-partager-app>' + ico('partage') + esc(t('partagerApp')) + '</button></div>';
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    return '<div class="pad"><div class="carte pile"><b>' + esc(t('installer')) + '</b><p class="note" style="margin:0">' + esc(t('installerTxt')) + (ios ? ' ' + esc(t('installerIos')) : '') + '</p>' +
      '<div class="rangee">' + (ios ? '' : '<button class="btn petit" type="button" data-installer>' + ico('installer') + esc(t('installer')) + '</button>') +
      '<button class="btn petit contour" type="button" data-partager-app>' + ico('partage') + esc(t('partagerApp')) + '</button></div></div></div>';
  }
  function partager(texte, url) {
    if (navigator.share) { navigator.share({ title: 'YA-FE 2026', text: texte, url: url }).catch(function () {}); return; }
    window.open('https://wa.me/?text=' + encodeURIComponent(texte + ' ' + url), '_blank', 'noopener');
  }
  function urlApp() { return C.urlPublique || (location.origin + location.pathname); }

  // ---- Agenda (.ics) ----
  function telechargerIcs(x) {
    var p = x.jour.split('-'), h = x.h.split(':');
    // Yaoundé = UTC+1 toute l'année
    var debut = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], +h[0] - 1, +h[1])), fin = new Date(debut.getTime() + 36e5);
    function f(d) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }
    var z = zone(x.zone);
    var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//YA-FE Connect//FR', 'BEGIN:VEVENT', 'UID:' + x.id + '@yafe', 'DTSTAMP:' + f(new Date()), 'DTSTART:' + f(debut), 'DTEND:' + f(fin),
      'SUMMARY:' + ('YA-FE · ' + L(x.titre)).replace(/[,;]/g, ' '), 'LOCATION:' + (C.evenement.lieu + (z ? ' - ' + L(z.nom) : '')).replace(/[,;]/g, ' '),
      'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:YA-FE', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'yafe-' + x.jour + '-' + x.h.replace(':', 'h') + '.ics';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  // ---- Éco-festival ----
  var quizEtat = { i: 0, score: 0, fini: false };
  ecrans.eco = function (param) {
    if (param === 'signaler') return ecranSignaler();
    var badge = S.lire('badgeEco', false);
    vue.innerHTML = entete(t('eco'), C.eco.partenaire, '#accueil') +
      '<section class="eco-tete"><h2 class="titre-fete">' + esc(t('triTitre')) + '</h2><p>' + esc(t('triTxt')) + '</p></section>' +
      '<div class="pile pad">' + D.tri.map(function (b) { return '<div class="carte bac"><i style="background:' + b.couleur + '"></i><div><b>' + esc(L(b.bac)) + '</b><span>' + esc(L(b.ex)) + '</span></div></div>'; }).join('') +
      '<a class="btn petit contour" style="width:100%" href="#plan/eco">' + ico('plan') + esc(t('pointsTri')) + '</a></div>' +
      '<h2 class="titre">' + esc(t('quizTitre')) + '</h2><div class="pad" style="padding-top:0" id="quiz">' + (badge ? badgeEco() : quizHtml()) + '</div>' +
      '<h2 class="titre">' + esc(t('signaler')) + '</h2><div class="pad" style="padding-top:0"><div class="carte pile"><p class="note" style="margin:0">' + esc(t('signalerTxt')) + '</p><a class="btn rouge" href="#eco/signaler">' + ico('alerte') + esc(t('signaler')) + '</a></div></div>' +
      '<p class="note pad">' + esc(t('ecoPar')) + ' <b>' + esc(C.eco.partenaire) + '</b> · <a href="mailto:' + C.eco.email + '">' + esc(C.eco.email) + '</a></p>';
  };
  function quizHtml() {
    if (quizEtat.fini) return '<div class="carte pile" style="text-align:center"><b>' + esc(t('quizRate')) + ' (' + quizEtat.score + '/' + D.quiz.length + ')</b><button class="btn" type="button" data-quiz-reset>' + esc(t('recommencer')) + '</button></div>';
    var q = D.quiz[quizEtat.i];
    return '<div class="carte"><p class="meta" style="margin:0 0 4px">' + (quizEtat.i + 1) + ' / ' + D.quiz.length + '</p><p class="quiz-q">' + esc(L(q.q)) + '</p><div class="quiz-choix">' +
      q.choix.map(function (c, k) { return '<button type="button" data-rep="' + k + '"><i style="background:' + D.tri[c].couleur + '"></i>' + esc(L(D.tri[c].bac)) + '</button>'; }).join('') + '</div></div>';
  }
  function badgeEco() {
    return '<div class="carte badge-eco"><div class="medaille">' + ico('feuille') + '</div><b style="font-size:18px">' + esc(t('quizBravo')) + '</b><span class="tag" style="align-self:center;background:var(--vert-c);color:var(--vert)">YA-FE 2026</span>' +
      '<button class="btn vert petit" type="button" data-partage-badge>' + ico('partage') + esc(t('partager')) + '</button></div>';
  }
  function repondreQuiz(k, bouton) {
    var q = D.quiz[quizEtat.i], bon = k === q.bon;
    $$('[data-rep]').forEach(function (b) { b.disabled = true; if (+b.dataset.rep === q.bon) b.classList.add('bon'); });
    if (!bon) bouton.classList.add('faux'); else quizEtat.score++;
    setTimeout(function () {
      quizEtat.i++;
      if (quizEtat.i >= D.quiz.length) {
        if (quizEtat.score === D.quiz.length) { S.ecrire('badgeEco', true); $('#quiz').innerHTML = badgeEco(); return; }
        quizEtat.fini = true;
      }
      $('#quiz').innerHTML = quizHtml();
    }, 900);
  }
  function ecranSignaler() {
    var types = ['dechets', 'poubelle_pleine', 'toilettes', 'securite', 'autre'];
    vue.innerHTML = entete(t('signaler'), t('eco'), '#eco') +
      '<form class="pad" id="f-sig" novalidate>' +
      '<label class="champ">' + esc(t('zone')) + ' *<select name="zone" required>' + D.zones.map(function (z) { return '<option value="' + z.id + '">' + esc(L(z.nom)) + '</option>'; }).join('') + '</select></label>' +
      '<fieldset style="border:0;padding:0;margin:0"><legend style="font-size:13px;font-weight:700;margin-bottom:6px">' + esc(t('typeSig')) + ' *</legend><div class="puces" style="padding:0;flex-wrap:wrap">' +
      types.map(function (k, i) { return '<button class="puce" type="button" data-type="' + k + '" aria-pressed="' + (i === 0) + '">' + esc(t(k)) + '</button>'; }).join('') + '</div></fieldset>' +
      '<label class="champ">' + esc(t('details')) + '<textarea name="details" maxlength="300" rows="2"></textarea></label>' +
      '<button class="btn rouge" type="submit">' + ico('alerte') + esc(t('envoyer')) + '</button></form>';
    var f = $('#f-sig'), type = 'dechets';
    $$('[data-type]', f).forEach(function (b) { b.addEventListener('click', function () { type = b.dataset.type; $$('[data-type]', f).forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); }); });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = donneesForm(f), z = zone(v.zone);
      var texte = 'Signalement YA-FE 2026\nEspace : ' + L(z.nom) + '\nProblème : ' + T.fr[type] + (v.details ? '\nPrécisions : ' + v.details : '');
      envoyer('signalements', { zone: v.zone, type: type, details: v.details || null }, f,
        function () { succes(t('signalOk'), '#eco'); },
        function () { window.open(wa(C.eco.whatsapp, texte), '_blank', 'noopener'); succes(t('signalOk'), '#eco'); });
    });
  }

  // ---- Pages univers : Gastronomie, Jeux & Manèges, Activités familiales ----
  var PAGES_UNIVERS = {
    gastronomie: { titre: 'gastronomie', img: 'gastronomie', couleur: 'var(--t-jaune)', icoC: '#16123a', icone: 'couverts', zone: 'saveurs', cats: ['saveurs'],
      texte: { fr: 'Street food, spécialités régionales, cuisine africaine et internationale, desserts et boissons : les saveurs du Cameroun et du monde, à partager en famille.',
               en: 'Street food, regional specialities, African and international cuisine, desserts and drinks: flavours of Cameroon and the world to share as a family.' } },
    maneges: { titre: 'maneges', img: 'manèges', couleur: 'var(--t-bleu)', icone: 'roue', zone: 'foraine', progCats: ['famille'],
      texte: { fr: 'Grande roue, montagnes russes, autos tamponneuses, carrousels, structures gonflables et jeux : la fête foraine pour les petits et les grands.',
               en: 'Ferris wheel, roller coaster, bumper cars, carousels, bouncy castles and games: the funfair for young and old.' } },
    famille: { titre: 'famille', img: 'jeux', couleur: 'var(--t-vert)', icone: 'famille', zone: 'enfants', progCats: ['enfants', 'famille', 'eco'],
      texte: { fr: 'Animations, jeux et espace enfants : des moments à vivre ensemble, de l\'après-midi au concert du soir.',
               en: 'Activities, games and a kids area: moments to share, from the afternoon to the evening concert.' } }
  };
  function ecranUnivers(cle) {
    var u = PAGES_UNIVERS[cle], z = zone(u.zone), now = maintenantYaounde();
    var depuis = now.jour < C.evenement.debut ? C.evenement.debut : now.jour;
    var prog = contenu.programme.filter(function (x) { return x.jour >= depuis && (x.zone === u.zone || (u.progCats && u.progCats.indexOf(x.cat) !== -1)); })
      .sort(function (a, b) { return (a.jour + a.h) < (b.jour + b.h) ? -1 : 1; }).slice(0, 5);
    var expos = u.cats ? contenu.exposants.filter(function (x) { return u.cats.indexOf(x.cat) !== -1; }) : [];
    vue.innerHTML = entete(t(u.titre), C.evenement.nom, '#accueil') +
      '<section class="univers-tete" style="background-color:' + u.couleur + '">' + photo(u.img, '', '') + '<span class="badge-u" style="background:' + u.couleur + ';color:' + (u.icoC || '#fff') + '">' + ico(u.icone) + '</span><h2>' + esc(t(u.titre)) + '</h2><p>' + esc(L(u.texte)) + '</p></section>' +
      '<div class="pad rangee"><a class="btn petit" href="#plan/' + u.zone + '">' + ico('pin') + esc(t('voirSurPlan')) + (z ? ' · ' + esc(L(z.nom)) : '') + '</a>' +
      (u.cats ? '<a class="btn petit contour" href="#exposants">' + esc(t('voirExposants')) + '</a>' : '') + '</div>' +
      (u.cats ? (expos.length ? '<div class="pile pad" style="padding-top:0">' + expos.map(function (x) { return '<div class="carte"><b>' + esc(L(x.nom)) + '</b>' + (x.stand ? ' <span class="stand">' + esc(x.stand) + '</span>' : '') + (x.texte ? '<p class="note" style="margin:4px 0 0">' + esc(L(x.texte)) + '</p>' : '') + '</div>'; }).join('') + '</div>'
        : '<div class="pad" style="padding-top:0"><div class="carte vide">' + ico('exposants') + esc(t('expoVide')) + '</div></div>') : '') +
      '<h2 class="titre">' + esc(t('aVenir')) + '<a href="#programme">' + esc(t('voirTout')) + '</a></h2>' +
      '<div class="pile pad" style="padding-top:0">' + (prog.length ? prog.map(function (x) { return creneau(x, { avecJour: true }); }).join('') : '<div class="carte vide">' + esc(langue === 'en' ? 'The programme for this area will be announced by the organisers.' : 'Le programme de cet espace sera annoncé par l\'organisation.') + '</div>') + '</div>' + pied();
  }
  ecrans.gastronomie = function () { ecranUnivers('gastronomie'); };
  ecrans.maneges = function () { ecranUnivers('maneges'); };
  ecrans.famille = function () { ecranUnivers('famille'); };

  // ---- Galerie (photos de ya-fe.com) ----
  var GALERIE = [
    { k: 'spectacle', l: { fr: 'Le Grand Podium', en: 'The Main Stage' } },
    { k: 'concert', l: { fr: 'Concerts & animations', en: 'Concerts & shows' } },
    { k: 'gastronomie', l: { fr: 'Gastronomie', en: 'Food' } },
    { k: 'manèges', l: { fr: 'Jeux & manèges', en: 'Games & rides' } },
    { k: 'jeux', l: { fr: 'En famille', en: 'Family time' } },
    { k: 'shopping', l: { fr: 'Village des exposants', en: 'Exhibitors village' } },
    { k: 'commerce', l: { fr: 'Commerce', en: 'Shopping' } }
  ];
  ecrans.galerie = function () {
    vue.innerHTML = entete(t('galerie')) + '<p class="sous" style="margin-top:12px">' + esc(t('galerieTxt')) + '</p>' +
      '<div class="galerie">' + GALERIE.map(function (g, i) { return '<button type="button" data-photo="' + i + '">' + photo(g.k, '', L(g.l)) + '<span>' + esc(L(g.l)) + '</span></button>'; }).join('') + '</div>' +
      '<div class="pad"><a class="btn contour" href="' + C.evenement.siteWeb + '" target="_blank" rel="noopener">' + ico('image') + esc(t('galerieSite')) + '</a></div>';
  };
  function ouvrirPhoto(i) {
    var g = GALERIE[i]; if (!g) return;
    var v = document.createElement('div'); v.className = 'visionneuse'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-modal', 'true');
    v.innerHTML = '<button class="rond" type="button" data-fermer aria-label="' + esc(t('fermer')) + '" style="background:rgba(255,255,255,.15);color:#fff">✕</button>' + photo(g.k, '', L(g.l)) + '<p>' + esc(L(g.l)) + '</p>';
    calque(v); v.querySelector('button').focus();
  }

  // ---- Plus (et menu latéral) ----
  function listePlus() {
    var th = themeActif();
    return '<div class="liste-plus">' +
      (mesBillets.length || modeBilletterie() ? lienPlus('#mesbillets', 'qr', 'c3', TT('Mes billets', 'My tickets'), mesBillets.length ? String(mesBillets.length) : '') : '') +
      lienPlus('#exposants', 'exposants', 'c1', t('exposants'), t('devenirExposant')) +
      lienPlus('#billets', 'ticket', 'c2', t('pass'), fcfa(C.tarifs.passJour) + ' · ' + fcfa(C.tarifs.bracelet)) +
      lienPlus('#eco', 'feuille', 'c3', t('eco'), t('triTitre')) +
      lienPlus('#infos', 'info', 'c4', t('infosPratiques'), t('faq') + ' · ' + t('contact')) +
      lienPlus('#annonces', 'cloche', 'c5', t('notifications'), '') +
      '</div>' +
      '<h2 class="titre" style="margin:18px 0 8px">' + esc(t('modes')) + '</h2>' +
      '<div class="bascule"><button type="button" class="b-sombre" data-theme-choix="sombre" aria-pressed="' + (th === 'sombre') + '">' + ico('lune') + esc(t('sombre')) + '</button>' +
      '<button type="button" class="b-clair" data-theme-choix="clair" aria-pressed="' + (th === 'clair') + '">' + ico('soleil') + esc(t('clair')) + '</button></div>' +
      '<h2 class="titre" style="margin:18px 0 8px">' + esc(t('langueTitre')) + '</h2>' +
      '<div class="bascule"><button type="button" data-langue-choix="fr" aria-pressed="' + (langue === 'fr') + '">Français</button><button type="button" data-langue-choix="en" aria-pressed="' + (langue === 'en') + '">English</button></div>' +
      '<div style="margin-top:14px" class="liste-plus">' + (modeBilletterie() ? lienPlus('#controle', 'scan', 'c6', TT('Contrôle des entrées', 'Gate control'), TT('Personnel', 'Staff')) : '') + lienPlus('#orga', 'cadenas', 'c6', t('orga'), '') + '</div>';
  }
  function lienPlus(href, i, c, titre, sous) {
    return '<a class="ligne-lien" href="' + href + '"><span class="ico ' + c + '">' + ico(i) + '</span><span class="txt"><b>' + esc(titre) + '</b>' + (sous ? '<span>' + esc(sous) + '</span>' : '') + '</span>' + ico('fleche') + '</a>';
  }
  ecrans.plus = function () {
    vue.innerHTML = entete(t('plus')) + '<div class="pad">' + listePlus() + '</div>' + blocInstaller() + pied();
  };
  function ouvrirMenu() {
    fermerCalques();
    var voile = document.createElement('div'); voile.className = 'voile-menu'; voile.dataset.fermer = '';
    var tiroir = document.createElement('nav'); tiroir.className = 'tiroir'; tiroir.setAttribute('aria-label', t('menu'));
    tiroir.innerHTML = '<div class="haut"><img src="' + logoTheme() + '" alt="YA-FE"><button class="icone-tete" type="button" data-fermer aria-label="' + esc(t('fermer')) + '">✕</button></div>' +
      lienPlus('#accueil', 'accueil', 'c4', t('accueil'), '') + lienPlus('#programme', 'programme', 'c3', t('programme'), '') + lienPlus('#plan', 'plan', 'c2', t('plan'), '') +
      lienPlus('#gastronomie', 'couverts', 'c5', t('gastronomie'), '') + lienPlus('#maneges', 'roue', 'c4', t('maneges'), '') + lienPlus('#famille', 'famille', 'c3', t('famille'), '') +
      lienPlus('#galerie', 'image', 'c1', t('galerie'), '') + listePlus();
    calque(voile); calque(tiroir);
    var f = tiroir.querySelector('button'); if (f) f.focus();
  }
  function fermerCalques() { $$('.voile-menu, .tiroir, .visionneuse').forEach(function (e) { e.remove(); }); }

  // ---- Annonces (cloche) ----
  ecrans.annonces = function () {
    var a = contenu.annonces[0]; if (a) S.ecrire('annonceVue', String(a.id) + L(a.texte).length);
    vue.innerHTML = entete(t('notifications'), C.evenement.nom, '#accueil') + '<div class="pile pad">' +
      (contenu.annonces.length ? contenu.annonces.map(function (x) { return '<div class="carte notif' + (x.urgente ? ' urgente' : '') + '"><span class="ico">' + ico(x.urgente ? 'alerte' : 'megaphone') + '</span><p style="margin:0">' + esc(L(x.texte)) + '</p></div>'; }).join('')
        : '<div class="carte vide">' + ico('cloche') + esc(t('aucuneAnnonce')) + '</div>') + '</div>';
  };

  // ============ Outils communs ============
  function TT(fr, en) { return langue === 'en' ? en : fr; }
  var scriptsCharges = {};
  var GLOBALE_DE = { 'leaflet.js': 'L', 'qrcode.min.js': 'QRCode', 'jsQR.js': 'jsQR' };
  function chargerScript(src) {
    var g = GLOBALE_DE[src.split('/').pop()]; if (g && window[g]) return Promise.resolve();
    if (scriptsCharges[src]) return scriptsCharges[src];
    scriptsCharges[src] = new Promise(function (ok, ko) { var sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = function () { delete scriptsCharges[src]; ko(); }; document.head.appendChild(sc); });
    return scriptsCharges[src];
  }
  function chargerCss(href) { if (document.querySelector('style[data-leaflet]')) return; if (document.querySelector('link[href="' + href + '"]')) return; var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l); }
  function aleatoire(n, alphabet) { var a = alphabet || 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', o = new Uint8Array(n); crypto.getRandomValues(o); return Array.prototype.map.call(o, function (x) { return a[x % a.length]; }).join(''); }

  // ============ Carte en direct ============
  // Onglet Plan : « Carte en direct » (position réelle, ami, stand) ou « Plan du site » (schéma des espaces).
  var carte = null, coucheMoi = null, coucheAmi = null, coucheLieu = null, suiviGeo = null, maPos = null, suiviAmi = null, envoiPartage = null;
  var partage = S.lire('partage', null); // { code, secret } quand on partage sa position en direct
  function distanceM(a, b) {
    var R = 6371000, r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLng = (b[1] - a[1]) * r;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function direction(a, b) {
    var r = Math.PI / 180, y = Math.sin((b[1] - a[1]) * r) * Math.cos(b[0] * r);
    var x = Math.cos(a[0] * r) * Math.sin(b[0] * r) - Math.sin(a[0] * r) * Math.cos(b[0] * r) * Math.cos((b[1] - a[1]) * r);
    var deg = (Math.atan2(y, x) / r + 360) % 360;
    var noms = langue === 'en' ? ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'] : ['le nord', 'le nord-est', "l'est", 'le sud-est', 'le sud', 'le sud-ouest', "l'ouest", 'le nord-ouest'];
    return noms[Math.round(deg / 45) % 8];
  }
  function fmtDistance(m) { return m < 1000 ? Math.round(m / 5) * 5 + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km'; }
  function lienPieton(lat, lng) { return 'https://www.google.com/maps/dir/?api=1&destination=' + lat + ',' + lng + '&travelmode=walking'; }
  function pastilleCarte(couleur, texte) {
    return window.L.divIcon({ className: '', iconSize: [34, 34], iconAnchor: [17, 17],
      html: '<span class="pt-carte" style="background:' + couleur + '">' + esc(texte) + '</span>' });
  }

  function ecranCarte(mode, arg) {
    // mode : null (ma position), 'ami' (code ou lat,lng,nom), 'lieu' (lat,lng,nom)
    var cible = null;
    if ((mode === 'ami' || mode === 'lieu') && arg && arg.indexOf(',') > 0) {
      var p = decodeURIComponent(arg).split(','); cible = { lat: +p[0], lng: +p[1], nom: p.slice(2).join(',') || (mode === 'ami' ? TT('Votre ami', 'Your friend') : TT('Destination', 'Destination')) };
      if (!isFinite(cible.lat) || !isFinite(cible.lng)) cible = null;
    }
    var codeAmi = mode === 'ami' && arg && /^[A-Z0-9]{8}$/.test(arg) ? arg : null;
    vue.innerHTML = entete(t('plan')) + ongletsPlan('carte') +
      '<div class="cadre-carte"><div id="carte" role="application" aria-label="' + esc(TT('Carte du festival', 'Festival map')) + '"></div>' +
      '<button class="btn-carte" type="button" data-geo aria-label="' + esc(TT('Me localiser', 'Locate me')) + '">' + ico('cible') + '</button></div>' +
      '<div class="pad pile" id="infos-carte"></div>';
    chargerCss(RACINE + 'js/vendor/leaflet/leaflet.css');
    chargerScript(RACINE + 'js/vendor/leaflet/leaflet.js').then(function () { initCarte(cible, mode, codeAmi); })
      .catch(function () { $('#carte').innerHTML = '<div class="vide">' + esc(TT('La carte n\'a pas pu se charger.', 'The map could not load.')) + '</div>'; });
    majInfosCarte(cible, mode, codeAmi);
  }
  function ongletsPlan(actif) {
    return '<div class="segment" role="tablist"><a href="#plan" role="tab" aria-selected="' + (actif === 'carte') + '">' + ico('cible') + esc(TT('Carte en direct', 'Live map')) + '</a>' +
      '<a href="#plan/site" role="tab" aria-selected="' + (actif === 'site') + '">' + ico('plan') + esc(TT('Plan du site', 'Site plan')) + '</a></div>';
  }
  function initCarte(cible, mode, codeAmi) {
    var el = $('#carte'); if (!el || !window.L) return;
    if (carte) { try { carte.remove(); } catch (e) {} carte = null; }
    var L = window.L;
    carte = L.map(el, { zoomControl: true, attributionControl: true }).setView(C.carte.centre, C.carte.zoom);
    L.tileLayer(C.carte.tuiles, { maxZoom: 19, attribution: C.carte.attribution }).addTo(carte);
    L.marker(C.carte.centre, { icon: pastilleCarte('#e31b23', '★') }).addTo(carte).bindPopup('<b>YA-FE 2026</b><br>' + esc(TT(C.evenement.lieu, C.evenement.lieuEn)));
    // Exposants qui ont une position GPS
    contenu.exposants.forEach(function (x) {
      if (x.lat == null || x.lng == null) return;
      L.marker([x.lat, x.lng], { icon: pastilleCarte(couleurCat[x.cat] || '#1d2a68', (x.stand || '').slice(0, 4) || '•') }).addTo(carte)
        .bindPopup('<b>' + esc(L_(x.nom)) + '</b>' + (x.stand ? '<br>Stand ' + esc(x.stand) : '') + '<br><a href="' + lienPieton(x.lat, x.lng) + '" target="_blank" rel="noopener">' + esc(TT('Y aller à pied', 'Walk there')) + '</a>');
    });
    if (cible) placerCible(cible, mode);
    if (maPos) placerMoi();
    if (codeAmi) suivreAmi(codeAmi);
    setTimeout(function () { if (carte) carte.invalidateSize(); }, 200);
  }
  function L_(o) { return L(o); }
  function placerCible(c, mode) {
    if (!carte) return;
    var L = window.L;
    if (coucheLieu) carte.removeLayer(coucheLieu);
    coucheLieu = L.marker([c.lat, c.lng], { icon: pastilleCarte(mode === 'ami' ? '#e5007d' : '#110cac', mode === 'ami' ? (c.nom || '?').slice(0, 1).toUpperCase() : '⚑') }).addTo(carte).bindPopup('<b>' + esc(c.nom) + '</b>');
    if (maPos) carte.fitBounds([[c.lat, c.lng], [maPos.lat, maPos.lng]], { padding: [40, 40], maxZoom: 18 }); else carte.setView([c.lat, c.lng], 18);
  }
  function placerMoi() {
    if (!carte || !maPos) return;
    var L = window.L;
    if (coucheMoi) { coucheMoi.marker.setLatLng([maPos.lat, maPos.lng]); coucheMoi.cercle.setLatLng([maPos.lat, maPos.lng]).setRadius(maPos.precision || 20); return; }
    coucheMoi = {
      cercle: L.circle([maPos.lat, maPos.lng], { radius: maPos.precision || 20, color: '#2b6cff', weight: 1, fillOpacity: .12 }).addTo(carte),
      marker: L.marker([maPos.lat, maPos.lng], { icon: L.divIcon({ className: '', iconSize: [22, 22], iconAnchor: [11, 11], html: '<span class="pt-moi"></span>' }) }).addTo(carte)
    };
  }
  function demarrerGeo(recentrer) {
    if (suiviGeo != null) { if (maPos && carte) carte.setView([maPos.lat, maPos.lng], 18); return; }
    function surPos(p) {
      maPos = { lat: p.coords.latitude, lng: p.coords.longitude, precision: Math.round(p.coords.accuracy || 0) };
      placerMoi();
      if (recentrer && carte) { carte.setView([maPos.lat, maPos.lng], 18); recentrer = false; }
      majInfosCarte();
      if (partage && db) envoyerPartage();
    }
    function surErreur() {
      if (HOTE) { // démonstration : position simulée près de l'entrée
        maPos = { lat: C.carte.centre[0] - 0.0006, lng: C.carte.centre[1] + 0.0004, precision: 15, simulee: true };
        placerMoi(); if (carte) carte.setView([maPos.lat, maPos.lng], 18); majInfosCarte(); return;
      }
      toast(TT('Position indisponible : autorisez la localisation dans le navigateur.', 'Location unavailable: allow location access in your browser.'));
      suiviGeo = null;
    }
    if (!navigator.geolocation) { surErreur(); return; }
    suiviGeo = navigator.geolocation.watchPosition(surPos, surErreur, { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 });
  }
  function arreterGeo() { if (suiviGeo != null && navigator.geolocation) navigator.geolocation.clearWatch(suiviGeo); suiviGeo = null; }
  var etatCarte = {};
  function majInfosCarte(cible, mode, codeAmi) {
    if (cible !== undefined) etatCarte = { cible: cible, mode: mode, codeAmi: codeAmi };
    var z = $('#infos-carte'); if (!z) return;
    var c = etatCarte.cible, h = '';
    if (c && maPos) {
      var d = distanceM([maPos.lat, maPos.lng], [c.lat, c.lng]);
      h += '<div class="carte cible-info"><b>' + esc(c.nom) + '</b><span class="gros-dist">' + fmtDistance(d) + '</span><span class="note">' + esc(TT('vers ', 'towards ') + direction([maPos.lat, maPos.lng], [c.lat, c.lng])) + (c.maj ? ' · ' + esc(TT('mis à jour ', 'updated ') + c.maj) : '') + '</span>' +
        '<a class="btn petit" href="' + lienPieton(c.lat, c.lng) + '" target="_blank" rel="noopener">' + ico('pin') + esc(TT('Itinéraire à pied', 'Walking directions')) + '</a></div>';
    } else if (c) {
      h += '<div class="info">' + ico('info') + '<p>' + esc(TT('Touchez le bouton de localisation pour voir la distance jusqu\'à ', 'Tap the locate button to see the distance to ') + c.nom + '.') + '</p></div>';
    }
    h += '<div class="carte pile">' +
      '<b>' + esc(TT('Retrouvez vos proches', 'Find your friends')) + '</b>' +
      '<p class="note" style="margin:0">' + esc(db ? TT('Partagez votre position en direct pendant 3 heures : votre ami vous voit bouger sur la carte.', 'Share your live location for 3 hours: your friend sees you move on the map.') : TT('Envoyez votre position par WhatsApp : votre ami la voit sur la carte et peut vous rejoindre à pied.', 'Send your location on WhatsApp: your friend sees it on the map and can walk to you.')) + '</p>' +
      '<label class="champ">' + esc(TT('Votre prénom', 'Your first name')) + '<input id="mon-nom" maxlength="30" value="' + esc(S.lire('monNom', '')) + '" autocomplete="given-name"></label>' +
      (partage && db ? '<div class="info vert">' + ico('cible') + '<p>' + esc(TT('Partage en direct actif · code ', 'Live sharing on · code ') + partage.code) + '</p></div><div class="rangee"><button class="btn petit" type="button" data-partage-pos>' + ico('partage') + esc(TT('Renvoyer le lien', 'Send link again')) + '</button><button class="btn petit contour" type="button" data-stop-partage>' + esc(TT('Arrêter le partage', 'Stop sharing')) + '</button></div>'
        : '<button class="btn wa" type="button" data-partage-pos>' + ico('wa') + esc(TT('Envoyer ma position à un ami', 'Send my location to a friend')) + '</button>') +
      '</div>' +
      '<div class="carte pile"><b>' + esc(TT('Aller à un stand', 'Go to a stall')) + '</b><p class="note" style="margin:0">' + esc(contenu.exposants.some(function (x) { return x.lat != null; }) ? TT('Les stands positionnés apparaissent sur la carte : touchez-en un, puis « Y aller ».', 'Placed stalls appear on the map: tap one, then “Walk there”.') : TT('Les stands apparaîtront sur la carte dès que l\'organisation les aura positionnés. En attendant, le plan du site montre les espaces.', 'Stalls will appear on the map once the organisers place them. Meanwhile, the site plan shows the areas.')) + '</p>' +
      '<div class="rangee"><a class="btn petit contour" href="#exposants">' + esc(t('exposants')) + '</a><a class="btn petit contour" href="#plan/site">' + esc(TT('Plan du site', 'Site plan')) + '</a></div></div>' +
      (maPos && maPos.simulee ? '<p class="note">' + esc(TT('Démonstration : position simulée près du Palais des Congrès.', 'Demo: simulated position near the Conference Centre.')) + '</p>' : '');
    z.innerHTML = h;
    var n = $('#mon-nom'); if (n) n.addEventListener('change', function () { S.ecrire('monNom', n.value.trim()); });
  }
  function partagerPosition() {
    var nom = (($('#mon-nom') || {}).value || S.lire('monNom', '') || '').trim(); S.ecrire('monNom', nom);
    if (!maPos) { demarrerGeo(true); toast(TT('Localisation en cours… touchez à nouveau dans un instant.', 'Locating… tap again in a moment.')); return; }
    var texte = TT('Je suis à YA-FE ! Retrouve-moi sur la carte : ', 'I\'m at YA-FE! Find me on the map: ');
    if (db) {
      if (!partage) partage = { code: aleatoire(8), secret: aleatoire(32, 'abcdefghijklmnopqrstuvwxyz0123456789') };
      S.ecrire('partage', partage);
      envoyerPartage(true).then(function (ok) {
        if (!ok) { partage = null; S.ecrire('partage', null); toast(TT('Partage impossible pour le moment.', 'Sharing unavailable right now.')); return; }
        partager(texte, urlApp() + '#plan/ami/' + partage.code); majInfosCarte();
      });
    } else {
      partager(texte, urlApp() + '#plan/ami/' + maPos.lat.toFixed(5) + ',' + maPos.lng.toFixed(5) + ',' + encodeURIComponent(nom || TT('Votre ami', 'Your friend')));
    }
  }
  var dernierEnvoi = 0;
  function envoyerPartage(force) {
    if (!db || !partage || !maPos) return Promise.resolve(false);
    if (!force && Date.now() - dernierEnvoi < 15000) return Promise.resolve(true);
    dernierEnvoi = Date.now();
    return db.rpc('partager_position', { p_code: partage.code, p_secret: partage.secret, p_nom: S.lire('monNom', '') || null, p_lat: maPos.lat, p_lng: maPos.lng, p_precision: maPos.precision || null })
      .then(function (r) { return !r.error && r.data === true; }, function () { return false; });
  }
  function suivreAmi(code) {
    clearInterval(suiviAmi);
    function lire() {
      if (!db) return;
      db.rpc('lire_position', { p_code: code }).then(function (r) {
        if (!r.data) { var z = $('#infos-carte'); if (z && !etatCarte.cible) z.insertAdjacentHTML('afterbegin', '<div class="info rouge">' + ico('alerte') + '<p>' + esc(TT('Ce partage de position est terminé ou a expiré.', 'This location share has ended or expired.')) + '</p></div>'); clearInterval(suiviAmi); return; }
        var c = { lat: r.data.lat, lng: r.data.lng, nom: r.data.nom || TT('Votre ami', 'Your friend'), maj: new Date(r.data.maj_le).toLocaleTimeString(langue === 'en' ? 'en-GB' : 'fr-FR', { hour: '2-digit', minute: '2-digit' }) };
        etatCarte.cible = c; placerCible(c, 'ami'); majInfosCarte();
      });
    }
    lire(); suiviAmi = setInterval(lire, 10000);
  }

  // ============ Billetterie ============
  var FRAIS = (C.billetterie && C.billetterie.frais) || { pass_jour: 50, bracelet: 100 };
  var PRIX = { pass_jour: C.tarifs.passJour, bracelet: C.tarifs.bracelet };
  var mesBillets = S.lire('billets', []);       // billets gardés sur le téléphone (lisibles hors connexion)
  var mesCommandes = S.lire('commandes', []);   // identifiants de commande, pour récupérer les billets
  var panier = { jour: null, nbJour: 1, nbBracelet: 0 };
  function modeBilletterie() { var m = C.billetterie && C.billetterie.mode; return m === 'campay' && !db ? null : m; }
  function nomType(type) { return type === 'bracelet' ? t('braceletT') : t('passJour'); }
  function joursVente() { var auj = maintenantYaounde().jour; return JOURS.filter(function (j) { return j >= auj; }); }
  function totalPanier() {
    var b = panier.nbJour * PRIX.pass_jour + panier.nbBracelet * PRIX.bracelet;
    var f = panier.nbJour * FRAIS.pass_jour + panier.nbBracelet * FRAIS.bracelet;
    return { billets: b, frais: f, total: b + f, nb: panier.nbJour + panier.nbBracelet };
  }
  function blocAchat() {
    // Bandeau d'accueil : la billetterie mise en avant
    var n = mesBillets.filter(function (b) { return b.statut !== 'utilise'; }).length;
    return '<section class="achat-une"><div><b>' + esc(TT('Votre pass dans le téléphone', 'Your pass on your phone')) + '</b>' +
      '<ol><li>' + esc(TT('Payez par Orange Money ou MTN MoMo', 'Pay with Orange Money or MTN MoMo')) + '</li><li>' + esc(TT('Recevez votre billet QR', 'Get your QR ticket')) + '</li><li>' + esc(TT('À l\'entrée, montrez-le : on scanne, vous entrez', 'At the gate, show it: scanned, you\'re in')) + '</li></ol></div>' +
      '<div class="rangee"><a class="btn or" href="#acheter">' + ico('ticket') + esc(TT('Acheter mon pass', 'Buy my pass')) + '</a>' +
      (n ? '<a class="btn contour-clair" href="#mesbillets">' + ico('qr') + esc(TT('Mes billets', 'My tickets')) + ' (' + n + ')</a>' : '') + '</div></section>';
  }
  ecrans.acheter = function (param) {
    if (param === 'attente') return ecranAttente();
    var mode = modeBilletterie(), jours = joursVente();
    if (!panier.jour || jours.indexOf(panier.jour) === -1) panier.jour = jours[0] || null;
    if (!jours.length) panier.nbJour = 0;
    vue.innerHTML = entete(TT('Acheter mon pass', 'Buy my pass'), C.evenement.nom, '#accueil') +
      (mode === 'demo' ? '<div class="info or" style="margin:12px 16px 0">' + ico('info') + '<p>' + esc(TT('Démonstration : le paiement est simulé, aucun argent n\'est débité.', 'Demo: payment is simulated, no money is charged.')) + '</p></div>' : '') +
      (!mode ? '<div class="pad"><div class="info">' + ico('info') + '<p>' + esc(TT('La vente en ligne ouvre très bientôt. En attendant, les pass sont en vente à la billetterie de l\'entrée.', 'Online sales open very soon. Meanwhile, passes are sold at the entrance ticket desk.')) + '</p></div><a class="btn contour" style="margin-top:10px" href="#billets">' + esc(t('pass')) + '</a></div>' :
      '<div class="pile pad">' +
      '<div class="carte pile"><div class="tarif"><span class="bracelet" style="background:var(--nuit-c);color:var(--nuit)">' + ico('ticket') + '</span><div class="txt"><b>' + esc(t('passJour')) + '</b><span>' + fcfa(PRIX.pass_jour) + ' + ' + fcfa(FRAIS.pass_jour) + ' ' + esc(TT('de frais', 'fee')) + '</span></div><div class="qte"><button type="button" data-panier="nbJour" data-delta="-1" aria-label="−">−</button><output>' + panier.nbJour + '</output><button type="button" data-panier="nbJour" data-delta="1" aria-label="+">+</button></div></div>' +
      (jours.length ? '<div><span class="meta">' + esc(TT('Jour de votre visite', 'Day of your visit')) + '</span><div class="jours" style="padding:6px 0 0">' + jours.map(function (j) { var d = new Date(j + 'T12:00:00Z'); return '<button type="button" class="jour" data-jour-achat="' + j + '" aria-pressed="' + (panier.jour === j) + '"><small>' + esc(fmtJour(j, { weekday: 'short' }).replace('.', '')) + '</small><b>' + d.getUTCDate() + '</b><em>' + esc(fmtJour(j, { month: 'short' }).replace('.', '')) + '</em></button>'; }).join('') + '</div></div>' : '') + '</div>' +
      '<div class="carte"><div class="tarif"><span class="bracelet" style="background:var(--or-c);color:#8a6200">' + ico('bracelet') + '</span><div class="txt"><b>' + esc(t('braceletT')) + '</b><span>' + fcfa(PRIX.bracelet) + ' + ' + fcfa(FRAIS.bracelet) + ' ' + esc(TT('de frais', 'fee')) + ' · ' + esc(TT('toute la période', 'whole festival')) + '</span></div><div class="qte"><button type="button" data-panier="nbBracelet" data-delta="-1" aria-label="−">−</button><output>' + panier.nbBracelet + '</output><button type="button" data-panier="nbBracelet" data-delta="1" aria-label="+">+</button></div></div></div>' +
      '<p class="note" style="margin:0">' + esc(t('gratuit')) + ' : ' + esc(t('gratuitTxt').toLowerCase()) + '.</p>' +
      '<div class="resultat" id="recap"></div>' +
      '<form id="f-payer" class="carte" novalidate><label class="champ">' + esc(TT('Numéro Mobile Money (Orange ou MTN)', 'Mobile Money number (Orange or MTN)')) + '<input name="tel" type="tel" inputmode="tel" autocomplete="tel" placeholder="6XX XX XX XX" value="' + esc(S.lire('telPaiement', '')) + '" required></label>' +
      '<p class="erreur" id="err-pay" role="alert"></p><button class="btn vert" type="submit" id="btn-payer">' + ico('ticket') + '<span></span></button>' +
      '<p class="note" style="margin:0">' + esc(TT('Vous recevez une demande de paiement sur ce téléphone : validez avec votre code PIN. Vos billets s\'affichent aussitôt, même sans réseau ensuite.', 'You get a payment request on this phone: confirm with your PIN. Your tickets appear at once, and work even offline afterwards.')) + '</p></form></div>');
    majRecap();
    var f = $('#f-payer'); if (f) f.addEventListener('submit', payer);
  };
  function majRecap() {
    var r = $('#recap'), tt = totalPanier(); if (!r) return;
    r.innerHTML = '<p>' + tt.nb + ' ' + esc(tt.nb > 1 ? TT('billets', 'tickets') : TT('billet', 'ticket')) + ' · ' + fcfa(tt.billets) + ' + ' + esc(TT('frais de service', 'service fee')) + ' ' + fcfa(tt.frais) + '</p><div class="total">' + fcfa(tt.total) + '</div>';
    var b = $('#btn-payer'); if (b) { b.querySelector('span').textContent = TT('Payer ', 'Pay ') + fcfa(tt.total); b.disabled = !tt.nb; }
  }
  function telNormalise(v) { var c = String(v || '').replace(/\D/g, '').replace(/^00/, ''); if (c.length === 9) c = '237' + c; return /^2376\d{8}$/.test(c) ? c : null; }
  var attente = null;
  function payer(e) {
    e.preventDefault();
    var err = $('#err-pay'), tel = telNormalise(e.target.tel.value), tt = totalPanier();
    if (!tt.nb) { err.textContent = TT('Choisissez au moins un billet.', 'Choose at least one ticket.'); return; }
    if (!tel) { err.textContent = TT('Numéro invalide : 9 chiffres commençant par 6.', 'Invalid number: 9 digits starting with 6.'); return; }
    err.textContent = ''; S.ecrire('telPaiement', tel.slice(3));
    var lignes = [];
    if (panier.nbJour) lignes.push({ type: 'pass_jour', jour: panier.jour, qte: panier.nbJour });
    if (panier.nbBracelet) lignes.push({ type: 'bracelet', qte: panier.nbBracelet });
    var b = $('#btn-payer'); b.disabled = true;
    if (modeBilletterie() === 'demo') {
      attente = { demo: true, lignes: lignes, total: tt.total, debut: Date.now() };
      aller('#acheter/attente'); return;
    }
    fetch(C.supabaseUrl + '/functions/v1/billetterie', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: C.supabaseAnonKey, Authorization: 'Bearer ' + C.supabaseAnonKey },
      body: JSON.stringify({ action: 'commander', telephone: tel, lignes: lignes }) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) {
        if (!x.ok || !x.j.commande_id) throw new Error(x.j && x.j.erreur || 'erreur');
        mesCommandes.push(x.j.commande_id); S.ecrire('commandes', mesCommandes);
        attente = { commande: x.j.commande_id, total: x.j.total, ussd: x.j.ussd_code, debut: Date.now() };
        aller('#acheter/attente');
      })
      .catch(function (er) {
        b.disabled = false;
        err.textContent = er.message === 'telephone_invalide' ? TT('Numéro non accepté par l\'opérateur.', 'Number not accepted by the operator.') : TT('Le paiement n\'a pas pu démarrer. Vérifiez votre connexion et réessayez.', 'Payment could not start. Check your connection and try again.');
      });
  }
  var minuteurAttente = null;
  function ecranAttente() {
    if (!attente) { aller('#acheter'); return; }
    vue.innerHTML = entete(TT('Paiement', 'Payment'), fcfa(attente.total), '#acheter') +
      '<div class="pad"><div class="carte attente"><div class="sablier" aria-hidden="true"></div><b>' + esc(TT('Validez le paiement sur votre téléphone', 'Confirm the payment on your phone')) + '</b>' +
      '<p class="note">' + esc(TT('Une demande de ', 'A request for ') + fcfa(attente.total) + TT(' vient d\'arriver : entrez votre code PIN Orange Money ou MTN MoMo.', ' has just arrived: enter your Orange Money or MTN MoMo PIN.')) + '</p>' +
      (attente.ussd ? '<p class="note">' + esc(TT('Rien reçu ? Composez ', 'Nothing received? Dial ')) + '<b>' + esc(attente.ussd) + '</b></p>' : '') +
      '<p class="note" id="etat-attente">' + esc(TT('En attente de confirmation…', 'Waiting for confirmation…')) + '</p></div></div>';
    clearTimeout(minuteurAttente);
    function verifier() {
      if (!attente || !/^#acheter\/attente/.test(hash())) return;
      if (attente.demo) {
        if (Date.now() - attente.debut < 3500) { minuteurAttente = setTimeout(verifier, 800); return; }
        var billets = [];
        attente.lignes.forEach(function (l) { for (var i = 0; i < l.qte; i++) billets.push({ id: 'demo-' + aleatoire(12, 'abcdef0123456789'), type: l.type, jour: l.jour || null, code: 'YF-' + aleatoire(6), statut: 'valide', demo: true }); });
        finPaiement(billets); return;
      }
      fetch(C.supabaseUrl + '/functions/v1/billetterie', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: C.supabaseAnonKey, Authorization: 'Bearer ' + C.supabaseAnonKey },
        body: JSON.stringify({ action: 'statut', commande_id: attente.commande }) })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (j && j.statut === 'payee' && j.billets && j.billets.length) { finPaiement(j.billets.map(function (b) { b.commande = attente.commande; return b; })); return; }
          if (j && j.statut === 'echouee') { var el = $('#etat-attente'); if (el) el.innerHTML = '<span class="erreur">' + esc(TT('Paiement refusé ou annulé. Aucun montant n\'a été débité.', 'Payment declined or cancelled. Nothing was charged.')) + '</span> <a href="#acheter">' + esc(TT('Réessayer', 'Try again')) + '</a>'; attente = null; return; }
          if (Date.now() - attente.debut > 5 * 60000) { var e2 = $('#etat-attente'); if (e2) e2.innerHTML = esc(TT('Toujours rien ? Si vous avez payé, vos billets apparaîtront dans « Mes billets » dès la confirmation de l\'opérateur.', 'Still nothing? If you paid, your tickets will appear in “My tickets” once the operator confirms.')); return; }
          minuteurAttente = setTimeout(verifier, 4000);
        })
        .catch(function () { minuteurAttente = setTimeout(verifier, 6000); });
    }
    minuteurAttente = setTimeout(verifier, 2500);
  }
  function finPaiement(billets) {
    mesBillets = mesBillets.concat(billets); S.ecrire('billets', mesBillets);
    attente = null; panier = { jour: null, nbJour: 1, nbBracelet: 0 };
    if (navigator.vibrate) { try { navigator.vibrate([80, 60, 80]); } catch (e) {} }
    toast(TT('Paiement confirmé : vos billets sont prêts !', 'Payment confirmed: your tickets are ready!'));
    aller('#mesbillets');
  }
  function rafraichirMesBillets() {
    if (!db || !mesCommandes.length) return Promise.resolve();
    return Promise.all(mesCommandes.map(function (id) { return db.rpc('ma_commande', { p_commande: id }).then(function (r) { return r.data; }, function () { return null; }); }))
      .then(function (res) {
        var parId = {}; mesBillets.forEach(function (b) { parId[b.id] = b; });
        res.forEach(function (c, i) { if (c && c.billets) c.billets.forEach(function (b) { b.commande = mesCommandes[i]; parId[b.id] = b; }); });
        mesBillets = Object.keys(parId).map(function (k) { return parId[k]; }); S.ecrire('billets', mesBillets);
      });
  }
  ecrans.mesbillets = function () {
    var liste = mesBillets.slice().sort(function (a, b) { return (a.statut === 'utilise') - (b.statut === 'utilise') || String(a.jour || '9').localeCompare(String(b.jour || '9')); });
    vue.innerHTML = entete(TT('Mes billets', 'My tickets'), C.evenement.nom, '#accueil') +
      (liste.length ? '<div class="info vert" style="margin:12px 16px 0">' + ico('qr') + '<p>' + esc(TT('À l\'entrée, montrez le QR code : l\'agent le scanne et vous entrez. Montez la luminosité de l\'écran.', 'At the gate, show the QR code: staff scan it and you\'re in. Turn up screen brightness.')) + '</p></div>' : '') +
      '<div class="pile pad">' + (liste.length ? liste.map(function (b) {
        var aj = b.type === 'pass_jour' && b.jour ? fmtJour(b.jour, { weekday: 'long', day: 'numeric', month: 'long' }) : TT('Du 18 décembre au 3 janvier', '18 December to 3 January');
        return '<article class="billet' + (b.statut === 'utilise' ? ' utilise' : '') + '"><div class="billet-tete"><span>YA-FE 2026</span><b>' + esc(nomType(b.type)) + '</b><small>' + esc(aj) + '</small></div>' +
          '<div class="billet-qr" data-qr="YAFE|' + esc(b.id) + '"></div><div class="billet-pied"><span class="code">' + esc(b.code) + '</span>' +
          (b.statut === 'utilise' ? '<span class="tag">' + esc(TT('Utilisé', 'Used')) + '</span>' : b.demo ? '<span class="tag conf">' + esc(TT('Démo', 'Demo')) + '</span>' : '<span class="tag" style="background:var(--vert-c);color:var(--vert)">' + esc(TT('Valide', 'Valid')) + '</span>') + '</div></article>';
      }).join('') : '<div class="carte vide">' + ico('ticket') + esc(TT('Vous n\'avez pas encore de billet.', 'You have no tickets yet.')) + '<a class="btn or" href="#acheter">' + esc(TT('Acheter mon pass', 'Buy my pass')) + '</a></div>') + '</div>' +
      (C.billetterie && C.billetterie.mode === 'demo' && liste.length ? '<div class="pad" style="padding-top:0"><a class="btn contour" href="#controle">' + ico('scan') + esc(TT('Voir le côté entrée (scan)', 'See the gate side (scan)')) + '</a></div>' : '');
    dessinerQR();
    rafraichirMesBillets().then(function () { if (hash() === '#mesbillets' && mesBillets.length !== liste.length) ecrans.mesbillets(); });
  };
  function dessinerQR() {
    var zones = $$('[data-qr]'); if (!zones.length) return;
    chargerScript(RACINE + 'js/vendor/qrcode.min.js').then(function () {
      zones.forEach(function (z) { if (z.firstChild) return; try { new window.QRCode(z, { text: z.dataset.qr, width: 200, height: 200, colorDark: '#111111', colorLight: '#ffffff', correctLevel: window.QRCode.CorrectLevel.M }); } catch (e) {} });
    });
  }

  // ---- Contrôle des entrées (personnel) ----
  var scan = null, compteEntrees = 0, sessionControle = null;
  ecrans.controle = function () {
    var demo = C.billetterie && C.billetterie.mode === 'demo';
    function afficher() {
      vue.innerHTML = entete(TT('Contrôle des entrées', 'Gate control'), demo ? TT('Démonstration', 'Demo') : (sessionControle && sessionControle.user.email), '#infos') +
        '<div class="pad pile"><div class="stats"><div class="stat"><b id="nb-entrees">' + compteEntrees + '</b><span>' + esc(TT('entrées validées sur ce téléphone', 'entries validated on this phone')) + '</span></div><div class="stat"><b>' + esc(maintenantYaounde().hm) + '</b><span>' + esc(fmtJour(maintenantYaounde().jour, { weekday: 'short', day: 'numeric', month: 'short' })) + '</span></div></div>' +
        '<div id="resultat-scan" aria-live="assertive"></div><div id="scan-zone">' + boutonScanner() + '</div>' +
        '<form id="f-code" class="carte pile" novalidate><label class="champ">' + esc(TT('Ou tapez le code du billet', 'Or type the ticket code')) + '<input name="code" placeholder="YF-XXXXXX" autocapitalize="characters" maxlength="9"></label><button class="btn petit" type="submit">' + esc(TT('Valider', 'Validate')) + '</button></form>' +
        (demo ? '<div class="carte pile"><b>' + esc(TT('Démonstration sur un seul téléphone', 'Single-phone demo')) + '</b><p class="note" style="margin:0">' + esc(TT('Normalement, l\'agent scanne le téléphone du visiteur. Ici, choisissez un de vos billets pour simuler le scan.', 'Normally, staff scan the visitor\'s phone. Here, pick one of your tickets to simulate the scan.')) + '</p>' +
          (mesBillets.length ? '<div class="rangee">' + mesBillets.map(function (b) { return '<button class="btn petit contour" type="button" data-simuler="' + esc(b.id) + '">' + esc(b.code) + '</button>'; }).join('') + '</div>' : '<a class="btn petit or" href="#acheter">' + esc(TT('Acheter un pass d\'abord', 'Buy a pass first')) + '</a>') + '</div>' : '') +
        '</div>';
      $('#f-code').addEventListener('submit', function (e) { e.preventDefault(); var v = e.target.code.value.trim().toUpperCase(); if (v) { controler({ code: v }); e.target.code.value = ''; } });
    }
    if (demo || !db) { if (!db && !demo) { vue.innerHTML = entete(TT('Contrôle des entrées', 'Gate control'), '', '#infos') + '<div class="pad"><div class="info or">' + ico('cadenas') + '<p>' + esc(TT('Le contrôle des entrées s\'active avec la billetterie en ligne.', 'Gate control turns on with online ticketing.')) + '</p></div></div>'; return; } afficher(); return; }
    db.auth.getSession().then(function (r) {
      sessionControle = r.data && r.data.session;
      if (!sessionControle) { aller('#orga'); toast(TT('Connectez-vous avec un compte du personnel.', 'Sign in with a staff account.')); return; }
      afficher();
    });
  };
  function boutonScanner() { return '<button class="btn scan-gros" type="button" data-scanner>' + ico('scan') + esc(TT('Scanner un billet', 'Scan a ticket')) + '</button>'; }
  function demarrerScanner() {
    var zone = $('#scan-zone'); if (!zone) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { zone.innerHTML = '<div class="info rouge">' + ico('alerte') + '<p>' + esc(TT('Caméra indisponible : tapez le code du billet.', 'Camera unavailable: type the ticket code.')) + '</p></div>'; return; }
    zone.innerHTML = '<div class="scanner"><video playsinline muted></video><span class="cadre"></span></div><button class="btn contour petit" type="button" data-scanner-stop>' + esc(TT('Arrêter la caméra', 'Stop camera')) + '</button>';
    var video = zone.querySelector('video');
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then(function (flux) {
      video.srcObject = flux; return video.play().then(function () {
        var detecteur = null;
        if ('BarcodeDetector' in window) { try { detecteur = new window.BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { detecteur = null; } }
        return (detecteur ? Promise.resolve() : chargerScript(RACINE + 'js/vendor/jsQR.js')).then(function () {
          var canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
          scan = { flux: flux, actif: true, pause: false };
          (function boucle() {
            if (!scan || !scan.actif) return;
            if (scan.pause) { setTimeout(boucle, 300); return; }
            var p = detecteur ? detecteur.detect(video).then(function (r) { return r.length ? r[0].rawValue : null; }) : Promise.resolve((function () {
              if (!video.videoWidth) return null; canvas.width = video.videoWidth; canvas.height = video.videoHeight; ctx.drawImage(video, 0, 0);
              var img = ctx.getImageData(0, 0, canvas.width, canvas.height), r = window.jsQR(img.data, img.width, img.height); return r ? r.data : null;
            })());
            p.then(function (texte) {
              if (texte) { scan.pause = true; surQR(texte); setTimeout(function () { if (scan) scan.pause = false; }, 2500); }
              setTimeout(boucle, 200);
            }, function () { setTimeout(boucle, 300); });
          })();
        });
      });
    }).catch(function () { arreterScanner(); var z = $('#scan-zone'); if (z) z.insertAdjacentHTML('afterbegin', '<div class="info rouge">' + ico('alerte') + '<p>' + esc(TT('La caméra n\'a pas pu s\'ouvrir : autorisez-la, ou tapez le code.', 'The camera could not open: allow it, or type the code.')) + '</p></div>'); });
  }
  function arreterScanner() { if (scan) { scan.actif = false; scan.flux.getTracks().forEach(function (tr) { tr.stop(); }); scan = null; } var z = $('#scan-zone'); if (z) z.innerHTML = boutonScanner(); }
  function surQR(texte) {
    var m = /^YAFE\|([0-9a-z-]+)$/i.exec(String(texte).trim());
    if (!m) { afficherResultat({ resultat: 'etranger' }); return; }
    controler({ id: m[1] });
  }
  function controler(q) {
    if (C.billetterie && C.billetterie.mode === 'demo') {
      var b = mesBillets.filter(function (x) { return q.id ? x.id === q.id : x.code === q.code; })[0], auj = maintenantYaounde().jour, res;
      if (!b) res = { resultat: 'inconnu' };
      else if (b.statut === 'utilise') res = { resultat: 'deja_utilise', code: b.code, type: b.type, utilise_le: b.utilise_le };
      else if (b.type === 'pass_jour' && b.jour !== auj && !(auj < C.evenement.debut)) res = { resultat: 'mauvais_jour', code: b.code, jour: b.jour };
      else { b.statut = 'utilise'; b.utilise_le = new Date().toISOString(); S.ecrire('billets', mesBillets); res = { resultat: 'ok', code: b.code, type: b.type, jour: b.jour }; }
      afficherResultat(res); return;
    }
    var appel = q.id ? db.rpc('valider_billet', { p_billet: q.id }) : db.rpc('valider_billet_code', { p_code: q.code });
    appel.then(function (r) { afficherResultat(r.error ? { resultat: 'erreur' } : r.data); }, function () { afficherResultat({ resultat: 'erreur' }); });
  }
  function bip(ok) {
    try { var a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = ok ? 880 : 220; o.connect(g); g.connect(a.destination); g.gain.value = .15; o.start(); o.stop(a.currentTime + (ok ? .15 : .45)); } catch (e) {}
    if (navigator.vibrate) { try { navigator.vibrate(ok ? 120 : [200, 80, 200]); } catch (e) {} }
  }
  function afficherResultat(r) {
    var z = $('#resultat-scan'); if (!z) return;
    var ok = r && r.resultat === 'ok', titre, detail = '', cls = ok ? 'vert' : (r && r.resultat === 'mauvais_jour' ? 'orange' : 'rouge');
    if (ok) { compteEntrees++; var n = $('#nb-entrees'); if (n) n.textContent = compteEntrees; titre = TT('ENTRÉE VALIDÉE', 'ENTRY OK'); detail = nomType(r.type) + (r.jour ? ' · ' + fmtJour(r.jour, { day: 'numeric', month: 'short' }) : '') + (r.type === 'bracelet' ? ' · ' + TT('remettre le bracelet', 'hand over the wristband') : ''); }
    else if (r.resultat === 'deja_utilise') { titre = TT('DÉJÀ UTILISÉ', 'ALREADY USED'); detail = r.utilise_le ? TT('Scanné à ', 'Scanned at ') + new Date(r.utilise_le).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: TZ }) : ''; }
    else if (r.resultat === 'mauvais_jour') { titre = TT('PAS VALABLE AUJOURD\'HUI', 'NOT VALID TODAY'); detail = TT('Pass du ', 'Pass for ') + fmtJour(r.jour, { weekday: 'long', day: 'numeric', month: 'long' }); }
    else if (r.resultat === 'annule') titre = TT('BILLET ANNULÉ', 'TICKET CANCELLED');
    else if (r.resultat === 'etranger') titre = TT('CE QR CODE N\'EST PAS UN BILLET YA-FE', 'NOT A YA-FE TICKET');
    else if (r.resultat === 'non_autorise') titre = TT('COMPTE NON AUTORISÉ', 'ACCOUNT NOT AUTHORISED');
    else if (r.resultat === 'erreur') titre = TT('PAS DE RÉSEAU : RÉESSAYEZ', 'NO NETWORK: TRY AGAIN');
    else titre = TT('BILLET INCONNU', 'UNKNOWN TICKET');
    bip(ok);
    z.innerHTML = '<div class="verdict ' + cls + '">' + ico(ok ? 'valide' : 'alerte') + '<b>' + esc(titre) + '</b>' + (detail ? '<span>' + esc(detail) + '</span>' : '') + (r.code ? '<small>' + esc(r.code) + '</small>' : '') + '</div>';
  }

  // ============ Espace organisation ============
  var ongletAdm = 'annonces', session = null;
  var TABLES = {
    annonces: { titre: 'Annonces', ordre: ['cree_le', false], champs: [
      { n: 'texte_fr', l: 'Texte (français)', type: 'textarea', req: true, max: 300 }, { n: 'texte_en', l: 'Texte (anglais)', type: 'textarea', max: 300 },
      { n: 'urgente', l: 'Urgente (bandeau rouge)', type: 'bool' }, { n: 'publie', l: 'Publiée', type: 'bool', def: true }],
      resume: function (x) { return x.texte_fr; }, meta: function (x) { return (x.urgente ? 'URGENTE · ' : '') + new Date(x.cree_le).toLocaleString('fr-FR'); } },
    programme: { titre: 'Programme', ordre: ['jour', true], champs: [
      { n: 'jour', l: 'Jour', type: 'jour', req: true }, { n: 'heure', l: 'Heure', type: 'time', req: true },
      { n: 'zone', l: 'Espace', type: 'select', req: true, options: function () { return D.zones.map(function (z) { return [z.id, z.nom.fr]; }); } },
      { n: 'categorie', l: 'Catégorie', type: 'select', req: true, options: function () { return Object.keys(D.cats).map(function (k) { return [k, D.cats[k].fr]; }); } },
      { n: 'titre_fr', l: 'Titre (français)', req: true, max: 120 }, { n: 'titre_en', l: 'Titre (anglais)', max: 120 },
      { n: 'texte_fr', l: 'Description (français)', type: 'textarea', max: 400 }, { n: 'texte_en', l: 'Description (anglais)', type: 'textarea', max: 400 },
      { n: 'vedette', l: 'Temps fort', type: 'bool' }, { n: 'a_confirmer', l: 'À confirmer', type: 'bool' }, { n: 'publie', l: 'Publié', type: 'bool', def: true }],
      resume: function (x) { return x.titre_fr; }, meta: function (x) { return fmtJour(x.jour, { weekday: 'short', day: 'numeric', month: 'short' }) + ' · ' + String(x.heure).slice(0, 5) + ' · ' + (zone(x.zone) ? zone(x.zone).nom.fr : x.zone) + (x.publie ? '' : ' · non publié'); } },
    exposants: { titre: 'Exposants', ordre: ['nom', true], champs: [
      { n: 'nom', l: 'Nom', req: true, max: 120 },
      { n: 'categorie', l: 'Catégorie', type: 'select', req: true, options: function () { return Object.keys(D.catsExposants).map(function (k) { return [k, D.catsExposants[k].fr]; }); } },
      { n: 'stand', l: 'Stand', max: 20 }, { n: 'telephone', l: 'Téléphone public', max: 30 },
      { n: 'lat', l: 'Latitude du stand (pour « Y aller »)', type: 'number' }, { n: 'lng', l: 'Longitude du stand', type: 'number' },
      { n: 'texte_fr', l: 'Description (français)', type: 'textarea', max: 300 }, { n: 'texte_en', l: 'Description (anglais)', type: 'textarea', max: 300 },
      { n: 'publie', l: 'Publié', type: 'bool', def: true }],
      resume: function (x) { return x.nom; }, meta: function (x) { return (D.catsExposants[x.categorie] ? D.catsExposants[x.categorie].fr : '') + (x.stand ? ' · stand ' + x.stand : '') + (x.publie ? '' : ' · non publié'); } }
  };
  ecrans.orga = function (param) {
    if (!db) {
      vue.innerHTML = entete(t('orga'), '', '#plus') + '<div class="pile pad"><div class="info or">' + ico('cadenas') + '<p>L\'espace organisation s\'active dès que la base de données YA-FE est branchée (adresse et clé publique dans <b>js/config.js</b>). Voir <b>docs/mise-en-ligne.md</b>.</p></div>' +
        '<div class="carte note">En attendant, l\'application fonctionne déjà : les demandes d\'exposants, les avis et les signalements arrivent par WhatsApp à l\'organisation et à l\'équipe éco.</div></div>';
      return;
    }
    db.auth.getSession().then(function (r) {
      session = r.data && r.data.session;
      if (!session) return ecranConnexion();
      db.rpc('est_organisateur').then(function (x) {
        if (!x.data) { vue.innerHTML = entete(t('orga'), '', '#plus') + '<div class="pad"><div class="info rouge">' + ico('alerte') + '<p>Ce compte n\'est pas enregistré comme organisateur.</p></div><button class="btn contour" style="margin-top:12px" type="button" data-deconnexion>Se déconnecter</button></div>'; return; }
        if (param && TABLES[param] || ['ventes', 'demandes', 'avis', 'signalements'].indexOf(param) !== -1) ongletAdm = param;
        ecranAdmin();
      });
    });
  };
  function ecranConnexion() {
    vue.innerHTML = entete(t('orga'), 'Connexion', '#plus') +
      '<form class="pad" id="f-cnx"><label class="champ">E-mail<input name="email" type="email" required autocomplete="username"></label>' +
      '<label class="champ">Mot de passe<input name="mdp" type="password" required autocomplete="current-password"></label><p class="erreur" id="err" role="alert"></p>' +
      '<button class="btn" type="submit">' + ico('cadenas') + 'Se connecter</button></form>';
    $('#f-cnx').addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target, b = f.querySelector('button'); b.disabled = true;
      db.auth.signInWithPassword({ email: f.email.value.trim(), password: f.mdp.value }).then(function (r) {
        b.disabled = false; if (r.error) { $('#err').textContent = 'Identifiants incorrects.'; return; } route();
      });
    });
  }
  function ecranAdmin() {
    var onglets = [['ventes', 'Ventes'], ['annonces', 'Annonces'], ['programme', 'Programme'], ['exposants', 'Exposants'], ['demandes', 'Demandes'], ['signalements', 'Signalements'], ['avis', 'Avis']];
    vue.innerHTML = entete(t('orga'), session.user.email, '#plus') +
      '<div class="onglets-adm" role="tablist">' + onglets.map(function (o) { return '<button type="button" data-adm="' + o[0] + '" aria-pressed="' + (ongletAdm === o[0]) + '">' + o[1] + '<span class="nb" data-nb="' + o[0] + '" hidden></span></button>'; }).join('') + '</div>' +
      '<div id="adm" class="pile pad"><div class="vide">…</div></div>' +
      '<div class="pad"><button class="btn contour petit" type="button" data-deconnexion>' + ico('sortie') + 'Se déconnecter</button></div>';
    compteurs();
    if (TABLES[ongletAdm]) admListe(ongletAdm); else if (ongletAdm === 'ventes') admVentes(); else if (ongletAdm === 'demandes') admDemandes(); else if (ongletAdm === 'signalements') admSignalements(); else admAvis();
  }
  function compteurs() {
    db.from('demandes_exposant').select('id', { count: 'exact', head: true }).eq('statut', 'nouvelle').then(function (r) { var b = $('[data-nb=demandes]'); if (b && r.count) { b.textContent = r.count; b.hidden = false; } });
    db.from('signalements').select('id', { count: 'exact', head: true }).eq('traite', false).then(function (r) { var b = $('[data-nb=signalements]'); if (b && r.count) { b.textContent = r.count; b.hidden = false; } });
  }
  function admListe(nom) {
    var cfg = TABLES[nom], cible = $('#adm');
    db.from(nom).select('*').order(cfg.ordre[0], { ascending: cfg.ordre[1] }).order(nom === 'programme' ? 'heure' : 'id').then(function (r) {
      if (r.error) { cible.innerHTML = '<div class="info rouge">' + esc(r.error.message) + '</div>'; return; }
      var html = '<button class="btn or" type="button" data-nouveau="' + nom + '">+ Ajouter</button>';
      if (nom === 'programme' && !r.data.length) html += '<div class="carte pile"><b>Programme vide en base</b><p class="note" style="margin:0">Le public voit le programme de départ. Importez-le pour le modifier ligne par ligne.</p><button class="btn petit contour" type="button" data-importer>Importer le programme de départ (' + programmeIntegre().length + ' lignes)</button></div>';
      html += r.data.length ? r.data.map(function (x) {
        return '<article class="carte ligne-adm"><div class="haut"><b>' + esc(cfg.resume(x)) + '</b></div><span class="meta">' + esc(cfg.meta(x)) + '</span>' +
          '<div class="mini"><button type="button" data-modifier="' + nom + '" data-id="' + x.id + '">Modifier</button><button type="button" data-basculer="' + nom + '" data-id="' + x.id + '" data-val="' + !x.publie + '">' + (x.publie ? 'Masquer' : 'Publier') + '</button><button type="button" data-supprimer="' + nom + '" data-id="' + x.id + '" style="color:var(--rouge)">Supprimer</button></div></article>';
      }).join('') : '<div class="carte vide">Aucune ligne pour l\'instant.</div>';
      cible.innerHTML = html;
      cible._lignes = r.data;
    });
  }
  function admFormulaire(nom, ligne) {
    var cfg = TABLES[nom], x = ligne || {};
    var html = '<form class="carte" id="f-adm"><b style="font-size:16px">' + (ligne ? 'Modifier' : 'Ajouter') + ' · ' + cfg.titre + '</b>' + cfg.champs.map(function (c) {
      var v = x[c.n] != null ? x[c.n] : (c.def != null ? c.def : '');
      if (c.type === 'bool') return '<label class="case"><input type="checkbox" name="' + c.n + '"' + (v ? ' checked' : '') + '>' + esc(c.l) + '</label>';
      if (c.type === 'textarea') return '<label class="champ">' + esc(c.l) + (c.req ? ' *' : '') + '<textarea name="' + c.n + '" maxlength="' + c.max + '"' + (c.req ? ' required' : '') + ' rows="2">' + esc(v) + '</textarea></label>';
      if (c.type === 'select' || c.type === 'jour') {
        var opts = c.type === 'jour' ? JOURS.map(function (j) { return [j, fmtJour(j, { weekday: 'short', day: 'numeric', month: 'short' })]; }) : c.options();
        return '<label class="champ">' + esc(c.l) + (c.req ? ' *' : '') + '<select name="' + c.n + '"' + (c.req ? ' required' : '') + '>' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === v ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>';
      }
      if (c.type === 'time') v = String(v).slice(0, 5);
      return '<label class="champ">' + esc(c.l) + (c.req ? ' *' : '') + '<input name="' + c.n + '" type="' + (c.type || 'text') + '"' + (c.max ? ' maxlength="' + c.max + '"' : '') + (c.req ? ' required' : '') + ' value="' + esc(v) + '"></label>';
    }).join('') + (nom === 'exposants' ? '<button class="btn petit contour" type="button" data-pos-ici>' + ico('cible') + 'Je suis au stand : prendre ma position</button>' : '') + '<p class="erreur" id="err-adm" role="alert"></p><div class="rangee"><button class="btn petit" type="submit">Enregistrer</button><button class="btn petit contour" type="button" data-annuler>Annuler</button></div></form>';
    $('#adm').innerHTML = html; hautDePage();
    $('#f-adm').addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target, o = {};
      cfg.champs.forEach(function (c) {
        if (c.type === 'bool') o[c.n] = f[c.n].checked;
        else { var val = f[c.n].value.trim(); o[c.n] = val === '' ? null : val; }
      });
      if (nom !== 'annonces') o.maj_le = new Date().toISOString();
      var manque = cfg.champs.filter(function (c) { return c.req && !o[c.n]; });
      if (manque.length) { $('#err-adm').textContent = 'Champ obligatoire : ' + manque[0].l; return; }
      var req = ligne ? db.from(nom).update(o).eq('id', ligne.id) : db.from(nom).insert(o);
      req.then(function (r) { if (r.error) { $('#err-adm').textContent = r.error.message; return; } toast('Enregistré'); admListe(nom); charger(); });
    });
  }
  function admVentes() {
    db.rpc('bilan_ventes').then(function (r) {
      var c = $('#adm'), v = r.data; if (!c) return;
      if (r.error || !v) { c.innerHTML = '<div class="info">' + ico('info') + '<p>La billetterie en ligne n\'est pas encore installée sur la base (migration 002).</p></div>'; return; }
      c.innerHTML = '<div class="stats"><div class="stat"><b>' + v.billets_pass_jour + '</b><span>Pass journée vendus</span></div><div class="stat"><b>' + v.billets_bracelet + '</b><span>Bracelets vendus</span></div>' +
        '<div class="stat"><b>' + fcfa(v.montant_billets) + '</b><span>Billets (revient à YA-FE)</span></div><div class="stat"><b>' + fcfa(v.frais_service) + '</b><span>Frais de service</span></div>' +
        '<div class="stat"><b>' + v.entrees_aujourdhui + '</b><span>Entrées validées aujourd\'hui</span></div><div class="stat"><b>' + v.commandes_payees + '</b><span>Commandes payées</span></div></div>' +
        '<a class="btn" href="#controle">' + ico('scan') + 'Ouvrir le contrôle des entrées</a>';
    });
  }
  function admDemandes() {
    db.from('demandes_exposant').select('*').order('cree_le', { ascending: false }).then(function (r) {
      var c = $('#adm'); if (r.error) { c.innerHTML = '<div class="info rouge">' + esc(r.error.message) + '</div>'; return; }
      c._lignes = r.data;
      c.innerHTML = (r.data.length ? '<button class="btn petit contour" type="button" data-csv="demandes_exposant">Exporter en CSV</button>' : '') + (r.data.length ? r.data.map(function (x) {
        return '<article class="carte ligne-adm"><div class="haut"><b>' + esc(x.entreprise) + '</b><span class="statut st-' + x.statut + '">' + x.statut + '</span></div>' +
          '<span class="meta">' + esc(x.contact) + ' · <a href="tel:' + esc(x.telephone.replace(/\s/g, '')) + '">' + esc(x.telephone) + '</a> · ' + esc(D.catsExposants[x.categorie].fr) + ' · ' + new Date(x.cree_le).toLocaleDateString('fr-FR') + '</span>' +
          (x.message ? '<p class="note" style="margin:4px 0 0">' + esc(x.message) + '</p>' : '') +
          '<div class="mini"><a href="' + wa(x.telephone.replace(/[^0-9]/g, ''), 'Bonjour ' + x.contact + ', ici l\'organisation de YA-FE 2026 au sujet de votre demande d\'exposant.') + '" target="_blank" rel="noopener">' + ico('wa') + 'WhatsApp</a>' +
          ['contactee', 'acceptee', 'refusee'].map(function (s) { return '<button type="button" data-statut="' + s + '" data-id="' + x.id + '">' + s + '</button>'; }).join('') + '</div></article>';
      }).join('') : '<div class="carte vide">Aucune demande pour l\'instant.</div>');
    });
  }
  function admSignalements() {
    db.from('signalements').select('*').order('traite').order('cree_le', { ascending: false }).limit(200).then(function (r) {
      var c = $('#adm'); if (r.error) { c.innerHTML = '<div class="info rouge">' + esc(r.error.message) + '</div>'; return; }
      c._lignes = r.data;
      c.innerHTML = (r.data.length ? '<button class="btn petit contour" type="button" data-csv="signalements">Exporter en CSV</button>' : '') + (r.data.length ? r.data.map(function (x) {
        var z = zone(x.zone);
        return '<article class="carte ligne-adm"' + (x.traite ? ' style="opacity:.55"' : '') + '><div class="haut"><b>' + esc(T.fr[x.type]) + ' · ' + esc(z ? z.nom.fr : x.zone) + '</b><span class="meta">' + new Date(x.cree_le).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + '</span></div>' +
          (x.details ? '<p class="note" style="margin:0">' + esc(x.details) + '</p>' : '') +
          (x.traite ? '' : '<div class="mini"><button type="button" data-traite="' + x.id + '">Marquer traité</button></div>') + '</article>';
      }).join('') : '<div class="carte vide">Aucun signalement.</div>');
    });
  }
  function admAvis() {
    db.from('avis').select('*').order('cree_le', { ascending: false }).limit(1000).then(function (r) {
      var c = $('#adm'); if (r.error) { c.innerHTML = '<div class="info rouge">' + esc(r.error.message) + '</div>'; return; }
      c._lignes = r.data;
      var n = r.data.length, moy = n ? r.data.reduce(function (s, x) { return s + x.note; }, 0) / n : 0;
      c.innerHTML = '<div class="stats"><div class="stat"><b>' + (n ? moy.toFixed(1).replace('.', ',') : '–') + ' / 5</b><span>Note moyenne</span></div><div class="stat"><b>' + n + '</b><span>Avis reçus</span></div></div>' +
        (n ? '<button class="btn petit contour" type="button" data-csv="avis">Exporter en CSV</button>' : '') +
        r.data.filter(function (x) { return x.commentaire; }).slice(0, 50).map(function (x) {
          return '<article class="carte ligne-adm"><div class="haut"><b style="color:var(--or)">' + '★★★★★'.slice(0, x.note) + '<span style="color:#d4d0e6">' + '★★★★★'.slice(x.note) + '</span></b><span class="meta">' + new Date(x.cree_le).toLocaleDateString('fr-FR') + '</span></div><p class="note" style="margin:0">' + esc(x.commentaire) + '</p></article>';
        }).join('');
    });
  }
  function exporterCsv(nom, lignes) {
    if (!lignes || !lignes.length) return;
    var cols = Object.keys(lignes[0]);
    var csv = '﻿' + [cols.join(';')].concat(lignes.map(function (l) { return cols.map(function (c) { var v = l[c] == null ? '' : String(l[c]); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }).join(';'); })).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = 'yafe-' + nom + '-' + maintenantYaounde().jour + '.csv';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  // ============ Événements (délégation) ============
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button, [data-zone], .voile-menu'); if (!b) return;
    var d = b.dataset;
    if ('fermer' in d) { fermerCalques(); return; }
    if ('menu' in d) { ouvrirMenu(); return; }
    if (d.themeChoix) { themeChoisi = d.themeChoix; S.ecrire('theme', themeChoisi); appliquerTheme(); var menuOuvert = !!$('.tiroir'); fermerCalques(); route(); if (menuOuvert) ouvrirMenu(); return; }
    if (d.langueChoix) { langue = d.langueChoix; S.ecrire('langue', langue); document.documentElement.lang = langue; majOnglets(); var mo = !!$('.tiroir'); fermerCalques(); route(); if (mo) ouvrirMenu(); return; }
    if (d.photo != null) { ouvrirPhoto(+d.photo); return; }
    if ('geo' in d) { demarrerGeo(true); return; }
    if ('partagePos' in d) { partagerPosition(); return; }
    if ('stopPartage' in d) { if (db && partage) db.rpc('arreter_partage', { p_code: partage.code, p_secret: partage.secret }); partage = null; S.ecrire('partage', null); majInfosCarte(); toast(TT('Partage arrêté', 'Sharing stopped')); return; }
    if (d.panier) { panier[d.panier] = Math.max(0, Math.min(10, panier[d.panier] + (+d.delta))); if (d.panier === 'nbJour' && !joursVente().length) panier.nbJour = 0; var sc = vue.querySelector('.pile'); ecrans.acheter(); return; }
    if (d.jourAchat) { panier.jour = d.jourAchat; $$('[data-jour-achat]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); return; }
    if ('scanner' in d) { demarrerScanner(); return; }
    if ('scannerStop' in d) { arreterScanner(); return; }
    if (d.simuler) { controler({ id: d.simuler }); return; }
    if ('posIci' in d) { if (!navigator.geolocation) return toast('GPS indisponible'); navigator.geolocation.getCurrentPosition(function (p) { var f = $('#f-adm'); if (f) { f.lat.value = p.coords.latitude.toFixed(6); f.lng.value = p.coords.longitude.toFixed(6); toast('Position du stand enregistrée dans le formulaire'); } }, function () { toast('Position indisponible'); }, { enableHighAccuracy: true, timeout: 15000 }); return; }
    if ('langue' in d) { langue = langue === 'fr' ? 'en' : 'fr'; S.ecrire('langue', langue); document.documentElement.lang = langue; majOnglets(); route(); return; }
    if (d.favori) { basculerFavori(d.favori); b.setAttribute('aria-pressed', estFavori(d.favori)); if (hash() === '#programme/favoris') route(); return; }
    if (d.ics) { var x = trouverCreneau(d.ics); if (x) telechargerIcs(x); return; }
    if (d.partage) { var y = trouverCreneau(d.partage); if (y) partager('YA-FE 2026 · ' + fmtJour(y.jour, { weekday: 'long', day: 'numeric', month: 'long' }) + ', ' + y.h.replace(':', 'h') + ' : ' + L(y.titre), urlApp() + '#programme/' + y.jour); return; }
    if ('partagerApp' in d) { partager(t('lienPartage'), urlApp()); return; }
    if ('partageBadge' in d) { partager(t('quizBravo') + ' #YAFE2026', urlApp() + '#eco'); return; }
    if ('installer' in d) { if (invite) { invite.prompt(); invite = null; } else toast(langue === 'en' ? 'Use your browser menu: “Install app” or “Add to Home screen”.' : 'Utilisez le menu du navigateur : « Installer l\'application » ou « Ajouter à l\'écran d\'accueil ».'); return; }
    if (d.cat) { filtreCat = d.cat; route(); return; }
    if (d.catexpo) { catExpo = d.catexpo; $$('[data-catexpo]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); listerExposants(); return; }
    if (d.zone) { aller('#plan/' + (hash() === '#plan/' + d.zone ? 'site' : d.zone)); return; }
    if (d.plus || d.moins) {
      var k = d.plus || d.moins, max = k === 'v' ? JOURS.length : 20, min = k === 'v' ? 1 : 0;
      calc[k] = Math.max(min, Math.min(max, calc[k] + (d.plus ? 1 : -1))); majCalc(); return;
    }
    if (d.rep != null && b.closest('.quiz-choix')) { repondreQuiz(+d.rep, b); return; }
    if ('quizReset' in d) { quizEtat = { i: 0, score: 0, fini: false }; $('#quiz').innerHTML = quizHtml(); return; }
    // Organisation
    if ('deconnexion' in d) { db.auth.signOut().then(function () { aller('#infos'); }); return; }
    if (d.adm) { ongletAdm = d.adm; aller('#orga/' + d.adm); return; }
    if (d.nouveau) { admFormulaire(d.nouveau); return; }
    if ('annuler' in d) { admListe(ongletAdm); return; }
    var lignes = ($('#adm') || {})._lignes || [];
    function ligne(id) { for (var i = 0; i < lignes.length; i++) if (String(lignes[i].id) === id) return lignes[i]; }
    if (d.modifier) { admFormulaire(d.modifier, ligne(d.id)); return; }
    if (d.basculer) { db.from(d.basculer).update({ publie: d.val === 'true' }).eq('id', d.id).then(function (r) { if (r.error) return toast(r.error.message); admListe(d.basculer); charger(); }); return; }
    if (d.supprimer) { if (!confirm('Supprimer définitivement ?')) return; db.from(d.supprimer).delete().eq('id', d.id).then(function (r) { if (r.error) return toast(r.error.message); toast('Supprimé'); admListe(d.supprimer); charger(); }); return; }
    if (d.statut) { db.from('demandes_exposant').update({ statut: d.statut }).eq('id', d.id).then(function (r) { if (r.error) return toast(r.error.message); admDemandes(); compteurs(); }); return; }
    if (d.traite) { db.from('signalements').update({ traite: true }).eq('id', d.traite).then(function (r) { if (r.error) return toast(r.error.message); admSignalements(); compteurs(); }); return; }
    if (d.csv) { exporterCsv(d.csv, lignes); return; }
    if ('importer' in d) {
      b.disabled = true;
      var rows = programmeIntegre().map(function (x) { return { jour: x.jour, heure: x.h, zone: x.zone, categorie: x.cat, titre_fr: x.titre.fr, titre_en: x.titre.en, texte_fr: x.texte ? x.texte.fr : null, texte_en: x.texte ? x.texte.en : null, vedette: x.vedette, a_confirmer: x.aConfirmer, publie: true }; });
      db.from('programme').insert(rows).then(function (r) { if (r.error) { b.disabled = false; return toast(r.error.message); } toast('Programme importé'); admListe('programme'); charger(); });
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') fermerCalques();
    var z = e.target.closest && e.target.closest('g[data-zone]');
    if (z && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); z.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  });

  // ============ Navigation ============
  var ONGLETS = { accueil: 'accueil', programme: 'programme', plan: 'plan', galerie: 'galerie', plus: 'plus', exposants: 'accueil', billets: 'accueil', acheter: 'accueil', mesbillets: 'accueil', controle: 'plus', gastronomie: 'accueil', maneges: 'accueil', famille: 'accueil', annonces: 'accueil', infos: 'plus', eco: 'plus', orga: 'plus' };
  function majOnglets() {
    $$('.tabs a').forEach(function (a) { a.lastChild.textContent = t(a.dataset.tab); });
  }
  function route() {
    var h = (hash() || '#accueil').slice(1).split('/'), nom = h[0], param = h[1], arg = h.slice(2).join('/');
    if (!ecrans[nom]) { nom = 'accueil'; param = null; }
    clearInterval(compteT);
    fermerCalques();
    if (nom !== 'plan') { if (!partage) arreterGeo(); clearInterval(suiviAmi); }
    if (carte) { try { carte.remove(); } catch (e) {} carte = null; coucheMoi = null; coucheLieu = null; }
    if (nom !== 'controle' && scan) arreterScanner();
    if (nom !== 'acheter') clearTimeout(minuteurAttente);
    ecrans[nom](param, arg);
    $$('.tabs a').forEach(function (a) { if (a.dataset.tab === ONGLETS[nom]) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.title = (nom === 'accueil' ? '' : t(nom) + ' · ') + 'YA-FE 2026';
  }
  var dernier = '';
  function changement() {
    var base = hash().split('/')[0];
    route();
    if (base !== dernier) { hautDePage(); vue.focus({ preventScroll: true }); }
    dernier = base;
  }
  window.addEventListener('hashchange', function () { if (!HOTE) changement(); });
  if (HOTE) {
    // Liens internes (#...) : navigation dans le cadre, sans changer l'adresse de la page hôte
    HOTE.addEventListener('click', function (e) {
      var a = e.target.closest('a[href^="#"]'); if (!a || !HOTE.contains(a)) return;
      e.preventDefault(); aller(a.getAttribute('href'));
    });
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && db && !/^#orga/.test(hash())) charger().then(route);
  });

  document.documentElement.lang = langue;
  majOnglets();
  route();
  charger().then(function () { if (!/^#(orga|exposants\/demande|eco\/signaler)/.test(hash())) route(); });
  if (!HOTE && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});
})();
