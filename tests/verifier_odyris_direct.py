"""Odyris · « Accueil en direct » garde l'écran allumé (mode démonstration, sans serveur).

Usage : python -m http.server 8765 &  puis  python tests/verifier_odyris_direct.py
Le verrou d'écran du navigateur est remplacé par un faux, pour compter les demandes et les libérations.
"""
import sys
from playwright.sync_api import sync_playwright

URL = "http://localhost:8765/odyris/index.html"
FAUX = """
window.T = { demandes: 0, actifs: 0, refuser: false, attente: 0, cache: false };
Object.defineProperty(document, 'hidden', { get: () => T.cache, configurable: true });
Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => {
  T.demandes++;
  if (T.attente) await new Promise(r => setTimeout(r, T.attente));
  if (T.refuser) throw new DOMException('refus', 'NotAllowedError');
  const v = new EventTarget(); v.released = false; T.actifs++;
  v.release = async () => { if (!v.released) { v.released = true; T.actifs--; v.dispatchEvent(new Event('release')); } };
  T.dernier = v; return v;
} } });
window.masquer = (oui) => { T.cache = oui; if (oui && T.dernier) T.dernier.release(); document.dispatchEvent(new Event('visibilitychange')); };
"""
SANS = "Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: undefined });"
echecs = []


def verifier(nom, ok, detail=""):
    print(("ok  " if ok else "KO  ") + nom + ("" if ok else f" ({detail})"))
    if not ok:
        echecs.append(nom)


def ouvrir(nav, script):
    page = nav.new_page(); erreurs = []
    page.on("pageerror", lambda e: erreurs.append(str(e)))
    page.add_init_script(script)
    page.goto(URL); page.wait_for_timeout(500)
    page.evaluate("async () => { MODE = 'demo'; await entrerCommeOrganisation(); }")
    return page, erreurs


def direct(page):
    page.evaluate("ouvrirVue('odirect')"); page.wait_for_timeout(400)


with sync_playwright() as p:
    nav = p.chromium.launch()
    page, erreurs = ouvrir(nav, FAUX)
    actifs = lambda: page.evaluate("T.actifs")
    note = lambda: page.inner_text("#odirect-veille")
    verifier("tableau de bord : aucune demande", page.evaluate("T.demandes") == 0)
    direct(page)
    verifier("accueil en direct : écran gardé allumé", actifs() == 1 and "gardé allumé" in note(), note())
    page.evaluate("masquer(true)"); page.wait_for_timeout(100)
    verifier("page masquée : verrou rendu", actifs() == 0)
    page.evaluate("masquer(false)"); page.wait_for_timeout(100)
    verifier("retour sur la page : écran de nouveau gardé allumé", actifs() == 1 and "gardé allumé" in note(), note())
    page.evaluate("ouvrirVue('obord')"); page.wait_for_timeout(100)
    verifier("autre page d'Odyris : veille normale", actifs() == 0)
    page.evaluate("masquer(true); masquer(false); document.body.click()"); page.wait_for_timeout(100)
    verifier("autre page : le verrou n'est pas redemandé", actifs() == 0)
    page.evaluate("T.attente = 300; ouvrirVue('odirect'); ouvrirVue('obord')"); page.wait_for_timeout(600)
    verifier("page quittée pendant la demande : verrou rendu", actifs() == 0)
    page.evaluate("T.attente = 0; T.refuser = true"); direct(page)
    verifier("refus du navigateur : conseil affiché, suivi actif", actifs() == 0 and "Jamais" in note()
             and "En direct" in page.inner_text("#odirect-etat"), note())
    page.evaluate("T.refuser = false; document.body.click()"); page.wait_for_timeout(100)
    verifier("après un refus : nouvel essai au toucher", actifs() == 1 and "gardé allumé" in note(), note())
    verifier("aucune erreur JavaScript", not erreurs, erreurs[:1])
    page, erreurs = ouvrir(nav, SANS); direct(page)
    verifier("navigateur ancien : conseil affiché, suivi actif", "Jamais" in page.inner_text("#odirect-veille")
             and "En direct" in page.inner_text("#odirect-etat") and not erreurs, erreurs[:1])
    nav.close()

if echecs:
    sys.exit("ÉCHECS : " + " ; ".join(echecs))
