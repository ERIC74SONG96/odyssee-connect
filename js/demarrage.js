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
  var FICHIERS = ['js/vendor/qrcode.min.js', 'js/data.js', 'js/parcours.js', 'js/espaces.js', 'js/organisateur.js', 'js/admin.js', 'js/course.js', 'js/cartes.js', 'js/communaute.js', 'js/fil.js',
    'js/motdepasse.js', 'js/creation.js', 'js/rejoindre.js', 'js/cadre.js', 'js/placement.js', 'js/app.js'];

  // Le texte de panne n'est écrit dans la page qu'en cas de vraie panne : un robot qui lit la page
  // sans l'exécuter (moteur de recherche, outil d'analyse) ne doit pas croire que le site est hors service.
  var TEXTE_PANNE = '<h1 style="font-size:1.35rem;margin:0 0 .6rem">Connexion au serveur impossible</h1><p style="margin:0 0 .9rem">L\'application n\'a pas pu charger ses r&eacute;glages. Vos inscriptions et vos paiements ne seraient pas enregistr&eacute;s&nbsp;: nous pr&eacute;f&eacute;rons donc ne rien afficher plut&ocirc;t que de vous laisser croire le contraire.</p><p style="margin:0 0 .9rem">Cela arrive quand un r&eacute;seau filtre le site&nbsp;: Wi-Fi d\'&eacute;cole, d\'entreprise ou d\'h&ocirc;tel. Essayez en donn&eacute;es mobiles, ou depuis un autre r&eacute;seau.</p><p style="margin:0 0 1.2rem"><button type="button" id="bouton-reessayer" style="font:inherit;padding:.6rem 1.1rem;border:0;border-radius:.5rem;background:#0b4d2c;color:#fff;cursor:pointer">R&eacute;essayer</button></p><p style="margin:0;font-size:.92rem;color:#4a5b52">Besoin d\'aide&nbsp;? <a href="mailto:contact@odyssee-env.org" style="color:#0b4d2c">contact@odyssee-env.org</a></p>';

  function indisponible() {
    var e = document.getElementById('ecran-indisponible');
    if (e) {
      if (!e.firstChild) e.innerHTML = TEXTE_PANNE;
      var b = document.getElementById('bouton-reessayer');
      if (b && !b.dataset.branche) { b.dataset.branche = '1'; b.addEventListener('click', function () { location.reload(); }); }
      e.hidden = false;
    }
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
