"""« Ouvrir mon espace organisateur » : formulaire public et traitement dans Odyris (mode démonstration).

Usage : python -m http.server 8765 &  puis  python tests/verifier_demande_espace.py
"""
import os
import re
import sys
from playwright.sync_api import sync_playwright

BASE = "http://localhost:8765/"
CAPTURES = os.environ.get("CAPTURES")
echecs = []


def verifier(nom, ok, detail=""):
    print(("ok  " if ok else "KO  ") + nom + ("" if ok else f" ({detail})"))
    if not ok:
        echecs.append(nom)


def photo(page, nom):
    if CAPTURES:
        page.screenshot(path=f"{CAPTURES}/{nom}.png", full_page=True)


def debord(page):
    return page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")


def config_demo(route):   # jamais la vraie base pendant un test
    r = route.fetch()
    route.fulfill(response=r, body=re.sub(r"supabaseUrl:\s*'[^']*'", "supabaseUrl: '', demo: true", r.text()))


def contexte(nav, largeur, hauteur):
    ctx = nav.new_context(viewport={"width": largeur, "height": hauteur}, service_workers="block")
    ctx.route("**/js/config.js*", config_demo)
    ctx.route(re.compile(r"https://[^/]*supabase\.co/"), lambda r: r.abort())
    return ctx


with sync_playwright() as p:
    nav = p.chromium.launch()
    page = contexte(nav, 360, 740).new_page()
    erreurs = []
    page.on("pageerror", lambda e: erreurs.append(str(e)))
    page.goto(BASE + "#creer")
    page.wait_for_selector("[data-action=cre-demande]")
    if page.evaluate("window.ODC_DATA.creer().mode") != "demo":
        sys.exit("Mode démonstration absent : test arrêté.")
    verifier("plus de lien vers « Devenir partenaire »", page.locator("#vue a[href='#partenariat'], main a[href='#partenariat']").count() == 0)
    page.click("[data-action=cre-demande]")
    f = page.locator("form[data-form=cre-demande]")
    f.wait_for()
    verifier("pas de débordement à 360 px", debord(page) <= 0, debord(page))
    f.locator("[type=submit]").click()
    verifier("champs obligatoires", "obligatoires" in f.locator(".erreur").inner_text())
    f.locator("[name=nom]").fill("Aline <b>Mbarga</b>")
    f.locator("[name=organisation]").fill("École Sainte-Marie")
    f.locator("[name=type_evenement]").select_option("fete")
    f.locator("[name=email]").fill("aline")
    # Données reçues en retard : la page se redessine pendant la saisie, rien ne doit être perdu.
    f.evaluate("x => { x.dataset.vieux = '1'; window.dispatchEvent(new HashChangeEvent('hashchange')); }")
    page.wait_for_selector("form[data-form=cre-demande]:not([data-vieux])")
    page.wait_for_timeout(100)
    garde = f.evaluate("x => [x.nom.value, x.organisation.value, x.email.value, x.type_evenement.value, document.activeElement.name]")
    verifier("saisie gardée si la page se redessine", garde == ["Aline <b>Mbarga</b>", "École Sainte-Marie", "aline", "fete", "email"], garde)
    f.locator("[type=submit]").click()
    verifier("e-mail contrôlé", "e-mail" in f.locator(".erreur").inner_text())
    f.locator("[name=email]").fill("Aline@Exemple.be")
    photo(page, "1_formulaire")
    f.locator("[type=submit]").click()
    page.wait_for_selector("text=Demande envoyée")
    verifier("confirmation avec référence et adresse", "ESP-" in page.content() and "aline@exemple.be" in page.content())
    photo(page, "2_envoyee")

    for largeur in (1280, 360):
        o = contexte(nav, largeur, 800).new_page()
        o.on("pageerror", lambda e: erreurs.append(str(e)))
        o.goto(BASE + "odyris/index.html")
        o.evaluate("async () => { MODE = 'demo'; await entrerApp(); }")
        o.evaluate("ouvrirVue('demandes')")
        o.wait_for_selector("[data-dacc]")
        verifier(f"{largeur} : deux demandes à traiter", o.locator("[data-dacc]").count() == 2)
        o.locator("[data-dacc]").first.click()
        form = o.locator("[data-dform]")
        form.wait_for()
        verifier(f"{largeur} : adresse proposée", form.locator("[name=slug]").input_value() == "ecole-sainte-marie-cie", form.locator("[name=slug]").input_value())
        photo(o, f"3_odyris_{largeur}")
        form.locator("[name=slug]").fill("cmci-demo")
        form.locator("[type=submit]").click()
        o.wait_for_selector("text=déjà prise")
        verifier(f"{largeur} : adresse prise, saisie gardée", form.locator("[name=slug]").input_value() == "cmci-demo" and form.locator("[type=submit]").is_enabled())
        form.locator("[name=slug]").fill("sainte-marie")
        form.locator("[type=submit]").click()
        o.wait_for_selector("#demandes-lien input")
        verifier(f"{largeur} : lien à envoyer", "?invitation=" in o.locator("#demandes-lien input").input_value() and "aline@exemple.be" in o.locator("#demandes-lien").inner_text())
        o.wait_for_function("document.querySelectorAll('[data-dacc]').length === 1")
        photo(o, f"4_lien_{largeur}")
        verifier(f"{largeur} : pas de débordement du contenu", o.evaluate("(() => { const z = document.querySelector('#vue-demandes'); return z.scrollWidth - z.clientWidth; })()") <= 0)
        o.locator("[data-dref]").click()
        o.click("#d-yes")
        o.wait_for_selector("text=Aucune demande")
        o.select_option("#filtre-demandes", "refusee")
        o.wait_for_selector("#demandes-contenu >> text=Club des coureurs")
        verifier(f"{largeur} : refus classé", o.locator("[data-dref]").count() == 0)
    verifier("aucune erreur JavaScript", not erreurs, erreurs[:3])
    nav.close()

if echecs:
    sys.exit("Échecs : " + ", ".join(echecs))
print("Demande d'espace : tout est en ordre.")
