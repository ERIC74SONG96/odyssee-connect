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
    // Heure de l'ouverture officielle : À CONFIRMER par l'organisation.
    ouverture: '2026-12-18T17:00:00+01:00',
    heureOuvertureConfirmee: false,
    // Horaires quotidiens : à confirmer (null = « à confirmer » affiché)
    horaires: null,
    lieu: 'Palais des Congrès de Yaoundé',
    lieuEn: 'Yaoundé Conference Centre',
    // Lien d'itinéraire : recherche par nom, pas de coordonnées inventées
    itineraire: 'https://www.google.com/maps/search/?api=1&query=Palais+des+Congr%C3%A8s+Yaound%C3%A9',
    siteWeb: 'https://www.ya-fe.com/'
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

  // Hôte public de production (sert au lien de partage)
  urlPublique: 'https://yafe.odyssee-env.com/'
};
