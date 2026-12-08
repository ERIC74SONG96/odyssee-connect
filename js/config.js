/*
 * YA-FE Connect · réglages
 * Application de festival construite sur la base d'Odyssée Connect.
 * C'est le fichier à modifier en premier pour la mise en ligne.
 */
window.YAFE_CONFIG = {
  // Base de données YA-FE (projet Supabase dédié, séparé de celui d'Odyssée Connect).
  // Vide = l'appli fonctionne avec les contenus de js/donnees.js, et les demandes
  // (exposants, avis, signalements) partent par WhatsApp ou e-mail.
  // Rempli = contenus gérés en ligne depuis l'espace organisation, demandes enregistrées.
  // Ne JAMAIS mettre ici la clé secrète (service_role) : seulement la clé publique.
  supabaseUrl: '',
  supabaseAnonKey: '',

  evenement: {
    nom: 'YA-FE 2026',
    nomLong: 'Yaoundé en Fête',
    // Période d'accès annoncée sur ya-fe.com : du 18 décembre au 3 janvier.
    debut: '2026-12-18',
    fin: '2027-01-03',
    // Ouverture officielle : même cible que le compte à rebours de ya-fe.com (18/12/2026, 11 h 49).
    ouverture: '2026-12-18T11:49:00+01:00',
    edition: '21e',
    // Horaires quotidiens : à confirmer (null = « à confirmer » affiché)
    horaires: null,
    lieu: 'Palais des Congrès de Yaoundé',
    lieuEn: 'Yaoundé Conference Centre',
    // Lien d'itinéraire : recherche par nom, pas de coordonnées inventées
    itineraire: 'https://www.google.com/maps/search/?api=1&query=Palais+des+Congr%C3%A8s+Yaound%C3%A9',
    siteWeb: 'https://www.ya-fe.com/'
  },

  // Visuels officiels de ya-fe.com (logo, affiche, photos des univers).
  // Ils sont lus sur le site de YA-FE. Avec l'accord de l'organisation, les copier dans images/
  // et remplacer base par 'images/' : l'appli ne dépendra plus de leur serveur.
  visuels: {
    base: 'https://www.ya-fe.com/wp-content/uploads/',
    logo: '2026/07/Logo_Ya-fe_Original-01.png',
    affiche: '2026/08/ChatGPT-Image-12-aout-2026-07_25_01.png',
    concert: '2026/08/xmalea2-768x512-1.webp',
    gastronomie: '2026/08/restauration-fasst-food-768x469-1.webp',
    manèges: '2026/08/DSC_0645-768x512-1.webp',
    commerce: '2026/08/grand-nord-768x911-1.webp',
    spectacle: '2026/08/DSC_0563-768x512-1.webp',
    jeux: '2026/08/DSC_0979-768x512-1.webp',
    shopping: '2026/08/DSC_0615-768x512-1.webp'
  },

  // Tarifs publiés sur ya-fe.com
  tarifs: {
    passJour: 500,         // FCFA par personne, accès à tous les espaces pour la journée
    bracelet: 2000,        // FCFA, entrées multiples pour toute la période
    gratuitMoinsDe: 10     // enfants de moins de 10 ans accompagnés d'un adulte
  },

  // Contacts de l'organisation (publiés sur ya-fe.com)
  contact: {
    telephone: '+237 620 21 17 16',
    whatsapp: '237620211716',
    email: 'yafe@interprogress.org'
  },

  // Volet éco-festival, porté par L'Odyssée de l'environnement
  eco: {
    partenaire: "L'Odyssée de l'environnement",
    telephone: '+237 697 89 47 34',
    whatsapp: '237697894734',
    email: 'contact@odyssee-env.org'
  },

  // Billetterie dans l'appli (convention YA-FE, article 6) :
  //   mode: null      -> fermée (tarifs affichés, achat sur place)
  //   mode: 'demo'    -> parcours complet SIMULÉ, aucun paiement réel (présentations)
  //   mode: 'campay'  -> paiement réel MTN / Orange par la fonction serveur « billetterie »
  // Frais de service payés par l'acheteur (annexe C) : affichés ici, facturés par le serveur.
  billetterie: { mode: null, frais: { pass_jour: 50, bracelet: 100 } },

  // Carte en direct. Centre : Palais des Congrès de Yaoundé (OpenStreetMap, way 37757299).
  // tuiles : fond de carte ; pour le jour J, prévoir un fournisseur adapté au trafic (OSM l'interdit au-delà d'un usage léger).
  carte: {
    centre: [3.8910586, 11.5005698],
    zoom: 17,
    tuiles: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© contributeurs OpenStreetMap'
  },

  // Hôte public de production (sert au lien de partage)
  urlPublique: 'https://yafe.odyssee-env.com/'
};
