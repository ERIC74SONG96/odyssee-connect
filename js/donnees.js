/*
 * YA-FE Connect · contenus du festival
 * Contenus de départ. Une fois la base de données branchée, l'organisation les gère
 * depuis l'espace organisation. aConfirmer: true affiche un badge « À confirmer ».
 * Chaque texte existe en français (fr) et en anglais (en).
 */
(function () {
  'use strict';

  // ---------- Zones du site (plan indicatif) ----------
  // x, y, l, h : rectangle sur un plan de 360 x 480. A remplacer par le vrai plan.
  var zones = [
    { id: 'entree', couleur: '#1d2a68', x: 120, y: 420, l: 120, h: 44, icone: 'ticket',
      nom: { fr: 'Entrée & billetterie', en: 'Entrance & tickets' },
      texte: { fr: 'Achat du pass journée et du bracelet, contrôle des entrées.', en: 'Day passes and wristbands, entry control.' } },
    { id: 'podium', couleur: '#e31b23', x: 100, y: 24, l: 160, h: 86, icone: 'micro',
      nom: { fr: 'Grand Podium', en: 'Main Stage' },
      texte: { fr: 'Concerts et spectacles tous les soirs.', en: 'Concerts and shows every night.' } },
    { id: 'foraine', couleur: '#e5007d', x: 16, y: 130, l: 120, h: 130, icone: 'roue',
      nom: { fr: 'Fête foraine', en: 'Funfair' },
      texte: { fr: 'Manèges et jeux, dont la grande roue et les montagnes russes.', en: 'Rides and games, including the Ferris wheel and roller coaster.' } },
    { id: 'exposants', couleur: '#110cac', x: 152, y: 130, l: 192, h: 110, icone: 'boutique',
      nom: { fr: 'Village des exposants', en: 'Exhibitors village' },
      texte: { fr: 'Produits locaux, artisanat et promotions shopping en famille.', en: 'Local products, crafts and family shopping deals.' } },
    { id: 'saveurs', couleur: '#f08a00', x: 152, y: 256, l: 192, h: 80, icone: 'plat',
      nom: { fr: 'Espace restauration', en: 'Food court' },
      texte: { fr: 'Cuisine camerounaise et africaine.', en: 'Cameroonian and African food.' } },
    { id: 'enfants', couleur: '#f6b928', x: 16, y: 276, l: 120, h: 60, icone: 'ballon',
      nom: { fr: 'Espace enfants', en: 'Kids area' },
      texte: { fr: 'Jeux et animations pour les plus petits.', en: 'Games and activities for little ones.' } },
    { id: 'eco', couleur: '#54b847', x: 16, y: 352, l: 120, h: 52, icone: 'feuille',
      nom: { fr: 'Village éco', en: 'Eco village' },
      texte: { fr: "Tri, recyclage et ateliers avec L'Odyssée de l'environnement.", en: "Sorting, recycling and workshops with L'Odyssée de l'environnement." } },
    { id: 'secours', couleur: '#c62828', x: 256, y: 352, l: 88, h: 52, icone: 'croix',
      nom: { fr: 'Poste de secours', en: 'First aid' },
      texte: { fr: 'Premiers soins et enfants perdus.', en: 'First aid and lost children.' } },
    { id: 'services', couleur: '#4a5568', x: 152, y: 352, l: 88, h: 52, icone: 'info',
      nom: { fr: 'Toilettes & infos', en: 'Toilets & info' },
      texte: { fr: 'Toilettes, point info et objets trouvés.', en: 'Toilets, info desk and lost property.' } }
  ];
  // Points de tri des déchets sur le plan (Village éco)
  var pointsTri = [ [70, 120], [146, 248], [350, 248], [146, 344], [300, 120], [250, 412] ];

  // ---------- Programme ----------
  // Programme quotidien type + temps forts. Heures et artistes à confirmer.
  function J(fr, en) { return { fr: fr, en: en }; }
  var quotidien = [
    { h: '14:00', zone: 'foraine',  cat: 'famille',  titre: J('Ouverture de la fête foraine', 'Funfair opens'), aConfirmer: true },
    { h: '15:00', zone: 'enfants',  cat: 'enfants',  titre: J('Animations enfants', 'Kids activities'), texte: J('Maquillage, jeux et contes.', 'Face painting, games and stories.'), aConfirmer: true },
    { h: '16:30', zone: 'eco',      cat: 'eco',      titre: J('Atelier « Je trie, je gagne »', '“Sort it, win it” workshop'), texte: J("Avec L'Odyssée de l'environnement.", "With L'Odyssée de l'environnement."), aConfirmer: true },
    { h: '18:00', zone: 'podium',   cat: 'concert',  titre: J('Scène découverte : talents de Yaoundé', 'Discovery stage: Yaoundé talents'), aConfirmer: true },
    { h: '20:30', zone: 'podium',   cat: 'concert',  titre: J('Grand concert du soir', 'Main evening concert'), texte: J('Programmation à annoncer par l\'organisation.', 'Line-up to be announced by the organisers.'), vedette: true, aConfirmer: true }
  ];
  var tempsForts = {
    '2026-12-18': [ { h: '17:00', zone: 'podium', cat: 'officiel', titre: J('Ouverture officielle', 'Official opening'), texte: J('Cérémonie d\'ouverture de YA-FE 2026.', 'YA-FE 2026 opening ceremony.'), vedette: true, aConfirmer: true } ],
    '2026-12-24': [ { h: '22:00', zone: 'podium', cat: 'officiel', titre: J('Veillée de Noël', 'Christmas Eve night'), vedette: true, aConfirmer: true } ],
    '2026-12-25': [ { h: '15:00', zone: 'enfants', cat: 'enfants', titre: J('Noël des enfants', 'Children\'s Christmas'), vedette: true, aConfirmer: true } ],
    '2026-12-31': [ { h: '23:30', zone: 'podium', cat: 'officiel', titre: J('Grand réveillon : compte à rebours', 'New Year\'s Eve countdown'), texte: J('Passage à 2027 tous ensemble.', 'Welcoming 2027 together.'), vedette: true, aConfirmer: true } ],
    '2027-01-01': [ { h: '19:00', zone: 'podium', cat: 'concert', titre: J('Concert du Nouvel An', 'New Year concert'), vedette: true, aConfirmer: true } ],
    '2027-01-03': [ { h: '21:30', zone: 'podium', cat: 'officiel', titre: J('Soirée de clôture', 'Closing night'), vedette: true, aConfirmer: true } ]
  };
  var cats = {
    concert:  J('Concerts', 'Concerts'),
    officiel: J('Temps forts', 'Highlights'),
    famille:  J('Famille', 'Family'),
    enfants:  J('Enfants', 'Kids'),
    eco:      J('Éco', 'Eco')
  };

  // ---------- Exposants ----------
  // Liste réelle saisie par l'organisation (espace organisation ou base de données).
  var exposants = [];
  var catsExposants = {
    artisanat: J('Artisanat', 'Crafts'),
    mode:      J('Mode', 'Fashion'),
    local:     J('Produits locaux', 'Local products'),
    beaute:    J('Beauté', 'Beauty'),
    saveurs:   J('Restauration', 'Food'),
    services:  J('Services', 'Services'),
    eco:       J('Éco', 'Eco')
  };
  // Zone du plan de chaque catégorie
  var zoneDeCat = { saveurs: 'saveurs', eco: 'eco' };

  // ---------- Questions fréquentes ----------
  var faq = [
    { q: J('Combien coûte l\'entrée ?', 'How much is entry?'),
      r: J('Pass journée : 500 FCFA par personne, accès à tous les espaces pour la journée. Bracelet multi-entrées : 2 000 FCFA pour toute la période. Gratuit pour les enfants de moins de 10 ans accompagnés d\'un adulte.',
           'Day pass: 500 FCFA per person, access to all areas for the day. Multi-entry wristband: 2,000 FCFA for the whole festival. Free for children under 10 with an adult.') },
    { q: J('Quand a lieu le festival ?', 'When is the festival?'),
      r: J('Du 18 décembre 2026 au 3 janvier 2027, au Palais des Congrès de Yaoundé.', 'From 18 December 2026 to 3 January 2027, at the Yaoundé Conference Centre.') },
    { q: J('Quels sont les horaires ?', 'What are the opening hours?'),
      r: J('Les horaires quotidiens seront précisés par l\'organisation.', 'Daily opening hours will be announced by the organisers.'), aConfirmer: true },
    { q: J('Où acheter mon pass ?', 'Where do I buy a pass?'),
      r: J('À la billetterie de l\'entrée. Les autres points de vente seront annoncés par l\'organisation.', 'At the entrance ticket desk. Other sales points will be announced by the organisers.'), aConfirmer: true },
    { q: J('J\'ai perdu un objet ou un enfant', 'I lost an item or a child'),
      r: J('Rendez-vous au point info (objets trouvés) ou au poste de secours (enfants perdus). Vous pouvez aussi appeler l\'organisation depuis l\'onglet Infos.', 'Go to the info desk (lost property) or the first aid post (lost children). You can also call the organisers from the Info tab.') },
    { q: J('Comment devenir exposant ?', 'How can I exhibit?'),
      r: J('Depuis l\'onglet Exposants, bouton « Devenir exposant » : votre demande part directement à l\'organisation.', 'From the Exhibitors tab, tap “Become an exhibitor”: your request goes straight to the organisers.') }
  ];

  // ---------- Éco-festival ----------
  var tri = [
    { bac: J('Bouteilles et sachets plastiques', 'Plastic bottles and bags'), couleur: '#f6b928', ex: J('Bouteilles d\'eau, gobelets, sachets', 'Water bottles, cups, bags') },
    { bac: J('Canettes et métal', 'Cans and metal'), couleur: '#4a5568', ex: J('Canettes, capsules', 'Cans, bottle caps') },
    { bac: J('Restes alimentaires', 'Food waste'), couleur: '#0f8a4a', ex: J('Épluchures, restes, feuilles de bananier', 'Peels, leftovers, banana leaves') },
    { bac: J('Autres déchets', 'Other waste'), couleur: '#1d2a68', ex: J('Serviettes sales, emballages souillés', 'Dirty napkins, soiled packaging') }
  ];
  var quiz = [
    { q: J('Une bouteille d\'eau vide va dans…', 'An empty water bottle goes in…'), choix: [0, 1, 2], bon: 0 },
    { q: J('Un reste de poisson braisé va dans…', 'Leftover grilled fish goes in…'), choix: [0, 2, 3], bon: 1 },
    { q: J('Une canette de soda va dans…', 'A soda can goes in…'), choix: [1, 2, 3], bon: 0 }
  ];

  window.YAFE_DONNEES = {
    zones: zones, pointsTri: pointsTri,
    quotidien: quotidien, tempsForts: tempsForts, cats: cats,
    exposants: exposants, catsExposants: catsExposants, zoneDeCat: zoneDeCat,
    faq: faq, tri: tri, quiz: quiz,
    // Annonce affichée en haut de l'accueil (modifiable depuis l'espace organisation)
    annonce: J('Bienvenue à YA-FE 2026 ! Pensez au bracelet multi-entrées : 2 000 FCFA pour tout le festival.', 'Welcome to YA-FE 2026! Get the multi-entry wristband: 2,000 FCFA for the whole festival.')
  };
})();
