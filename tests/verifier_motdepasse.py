"""
Parcours réel « invitation / mot de passe oublié » avec le moteur SUPABASE de l'appli.

La bibliothèque supabase-js est remplacée par un faux client qui se comporte comme
elle sur les points qui comptent :
  - à la création du client, elle lit le #access_token de l'adresse puis l'EFFACE ;
  - getSession() attend la fin de cette initialisation ;
  - la session peut arriver en retard (événement SIGNED_IN via onAuthStateChange) ;
  - flux PKCE : ?code=… échangé par exchangeCodeForSession.
On vérifie que l'écran du mot de passe s'affiche avec la session, que updateUser
reçoit le mot de passe, que l'adresse est nettoyée, qu'un compte sans rôle n'accède
pas à l'espace organisateur, et le « mot de passe oublié ».

Lancer : python3 tests/verifier_motdepasse.py   (serveur lancé automatiquement)
"""
import http.server, os, re, socketserver, sys, threading
from playwright.sync_api import sync_playwright

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8791

FAUX_SUPABASE = r"""
window.__journal = [];
window.supabase = { createClient: function () {
  const cfg = window.__scenario || {};
  const h = location.hash;
  let session = null, ecouteurs = [];
  const tokens = /access_token=/.test(h);
  // supabase-js efface les jetons de l'adresse à l'initialisation
  if (tokens) history.replaceState(null, '', location.pathname + location.search);
  const init = new Promise((ok) => setTimeout(() => {
    if (tokens && !cfg.sessionTardive) session = { user: { email: cfg.email || 'invite@exemple.org' } };
    ok();
  }, 30));
  if (tokens && cfg.sessionTardive) setTimeout(() => {
    session = { user: { email: cfg.email || 'invite@exemple.org' } };
    ecouteurs.forEach((f) => f('SIGNED_IN', session));
  }, 1200);
  const vide = { data: [], error: null };
  const chaine = new Proxy(function () {}, { get: (t, k) => (k === 'then' ? (ok) => ok(vide) : () => chaine), apply: () => chaine });
  return {
    auth: {
      getSession: async () => { await init; return { data: { session } }; },
      onAuthStateChange: (f) => { ecouteurs.push(f); return { data: { subscription: { unsubscribe: () => { ecouteurs = ecouteurs.filter((x) => x !== f); } } } }; },
      exchangeCodeForSession: async (code) => { window.__journal.push('code:' + code); session = { user: { email: cfg.email || 'pkce@exemple.org' } }; return { error: null }; },
      updateUser: async (u) => { window.__journal.push('updateUser:' + (session ? u.password : 'SANS_SESSION')); return { error: session ? null : { message: 'Auth session missing' } }; },
      resetPasswordForEmail: async (email, o) => { window.__journal.push('reset:' + email + '|' + (o && o.redirectTo)); return { error: null }; },
      signInWithPassword: async () => ({ error: { message: 'Invalid login credentials' } }),
      signOut: async () => { session = null; return { error: null }; }
    },
    rpc: async (nom) => {
      if (nom === 'mes_evenements_organisateur') return { data: session ? (cfg.evenements || []) : [], error: null };
      if (nom === 'mon_role_evenement') return { data: session ? (cfg.role || null) : null, error: null };
      if (nom === 'evenements_publics') return { data: [{ id: 'e1', rubrique: 'evenement', type: 'soiree', titre: 'Soirée test', slug: 'soiree-test', inscription: 'participation', date_debut: '2099-12-24', inscrits: 0, publie: true, organisation_nom: 'Org test', organisation_slug: 'org-test' }], error: null };
      return { data: null, error: null };
    },
    from: () => chaine,
    channel: () => ({ on: function () { return this; }, subscribe: function () { return this; } }),
    removeChannel: () => {},
    storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) }
  };
} };
"""

def config(route):
    t = route.fetch().text()
    t = re.sub(r"supabaseUrl:\s*'[^']*'", "supabaseUrl: 'https://faux.supabase.co'", t)
    t = re.sub(r"supabaseAnonKey:\s*'[^']*'", "supabaseAnonKey: 'sb_publishable_test'", t)
    route.fulfill(body=t, content_type="application/javascript")

def serveur():
    os.chdir(RACINE)
    class S(socketserver.ThreadingTCPServer): allow_reuse_address = True
    h = http.server.SimpleHTTPRequestHandler
    h.log_message = lambda *a: None
    srv = S(("127.0.0.1", PORT), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv

ECHECS = []
def ok(cond, msg):
    print(("ok  " if cond else "ÉCHEC ") + msg)
    if not cond: ECHECS.append(msg)

def page(nav, scenario, adresse):
    c = nav.new_context(viewport={"width": 390, "height": 844}, service_workers="block")
    pg = c.new_page(); erreurs = []
    pg.on("pageerror", lambda e: erreurs.append(str(e)))
    pg.route("**/js/config.js*", config)
    pg.route("**/js/vendor/supabase/supabase.min.js*", lambda r: r.fulfill(body=FAUX_SUPABASE, content_type="application/javascript"))
    pg.add_init_script("window.__scenario = %s; try { localStorage.setItem('odc_vu', 'true'); } catch (e) {}" % scenario)
    pg.goto(f"http://127.0.0.1:{PORT}/index.html" + adresse)
    return c, pg, erreurs

def titre(pg): return pg.locator("header h1").first.inner_text()

def main():
    srv = serveur()
    with sync_playwright() as p:
        nav = p.chromium.launch()
        ev = "[{id:'e1', slug:'soiree-test', titre:'Soirée test', organisation:'Org test', role:'owner'}]"

        # 1. Invitation : jetons effacés par la bibliothèque, session établie, mot de passe enregistré
        c, pg, err = page(nav, "{email:'orga@exemple.org', role:'owner', evenements:%s}" % ev, "#access_token=aaa&refresh_token=bbb&expires_in=3600&token_type=bearer&type=invite")
        pg.wait_for_selector("form[data-form=mdp-definir]", timeout=8000)
        ok(titre(pg) == "Bienvenue dans l'équipe", "invitation : écran « Bienvenue dans l'équipe » malgré l'adresse effacée")
        ok("orga@exemple.org" in pg.inner_text("body"), "invitation : le compte connecté est affiché")
        f = "form[data-form=mdp-definir]"
        pg.fill(f + " [name=mdp]", "secret123456"); pg.fill(f + " [name=mdp2]", "secret124567"); pg.click(f + " button"); pg.wait_for_timeout(300)
        ok("identiques" in pg.inner_text(f + " .erreur"), "mots de passe différents refusés")
        pg.fill(f + " [name=mdp]", "secret123456"); pg.fill(f + " [name=mdp2]", "secret123456"); pg.click(f + " button")
        pg.wait_for_function("document.querySelector('header h1') && document.querySelector('header h1').textContent.includes('enregistré')", timeout=5000)
        ok("updateUser:secret123456" in pg.evaluate("window.__journal"), "updateUser reçoit le mot de passe AVEC une session")
        ok(pg.locator("a[href='#event/soiree-test/organisateur']").count() == 1, "l'événement géré est proposé")
        ok("access_token" not in pg.evaluate("location.href"), "plus aucun jeton dans l'adresse")
        ok(not err, "aucune erreur JS (invitation) " + str(err)); c.close()

        # 2. Session qui arrive en retard (SIGNED_IN après 1,2 s)
        c, pg, err = page(nav, "{sessionTardive:true, email:'tard@exemple.org', evenements:[]}", "#access_token=aaa&type=recovery")
        pg.wait_for_selector("form[data-form=mdp-definir]", timeout=8000)
        ok("tard@exemple.org" in pg.inner_text("body"), "session tardive : l'écran attend l'événement SIGNED_IN")
        f = "form[data-form=mdp-definir]"
        pg.fill(f + " [name=mdp]", "nouveau123456"); pg.fill(f + " [name=mdp2]", "nouveau123456"); pg.click(f + " button")
        pg.wait_for_function("document.querySelector('header h1') && document.querySelector('header h1').textContent.includes('enregistré')", timeout=5000)
        ok("Vos inscriptions et vos billets" in pg.inner_text("body") and pg.locator("main a[href='#profil']").count() >= 1, "compte sans événement (compte personnel, 045) : renvoi vers le profil")
        # compte sans rôle : pas d'accès à l'espace organisateur
        pg.goto(f"http://127.0.0.1:{PORT}/index.html#event/soiree-test/organisateur"); pg.wait_for_timeout(1500)
        ok(pg.locator("form[data-form=org-connexion]").count() == 1 and pg.locator(".stat").count() == 0, "compte sans rôle : espace organisateur refusé (formulaire de connexion)")
        ok(not err, "aucune erreur JS (session tardive) " + str(err)); c.close()

        # 3. Lien expiré
        c, pg, err = page(nav, "{}", "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid")
        pg.wait_for_timeout(1500)
        ok(titre(pg) == "Lien expiré" and pg.locator("a[href='#motdepasse-oubli']").count() >= 1, "lien expiré : message + nouveau lien")
        c.close()

        # 4. Flux PKCE (?code=)
        c, pg, err = page(nav, "{}", "?code=abc123#")
        pg.wait_for_selector("form[data-form=mdp-definir]", timeout=8000)
        ok("code:abc123" in pg.evaluate("window.__journal") and "code=" not in pg.evaluate("location.search"), "PKCE : code échangé puis retiré de l'adresse")
        c.close()

        # 5. Mot de passe oublié
        c, pg, err = page(nav, "{}", "#motdepasse-oubli")
        g = "form[data-form=mdp-oubli]"
        pg.wait_for_selector(g, timeout=5000)
        pg.fill(g + " [name=email]", "orga@exemple.org"); pg.click(g + " button"); pg.wait_for_timeout(800)
        j = pg.evaluate("window.__journal")
        ok(any(x.startswith("reset:orga@exemple.org|http://127.0.0.1:%d/index.html" % PORT) for x in j), "mot de passe oublié : lien demandé avec retour vers l'appli")
        ok("un e-mail vient d'être envoyé" in pg.inner_text("body"), "mot de passe oublié : confirmation neutre")
        c.close()
        nav.close()
    srv.shutdown()
    if ECHECS:
        print("\n%d échec(s)" % len(ECHECS)); sys.exit(1)
    print("\nParcours mot de passe : tout est en ordre.")

if __name__ == "__main__":
    main()
