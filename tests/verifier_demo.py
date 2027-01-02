"""Vérifie que l'appli s'affiche sans erreur JavaScript, en mode démonstration.

Lancer depuis la racine du dépôt :
    python3 -m http.server 8765 &
    python3 tests/verifier_demo.py
"""
import re
import sys
from playwright.sync_api import sync_playwright

URL = "http://localhost:8765/index.html"
ECRANS = ["accueil", "services", "course", "inscription", "parcours", "resultats", "evenements",
          "actions", "impact", "communaute", "carte", "fil", "boutique",
          "formations", "profil", "inscriptions", "benevoles", "actualites", "admin", "event/demo-journees-innovation", "event/demo-journees-innovation/organisateur", "event/cmci-nouvel-an-2027/organisateur"]


def email_si_vide(formulaire):
    """Inscriptions (049) : l'e-mail est obligatoire ; on le remplit s'il est vide."""
    champ = formulaire.locator("[name=email]")
    if champ.count() and not champ.first.input_value():
        champ.first.fill("test@exemple.be")

def noel_futur(pg):
    """La soirée de démonstration du 24/12/2026 est passée : on la met dans 10 jours pour pouvoir s'y inscrire."""
    pg.wait_for_timeout(600)
    pg.evaluate("""(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1') || 'null'); if (!d || !d.evenements) return;
      const e = d.evenements.find((x) => x.slug === 'soiree-noel-amis-2026');
      if (e) { const f = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10); e.date_debut = f; e.date_fin = f; }
      localStorage.setItem('odc_demo_v1', JSON.stringify(d)); })()""")
    pg.reload(); pg.wait_for_timeout(1200)

def main():
    echecs = []
    with sync_playwright() as p:
        nav = p.chromium.launch()
        # Service worker bloqué : chaque fichier vient du réseau (donc de l'interception
        # ci-dessous), jamais d'un cache, et le test reste reproductible.
        contexte = nav.new_context(viewport={"width": 390, "height": 844}, service_workers="block")
        page = contexte.new_page()
        # Le test tourne toujours en mode démonstration, même quand js/config.js
        # pointe vers la vraie base : on sert une copie de config.js sans adresse Supabase.
        def config_demo(route):
            texte = route.fetch().text()
            texte = re.sub(r"supabaseUrl:\s*'[^']*'", "supabaseUrl: '', demo: true", texte)
            route.fulfill(body=texte, content_type="application/javascript")
        page.route("**/js/config.js*", config_demo)
        erreurs = []
        page.on("pageerror", lambda e: erreurs.append(str(e)))
        page.goto(URL + "#accueil")
        page.wait_for_timeout(1000)
        if page.evaluate("window.ODC_CONFIG.supabaseUrl") != "" or page.evaluate("window.ODC_DATA.creer().mode") != "demo":
            print("ÉCHEC : le test n'est pas en mode démonstration (il toucherait la vraie base).")
            sys.exit(1)
        print("ok  mode démonstration (config.js servie sans adresse Supabase, service worker bloqué)")
        for ecran in ECRANS:
            erreurs.clear()
            page.goto(f"{URL}#{ecran}")
            page.wait_for_timeout(500)
            texte = page.inner_text("body")
            if erreurs:
                echecs.append(f"#{ecran} : erreur JavaScript : {erreurs[0]}")
            elif len(texte.strip()) < 40:
                echecs.append(f"#{ecran} : écran vide")
            else:
                print(f"ok  #{ecran}")
        # Les trois épreuves et leurs tracés
        page.goto(URL + "#parcours"); page.wait_for_timeout(500)
        for km in ("3", "5", "10"):
            page.click(f'button[data-action="distance"][data-id="{km}"]')
            page.wait_for_timeout(300)
            if not page.locator(".trace-reel svg").count():
                echecs.append(f"parcours {km} km : tracé absent")
            else:
                print(f"ok  tracé {km} km")
        # Inscription d'un participant mineur : e-mail et accord parental obligatoires
        page.goto(URL + "#inscription"); page.wait_for_timeout(600)
        page.fill('input[name="nom"]', "Test"); page.fill('input[name="prenom"]', "Mineur")
        page.fill('input[name="date_naissance"]', "2012-03-15")
        page.check('input[name="sexe"][value="F"]')
        page.fill('input[name="telephone"]', "+237699000011")
        page.fill('input[name="urgence_nom"]', "Parent"); page.fill('input[name="urgence_tel"]', "+237699000012")
        page.click('form[data-form="ins1"] button[type="submit"]'); page.wait_for_timeout(400)
        if not page.inner_text('form[data-form="ins1"] .erreur').strip() or not page.locator('input[name="email"]:focus').count():
            echecs.append("inscription : l'e-mail n'est pas obligatoire")
        page.fill('input[name="email"]', "test@exemple.cm")
        page.click('form[data-form="ins1"] button[type="submit"]'); page.wait_for_timeout(600)
        if not page.locator('input[name="consentement_parental"]').count():
            echecs.append("inscription : accord parental absent pour un mineur")
        else:
            page.click('[data-action="taille-ins"][data-t="M"]')
            page.check('input[name="reglement"]'); page.check('input[name="consentement"]'); page.check('input[name="consentement_parental"]')
            page.click('form[data-form="inscription"] button[type="submit"]'); page.wait_for_timeout(1200)
            if "paiement" not in page.url:
                echecs.append("inscription d'un mineur : échec — " + page.inner_text('form[data-form="inscription"] .erreur'))
            else:
                ins = page.evaluate("JSON.parse(localStorage.getItem('odc_demo_v1')).inscriptions.slice(-1)[0]")
                if not ins.get("consentement_parental") or not ins.get("consentement_at") or ins.get("ville") is not None:
                    echecs.append("inscription d'un mineur : accord parental, horodatage ou ville mal enregistrés")
                else:
                    print("ok  inscription d'un mineur avec accord parental")
                # Écran de paiement : seuls les opérateurs dont le numéro est connu sont proposés
                ops = page.eval_on_selector_all('button.op-choix', 'bs => bs.map(b => b.dataset.op)')
                cfg = page.evaluate("({mtn: ODC_CONFIG.mobileMoney.mtn.numero, orange: ODC_CONFIG.mobileMoney.orange.numero})")
                attendus = [k for k in ("mtn", "orange") if cfg[k]] or ["mtn", "orange"]
                etapes = page.inner_text("ol.etp")
                if ops != attendus:
                    echecs.append(f"paiement : opérateurs proposés {ops}, attendus {attendus}")
                elif any(cfg[k] and cfg[k] not in etapes for k in attendus[:1]):
                    echecs.append("paiement : le numéro de l'association n'est pas affiché")
                else:
                    print(f"ok  paiement : opérateurs proposés {ops}, numéro affiché")
        # Anti-doublons (#28) : un même envoi répété ne crée qu'une inscription ; même personne refusée
        res = page.evaluate("""async () => {
          const E = window.ODC_DATA.creer();
          const f = { nom: 'Ngo', prenom: 'Alice', telephone: '+237699000021', email: 'a@exemple.cm', date_naissance: '1990-02-02',
                      sexe: 'F', distance: '5', categorie: 'travailleur', urgence_nom: 'U', urgence_tel: '+237699000022',
                      consentement: true, consentement_version: '2026-11-25', reglement: true, reglement_version: '10km-2027-v1', don: 0, cle_envoi: crypto.randomUUID() };
          const avant = JSON.parse(localStorage.getItem('odc_demo_v1')).inscriptions.length;
          const r1 = await E.creerInscription(f); const r2 = await E.creerInscription(f);
          const apres = JSON.parse(localStorage.getItem('odc_demo_v1')).inscriptions.length;
          let doublon = '';
          try { await E.creerInscription({ ...f, nom: ' NGO ', distance: '10', cle_envoi: crypto.randomUUID() }); } catch (e) { doublon = e.message; }
          let modifie = '';
          try { await E.creerInscription({ ...f, prenom: 'Alicia' }); } catch (e) { modifie = e.message; }
          let sansCle = '';
          try { const g = { ...f, prenom: 'Bea' }; delete g.cle_envoi; await E.creerInscription(g); } catch (e) { sansCle = e.message; }
          return { meme: r1.reference === r2.reference, cree: apres - avant, doublon, sansCle, modifie };
        }""")
        if not res["meme"] or res["cree"] != 1:
            echecs.append(f"anti-doublons : envoi répété mal géré ({res})")
        elif not res["doublon"].startswith("Cette personne est déjà inscrite"):
            echecs.append(f"anti-doublons : même personne acceptée ({res['doublon']!r})")
        elif not res["modifie"].startswith("Une inscription a déjà été enregistrée depuis ce formulaire"):
            echecs.append(f"anti-doublons : même clé avec des données modifiées acceptée ({res['modifie']!r})")
        elif not res["sansCle"].startswith("Version de l'appli"):
            echecs.append(f"anti-doublons : envoi sans clé accepté ({res['sansCle']!r})")
        else:
            print("ok  envoi répété, même personne et clé manquante")
        # Interrupteur (#29) : l'équipe ferme, l'appli l'affiche, puis l'équipe rouvre depuis l'espace organisateurs
        page.evaluate("""async () => { const E = window.ODC_DATA.creer(); await E.connexion('equipe@exemple.cm', 'odyssee2027');
                          await E.reglerInscriptions(false, 3000, 'Inscriptions suspendues pour le test.'); }""")
        page.goto(URL + "#course"); page.reload(); page.wait_for_timeout(900)
        corps = page.inner_text("body")
        if "Inscriptions fermées" not in corps or "suspendues pour le test" not in corps:
            echecs.append("interrupteur : la fermeture n'apparaît pas sur l'écran de la course")
        else:
            page.goto(URL + "#inscription"); page.wait_for_timeout(500)
            if page.locator('form[data-form="ins1"]').count():
                echecs.append("interrupteur : le formulaire reste accessible quand c'est fermé")
            else:
                page.goto(URL + "#admin"); page.wait_for_timeout(1500)
                page.click('button[data-action="adm-onglet"][data-k="tableau"]'); page.wait_for_timeout(600)   # outils du 10 KM
                page.check('form[data-form="reglages"] input[name="ouvertes"][value="oui"]')
                page.fill('form[data-form="reglages"] input[name="quota"]', "3000")
                page.click('form[data-form="reglages"] button[type="submit"]'); page.wait_for_timeout(1200)
                page.goto(URL + "#course"); page.wait_for_timeout(600)
                if not page.locator('.barre-bas a[data-action="ins-debut"]').count():
                    echecs.append("interrupteur : réouverture depuis l'espace organisateurs sans effet")
                else:
                    print("ok  fermeture affichée, formulaire bloqué, réouverture par l'équipe")

        # Délai de paiement : une inscription non payée depuis plus de 48 h libère sa place
        page.goto(URL + "#accueil"); page.wait_for_timeout(500)
        r = page.evaluate("""async () => {
            const E = window.ODC_DATA.creer();
            await E.connexion('equipe@exemple.cm', 'odyssee2027');
            const avant = (await E.etatPublic()).inscriptions;
            await E.reglerInscriptions(true, avant.quota - avant.restantes + 1, null);
            const p = { nom: 'Delai', prenom: 'Test', telephone: '+237699500001', email: 'd@exemple.cm', sexe: 'F',
                        distance: '5', categorie: 'etudiant', urgence_nom: 'U', urgence_tel: '+237699500002', consentement: true,
                        consentement_version: '2026-11-25', reglement: true, reglement_version: '10km-2027-v1', date_naissance: '1990-01-01' };
            const a = await E.creerInscription({ ...p, cle_envoi: crypto.randomUUID() });
            let complet = false;
            try { await E.creerInscription({ ...p, prenom: 'Autre', cle_envoi: crypto.randomUUID() }); } catch (e) { complet = /Complet/.test(e.message); }
            const d = JSON.parse(localStorage.getItem('odc_demo_v1'));
            d.inscriptions.find((i) => i.reference === a.reference).paiement_avant = new Date(Date.now() - 3600e3).toISOString();
            localStorage.setItem('odc_demo_v1', JSON.stringify(d));
            const E2 = window.ODC_DATA.creer();   // relit le stockage modifié
            await E2.connexion('equipe@exemple.cm', 'odyssee2027');
            const libre = (await E2.etatPublic()).inscriptions.restantes;
            let refus = '';
            await E2.creerInscription({ ...p, prenom: 'Autre', cle_envoi: crypto.randomUUID() });
            try { await E2.declarerPaiement(a.reference, p.telephone, 'mtn', 'TX-DELAI-1'); } catch (e) { refus = e.message; }
            await E2.reglerInscriptions(true, 3000, null);
            return { complet, libre, refus };
        }""")
        if not r["complet"]:
            echecs.append("délai : la place en attente n'est pas comptée tant que le délai court")
        elif r["libre"] != 1:
            echecs.append(f"délai : la place expirée n'est pas libérée (restantes = {r['libre']})")
        elif "délai de paiement" not in r["refus"]:
            echecs.append(f"délai : paiement d'une inscription expirée accepté alors que c'est complet ({r['refus']!r})")
        else:
            page.goto(URL + "#admin"); page.reload(); page.wait_for_timeout(1800)
            page.click('button[data-action="adm-onglet"][data-k="tableau"]'); page.wait_for_timeout(600)   # outils du 10 KM
            tableau = page.inner_text("body")
            page.click('button[data-action="adm-onglet"][data-k="inscriptions"]'); page.wait_for_timeout(800)
            if "hors délai" not in tableau or "délai dépassé" not in page.inner_text("body"):
                echecs.append("délai : l'espace organisateurs ne signale pas l'inscription hors délai")
            else:
                print("ok  délai de paiement : place libérée après 48 h, paiement tardif refusé si complet, signalé à l'équipe")

        # Vérification des paiements (#27) : l'équipe refuse un paiement introuvable, le coureur voit le motif
        page.goto(URL + "#accueil"); page.wait_for_timeout(400)
        ref = page.evaluate("""async () => {
            const E = window.ODC_DATA.creer();
            const p = { nom: 'Verif', prenom: 'Paiement', telephone: '+237699700001', email: 'v@exemple.cm', sexe: 'M',
                        distance: '10', categorie: 'travailleur', urgence_nom: 'U', urgence_tel: '+237699700002', consentement: true,
                        consentement_version: '2026-11-25', reglement: true, reglement_version: '10km-2027-v1', date_naissance: '1985-05-05', cle_envoi: crypto.randomUUID() };
            const a = await E.creerInscription(p);
            await E.declarerPaiement(a.reference, p.telephone, 'orange', 'OM-FAUX-777');
            localStorage.setItem('odc_mes', JSON.stringify([{ reference: a.reference, telephone: p.telephone, prenom: p.prenom }]));
            return a.reference;
        }""")
        page.goto(URL + "#admin"); page.reload(); page.wait_for_timeout(1800)
        page.click('button[data-action="adm-onglet"][data-k="verification"]'); page.wait_for_timeout(600)
        page.fill('input[data-filtre="vq"]', "OM-FAUX"); page.wait_for_timeout(300)
        cartes = page.locator('#adm-liste .ligne-adm').count()
        if cartes != 1:
            echecs.append(f"vérification : recherche par identifiant de transaction ({cartes} résultat(s) au lieu de 1)")
        else:
            page.click('#adm-liste button[data-action="refus"]'); page.wait_for_timeout(200)
            page.click('form[data-form="refus"] button[type="submit"]'); page.wait_for_timeout(1500)
            st = page.evaluate("(r) => JSON.parse(localStorage.getItem('odc_demo_v1')).inscriptions.find((i) => i.reference === r)", ref)
            if st["statut"] != "en_attente" or st.get("transaction_id") or "introuvable" not in (st.get("motif_refus") or ""):
                echecs.append(f"vérification : état après refus incorrect ({st['statut']}, {st.get('motif_refus')!r})")
            else:
                page.goto(URL + "#dossard"); page.reload(); page.wait_for_timeout(1800)
                corps = page.inner_text("body")
                if "Paiement non retrouvé" not in corps or "Déclarer à nouveau mon paiement" not in corps:
                    echecs.append("vérification : le coureur ne voit pas le motif du refus sur « Mon dossard »")
                else:
                    msg = page.evaluate("""async (r) => { try { await window.ODC_DATA.creer().declarerPaiement(r, '+237699700001', 'orange', 'om-faux-777'); return 'accepté'; } catch (e) { return e.message; } }""", ref)
                    if "déjà déclaré" not in msg:
                        echecs.append(f"vérification : identifiant refusé redéclarable ({msg!r})")
                    else:
                        print("ok  vérification des paiements : recherche par transaction, refus motivé, motif affiché au coureur, identifiant refusé bloqué")

        # Fil : seule l'équipe publie (décision du 25/11/2026)
        page.goto(URL + "#accueil"); page.wait_for_timeout(400)
        r = page.evaluate("""async () => {
            const E = window.ODC_DATA.creer(); await E.deconnexion();
            const f = { appareil: 'abcdefghijklmnop1234', auteur: 'Public', texte: 'test', categorie: 'collecte' };
            let refus = '';
            try { await E.creerPublication(f, null, 'data:image/jpeg;base64,AAAA'); } catch (e) { refus = e.message; }
            await E.connexion('equipe@exemple.cm', 'odyssee2027');
            await E.creerPublication({ ...f, auteur: '', texte: 'Photo officielle de test' }, null, 'data:image/jpeg;base64,AAAA');
            const fil = await E.fil('', 'abcdefghijklmnop1234');
            const x = fil.find((p) => p.texte === 'Photo officielle de test');
            await E.deconnexion();
            return { refus, statut: x && x.statut, auteur: x && x.auteur };
        }""")
        page.goto(URL + "#fil"); page.reload(); page.wait_for_timeout(1500)
        cta = page.locator('a.publier-cta').count()
        if "Accès réservé" not in r["refus"]:
            echecs.append(f"fil : le public a pu publier ({r['refus']!r})")
        elif r["statut"] != "publie" or r["auteur"] != "L'Odyssée de l'environnement":
            echecs.append(f"fil : publication de l'équipe mal enregistrée ({r})")
        elif cta:
            echecs.append("fil : le bouton « publier » est visible pour le public")
        else:
            print("ok  fil : seule l'équipe publie, publication immédiate, bouton masqué pour le public")

        # Mode événement : la barre du bas devient celle de l'événement, puis celle d'Odyssée revient.
        def barre():
            return page.eval_on_selector_all("nav.tabs a", "l => l.map(a => a.innerText.trim().split('\\n')[0] + (a.getAttribute('aria-current') ? '*' : '')).join('|')")
        erreurs.clear()
        attendu = {"": "Accueil*", "programme": "Programme*", "communaute": "Communauté*", "pass": "Mon pass*"}
        for slug in ["brussels-hackathon-2027", "10km-yaounde-2027", "demo-journees-innovation"]:
            for o, actif in attendu.items():
                page.goto(f"{URL}#event/{slug}" + (f"/{o}" if o else "")); page.reload(); page.wait_for_timeout(1300)
                b = barre()
                if not b.startswith("Odyssée|") or actif not in b:
                    echecs.append(f"mode événement : #event/{slug}/{o} → barre {b!r}")
        page.goto(f"{URL}#event/brussels-hackathon-2027/inconnu"); page.wait_for_timeout(600)
        if "Accueil*" not in barre():
            echecs.append("mode événement : un sous-onglet inconnu ne retombe pas sur l'Accueil")
        page.goto(f"{URL}#event/10km-yaounde-2027"); page.wait_for_timeout(600)
        page.goto(f"{URL}#dossard"); page.wait_for_timeout(600)
        if "Mon pass*" not in barre():
            echecs.append(f"mode événement : le dossard du 10 KM sort de l'événement ({barre()!r})")
        page.click("nav.tabs a.tab-sortie"); page.wait_for_timeout(600)
        if barre() != "Accueil*|Événements|Actions|Communauté|Profil" or page.evaluate("document.body.classList.contains('mode-ev')"):
            echecs.append(f"mode événement : la barre Odyssée ne revient pas ({barre()!r})")
        # Pass d'un espace : deux inscriptions, retrouvées après rechargement
        page.goto(f"{URL}#event/demo-journees-innovation/programme"); page.reload(); page.wait_for_timeout(1500)
        for i in range(2):
            page.locator("[data-action=esp-inscrire]").first.click(); page.wait_for_timeout(300)
            f = page.locator("form[data-form=esp-participation]")
            f.locator("[name=prenom]").fill("Awa"); f.locator("[name=nom]").fill(f"Pass{i}")
            f.locator("[name=telephone]").fill(f"+23767111000{i}"); email_si_vide(f); f.locator("[name=consentement]").check()
            f.locator("button[type=submit]").click(); page.wait_for_timeout(1200)
        page.goto(f"{URL}#event/demo-journees-innovation/pass"); page.reload(); page.wait_for_timeout(1800)
        n_pass = page.locator(".pass-ev").count(); n_ref = page.locator(".pass-ev .ref").count(); n_qr = page.locator(".qr-pass").count()
        # Activités d'un espace : pas de jeton de billet → référence seule, jamais un faux QR que le scan refuserait
        if n_pass < 2 or n_ref < 2 or n_qr:
            echecs.append(f"mode événement : pass de l'espace après rechargement = {n_pass} pass, {n_ref} références, {n_qr} QR (attendu : aucun faux QR)")
        elif erreurs:
            echecs.append(f"mode événement : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  mode événement : barre de l'événement, sous-onglets, rechargement, 10 KM, retour au Hub, pass d'espace conservé")

        # Billets QR et accueil des invités (soirée du CMCI) : inscription, pass, visuel, pointage, 2e passage refusé
        erreurs.clear()
        page.goto(f"{URL}#event/cmci-nouvel-an-2027/pass"); page.reload(); page.wait_for_timeout(1500)
        f = page.locator("form[data-form=participation]")
        f.locator("[name=prenom]").fill("Awa"); f.locator("[name=nom]").fill("Billet"); f.locator("[name=telephone]").fill("+32470999001"); email_si_vide(f)
        f.locator("[name=personnes]").fill("2"); f.locator("[name=consentement]").check(); f.locator("button[type=submit]").click(); page.wait_for_timeout(1500)
        qr = page.get_attribute(".qr-pass", "data-qr") or ""
        page.goto(f"{URL}#event/cmci-nouvel-an-2027/cadre"); page.wait_for_timeout(900)
        page.locator("input[data-cadre-photo]").nth(1).set_input_files("images/hero-accueil.webp"); page.wait_for_timeout(700)
        cadre_ok = page.evaluate("(() => { const c = document.getElementById('cadre-canvas'); return c && c.width === 1080 && c.height === 1920; })()")
        # Choix « Je suis invité / Je suis invitée » : mémorisé, reflété sur les boutons (soirée sans phrase propre ;
        # la soirée CMCI a sa phrase « JE SERAI LÀ ! », testée plus bas)
        # Sans inscription : pas de visuel (réservé aux inscrits), lien « M'inscrire »
        page.goto(f"{URL}#event/soiree-noel-amis-2026/cadre"); page.wait_for_timeout(900)
        txt_reserve = page.inner_text("#vue")
        if "réservé aux personnes inscrites" not in txt_reserve or page.locator("#cadre-canvas").count():
            echecs.append(f"visuel : accessible sans inscription ({txt_reserve[:160]!r})")
        else:
            print("ok  visuel : réservé aux personnes inscrites à l'événement")
        page.goto(f"{URL}#event/soiree-noel-amis-2026/pass"); page.wait_for_timeout(1200)
        noel_futur(page)
        f = page.locator("form[data-form=participation]")
        if f.count():
            f.locator("[name=prenom]").fill("Iva"); f.locator("[name=nom]").fill("Visuel"); f.locator("[name=telephone]").fill("+32470999055"); email_si_vide(f)
            f.locator("[name=consentement]").check(); f.locator("button[type=submit]").click(); page.wait_for_timeout(1500)
        page.goto(f"{URL}#event/soiree-noel-amis-2026/cadre"); page.wait_for_timeout(900)
        page.click("button[data-action=cadre-genre][data-genre=f]"); page.wait_for_timeout(500)
        genre_ok = page.get_attribute("button[data-action=cadre-genre][data-genre=f]", "aria-checked") == "true" and page.evaluate("localStorage.getItem('odc_genre_visuel')") == '"f"'
        page.click("button[data-action=cadre-genre][data-genre=m]"); page.wait_for_timeout(400)
        genre_ok = genre_ok and page.get_attribute("button[data-action=cadre-genre][data-genre=m]", "aria-checked") == "true"
        if not genre_ok:
            echecs.append("visuel : le choix « invité / invitée » ne fonctionne pas")
        page.goto(f"{URL}#event/cmci-nouvel-an-2027/pointage"); page.wait_for_timeout(1000)
        page.fill("form[data-form=connexion-pointage] [name=email]", "equipe@exemple.cm"); page.fill("form[data-form=connexion-pointage] [name=mdp]", "odyssee2027")
        page.click("form[data-form=connexion-pointage] button"); page.wait_for_timeout(1500)
        res = []
        page.goto(f"{URL}#event/cmci-nouvel-an-2027/pass"); page.wait_for_timeout(700)
        ref_pass = page.inner_text(".pass-ev .ref").strip()
        page.goto(f"{URL}#event/cmci-nouvel-an-2027/pointage"); page.wait_for_timeout(1000)
        for code, t4 in [(qr, ""), (qr, ""), ("ODC|B|" + "0" * 64, ""), (ref_pass, ""), (ref_pass, "9001")]:
            page.fill("form[data-form=pointage-manuel] [name=code]", code); page.fill("form[data-form=pointage-manuel] [name=tel4]", t4)
            page.click("form[data-form=pointage-manuel] button[type=submit]"); page.wait_for_timeout(900)
            res.append(page.inner_text("#pt-res").split("\n")[0])
        if not re.match(r"^ODC\|B\|[0-9a-f]{64}$", qr):
            echecs.append(f"billet : QR du pass mal formé ({qr!r})")
        elif not cadre_ok:
            echecs.append("visuel « Je serai là » : aperçu absent ou mauvais format")
        elif res[0] != "Entrée autorisée" or not res[1].startswith("Déjà entré") or res[2] != "Pass invalide" \
                or not res[3].startswith("Vérification refusée") or not res[4].startswith("Déjà entré"):
            echecs.append(f"pointage : résultats inattendus {res}")
        elif erreurs:
            echecs.append(f"billets : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  billets QR : inscription, pass, visuel, entrée autorisée, 2e passage refusé, faux pass refusé, référence seule refusée")

        # Expiration : après la fin de l'événement, le pass n'affiche plus de QR et le scan répond « Billet expiré »
        erreurs.clear()
        page.evaluate("""(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1'));
          d.evenements.find((e) => e.slug === 'cmci-nouvel-an-2027').fin_billets = new Date(Date.now() - 60000).toISOString();
          localStorage.setItem('odc_demo_v1', JSON.stringify(d)); })()""")
        page.goto(f"{URL}#event/cmci-nouvel-an-2027/pass"); page.reload(); page.wait_for_timeout(1500)
        exp_pass = page.locator(".pass-expire").count(); exp_qr = page.locator(".pass-ev .qr-pass").count()
        page.goto(f"{URL}#event/cmci-nouvel-an-2027/pointage"); page.wait_for_timeout(1000)
        page.fill("form[data-form=pointage-manuel] [name=code]", qr); page.fill("form[data-form=pointage-manuel] [name=tel4]", "")
        page.click("form[data-form=pointage-manuel] button[type=submit]"); page.wait_for_timeout(900)
        exp_res = page.inner_text("#pt-res").split("\n")[0]
        page.evaluate("""(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1'));
          delete d.evenements.find((e) => e.slug === 'cmci-nouvel-an-2027').fin_billets;
          localStorage.setItem('odc_demo_v1', JSON.stringify(d)); })()""")
        page.reload(); page.wait_for_timeout(1200)
        if exp_pass < 1 or exp_qr != 0 or not exp_res.startswith("Billet expiré"):
            echecs.append(f"expiration : pass expiré={exp_pass}, QR affichés={exp_qr}, scan={exp_res!r}")
        elif erreurs:
            echecs.append(f"expiration : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  expiration : après la fin, pass « Billet expiré » sans QR, scan refusé")

        # Scan sans réseau : le billet est gardé, puis envoyé au retour du réseau
        erreurs.clear()
        pz = page.context.new_page(); pz.on("pageerror", lambda e: erreurs.append(str(e))); pz.route("**/js/config.js*", config_demo)
        pz.add_init_script("""(() => { let v; Object.defineProperty(window, 'ODC_DATA', { configurable: true,
          get() { return v; }, set(x) { const c = x.creer; x.creer = (...a) => { const d = c(...a); window.__D = d; return d; }; v = x; } }); })()""")
        pz.goto(f"{URL}#event/soiree-noel-amis-2026/pass"); pz.wait_for_timeout(1200)
        noel_futur(pz)
        fz = pz.locator("form[data-form=participation]")
        if fz.count():
            fz.locator("[name=prenom]").fill("Zoe"); fz.locator("[name=nom]").fill("Reseau"); fz.locator("[name=telephone]").fill("+32470999088"); email_si_vide(fz)
            fz.locator("[name=consentement]").check(); fz.locator("button[type=submit]").click(); pz.wait_for_timeout(1500)
        qrz = pz.get_attribute(".qr-pass", "data-qr") or ""
        pz.evaluate("(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1') || '{}'); d.staff = true; localStorage.setItem('odc_demo_v1', JSON.stringify(d)); })()")
        pz.goto(f"{URL}#event/soiree-noel-amis-2026/pointage"); pz.reload(); pz.wait_for_timeout(1500)
        pz.evaluate("(() => { const D = window.__D; window.__vrai = D.pointerBillet.bind(D); D.pointerBillet = async () => { throw new Error('Connexion impossible. Vérifiez votre réseau et réessayez.'); }; })()")
        pz.fill("form[data-form=pointage-manuel] [name=code]", qrz); pz.fill("form[data-form=pointage-manuel] [name=tel4]", "")
        pz.click("form[data-form=pointage-manuel] button[type=submit]"); pz.wait_for_timeout(900)
        res_hl = pz.inner_text("#pt-res"); file_hl = pz.evaluate("(JSON.parse(localStorage.getItem('odc_pt_file')) || []).length")
        pz.evaluate("(() => { window.__D.pointerBillet = window.__vrai; window.dispatchEvent(new Event('online')); })()"); pz.wait_for_timeout(1500)
        file_apres = pz.evaluate("(JSON.parse(localStorage.getItem('odc_pt_file')) || []).length")
        entre = pz.evaluate("(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1')); const p = d.participations.find((x) => x.prenom === 'Zoe'); return !!(p && p.arrivee_le); })()")
        pz.close()
        if not qrz.startswith("ODC|B|") or "Pas de réseau" not in res_hl or file_hl != 1 or file_apres != 0 or not entre:
            echecs.append(f"scan sans réseau : qr={qrz[:12]!r}, résultat={res_hl[:80]!r}, file {file_hl} → {file_apres}, entré={entre}")
        elif erreurs:
            echecs.append(f"scan sans réseau : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  scan sans réseau : billet gardé sur le téléphone, envoyé au retour du réseau, entrée enregistrée")

        # Console de l'équipe : un pass de 2 personnes scanné une fois = 2 entrés, 1 pass scanné (même règle que pointage_resume)
        page.goto(f"{URL}#admin"); page.reload(); page.wait_for_timeout(1800)
        carte = page.locator("article.adm-ev", has_text="Soirée du Nouvel An 2027")
        txt = carte.inner_text() if carte.count() else ""
        if "Tous les événements" not in page.inner_text("#adm-onglets") or not carte.count():
            echecs.append("console : l'onglet « Tous les événements » ou la carte de la soirée manque")
        elif not re.search(r"2\s*entrés \(1 pass scanné\)", txt) or not re.search(r"2\s*inscrits \(1 pass\)", txt):
            echecs.append(f"console : compteurs inattendus pour un pass de 2 personnes : {txt!r}")
        elif carte.locator("a[href='#event/cmci-nouvel-an-2027/organisateur']").count() != 1:
            echecs.append("console : bouton « Gérer » absent")
        else:
            print("ok  console : tous les événements, pass de groupe compté une fois (2 personnes), bouton Gérer")

        # Profil : bouton « Se déconnecter » de l'espace de l'équipe (session encore ouverte après la console)
        erreurs.clear()
        page.goto(f"{URL}#profil"); page.wait_for_timeout(1200)
        avant = page.locator("#profil-equipe button[data-action=deconnexion-equipe]").count()
        if avant: page.click("#profil-equipe button[data-action=deconnexion-equipe]"); page.wait_for_timeout(900)
        apres = page.locator("#profil-equipe").count()
        page.goto(f"{URL}#admin"); page.wait_for_timeout(1200)
        relogin = page.locator("form[data-form=connexion]").count()
        if avant != 1 or apres != 0 or relogin != 1:
            echecs.append(f"profil : déconnexion de l'équipe (bouton={avant}, après={apres}, formulaire de connexion={relogin})")
        elif erreurs:
            echecs.append(f"profil : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  profil : bouton « Se déconnecter » de l'équipe, session fermée, connexion redemandée")

        # Organisation : page de l'organisation (ses événements), création d'un webinaire, partage, inscription, « Rejoindre »
        erreurs.clear()
        page.goto(f"{URL}#accueil"); page.reload(); page.wait_for_timeout(1500)
        page.click("a.hub-org[href='#organisation/cmci-centre-universitaire']"); page.wait_for_timeout(1000)
        org_evs = page.locator("a.lien-carte[href='#event/cmci-nouvel-an-2027']").count()
        page.click("a[href='#organisation/cmci-centre-universitaire/creer']"); page.wait_for_timeout(1000)
        page.fill("form[data-form=cre-connexion] [name=email]", "cmci@exemple.be"); page.fill("form[data-form=cre-connexion] [name=mdp]", "odyssee2027")
        page.click("form[data-form=cre-connexion] button[type=submit]"); page.wait_for_timeout(1200)
        f = page.locator("form[data-form=cre-evenement]")
        sans_lien_err = ""
        sur_place_bloque = False; sur_place_ok = False
        if f.count():
            sur_place_bloque = f.locator("input[name=format][value=presentiel]").is_disabled()
            f.locator("[name=type]").select_option("atelier"); page.wait_for_timeout(200)
            sur_place_ok = f.locator("input[name=format][value=presentiel]").is_checked() and f.locator("[name=lieu]").is_visible()
            f.locator("[name=type]").select_option("webinaire"); page.wait_for_timeout(200)
            sur_place_bloque = sur_place_bloque and f.locator("input[name=format][value=presentiel]").is_disabled() and f.locator("[name=lien_visio]").is_visible()
            f.locator("[name=titre]").fill("Webinaire : Réussir sa première année")
            f.locator("[name=date_debut]").fill("2027-02-10"); f.locator("[name=heure_debut]").fill("19:30")
            f.locator("[name=description]").fill("Conseils pratiques.")
            f.locator("button[type=submit]").click(); page.wait_for_timeout(700)
            sans_lien_err = f.locator(".erreur").inner_text()
            f.locator("[name=lien_visio]").fill("https://meet.google.com/abc-defg-hij")
            f.locator("button[type=submit]").click(); page.wait_for_timeout(1500)
        lien = page.input_value("input.champ-lien") if page.locator("input.champ-lien").count() else ""
        wa = page.get_attribute("a.btn.wa", "href") or ""
        slug = lien.split("#event/")[-1] if "#event/" in lien else ""
        public_sans_lien = True; rejoint = ""; carte_org = 0; hub_webinaire = 0
        if slug:
            page.goto(f"{URL}#event/{slug}/pass"); page.wait_for_timeout(1500)
            public_sans_lien = "meet.google.com" not in page.content()
            fp = page.locator("form[data-form=participation]")
            fp.locator("[name=prenom]").fill("Ines"); fp.locator("[name=nom]").fill("Visio"); fp.locator("[name=telephone]").fill("+32470555001"); email_si_vide(fp)
            fp.locator("[name=consentement]").check(); fp.locator("button[type=submit]").click(); page.wait_for_timeout(1500)
            page.goto(f"{URL}#event/{slug}"); page.wait_for_timeout(1200)
            page.click("button[data-action=rejoindre-visio]"); page.wait_for_timeout(1500)
            rejoint = page.get_attribute(".visio a[target=_blank]", "href") or ""
            page.goto(f"{URL}#event/{slug}/organisateur"); page.wait_for_timeout(1800)
            carte_org = page.locator("form[data-form=org-visio]").count()
            lien_odyris = page.locator("a[href='https://odyris.odyssee-env.com/'][target=_blank]").count()
            # Accueil : la catégorie « Webinaires » montre le webinaire créé
            page.goto(f"{URL}#accueil"); page.wait_for_timeout(1200)
            page.click("button[data-action=hub-cat][data-v=webinaire]"); page.wait_for_timeout(600)
            hub_webinaire = page.locator(f"#hub-res a[href='#event/{slug}']").count()
        if org_evs != 1:
            echecs.append(f"organisation : page du CMCI sans son événement ({org_evs})")
        elif not sur_place_bloque or not sur_place_ok:
            echecs.append(f"création : un webinaire peut être mis « sur place » (bloqué={sur_place_bloque}, atelier sur place={sur_place_ok})")
        elif "lien" not in sans_lien_err.lower():
            echecs.append(f"création : webinaire sans lien accepté ({sans_lien_err!r})")
        elif not re.search(r"#event/webinaire-reussir-sa-premiere-annee-[0-9a-f]{4}$", lien) or "wa.me" not in wa:
            echecs.append(f"création : lien à partager inattendu ({lien!r}, {wa[:40]!r})")
        elif not public_sans_lien:
            echecs.append("webinaire : le lien de visio apparaît sur la page publique avant inscription")
        elif rejoint != "https://meet.google.com/abc-defg-hij":
            echecs.append(f"webinaire : « Rejoindre » ne donne pas le lien ({rejoint!r})")
        elif carte_org != 1:
            echecs.append("webinaire : carte du lien absente de l'espace organisateur")
        elif lien_odyris != 1:
            echecs.append(f"espace organisateur : bouton « Ouvrir Odyris » absent pour le responsable ({lien_odyris})")
        elif hub_webinaire != 1:
            echecs.append("accueil : la catégorie « Webinaires » ne montre pas le webinaire créé")
        elif erreurs:
            echecs.append(f"organisation : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  organisation : page et événements, création d'un webinaire, lien à partager, inscription, « Rejoindre », lien protégé")

        # Console : le super-admin ajoute un organisateur (e-mail + mot de passe + rôle) sans invitation par e-mail
        erreurs.clear()
        page.goto(f"{URL}#admin"); page.reload(); page.wait_for_timeout(1800)
        carte = page.locator("article.adm-ev", has_text="Soirée du Nouvel An 2027")
        carte.locator("button[data-action=adm-equipe]").click(); page.wait_for_timeout(800)
        fe = carte.locator("form[data-form=adm-equipe]")
        fe.locator("[name=email]").fill("nouveau@cmci.be"); fe.locator("[name=role]").select_option("admin")
        fe.locator("button[type=submit]").click(); page.wait_for_timeout(800)
        err_sans_mdp = fe.locator(".erreur").inner_text()
        fe.locator("[name=password]").fill("motdepasse-cmci-2027"); fe.locator("button[type=submit]").click(); page.wait_for_timeout(1200)
        carte = page.locator("article.adm-ev", has_text="Soirée du Nouvel An 2027")
        liste1 = carte.locator(".equipe-ev").inner_text()
        fe = carte.locator("form[data-form=adm-equipe]")
        fe.locator("[name=email]").fill("NOUVEAU@cmci.be"); fe.locator("[name=role]").select_option("scanner")
        fe.locator("button[type=submit]").click(); page.wait_for_timeout(1200)
        carte = page.locator("article.adm-ev", has_text="Soirée du Nouvel An 2027")
        liste2 = carte.locator(".equipe-ev").inner_text()
        carte.locator("button[data-action=adm-equipe-retirer-demande]").first.click(); page.wait_for_timeout(400)
        page.locator("button[data-action=adm-equipe-retirer]").click(); page.wait_for_timeout(1200)
        liste3 = page.locator("article.adm-ev", has_text="Soirée du Nouvel An 2027").locator(".equipe-ev").inner_text()
        mdp_visible = "motdepasse-cmci-2027" in page.content()
        if "mot de passe" not in err_sans_mdp.lower():
            echecs.append(f"équipe : nouveau compte sans mot de passe accepté ({err_sans_mdp!r})")
        elif "nouveau@cmci.be" not in liste1 or "Administrateur" not in liste1:
            echecs.append(f"équipe : ajout non visible ({liste1!r})")
        elif "Accueil des invités" not in liste2 or liste2.count("nouveau@cmci.be") != 1:
            echecs.append(f"équipe : changement de rôle d'un compte existant ({liste2!r})")
        elif "nouveau@cmci.be" in liste3:
            echecs.append("équipe : retrait sans effet")
        elif mdp_visible:
            echecs.append("équipe : le mot de passe saisi reste affiché dans la page")
        elif erreurs:
            echecs.append(f"équipe : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  équipe : le super-admin crée un accès (e-mail + mot de passe + rôle), change le rôle, retire, sans invitation")

        # Liens erronés : messages clairs au lieu de l'accueil ou d'une page vide
        erreurs.clear()
        page.goto(f"{URL}#event/evenement-qui-n-existe-pas"); page.reload(); page.wait_for_timeout(1800)
        t_ev = page.locator("main").inner_text()
        page.goto(f"{URL}#organisation/organisation-inconnue"); page.reload(); page.wait_for_timeout(1800)
        t_org = page.locator("main").inner_text()
        page.goto(f"{URL}#organisation/cmci-centre-universitaire"); page.wait_for_timeout(1200)
        t_ok = page.locator("main").inner_text()
        if "Événement introuvable" not in t_ev:
            echecs.append(f"lien erroné : événement inconnu sans message ({t_ev[:120]!r})")
        elif "Organisation introuvable" not in t_org or "Vous organisez avec" in t_org:
            echecs.append(f"lien erroné : organisation inconnue mal signalée ({t_org[:160]!r})")
        elif "introuvable" in t_ok or "Soirée du Nouvel An 2027" not in t_ok:
            echecs.append(f"lien erroné : une vraie organisation est déclarée introuvable ({t_ok[:160]!r})")
        elif erreurs:
            echecs.append(f"lien erroné : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  liens erronés : « Événement introuvable » et « Organisation introuvable », les vraies pages restent intactes")

        # Une seule session : espace organisateur ouvert déconnecté, puis connexion console, puis « Gérer »
        erreurs.clear()
        page.goto(f"{URL}#admin"); page.wait_for_timeout(800)
        page.locator("button[data-action=deconnexion]").click(); page.wait_for_timeout(1000)
        page.goto(f"{URL}#event/cmci-nouvel-an-2027/organisateur"); page.wait_for_timeout(1500)
        avant = page.locator("form[data-form=org-connexion]").count()
        page.goto(f"{URL}#admin"); page.wait_for_timeout(1000)
        fc = page.locator("form[data-form=connexion]")
        fc.locator("[name=email]").fill("equipe@odyssee.be"); fc.locator("[name=mdp]").fill("odyssee2027"); fc.locator("button[type=submit]").click(); page.wait_for_timeout(1500)
        page.locator("article.adm-ev", has_text="Soirée du Nouvel An 2027").locator("a", has_text="Gérer").click(); page.wait_for_timeout(1500)
        if avant != 1:
            echecs.append("session : l'espace organisateur ne demande pas la connexion quand on est déconnecté")
        elif page.locator("form[data-form=org-connexion]").count():
            echecs.append("session : « Gérer » redemande la connexion après la connexion à la console")
        elif page.locator("button[data-cle=orgOnglet][data-v=equipe]").count() != 1:
            echecs.append("session : onglet « Équipe » absent pour le super-admin")
        elif erreurs:
            echecs.append(f"session : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  session : connecté à la console, « Gérer » ouvre l'espace sans reconnexion, onglet « Équipe » visible")

        # Onglet « Équipe » de l'espace organisateur : la personne ajoutée y apparaît
        erreurs.clear()
        page.goto(f"{URL}#admin"); page.reload(); page.wait_for_timeout(1800)
        carte = page.locator("article.adm-ev", has_text="Soirée du Nouvel An 2027")
        carte.locator("button[data-action=adm-equipe]").click(); page.wait_for_timeout(800)
        fe = carte.locator("form[data-form=adm-equipe]")
        fe.locator("[name=email]").fill("responsable@cmci.be"); fe.locator("[name=role]").select_option("owner")
        fe.locator("[name=password]").fill("motdepasse-cmci-2027"); fe.locator("button[type=submit]").click(); page.wait_for_timeout(1200)
        page.goto(f"{URL}#event/cmci-nouvel-an-2027/organisateur"); page.reload(); page.wait_for_timeout(1800)
        onglet = page.locator("button[data-cle=orgOnglet][data-v=equipe]")
        if onglet.count() != 1:
            echecs.append("espace organisateur : onglet « Équipe » absent")
        else:
            onglet.click(); page.wait_for_timeout(1200)
            txt = page.locator("main").inner_text()
            if "responsable@cmci.be" not in txt or "Responsable" not in txt:
                echecs.append(f"espace organisateur : responsable ajouté invisible dans « Équipe » ({txt[:300]!r})")
            elif page.locator("[data-action^=adm-equipe-retirer]").count():
                echecs.append("espace organisateur : l'onglet Équipe permet de retirer (réservé au super-admin)")
            elif erreurs:
                echecs.append(f"espace organisateur : erreur JavaScript : {erreurs[0]}")
            else:
                print("ok  espace organisateur : l'onglet « Équipe » montre le responsable ajouté, en lecture seule")
            # Inviter depuis l'onglet Équipe : lien créé et prêt à envoyer
            fi = page.locator("form[data-form=org-inviter]")
            if fi.count() != 1:
                echecs.append("espace organisateur : formulaire « Inviter quelqu'un » absent de l'onglet Équipe")
            else:
                fi.locator("[name=role]").select_option("scanner")
                fi.locator("button[type=submit]").click(); page.wait_for_timeout(1200)
                lien_inv = page.locator("input.champ-lien").input_value() if page.locator("input.champ-lien").count() else ""
                wa_inv = page.locator("a.btn.wa", has_text="WhatsApp").count()
                if "?invitation=" not in lien_inv or not wa_inv:
                    echecs.append(f"espace organisateur : lien d'invitation non créé depuis l'onglet Équipe ({lien_inv!r})")
                else:
                    print("ok  espace organisateur : invitation créée depuis l'onglet Équipe (lien + WhatsApp)")
                # Invitation en attente cliquable : « Supprimer ce lien » (on la retire aussi pour le contrôle plus bas)
                page.click("button[data-action=org-invit-fermer]"); page.wait_for_timeout(300)
                n_avant = page.locator("button[data-action=org-invit-ouvrir]").count()
                page.locator("button[data-action=org-invit-ouvrir]").first.click(); page.wait_for_timeout(400)
                page.click("button[data-action=org-invit-annuler]"); page.wait_for_timeout(1500)
                n_apres = page.locator("button[data-action=org-invit-ouvrir]").count()
                if n_avant < 1 or n_apres != n_avant - 1:
                    echecs.append(f"espace organisateur : suppression d'une invitation sans effet ({n_avant} → {n_apres})")
                else:
                    print("ok  espace organisateur : invitation en attente supprimée depuis l'onglet Équipe")
        page.goto(f"{URL}#admin"); page.reload(); page.wait_for_timeout(1800)
        page.locator("article.adm-ev", has_text="Soirée du Nouvel An 2027").locator("button[data-action=adm-equipe]").click(); page.wait_for_timeout(800)

        # Invitation par lien : la personne crée elle-même son compte, puis le lien ne resert plus
        erreurs.clear()
        carte = page.locator("article.adm-ev", has_text="Soirée du Nouvel An 2027")
        fi = carte.locator("form[data-form=adm-invitation]")
        fi.locator("[name=role]").select_option("scanner"); fi.locator("button[type=submit]").click(); page.wait_for_timeout(1200)
        carte = page.locator("article.adm-ev", has_text="Soirée du Nouvel An 2027")
        url_inv = carte.locator(".equipe-ev input.champ-lien").input_value() if carte.locator(".equipe-ev input.champ-lien").count() else ""
        en_attente = carte.locator("button[data-action=adm-invitation-annuler]").count()
        p2 = page.context.new_page(); p2.on("pageerror", lambda e: erreurs.append(str(e))); p2.route("**/js/config.js*", config_demo)
        bienvenue = ""; reutilise = ""; adresse_propre = False
        if "?invitation=" in url_inv:
            # La personne invitée n'est pas connectée : on ferme la session de démonstration du super-admin.
            p2.goto(f"{URL}#accueil"); p2.wait_for_timeout(800)
            p2.evaluate("""(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1')); d.staff = false; localStorage.setItem('odc_demo_v1', JSON.stringify(d)); })()""")
            p2.goto(url_inv); p2.wait_for_timeout(1500)
            adresse_propre = "invitation=" not in p2.url
            intro = p2.inner_text("main") if p2.locator("main").count() else p2.inner_text("body")
            fr = p2.locator("form[data-form=rej-creer]")
            if fr.count():
                fr.locator("[name=email]").fill("accueil@cmci.be"); fr.locator("[name=mdp]").fill("Bienvenue-2027"); fr.locator("[name=mdp2]").fill("Bienvenue-2027")
                fr.locator("button[type=submit]").click(); p2.wait_for_timeout(1500)
                bienvenue = p2.inner_text("body")
            p3 = page.context.new_page(); p3.route("**/js/config.js*", config_demo); p3.goto(url_inv); p3.wait_for_timeout(1500)
            reutilise = p3.inner_text("body"); p3.close()
        p2.close()
        # Invitation réservée ouverte avec un autre compte connecté : « Utiliser un autre compte » mis en avant, puis formulaire
        erreurs.clear()
        carte = page.locator("article.adm-ev", has_text="Soirée du Nouvel An 2027")
        fi = carte.locator("form[data-form=adm-invitation]"); fi.locator("[name=role]").select_option("lecteur")
        fi.locator("[name=email]").fill("invitee@cmci.be"); fi.locator("button[type=submit]").click(); page.wait_for_timeout(1200)
        carte = page.locator("article.adm-ev", has_text="Soirée du Nouvel An 2027")
        url_res = carte.locator(".equipe-ev input.champ-lien").input_value() if carte.locator(".equipe-ev input.champ-lien").count() else ""
        p4 = page.context.new_page(); p4.on("pageerror", lambda e: erreurs.append(str(e))); p4.route("**/js/config.js*", config_demo)
        p4.goto(f"{URL}#accueil"); p4.wait_for_timeout(800)
        p4.evaluate("""(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1')); d.staff = true; d.compteInvite = 'demo@odyssee-env.org'; localStorage.setItem('odc_demo_v1', JSON.stringify(d)); })()""")
        p4.goto(url_res); p4.wait_for_timeout(1500)
        accepter_visible = p4.locator("button[data-action=rej-accepter]").count()
        autre_primaire = p4.locator("button.btn.j[data-action=deconnexion-equipe]").count()
        if autre_primaire: p4.locator("button[data-action=deconnexion-equipe]").click(); p4.wait_for_timeout(1200)
        formulaire = p4.locator("form[data-form=rej-creer]").count()
        p4.close()
        if "?invitation=" not in url_res:
            echecs.append("invitation réservée : lien non créé")
        elif accepter_visible or not autre_primaire:
            echecs.append(f"invitation réservée, mauvais compte : « Accepter » encore proposé ({accepter_visible}) ou « Utiliser un autre compte » pas en avant ({autre_primaire})")
        elif not formulaire:
            echecs.append("invitation réservée : après « Utiliser un autre compte », le formulaire de création n'apparaît pas")
        elif erreurs:
            echecs.append(f"invitation réservée : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  invitation réservée ouverte avec un autre compte : pas de bouton « Accepter », « Utiliser un autre compte » mène au formulaire")
        carte = page.locator("article.adm-ev", has_text="Soirée du Nouvel An 2027")
        carte.locator("button[data-action=adm-invitation-annuler]").first.click(); page.wait_for_timeout(1000)

        # Annulation d'une 2e invitation : le code 2FA saisi est transmis (step-up) puis l'invitation disparaît
        carte = page.locator("article.adm-ev", has_text="Soirée du Nouvel An 2027")
        fi = carte.locator("form[data-form=adm-invitation]"); fi.locator("[name=role]").select_option("lecteur"); fi.locator("button[type=submit]").click(); page.wait_for_timeout(1000)
        carte = page.locator("article.adm-ev", has_text="Soirée du Nouvel An 2027")
        avant_annul = carte.locator("button[data-action=adm-invitation-annuler]").count()
        carte.locator("button[data-action=adm-invitation-annuler]").first.click(); page.wait_for_timeout(1000)
        apres_annul = page.locator("article.adm-ev", has_text="Soirée du Nouvel An 2027").locator("button[data-action=adm-invitation-annuler]").count()
        if avant_annul != apres_annul + 1:
            echecs.append(f"invitation : annulation sans effet ({avant_annul} → {apres_annul})")
        if "?invitation=" not in url_inv or en_attente != 1:
            echecs.append(f"invitation : lien non créé ou absent des invitations en attente ({url_inv!r}, {en_attente})")
        elif not adresse_propre:
            echecs.append("invitation : le jeton reste dans l'adresse")
        elif "Bienvenue dans l'équipe" not in bienvenue or "accueil des invités" not in bienvenue:
            echecs.append(f"invitation : création du compte et accès non confirmés ({bienvenue[:200]!r})")
        elif "déjà été utilisé" not in reutilise:
            echecs.append(f"invitation : le lien resert ({reutilise[:200]!r})")
        elif erreurs:
            echecs.append(f"invitation : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  invitation : lien créé (WhatsApp / e-mail), la personne crée son compte, accès activé, lien à usage unique")
        # Hackathon (pré-inscription) : le pass affiche le VRAI QR (avec jeton) et « Garder mon billet »
        erreurs.clear()
        p6 = page.context.new_page(); p6.on("pageerror", lambda e: erreurs.append(str(e))); p6.route("**/js/config.js*", config_demo)
        p6.goto(f"{URL}#event/brussels-hackathon-2027/pass"); p6.wait_for_timeout(800)
        p6.evaluate("localStorage.removeItem('odc_parts')"); p6.reload(); p6.wait_for_timeout(1500)
        f = p6.locator("form[data-form=participation]")
        f.locator("[name=prenom]").fill("Hack"); f.locator("[name=nom]").fill("Test"); f.locator("[name=telephone]").fill("+32470999077"); email_si_vide(f)
        if f.locator("[name=personnes]").count(): f.locator("[name=personnes]").fill("3")
        f.locator("[name=consentement]").check(); f.locator("button[type=submit]").click(); p6.wait_for_timeout(1500)
        qr_h = p6.get_attribute(".qr-pass", "data-qr") if p6.locator(".qr-pass").count() else ""
        garder_h = p6.locator("text=Garder mon billet").count()
        visuel_h = p6.locator("a[href$='/cadre']").count()
        cartes_h = p6.locator("b", has_text="Dites-le à vos proches").count()
        if visuel_h:
            p6.locator("a[href$='/cadre']").first.click(); p6.wait_for_timeout(1000)
        cadre_h = p6.locator("input[data-cadre-photo]").count()
        p6.close()
        if not visuel_h or not cadre_h or cartes_h != 1:
            echecs.append(f"hackathon : « Mon visuel » absent ({visuel_h}), écran du visuel inaccessible ({cadre_h}) ou carte « Dites-le à vos proches » ≠ 1 ({cartes_h})")
        elif not (qr_h or "").startswith("ODC|B|") or not garder_h:
            echecs.append(f"hackathon : le pass n'affiche pas le vrai QR ({(qr_h or '')[:20]!r}) ou pas « Garder mon billet » ({garder_h})")
        elif erreurs:
            echecs.append(f"hackathon : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  hackathon : le pass de pré-inscription affiche le QR scannable (jeton), « Garder mon billet » et « Mon visuel »")

        # Billet retrouvable : lien personnel ouvert sans le billet sur l'appareil, puis renvoi par l'organisateur (ancien lien invalide)
        erreurs.clear()
        p5 = page.context.new_page(); p5.on("pageerror", lambda e: erreurs.append(str(e))); p5.route("**/js/config.js*", config_demo)
        p5.goto(f"{URL}#event/cmci-nouvel-an-2027/pass"); p5.wait_for_timeout(800)
        p5.evaluate("""(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1')); d.staff = false; localStorage.setItem('odc_demo_v1', JSON.stringify(d)); localStorage.removeItem('odc_parts'); })()""")
        p5.reload(); p5.wait_for_timeout(1500)
        f = p5.locator("form[data-form=participation]")
        f.locator("[name=prenom]").fill("Moussa"); f.locator("[name=nom]").fill("Perdu"); f.locator("[name=telephone]").fill("+32470999055"); email_si_vide(f)
        f.locator("[name=consentement]").check(); f.locator("button[type=submit]").click(); p5.wait_for_timeout(1500)
        qr1 = p5.get_attribute(".qr-pass", "data-qr") or ""
        lien1 = p5.get_attribute("[data-action=copier-lien]", "data-lien") or ""
        garder = p5.locator("text=Garder mon billet").count()
        # « Nouveau téléphone » : plus aucun billet sur l'appareil, on ouvre le lien
        p5.evaluate("localStorage.removeItem('odc_parts')"); p5.goto(f"{URL}#accueil"); p5.reload(); p5.wait_for_timeout(1000)
        p5.goto(lien1); p5.wait_for_timeout(2000)
        qr2 = p5.get_attribute(".qr-pass", "data-qr") or ""
        url_propre = "#billet/" not in p5.url and "/pass" in p5.url
        # L'organisateur renvoie le billet : nouveau lien, l'ancien ne vaut plus
        p5.evaluate("""(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1')); d.staff = true; localStorage.setItem('odc_demo_v1', JSON.stringify(d)); })()""")
        p5.goto(f"{URL}#event/cmci-nouvel-an-2027/organisateur"); p5.reload(); p5.wait_for_timeout(1500)
        p5.click("button[data-cle=orgOnglet][data-v=inscrits]"); p5.wait_for_timeout(1200)
        ligne = p5.locator("article.org-inscrit", has_text="Moussa")
        ligne.locator("button[data-action=org-renvoyer-demande]").click(); p5.wait_for_timeout(400)
        p5.locator("article.org-inscrit", has_text="Moussa").locator("button[data-action=org-renvoyer]").click(); p5.wait_for_timeout(1200)
        ligne = p5.locator("article.org-inscrit", has_text="Moussa")
        wa = ligne.locator("a.btn.wa").get_attribute("href") if ligne.locator("a.btn.wa").count() else ""
        lien2 = ligne.locator("[data-action=copier-lien]").first.get_attribute("data-lien") if ligne.locator("[data-action=copier-lien]").count() else ""
        p5.evaluate("localStorage.removeItem('odc_parts')"); p5.goto(f"{URL}#accueil"); p5.reload(); p5.wait_for_timeout(1000)
        p5.goto(lien1); p5.wait_for_timeout(1800)
        ancien = p5.locator("main").inner_text()
        ancien_url_propre = "#billet/" not in p5.url
        p5.goto(f"{URL}#accueil"); p5.wait_for_timeout(500); p5.goto(lien2); p5.wait_for_timeout(1800)
        qr3 = p5.get_attribute(".qr-pass", "data-qr") or ""
        # Liste des inscrits (048) : faire entrer, annuler l'entrée, bloquer, débloquer
        p5.goto(f"{URL}#event/cmci-nouvel-an-2027/organisateur"); p5.reload(); p5.wait_for_timeout(1500)
        p5.click("button[data-cle=orgOnglet][data-v=inscrits]"); p5.wait_for_timeout(1200)
        m_l = lambda: p5.locator("article.org-inscrit", has_text="Moussa")
        m_l().locator("button[data-action=org-entree][data-v='1']").click(); p5.wait_for_timeout(900)
        ent_ok = "Présent" in m_l().inner_text() and m_l().locator("button[data-action=org-entree][data-v='0']").count() == 1
        m_l().locator("button[data-action=org-entree][data-v='0']").click(); p5.wait_for_timeout(900)
        ann_ok = "Présent" not in m_l().inner_text()
        m_l().locator("button[data-action=org-bloquer][data-v='1']").click(); p5.wait_for_timeout(900)
        bl_ok = "Billet bloqué" in m_l().inner_text() and m_l().locator("button[data-action=org-entree][data-v='1']").is_disabled()
        m_l().locator("button[data-action=org-bloquer][data-v='0']").click(); p5.wait_for_timeout(900)
        deb_ok = "Billet bloqué" not in m_l().inner_text()
        p5.close()
        if not (ent_ok and ann_ok and bl_ok and deb_ok):
            echecs.append(f"liste des inscrits : faire entrer {ent_ok}, annuler {ann_ok}, bloquer {bl_ok}, débloquer {deb_ok}")
        else:
            print("ok  liste des inscrits : faire entrer, annuler l'entrée, bloquer et débloquer le billet")
        if not qr1.startswith("ODC|B|") or "#billet/" not in lien1 or not garder:
            echecs.append(f"billet retrouvable : lien personnel absent après inscription ({qr1[:20]!r}, {lien1[:60]!r}, {garder})")
        elif qr2 != qr1 or not url_propre:
            echecs.append(f"billet retrouvable : le lien ne remet pas le même QR sur l'appareil ({qr2[:20]!r}) ou l'adresse garde le jeton ({url_propre})")
        elif "#billet/" not in lien2 or lien2 == lien1 or "wa.me/32470999055" not in (wa or ""):
            echecs.append(f"billet retrouvable : renvoi par l'organisateur incorrect ({lien2[:60]!r}, {wa[:60] if wa else wa!r})")
        elif "pas valable" not in ancien or not ancien_url_propre:
            echecs.append(f"billet retrouvable : l'ancien lien marche encore ({ancien[:160]!r})")
        elif not qr3.startswith("ODC|B|") or qr3 == qr1:
            echecs.append(f"billet retrouvable : le nouveau lien n'affiche pas le nouveau QR ({qr3[:20]!r})")
        elif erreurs:
            echecs.append(f"billet retrouvable : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  billet retrouvable : lien personnel → même QR sur un autre appareil ; renvoi par l'organisateur (WhatsApp) → nouveau QR, ancien lien refusé")
        # Qualité (19/12) : liste paginée + export complet, page introuvable, recherche des organisations, billet annulé
        erreurs.clear()
        p7 = page.context.new_page(); p7.on("pageerror", lambda e: erreurs.append(str(e))); p7.route("**/js/config.js*", config_demo)
        p7.add_init_script("window.ODC_PAGE_DEMO = 1")
        p7.goto(f"{URL}#accueil"); p7.wait_for_timeout(600)
        p7.evaluate("""(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1')); d.staff = true; localStorage.setItem('odc_demo_v1', JSON.stringify(d)); })()""")
        p7.goto(f"{URL}#event/cmci-nouvel-an-2027/organisateur"); p7.reload(); p7.wait_for_timeout(1500)
        p7.click("button[data-cle=orgOnglet][data-v=inscrits]"); p7.wait_for_timeout(1200)
        n1 = p7.locator("article.org-inscrit").count(); plus = p7.locator("button[data-action=org-plus]").count()
        if plus: p7.click("button[data-action=org-plus]"); p7.wait_for_timeout(1000)
        n2 = p7.locator("article.org-inscrit").count()
        with p7.expect_download() as dl:
            p7.click("button[data-action=org-export]")
        lignes_csv = len(open(dl.value.path(), encoding="utf-8-sig").read().strip().splitlines()) - 1
        total = int((p7.locator(".note", has_text="affichées sur").first.inner_text().split("sur")[1].split(".")[0]).strip()) if p7.locator(".note", has_text="affichées sur").count() else n2
        # Billet annulé par l'organisateur : le pass ne montre plus de QR valable
        ref_m = p7.evaluate("(JSON.parse(localStorage.getItem('odc_parts')||'[]').find(x => x.prenom === 'Moussa') || {}).reference || ''")
        p7.goto(f"{URL}#accueil"); p7.wait_for_timeout(300)
        p7.goto(f"{URL}#zzz-page-inconnue"); p7.wait_for_timeout(800)
        t_inc = p7.locator("main").inner_text()
        p7.goto(f"{URL}#accueil"); p7.wait_for_timeout(1000)
        p7.fill("[data-hub=q]", "CMCI"); p7.wait_for_timeout(500)
        orgs_q = p7.locator("#hub-orgs-zone a.hub-org").count()
        p7.fill("[data-hub=q]", "zzzz"); p7.wait_for_timeout(500)
        orgs_vide = p7.locator("#hub-orgs-zone a.hub-org").count()
        # Billet annulé par l'organisateur alors qu'il est gardé sur ce téléphone
        annule_ok = False   # la référence de Moussa doit exister (billet gardé à l'étape précédente)
        if ref_m:
            p7.goto(f"{URL}#event/cmci-nouvel-an-2027/organisateur"); p7.reload(); p7.wait_for_timeout(1500)
            p7.click("button[data-cle=orgOnglet][data-v=inscrits]"); p7.wait_for_timeout(1000)
            p7.fill("form[data-form=org-recherche] [name=q]", ref_m); p7.click("form[data-form=org-recherche] button[type=submit]"); p7.wait_for_timeout(1000)
            p7.locator("article.org-inscrit", has_text=ref_m).locator("button[data-action=org-annuler-demande]").click(); p7.wait_for_timeout(300)
            p7.locator("button[data-action=org-annuler]").click(); p7.wait_for_timeout(1000)
            p7.goto(f"{URL}#event/cmci-nouvel-an-2027/pass"); p7.reload(); p7.wait_for_timeout(2000)
            t_pass = p7.locator("main").inner_text()
            annule_ok = "annulée par l'organisateur" in t_pass
        p7.close()
        if not annule_ok:
            echecs.append("billet annulé : le pass affiche encore le billet comme valable")
        if n1 != 1 or not plus or n2 != 2 or lignes_csv != total or total < 2:
            echecs.append(f"inscrits paginés : 1re page {n1}, bouton {plus}, après « suivantes » {n2}, export {lignes_csv}/{total}")
        elif "Page introuvable" not in t_inc:
            echecs.append(f"page inconnue : pas de message ({t_inc[:80]!r})")
        elif orgs_q < 1 or orgs_vide != 0:
            echecs.append(f"recherche des organisations : {orgs_q} pour « CMCI », {orgs_vide} pour « zzzz »")
        elif erreurs:
            echecs.append(f"qualité : erreur JavaScript : {erreurs[0]}")
        else:
            print(f"ok  qualité : inscrits par pages + export complet ({lignes_csv}), page introuvable, recherche des organisations")
        # Deux recherches identiques dont les réponses arrivent dans l'ordre inverse : la dernière demande gagne
        erreurs.clear()
        p8 = page.context.new_page(); p8.on("pageerror", lambda e: erreurs.append(str(e))); p8.route("**/js/config.js*", config_demo)
        p8.add_init_script("""(() => { let v; Object.defineProperty(window, 'ODC_DATA', { configurable: true,
          get() { return v; }, set(x) { const c = x.creer; x.creer = (...a) => { const d = c(...a); window.__D = d; return d; }; v = x; } }); })()""")
        p8.goto(f"{URL}#accueil"); p8.wait_for_timeout(600)
        p8.evaluate("""(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1')); d.staff = true; localStorage.setItem('odc_demo_v1', JSON.stringify(d)); })()""")
        p8.goto(f"{URL}#event/cmci-nouvel-an-2027/organisateur"); p8.reload(); p8.wait_for_timeout(1500)
        p8.click("button[data-cle=orgOnglet][data-v=inscrits]"); p8.wait_for_timeout(1000)
        # 1re demande « Moussa » : réponse retardée et FAUSSE (0 résultat) ; 2e demande identique : réponse normale
        p8.evaluate("""(() => { const vrai = window.__D.orgInscrits; let n = 0;
          window.__D.orgInscrits = async (...a) => { n += 1; if (n === 1) { await new Promise(r => setTimeout(r, 1500)); return { total: 0, lignes: [] }; } return vrai(...a); }; })()""")
        p8.fill("form[data-form=org-recherche] [name=q]", "Moussa"); p8.click("form[data-form=org-recherche] button[type=submit]"); p8.wait_for_timeout(150)
        p8.fill("form[data-form=org-recherche] [name=q]", "Moussa"); p8.click("form[data-form=org-recherche] button[type=submit]"); p8.wait_for_timeout(2500)
        n_res = p8.locator("article.org-inscrit").count()
        # Réseau coupé pendant « Chercher » : la liste déjà chargée reste affichée et cherchable
        p8.evaluate("""(() => { window.__D.orgInscrits = async () => { throw new Error('réseau'); }; })()""")
        p8.click("form[data-form=org-recherche] button[type=submit]"); p8.wait_for_timeout(900)
        p8.fill("form[data-form=org-recherche] [name=q]", "mous"); p8.wait_for_timeout(300)
        err_tardive = p8.locator("article.org-inscrit").count() != n_res
        p8.close()
        if err_tardive:
            echecs.append("recherche : une coupure de réseau pendant « Chercher » fait disparaître la liste")
        elif n_res < 1:
            echecs.append(f"recherche : une réponse ancienne a écrasé la plus récente ({n_res} résultat)")
        elif erreurs:
            echecs.append(f"recherche : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  recherche des inscrits : deux recherches identiques répondant dans le désordre → la dernière demande s'affiche")
        # Recherche des inscrits au fil de la saisie : nom complet, accents, téléphone, sans perdre le curseur
        erreurs.clear()
        pr = page.context.new_page(); pr.set_viewport_size({"width": 360, "height": 640})
        pr.on("pageerror", lambda e: erreurs.append(str(e))); pr.route("**/js/config.js*", config_demo)
        pr.add_init_script("""(() => { let v; Object.defineProperty(window, 'ODC_DATA', { configurable: true,
          get() { return v; }, set(x) { const c = x.creer; x.creer = (...a) => { const d = c(...a); window.__D = d; return d; }; v = x; } }); })()""")
        pr.goto(f"{URL}#accueil"); pr.wait_for_timeout(600)
        pr.evaluate("""(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1')); d.staff = true;
          const ev = d.evenements.find(e => e.slug === 'cmci-nouvel-an-2027');
          [['Élodie', "N'Test", '+32 470 11 22 33'], ['Paul', 'Élan-Essai', '+237 690 00 11 22']].forEach(([prenom, nom, telephone], i) =>
            d.participations.push({ id: 'rech' + i, reference: 'PAR-RECH' + i, evenement_id: ev.id, prenom, nom, telephone, email: 'rech' + i + '@exemple.org', personnes: 1, statut: 'inscrit', created_at: new Date().toISOString() }));
          localStorage.setItem('odc_demo_v1', JSON.stringify(d)); })()""")
        pr.goto(f"{URL}#event/cmci-nouvel-an-2027/organisateur"); pr.reload(); pr.wait_for_timeout(1500)
        pr.click("button[data-cle=orgOnglet][data-v=inscrits]"); pr.wait_for_timeout(1000)
        champ_r = "form[data-form=org-recherche] [name=q]"; noms_r = {}
        for saisie_r in ["elo", "n'test elodie", "elan essai", "0470112233", "zzzz"]:
            pr.fill(champ_r, ""); pr.click(champ_r); pr.keyboard.type(saisie_r); pr.wait_for_timeout(200)
            noms_r[saisie_r] = [t.strip() for t in pr.locator("article.org-inscrit b").all_inner_texts()]
        curseur_r = pr.evaluate("document.activeElement && document.activeElement.name") == "q"
        vide_r = pr.locator("#org-resultats").inner_text()
        pr.keyboard.press("Enter"); pr.wait_for_timeout(900)
        curseur_r = curseur_r and pr.evaluate("document.activeElement && document.activeElement.name") == "q" and pr.input_value(champ_r) == "zzzz"
        bs, bi = pr.locator("form[data-form=org-recherche] button").bounding_box(), pr.locator(champ_r).bounding_box()
        # Rechargement complet (après une annulation) qui échoue APRÈS une recherche plus récente : la liste reste affichée
        pr.fill(champ_r, "elan essai"); pr.wait_for_timeout(200)
        pr.evaluate("""(() => { const vrai = window.__D.orgTableau; window.__D.orgTableau = async () => { window.__appels = (window.__appels || 0) + 1; await new Promise(r => setTimeout(r, 1500)); window.__D.orgTableau = vrai; throw new Error('réseau'); }; })()""")
        pr.click("button[data-action=org-annuler-demande]"); pr.click("button[data-action=org-annuler]"); pr.wait_for_timeout(500)
        pr.fill(champ_r, "elodie"); pr.keyboard.press("Enter"); pr.wait_for_timeout(2200)
        ancien_ok = pr.evaluate("window.__appels || 0") == 1 and pr.locator("article.org-inscrit").count() == 1 and "Connexion impossible" not in pr.inner_text("main")
        pr.close()
        if not ancien_ok:
            echecs.append("recherche : l'échec d'un ancien chargement complet masque la liste d'une recherche plus récente")
        elodie = lambda c: len(noms_r[c]) == 1 and noms_r[c][0].startswith("Élodie")
        if not (noms_r["elo"][:1] and noms_r["elo"][0].startswith("Élodie") and elodie("n'test elodie") and elodie("0470112233") and len(noms_r["elan essai"]) == 1 and not noms_r["zzzz"]):
            echecs.append(f"recherche au fil de la saisie : {noms_r}")
        elif not curseur_r or "Aucun invité trouvé" not in vide_r or abs(bs["y"] - bi["y"]) > 6:
            echecs.append(f"recherche au fil de la saisie : curseur {curseur_r}, message {vide_r[:60]!r}, champ et bouton alignés {bs['y']}/{bi['y']}")
        elif erreurs:
            echecs.append(f"recherche au fil de la saisie : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  recherche des inscrits au fil de la saisie : nom complet, accents, téléphone, curseur gardé")
        # Activer / désactiver un événement (équipe) : confirmation, page publique fermée puis rétablie, inscriptions gardées
        erreurs.clear()
        pa = page.context.new_page(); pa.set_viewport_size({"width": 360, "height": 640})
        pa.on("pageerror", lambda e: erreurs.append(str(e))); pa.route("**/js/config.js*", config_demo)
        pa.goto(f"{URL}#accueil"); pa.wait_for_timeout(600)
        pa.evaluate("""(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1')); d.staff = true; localStorage.setItem('odc_demo_v1', JSON.stringify(d)); })()""")
        etat_ev = lambda: pa.evaluate("""(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1')); const e = d.evenements.find(x => x.slug === 'cmci-nouvel-an-2027');
          const { publie, ...reste } = e; return [publie, d.participations.filter(p => p.evenement_id === e.id).length, JSON.stringify(Object.entries(reste).filter(([, v]) => v !== null && v !== 0 && v !== undefined).sort())]; })()""")
        pa.goto(f"{URL}#parametres"); pa.reload(); pa.wait_for_timeout(1200)
        avant = etat_ev(); pa.click("button[data-action=param-evenements]"); pa.wait_for_timeout(2500)
        carte_a = lambda: pa.locator("article.adm-ev", has_text="Soirée du Nouvel An 2027")
        carte_a().locator("button[data-action=ev-actif-demande]").click(); pa.wait_for_timeout(300)
        attend_confirmation = etat_ev()[0] is True
        carte_a().locator("button[data-action=ev-actif]").click(); pa.wait_for_timeout(2500)
        coupe = etat_ev(); badge_off = "Désactivé" in carte_a().inner_text()
        pv = page.context.new_page(); pv.route("**/js/config.js*", config_demo)
        pv.goto(f"{URL}#event/cmci-nouvel-an-2027"); pv.wait_for_timeout(1800); ferme = "Soirée du Nouvel An" not in pv.inner_text("main"); pv.close()
        carte_a().locator("button[data-action=ev-actif-demande]").click(); pa.wait_for_timeout(300)
        carte_a().locator("button[data-action=ev-actif]").click(); pa.wait_for_timeout(2500)
        apres = etat_ev()
        pv = page.context.new_page(); pv.route("**/js/config.js*", config_demo)
        pv.goto(f"{URL}#event/cmci-nouvel-an-2027"); pv.wait_for_timeout(1800); rouvert = "Soirée du Nouvel An" in pv.inner_text("main"); pv.close()
        pa.close()
        if not (attend_confirmation and coupe[0] is False and badge_off and ferme and rouvert and apres == avant):
            echecs.append(f"activer / désactiver : confirmation {attend_confirmation}, désactivé {coupe[0]}, badge {badge_off}, page fermée {ferme}, rouverte {rouvert}, fiche identique {apres == avant}")
        elif erreurs:
            echecs.append(f"activer / désactiver : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  événement désactivé puis réactivé par l'équipe : page fermée puis rétablie, fiche et inscriptions gardées")
        # Tableau de bord (034) : taux de présence, courbe par jour, arrivées par heure, rapport sans données personnelles
        erreurs.clear()
        p9 = page.context.new_page(); p9.on("pageerror", lambda e: erreurs.append(str(e))); p9.route("**/js/config.js*", config_demo)
        p9.add_init_script("""(() => { let v; Object.defineProperty(window, 'ODC_DATA', { configurable: true,
          get() { return v; }, set(x) { const c = x.creer; x.creer = (...a) => { const d = c(...a); window.__D = d; return d; }; v = x; } }); })()""")
        p9.goto(f"{URL}#accueil"); p9.wait_for_timeout(600)
        prenoms = p9.evaluate("""(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1')); d.staff = true;
          const ev = d.evenements.find(e => e.slug === 'cmci-nouvel-an-2027');
          const ps = d.participations.filter(p => p.evenement_id === ev.id && p.statut !== 'annule');
          const j = new Date(); j.setHours(12, 0, 0, 0); const avant = new Date(j); avant.setDate(avant.getDate() - 3);
          const arr = new Date(); arr.setHours(10, 15, 0, 0);
          if (ps[0]) { ps[0].created_at = avant.toISOString(); ps[0].arrivee_le = arr.toISOString(); }
          localStorage.setItem('odc_demo_v1', JSON.stringify(d));
          return ps.map(p => [p.prenom, p.telephone]); })()""")
        p9.goto(f"{URL}#event/cmci-nouvel-an-2027/organisateur"); p9.reload(); p9.wait_for_timeout(1800)
        t_tab = p9.locator("main").inner_text()
        rapport_txt = ""
        if p9.locator("button[data-action=org-rapport]").count():
            with p9.context.expect_page() as pop:
                p9.click("button[data-action=org-rapport]")
            r = pop.value; r.wait_for_load_state(); rapport_txt = r.locator("body").inner_text(); r.close()
        # Statistiques en panne : le tableau reste affiché, sans la section
        p9.evaluate("(() => { window.__D.orgStatistiques = async () => { throw new Error('panne'); }; })()")
        p9.click("button[data-action=org-actualiser]"); p9.wait_for_timeout(1500)
        t_panne = p9.locator("main").inner_text()
        p9.close()
        fuite = [x for pr in prenoms for x in pr if x and x in rapport_txt]
        if "taux de présence" not in t_tab or "Personnes inscrites par jour" not in t_tab or "pic à 10 h" not in t_tab:
            echecs.append(f"tableau de bord : section incomplète ({t_tab[200:1200]!r} / {prenoms})")
        elif "Chiffres agrégés uniquement" not in rapport_txt or "taux de présence" not in rapport_txt:
            echecs.append(f"rapport partenaires : contenu absent ({rapport_txt[:200]!r})")
        elif fuite:
            echecs.append(f"rapport partenaires : donnée personnelle exposée ({fuite[:2]})")
        elif "personnes inscrites" not in t_panne or "taux de présence" in t_panne:
            echecs.append("tableau de bord : une panne des statistiques casse le tableau")
        elif erreurs:
            echecs.append(f"tableau de bord : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  tableau de bord : taux de présence, courbe par jour, arrivées par heure, rapport partenaires sans donnée personnelle ; panne des statistiques sans effet sur le tableau")
        # Visuel CMCI (035) : phrase de l'organisateur « JE SERAI LÀ ! », pas de choix invité / invitée, logo dessiné, image exportable
        erreurs.clear()
        p10 = page.context.new_page(); p10.on("pageerror", lambda e: erreurs.append(str(e))); p10.route("**/js/config.js*", config_demo)
        p10.goto(f"{URL}#event/cmci-nouvel-an-2027/cadre"); p10.wait_for_timeout(2500)
        t_cadre = p10.locator("main").inner_text(); genre_cmci = p10.locator("button[data-action=cadre-genre]").count()
        # Bouton « Touchez ici pour ajouter votre photo » au centre du rond : visible sans photo, disparaît après
        ajout_avant = p10.is_visible(".cadre-ajout")
        with p10.expect_file_chooser() as fc:
            p10.click(".cadre-ajout")
        fc.value.set_files("images/hero-accueil.webp"); p10.wait_for_timeout(1200)
        ajout_apres = p10.is_visible(".cadre-ajout")
        exportable = p10.evaluate("""(() => { try { return document.getElementById('cadre-canvas').toDataURL('image/jpeg', 0.5).length > 10000; } catch (e) { return 'tainted: ' + e.message; } })()""")
        logo_px = p10.evaluate("""(() => { const c = document.getElementById('cadre-canvas').getContext('2d'); const d = c.getImageData(470, 40, 140, 100).data;
          let or = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i + 1] > 110 && d[i + 2] < 120) or++; return or; })()""")
        polices_ok = p10.evaluate("""(async () => { await document.fonts.ready; return ['italic 700 40px "ODC Playfair"', '700 40px "ODC Playfair"', '800 40px "ODC Inter"', '500 40px "ODC Inter"']
          .every(f => document.fonts.check(f) && [...document.fonts].some(x => x.status === 'loaded' && f.includes(x.family.replace(/"/g, '')))); })()""")
        # Bandeau contact en bas (036) : liseré doré et texte blanc présents sous la carte QR
        contact_px = p10.evaluate("""(() => { const d = document.getElementById('cadre-canvas').getContext('2d').getImageData(300, 1828, 600, 30).data;
          let blanc = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 230 && d[i + 1] > 230 && d[i + 2] > 230) blanc++; return blanc; })()""")
        p10.goto(f"{URL}#event/soiree-noel-amis-2026/pass"); p10.wait_for_timeout(1200)
        noel_futur(p10)
        f10 = p10.locator("form[data-form=participation]")
        if f10.count():
            f10.locator("[name=prenom]").fill("Iva"); f10.locator("[name=nom]").fill("Genre"); f10.locator("[name=telephone]").fill("+32470999066"); email_si_vide(f10)
            f10.locator("[name=consentement]").check(); f10.locator("button[type=submit]").click(); p10.wait_for_timeout(1500)
        p10.goto(f"{URL}#event/soiree-noel-amis-2026/cadre"); p10.wait_for_timeout(1500)
        genre_autre = p10.locator("button[data-action=cadre-genre]").count()
        p10.close()
        if "JE SERAI LÀ !" not in t_cadre or genre_cmci:
            echecs.append(f"visuel CMCI : phrase ou choix de genre incorrects ({genre_cmci} boutons, {t_cadre[:120]!r})")
        elif not ajout_avant or ajout_apres:
            echecs.append(f"visuel : bouton « ajouter votre photo » mal affiché (avant={ajout_avant}, après={ajout_apres})")
        elif contact_px < 300:
            echecs.append(f"visuel CMCI : bandeau contact absent ({contact_px} pixels de texte)")
        elif not polices_ok:
            echecs.append("visuel CMCI : polices Playfair Display / Inter non chargées")
        elif exportable is not True:
            echecs.append(f"visuel CMCI : image non exportable ({exportable})")
        elif logo_px < 200:
            echecs.append(f"visuel CMCI : logo absent en haut du visuel ({logo_px} pixels dorés)")
        elif genre_autre != 2:
            echecs.append(f"visuel : les autres soirées perdent le choix invité / invitée ({genre_autre})")
        elif erreurs:
            echecs.append(f"visuel CMCI : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  visuel CMCI : « JE SERAI LÀ ! », bouton photo au centre, contact, logo, polices de l'affiche, image exportable ; les autres soirées gardent invité / invitée")
        # Double authentification à la volée (037) : le serveur exige le code → fenêtre, code vérifié, action relancée ; « Annuler » n'exécute rien
        erreurs.clear()
        p11 = page.context.new_page(); p11.on("pageerror", lambda e: erreurs.append(str(e))); p11.route("**/js/config.js*", config_demo)
        p11.add_init_script("""(() => { let v; Object.defineProperty(window, 'ODC_DATA', { configurable: true,
          get() { return v; }, set(x) { const c = x.creer; x.creer = (...a) => { const d = c(...a); window.__D = d; return d; }; v = x; } }); })()""")
        p11.goto(f"{URL}#accueil"); p11.wait_for_timeout(500)
        p11.evaluate("(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1') || '{}'); d.staff = true; localStorage.setItem('odc_demo_v1', JSON.stringify(d)); })()")
        p11.goto(f"{URL}#admin"); p11.reload(); p11.wait_for_timeout(1800)
        p11.evaluate("""(() => { const D = window.__D; window.__mfa = { codes: [], appels: 0, frais: false };
          const vrai = D.majFonds.bind(D);
          D.confirmerMfa = async (c) => { window.__mfa.codes.push(c); window.__mfa.frais = true; };
          D.majFonds = async (...a) => { window.__mfa.appels++; if (!window.__mfa.frais) throw new Error('Cette action exige la double authentification (MFA).'); return vrai(...a); }; })()""")
        p11.click('button[data-action="adm-onglet"][data-k="fonds"]'); p11.wait_for_timeout(500)
        f11 = p11.locator('form[data-form="fonds"]')
        f11.locator('[name=collecte]').fill('4321'); f11.locator('button[type=submit]').click(); p11.wait_for_timeout(700)
        fenetre = p11.is_visible('.mfa-boite')
        p11.fill('.mfa-boite input[name=code_mfa]', '12'); p11.click('.mfa-boite button[type=submit]'); p11.wait_for_timeout(200)
        code_court = p11.is_visible('.mfa-boite') and p11.is_visible('.mfa-boite .erreur')
        p11.fill('.mfa-boite input[name=code_mfa]', '123456'); p11.click('.mfa-boite button[type=submit]'); p11.wait_for_timeout(1500)
        etat = p11.evaluate("(() => ({ ...window.__mfa, fenetre: !!document.querySelector('.mfa-boite'), collecte: (JSON.parse(localStorage.getItem('odc_demo_v1')).fonds || {}).collecte }))()")
        # Annuler : rien n'est exécuté, message clair
        p11.evaluate("(() => { window.__mfa.frais = false; window.__mfa.appels = 0; })()")
        f11.locator('[name=collecte]').fill('9999'); f11.locator('button[type=submit]').click(); p11.wait_for_timeout(700)
        p11.click('.mfa-boite [data-mfa-non]'); p11.wait_for_timeout(600)
        annule = p11.evaluate("(() => ({ appels: window.__mfa.appels, fenetre: !!document.querySelector('.mfa-boite'), collecte: (JSON.parse(localStorage.getItem('odc_demo_v1')).fonds || {}).collecte, texte: document.body.innerText }))()")
        # Pas encore de double authentification : elle s'active dans la fenêtre, puis l'action repart
        p11.evaluate("(() => { const D = window.__D; window.__mfa.frais = false; D.etatMfa = async () => ({ actif: false }); D.activerMfaFin = async (id, c) => { if (!/^\\d{6}$/.test(c)) throw Object.assign(new Error('Le code a 6 chiffres.'), { utilisateur: true }); window.__mfa.frais = true; }; })()")
        f11.locator('[name=collecte]').fill('5555'); f11.locator('button[type=submit]').click(); p11.wait_for_timeout(800)
        activ_titre = p11.locator('.mfa-boite #mfa-titre').inner_text() if p11.locator('.mfa-boite').count() else ''
        activ_cle = p11.locator('.mfa-boite input[readonly]').input_value() if p11.locator('.mfa-boite input[readonly]').count() else ''
        p11.fill('.mfa-boite input[name=code_mfa]', '654321'); p11.click('.mfa-boite button[type=submit]'); p11.wait_for_timeout(1500)
        activ = p11.evaluate("(() => ({ fenetre: !!document.querySelector('.mfa-boite'), collecte: (JSON.parse(localStorage.getItem('odc_demo_v1')).fonds || {}).collecte }))()")
        p11.close()
        if 'Activer' not in activ_titre or not activ_cle or activ['fenetre'] or str(activ['collecte']) != '5555':
            echecs.append(f"double authentification : activation dans l'appli incorrecte ({activ_titre!r}, clé {activ_cle!r}, {activ})")
        else:
            print("ok  double authentification : activée dans l'appli (QR/clé + code), puis l'action repart")
        if not fenetre or not code_court:
            echecs.append(f"MFA : fenêtre absente ou code court accepté (fenêtre={fenetre}, contrôle={code_court})")
        elif etat["codes"] != ["123456"] or etat["appels"] != 2 or etat["fenetre"] or etat["collecte"] != 4321:
            echecs.append(f"MFA : code non vérifié ou action non relancée ({etat})")
        elif annule["appels"] != 1 or annule["fenetre"] or annule["collecte"] != 4321 or "Action annulée" not in annule["texte"]:
            echecs.append(f"MFA : « Annuler » mal géré ({ {k: annule[k] for k in ('appels', 'fenetre', 'collecte')} })")
        elif erreurs:
            echecs.append(f"MFA : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  double authentification : fenêtre de code, code vérifié puis action relancée une fois ; « Annuler » n'exécute rien")
        # Ancienne inscription sans QR (avant les billets) : jamais présentée comme « inscrit », retirable du téléphone
        erreurs = []
        p12 = page.context.new_page(); p12.on("pageerror", lambda e: erreurs.append(str(e))); p12.route("**/js/config.js*", config_demo)
        p12.goto(f"{URL}#accueil"); p12.wait_for_timeout(800)
        p12.evaluate("""localStorage.setItem('odc_parts', JSON.stringify([{ reference: 'PAR-OLD001', jeton: null, personnes: 1, prenom: 'Ancien', evenement_id: 'ev-cmci-2027', titre: 'Soirée du Nouvel An 2027' }]))""")
        p12.goto(f"{URL}#event/cmci-nouvel-an-2027/pass"); p12.reload(); p12.wait_for_timeout(1500)
        t_avant = p12.inner_text('main')
        formulaire = p12.is_visible('form[data-form=participation]')
        p12.click('[data-action=oublier-billet][data-ref=PAR-OLD001]'); p12.wait_for_timeout(700)
        apres = p12.evaluate("(() => ({ parts: JSON.parse(localStorage.getItem('odc_parts') || '[]').length, texte: document.querySelector('main').innerText }))()")
        p12.close()
        if "Vous êtes inscrit" in t_avant or "Ancienne inscription sans QR code" not in t_avant or not formulaire:
            echecs.append("Ancienne inscription sans QR : présentée comme valable ou formulaire absent")
        elif apres["parts"] != 0 or "PAR-OLD001" in apres["texte"]:
            echecs.append(f"Ancienne inscription : « Retirer de ce téléphone » sans effet ({apres['parts']})")
        elif erreurs:
            echecs.append(f"Ancienne inscription : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  ancienne inscription sans QR : signalée comme non valable (pas « inscrit »), formulaire proposé, retirable du téléphone")
        # Profil général : rien de propre au 10 KM ; « Mes inscriptions » liste tous les événements et ouvre le pass dans l'événement
        erreurs = []
        p13 = page.context.new_page(); p13.on("pageerror", lambda e: erreurs.append(str(e))); p13.route("**/js/config.js*", config_demo)
        p13.goto(f"{URL}#accueil"); p13.wait_for_timeout(800)
        p13.evaluate("""(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1'));
          d.participations.push({ id: 'p-pro-1', reference: 'PAR-PRO001', evenement_id: 'ev-cmci-2027', prenom: 'Awa', nom: 'T', telephone: '+32470000001', personnes: 1, statut: 'inscrit', jeton_demo: 'a'.repeat(64), created_at: new Date().toISOString() },
                                { id: 'p-pro-2', reference: 'PAR-PRO002', evenement_id: 'ev-cmci-2027', prenom: 'Awa', nom: 'T', telephone: '+32470000001', personnes: 1, statut: 'annule', jeton_demo: 'b'.repeat(64), created_at: new Date().toISOString() });
          localStorage.setItem('odc_demo_v1', JSON.stringify(d));
          localStorage.setItem('odc_parts', JSON.stringify([{ reference: 'PAR-PRO001', jeton: 'a'.repeat(64), personnes: 1, prenom: 'Awa', evenement_id: 'ev-cmci-2027', titre: 'Soirée du Nouvel An 2027' },
                                                           { reference: 'PAR-PRO002', jeton: 'b'.repeat(64), personnes: 1, prenom: 'Awa', evenement_id: 'ev-cmci-2027', titre: 'Soirée du Nouvel An 2027' }]));
          localStorage.setItem('odc_mes', JSON.stringify([{ reference: 'ODY-PRO001', telephone: '+237690000001', prenom: 'Awa' }])); })()""")
        p13.goto(f"{URL}#profil"); p13.reload(); p13.wait_for_timeout(1200)
        t_profil = p13.inner_text('main'); menu = p13.eval_on_selector_all('.menu-profil a', "l => l.map(a => a.getAttribute('href'))")
        p13.click('.menu-profil a[href="#inscriptions"]'); p13.wait_for_timeout(1500)   # sans passer par l'événement
        t_liste = p13.inner_text('main'); liens = p13.eval_on_selector_all('main a.carte', "l => l.map(a => a.getAttribute('href'))")
        notes = p13.evaluate("(() => Object.fromEntries([...document.querySelectorAll('main a.carte')].map(a => { const t = a.querySelector('.note').innerText; return [t.split(' · ')[0], t]; })))()")
        p13.close()
        if "Coureur –" in t_profil or "#dossard" in menu or "#resultats" in menu or "#inscriptions" not in menu:
            echecs.append(f"Profil : encore propre au 10 KM ({menu})")
        elif "PAR-PRO001" not in t_liste or "ODY-PRO001" not in t_liste or "#event/cmci-nouvel-an-2027/pass" not in liens:
            echecs.append(f"Mes inscriptions : liste incomplète ({liens})")
        elif "plus valable" not in notes.get("PAR-PRO002", "") or "plus valable" in notes.get("PAR-PRO001", "") or "vérification" in str(notes):
            echecs.append(f"Mes inscriptions : état des billets non vérifié depuis la liste ({notes})")
        elif erreurs:
            echecs.append(f"Profil : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  profil général (pas de dossard / 10 KM) ; « Mes inscriptions » liste course et billets, chaque ligne ouvre le pass dans son événement ; billet annulé signalé sans ouvrir l'événement")
        # Quiz (revue 1 n°79, migration 057) : la page ne contient plus les bonnes réponses ; correction après le choix
        erreurs = []
        pq = page.context.new_page(); pq.on("pageerror", lambda e: erreurs.append(str(e))); pq.route("**/js/config.js*", config_demo)
        pq.goto(f"{URL}#formations"); pq.reload(); pq.wait_for_timeout(1500)
        pq.click('[data-action=ouvrir-contenu][data-id=exc-2]'); pq.wait_for_timeout(1000)
        pq.click('[data-action=quiz-rep][data-k="0"]'); pq.wait_for_timeout(1200)
        bilan_q = pq.evaluate("({ info: !!document.querySelector('main .info[role=status]'), bonne: document.querySelectorAll('main .reponse.bonne').length, bloques: document.querySelectorAll('main .reponse[disabled]').length })")
        pq.close()
        if not bilan_q["info"] or bilan_q["bonne"] != 1 or bilan_q["bloques"] < 2:
            echecs.append(f"Quiz : correction après la réponse absente ({bilan_q})")
        elif erreurs:
            echecs.append(f"Quiz : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  quiz corrigé après le choix (bonne réponse absente de la liste publique)")
        # Trouver un événement : recherche, filtres, ouverture d'un événement ; version ordinateur
        erreurs = []
        p14 = nav.new_page(viewport={"width": 1366, "height": 860}); p14.on("pageerror", lambda e: erreurs.append(str(e))); p14.route("**/js/config.js*", config_demo)
        p14.goto(f"{URL}#explorer"); p14.wait_for_timeout(1500)
        n_tout = p14.locator(".ex-carte").count()
        p14.fill("input[data-ex=exQ]", "nouvel an"); p14.wait_for_timeout(300)
        n_q = p14.locator(".ex-carte").count()
        p14.fill("input[data-ex=exQ]", ""); p14.select_option("select[data-ex=exType]", "hackathon"); p14.wait_for_timeout(300)
        types = p14.eval_on_selector_all(".ex-type", "e => [...new Set(e.map(x => x.textContent))]")
        barre = p14.is_visible(".pc-barre"); onglets_haut = p14.evaluate("document.querySelector('.tabs').getBoundingClientRect().top < 200")
        p14.select_option("select[data-ex=exType]", ""); p14.fill(".pc-cherche input", "Yaoundé"); p14.press(".pc-cherche input", "Enter"); p14.wait_for_timeout(400)
        n_pc = p14.locator(".ex-carte").count(); villes = p14.eval_on_selector_all(".ex-lieu", "e => e.map(x => x.textContent).join(' | ')")
        p14.locator(".ex-carte").first.click(); p14.wait_for_timeout(800); h = p14.evaluate("location.hash")
        p14.set_viewport_size({"width": 400, "height": 860}); p14.wait_for_timeout(200); barre_mobile = p14.is_visible(".pc-barre")
        p14.goto(f"{URL}#carte"); p14.wait_for_timeout(900)
        carte_gen = p14.locator("#panneau-position").count() == 0 and p14.locator("button[data-k=coureurs]").count() == 0 and p14.locator("#trace path, path#trace[stroke='#f7c51e']").count() == 0
        p14.click("button[data-action=carte-pres]"); p14.wait_for_timeout(700)
        carte_pres = "km" in p14.inner_text("main") and p14.locator("button.ev").count() >= 3
        p14.goto(f"{URL}#suivi"); p14.wait_for_timeout(900)
        carte_10 = p14.locator("#panneau-position").count() == 1 and p14.locator("path#trace[stroke='#f7c51e']").count() == 1
        # Compte personnel : création, inscription à un événement, déconnexion, reconnexion → billet et QR retrouvés
        p14.goto(f"{URL}#compte"); p14.wait_for_timeout(700)
        p14.fill("form[data-form=compte-creer] input[name=prenom]", "Awa"); p14.fill("form[data-form=compte-creer] input[name=nom]", "Compte")
        p14.fill("form[data-form=compte-creer] input[name=email]", "awa@exemple.be"); p14.fill("form[data-form=compte-creer] input[name=mdp]", "motdepasse4567")
        p14.fill("form[data-form=compte-creer] input[name=telephone]", "+32470555123")
        p14.check("form[data-form=compte-creer] input[name=consentement]"); p14.click("form[data-form=compte-creer] button[type=submit]"); p14.wait_for_url("**#profil", timeout=8000); p14.wait_for_timeout(500)
        cpt_cree = "awa@exemple.be" in p14.inner_text("main")
        p14.goto(f"{URL}#event/cmci-nouvel-an-2027/pass"); p14.wait_for_timeout(1200)
        f = "form[data-form=participation]"
        if p14.locator(f).count():
            p14.fill(f + " input[name=nom]", "Compte"); p14.fill(f + " input[name=prenom]", "Awa"); p14.fill(f + " input[name=telephone]", "+32470450001")
            p14.check(f + " input[name=consentement]"); p14.click(f + " button[type=submit]"); p14.wait_for_timeout(1500)
        ref_avant = p14.evaluate("(JSON.parse(localStorage.getItem('odc_parts')||'[]')[0]||{}).reference")
        p14.goto(f"{URL}#profil"); p14.wait_for_timeout(800); p14.click("button[data-action=compte-sortir]"); p14.wait_for_timeout(900)
        vide_apres = p14.evaluate("JSON.parse(localStorage.getItem('odc_parts')||'[]').filter(p=>p.reference==='%s').length" % ref_avant) == 0
        p14.goto(f"{URL}#connexion"); p14.wait_for_timeout(700)
        p14.fill("form[data-form=compte-connexion] input[name=email]", "awa@exemple.be"); p14.fill("form[data-form=compte-connexion] input[name=mdp]", "motdepasse4567")
        p14.click("form[data-form=compte-connexion] button[type=submit]"); p14.wait_for_url("**#profil", timeout=8000); p14.wait_for_timeout(500)
        retrouve = p14.evaluate("JSON.parse(localStorage.getItem('odc_parts')||'[]').some(p=>p.reference==='%s' && p.jeton && p.jeton.length===64)" % ref_avant)
        # Paramètres du compte : modifier ses informations et son mot de passe
        p14.goto(f"{URL}#parametres"); p14.wait_for_timeout(900)
        p14.fill("form[data-form=mon-profil] input[name=ville]", "Liège"); p14.click("form[data-form=mon-profil] button[type=submit]"); p14.wait_for_timeout(900)
        ville_ok = p14.evaluate("(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1')); return ((d.comptes || {})['awa@exemple.be'] || {}).profil?.ville; })()") == "Liège"
        p14.evaluate("document.querySelector('form[data-form=mon-mdp]').closest('details').open = true")
        p14.fill("form[data-form=mon-mdp] input[name=ancien]", "motdepasse4567"); p14.fill("form[data-form=mon-mdp] input[name=mdp]", "nouveau45678989"); p14.fill("form[data-form=mon-mdp] input[name=mdp2]", "nouveau45678989")
        p14.evaluate("document.querySelector('form[data-form=mon-mdp]').requestSubmit()"); p14.wait_for_timeout(900)
        mdp_ok = p14.evaluate("(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1')); return ((d.comptes || {})['awa@exemple.be'] || {}).mdp; })()") == "nouveau45678989"
        if not (ville_ok and mdp_ok):
            echecs.append(f"compte : modification des informations ({ville_ok}) ou du mot de passe ({mdp_ok}) sans effet")
        else:
            print("ok  compte : informations et mot de passe modifiables dans Paramètres")
        # Déconnexion depuis l'accueil des invités : le compte et ses billets quittent aussi l'appareil
        p14.goto(f"{URL}#event/cmci-nouvel-an-2027/pointage"); p14.wait_for_timeout(1000)
        if p14.locator("form[data-form=connexion-pointage]").count():   # connexion de l'équipe d'accueil (démo)
            p14.fill("form[data-form=connexion-pointage] input[name=email]", "accueil@exemple.org"); p14.fill("form[data-form=connexion-pointage] input[name=mdp]", "odyssee2027")
            p14.click("form[data-form=connexion-pointage] button[type=submit]"); p14.wait_for_timeout(1200)
        bouton_sortie = p14.locator("button[data-action=pt-deconnexion]").count() == 1
        if bouton_sortie: p14.click("button[data-action=pt-deconnexion]"); p14.wait_for_timeout(900)
        p14.goto(f"{URL}#profil"); p14.wait_for_timeout(900)
        sortie_equipe = bouton_sortie and "awa@exemple.be" not in p14.inner_text("main")
        compte_ok = bool(cpt_cree and ref_avant and vide_apres and retrouve and sortie_equipe)
        p14.goto(f"{URL}#creer"); p14.wait_for_timeout(900)
        creer_ok = p14.locator("form[data-form=cre-connexion]").count() == 1 and p14.locator("[data-action=cre-demande]").count() == 1
        p14.close()
        if not n_tout or n_q != 1 or types != ["Hackathon"] or not n_pc or "Yaoundé" not in villes:
            echecs.append(f"Trouver un événement : recherche ou filtres incorrects ({n_tout}, {n_q}, {types}, {n_pc}, {villes})")
        elif not h.startswith("#event") and h != "#evenement":
            echecs.append(f"Trouver un événement : la carte n'ouvre pas l'événement ({h})")
        elif not barre or not onglets_haut or barre_mobile:
            echecs.append(f"Version ordinateur : barre {barre}, onglets en haut {onglets_haut}, barre visible sur téléphone {barre_mobile}")
        elif not (carte_gen and carte_pres and carte_10):
            echecs.append(f"cartes : générale sans 10 KM {carte_gen}, autour de moi {carte_pres}, carte du 10 KM {carte_10}")
        elif not compte_ok:
            echecs.append(f"compte personnel : créé {cpt_cree}, billet {ref_avant}, retiré à la déconnexion {vide_apres}, retrouvé à la reconnexion {retrouve}, sorti avec l'équipe {sortie_equipe}")
        elif not creer_ok:
            echecs.append("Créer un événement (#creer) : ni connexion ni demande d'espace proposées")
        elif erreurs:
            echecs.append(f"Trouver un événement : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  « Trouver un événement » : recherche, filtres, recherche de la barre ordinateur, ouverture ; version ordinateur (barre en haut) et téléphone inchangé")
        # Organisateur : modifier l'événement, date limite dépassée → inscriptions closes ; dupliquer ; agenda (.ics)
        erreurs.clear()
        p15 = nav.new_context(viewport={"width": 390, "height": 844}, service_workers="block", accept_downloads=True).new_page()
        p15.on("pageerror", lambda e: erreurs.append(str(e))); p15.route("**/js/config.js*", config_demo)
        p15.goto(f"{URL}#accueil"); p15.wait_for_timeout(600)
        p15.evaluate("(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1') || '{}'); d.staff = true; localStorage.setItem('odc_demo_v1', JSON.stringify(d)); })()")
        p15.goto(f"{URL}#event/soiree-noel-amis-2026/organisateur"); p15.reload(); p15.wait_for_timeout(1800)
        noel_futur(p15)
        p15.click("button[data-cle=orgOnglet][data-v=espace]"); p15.wait_for_timeout(600)
        fe = p15.locator("form[data-form=org-evenement]")
        mod_form = fe.count() == 1
        if mod_form:
            from datetime import date, timedelta
            futur = (date.today() + timedelta(days=20)).isoformat()
            fe.locator("[name=titre]").fill("Soirée modifiée"); fe.locator("[name=date_debut]").fill(futur)
            hier = (date.today() - timedelta(days=1)).isoformat() + "T10:00"
            fe.locator("[name=inscriptions_fin]").fill(hier); fe.locator("button[type=submit]").click(); p15.wait_for_timeout(1500)
        p15.goto(f"{URL}#event/soiree-noel-amis-2026/pass"); p15.wait_for_timeout(1500)
        noel_futur(p15)
        txt15 = p15.inner_text("#vue")
        closes = "inscriptions sont closes" in txt15 and p15.locator("form[data-form=participation]").count() == 0
        titre_ok = "Soirée modifiée" in txt15
        p15.goto(f"{URL}#event/soiree-noel-amis-2026"); p15.wait_for_timeout(1200)
        ics_txt = ""
        if p15.locator("button[data-action=ajouter-agenda]").count():
            with p15.expect_download() as dl:
                p15.click("button[data-action=ajouter-agenda]")
            ics_txt = open(dl.value.path(), encoding="utf-8").read()
        p15.goto(f"{URL}#event/soiree-noel-amis-2026/organisateur"); p15.wait_for_timeout(1500)
        p15.click("button[data-cle=orgOnglet][data-v=espace]"); p15.wait_for_timeout(600)
        nb_avant = p15.evaluate("JSON.parse(localStorage.getItem('odc_demo_v1')).evenements.length")
        p15.evaluate("document.querySelector('form[data-form=org-dupliquer]').closest('details').open = true")
        p15.fill("form[data-form=org-dupliquer] [name=date_debut]", (date.today() + timedelta(days=60)).isoformat())
        p15.evaluate("document.querySelector('form[data-form=org-dupliquer]').requestSubmit()"); p15.wait_for_timeout(1800)
        nb_apres = p15.evaluate("JSON.parse(localStorage.getItem('odc_demo_v1')).evenements.length")
        h15 = p15.evaluate("location.hash")
        p15.close()
        if not mod_form or not titre_ok or not closes:
            echecs.append(f"organisateur : modification ({mod_form}, titre {titre_ok}) ou date limite ({closes}) sans effet")
        elif "BEGIN:VCALENDAR" not in ics_txt or "SUMMARY:Soirée modifiée" not in ics_txt:
            echecs.append(f"agenda : fichier .ics incorrect ({ics_txt[:120]!r})")
        elif nb_apres != nb_avant + 1 or not h15.endswith("/organisateur") or "soiree-noel-amis-2026/" in h15:
            echecs.append(f"organisateur : duplication ({nb_avant} → {nb_apres}, {h15})")
        elif erreurs:
            echecs.append(f"organisateur : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  organisateur : modifier l'événement, date limite (inscriptions closes), dupliquer ; ajout à l'agenda (.ics)")
        # Lot 12 : recherche de la page Événements, groupe WhatsApp et programme sur la page d'un événement
        erreurs = []
        p16 = nav.new_context(viewport={"width": 390, "height": 844}, service_workers="block").new_page()
        p16.on("pageerror", lambda e: erreurs.append(str(e))); p16.route("**/js/config.js*", config_demo)
        p16.goto(f"{URL}#accueil"); p16.wait_for_timeout(600)
        p16.evaluate("(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1') || '{}'); d.staff = true; localStorage.setItem('odc_demo_v1', JSON.stringify(d)); })()")
        p16.goto(f"{URL}#evenements"); p16.reload(); p16.wait_for_timeout(1200)
        p16.fill("#rech-ev", "hackathon"); p16.press("#rech-ev", "Enter"); p16.wait_for_timeout(900)
        q16 = p16.evaluate("location.hash") == "#explorer" and p16.input_value("input[data-ex=exQ]") == "hackathon"
        p16.goto(f"{URL}#event/cmci-nouvel-an-2027/organisateur"); p16.wait_for_timeout(1500)
        p16.click("button[data-cle=orgOnglet][data-v=espace]"); p16.wait_for_timeout(600)
        refus = ""
        if p16.locator("form[data-form=org-whatsapp]").count():
            p16.evaluate("document.querySelector('form[data-form=org-whatsapp]').closest('details') && (document.querySelector('form[data-form=org-whatsapp]').closest('details').open = true)")
            p16.fill("form[data-form=org-whatsapp] [name=lien]", "https://exemple.com/piege"); p16.evaluate("document.querySelector('form[data-form=org-whatsapp]').requestSubmit()"); p16.wait_for_timeout(900)
            refus = p16.evaluate("(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1') || '{}'); const e = (d.evenements || []).find((x) => x.slug === 'cmci-nouvel-an-2027') || {}; return (e.modules || {}).lien_whatsapp || ''; })()")
            p16.fill("form[data-form=org-whatsapp] [name=lien]", "https://chat.whatsapp.com/AbCdEfGhIjKlMnOp"); p16.evaluate("document.querySelector('form[data-form=org-whatsapp]').requestSubmit()"); p16.wait_for_timeout(1200)
        court16 = None
        if p16.locator("form[data-form=org-raccourci]").count():
            p16.fill("form[data-form=org-raccourci] [name=raccourci]", "cmci27"); p16.evaluate("document.querySelector('form[data-form=org-raccourci]').requestSubmit()"); p16.wait_for_timeout(1200)
            court16 = p16.evaluate("(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1') || '{}'); const e = (d.evenements || []).find((x) => x.slug === 'cmci-nouvel-an-2027') || {}; return e.raccourci || null; })()")
        # Catégories de billets (059) : VIP limité à 1 place, Pack amis de 3 personnes
        cat16 = "absent"
        if p16.locator("form[data-form=org-categories]").count():
            p16.click("[data-action=org-cat-ajouter]"); p16.wait_for_timeout(300)
            p16.fill("form[data-form=org-categories] [name=nom_0]", "VIP"); p16.fill("form[data-form=org-categories] [name=places_0]", "1")
            p16.click("[data-action=org-cat-ajouter]"); p16.wait_for_timeout(300)
            p16.fill("form[data-form=org-categories] [name=nom_1]", "Pack amis"); p16.fill("form[data-form=org-categories] [name=pers_1]", "3")
            p16.evaluate("document.querySelector('form[data-form=org-categories]').requestSubmit()"); p16.wait_for_timeout(1400)
            cat16 = p16.evaluate("(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1') || '{}'); const e = (d.evenements || []).find((x) => x.slug === 'cmci-nouvel-an-2027') || {}; return JSON.stringify((e.categories || []).map((c) => [c.id, c.places, c.personnes])); })()")
            p16.goto(f"{URL}#event/cmci-nouvel-an-2027/pass"); p16.evaluate("localStorage.removeItem('odc_parts')"); p16.reload(); p16.wait_for_timeout(1800)
            radios16 = p16.locator("form[data-form=participation] input[name=categorie]").count()
            if radios16 == 2:
                p16.check("form[data-form=participation] input[name=categorie][value=pack-amis]")
                p16.fill("form[data-form=participation] [name=prenom]", "Paula"); p16.fill("form[data-form=participation] [name=nom]", "Pack")
                p16.fill("form[data-form=participation] [name=telephone]", "+32470161616"); p16.fill("form[data-form=participation] [name=email]", "paula@exemple.be")
                p16.check("form[data-form=participation] [name=consentement]")
                p16.evaluate("document.querySelector('form[data-form=participation]').requestSubmit()"); p16.wait_for_timeout(1800)
                badge16 = p16.locator(".pass-categorie").first.inner_text() if p16.locator(".pass-categorie").count() else ""
                pers16 = p16.evaluate("(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1') || '{}'); const p = (d.participations || []).find((x) => x.prenom === 'Paula'); return p ? [p.personnes, p.categorie] : null; })()")
                cat16 = f"{cat16} | radios={radios16} | badge={badge16} | billet={pers16}"
                if badge16 == "Billet Pack amis" and pers16 == [3, "pack-amis"] and '["vip",1,null]' in cat16 and '"pack-amis",null,3' in cat16:
                    cat16 = "ok"
            else:
                cat16 = f"{cat16} | radios={radios16}"
        p16.goto(f"{URL}#event/cmci27"); p16.reload(); p16.wait_for_timeout(1800)
        route16 = p16.evaluate("location.hash")
        p16.goto(f"{URL}#event/cmci-nouvel-an-2027"); p16.reload(); p16.wait_for_timeout(1800)
        wa16 = p16.get_attribute("a.wa-contour", "href") if p16.locator("a.wa-contour").count() else None
        pied16 = p16.locator(".ev2 .pied-info").count() == 1
        p16.goto(f"{URL}#produits"); p16.wait_for_timeout(700)
        prod16 = p16.locator(".carte.article").count() > 0
        # Événement privé (060) : invisible dans l'appli, ouvert par le lien d'invitation, dons indiqués puis « reçu »
        prive16 = "absent"
        p16.goto(f"{URL}#event/cmci-nouvel-an-2027/organisateur"); p16.wait_for_timeout(1500)
        p16.click("button[data-cle=orgOnglet][data-v=espace]"); p16.wait_for_timeout(600)
        if p16.locator("form[data-form=org-visibilite]").count():
            p16.check("form[data-form=org-visibilite] input[value=prive]"); p16.evaluate("document.querySelector('form[data-form=org-visibilite]').requestSubmit()"); p16.wait_for_timeout(1500)
            try: p16.wait_for_selector(".lien-invitation", timeout=6000)
            except Exception: pass
            lien16 = p16.input_value(".lien-invitation") if p16.locator(".lien-invitation").count() else ""
            p16.check("form[data-form=org-dons] [name=actifs]"); p16.select_option("form[data-form=org-dons] [name=devise]", "XAF")
            p16.click("[data-action=org-moy-ajouter]"); p16.wait_for_timeout(400)
            p16.check("form[data-form=org-dons] [name=actifs]"); p16.select_option("form[data-form=org-dons] [name=devise]", "XAF")
            p16.select_option("form[data-form=org-dons] [name=mtype_0]", "orange_money"); p16.fill("form[data-form=org-dons] [name=mval_0]", "+237 699 00 00 00")
            p16.fill("form[data-form=org-dons] [name=mtit_0]", "A et B")
            p16.evaluate("document.querySelector('form[data-form=org-dons]').requestSubmit()"); p16.wait_for_timeout(1200)
            p16.goto(f"{URL}#explorer"); p16.wait_for_timeout(1200)
            visible16 = p16.evaluate("document.querySelector('main') ? /Nouvel An 2027/.test(document.querySelector('main').innerText) : null")
            p16.evaluate("localStorage.removeItem('odc_invitations')")
            p16.goto(f"{URL}#event/cmci-nouvel-an-2027"); p16.reload(); p16.wait_for_timeout(1500)
            sans16 = p16.evaluate("/introuvable/i.test(document.body.innerText)")
            code16 = lien16.split("#inv/")[-1] if "#inv/" in lien16 else ""
            p16.goto(f"{URL}#inv/{code16}"); p16.reload(); p16.wait_for_timeout(2200)
            hash16 = p16.evaluate("location.hash")
            don16 = 0
            form16 = p16.locator("form[data-form=contribution]").count()
            if form16:
                p16.fill("form[data-form=contribution] [name=nom]", "Tonton Paul"); p16.fill("form[data-form=contribution] [name=montant]", "50000")
                p16.evaluate("document.querySelector('form[data-form=contribution]').requestSubmit()"); p16.wait_for_timeout(1200)
                form16 = p16.evaluate("(document.querySelector('form[data-form=contribution] .erreur') || {}).innerText || 'envoye'")
                payer16 = p16.locator('.paiement a[href="tel:%23150%23"]').count()
                if not payer16: form16 = "bouton Payer absent"

                p16.goto(f"{URL}#event/cmci-nouvel-an-2027/organisateur"); p16.wait_for_timeout(1500)
                p16.click("button[data-cle=orgOnglet][data-v=espace]"); p16.wait_for_timeout(800)
                don16 = p16.locator(".don-ligne").count()
                if don16: p16.click("[data-action=org-don-recu]"); p16.wait_for_timeout(1200)
                recu16 = p16.locator("[data-action=org-don-recu][aria-pressed=true]").count()
            else:
                recu16 = 0
            etat16 = p16.evaluate("(() => { const d = JSON.parse(localStorage.getItem('odc_demo_v1')); const e = d.evenements.find(x=>x.slug==='cmci-nouvel-an-2027'); return [e.visibilite, e.dons_actifs, e.dons_devise, (d.contributions||[]).length]; })()")
            prive16 = f"form={form16} etat={etat16} lien={bool(code16)} visible={visible16} sans_code_introuvable={sans16} invitation→{hash16} dons={don16} recu={recu16}"
            if code16 and visible16 is False and sans16 and hash16 == "#event/cmci-nouvel-an-2027" and don16 == 1 and recu16 == 1:
                prive16 = "ok"
        p16.close()
        if not q16:
            echecs.append("événements : la recherche n'ouvre pas « Trouver un événement » avec le texte")
        elif refus:
            echecs.append(f"groupe WhatsApp : lien non WhatsApp accepté ({refus})")
        elif wa16 != "https://chat.whatsapp.com/AbCdEfGhIjKlMnOp" or not pied16:
            echecs.append(f"page de l'événement : bouton du groupe WhatsApp ({wa16}) ou pied de page ({pied16}) absent")
        elif prive16 != "ok":
            echecs.append(f"événement privé : {prive16}")
        elif cat16 != "ok":
            echecs.append(f"catégories de billets : {cat16}")
        elif court16 != "cmci27" or route16 != "#event/cmci-nouvel-an-2027":
            echecs.append(f"lien court : enregistré {court16}, ouverture de #event/cmci27 → {route16}")
        elif not prod16:
            echecs.append("produits partenaires : les exemples doivent rester visibles en démonstration")
        elif erreurs:
            echecs.append(f"lot 12 : erreur JavaScript : {erreurs[0]}")
        else:
            print("ok  lot 12 : recherche des événements, groupe WhatsApp (lien vérifié), pied de page de l'événement, lien court, catégories de billets (pack imposé), événement privé et dons")
        nav.close()
    if echecs:
        print("\n".join(["", "ÉCHECS :"] + echecs))
        sys.exit(1)
    print("\nTout est en ordre.")

if __name__ == "__main__":
    main()
