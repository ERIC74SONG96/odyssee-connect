/*
 * Odyssée Event-Connect · réglages
 * C'est le seul fichier à modifier pour la mise en ligne.
 * Laisser supabaseUrl vide = mode démonstration (données gardées dans le navigateur).
 */
window.ODC_CONFIG = {
  // Connexion à la base (Supabase > Project Settings > API Keys)
  // Projet créé le 26/11/2026, région Londres (eu-west-2), offre gratuite.
  // Clé « publishable » : publique par nature, protégée par les règles de la base.
  // Ne JAMAIS mettre ici la clé secrète (sb_secret_… / service_role).
  supabaseUrl: 'https://nuqmvkutljogqjuhtqrj.supabase.co',
  supabaseAnonKey: 'sb_publishable_HcVLS83NEdSiaev6IiArvw_asLVlSkg',

  // Événement
  evenement: {
    nom: '10 KM de Yaoundé 2027',
    depart: '2027-08-21T08:00:00+01:00',
    dateTexte: 'Samedi 21 août 2027',
    heureTexte: '8 h',
    dateProvisoire: true,
    lieu: 'Yaoundé, Cameroun'
  },

  // Parcours : les tracés proposés sont dans js/parcours.js.
  // Pour afficher une image à la place, par exemple '10': { image: 'images/parcours-10km.jpg' }
  parcours: {},

  // Fond de carte (écran Carte). OpenStreetMap convient aux essais, mais sa politique d'usage
  // interdit un trafic important : pour le jour J, mettre ici l'adresse d'un fournisseur
  // choisi par l'association (issue #8), avec sa clé publique si besoin, et son attribution.
  carte: {
    tuiles: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© contributeurs OpenStreetMap',
    zoomMax: 19
  },

  // Tarifs affichés (les montants réellement facturés sont fixés dans la base, table tarifs)
  distances: [
    // Tarif du 3 km : provisoire (même montant que le 5 km), à confirmer par l'association
    { id: '3',  km: '3 km',  nom: 'Marche écologique et familiale', public: 'Accessible au plus grand nombre · en marchant, en famille', couleur: 'vert',  tarifs: { etudiant: 500, travailleur: 500 } },
    { id: '5',  km: '5 km',  nom: 'Course populaire',               public: 'Adaptée aux débutants et aux étudiants',                     couleur: 'jaune', tarifs: { etudiant: 500, travailleur: 500 } },
    { id: '10', km: '10 km', nom: 'Défi sportif',                   public: 'Pour les coureurs plus entraînés',                          couleur: 'rouge', tarifs: { etudiant: 500, travailleur: 1000 } }
  ],
  dons: [0, 500, 1000, 2000, 5000],

  // Paiement Mobile Money (numéros marchands de l'association, à compléter)
  mobileMoney: {
    // Texte affiché entre parenthèses après le numéro : le nom que le coureur verra
    // au moment d'envoyer l'argent doit y figurer, sinon il risque d'abandonner.
    beneficiaire: "nom affiché : Tchuisseu Gedeon, pour L'Odyssée de l'environnement",
    mtn:    { nom: 'MTN Mobile Money', numero: '', code: '*126#' },
    orange: { nom: 'Orange Money',     numero: '697 89 47 34', code: '#150#' }
  },

  // Fonds de solidarité environnementale
  fonds: { objectif: 5000000 },

  // Boutique : prix en FCFA, null = prix à venir.
  // Les pièces et les photos viennent de la collection textile officielle.
  boutique: {
    articles: [
      { id: 'tshirt',    nom: 'T-shirt Odyssée',   detail: 'Jersey de coton, logo et drapeaux belgo-camerounais', prix: null, tailles: true,  vedette: true, image: 'images/boutique/tshirt.webp' },
      { id: 'polo',      nom: 'Polo Odyssée',      detail: 'Piqué de coton, logo brodé — la tenue officielle',     prix: null, tailles: true,  image: 'images/boutique/polo.webp' },
      { id: 'sweat',     nom: 'Sweat à capuche',   detail: 'Molleton gratté, poche kangourou',                     prix: null, tailles: true,  image: 'images/boutique/sweat.webp' },
      { id: 'casquette', nom: 'Casquette Odyssée', detail: 'Coton, protège du soleil de Yaoundé',                  prix: null, tailles: false, image: 'images/boutique/casquette.webp' },
      { id: 'bonnet',    nom: 'Bonnet Odyssée',    detail: 'Maille côtelée, logo brodé',                           prix: null, tailles: false, image: 'images/boutique/bonnet.webp' },
      { id: 'tourdecou', nom: 'Tour de cou',       detail: 'Microfibre, contre la poussière et le soleil',         prix: null, tailles: false, image: 'images/boutique/tourdecou.webp' },
      { id: 'tote',      nom: 'Tote bag',          detail: 'Toile de coton, remplace le sachet plastique',         prix: null, tailles: false, image: 'images/boutique/tote.webp' }
    ]
  },

  // Produits partenaires. exemple: true affiche un badge « Exemple » tant que l'accord n'est pas signé.
  partenaires: [
    { nom: 'Koumé Water',        badge: 'Boisson officielle', texte: "Eau minérale pour l'hydratation des coureurs.", icone: 'eau',   exemple: true },
    { nom: 'Gel pour les mains', badge: '',                   texte: "Produit d'hygiène pour une course saine et sécurisée.", icone: 'gel', exemple: true },
    { nom: 'Mouchoirs Hygienix', badge: '',                   texte: "Pour l'hygiène et le séchage des mains.", icone: 'mouchoir', exemple: true }
  ],

  // Contact organisation
  // Numéros par pays (décision du 23/12/2026) : Belgique pour les événements hors Cameroun, Cameroun pour les événements au Cameroun.
  contact: { email: 'contact@odyssee-env.org', telephone: '+32 465 33 94 48',
    telephones: { belgique: ['+32 465 33 94 48'], cameroun: ['+237 697 89 47 34', '+237 678 93 24 34'] } },
  siteUrl: 'https://10km.odyssee-env.com'
};
