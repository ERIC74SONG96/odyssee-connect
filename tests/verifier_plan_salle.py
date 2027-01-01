"""Plan de salle (plan-salle.html) en mode démonstration : placement, enregistrement, conflit, arrivées, droits.

Usage : python -m http.server 8765 &  puis  python tests/verifier_plan_salle.py
"""
import json
import re
import sys
from playwright.sync_api import sync_playwright

URL = "http://localhost:8765/"
echecs = []


def verifier(nom, ok, detail=""):
    print(("ok  " if ok else "KO  ") + nom + ("" if ok else f" ({detail})"))
    if not ok:
        echecs.append(nom)


def config_demo(route):
    r = route.fetch(); route.fulfill(response=r, body=re.sub(r"supabaseUrl:\s*'[^']*'", "supabaseUrl: '', demo: true", r.text()))


BASE = "JSON.parse(localStorage.getItem('odc_demo_v1'))"

with sync_playwright() as p:
    nav = p.chromium.launch(); ctx = nav.new_context(viewport={"width": 1280, "height": 800}, service_workers="block"); erreurs = []
    ctx.route("**/js/config.js*", config_demo)

    def ouvrir(adresse):
        g = ctx.new_page(); g.on("pageerror", lambda e: erreurs.append(str(e))); g.goto(URL + adresse); g.wait_for_timeout(1200); return g

    g = ouvrir("")
    if g.evaluate("window.ODC_CONFIG.supabaseUrl") != "" or g.evaluate("window.ODC_DATA.creer().mode") != "demo":
        sys.exit("ÉCHEC : le test n'est pas en mode démonstration (il toucherait la vraie base).")
    g.evaluate("async () => { const d = window.ODC_DATA.creer(); await d.connexionEquipe('demo@exemple.be', 'odyssee2027'); }"); g.evaluate("() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1')); d.staff = false; localStorage.setItem('odc_demo_v1', JSON.stringify(d)); }")
    ev = g.evaluate(f"{BASE}.evenements.find(e => e.slug === 'cmci-nouvel-an-2027').id")
    g.close(); g = ouvrir("plan-salle.html#" + ev)
    verifier("sans connexion : page refusée", g.is_visible("#refus") and not g.is_visible("main"))
    # Trois inscriptions : une famille, un nom piégé, une annulée
    g.evaluate("""(ev) => { const d = JSON.parse(localStorage.getItem('odc_demo_v1')); d.staff = true; d.participations = d.participations.filter(x => x.evenement_id !== ev);
      const b = (ref, prenom, nom, n, x) => d.participations.push({ id: ref, reference: ref, evenement_id: ev, prenom, nom, telephone: '+32470112233', email: 'a@exemple.be', personnes: n, statut: 'inscrit', created_at: '2026-12-0' + (d.participations.length % 9 + 1) + 'T10:00:00Z', ...x });
      b('PAR-AAAA01', 'Awa', 'Test', 4, {}); b('PAR-AAAA02', '<img src=x onerror=window.PIEGE=1>', 'X', 1, {}); b('PAR-AAAA03', 'Parti', 'Annule', 2, { statut: 'annule' }); localStorage.setItem('odc_demo_v1', JSON.stringify(d)); }""", ev)
    g.close(); o = ouvrir("#event/cmci-nouvel-an-2027/organisateur"); lien = o.get_attribute("a[href^='plan-salle.html']", "href")
    verifier("lien dans l'espace organisateur", lien == "plan-salle.html#" + ev, lien); o.close()

    g = ouvrir(lien or "plan-salle.html#" + ev)
    plan = lambda: g.evaluate("(ev) => (JSON.parse(localStorage.getItem('odc_demo_plans')) || {})[ev] || null", ev)
    bilan = lambda: g.inner_text("#bilan").replace("\n", " ")
    verifier("inscrits chargés, annulés exclus", "5 invités" in bilan(), bilan())
    verifier("titre de l'événement", "Nouvel An" in g.inner_text("#ev-titre"))
    g.fill("#g-tables", "2"); g.fill("#g-chaises", "4"); g.click("#g-ajouter"); g.click("#m-invites"); g.click("#i-auto"); g.wait_for_timeout(1300)
    e = plan(); places = e["plan"]["places"]
    verifier("placement enregistré, famille ensemble", len(places) == 5 and len({v[0] for k, v in places.items() if k.startswith("PAR-AAAA01")}) == 1, e)
    brut = json.dumps(e)
    verifier("ni nom ni coordonnées dans le plan", not any(x in brut for x in ("Awa", "32470", "exemple.be", "img")))
    verifier("nom piégé affiché comme du texte", g.evaluate("window.PIEGE") is None and g.locator("#i-liste img").count() == 0)
    g.fill("#i-nom", "Sans Billet"); g.press("#i-nom", "Enter"); g.wait_for_timeout(1200)
    verifier("personne sans billet ajoutée", "6 invités" in bilan() and len(plan()["plan"]["ajouts"]) == 1)
    g.click("#d-non"); g.reload(); g.wait_for_timeout(1200)
    verifier("plan retrouvé après rechargement", "6 invités" in bilan() and "5 placés" in bilan(), bilan())

    # Arrivées : depuis le plan, puis depuis le scan
    g.click("#m-jour"); g.locator("[data-arr='PAR-AAAA01/0']").click(); g.wait_for_timeout(500)
    ar = lambda ref: g.evaluate(f"(r) => {BASE}.participations.find(x => x.reference === r).arrivee_le || null", ref)
    verifier("« Arrivé » fait entrer toute l'inscription", ar("PAR-AAAA01") and "4 sur 6" in g.inner_text("#j-titre"), g.inner_text("#j-titre"))
    g.locator("[data-arr='PAR-AAAA01/0']").click(); g.wait_for_timeout(300)
    verifier("annuler une arrivée demande deux touches", bool(ar("PAR-AAAA01")))
    autre = ouvrir("plan-salle.html#" + ev)
    autre.evaluate("(ev) => window.ODC_DATA.creer().orgMarquerEntree(ev, 'PAR-AAAA02', true)", ev)
    # la page garde sa propre copie de la base de démonstration : on la recharge pour lire l'entrée scannée
    g.reload(); g.wait_for_timeout(1200); g.click("#m-jour")
    verifier("entrée scannée visible", "5 sur 6" in g.inner_text("#j-titre"), g.inner_text("#j-titre"))

    # Conflit : un autre appareil a enregistré entre-temps
    v = plan()["version"]
    autre.close()
    c = ouvrir("plan-salle.html#" + ev); c.click("#m-salle"); c.locator("#barre >> text=Scène").click(); c.wait_for_timeout(1300); apres = plan()
    verifier("second appareil : version suivante", apres["version"] == v + 1, apres["version"]); c.close()
    g.click("#m-salle"); g.fill("#s-l", "20"); g.press("#s-l", "Tab"); g.wait_for_timeout(1500)
    fin = plan(); noms = [x.get("nom") for x in fin["plan"]["objets"].values()]
    verifier("conflit : les deux changements sont gardés", "Scène" in noms and fin["plan"]["salle"]["w"] == 2000 and len(fin["plan"]["places"]) == 5, fin)

    # Réponse perdue ou réseau coupé : la copie locale repart du point commun et rien ne disparaît
    PERDU = """([ev, avance]) => { const l = JSON.parse(localStorage.getItem('odc_demo_plans')), base = JSON.parse(JSON.stringify(l[ev].plan)), moi = JSON.parse(JSON.stringify(base));
      moi.objets.zz1 = { id: 'zz1', k: 'zone', nom: 'Buffet', x: 300, y: 300, w: 200, h: 90, o: 90 }; const v = l[ev].version;
      if (avance === 'recu') l[ev] = { version: v + 1, plan: moi };
      if (avance === 'autre') { const eux = JSON.parse(JSON.stringify(base)); eux.objets.zz2 = { id: 'zz2', k: 'zone', nom: 'Vestiaire', x: 600, y: 300, w: 200, h: 90, o: 91 }; l[ev] = { version: v + 1, plan: eux }; }
      localStorage.setItem('odc_demo_plans', JSON.stringify(l)); localStorage.setItem('odc_plan_salle_' + ev, JSON.stringify({ version: v, base, plan: moi })); }"""
    noms = lambda: [x.get("nom") for x in plan()["plan"]["objets"].values()]
    g.goto("about:blank"); g.goto(URL + "robots.txt"); g.evaluate(PERDU, [ev, "recu"]); v = plan()["version"]
    g.goto(URL + "plan-salle.html#" + ev); g.wait_for_timeout(2200)
    verifier("réponse perdue : plan intact, rien en double", noms().count("Buffet") == 1 and "Scène" in noms() and plan()["version"] == v and g.evaluate("(ev) => localStorage.getItem('odc_plan_salle_' + ev)", ev) is None, noms())
    g.goto(URL + "robots.txt"); g.evaluate("(ev) => { const l = JSON.parse(localStorage.getItem('odc_demo_plans')); delete l[ev].plan.objets.zz1; localStorage.setItem('odc_demo_plans', JSON.stringify(l)); }", ev); g.evaluate(PERDU, [ev, "autre"])
    g.goto(URL + "plan-salle.html#" + ev); g.wait_for_timeout(2200)
    verifier("retour du réseau après un autre appareil : tout est réuni", {"Buffet", "Vestiaire", "Scène"} <= set(noms()) and len(plan()["plan"]["places"]) == 5, noms())

    # Suppressions : chacun a supprimé un élément différent et vidé une chaise ; rien ne doit revenir, même après deux conflits de suite
    g.goto(URL + "robots.txt")
    g.evaluate("""(ev) => { const l = JSON.parse(localStorage.getItem('odc_demo_plans')), c = (x) => JSON.parse(JSON.stringify(x)), base = c(l[ev].plan), moi = c(base), eux = c(base), v = l[ev].version, sup = (p, n) => { for (const k in p.objets) if (p.objets[k].nom === n) delete p.objets[k]; };
      sup(moi, 'Buffet'); delete moi.places['PAR-AAAA02/0']; sup(eux, 'Vestiaire'); delete eux.places['PAR-AAAA01/3'];
      l[ev] = { version: v + 1, plan: eux }; localStorage.setItem('odc_demo_plans', JSON.stringify(l)); localStorage.setItem('odc_plan_salle_' + ev, JSON.stringify({ version: v, base, plan: moi })); }""", ev)
    g.goto(URL + "plan-salle.html#" + ev); g.wait_for_timeout(300)
    g.evaluate("""(ev) => { const l = JSON.parse(localStorage.getItem('odc_demo_plans')); l[ev].version++; l[ev].plan.salle.h = 1200; localStorage.setItem('odc_demo_plans', JSON.stringify(l)); }""", ev)   # second conflit avant l'envoi
    g.wait_for_timeout(3000); f = plan()["plan"]
    verifier("suppressions des deux côtés respectées, deux conflits de suite", "Buffet" not in noms() and "Vestiaire" not in noms() and "Scène" in noms() and f["salle"]["h"] == 1200
             and sorted(f["places"]) == ["PAR-AAAA01/0", "PAR-AAAA01/1", "PAR-AAAA01/2"] , [noms(), sorted(f["places"]), f["salle"]])

    # Placement libre : chaise à la main, dimensions, angle, chaise précise, groupe de personnes, modèles
    tab = lambda n: next(x for x in plan()["plan"]["objets"].values() if x.get("nom") == n)
    g.click("#m-salle"); tid = tab("Table 1")["id"]; g.locator(f"#sol g[data-table='{tid}']:not([data-chaise]) text").first.click()
    g.select_option("#o-f", "rect"); g.fill("#o-L", "300"); g.press("#o-L", "Tab"); g.fill("#o-a", "30"); g.press("#o-a", "Tab"); g.fill("#o-n", "6"); g.press("#o-n", "Tab"); g.wait_for_timeout(1200); t = tab("Table 1")
    verifier("dimensions et angle libres", t["L"] == 300 and t["a"] == 30 and t["n"] == 6, t)
    g.click("[data-sel=chaises]"); b = g.locator(f"#sol [data-table='{tid}'][data-chaise='5'] circle").first.bounding_box(); x, y = b["x"] + b["width"] / 2, b["y"] + b["height"] / 2
    g.mouse.move(x, y); g.mouse.down(); g.mouse.move(x + 40, y + 25, steps=8); g.mouse.up(); g.wait_for_timeout(1200); t2 = tab("Table 1"); b2 = g.locator(f"#sol [data-table='{tid}'][data-chaise='5'] circle").first.bounding_box()
    verifier("chaise posée à la main, table immobile", len(t2["pos"]) == 6 and (t2["x"], t2["y"]) == (t["x"], t["y"]) and abs(b2["x"] - b["x"] - 40) < 5 and abs(b2["y"] - b["y"] - 25) < 5, [t2, b, b2])
    ici = {k: v[1] for k, v in plan()["plan"]["places"].items() if v[0] == tid}
    if not ici:
        g.click("#m-invites"); g.click("#i-auto"); g.wait_for_timeout(1200); ici = {k: v[1] for k, v in plan()["plan"]["places"].items() if v[0] == tid}; g.click("#m-salle"); g.locator(f"#sol g[data-table='{tid}']:not([data-chaise]) text").first.click(); g.click("[data-sel=chaises]")
    s0 = min(ici.values()) if ici else 0
    g.locator(f"#sol [data-table='{tid}'][data-chaise='{s0}']").click(); g.click("[data-sel=sanschaise]"); g.wait_for_timeout(1200); la = {k: v[1] for k, v in plan()["plan"]["places"].items() if v[0] == tid}
    verifier("chaise précise enlevée, les autres gardent la leur", tab("Table 1")["n"] == 5 and la == {k: v - (v > s0) for k, v in ici.items() if v != s0}, [ici, la])
    g.click("[data-sel=ranger]"); g.wait_for_timeout(1100); verifier("remettre en ordre", "pos" not in tab("Table 1") and "L" not in tab("Table 1"))
    g.click("#m-invites"); g.click("#i-multi")
    for k in range(3):
        g.locator("#i-liste [data-inv]").nth(k).click()
    verifier("trois personnes choisies", "3 personnes choisies" in g.inner_text("#l-titre"), g.inner_text("#l-titre")); cib = g.locator("#l-tables [data-lot]").first.get_attribute("data-lot")
    avant = {k for k, v in plan()["plan"]["places"].items() if v[0] == cib}; g.locator("#l-tables [data-lot]").first.click(); g.wait_for_timeout(1200); apr = {k for k, v in plan()["plan"]["places"].items() if v[0] == cib}
    verifier("groupe placé en une fois", len(apr) >= 3 and len(apr) > len(avant), [avant, apr]); g.click("#l-fin")
    g.click("#m-salle"); g.fill("#s-l", "30"); g.press("#s-l", "Tab"); g.fill("#s-h", "25"); g.press("#s-h", "Tab")
    for m, n in (("theatre", 200), ("classe", 50), ("u", 24), ("tablee", 30), ("ronde", 80), ("rect", 60), ("haute", 40)):
        g.select_option("#mo-type", m); g.fill("#mo-places", str(n)); g.click("#mo-creer"); g.wait_for_timeout(1100); o = plan()["plan"]["objets"].values(); q = sum(x["n"] for x in o if x["k"] == "table")
        verifier(f"modèle {m} : {n} places, scène gardée", q >= n and q < n + 8 and "Scène" in noms() and all(x["k"] != "table" or 0 <= x["x"] <= 3000 and 0 <= x["y"] <= 2500 for x in o) and "dépasse" not in g.inner_text("#toast"), [q, g.inner_text("#toast")])
    g.click("#z-3d"); g.wait_for_timeout(200); g.click("#z-3d")
    g.select_option("#mo-type", "u"); g.fill("#mo-places", "200"); g.click("#mo-creer"); g.wait_for_timeout(1100)
    verifier("modèle en U : limite annoncée", "180 places" in g.inner_text("#toast") and g.input_value("#mo-places") == "180", g.inner_text("#toast"))
    exact = []
    for k in (2, 5, 178, 179):
        g.fill("#mo-places", str(k)); g.click("#mo-creer"); g.wait_for_timeout(1100); exact.append(sum(x["n"] for x in plan()["plan"]["objets"].values() if x["k"] == "table"))
    verifier("modèle en U : nombre exact de chaises", exact == [2, 5, 178, 179], exact)
    # Modèle posé sur des personnes déjà placées : elles sont rassises ; trop petit : le nombre est annoncé
    lieu = lambda: plan()["plan"]["places"]
    g.select_option("#mo-type", "rect"); g.fill("#mo-places", "16"); g.click("#mo-creer"); g.click("#m-invites"); g.click("#i-auto"); g.wait_for_timeout(1200); total = len(lieu())
    g.click("#m-salle"); g.select_option("#mo-type", "classe"); g.fill("#mo-places", "12"); g.click("#mo-creer"); g.wait_for_timeout(1200)
    verifier("modèle posé : personnes rassises", total == 6 and len(lieu()) == 6 and len({tuple(v) for v in lieu().values()}) == 6, lieu())
    g.fill("#mo-places", "2"); g.click("#mo-creer"); g.wait_for_timeout(1200)
    verifier("modèle trop petit : personnes à replacer annoncées", "4 personnes sans chaise" in g.inner_text("#toast") and len(lieu()) == 2, g.inner_text("#toast")); g.click("#annuler"); g.wait_for_timeout(1200)
    # Groupe vers une table trop petite : ceux qui ne tiennent pas gardent leur place
    g.select_option("#mo-type", "rect"); g.fill("#mo-places", "16"); g.click("#mo-creer"); g.locator("#barre >> text=Table haute").click(); g.fill("#o-n", "2"); g.press("#o-n", "Tab"); g.wait_for_timeout(1200)
    petite = next(x["id"] for x in plan()["plan"]["objets"].values() if x.get("f") == "haute"); av = lieu(); g.click("#m-invites"); g.click("#i-multi")
    for k in range(5):
        g.locator("#i-liste [data-inv]").nth(k).click()
    g.locator(f"#l-tables [data-lot='{petite}']").click(); g.wait_for_timeout(1200); ap = lieu()
    verifier("groupe trop grand : personne ne perd sa place", len(ap) == len(av) and sum(v[0] == petite for v in ap.values()) == 2 and sum(ap[k] == av[k] for k in av) == len(av) - 2 and "3 personnes choisies" in g.inner_text("#l-titre"), [av, ap]); g.click("#l-fin")
    # Même table modifiée sur deux appareils : déplacée ici, chaise posée à la main là-bas
    g.goto(URL + "robots.txt")
    tid = g.evaluate("""(ev) => { const l = JSON.parse(localStorage.getItem('odc_demo_plans')), c = (x) => JSON.parse(JSON.stringify(x)), base = c(l[ev].plan), v = l[ev].version, id = Object.keys(base.objets).find((k) => base.objets[k].f === 'haute'), moi = c(base), eux = c(base);
      moi.objets[id].x = 777; moi.objets[id].nom = 'Bar'; eux.objets[id].pos = [[90, 10], [-80, 20]]; eux.objets[id].L = 65;
      l[ev] = { version: v + 1, plan: eux }; localStorage.setItem('odc_demo_plans', JSON.stringify(l)); localStorage.setItem('odc_plan_salle_' + ev, JSON.stringify({ version: v, base, plan: moi })); return id; }""", ev)
    g.goto(URL + "plan-salle.html#" + ev); g.wait_for_timeout(2500); t = plan()["plan"]["objets"][tid]
    verifier("même table sur deux appareils : tout est gardé", t["x"] == 777 and t["nom"] == "Bar" and t.get("pos") == [[90, 10], [-80, 20]] and t.get("L") == 65, t)

    # Listes par table : glisser, changer l'ordre, échanger, enlever ; table en grand
    lieu = lambda: plan()["plan"]["places"]
    g.click("#m-salle"); g.select_option("#mo-type", "rect"); g.fill("#mo-places", "24"); g.click("#mo-creer"); g.click("#m-invites"); g.click("#i-vider"); g.wait_for_timeout(1200); g.click("#m-listes")
    ts = g.evaluate("[...document.querySelectorAll('#ls-tables .lt')].map(x => x.dataset.lt)"); ordre = lambda t: [k for k, v in sorted(lieu().items(), key=lambda x: x[1][1]) if v[0] == t]
    verifier("listes : trois tables par ligne", len(ts) == 3 and len({round(g.locator(f"#ls-tables [data-lt='{t}']").bounding_box()["y"]) for t in ts}) == 1 and not g.is_visible("#sol"), ts)

    def glisser(nom, cible, doigt=False):
        a, b = g.locator(nom).first.bounding_box(), g.locator(cible).first.bounding_box(); g.mouse.move(a["x"] + 20, a["y"] + a["height"] / 2); g.mouse.down(); g.mouse.move(b["x"] + 60, b["y"] + b["height"] / 2, steps=8); g.mouse.up(); g.wait_for_timeout(1000)
    nom = lambda k: f"#p-listes button[data-li='{k}']"; rg = lambda t, i: f"#ls-tables [data-lt='{t}'] [data-ls='{i}']"
    A = [f"PAR-AAAA01/{i}" for i in range(4)]
    for i in range(4):
        glisser(nom(A[i]), f"#ls-tables [data-lt='{ts[0]}'] .lt-tete")
    verifier("listes : noms glissés sur une table, un par un", ordre(ts[0]) == A, lieu())
    glisser(nom(A[3]), rg(ts[0], 0))
    verifier("listes : ordre changé, les autres se décalent", ordre(ts[0]) == [A[3], A[0], A[1], A[2]] and [lieu()[k][1] for k in ordre(ts[0])] == [0, 1, 2, 3], lieu())
    glisser(nom("PAR-AAAA02/0"), rg(ts[0], 1))
    verifier("listes : venu d'ailleurs, personne n'est perdu", ordre(ts[0]) == [A[3], "PAR-AAAA02/0", A[0], A[1], A[2]], lieu())
    glisser(nom(A[0]), rg(ts[1], 5)); verifier("listes : place libre précise", lieu()[A[0]] == [ts[1], 5], lieu())
    glisser(nom(A[1]), "#ls-hors-t"); verifier("listes : enlevé de sa table", A[1] not in lieu(), lieu())
    g.click(nom(A[1])); g.click(rg(ts[2], 2) + " button"); g.wait_for_timeout(1000); verifier("listes : toucher le nom puis la place", lieu().get(A[1]) == [ts[2], 2], lieu())
    g.click("#annuler"); g.wait_for_timeout(1000); verifier("listes : annuler", A[1] not in lieu(), lieu())
    # Table pleine : échange, jamais de perte
    g.click("#m-salle"); g.locator(f"#sol g[data-table='{ts[1]}']:not([data-chaise]) text").first.click(); g.fill("#o-n", "1"); g.press("#o-n", "Tab"); g.wait_for_timeout(1000); g.click("#m-listes"); av = lieu(); glisser(nom(A[2]), rg(ts[1], 0)); ap = lieu()
    verifier("listes : table pleine, échange", av[A[0]] == [ts[1], 0] and ap[A[2]] == av[A[0]] and ap[A[0]] == av[A[2]] and len(ap) == len(av), [av, ap])
    # Table en grand
    g.click("#m-invites"); g.locator(f"#sol g[data-table='{ts[0]}']:not([data-chaise]) text").first.click(); g.wait_for_timeout(200); n0 = len(ordre(ts[0]))
    verifier("table en grand au toucher", g.is_visible("#d-table") and f"{n0} personnes sur 8" in g.inner_text("#gt-titre") and "Awa" in g.inner_html("#gt-dessin") and g.evaluate("window.PIEGE") is None, g.inner_text("#gt-titre"))
    g.select_option("#gt-ajout", A[1]); g.wait_for_timeout(1000); verifier("table en grand : ajouter une personne", lieu().get(A[1], [0])[0] == ts[0], lieu())
    g.click(f"#gt-liste button[data-li='{A[1]}']"); g.select_option("#gt-vers", ts[2]); g.wait_for_timeout(1000); verifier("table en grand : envoyer à une autre table", lieu()[A[1]][0] == ts[2], lieu())
    g.click("#gt-suiv"); verifier("table en grand : table suivante", "1 personne sur 1" in g.inner_text("#gt-titre"), g.inner_text("#gt-titre")); g.keyboard.press("Escape"); verifier("table en grand : fermée", not g.is_visible("#d-table"))
    g.click("#m-listes")
    with g.expect_download() as t:
        g.click("#x-listes")
    verifier("PDF des listes", t.value.suggested_filename == "listes-par-table.pdf")

    # Autre salle, hors du grand plan
    g.click("#m-salle"); g.click("#z-tout"); av = lieu(); obj = lambda: plan()["plan"]["objets"]; W, H = plan()["plan"]["salle"]["w"], plan()["plan"]["salle"]["h"]; av_t = {k: (v["x"], v["y"]) for k, v in obj().items() if v["k"] == "table"}
    g.click("[data-el=salle]"); g.fill("#o-nom", "Terrasse"); g.press("#o-nom", "Tab"); g.fill("#g-tables", "2"); g.fill("#g-chaises", "4"); g.click("#g-ajouter"); g.click("[data-el='6']"); g.wait_for_timeout(1200)
    es = next(k for k in obj() if k.startswith("espace")); dans = lambda o, e: abs(o["x"] - e["x"]) <= e["w"] / 2 and abs(o["y"] - e["y"]) <= e["h"] / 2; hors = lambda e: e["x"] - e["w"] / 2 >= W or e["x"] + e["w"] / 2 <= 0 or e["y"] - e["h"] / 2 >= H or e["y"] + e["h"] / 2 <= 0
    neufs = [k for k in obj() if obj()[k]["k"] == "table" and k not in av_t]; issue = next(k for k, v in obj().items() if v.get("e"))
    verifier("autre salle : hors du grand plan, ajouts dedans", obj()[es]["nom"] == "Terrasse" and hors(obj()[es]) and len(neufs) == 2 and all(dans(obj()[k], obj()[es]) for k in neufs + [issue]), obj()[es])
    verifier("autre salle : rien ne bouge dans la grande", all((obj()[k]["x"], obj()[k]["y"]) == v for k, v in av_t.items()) and lieu() == av)

    def tirer(sel, dx, dy, coin=False):
        b = g.locator(sel).first.bounding_box(); x, y = (b["x"] + b["width"] / 2, b["y"] + b["height"] / 2) if coin else (b["x"] + 6, b["y"] + b["height"] - 6); g.mouse.move(x, y); g.mouse.down(); g.mouse.move(x + dx, y + dy, steps=8); g.mouse.up(); g.wait_for_timeout(1100)
    sol = f"#sol g[data-obj='{es}'] rect"; g.keyboard.press("Escape"); a0 = obj(); tirer(sol, -40, 60); a1 = obj(); d = (a1[es]["x"] - a0[es]["x"], a1[es]["y"] - a0[es]["y"])
    verifier("autre salle : glissée, son contenu la suit", d != (0, 0) and all((a1[k]["x"] - a0[k]["x"], a1[k]["y"] - a0[k]["y"]) == d for k in neufs + [issue]) and hors(a1[es]), [d, a1[es]])
    g.keyboard.press("Escape"); tirer(sol, -260, -40); a2 = obj(); verifier("autre salle : jamais sur la grande", hors(a2[es]) and all(dans(a2[k], a2[es]) for k in neufs + [issue]), a2[es])
    g.keyboard.press("Escape"); tirer(sol, 700, 300); g.keyboard.press("Escape"); tirer(sol, 700, 300); g.click("#z-tout"); f = obj()[es]; b, v = g.locator(sol).first.bounding_box(), g.locator("#defile").bounding_box()
    verifier("autre salle : jamais à plus de 10 m, « Tout voir » montre tout", f["x"] - f["w"] / 2 <= W + 1000 and f["y"] - f["h"] / 2 <= H + 1000 and b["x"] + b["width"] <= v["x"] + v["width"] and b["y"] + b["height"] <= v["y"] + v["height"], [f, b, v]); g.click("#annuler"); g.click("#annuler"); g.wait_for_timeout(1100); g.click("#z-tout")
    g.keyboard.press("Escape"); g.locator(sol).first.click(position={"x": 5, "y": 5}, force=True); tirer("#sol [data-coin]", -400, -400, True); a3 = obj()
    verifier("autre salle : rétrécie, contenu gardé dedans", a3[es]["w"] == 200 and a3[es]["h"] == 200 and all(dans(a3[k], a3[es]) for k in neufs), a3[es]); g.click("#annuler"); g.wait_for_timeout(1100)
    g.fill("#s-l", "60"); g.press("#s-l", "Tab"); g.wait_for_timeout(1100); a4 = obj(); W = 6000
    verifier("grande salle agrandie : l'autre salle s'écarte avec son contenu", hors(a4[es]) and all(dans(a4[k], a4[es]) for k in neufs), a4[es]); g.click("#annuler"); g.wait_for_timeout(1100); W = plan()["plan"]["salle"]["w"]
    g.click("#z-tout"); g.locator(f"#sol g[data-obj='{neufs[0]}']:not([data-chaise]) text").first.click(); g.keyboard.press("Escape"); r = g.locator("#sol > rect").first.bounding_box(); b = g.locator(f"#sol g[data-obj='{neufs[0]}']:not([data-chaise])").first.bounding_box(); x, y = b["x"] + b["width"] / 2, b["y"] + b["height"] / 2
    g.mouse.move(x, y); g.mouse.down(); g.mouse.move(r["x"] + r["width"] / 2, r["y"] + r["height"] / 2, steps=10); g.mouse.up(); g.wait_for_timeout(1100); t = obj()[neufs[0]]
    verifier("table passée d'une salle à l'autre", 0 <= t["x"] <= W and 0 <= t["y"] <= H and abs(t["x"] - W / 2) < 40, t); g.click("#annuler"); g.wait_for_timeout(1100)
    qui = next(iter(lieu())); g.click("#m-listes"); glisser(nom(qui), f"#ls-tables [data-lt='{neufs[0]}'] .lt-tete"); verifier("invité placé dans l'autre salle", lieu()[qui][0] == neufs[0], lieu())
    g.click("#m-salle"); g.wait_for_timeout(400); g.locator(sol).first.click(position={"x": 5, "y": 5}, force=True); g.select_option("#mo-type", "rect"); g.fill("#mo-places", "8"); g.click("#mo-creer"); g.wait_for_timeout(1100); a5 = obj(); la = [k for k, v in a5.items() if v["k"] == "table" and dans(v, a5[es])]
    verifier("modèle posé dans l'autre salle seulement", len(la) == 1 and all(k in a5 for k in av_t) and lieu()[qui][0] == la[0], [la, lieu()])
    g.click("#z-3d"); g.wait_for_timeout(300); verifier("autre salle en 3D", "Terrasse" in g.inner_html("#sol") and "NaN" not in g.inner_html("#sol")); g.click("#z-3d")
    g.reload(); g.wait_for_timeout(1500); verifier("autre salle retrouvée après rechargement", obj()[es] == a5[es] and g.locator(sol).count() > 0, obj().get(es))
    g.click("#m-export"); verifier("autre salle sur la feuille imprimée", "Terrasse" in g.inner_html("#sol")); g.click("#m-salle"); g.wait_for_timeout(400); g.locator(sol).first.click(position={"x": 5, "y": 5}, force=True); g.click("#selection [data-sel=suppr]"); g.wait_for_timeout(1100); a6 = obj()
    verifier("autre salle supprimée : ses tables et ses invités restent", es not in a6 and la[0] in a6 and 0 <= a6[la[0]]["x"] <= W and lieu()[qui][0] == la[0], a6.get(la[0]))

    # Plan abîmé ou piégé dans la base : nettoyé avant affichage
    g.evaluate("""(ev) => { const d = {}; d[ev] = { version: 50, plan: { salle: { w: '"><script>', h: null }, objets: { t1: { k: 'table', n: '9e9', x: '"/><image href=x onerror=window.PIEGE=1>', y: 5, f: 'zz', nom: '<b>T</b>' }, 'a"b': { k: 'zone' }, z: 5, m: { k: 'autre' } }, places: { 'PAR-AAAA01/0': ['t1', 0], 'PAR-AAAA01/1': ['t1', 0], 'X/0': ['t1', 1] }, ajouts: null, cats: 4 } }; localStorage.setItem('odc_demo_plans', JSON.stringify(d)); }""", ev)
    g.close(); g = ouvrir("plan-salle.html#" + ev)
    verifier("plan abîmé : nettoyé, sans erreur", "60 chaises sur 1 table" in bilan() and "1 placé" in bilan() and g.evaluate("window.PIEGE") is None and g.locator("#sol image, #sol b").count() == 0, bilan())
    with g.expect_download() as t:
        g.click("#m-export"); g.click("#x-pdf")
    verifier("PDF téléchargé", t.value.suggested_filename == "plan-de-salle.pdf")
    g.set_viewport_size({"width": 390, "height": 780})
    for m in ("salle", "invites", "listes", "jour", "export"):
        g.click("#m-" + m); g.wait_for_timeout(100)
        verifier(f"téléphone, {m} : pas de débordement", g.evaluate("document.documentElement.scrollWidth") <= 390)
    # Accueil : la table s'affiche au scan ; sans table, au hasard ou au choix. Le plan reste ouvert sur un autre appareil (g).
    g.goto(URL + "robots.txt")
    g.evaluate("""(ev) => { const d = JSON.parse(localStorage.getItem('odc_demo_v1')), T = (id, n, x) => ({ id, k: 'table', f: 'rect', n, x: 300, y: 300, o: +id.slice(1), nom: 'Table ' + id.slice(1), ...x });
      d.participations = d.participations.filter((x) => x.evenement_id !== ev); let i = 0; for (const [r, p, n] of [['PAR-SCAN01', 'Awa', 2], ['PAR-SCAN02', 'Bill', 1], ['PAR-SCAN03', 'Chloe', 3], ['PAR-SCAN04', 'Denis', 9]]) d.participations.push({ id: r, reference: r, evenement_id: ev, prenom: p, nom: 'Test', telephone: '+32470112233', email: 'a@exemple.be', personnes: n, statut: 'inscrit', created_at: '2026-12-0' + (++i) + 'T10:00:00Z' });
      localStorage.setItem('odc_demo_v1', JSON.stringify(d)); localStorage.setItem('odc_demo_plans', JSON.stringify({ [ev]: { version: 70, plan: { salle: { w: 1400, h: 900 }, objets: { t1: T('t1', 4), t2: T('t2', 4, { x: 700 }), t3: T('t3', 8, { x: 1100, vip: true }) }, places: { 'PAR-SCAN01/0': ['t1', 0], 'PAR-SCAN01/1': ['t1', 1] }, cats: {}, ajouts: {} } } })); }""", ev)
    # Une seule copie de la base par page : le plan voit ainsi l'inscription faite plus bas, comme avec le vrai serveur
    g.add_init_script("let v; Object.defineProperty(window, 'ODC_DATA', { get: () => v, set: (x) => { const c = x.creer; let u; v = { ...x, creer: () => u || (u = c()) }; } });")
    g.set_viewport_size({"width": 1280, "height": 800}); g.goto(URL + "plan-salle.html#" + ev); g.wait_for_timeout(1300)
    tel = ctx.new_page(); tel.on("pageerror", lambda e: erreurs.append(str(e))); tel.set_viewport_size({"width": 390, "height": 780}); tel.goto(URL + "#event/cmci-nouvel-an-2027/pointage"); tel.wait_for_timeout(1800)
    if tel.locator("form[data-form=connexion-pointage]").count():
        tel.fill("form[data-form=connexion-pointage] [name=email]", "equipe@exemple.cm"); tel.fill("form[data-form=connexion-pointage] [name=mdp]", "odyssee2027"); tel.click("form[data-form=connexion-pointage] button"); tel.wait_for_timeout(1500)

    def scanner(ref):
        tel.fill("form[data-form=pointage-manuel] [name=code]", ref); tel.fill("form[data-form=pointage-manuel] [name=tel4]", "2233"); tel.click("form[data-form=pointage-manuel] button[type=submit]"); tel.wait_for_timeout(1500); return tel.inner_text("#pt-res") + " | " + tel.inner_text("#pt-table")
    r = scanner("PAR-SCAN01"); verifier("scan : table et chaises affichées", "Entrée autorisée" in r and "Table 1" in r and "Chaises 1, 2" in r and tel.locator("#pt-table button").count() == 0, r)
    r = scanner("PAR-SCAN03"); verifier("scan : sans table, on propose", "3 personnes sur 3 sans table" in r and tel.locator("#pt-choix option").count() == 2, r)
    tel.click("[data-action=pt-hasard]"); tel.wait_for_timeout(1500); r = tel.inner_text("#pt-table"); verifier("scan : au hasard, groupe ensemble, jamais une table VIP", "Table 2" in r and "Chaises 1, 2, 3" in r, r)
    r = scanner("PAR-SCAN02"); tel.select_option("#pt-choix", "t3"); tel.click("[data-action=pt-choisir]"); tel.wait_for_timeout(1500); r = tel.inner_text("#pt-table"); verifier("scan : table choisie", "Table 3" in r and lieu()["PAR-SCAN02/0"] == ["t3", 0], [r, lieu()])
    r = scanner("PAR-SCAN04"); tel.click("[data-action=pt-hasard]"); tel.wait_for_timeout(1200); r = tel.inner_text("#pt-table"); verifier("scan : plus assez de places, rien n'est changé", "Il ne reste que" in r and len(lieu()) == 6, [r, len(lieu())])
    # Inscription faite après l'ouverture du plan, placée au scan ; le plan ouvert ailleurs modifie et enregistre aussitôt
    # (créée par la page du plan elle-même : en démonstration, chaque page garde sa copie de la base)
    ref5 = g.evaluate("(ev) => window.ODC_DATA.creer().creerBillet({ evenement_id: ev, prenom: 'Eva', nom: 'Sur place', telephone: '+32470112233', email: 'eva@exemple.be', personnes: 1, consentement: true }).then((b) => b.reference)", ev)
    tel.reload(); tel.wait_for_timeout(1800); r = scanner(ref5); tel.click("[data-action=pt-hasard-auto]"); tel.wait_for_timeout(1300); r = tel.inner_text("#pt-table"); verifier("scan : au hasard sans demander", "Table" in r and ref5 + "/0" in lieu() and tel.evaluate("localStorage.getItem('odc_pt_hasard')") == "true", [r, lieu()])
    g.click("#m-salle"); g.locator("[data-el='0']").click(); g.wait_for_timeout(2500)
    verifier("table donnée au scan gardée par le plan ouvert ailleurs", ref5 + "/0" in lieu() and len(lieu()) == 7 and "Scène" in noms(), [lieu(), noms()])
    verifier("scan sur téléphone : pas de débordement", tel.evaluate("document.documentElement.scrollWidth") <= 390)
    # Réponses dans le désordre : l'ancien scan, plus lent, ne remplace ni le résultat ni la table du plus récent
    tel.evaluate("localStorage.removeItem('odc_pt_hasard')")
    tel.add_init_script("let v; Object.defineProperty(window, 'ODC_DATA', { get: () => v, set: (x) => { const c = x.creer; v = { ...x, creer: () => { const d = c(), p = d.pointerBillet, s = d.planSalle; d.pointerBillet = async (k, ...a) => { const r = await p(k, ...a); if (k === 'PAR-SCAN01') await new Promise((o) => setTimeout(o, 2500)); return r; }; const m = d.pointageResume; d.pointageResume = (...a) => (window.FIGE ? new Promise(() => {}) : m(...a)); d.planSalle = async (...a) => { if (window.LENT) await new Promise((o) => setTimeout(o, 3000)); return s(...a); }; return d; } }; } });")
    tel.reload(); tel.wait_for_timeout(1800); f = "form[data-form=pointage-manuel]"
    for ref in ("PAR-SCAN01", "PAR-SCAN03"):
        tel.fill(f + " [name=code]", ref); tel.fill(f + " [name=tel4]", "2233"); tel.eval_on_selector(f, "(x) => { x.classList.remove('charge'); x.querySelector('button').disabled = false; x.requestSubmit(); }"); tel.wait_for_timeout(300)   # comme deux scans à la caméra
    tel.wait_for_timeout(3500); r = tel.inner_text("#pt-res") + " | " + tel.inner_text("#pt-table"); verifier("scan : une réponse tardive ne remplace pas la suivante", "PAR-SCAN03" in r and "Table 2" in r and "Table 1" not in r, r)
    # Plan lent : le résultat du billet n'attend pas ; la caméra ne repart pas pendant la recherche ni pendant un choix
    tel.evaluate("window.LENT = true"); tel.fill(f + " [name=code]", "PAR-SCAN04"); tel.fill(f + " [name=tel4]", "2233"); tel.click(f + " button[type=submit]"); tel.wait_for_timeout(900)
    verifier("scan : l'entrée s'affiche avant la table", "PAR-SCAN04" in tel.inner_text("#pt-res") and "Recherche" in tel.inner_text("#pt-table"), tel.inner_text("#pt-table")); tel.wait_for_timeout(1800); cam = tel.locator("#scan-zone [data-action=scan-pt]").count(); tel.wait_for_timeout(3500)
    verifier("scan : la caméra attend le choix de la table", cam == 1 and tel.locator("#scan-zone [data-action=scan-pt]").count() == 1 and tel.locator("[data-action=pt-hasard]").count() == 1, [cam, tel.inner_text("#scan-zone")])
    # Compteurs qui ne répondent jamais : la table s'affiche et la caméra repart quand même
    tel.evaluate("window.LENT = false; window.FIGE = true"); tel.fill(f + " [name=code]", "PAR-SCAN03"); tel.fill(f + " [name=tel4]", "2233"); tel.click(f + " button[type=submit]"); tel.wait_for_timeout(1500); r = tel.inner_text("#pt-table"); tel.wait_for_timeout(3000)
    verifier("scan : compteurs bloqués, table affichée et caméra relancée", "Table 2" in r and tel.locator("#scan-zone [data-action=scan-pt]").count() == 0, [r, tel.inner_text("#scan-zone")])
    tel.close()
    # Deux téléphones placent en même temps : aucune chaise en double, aucune place perdue
    r = g.evaluate("""async (ev) => { const l = JSON.parse(localStorage.getItem('odc_demo_plans')); l[ev].plan.places = {}; l[ev].plan.objets = {}; for (let i = 1; i < 6; i++) l[ev].plan.objets['t' + i] = { id: 't' + i, k: 'table', f: 'rect', n: 4, x: 300 * i, y: 300, o: i, nom: 'Table ' + i }; localStorage.setItem('odc_demo_plans', JSON.stringify(l));
      await new Promise((ok, non) => { const s = document.createElement('script'); s.src = 'js/placement.js'; s.onload = ok; s.onerror = non; document.head.append(s); }); const D = window.ODC_DATA.creer(), P = window.ODC_PLACEMENT;
      await Promise.all([['A', 3], ['B', 2], ['C', 3], ['E', 2]].map(([k, n]) => P.placer(D, ev, 'PAR-' + k, n, ''))); return JSON.parse(localStorage.getItem('odc_demo_plans'))[ev].plan.places; }""", ev)
    verifier("placements en même temps : ni doublon ni perte", len(r) == 10 and len({tuple(v) for v in r.values()}) == 10, r)
    verifier("aucune erreur JavaScript", not erreurs, erreurs[:2])
    nav.close()

if echecs:
    sys.exit("ÉCHECS : " + " ; ".join(echecs))
