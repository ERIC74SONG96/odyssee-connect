#!/usr/bin/env python3
"""Aperçus de partage par événement (revue 1, n°100), sans PHP.

L'hébergement LWS de inscription.odyssee-env.com n'exécute pas PHP (partage.php
répond 403). Ce script, lancé par le dépôt (GitHub Actions), lit la liste publique
evenements_publics() avec la clé publique de js/config.js et écrit pour chaque
événement une petite page site/e/<slug>.html : balises Open Graph (titre, date,
lieu, affiche) lues par WhatsApp, Facebook et X, puis renvoi immédiat vers
/#event/<slug>. Le .htaccess sert /e/<slug> à partir de ce fichier.

Ne fait jamais échouer le dépôt : en cas de souci, aucune page n'est écrite et
/e/<slug> renvoie simplement vers l'événement.
"""
import html
import json
import re
import sys
import urllib.request
from pathlib import Path

HOTE = "https://inscription.odyssee-env.com"
MOIS = ["", "janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
        "septembre", "octobre", "novembre", "décembre"]
RX_SLUG = re.compile(r"^[a-z0-9][a-z0-9-]{0,79}$")


def court(t, n):
    t = re.sub(r"\s+", " ", str(t or "")).strip()
    return t if len(t) <= n else t[: n - 1].rstrip() + "…"


def reglages(racine):
    c = (racine / "js" / "config.js").read_text(encoding="utf-8")
    u = re.search(r"supabaseUrl:\s*'(https://[a-z0-9]+\.supabase\.co)'", c)
    k = re.search(r"supabaseAnonKey:\s*'(sb_publishable_[A-Za-z0-9_-]+)'", c)
    return (u.group(1), k.group(1)) if u and k else (None, None)


def page(ev, base):
    slug = ev["slug"]
    titre = court(ev.get("titre") or "Événement", 90)
    quand = str(ev.get("date_texte") or "")
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})", str(ev.get("date_debut") or ""))
    if not quand and m:
        quand = f"{int(m.group(3))} {MOIS[int(m.group(2))]} {m.group(1)}"
        hm = re.match(r"^(\d{1,2}):(\d{2})", str(ev.get("heure_debut") or ""))
        if hm:
            quand += f" à {int(hm.group(1))} h" + (f" {hm.group(2)}" if hm.group(2) != "00" else "")
    lieu = str(ev.get("lieu") or "")
    ville = str(ev.get("ville") or "")
    if ville and ville.lower() not in lieu.lower():
        lieu = ", ".join(x for x in (lieu, ville) if x)
    desc = court(" · ".join(x for x in (quand, lieu, court(ev.get("resume"), 160)) if x), 200) \
        or "Inscription et billet QR sur Odyssée Event-Connect."
    image = HOTE + "/images/partage-monde.jpg"
    img = str(ev.get("image") or "")
    if ".." not in img:
        if re.match(r"^images/[A-Za-z0-9/_.%-]+$", img):
            image = HOTE + "/" + img
        elif re.match("^" + re.escape(HOTE) + r"/images/[A-Za-z0-9/_.%-]+$", img):
            image = img
        elif base and re.match("^" + re.escape(base) + r"/storage/v1/object/public/[A-Za-z0-9/_.%-]+$", img):
            image = img
    appli = f"{HOTE}/#event/{slug}"
    h = lambda s: html.escape(s, quote=True)
    return f"""<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>{h(titre)} · Odyssée Event-Connect</title>
<meta name="description" content="{h(desc)}">
<link rel="canonical" href="{h(appli)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Odyssée Event-Connect">
<meta property="og:locale" content="fr_FR">
<meta property="og:title" content="{h(titre)}">
<meta property="og:description" content="{h(desc)}">
<meta property="og:url" content="{h(HOTE + '/e/' + slug)}">
<meta property="og:image" content="{h(image)}">
<meta property="og:image:alt" content="{h(titre)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{h(titre)}">
<meta name="twitter:description" content="{h(desc)}">
<meta name="twitter:image" content="{h(image)}">
<meta http-equiv="refresh" content="0;url={h(appli)}">
<link rel="icon" href="/icons/icon-192.png">
<style>body{{font-family:system-ui,sans-serif;margin:0;display:grid;place-items:center;min-height:100vh;background:#f4f6f3;color:#13241a;text-align:center}}a{{color:#0b5a2e;font-weight:600}}</style>
</head>
<body>
<main>
<p><b>{h(titre)}</b>{'<br>' + h(quand) if quand else ''}</p>
<p><a href="{h(appli)}">Ouvrir l'événement dans Odyssée Event-Connect</a></p>
</main>
</body>
</html>
"""


def signaler_ok():
    """Indique au workflow que la liste a bien été lue (sinon le dépôt planifié n'est pas envoyé)."""
    import os
    sortie = os.environ.get("GITHUB_OUTPUT")
    if sortie:
        with open(sortie, "a", encoding="utf-8") as f:
            f.write("apercus=ok\n")


def main():
    racine = Path(__file__).resolve().parent.parent
    sortie = Path(sys.argv[1]) if len(sys.argv) > 1 else racine / "site"
    try:
        base, cle = reglages(racine)
        if not base:
            print("aperçus : réglages introuvables, rien à faire"); return
        req = urllib.request.Request(base + "/rest/v1/rpc/evenements_publics", data=b"{}", method="POST",
                                     headers={"apikey": cle, "Authorization": "Bearer " + cle,
                                              "Content-Type": "application/json", "Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=20) as r:
            liste = json.loads(r.read().decode("utf-8"))
        if not isinstance(liste, list):
            print("aperçus : réponse inattendue"); return
        # Tout le lot est préparé en mémoire, puis écrit d'un coup dans site/e/ (le dépôt FTP ne part qu'après).
        pages = {ev["slug"]: page(ev, base) for ev in liste
                 if isinstance(ev, dict) and RX_SLUG.match(str(ev.get("slug") or ""))}
        # Liens courts (migration 056) : même page sous /e/<raccourci> ; un nom d'événement
        # (slug) garde toujours la priorité en cas d'égalité.
        for ev in liste:
            r = str((ev or {}).get("raccourci") or "") if isinstance(ev, dict) else ""
            if re.match(r"^[a-z0-9]{3,20}$", r) and r not in pages and RX_SLUG.match(str(ev.get("slug") or "")):
                pages[r] = page(ev, base)
        dossier = sortie / "e"; dossier.mkdir(parents=True, exist_ok=True)
        for slug, contenu in pages.items():
            (dossier / f"{slug}.html").write_text(contenu, encoding="utf-8")
        print(f"aperçus : {len(pages)} page(s) écrite(s)")
        signaler_ok()
    except Exception as x:  # le dépôt continue sans aperçus
        print(f"aperçus : ignorés ({type(x).__name__}: {x})")


if __name__ == "__main__":
    main()
