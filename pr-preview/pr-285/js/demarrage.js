/* Odyssée Event-Connect · démarrage de l'appli (remplace les document.write d'index.html)
 *
 * Garde-fou. Sur le site public, l'appli ne démarre jamais en mode démonstration.
 * Si js/config.js ou la bibliothèque Supabase n'arrivent pas (filtre réseau, coupure,
 * fichier incomplet), on affiche un message au lieu de basculer sur des données locales :
 * personne ne doit pouvoir s'inscrire et payer en croyant que c'est enregistré.
 * La démonstration ne s'active que si config.js le demande explicitement (demo: true),
 * et jamais sur l'hôte public de production.
 *
 * Les fichiers sont ajoutés avec async = false : ils s'exécutent dans l'ordre de la liste,
 * comme avant, sans bloquer l'affichage de la page.
 */
(function () {
  var c = window.ODC_CONFIG;
  var HOTES_PUBLICS = ['inscription.odyssee-env.com'];
  var surProd = HOTES_PUBLICS.indexOf(location.hostname) !== -1;
  var demo = !!(c && c.demo === true && !c.supabaseUrl) && !surProd;
  var FICHIERS = ['js/vendor/qrcode.min.js', 'js/data.js', 'js/parcours.js', 'js/espaces.js', 'js/organisateur.js',
    'js/motdepasse.js', 'js/creation.js', 'js/rejoindre.js', 'js/cadre.js', 'js/app.js'];

  var b = document.getElementById('bouton-reessayer');
  if (b) b.addEventListener('click', function () { location.reload(); });

  function indisponible() {
    var e = document.getElementById('ecran-indisponible'); if (e) e.hidden = false;
    var v = document.getElementById('vue'); if (v) v.hidden = true;
    var n = document.querySelector('nav.tabs'); if (n) n.hidden = true;
  }
  function ajouter(src, ok, ko) {
    var s = document.createElement('script');
    s.src = src; s.async = false;
    if (ok) s.onload = ok;
    if (ko) s.onerror = ko;
    document.body.appendChild(s);
  }
  // Un fichier de l'appli qui n'arrive pas (coupure, filtre réseau) : écran « indisponible » plutôt qu'une page vide.
  var enPanne = false;
  function panne() { if (!enPanne) { enPanne = true; indisponible(); } }
  function lancer() { FICHIERS.forEach(function (f) { ajouter(f, null, panne); }); }

  if (c && c.supabaseUrl && c.supabaseAnonKey) {
    // @supabase/supabase-js 2.119.2 (UMD officiel), servie depuis le site
    ajouter('js/vendor/supabase/supabase.min.js', function () { if (window.supabase) lancer(); else indisponible(); }, indisponible);
  } else if (demo) {
    lancer();
  } else {
    indisponible();
  }
})();
