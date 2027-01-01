"""Ajouter un invité depuis l'espace organisateur (063), en mode démonstration seulement.
Lancer : python -m http.server 8765, puis python tests/verifier_invite.py"""
import json, re, sys
from playwright.sync_api import sync_playwright
URL = "http://localhost:8765/"
echecs = []
def verifier(nom, ok, detail=""):
    print(("ok  " if ok else "KO  ") + nom + ("" if ok else f" ({str(detail)[:600]})"))
    if not ok: echecs.append(nom)
def config(route):
    r = route.fetch(); route.fulfill(response=r, body=re.sub(r"supabaseUrl:\s*'[^']*'", "supabaseUrl: '', demo: true", r.text()))
with sync_playwright() as p:
    nav = p.chromium.launch(); ctx = nav.new_context(viewport={"width": 390, "height": 800}, service_workers="block", timezone_id="Europe/Brussels"); ctx.route("**/js/config.js*", config)
    g = ctx.new_page(); erreurs = []; g.on("pageerror", lambda e: erreurs.append(str(e)))
    g.goto(URL); g.wait_for_timeout(900)
    if g.evaluate("window.ODC_DATA.creer().mode") != "demo": sys.exit("Refusé : ce test ne tourne qu'en mode démonstration.")
    g.evaluate("async () => { await window.ODC_DATA.creer().connexionEquipe('demo@exemple.be', 'odyssee2027'); }")
    # Événement terminé hier, une arrivée à 20 h 40
    ev = g.evaluate("""() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1')), e = d.evenements.find((x) => x.slug === 'cmci-nouvel-an-2027'), h = new Date(Date.now() - 864e5); e.date_debut = e.date_fin = h.toLocaleDateString('sv'); h.setHours(20, 40, 0, 0);
      d.participations = d.participations.filter((x) => x.evenement_id !== e.id); d.participations.push({ id: 'P1', reference: 'PAR-AAAA01', evenement_id: e.id, prenom: 'Awa', nom: 'Test', telephone: '+32470112233', email: 'a@exemple.be', personnes: 2, statut: 'present', arrivee_le: h.toISOString(), created_at: '2026-12-01T10:00:00Z' });
      localStorage.setItem('odc_demo_v1', JSON.stringify(d)); return e.id; }""")
    liste = lambda: g.evaluate("(ev) => JSON.parse(localStorage.getItem('odc_demo_v1')).participations.filter((x) => x.evenement_id === ev)", ev)
    g.goto(URL + "#event/cmci-nouvel-an-2027/organisateur"); g.reload(); g.wait_for_timeout(2000); g.locator("button:has-text('Inscrits'), a:has-text('Inscrits')").first.click(); g.wait_for_timeout(900)
    f = "form[data-form=org-invite] "
    g.click("[data-action=org-invite-ouvrir]"); g.wait_for_timeout(200)
    verifier("événement passé : présence et heure proposées", g.is_checked(f + "[name=present]") and g.input_value(f + "[name=arrivee]").endswith("20:40"), g.input_value(f + "[name=arrivee]"))
    g.click(f + "button[type=submit]"); g.wait_for_timeout(500); verifier("sans prénom : refusé", len(liste()) == 1 and g.inner_text(f + ".erreur") != "", g.inner_text(f + ".erreur"))
    g.fill(f + "[name=prenom]", "<img src=x onerror=window.PIEGE=1>"); g.uncheck(f + "[name=present]"); verifier("saisie gardée si l'écran se redessine", g.input_value(f + "[name=prenom]").startswith("<img")); g.check(f + "[name=present]")
    g.fill(f + "[name=telephone]", "12"); g.click(f + "button[type=submit]"); g.wait_for_timeout(600); verifier("téléphone faux : refusé, saisie gardée", len(liste()) == 1 and "téléphone" in g.inner_text(f + ".erreur").lower() and g.input_value(f + "[name=prenom]") != "", g.inner_text(f + ".erreur"))
    g.fill(f + "[name=telephone]", ""); g.screenshot(path="/tmp/invite1.png", full_page=True); g.click(f + "button[type=submit]"); g.wait_for_timeout(1800); l = liste(); n = l[-1]
    verifier("prénom seul : ajouté et présent à l'heure choisie", len(l) == 2 and n["nom"] == "" and n["telephone"] == "" and n["arrivee_le"][:16] == l[0]["arrivee_le"][:16] and not n.get("consentement_le"), n)
    carte = g.locator(".org-inscrit", has_text="ajouté par l'équipe"); verifier("carte lisible, sans injection", carte.count() == 1 and "Ni téléphone ni e-mail" in carte.inner_text() and "<img" in carte.inner_text() and g.evaluate("window.PIEGE") is None, carte.inner_text())
    verifier("inscription personnelle : pas de « Compléter »", g.locator(".org-inscrit", has_text="PAR-AAAA01").locator("[data-action=org-invite-completer]").count() == 0)
    g.click("[data-action=org-invite-completer]"); g.fill(f + "[name=prenom]", "Paul"); g.fill(f + "[name=nom]", "Exemple"); g.fill(f + "[name=email]", "Paul@Exemple.be"); g.fill(f + "[name=personnes]", "2"); g.click(f + "button[type=submit]"); g.wait_for_timeout(1800); n = liste()[-1]
    verifier("informations complétées, présence gardée", (n["prenom"], n["nom"], n["email"], n["personnes"]) == ("Paul", "Exemple", "paul@exemple.be", 2) and n["arrivee_le"], n)
    g.screenshot(path="/tmp/invite2.png", full_page=True); verifier("téléphone : pas de débordement", g.evaluate("document.documentElement.scrollWidth <= 390 && [...document.querySelectorAll('.org-inscrit')].every((c) => [...c.querySelectorAll('*')].every((x) => x.getBoundingClientRect().right <= c.getBoundingClientRect().right + 1))"))
    g.goto(URL + "plan-salle.html#" + ev); g.wait_for_timeout(1500); g.click("#m-invites"); verifier("visible dans le plan de salle", "Paul Exemple" in g.inner_text("#i-liste"), g.inner_text("#i-liste"))
    verifier("aucune erreur JavaScript", not erreurs, erreurs[:2]); nav.close()
if echecs: sys.exit("ÉCHECS : " + " ; ".join(echecs))
print("Tout est bon.")
