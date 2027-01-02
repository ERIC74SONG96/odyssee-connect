/*
 * Odyris · espace organisation (migration 041)
 *
 * Même console, même adresse : une organisation cliente (CMCI, école, club…)
 * qui se connecte ne voit que SES données, à ses couleurs :
 *   - tableau de bord de tous ses événements ;
 *   - personnes : une fiche par numéro de téléphone (ses événements seulement),
 *     avec renvoi du billet et annulation d'une inscription ;
 *   - équipe : le responsable gère lui-même ses accès (double authentification) ;
 *   - journal des actions de l'organisation.
 * Le super-admin de L'Odyssée passe d'un espace à l'autre avec le sélecteur.
 * Chaque fonction serveur revérifie les droits : ce fichier n'affiche que ce
 * que la base accepte de renvoyer.
 *
 * S'appuie sur les globales de index.html : sb, MODE, MOI, el, echap, toast,
 * confirmer, initiales, dateCourte, dateHeure, ouvrirVue, reauthMfa, majPillMfa.
 */
const APPLI_URL = 'https://inscription.odyssee-env.com/';
const ORG = { contexte: null, courante: null, personnes: [], timer: null, logoDefaut: null,
  direct: { ev: null, minuterie: null, curseur: null, arrivees: [], vus: new Set(), compteurs: null, erreur: null, maj: null, refus: [], refusVus: new Set(), agents: [] } };
const ORG_VUES = ['obord', 'odirect', 'opersonnes', 'oequipe', 'ojournal'];
const LIB_ROLE_ORG = { owner: 'Responsable', admin: 'Administrateur', scanner: 'Accueil (scan)', lecteur: 'Lecteur', staff: "Équipe L'Odyssée" };
const LIB_STATUT_ORG = { inscrit: 'Inscrit', present: 'Présent', absent: 'Absent', annule: 'Annulé', en_attente: 'En attente' };
const LIB_ACTION_ORG = {
  odyris_org_personnes: 'Liste des personnes consultée', odyris_org_fiche: 'Fiche consultée', odyris_org_journal: 'Journal consulté',
  odyris_org_inviter: 'Invitation créée', odyris_org_annuler_invitation: 'Invitation annulée',
  odyris_org_changer_role: 'Rôle modifié', odyris_org_retirer: "Retrait de l'équipe",
  organisateur_annuler_inscription: 'Inscription annulée', organisateur_renvoyer_billet: 'Billet renvoyé',
  organisateur_liste_inscrits: 'Liste des inscrits consultée', organisateur_modifier_espace: "Textes de l'espace modifiés",
  organisateur_modifier_visio: 'Lien visio modifié', organisateur_voir_equipe: 'Équipe consultée',
  organisateur_supprimer_activite: 'Activité supprimée', organisation_creer_evenement: 'Événement créé',
  equipe_creer_invitation: 'Invitation créée (L\'Odyssée)', equipe_annuler_invitation: 'Invitation annulée (L\'Odyssée)',
  demande_espace_accepter: "Demande d'espace acceptée", demande_espace_refuser: "Demande d'espace refusée",
  equipe_accepter_invitation: 'Invitation acceptée', equipe_retirer: "Retrait de l'équipe (L'Odyssée)",
  organisation_membre: 'Rôle défini (L\'Odyssée)', organisation_enregistrer: 'Fiche organisation modifiée'
};

/* ------------------- Appels serveur ------------------- */
async function orgRpc(nom, args) {
  if (MODE === 'demo') return DEMO_ORG.rpc(nom, args || {});
  const { data, error } = await sb.rpc(nom, args || {});
  if (error) throw error;
  return data;
}
const orgId = () => ORG.courante && ORG.courante.id;

/* ------------------- Contexte et choix de l'espace ------------------- */
async function chargerContexteOrg() {
  try { ORG.contexte = await orgRpc('odyris_org_contexte'); }
  catch (e) { ORG.contexte = null; }
  return ORG.contexte;
}

// Entrée d'un compte qui n'est pas du personnel de L'Odyssée : responsable d'organisation ?
async function entrerCommeOrganisation() {
  const ctx = await chargerContexteOrg();
  const orgs = (ctx && ctx.organisations) || [];
  if (!orgs.length) return false;
  MOI = { nom: ctx.email || 'Organisateur', role: 'organisation', admin: false, aal: ctx.aal || 'aal1', org: true };
  el('ecran-login').style.display = 'none';
  el('app').style.display = 'flex';
  el('h-nom').textContent = MOI.nom;
  el('h-av').textContent = initiales(MOI.nom);
  majPillMfa();
  remplirChoixEspace(false);
  appliquerEspace(orgs[0]);
  return true;
}

// Après l'entrée du personnel : le super-admin (toutes les organisations) ou un membre du
// personnel qui est aussi responsable d'une organisation peut basculer vers son espace.
async function proposerEspacesAuPersonnel() {
  if (!MOI) return;
  const ctx = await chargerContexteOrg();
  if (ctx && (ctx.organisations || []).length) remplirChoixEspace(true);
}

function remplirChoixEspace(avecInterne) {
  const orgs = (ORG.contexte && ORG.contexte.organisations) || [];
  const sel = el('choix-espace');
  const options = (avecInterne ? [`<option value="">L'Odyssée · console interne</option>`] : [])
    .concat(orgs.map(o => `<option value="${echap(o.id)}">${echap(o.nom)}${o.statut === 'suspendue' ? ' (suspendue)' : ''}</option>`));
  sel.innerHTML = options.join('');
  el('bloc-espace').classList.toggle('cache', options.length < 2);
  sel.onchange = () => appliquerEspace(orgs.find(o => o.id === sel.value) || null);
}

function teinte(hex, f) {   // f > 0 éclaircit, f < 0 assombrit
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255]
    .map(v => Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f));
  return '#' + c.map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
}

function appliquerEspace(org) {
  ORG.courante = org; ORG.personnes = [];
  document.body.classList.toggle('mode-org', !!org);
  const st = document.documentElement.style;
  if (org && /^#[0-9a-fA-F]{6}$/.test(org.couleur || '')) {
    st.setProperty('--vert', org.couleur); st.setProperty('--vert2', teinte(org.couleur, -0.25)); st.setProperty('--vert-clair', teinte(org.couleur, 0.88));
  } else ['--vert', '--vert2', '--vert-clair'].forEach(v => st.removeProperty(v));
  const logo = el('brand-logo');
  if (ORG.logoDefaut === null) ORG.logoDefaut = logo.innerHTML;
  if (org && /^https:\/\//.test(org.logo_url || '')) {
    logo.innerHTML = ''; const img = document.createElement('img'); img.src = org.logo_url; img.alt = ''; img.className = 'logo-org';
    img.onerror = () => { logo.innerHTML = ORG.logoDefaut; }; logo.appendChild(img);
  } else logo.innerHTML = ORG.logoDefaut;
  el('brand-nom').textContent = org ? org.nom : 'Odyris';
  el('brand-sous').textContent = org ? 'Odyris · espace organisation' : 'Console interne';
  el('h-role').textContent = org ? (LIB_ROLE_ORG[org.role] || org.role) : (MOI && MOI.admin ? 'Administrateur' : 'Agent');
  document.title = org ? 'Odyris · ' + org.nom : 'Odyris · Console interne';
  el('choix-espace').value = org ? org.id : '';
  ouvrirVue(org ? 'obord' : 'bord');
}

// Appelée par ouvrirVue pour les écrans de l'espace organisation.
function ouvrirVueOrg(v) {
  if (ORG.timer) { clearTimeout(ORG.timer); ORG.timer = null; }
  arreterDirect();
  if (v === 'obord') chargerOrgBord();
  else if (v === 'odirect') ouvrirDirect();
  else if (v === 'opersonnes') chargerOrgPersonnes();
  else if (v === 'oequipe') chargerOrgEquipe();
  else if (v === 'ojournal') chargerOrgJournal();
}

const chargement = (id) => { el(id).innerHTML = '<div class="chargement"><div class="spin"></div>Chargement…</div>'; };
const erreurDans = (id, e) => { el(id).innerHTML = '<div class="vide">Erreur : ' + echap(e.message || e) + '</div>'; };

/* ------------------- Tableau de bord ------------------- */
async function chargerOrgBord() {
  chargement('obord-contenu');
  let b; try { b = await orgRpc('odyris_org_tableau', { p_org: orgId() }); } catch (e) { return erreurDans('obord-contenu', e); }
  const t = b.totaux || {}, evs = b.evenements || [];
  el('obord-contenu').innerHTML = `
    ${ORG.courante.statut === 'suspendue' ? `<div class="avert" style="margin-bottom:16px"><span>Cette organisation est suspendue : ses membres n'ont plus accès à Odyris.</span></div>` : ''}
    <div class="grp-titre">${echap(ORG.courante.nom)}</div>
    <div class="tuiles">
      <div class="tuile accent"><div class="n">${t.inscrits || 0}</div><div class="l">inscriptions actives</div></div>
      <div class="tuile"><div class="n">${t.presents || 0}</div><div class="l">présents à l'entrée</div></div>
      <div class="tuile"><div class="n">${t.personnes || 0}</div><div class="l">personnes différentes</div></div>
      <div class="tuile"><div class="n">${t.evenements || 0}</div><div class="l">événement${(t.evenements || 0) > 1 ? 's' : ''}</div></div>
    </div>
    <div class="grp-titre">Événements</div>
    ${evs.length ? `<table class="journal"><thead><tr><th>Événement</th><th>Date</th><th>Inscrits</th><th>Présents</th><th>Activités</th><th>État</th><th></th></tr></thead><tbody>
      ${evs.map(e => `<tr>
        <td><b>${echap(e.titre)}</b>${e.lieu ? `<div style="color:var(--gris);font-size:12px">${echap(e.lieu)}</div>` : ''}</td>
        <td>${echap(e.date_texte || dateCourte(e.date_debut) || '—')}</td>
        <td>${e.inscrits || 0}</td><td>${e.presents || 0}</td><td>${e.activites || 0}</td>
        <td>${e.publie ? '<span class="statut ok">Publié</span>' : '<span class="statut neutre">Brouillon</span>'}</td>
        <td>${e.slug ? `<a class="mini" target="_blank" rel="noopener" href="${APPLI_URL}#event/${encodeURIComponent(e.slug)}/organisateur">Ouvrir l'espace</a>` : ''}</td>
      </tr>`).join('')}</tbody></table>` : '<div class="vide">Aucun événement pour l\'instant.</div>'}`;
}

/* ------------------- Accueil en direct (046) ------------------- */
// Pendant que l'accueil scanne au téléphone, la tablette ou l'ordinateur se met à jour
// toutes les 2 secondes : compteurs et dernières arrivées. Une seule lecture légère
// (accueil_direct), suspendue quand l'onglet est caché ou quand on change de vue.
const DIRECT_MS = 2000;
function arreterDirect() { const d = ORG.direct; if (d.minuterie) { clearTimeout(d.minuterie); d.minuterie = null; } }
async function ouvrirDirect() {
  chargement('odirect-contenu');
  let b; try { b = await orgRpc('odyris_org_tableau', { p_org: orgId() }); } catch (e) { return erreurDans('odirect-contenu', e); }
  const evs = (b.evenements || []).filter(e => e.id);
  if (!evs.length) { el('odirect-contenu').innerHTML = '<div class="vide">Aucun événement pour l\'instant.</div>'; return; }
  // Par défaut : l'événement du jour, sinon le prochain, sinon le plus récent.
  const auj = new Date().toLocaleDateString('sv-SE');   // date du jour LOCALE (et non UTC : de minuit à 1 h, c'était encore la veille)
  const tri = evs.slice().sort((x, y) => String(x.date_debut || '').localeCompare(String(y.date_debut || '')));
  const defaut = tri.find(e => String(e.date_debut || '') >= auj) || tri[tri.length - 1];
  const d = ORG.direct;
  if (!d.ev || !evs.some(e => e.id === d.ev)) d.ev = defaut.id;
  el('odirect-contenu').innerHTML = `
    <div class="barre" style="gap:10px;flex-wrap:wrap">
      <select id="odirect-ev" style="min-width:240px">${evs.map(e => `<option value="${echap(e.id)}" ${e.id === d.ev ? 'selected' : ''}>${echap(e.titre)}${e.date_debut ? ' · ' + echap(dateCourte(e.date_debut)) : ''}</option>`).join('')}</select>
      <span class="compte" id="odirect-etat" aria-live="polite"></span>
    </div>
    <div class="tuiles" id="odirect-tuiles"></div>
    <div class="grp-titre">Dernières arrivées</div>
    <div id="odirect-liste" class="liste"></div>
    <div id="odirect-refus-boite" hidden><div class="grp-titre">Refus récents</div><div id="odirect-refus" class="liste"></div></div>
    <div id="odirect-agents-boite" hidden><div class="grp-titre">Par membre de l'accueil (24 h)</div><div id="odirect-agents" class="liste"></div></div>`;
  el('odirect-ev').onchange = () => { d.ev = el('odirect-ev').value; reinitDirect(); tickDirect(); };
  reinitDirect(); tickDirect();
}
function reinitDirect() { const d = ORG.direct; d.curseur = null; d.arrivees = []; d.vus = new Set(); d.compteurs = null; d.erreur = null; d.refus = []; d.refusVus = new Set(); d.agents = []; }
async function tickDirect() {
  const d = ORG.direct; arreterDirect();
  if (!el('odirect-tuiles')) return;
  const ev = d.ev;
  if (!document.hidden) {
    try {
      const r = await orgRpc('accueil_direct', { p_evenement: ev, p_depuis: d.curseur });
      if (ev !== d.ev || !el('odirect-tuiles')) return;          // événement changé pendant la lecture
      d.curseur = r.curseur; d.compteurs = r.compteurs; d.erreur = null; d.maj = new Date();
      const nouvelles = (r.arrivees || []).filter(a => !d.vus.has(a.reference)).reverse();
      nouvelles.forEach(a => { d.vus.add(a.reference); d.arrivees.unshift(Object.assign({ neuf: Date.now() }, a)); });
      d.arrivees = d.arrivees.slice(0, 60);
      (r.refus || []).filter(x => !d.refusVus.has(x.id)).reverse().forEach(x => { d.refusVus.add(x.id); d.refus.unshift(Object.assign({ neuf: Date.now() }, x)); });
      d.refus = d.refus.slice(0, 30); d.agents = r.agents || d.agents;
    } catch (e) { d.erreur = e.message || 'connexion perdue'; }
    rendreDirect(); rendreDirectSuite();
  }
  d.minuterie = setTimeout(tickDirect, DIRECT_MS);
}
function rendreDirect() {
  const d = ORG.direct, c = d.compteurs || {};
  const t = el('odirect-tuiles'); if (!t) return;
  t.innerHTML = `
    <div class="tuile accent"><div class="n">${c.presents || 0}</div><div class="l">présents</div></div>
    <div class="tuile"><div class="n">${c.inscrits || 0}</div><div class="l">inscrits</div></div>
    <div class="tuile"><div class="n">${Math.max(0, (c.inscrits || 0) - (c.presents || 0))}</div><div class="l">encore attendus</div></div>
    <div class="tuile"><div class="n">${c.inscrits ? Math.round(100 * (c.presents || 0) / c.inscrits) : 0} %</div><div class="l">taux de présence</div></div>`;
  el('odirect-etat').textContent = d.erreur ? 'Connexion perdue : nouvel essai dans 2 s (' + d.erreur + ')'
    : 'En direct · mis à jour à ' + (d.maj ? d.maj.toLocaleTimeString('fr-FR') : '—');
  el('odirect-etat').style.color = d.erreur ? 'var(--rouge)' : '';
  el('odirect-liste').innerHTML = d.arrivees.length ? d.arrivees.map(a => `
    <div class="pers${Date.now() - a.neuf < 6000 ? ' direct-neuf' : ''}">
      <div class="av">${initiales(((a.prenom || '') + ' ' + (a.nom || '')).trim())}</div>
      <div class="info"><div class="nom">${echap(((a.prenom || '') + ' ' + (a.nom || '')).trim()) || '(sans nom)'}</div>
        <div class="sub">${echap(a.reference)}${a.personnes > 1 ? ' · ' + a.personnes + ' personnes' : ''}</div></div>
      <div class="chiffre"><b>${echap(new Date(a.arrivee_le).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }))}</b>${a.agent ? 'par ' + echap(String(a.agent).split('@')[0]) : 'arrivé·e'}</div>
    </div>`).join('') : '<div class="vide">Aucune arrivée depuis l\'ouverture de cet écran. Les personnes scannées à l\'entrée apparaissent ici toutes seules.</div>';
}
const LIB_REFUS = { deja: 'Déjà entré', invalide: 'Billet invalide', autre_evenement: 'Billet d\'un autre événement', annule: 'Inscription annulée',
  expire: 'Billet expiré', desactive: 'Billet bloqué', verification: 'Vérification refusée', bloque: 'Trop d\'essais' };
function rendreDirectSuite() {
  const d = ORG.direct; const hm = x => new Date(x).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const rb = el('odirect-refus-boite'), ab = el('odirect-agents-boite'); if (!rb || !ab) return;
  rb.hidden = !d.refus.length; ab.hidden = !(d.agents || []).length;
  el('odirect-refus').innerHTML = d.refus.map(r => `<div class="pers${Date.now() - r.neuf < 6000 ? ' direct-neuf' : ''}"><div class="info"><div class="nom" style="color:var(--rouge)">${echap(LIB_REFUS[r.resultat] || r.resultat)}</div>
    <div class="sub">${echap(((r.prenom || '') + ' ' + (r.nom || '')).trim() || 'Billet inconnu')}${r.reference ? ' · ' + echap(r.reference) : ''}</div></div>
    <div class="chiffre"><b>${echap(hm(r.le))}</b>${r.agent ? 'par ' + echap(String(r.agent).split('@')[0]) : ''}</div></div>`).join('');
  el('odirect-agents').innerHTML = (d.agents || []).map(g => `<div class="pers"><div class="info"><div class="nom">${echap(String(g.agent).split('@')[0])}</div><div class="sub">${echap(g.agent)}</div></div>
    <div class="chiffre"><b>${g.entrees}</b>entrée${g.entrees > 1 ? 's' : ''}${g.refus ? '<div style="margin-top:4px">' + g.refus + ' refus</div>' : ''}</div></div>`).join('');
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && el('odirect-tuiles') && !ORG.direct.minuterie) tickDirect(); });

/* ------------------- Personnes ------------------- */
el('oq').addEventListener('input', () => {
  if (ORG.timer) clearTimeout(ORG.timer);
  ORG.timer = setTimeout(chargerOrgPersonnes, 350);    // recherche côté serveur, sans requête à chaque touche
});
async function chargerOrgPersonnes() {
  chargement('oliste');
  const q = el('oq').value.trim();
  try { ORG.personnes = await orgRpc('odyris_org_personnes', { p_org: orgId(), p_recherche: q || null, p_limite: 200 }) || []; }
  catch (e) { return erreurDans('oliste', e); }
  const l = ORG.personnes;
  el('ocompte-pers').textContent = l.length + ' personne' + (l.length > 1 ? 's' : '') + (l.length >= 200 ? ' (200 premières : affinez la recherche)' : '');
  if (!l.length) { el('oliste').innerHTML = '<div class="vide">' + (q ? 'Aucune personne ne correspond.' : 'Aucune inscription pour l\'instant.') + '</div>'; return; }
  el('oliste').innerHTML = l.map(p => `
    <div class="pers" data-ocle="${echap(p.cle)}">
      <div class="av">${initiales(((p.prenom || '') + ' ' + (p.nom || '')).trim())}</div>
      <div class="info">
        <div class="nom">${echap(((p.prenom || '') + ' ' + (p.nom || '')).trim()) || '(sans nom)'}</div>
        <div class="sub">${echap(p.telephone || '')}${p.email ? ' · ' + echap(p.email) : ''}</div>
      </div>
      <div class="chiffre"><b>${p.inscriptions}</b>inscription${p.inscriptions > 1 ? 's' : ''}<div style="margin-top:4px">${p.presences} présence${p.presences > 1 ? 's' : ''}</div></div>
    </div>`).join('');
  el('oliste').querySelectorAll('[data-ocle]').forEach(c => c.onclick = () => ouvrirOrgFiche(c.dataset.ocle));
}

async function ouvrirOrgFiche(cle) {
  el('pan').innerHTML = `<div class="overlay"><div class="panneau"><div class="chargement"><div class="spin"></div>Chargement de la fiche…</div></div></div>`;
  el('pan').querySelector('.overlay').onclick = e => { if (e.target.classList.contains('overlay')) el('pan').innerHTML = ''; };
  let f; try { f = await orgRpc('odyris_org_fiche', { p_org: orgId(), p_cle: cle }); }
  catch (e) { el('pan').querySelector('.panneau').innerHTML = '<div class="vide">Erreur : ' + echap(e.message) + '</div>'; return; }
  rendreOrgFiche(cle, f);
}

function rendreOrgFiche(cle, f, billet) {
  const ops = f.operations || [], d = ops[0] || {};
  const actives = ops.filter(o => o.statut !== 'annule');
  const presences = ops.filter(o => o.statut === 'present' || o.arrivee_le).length;
  const peutGerer = ['owner', 'admin', 'staff'].includes(ORG.courante.role);
  el('pan').innerHTML = `<div class="overlay"><div class="panneau">
    <div class="pan-tete">
      <button class="fermer" title="Fermer">×</button>
      <h2>${echap(((d.prenom || '') + ' ' + (d.nom || '')).trim()) || '(sans nom)'}</h2>
      <div class="coord">${d.telephone ? `<span>📞 ${echap(d.telephone)}</span>` : ''}${ops.find(o => o.email) ? `<span>✉ ${echap(ops.find(o => o.email).email)}</span>` : ''}</div>
    </div>
    <div class="resume">
      <div class="stat"><div class="n">${actives.length}</div><div class="l">inscription${actives.length > 1 ? 's' : ''} active${actives.length > 1 ? 's' : ''}</div></div>
      <div class="stat"><div class="n">${presences}</div><div class="l">présence${presences > 1 ? 's' : ''}</div></div>
      <div class="stat"><div class="n">${dateCourte(ops.length ? ops[ops.length - 1].date : null)}</div><div class="l">première inscription</div></div>
    </div>
    ${billet ? `<div class="avert" style="margin:0 18px 10px;flex-direction:column;align-items:stretch;gap:8px">
        <span>Nouveau billet pour ${echap(billet.reference)} : l'ancien lien ne fonctionne plus. Envoyez celui-ci à la personne.</span>
        <input class="lien-billet" readonly value="${echap(billet.lien)}" style="width:100%;padding:8px;border:1px solid var(--bord);border-radius:8px">
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="mini" data-copier>Copier le lien</button>
        ${billet.wa ? `<a class="mini" target="_blank" rel="noopener" href="${echap(billet.wa)}">Envoyer par WhatsApp</a>` : ''}</div></div>` : ''}
    <div class="ops"><h3>Historique</h3>${ops.map(o => `<div class="op">
      <div class="haut"><span class="lib">${echap(o.evenement)}${o.activite ? ' · ' + echap(o.activite) : ''}</span><span class="date">${dateCourte(o.date)}</span></div>
      <div class="bas">
        <span class="ref">${echap(o.reference)}</span>
        <span class="statut ${o.statut === 'annule' ? 'neutre' : (o.statut === 'present' || o.arrivee_le) ? 'ok' : 'attente'}">${echap(LIB_STATUT_ORG[o.statut] || o.statut)}</span>
        ${o.arrivee_le ? `<span style="font-size:12px;color:var(--gris)">arrivé·e ${echap(dateHeure(o.arrivee_le))}</span>` : ''}
        ${o.personnes > 1 ? `<span style="font-size:12px;color:var(--gris)">${o.personnes} personnes</span>` : ''}
        <span class="act">${peutGerer && o.statut !== 'annule' ? `
          <button class="mini" data-billet="${echap(o.reference)}" data-ev="${echap(o.evenement_id)}">Renvoyer le billet</button>
          <button class="mini" data-annuler="${echap(o.reference)}" data-ev="${echap(o.evenement_id)}" style="background:#fff;color:var(--rouge);border:1px solid var(--bord)">Annuler</button>` : ''}</span>
      </div></div>`).join('')}</div>
  </div></div>`;
  const pan = el('pan');
  pan.querySelector('.overlay').onclick = e => { if (e.target.classList.contains('overlay')) pan.innerHTML = ''; };
  pan.querySelector('.fermer').onclick = () => { pan.innerHTML = ''; };
  const copier = pan.querySelector('[data-copier]');
  if (copier) copier.onclick = async () => {
    const champ = pan.querySelector('.lien-billet');
    try { await navigator.clipboard.writeText(champ.value); toast('Lien copié'); } catch (e) { champ.select(); toast('Sélectionnez puis copiez le lien'); }
  };
  pan.querySelectorAll('[data-billet]').forEach(b => b.onclick = async () => {
    if (!(await confirmer('Créer un nouveau billet pour ' + b.dataset.billet + ' ? L\'ancien lien ne fonctionnera plus.'))) return;
    try {
      const r = await orgRpc('org_renvoyer_billet', { p_evenement: b.dataset.ev, p_reference: b.dataset.billet });
      const lien = APPLI_URL + '#billet/' + encodeURIComponent(r.reference) + '/' + r.jeton;
      const tel = (r.telephone || '').replace(/\D/g, '');
      const wa = tel.length >= 8 ? 'https://wa.me/' + tel + '?text=' + encodeURIComponent('Bonjour ' + (r.prenom || '') + ', voici votre billet : ' + lien) : null;
      const f2 = await orgRpc('odyris_org_fiche', { p_org: orgId(), p_cle: cle });
      rendreOrgFiche(cle, f2, { reference: r.reference, lien, wa });
    } catch (e) { toast('Échec : ' + e.message, true); }
  });
  pan.querySelectorAll('[data-annuler]').forEach(b => b.onclick = async () => {
    if (!(await confirmer('Annuler l\'inscription ' + b.dataset.annuler + ' ? Son billet ne sera plus accepté à l\'entrée.'))) return;
    try {
      await orgRpc('org_annuler_inscription', { p_evenement: b.dataset.ev, p_reference: b.dataset.annuler });
      toast('Inscription annulée');
      rendreOrgFiche(cle, await orgRpc('odyris_org_fiche', { p_org: orgId(), p_cle: cle }));
      chargerOrgPersonnes();
    } catch (e) { toast('Échec : ' + e.message, true); }
  });
}

/* ------------------- Équipe ------------------- */
// Action d'équipe : exige une double authentification récente ; propose de la reconfirmer.
async function actionEquipe(appel, apres) {
  if (MODE === 'reel' && MOI.aal !== 'aal2') { toast('Activez la double authentification (bouton en haut) pour gérer l\'équipe.', true); return null; }
  try { const r = await appel(); if (apres) await apres(); return r; }
  catch (e) {
    if (MODE === 'reel' && /Reconfirmez|trop ancienne|double authentification/i.test(e.message || '')) {
      if (await reauthMfa()) {
        try { const r = await appel(); if (apres) await apres(); return r; } catch (e2) { toast('Échec : ' + e2.message, true); }
      }
      return null;
    }
    toast('Échec : ' + e.message, true); if (apres) await apres(); return null;
  }
}

function rolesAttribuables(roleActeur) {
  return roleActeur === 'admin' ? ['scanner', 'lecteur'] : ['owner', 'admin', 'scanner', 'lecteur'];
}

async function chargerOrgEquipe(invitation) {
  chargement('oequipe-contenu');
  let r; try { r = await orgRpc('odyris_org_equipe', { p_org: orgId() }); } catch (e) { return erreurDans('oequipe-contenu', e); }
  const roles = rolesAttribuables(r.role), m = r.membres || [], inv = r.invitations || [];
  el('ocompte-equipe').textContent = m.length + ' membre' + (m.length > 1 ? 's' : '');
  el('oequipe-contenu').innerHTML = `
    <div class="pers-ajout">
      <div class="grp-titre">Inviter quelqu'un</div>
      <div class="pers-form">
        <input id="oinv-mail" type="email" placeholder="e-mail (facultatif : réserve le lien à cette adresse)" style="flex:1;min-width:220px">
        <select id="oinv-role">${roles.map(x => `<option value="${x}" ${x === 'scanner' ? 'selected' : ''}>${LIB_ROLE_ORG[x]}</option>`).join('')}</select>
        <button class="mini" id="oinv-btn">Créer le lien</button>
      </div>
      <div style="font-size:12px;color:var(--gris);margin-top:8px">Le lien est valable 7 jours et ne sert qu'une fois. La personne crée son compte puis rejoint votre équipe.
        L'accueil (scan) pointe les billets à l'entrée ; le lecteur consulte sans rien modifier.</div>
      ${invitation ? `<div class="avert" style="margin-top:10px;flex-direction:column;align-items:stretch;gap:8px">
        <span>Lien d'invitation · ${echap(LIB_ROLE_ORG[invitation.role])} — il ne sera plus affiché ensuite :</span>
        <input class="lien-billet" readonly value="${echap(invitation.lien)}" style="width:100%;padding:8px;border:1px solid var(--bord);border-radius:8px">
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="mini" data-copier>Copier le lien</button>
        <a class="mini" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('Rejoignez l\'équipe de ' + ORG.courante.nom + ' sur Odyssée Event-Connect : ' + invitation.lien)}">Envoyer par WhatsApp</a></div></div>` : ''}
    </div>
    ${m.map((x, k) => `<div class="mbr">
      <div class="av">${initiales(x.email)}</div>
      <div class="who"><div class="nom">${echap(x.email)} ${x.moi ? '<span class="moi">vous</span>' : ''}</div>
        <div class="mail">Depuis le ${echap(dateCourte(x.depuis))}</div></div>
      ${x.modifiable ? `<select data-orole="${k}">${roles.map(v => `<option value="${v}" ${v === x.role ? 'selected' : ''}>${LIB_ROLE_ORG[v]}</option>`).join('')}</select>
        <button class="btn-retirer" data-oret="${k}">Retirer</button>`
      : `<span class="statut neutre">${echap(LIB_ROLE_ORG[x.role] || x.role)}</span>`}
    </div>`).join('')}
    ${inv.length ? `<div class="grp-titre" style="margin-top:18px">Invitations en attente</div>
      ${inv.map((i, k) => `<div class="mbr"><div class="av">✉</div>
        <div class="who"><div class="nom">${echap(LIB_ROLE_ORG[i.role] || i.role)}</div>
        <div class="mail">${i.email ? echap(i.email) + ' · ' : i.reservee ? 'adresse réservée · ' : ''}expire le ${echap(dateCourte(i.expire_le))}</div></div>
        ${i.annulable ? `<button class="btn-retirer" data-oinv="${k}">Annuler</button>` : ''}</div>`).join('')}` : ''}`;
  const box = el('oequipe-contenu');
  const copier = box.querySelector('[data-copier]');
  if (copier) copier.onclick = async () => {
    const champ = box.querySelector('.lien-billet');
    try { await navigator.clipboard.writeText(champ.value); toast('Lien copié'); } catch (e) { champ.select(); toast('Sélectionnez puis copiez le lien'); }
  };
  el('oinv-btn').onclick = async () => {
    const role = el('oinv-role').value, email = el('oinv-mail').value.trim() || null;
    const res = await actionEquipe(() => orgRpc('odyris_org_inviter', { p_org: orgId(), p_role: role, p_email: email, p_jours: 7 }));
    if (res && res.jeton) chargerOrgEquipe({ role, lien: APPLI_URL + '?invitation=' + res.jeton });
  };
  box.querySelectorAll('[data-orole]').forEach(s => s.onchange = async () => {
    const x = m[+s.dataset.orole];
    if (!(await confirmer('Donner le rôle « ' + LIB_ROLE_ORG[s.value] + ' » à ' + x.email + ' ?'))) { s.value = x.role; return; }
    await actionEquipe(() => orgRpc('odyris_org_changer_role', { p_org: orgId(), p_user: x.user_id, p_role: s.value }), () => chargerOrgEquipe());
  });
  box.querySelectorAll('[data-oret]').forEach(b => b.onclick = async () => {
    const x = m[+b.dataset.oret];
    if (!(await confirmer('Retirer ' + x.email + ' de l\'équipe ? Son compte de connexion reste, mais il n\'a plus accès à vos événements.'))) return;
    await actionEquipe(() => orgRpc('odyris_org_retirer', { p_org: orgId(), p_user: x.user_id }), () => chargerOrgEquipe());
  });
  box.querySelectorAll('[data-oinv]').forEach(b => b.onclick = async () => {
    const i = inv[+b.dataset.oinv];
    if (!(await confirmer('Annuler cette invitation ? Le lien ne fonctionnera plus.'))) return;
    await actionEquipe(() => orgRpc('odyris_org_annuler_invitation', { p_org: orgId(), p_id: i.id }), () => chargerOrgEquipe());
  });
}

/* ------------------- Journal ------------------- */
async function chargerOrgJournal() {
  chargement('ojournal-contenu');
  let l; try { l = await orgRpc('odyris_org_journal', { p_org: orgId(), p_limite: 200 }) || []; } catch (e) { return erreurDans('ojournal-contenu', e); }
  el('ocompte-journal').textContent = l.length + ' entrée' + (l.length > 1 ? 's' : '');
  if (!l.length) { el('ojournal-contenu').innerHTML = '<div class="vide">Aucune action enregistrée.</div>'; return; }
  el('ojournal-contenu').innerHTML = `<table class="journal"><thead><tr><th>Date</th><th>Par</th><th>Action</th><th>Référence</th><th>MFA</th></tr></thead><tbody>
    ${l.map(j => `<tr><td>${echap(dateHeure(j.at))}</td><td>${echap(j.acteur || '—')}</td><td>${echap(LIB_ACTION_ORG[j.action] || j.action)}</td>
      <td>${/^[A-Z]{2,5}-/.test(j.cible || '') ? echap(j.cible) : ''}</td><td>${j.aal === 'aal2' ? '🔒' : ''}</td></tr>`).join('')}
  </tbody></table>`;
}

/* ------------------- Demandes d'espace organisateur (064, administrateurs) ------------------- */
const TYPES_DEMANDE = { conference: 'Conférence, forum, webinaire', formation: 'Atelier, formation', fete: 'Fête, soirée, cérémonie', sport: 'Course, sport', hackathon: 'Hackathon, concours', spectacle: 'Concert, spectacle', autre: 'Autre' };
const TYPES_ORG = [['association', 'Association'], ['ecole', 'École'], ['universite', 'Université'], ['club', 'Club'], ['entreprise', 'Entreprise'], ['institution', 'Institution'], ['autre', 'Autre']];
const LIB_DEMANDE = { nouvelle: 'À traiter', acceptee: 'Acceptée', refusee: 'Refusée' };
// « École Sainte-Marie & Cie » → « ecole-sainte-marie-cie »
const adresseOrg = (nom) => String(nom || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[^a-z0-9]+/g, '-').slice(0, 60).replace(/^-+|-+$/g, '');
let DEM_OUVERTE = null;
el('filtre-demandes').onchange = () => { DEM_OUVERTE = null; chargerDemandes(); };
async function chargerDemandes() {
  chargement('demandes-contenu');
  const filtre = el('filtre-demandes').value; let l;
  try { l = await orgRpc('odyris_demandes_espace', { p_statut: filtre || null }) || []; } catch (e) { return erreurDans('demandes-contenu', e); }
  if (filtre !== el('filtre-demandes').value) return;
  el('compte-demandes').textContent = l.length + ' demande' + (l.length > 1 ? 's' : '');
  const box = el('demandes-contenu');
  box.innerHTML = l.length ? l.map((d, k) => `<div class="av-ligne" style="flex-wrap:wrap">
      <div class="corps"><div class="titre2">${echap(d.organisation)}</div>
        <div class="ssx">${echap(d.nom)} · ${echap(d.email)}</div>
        <div class="ssx">${echap(TYPES_DEMANDE[d.type_evenement] || d.type_evenement)} · ${echap(d.reference)} · ${echap(dateHeure(d.created_at))}${d.espace ? ' · espace : ' + echap(d.espace) : ''}</div></div>
      ${d.statut !== 'nouvelle' ? `<span class="statut neutre">${LIB_DEMANDE[d.statut] || echap(d.statut)}</span>`
        : DEM_OUVERTE === d.id ? '' : `<button class="mini" data-dacc="${k}">Accepter…</button> <button class="mini danger" data-dref="${k}">Refuser</button>`}
      ${DEM_OUVERTE === d.id ? `<form data-dform="${k}" style="flex:1 1 100%;display:flex;flex-wrap:wrap;gap:10px;align-items:end;padding-top:10px">
          <label style="flex:2 1 200px">Nom de l'organisation<input class="champ-dem" name="nom" required maxlength="140" value="${echap(d.organisation)}"></label>
          <label style="flex:2 1 180px">Adresse (lettres, chiffres, tirets)<input class="champ-dem" name="slug" required maxlength="60" value="${echap(adresseOrg(d.organisation))}"></label>
          <label style="flex:1 1 140px">Type<select class="champ-dem" name="type">${TYPES_ORG.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
          <button class="mini" type="submit">Créer l'espace</button> <button class="mini danger" type="button" data-dfermer>Fermer</button></form>` : ''}
    </div>`).join('') : '<div class="vide">Aucune demande.</div>';
  box.querySelectorAll('[data-dacc]').forEach(b => b.onclick = () => { DEM_OUVERTE = l[+b.dataset.dacc].id; chargerDemandes(); });
  box.querySelectorAll('[data-dfermer]').forEach(b => b.onclick = () => { DEM_OUVERTE = null; chargerDemandes(); });
  box.querySelectorAll('[data-dref]').forEach(b => b.onclick = async () => {
    const d = l[+b.dataset.dref]; if (!(await confirmer('Refuser la demande de « ' + d.organisation + ' » ? Aucun message n\'est envoyé : prévenez la personne vous-même si besoin.'))) return;
    b.disabled = true; await actionEquipe(async () => { await orgRpc('odyris_demande_espace_refuser', { p_id: d.id }); return true; }, chargerDemandes);
  });
  box.querySelectorAll('[data-dform]').forEach(f => f.onsubmit = async (e) => {
    e.preventDefault(); const d = l[+f.dataset.dform], p = { nom: f.nom.value.trim(), slug: f.slug.value.trim().toLowerCase(), type: f.type.value };
    if (p.nom.length < 2) return toast('Indiquez le nom de l\'organisation', true);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug)) return toast('Adresse : lettres sans accent, chiffres et tirets seulement', true);
    const bt = f.querySelector('[type=submit]'); bt.disabled = true;
    const r = await actionEquipe(() => orgRpc('odyris_demande_espace_accepter', { p_id: d.id, p }));
    if (!r || !r.jeton) { bt.disabled = false; return; }   // saisie gardée : on corrige et on recommence
    DEM_OUVERTE = null; montrerLienEspace(r, d.nom); toast('Espace créé'); chargerDemandes(); proposerEspacesAuPersonnel();
  });
}
function montrerLienEspace(r, nom) {
  const lien = APPLI_URL + '?invitation=' + r.jeton, z = el('demandes-lien');
  const texte = `Bonjour ${nom},\n\nVotre demande est acceptée : l'espace « ${r.organisation} » est ouvert sur Odyssée Event-Connect.\n\nCréez votre accès avec ce lien personnel, avec l'adresse ${r.email} :\n${lien}\n\nIl est valable jusqu'au ${dateCourte(r.expire_le)} et ne sert qu'une fois.`;
  z.innerHTML = `<div class="avert" style="display:block"><b>Espace « ${echap(r.organisation)} » créé. Envoyez ce lien à ${echap(r.email)} : il n'est affiché qu'une fois.</b>
      <input class="lien-billet" readonly value="${echap(lien)}" aria-label="Lien d'invitation" style="width:100%;margin:8px 0">
      <button type="button" data-dcopier>Copier le message</button> <a class="mini" href="mailto:${encodeURIComponent(r.email)}?subject=${encodeURIComponent('Votre espace organisateur est ouvert')}&body=${encodeURIComponent(texte)}">Écrire l'e-mail</a>
      <button type="button" data-dok>J'ai envoyé le lien</button></div>`;
  z.querySelector('[data-dcopier]').onclick = async () => { try { await navigator.clipboard.writeText(texte); toast('Message copié'); } catch (e) { z.querySelector('input').select(); toast('Sélectionnez puis copiez le lien'); } };
  z.querySelector('[data-dok]').onclick = () => { z.innerHTML = ''; };
}

/* ------------------- Démonstration (sans serveur) ------------------- */
const DEMO_ORG = (() => {
  const org = { id: 'org-demo', slug: 'cmci-demo', nom: 'CMCI (démo)', type: 'association', logo_url: null, couleur: '#7a1f3d', couleur_accent: '#f2b705', statut: 'active', role: 'owner' };
  const parts = [
    { reference: 'PAR-D0001', evenement_id: 'ev-demo', evenement: 'Soirée du 31 décembre', activite: null, statut: 'present', date: '2026-12-10', arrivee_le: '2026-12-31T21:12:00Z', personnes: 2, billet: true, nom: 'Mbarga', prenom: 'Salla', telephone: '+32 470 00 00 01', email: 'salla@exemple.be' },
    { reference: 'PAR-D0002', evenement_id: 'ev-demo', evenement: 'Soirée du 31 décembre', activite: null, statut: 'inscrit', date: '2026-12-12', arrivee_le: null, personnes: 1, billet: true, nom: 'Essomba', prenom: 'Paul', telephone: '+32 470 00 00 02', email: null }
  ];
  const equipe = [{ user_id: 'u1', email: 'responsable@cmci.be', role: 'owner', depuis: '2026-11-20', moi: true, modifiable: false },
                  { user_id: 'u2', email: 'accueil@cmci.be', role: 'scanner', depuis: '2026-12-01', moi: false, modifiable: true }];
  const cle = t => (t || '').replace(/\D/g, '');
  const demandes = [{ id: 'd1', reference: 'ESP-0A1B2C', created_at: '2027-01-02T09:00:00Z', nom: 'Aline Mbarga', organisation: 'École Sainte-Marie & Cie', email: 'aline@exemple.be', type_evenement: 'fete', statut: 'nouvelle' },
                    { id: 'd2', reference: 'ESP-3D4E5F', created_at: '2027-01-01T18:30:00Z', nom: 'Paul Essomba', organisation: 'Club des coureurs', email: 'paul@exemple.cm', type_evenement: 'sport', statut: 'nouvelle' }];
  return {
    rpc(nom, a) {
      switch (nom) {
        case 'odyris_org_contexte': return { email: 'gedeon (démo)', super_admin: true, aal: 'aal2', organisations: [org] };
        case 'odyris_org_tableau': return { role: 'owner', totaux: { evenements: 1, inscrits: 2, presents: 1, personnes: 2, equipe: equipe.length },
          evenements: [{ id: 'ev-demo', slug: 'soiree-31', titre: 'Soirée du 31 décembre', date_debut: '2026-12-31', lieu: 'Bruxelles', publie: true, inscrits: 2, presents: 1, activites: 0 }] };
        case 'odyris_org_personnes': {
          const q = (a.p_recherche || '').toLowerCase();
          return parts.filter(p => !q || (p.nom + ' ' + p.prenom + ' ' + p.telephone).toLowerCase().includes(q)).map(p => ({ cle: cle(p.telephone), nom: p.nom, prenom: p.prenom,
            telephone: p.telephone, email: p.email, inscriptions: p.statut === 'annule' ? 0 : 1, evenements: 1, presences: p.statut === 'present' ? 1 : 0, premier: p.date, dernier: p.date }));
        }
        case 'odyris_org_fiche': return { cle: a.p_cle, operations: parts.filter(p => cle(p.telephone) === a.p_cle) };
        case 'org_renvoyer_billet': { const p = parts.find(x => x.reference === a.p_reference); return { reference: p.reference, jeton: 'demo'.repeat(16), prenom: p.prenom, telephone: p.telephone }; }
        case 'org_annuler_inscription': { const p = parts.find(x => x.reference === a.p_reference); if (p) p.statut = 'annule'; return null; }
        case 'odyris_org_equipe': return { role: 'owner', membres: equipe, invitations: [] };
        case 'odyris_org_inviter': return { id: 'i-demo', jeton: 'demo'.repeat(16), expire_le: new Date(Date.now() + 7 * 864e5).toISOString() };
        case 'odyris_org_changer_role': { const x = equipe.find(e => e.user_id === a.p_user); if (x) x.role = a.p_role; return null; }
        case 'odyris_org_retirer': { const k = equipe.findIndex(e => e.user_id === a.p_user); if (k >= 0) equipe.splice(k, 1); return null; }
        case 'accueil_direct': {
          // Démonstration : une arrivée simulée toutes les ~6 secondes.
          if (!this._t0) this._t0 = Date.now();
          const n = Math.min(40, Math.floor((Date.now() - this._t0) / 6000));
          const noms = [['Awa', 'Mbarga'], ['Paul', 'Essomba'], ['Inès', 'Nkolo'], ['Jean', 'Fotso'], ['Marie', 'Ngo'], ['Yves', 'Tchami']];
          const arr = Array.from({ length: n }, (_, i) => ({ reference: 'PAR-DEM' + String(i).padStart(3, '0'), prenom: noms[i % 6][0], nom: noms[i % 6][1], personnes: 1 + (i % 3 === 0), arrivee_le: new Date(this._t0 + (i + 1) * 6000).toISOString() }));
          const depuis = a.p_depuis ? new Date(a.p_depuis).getTime() : 0;
          return { curseur: new Date(Date.now() - 15000).toISOString(), compteurs: { inscrits: 120, presents: arr.reduce((s, x) => s + x.personnes, 0), billets: 80, pointes: n },
            arrivees: arr.filter(x => new Date(x.arrivee_le).getTime() > depuis).reverse().slice(0, 30) };
        }
        case 'odyris_demandes_espace': return demandes.filter(d => !a.p_statut || d.statut === a.p_statut).map(d => ({ ...d }));
        case 'odyris_demande_espace_accepter': { const d = demandes.find(x => x.id === a.p_id); if (a.p.slug === org.slug) throw new Error('Cette adresse est déjà prise : choisissez-en une autre'); d.statut = 'acceptee'; d.espace = a.p.nom;
          return { organisation: a.p.nom, slug: a.p.slug, email: d.email, jeton: 'demo'.repeat(16), expire_le: new Date(Date.now() + 14 * 864e5).toISOString() }; }
        case 'odyris_demande_espace_refuser': { const d = demandes.find(x => x.id === a.p_id); if (d) d.statut = 'refusee'; return null; }
        case 'odyris_org_journal': return [{ at: '2026-12-31T21:12:00Z', acteur: 'accueil@cmci.be', action: 'organisateur_liste_inscrits', cible: null, aal: 'aal1' }];
        default: return null;
      }
    }
  };
})();
