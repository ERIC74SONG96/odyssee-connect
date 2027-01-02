/* Odyris · console interne — script principal (sorti de index.html : politique de contenu sans 'unsafe-inline', audit S7) */
const CFG = { url:'https://nuqmvkutljogqjuhtqrj.supabase.co', key:'sb_publishable_HcVLS83NEdSiaev6IiArvw_asLVlSkg' };
let sb = null, MODE = null;          // MODE: 'reel' | 'demo'
let MOI = null;                      // {nom, role, admin, aal}
let PERSONNES = [], ENROL = null;    // ENROL: {factorId}

const $ = s => document.querySelector(s);
const el = (id) => document.getElementById(id);
function toast(txt, err){ const t=el('toast'); t.textContent=txt; t.className='on'+(err?' err':''); setTimeout(()=>t.className='',3200); }
// Fenêtres maison (confirm/prompt natifs bloqués dans le bac à sable de l'aperçu)
function confirmer(message){
  return new Promise(resolve=>{
    const ov=document.createElement('div'); ov.className='overlay'; ov.style.alignItems='center'; ov.style.justifyContent='center'; ov.style.zIndex='200';
    ov.innerHTML=`<div class="dialog"><p>${echap(message)}</p><div class="dlg-btns"><button class="btn sec" id="d-no">Annuler</button><button class="btn" id="d-yes">Confirmer</button></div></div>`;
    document.body.appendChild(ov);
    const fin=v=>{ ov.remove(); resolve(v); };
    ov.querySelector('#d-yes').onclick=()=>fin(true);
    ov.querySelector('#d-no').onclick=()=>fin(false);
    ov.addEventListener('click',e=>{ if(e.target===ov) fin(false); });
  });
}
function demanderCode(message){
  return new Promise(resolve=>{
    const ov=document.createElement('div'); ov.className='overlay'; ov.style.alignItems='center'; ov.style.justifyContent='center'; ov.style.zIndex='200';
    ov.innerHTML=`<div class="dialog"><p>${echap(message)}</p><input class="code" inputmode="numeric" maxlength="6" placeholder="------"><div class="dlg-btns"><button class="btn sec" id="d-no">Annuler</button><button class="btn" id="d-yes">Valider</button></div></div>`;
    document.body.appendChild(ov);
    const inp=ov.querySelector('input'); setTimeout(()=>inp.focus(),30);
    const fin=v=>{ ov.remove(); resolve(v); };
    ov.querySelector('#d-yes').onclick=()=>fin(inp.value.trim());
    ov.querySelector('#d-no').onclick=()=>fin(null);
    inp.addEventListener('keydown',e=>{ if(e.key==='Enter') fin(inp.value.trim()); });
    ov.addEventListener('click',e=>{ if(e.target===ov) fin(null); });
  });
}
function initiales(n){ return ((n||'?').match(/\p{L}+/gu)||['?']).slice(0,2).map(x=>x[0]).join('').toUpperCase(); }
function fcfa(n){ return (n==null)?'':Number(n).toLocaleString('fr-FR')+' FCFA'; }
function dateCourte(d){ if(!d) return ''; try{return new Date(d).toLocaleDateString('fr-FR',{day:'2-digit',month:'short',year:'numeric'});}catch(e){return d;} }
function dateHeure(d){ if(!d) return ''; try{return new Date(d).toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'});}catch(e){return d;} }

try{ if(window.supabase) sb = window.supabase.createClient(CFG.url, CFG.key); }catch(e){ console.warn(e); }

/* ------------------- CONNEXION ------------------- */
el('btn-login').onclick = connexion;
el('pass').addEventListener('keydown', e=>{ if(e.key==='Enter') connexion(); });
el('btn-mfa').onclick = verifierMfa;
el('btn-lecture').onclick = ()=> entrerApp();        // reste en aal1
el('btn-enrol').onclick = confirmerEnrol;
el('btn-enrol-plus-tard').onclick = ()=> entrerApp();
el('btn-logout').onclick = deconnexion;
el('btn-activer-mfa').onclick = demarrerEnrol;
function montrerEtape(id){ ['etape-login','etape-mfa','etape-enrol'].forEach(e=>el(e).classList.add('cache')); el(id).classList.remove('cache'); }

async function connexion(){
  const m=el('msg-login'); m.className='msg';
  if(!sb){ m.className='msg err'; m.textContent="Service indisponible ici (bac à sable). Utilisez « Voir la démo » ou l'adresse déployée."; return; }
  const email=el('mail').value.trim(), password=el('pass').value;
  if(!email||!password){ m.className='msg err'; m.textContent='Renseignez e-mail et mot de passe.'; return; }
  el('btn-login').disabled=true; m.textContent='Connexion…';
  try{
    const {error} = await sb.auth.signInWithPassword({email,password});
    if(error){ m.className='msg err'; m.textContent='Connexion refusée : '+error.message; el('btn-login').disabled=false; return; }
    MODE='reel';
    await routerMfa();
  }catch(e){ m.className='msg err'; m.textContent='Erreur : '+e.message; }
  el('btn-login').disabled=false;
}

// Décide : code MFA à saisir, enrôlement à faire, ou entrée directe
async function routerMfa(){
  try{
    const {data:aal} = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if(aal && aal.nextLevel==='aal2' && aal.currentLevel!=='aal2'){
      const {data:facteurs} = await sb.auth.mfa.listFactors();
      const totp = (facteurs && facteurs.totp) ? facteurs.totp.filter(f=>f.status==='verified') : [];
      if(totp.length){ ENROL={factorId:totp[0].id}; montrerEtape('etape-mfa'); el('mfa-code').focus(); return; }
      return demarrerEnrol();           // aucun facteur : activer
    }
    await entrerApp();                   // déjà aal2 ou MFA non requise
  }catch(e){ await entrerApp(); }
}

async function verifierMfa(){
  const m=el('msg-mfa'); m.className='msg'; m.textContent='Vérification…';
  const code=el('mfa-code').value.trim();
  try{
    const {data:ch,error:e1}=await sb.auth.mfa.challenge({factorId:ENROL.factorId});
    if(e1) throw e1;
    const {error:e2}=await sb.auth.mfa.verify({factorId:ENROL.factorId,challengeId:ch.id,code});
    if(e2){ m.className='msg err'; m.textContent='Code incorrect.'; return; }
    await entrerApp();
  }catch(e){ m.className='msg err'; m.textContent='Erreur : '+e.message; }
}

// Affiche le QR d'activation. Le code renvoyé par Supabase peut être un
// data-URI (contenant des guillemets) ou du SVG brut : on ne le concatène
// jamais dans une chaîne HTML, sinon le premier guillemet casse l'attribut.
function afficherQr(src){
  const box=el('qr-img'); box.innerHTML='';
  if(!src) return;
  if(/^\s*<svg/i.test(src)){ box.innerHTML=src; }
  else { const img=document.createElement('img'); img.alt='QR'; img.src=src; box.appendChild(img); }
}
async function demarrerEnrol(){
  montrerEtape('etape-enrol');
  const m=el('msg-enrol'); m.className='msg'; m.textContent='Préparation…';
  try{
    const {data,error}=await sb.auth.mfa.enroll({factorType:'totp',friendlyName:'Odyris '+Date.now()});
    if(error) throw error;
    ENROL={factorId:data.id};
    afficherQr(data.totp.qr_code);
    el('qr-secret').textContent = data.totp.secret || '';
    m.textContent='';
  }catch(e){ m.className='msg err'; m.textContent='Impossible d\'activer la MFA : '+e.message; }
}

async function confirmerEnrol(){
  const m=el('msg-enrol'); m.className='msg'; m.textContent='Activation…';
  const code=el('enrol-code').value.trim();
  try{
    const {data:ch,error:e1}=await sb.auth.mfa.challenge({factorId:ENROL.factorId});
    if(e1) throw e1;
    const {error:e2}=await sb.auth.mfa.verify({factorId:ENROL.factorId,challengeId:ch.id,code});
    if(e2){ m.className='msg err'; m.textContent='Code incorrect, réessayez.'; return; }
    toast('Double authentification activée');
    await entrerApp();
  }catch(e){ m.className='msg err'; m.textContent='Erreur : '+e.message; }
}

async function deconnexion(){
  if(sb && MODE==='reel'){ try{ await sb.auth.signOut({scope:'local'}); }catch(e){} }
  location.reload();
}

/* ------------------- ENTRÉE DANS L'APP ------------------- */
async function entrerApp(){
  try{ MOI = await appelMoi(); }
  catch(e){
    // Pas du personnel de L'Odyssée : peut-être responsable d'une organisation (041).
    if((''+e.message).match(/réserv/i) && await entrerCommeOrganisation()) return;
    const m=el('msg-login'); montrerEtape('etape-login');
    m.className='msg err'; m.textContent=(''+e.message).match(/réserv/i)?"Ce compte n'a pas accès à Odyris (ni personnel de L'Odyssée, ni responsable d'une organisation).":'Erreur : '+e.message;
    if(sb&&MODE==='reel'){ try{await sb.auth.signOut({scope:'local'});}catch(_){} }
    return;
  }
  el('ecran-login').style.display='none';
  el('app').style.display='flex';
  // en-tête
  el('h-nom').textContent = MOI.nom || 'Membre du personnel';
  el('h-role').textContent = MOI.admin ? 'Administrateur' : 'Agent';
  el('h-av').textContent = initiales(MOI.nom || 'Odyris');
  majPillMfa();
  el('tab-journal').style.display = MOI.admin ? '' : 'none';
  el('tab-personnel').style.display = MOI.admin ? '' : 'none';
  el('tab-demandes').style.display = MOI.admin ? '' : 'none';
  el('avert-mfa').classList.toggle('cache', MOI.aal==='aal2');
  ouvrirVue('bord');
  proposerEspacesAuPersonnel();          // super-admin : accès aux espaces des organisations
}

function majPillMfa(){
  const p=el('pill-mfa');
  if(MOI.aal==='aal2'){ p.className='mfa-pill on'; p.textContent='🔒 MFA active'; p.style.cursor=''; p.title=''; p.onclick=null; }
  else { p.className='mfa-pill off'; p.textContent='⚠ MFA inactive — activer'; p.style.cursor='pointer'; p.title='Cliquer pour activer la double authentification'; p.onclick=activerMfaDepuisApp; }
}
const peutAgir = ()=> MOI && MOI.aal==='aal2';
// Permet d'activer la MFA sans se déconnecter : on réaffiche l'écran
// d'activation, et à la fin entrerApp() rebascule vers l'app (en aal2).
async function activerMfaDepuisApp(){
  if(MODE!=='reel' || (MOI && MOI.aal==='aal2')) return;
  el('app').style.display='none';
  el('ecran-login').style.display='';
  await demarrerEnrol();
}

/* ------------------- ONGLETS ------------------- */
const VUES=['bord','avalider','personnes','messages','dons','commandes','benevoles','candidatures','demandes','ambassadeurs','hackathons','journal','personnel','obord','odirect','opersonnes','oequipe','ojournal'];
function ouvrirVue(v){
  document.querySelectorAll('.side .nav a').forEach(x=>x.classList.toggle('actif', x.dataset.vue===v));
  VUES.forEach(x=> el('vue-'+x).classList.toggle('cache', x!==v));
  if(MSG_TIMER){ clearInterval(MSG_TIMER); MSG_TIMER=null; }
  if(v.startsWith('o') && typeof ouvrirVueOrg==='function' && ORG_VUES.includes(v)){ ouvrirVueOrg(v); return; }
  if(v==='bord') chargerBord();
  else if(v==='avalider') chargerAValider();
  else if(v==='personnes'){ if(!PERSONNES.length) chargerPersonnes(); else rendrePersonnes(); }
  else if(v==='journal') chargerJournal();
  else if(v==='personnel') chargerPersonnel();
  else if(v==='dons') chargerDons();
  else if(v==='commandes') chargerCommandes();
  else if(v==='benevoles') chargerBenevoles();
  else if(v==='candidatures') chargerCandidatures();
  else if(v==='demandes') chargerDemandes();
  else if(v==='messages'){ chargerMessages(true); MSG_TIMER=setInterval(()=> chargerMessages(), 15000); }
  else if(v==='ambassadeurs') chargerAmbassadeurs();
  else if(v==='hackathons') chargerHackathons();
}
// Action de statut : applique + rafraîchit. Gère le step-up MFA (ex. commande « payée »).
async function majStatut(appel, apres){
  const resync=async ()=>{ if(apres) await apres(); };
  try{ await appel(); toast('Statut mis à jour'); return await resync(); }
  catch(e){
    if(MODE==='reel' && /Reconfirmez|trop ancienne|MFA|authentification/i.test(e.message||'')){
      if(await reauthMfa()){ try{ await appel(); toast('Statut mis à jour'); }catch(e2){ toast('Échec : '+e2.message, true); } }
      return await resync();
    }
    toast('Échec : '+e.message, true); await resync();
  }
}
function selStatut(valeurs, courant, k){
  return `<select class="statut-sel" data-k="${k}">`+valeurs.map(([v,l])=>`<option value="${v}" ${v===courant?'selected':''}>${l}</option>`).join('')+`</select>`;
}
document.querySelectorAll('.side .nav a').forEach(b=> b.onclick=()=> ouvrirVue(b.dataset.vue));

/* ------------------- PERSONNES ------------------- */
async function chargerPersonnes(){
  el('liste').innerHTML='<div class="chargement"><div class="spin"></div>Chargement…</div>';
  try{ PERSONNES = await appelPersonnes(); }
  catch(e){ el('liste').innerHTML='<div class="vide">Erreur : '+e.message+'</div>'; return; }
  rendrePersonnes();
}
el('q').addEventListener('input', rendrePersonnes);

function rendrePersonnes(){
  const q=el('q').value.trim().toLowerCase();
  const filtre = PERSONNES.filter(p=>{
    if(!q) return true;
    return (p.nom||'').toLowerCase().includes(q) || (p.telephone||'').toLowerCase().includes(q) || (p.email||'').toLowerCase().includes(q);
  });
  el('compte-pers').textContent = filtre.length+' personne'+(filtre.length>1?'s':'');
  if(!filtre.length){ el('liste').innerHTML='<div class="vide">Aucune personne'+(PERSONNES.length?' ne correspond.':' pour l\'instant. L\'écran se remplira avec les inscriptions, dons et commandes.')+'</div>'; return; }
  el('liste').innerHTML = filtre.map(p=>`
    <div class="pers" data-cle="${encodeURIComponent(p.cle)}">
      <div class="av">${initiales(p.nom)}</div>
      <div class="info">
        <div class="nom">${echap(p.nom)||'(sans nom)'}</div>
        <div class="sub">${echap(p.telephone||p.email||'')}${p.ville?' · '+echap(p.ville):''}</div>
        <div class="roles">${(p.roles||[]).map(r=>`<span class="rpill ${r}">${r}</span>`).join('')}</div>
      </div>
      <div class="chiffre"><b>${p.nb_operations}</b>opération${p.nb_operations>1?'s':''}${p.don_total?`<div style="margin-top:4px">${fcfa(p.don_total)}</div>`:''}</div>
    </div>`).join('');
  document.querySelectorAll('.pers').forEach(c=> c.onclick=()=> ouvrirFiche(decodeURIComponent(c.dataset.cle)));
}

/* ------------------- FICHE ------------------- */
async function ouvrirFiche(cle){
  el('pan').innerHTML = `<div class="overlay"><div class="panneau"><div class="chargement"><div class="spin"></div>Chargement de la fiche…</div></div></div>`;
  el('pan').querySelector('.overlay').onclick = e=>{ if(e.target.classList.contains('overlay')) el('pan').innerHTML=''; };
  let f;
  try{ f = await appelFiche(cle); }
  catch(e){ el('pan').querySelector('.panneau').innerHTML='<div class="vide">Erreur : '+e.message+'</div>'; return; }
  if(!f){ el('pan').innerHTML=''; return; }
  rendreFiche(cle, f);
}

function rendreFiche(cle, f){
  const p=f.personne||{}, ops=f.operations||[];
  const coord=[p.telephone?`<span>📞 ${echap(p.telephone)}</span>`:'',p.email?`<span>✉ ${echap(p.email)}</span>`:'',p.ville?`<span>📍 ${echap(p.ville)}</span>`:''].join('');
  el('pan').innerHTML = `<div class="overlay"><div class="panneau">
    <div class="pan-tete">
      <button class="fermer" title="Fermer">×</button>
      <div class="roles" style="margin-bottom:4px">${(p.roles||[]).map(r=>`<span class="rpill ${r}">${r}</span>`).join('')}</div>
      <h2>${echap(p.nom)||'(sans nom)'}</h2>
      <div class="coord">${coord||'<span style="opacity:.7">Aucune coordonnée</span>'}</div>
    </div>
    <div class="resume">
      <div class="stat"><div class="n">${ops.length}</div><div class="l">opération${ops.length>1?'s':''}</div></div>
      <div class="stat"><div class="n">${fcfa(p.don_total||0)}</div><div class="l">dons validés</div></div>
      <div class="stat"><div class="n">${dateCourte(p.premier)}</div><div class="l">première activité</div></div>
    </div>
    <div class="ops"><h3>Historique</h3>${ops.map(renduOp).join('')||'<div class="vide">Aucune opération.</div>'}</div>
  </div></div>`;
  const ov=el('pan').querySelector('.overlay');
  ov.onclick=e=>{ if(e.target.classList.contains('overlay')) el('pan').innerHTML=''; };
  el('pan').querySelector('.fermer').onclick=()=> el('pan').innerHTML='';
  el('pan').querySelectorAll('[data-valider]').forEach(b=> b.onclick=()=> validerOp(b.dataset.type, b.dataset.ref, async ()=>{
    const f2=await appelFiche(cle); rendreFiche(cle, f2);
    PERSONNES=await appelPersonnes(); rendrePersonnes();
  }));
}

function renduOp(o){
  const st = statutRendu(o.statut);
  let action='';
  const estInscr = o.role==='coureur' && o.statut && !['paye','annule'].includes(o.statut);
  const estDon = o.role==='donateur' && o.statut && !['valide','annule'].includes(o.statut);
  if(estInscr||estDon){
    const type = estInscr?'paiement':'don';
    const dis = peutAgir()?'':'disabled title="Double authentification requise"';
    action = `<button class="mini" ${dis} data-valider data-type="${type}" data-ref="${echap(o.reference||'')}">Valider ${estInscr?'le paiement':'le don'}</button>`;
  }
  return `<div class="op">
    <div class="haut"><span class="lib">${echap(o.libelle||o.role)}</span><span class="date">${dateCourte(o.date)}</span></div>
    <div class="bas">
      ${o.reference?`<span class="ref">${echap(o.reference)}</span>`:''}
      ${st}
      ${o.montant?`<span class="montant">${fcfa(o.montant)}</span>`:''}
      <span class="act">${action}</span>
    </div></div>`;
}
function statutRendu(s){
  if(!s) return '';
  const ok=['paye','valide','payee','livree','confirmee'], att=['en_attente','paiement_declare','nouvelle'];
  const cls = ok.includes(s)?'ok':att.includes(s)?'attente':'neutre';
  const lib={paye:'Payé',valide:'Validé',en_attente:'En attente',paiement_declare:'Paiement déclaré',annule:'Annulé',nouvelle:'Nouvelle',confirmee:'Confirmée',payee:'Payée',livree:'Livrée',annulee:'Annulée'}[s]||s;
  return `<span class="statut ${cls}">${lib}</span>`;
}

async function validerOp(type, ref, apres){
  if(!peutAgir()){ toast('Activez la double authentification pour valider.', true); return; }
  if(!(await confirmer('Confirmer la validation de '+ref+' ?'))) return;
  try{
    await executerValidation(type, ref, apres);
  }catch(e){
    // Action financière refusée car le second facteur est trop ancien : on propose un step-up.
    if(MODE==='reel' && /Reconfirmez|trop ancienne|MFA/i.test(e.message||'')){
      if(await reauthMfa()){
        try{ await executerValidation(type, ref, apres); }
        catch(e2){ toast('Échec : '+e2.message, true); }
      }
      return;
    }
    toast('Échec : '+e.message, true);
  }
}
async function executerValidation(type, ref, apres){
  const r = await appelValider(type, ref);
  toast(type==='paiement' ? ('Paiement validé — dossard '+r) : 'Don validé');
  if(apres) await apres();
  rafraichirBadge();
}
async function reauthMfa(){
  try{
    let fid = ENROL && ENROL.factorId;
    if(!fid){ const {data}=await sb.auth.mfa.listFactors(); const t=((data&&data.totp)||[]).filter(f=>f.status==='verified'); if(t.length) fid=t[0].id; }
    if(!fid){ toast('Aucun second facteur configuré.', true); return false; }
    const code = await demanderCode('Action financière — reconfirmez votre code MFA (6 chiffres) :');
    if(!code) return false;
    const {data:ch,error:e1}=await sb.auth.mfa.challenge({factorId:fid}); if(e1) throw e1;
    const {error:e2}=await sb.auth.mfa.verify({factorId:fid,challengeId:ch.id,code:code.trim()});
    if(e2){ toast('Code incorrect.', true); return false; }
    if(MOI && MOI.org){ const ctx=await chargerContexteOrg(); MOI.aal=(ctx&&ctx.aal)||MOI.aal; }
    else MOI = await appelMoi();
    majPillMfa();
    return true;
  }catch(e){ toast('Ré-authentification échouée : '+e.message, true); return false; }
}

/* ------------------- JOURNAL ------------------- */
async function chargerJournal(){
  el('journal-contenu').innerHTML='<div class="chargement"><div class="spin"></div>Chargement…</div>';
  let lignes;
  try{ lignes = await appelJournal(); }
  catch(e){ el('journal-contenu').innerHTML='<div class="vide">Erreur : '+e.message+'</div>'; return; }
  el('compte-journal').textContent = lignes.length+' entrée'+(lignes.length>1?'s':'');
  if(!lignes.length){ el('journal-contenu').innerHTML='<div class="vide">Aucune action enregistrée.</div>'; return; }
  const libAction={valider_paiement:'Validation paiement',valider_don:'Validation don'};
  el('journal-contenu').innerHTML = `<table class="journal"><thead><tr>
    <th>Date</th><th>Agent</th><th>Action</th><th>Cible</th><th>MFA</th><th>Détails</th></tr></thead><tbody>
    ${lignes.map(l=>`<tr>
      <td>${dateHeure(l.at)}</td><td>${echap(l.acteur_nom||'—')}</td>
      <td>${libAction[l.action]||echap(l.action)}</td><td class="ref">${echap(l.cible||'')}</td>
      <td>${l.aal==='aal2'?'🔒':'—'}</td>
      <td class="ref">${l.details?echap(JSON.stringify(l.details)):''}</td></tr>`).join('')}
  </tbody></table>`;
  chargerErreurs();
}

/* Erreurs remontées par l'application publique (migration 058) */
async function chargerErreurs(){
  el('erreurs-contenu').innerHTML='<div class="chargement"><div class="spin"></div>Chargement…</div>';
  let lignes;
  try{ lignes = await appelErreurs(); }
  catch(e){ el('erreurs-contenu').innerHTML='<div class="vide">Erreur : '+echap(e.message)+'</div>'; return; }
  el('compte-erreurs').textContent = lignes.length+' erreur'+(lignes.length>1?'s':'');
  if(!lignes.length){ el('erreurs-contenu').innerHTML='<div class="vide">Aucune erreur remontée.</div>'; return; }
  el('erreurs-contenu').innerHTML = `<table class="journal"><thead><tr>
    <th>Dernière fois</th><th>Fois</th><th>Version</th><th>Page</th><th>Message</th><th>Endroit</th></tr></thead><tbody>
    ${lignes.map(l=>`<tr>
      <td>${dateHeure(l.derniere)}</td><td>${echap(l.nombre)}</td><td class="ref">${echap(l.version||'—')}</td>
      <td class="ref">${echap(l.page||'—')}</td><td>${echap(l.message)}</td>
      <td class="ref" title="${echap(l.navigateur||'')}">${echap(l.source||'')}</td></tr>`).join('')}
  </tbody></table>`;
}

function echap(s){ return (s==null?'':''+s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

/* ------------------- TABLEAU DE BORD ------------------- */
function rafraichirBadge(n){ if(n===undefined) return; const b=el('badge-avalider'); if(n>0){ b.textContent=n; b.classList.remove('cache'); } else b.classList.add('cache'); }

async function chargerBord(){
  el('bord-contenu').innerHTML='<div class="chargement"><div class="spin"></div>Chargement…</div>';
  let b;
  try{ b=await appelBord(); }catch(e){ el('bord-contenu').innerHTML='<div class="vide">Erreur : '+echap(e.message)+'</div>'; return; }
  const i=b.inscriptions||{}, d=b.dons||{}, c=b.commandes||{}, f=b.fonds||{}, av=b.a_valider||0;
  rafraichirBadge(av);
  el('bord-contenu').innerHTML=`
    ${av>0?`<div class="avert" style="margin-bottom:16px"><span>💳 ${av} paiement${av>1?'s':''} en attente de validation.</span><button data-ouvrir-vue="avalider">Traiter</button></div>`:''}
    <div class="grp-titre">Inscriptions</div>
    <div class="tuiles">
      <div class="tuile accent"><div class="n">${i.total||0}</div><div class="l">au total</div></div>
      <div class="tuile"><div class="n">${i.payes||0}</div><div class="l">payées</div></div>
      <div class="tuile ${i.paiement_declare?'alerte':''}"><div class="n">${i.paiement_declare||0}</div><div class="l">à valider</div></div>
      <div class="tuile"><div class="n">${i.en_attente||0}</div><div class="l">attente de paiement</div></div>
    </div>
    <div class="grp-titre">Fonds de solidarité</div>
    <div class="tuiles">
      <div class="tuile accent"><div class="n">${fcfa(f.collecte||0)}</div><div class="l">collectés</div></div>
      <div class="tuile"><div class="n">${f.donateurs||0}</div><div class="l">donateurs</div></div>
      <div class="tuile ${d.paiement_declare?'alerte':''}"><div class="n">${d.paiement_declare||0}</div><div class="l">dons à valider</div></div>
    </div>
    <div class="grp-titre">Boutique</div>
    <div class="tuiles">
      <div class="tuile"><div class="n">${c.nouvelle||0}</div><div class="l">nouvelles commandes</div></div>
      <div class="tuile"><div class="n">${c.confirmee||0}</div><div class="l">confirmées</div></div>
      <div class="tuile"><div class="n">${c.livree||0}</div><div class="l">livrées</div></div>
    </div>`;
  el('bord-contenu').querySelectorAll('[data-ouvrir-vue]').forEach(b=> b.onclick=()=> ouvrirVue(b.dataset.ouvrirVue));
}

/* ------------------- FILE À VALIDER ------------------- */
async function chargerAValider(){
  el('avalider-contenu').innerHTML='<div class="chargement"><div class="spin"></div>Chargement…</div>';
  let liste;
  try{ liste=await appelAValider(); }catch(e){ el('avalider-contenu').innerHTML='<div class="vide">Erreur : '+echap(e.message)+'</div>'; return; }
  rafraichirBadge(liste.length);
  el('compte-avalider').textContent=liste.length+' paiement'+(liste.length>1?'s':'');
  if(!liste.length){ el('avalider-contenu').innerHTML='<div class="vide">Aucun paiement en attente de validation. 🎉</div>'; return; }
  el('avalider-contenu').innerHTML=liste.map((o,k)=>`
    <div class="av-ligne">
      <span class="typ ${o.type}">${o.type==='inscription'?'Inscription':'Don'}</span>
      <div><div class="who">${echap(o.nom||'(sans nom)')}</div>
        <div class="meta">${echap(o.telephone||'')} · ${echap(o.operateur||'')} · ${echap(o.transaction_id||'')}</div>
        <div class="ref">${echap(o.reference)} · déclaré ${dateHeure(o.declare_at)}</div></div>
      <span class="mt">${fcfa(o.montant)}</span>
      <button class="mini" ${peutAgir()?'':'disabled title="Double authentification requise"'} data-vav="${k}">Valider</button>
    </div>`).join('');
  el('avalider-contenu').querySelectorAll('[data-vav]').forEach(b=> b.onclick=()=>{
    const o=liste[+b.dataset.vav];
    validerOp(o.type==='inscription'?'paiement':'don', o.reference, async ()=>{ await chargerAValider(); });
  });
}

/* ------------------- PERSONNEL (admin) ------------------- */
// Enveloppe une action admin avec ré-authentification MFA (step-up) si besoin.
async function actionAdmin(appel, apres){
  try{ await appel(); if(apres) await apres(); }
  catch(e){
    if(MODE==='reel' && /Reconfirmez|trop ancienne|MFA|authentification/i.test(e.message||'')){
      if(await reauthMfa()){ try{ await appel(); if(apres) await apres(); }catch(e2){ toast('Échec : '+e2.message, true); } }
      return;
    }
    toast('Échec : '+e.message, true);
  }
}
el('btn-pers-ajouter').onclick = ()=>{
  const email=el('pers-mail').value.trim().toLowerCase(), nom=el('pers-nom').value.trim(), role=el('pers-role').value, pass=el('pers-pass').value;
  if(!email){ toast('E-mail requis', true); return; }
  const vider=()=>{ el('pers-mail').value=''; el('pers-nom').value=''; el('pers-pass').value=''; };
  if(pass){
    if(!/^(?=.*[A-Za-z])(?=.*\d)[\s\S]{12,72}$/.test(pass)){ toast('Mot de passe : 12 caractères minimum, avec lettres et chiffres.', true); return; }
    creerAcces(email, nom, role, pass, vider);
  } else {
    actionAdmin(()=> appelPersonnelAjouter(email, nom, role), async ()=>{
      vider(); toast('Collaborateur ajouté'); await chargerPersonnel();
    });
  }
};
// Création d'un accès (e-mail + mot de passe) via la fonction serveur ; MFA exigée.
async function creerAcces(email, nom, role, pass, vider){
  if(MODE==='demo'){
    try{ await appelCreerAcces(email, nom, role, pass); vider(); toast('Accès créé (démo)'); await chargerPersonnel(); }
    catch(e){ toast('Échec : '+e.message, true); }
    return;
  }
  const faire = async ()=>{
    const {data, error} = await sb.functions.invoke('odyris-creer-acces', {body:{email, nom, role, password:pass}});
    if(error){
      let d=null; try{ d=await error.context.json(); }catch(_){}
      const er=new Error((d&&d.error)||error.message||'Appel échoué'); if(d&&d.code) er.code=d.code; throw er;
    }
    if(!data || !data.ok){ const er=new Error(data?.error||'Échec'); er.code=data?.code; throw er; }
    if(data.avertissement) toast(data.avertissement, true);
  };
  try{ await faire(); toast('Accès créé — communiquez les identifiants au collaborateur.'); vider(); await chargerPersonnel(); }
  catch(e){
    if(e.code==='mfa' || /Reconfirmez|trop ancienne|MFA|authentification/i.test(e.message||'')){
      if(await reauthMfa()){ try{ await faire(); toast('Accès créé — communiquez les identifiants au collaborateur.'); vider(); await chargerPersonnel(); }catch(e2){ toast('Échec : '+e2.message, true); } }
      return;
    }
    toast('Échec : '+e.message, true);
  }
}
async function chargerPersonnel(){
  el('personnel-contenu').innerHTML='<div class="chargement"><div class="spin"></div>Chargement…</div>';
  let liste;
  try{ liste=await appelPersonnelLister(); }catch(e){ el('personnel-contenu').innerHTML='<div class="vide">Erreur : '+echap(e.message)+'</div>'; return; }
  el('compte-personnel').textContent=liste.length+' membre'+(liste.length>1?'s':'');
  el('personnel-contenu').innerHTML=liste.map((m,k)=>`
    <div class="mbr">
      <div class="av">${initiales(m.nom||m.email)}</div>
      <div class="who"><div class="nom">${echap(m.nom||'(sans nom)')} ${m.est_moi?'<span class="moi">vous</span>':''}</div>
        <div class="mail">${echap(m.email||'')}</div></div>
      <select data-role="${k}" ${m.est_moi?'':''}>
        <option value="agent" ${m.role==='agent'?'selected':''}>Agent</option>
        <option value="admin" ${m.role==='admin'?'selected':''}>Administrateur</option>
      </select>
      <button class="btn-retirer" data-ret="${k}" ${m.est_moi?'disabled title="Vous ne pouvez pas vous retirer"':''}>Retirer</button>
    </div>`).join('');
  el('personnel-contenu').querySelectorAll('[data-role]').forEach(sel=> sel.onchange=()=>{
    const m=liste[+sel.dataset.role];
    actionAdmin(()=> appelPersonnelRole(m.user_id, sel.value), chargerPersonnel);
  });
  el('personnel-contenu').querySelectorAll('[data-ret]').forEach(b=> b.onclick=async ()=>{
    const m=liste[+b.dataset.ret];
    if(!(await confirmer('Retirer '+(m.nom||m.email)+' de l\'équipe ? (son compte de connexion reste)'))) return;
    actionAdmin(()=> appelPersonnelRetirer(m.user_id), chargerPersonnel);
  });
}

/* ------------------- DONS (écran dédié) ------------------- */
el('filtre-dons').onchange = chargerDons;
async function chargerDons(){
  const box=el('dons-contenu'); box.innerHTML='<div class="chargement"><div class="spin"></div>Chargement…</div>';
  let liste; const f=el('filtre-dons').value;
  try{ liste=await appelDons(f); }catch(e){ box.innerHTML='<div class="vide">Erreur : '+echap(e.message)+'</div>'; return; }
  el('compte-dons').textContent=liste.length+' don'+(liste.length>1?'s':'');
  if(!liste.length){ box.innerHTML='<div class="vide">Aucun don.</div>'; return; }
  box.innerHTML=liste.map((o,k)=>`
    <div class="av-ligne">
      <div class="corps"><div class="titre2">${echap(o.nom||'(anonyme)')}</div>
        <div class="ssx">${echap(o.telephone||'')}${o.operateur?' · '+echap(o.operateur):''}${o.transaction_id?' · '+echap(o.transaction_id):''}</div>
        <div class="ref">${echap(o.reference)} · ${dateCourte(o.created_at)}</div></div>
      ${statutRendu(o.statut)}
      <span class="mt">${fcfa(o.montant)}</span>
      ${o.statut==='paiement_declare'?`<button class="mini" ${peutAgir()?'':'disabled title="MFA requise"'} data-valdon="${k}">Valider</button>`:''}
    </div>`).join('');
  box.querySelectorAll('[data-valdon]').forEach(b=> b.onclick=()=>{
    const o=liste[+b.dataset.valdon];
    validerOp('don', o.reference, async ()=>{ await chargerDons(); });
  });
}

/* ------------------- COMMANDES ------------------- */
const STATUTS_CMD=[['nouvelle','Nouvelle'],['confirmee','Confirmée'],['payee','Payée'],['livree','Livrée'],['annulee','Annulée']];
async function chargerCommandes(){
  const box=el('commandes-contenu'); box.innerHTML='<div class="chargement"><div class="spin"></div>Chargement…</div>';
  let liste;
  try{ liste=await appelCommandes(); }catch(e){ box.innerHTML='<div class="vide">Erreur : '+echap(e.message)+'</div>'; return; }
  el('compte-commandes').textContent=liste.length+' commande'+(liste.length>1?'s':'');
  if(!liste.length){ box.innerHTML='<div class="vide">Aucune commande.</div>'; return; }
  box.innerHTML=liste.map((o,k)=>`
    <div class="av-ligne">
      <div class="corps"><div class="titre2">${echap(o.nom||'')}</div>
        <div class="ssx">${echap(o.telephone||'')} · ${echap(resumeArticles(o.articles))}</div>
        <div class="ref">${echap(o.reference)} · ${dateCourte(o.created_at)}</div></div>
      ${selStatut(STATUTS_CMD, o.statut, k)}
    </div>`).join('');
  box.querySelectorAll('.statut-sel').forEach(sel=> sel.onchange=()=>{
    const o=liste[+sel.dataset.k];
    majStatut(()=> appelCommandeStatut(o.reference, sel.value), chargerCommandes);
  });
}
function resumeArticles(a){
  try{ const arr=Array.isArray(a)?a:JSON.parse(a); return arr.map(x=>[x.article,x.taille].filter(Boolean).join(' ')).join(', ')||'—'; }
  catch(e){ return '—'; }
}

/* ------------------- BÉNÉVOLES ------------------- */
const STATUTS_BEN=[['nouveau','Nouveau'],['contacte','Contacté'],['retenu','Retenu'],['decline','Décliné']];
async function chargerBenevoles(){
  const box=el('benevoles-contenu'); box.innerHTML='<div class="chargement"><div class="spin"></div>Chargement…</div>';
  let liste;
  try{ liste=await appelBenevoles(); }catch(e){ box.innerHTML='<div class="vide">Erreur : '+echap(e.message)+'</div>'; return; }
  el('compte-benevoles').textContent=liste.length+' bénévole'+(liste.length>1?'s':'');
  if(!liste.length){ box.innerHTML='<div class="vide">Aucun bénévole.</div>'; return; }
  box.innerHTML=liste.map((o,k)=>`
    <div class="av-ligne">
      <div class="corps"><div class="titre2">${echap((o.prenom?o.prenom+' ':'')+(o.nom||''))}</div>
        <div class="ssx">${echap(o.telephone||'')}${o.ville?' · '+echap(o.ville):''}</div>
        <div>${(o.missions||[]).map(m=>`<span class="tag">${echap(m)}</span>`).join('')}</div></div>
      ${selStatut(STATUTS_BEN, o.statut, k)}
    </div>`).join('');
  box.querySelectorAll('.statut-sel').forEach(sel=> sel.onchange=()=>{
    const o=liste[+sel.dataset.k];
    majStatut(()=> appelBenevoleStatut(o.reference, sel.value), chargerBenevoles);
  });
}

/* ------------------- CANDIDATURES ------------------- */
const STATUTS_CAN=[['nouveau','Nouveau'],['en_cours','En cours'],['accepte','Accepté'],['refuse','Refusé']];
const LIB_TYPE={ambassadeur:'Ambassadeur',partenaire:'Partenaire / sponsor',projet:'Projet'};
el('filtre-candidatures').onchange = chargerCandidatures;
async function chargerCandidatures(){
  const box=el('candidatures-contenu'); box.innerHTML='<div class="chargement"><div class="spin"></div>Chargement…</div>';
  let liste; const f=el('filtre-candidatures').value;
  try{ liste=await appelCandidatures(f); }catch(e){ box.innerHTML='<div class="vide">Erreur : '+echap(e.message)+'</div>'; return; }
  el('compte-candidatures').textContent=liste.length+' candidature'+(liste.length>1?'s':'');
  if(!liste.length){ box.innerHTML='<div class="vide">Aucune candidature.</div>'; return; }
  box.innerHTML=liste.map((o,k)=>`
    <div class="av-ligne">
      <span class="typ ${o.type}">${LIB_TYPE[o.type]||o.type}</span>
      <div class="corps"><div class="titre2">${echap(o.nom||'')}${o.organisation?' — '+echap(o.organisation):''}</div>
        <div class="ssx">${echap(o.telephone||'')}${o.email?' · '+echap(o.email):''}${o.ville?' · '+echap(o.ville):''}</div>
        ${o.titre?`<div class="ssx"><b>${echap(o.titre)}</b></div>`:''}
        <div class="ssx">${echap((o.message||'').slice(0,160))}${(o.message||'').length>160?'…':''}</div></div>
      ${selStatut(STATUTS_CAN, o.statut, k)}
    </div>`).join('');
  box.querySelectorAll('.statut-sel').forEach(sel=> sel.onchange=()=>{
    const o=liste[+sel.dataset.k];
    majStatut(()=> appelCandidatureStatut(o.reference, sel.value), chargerCandidatures);
  });
}

/* ------------------- MESSAGERIE ------------------- */
let MSG_TIMER=null;
function heureCourte(d){ if(!d) return ''; try{ return new Date(d).toLocaleString('fr-FR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}); }catch(e){ return d; } }
el('btn-msg-envoyer').onclick = envoyerMsg;
el('msg-texte').addEventListener('keydown', e=>{ if(e.key==='Enter' && (e.ctrlKey||e.metaKey)){ e.preventDefault(); envoyerMsg(); } });
async function envoyerMsg(){
  const t=el('msg-texte').value.trim();
  if(!t) return;
  el('btn-msg-envoyer').disabled=true;
  try{ await appelMessagePoster(t); el('msg-texte').value=''; await chargerMessages(true); }
  catch(e){ toast('Échec : '+e.message, true); }
  el('btn-msg-envoyer').disabled=false;
}
async function chargerMessages(scroll){
  const box=el('msg-fil'); let liste;
  try{ liste=await appelMessages(); }catch(e){ box.innerHTML='<div class="vide">Erreur : '+echap(e.message)+'</div>'; return; }
  el('compte-msg').textContent=liste.length+' message'+(liste.length>1?'s':'');
  if(!liste.length){ box.innerHTML='<div class="vide">Aucun message. Lance la discussion !</div>'; return; }
  const presDuBas = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  box.innerHTML=liste.map((m,k)=>`
    <div class="msg-item ${m.est_moi?'moi':''}">
      <div class="av">${echap(initiales(m.auteur_nom||'?'))}</div>
      <div class="msg-col"><div class="msg-meta">${echap(m.auteur_nom||'—')} · ${heureCourte(m.created_at)}</div>
        <div class="msg-bulle"><div class="msg-txt">${echap(m.texte)}</div></div>
        ${(m.est_moi||MOI.admin)?`<button class="msg-sup" data-msgdel="${k}">Supprimer</button>`:''}</div>
    </div>`).join('');
  box.querySelectorAll('[data-msgdel]').forEach(b=> b.onclick=async()=>{ const m=liste[+b.dataset.msgdel]; if(!await confirmer('Supprimer ce message ?')) return; try{ await appelMessageSupprimer(m.id); await chargerMessages(); }catch(e){ toast('Échec : '+e.message, true);} });
  if(scroll || presDuBas) box.scrollTop=box.scrollHeight;
}

/* ------------------- AMBASSADEURS ------------------- */
const STATUTS_AMB=[['actif','Actif'],['suspendu','Suspendu'],['retire','Retiré']];
el('filtre-amb').onchange = chargerAmbassadeurs;
el('btn-amb-ajouter').onclick = ajoutAmb;
function litFormAmb(){
  return { nom:el('amb-nom').value.trim(), prenom:el('amb-prenom').value.trim(), commune:el('amb-commune').value.trim(),
    numero_carte:el('amb-carte').value.trim(), date_remise:el('amb-date').value||null,
    telephone:el('amb-tel').value.trim(), email:el('amb-mail').value.trim(), adresse:el('amb-adresse').value.trim() };
}
function videFormAmb(){ ['amb-nom','amb-prenom','amb-commune','amb-carte','amb-date','amb-tel','amb-mail','amb-adresse'].forEach(i=> el(i).value=''); }
async function ajoutAmb(){
  const a=litFormAmb();
  if(!a.nom){ toast('Nom requis', true); return; }
  try{ await appelAmbassadeurCreer(a); videFormAmb(); toast('Ambassadeur ajouté'); await chargerAmbassadeurs(); }
  catch(e){ toast('Échec : '+e.message, true); }
}
async function chargerAmbassadeurs(){
  const box=el('amb-contenu'); box.innerHTML='<div class="chargement"><div class="spin"></div>Chargement…</div>';
  let liste; const f=el('filtre-amb').value;
  try{ liste=await appelAmbassadeurs(f); }catch(e){ box.innerHTML='<div class="vide">Erreur : '+echap(e.message)+'</div>'; return; }
  el('compte-amb').textContent=liste.length+' ambassadeur'+(liste.length>1?'s':'');
  if(!liste.length){ box.innerHTML='<div class="vide">Aucun ambassadeur.</div>'; return; }
  box.innerHTML=liste.map((a,k)=>`
    <div class="av-ligne">
      <div class="corps"><div class="titre2">${echap((a.prenom?a.prenom+' ':'')+a.nom)}</div>
        <div class="ssx">${a.commune?echap(a.commune):''}${a.numero_carte?' · carte '+echap(a.numero_carte):''}${a.date_remise?' · remise '+dateCourte(a.date_remise):''}</div>
        <div class="ref">${a.telephone?echap(a.telephone):''}${a.email?' · '+echap(a.email):''}${a.adresse?' · '+echap(a.adresse):''}</div></div>
      ${selStatut(STATUTS_AMB, a.statut, k)}
      <button class="mini" data-ambedit="${k}">Modifier</button>
      ${MOI.admin?`<button class="mini danger" data-ambdel="${k}">Suppr.</button>`:''}
    </div>`).join('');
  box.querySelectorAll('.statut-sel').forEach(sel=> sel.onchange=()=>{ const a=liste[+sel.dataset.k]; majStatut(()=> appelAmbassadeurStatut(a.id, sel.value), chargerAmbassadeurs); });
  box.querySelectorAll('[data-ambedit]').forEach(b=> b.onclick=()=> editerAmb(liste[+b.dataset.ambedit]));
  box.querySelectorAll('[data-ambdel]').forEach(b=> b.onclick=()=> supprimerAmb(liste[+b.dataset.ambdel]));
}
async function supprimerAmb(a){
  if(!await confirmer('Supprimer l\'ambassadeur « '+((a.prenom?a.prenom+' ':'')+a.nom)+' » ?')) return;
  try{ await appelAmbassadeurSupprimer(a.id); toast('Ambassadeur supprimé'); await chargerAmbassadeurs(); }
  catch(e){ toast('Échec : '+e.message, true); }
}
function editerAmb(a){
  const ov=document.createElement('div'); ov.className='overlay'; ov.style.alignItems='center'; ov.style.justifyContent='center'; ov.style.zIndex='200';
  const v=(s)=> echap(s||'');
  ov.innerHTML='<div class="dialog" style="max-width:460px">'
    +'<p style="font-weight:700;margin-bottom:12px">Modifier l\'ambassadeur</p>'
    +'<div class="pers-form" style="flex-direction:column;gap:8px">'
    +'<input id="e-nom" placeholder="nom" value="'+v(a.nom)+'">'
    +'<input id="e-prenom" placeholder="prénom" value="'+v(a.prenom)+'">'
    +'<input id="e-commune" placeholder="commune" value="'+v(a.commune)+'">'
    +'<input id="e-carte" placeholder="n° de carte" value="'+v(a.numero_carte)+'">'
    +'<input id="e-date" type="date" value="'+(a.date_remise?v((''+a.date_remise).slice(0,10)):'')+'">'
    +'<input id="e-tel" placeholder="téléphone" value="'+v(a.telephone)+'">'
    +'<input id="e-mail" placeholder="e-mail" value="'+v(a.email)+'">'
    +'<input id="e-adresse" placeholder="adresse" value="'+v(a.adresse)+'">'
    +'</div>'
    +'<div class="dlg-btns" style="margin-top:14px"><button class="btn sec" id="e-annuler">Annuler</button><button class="btn" id="e-ok">Enregistrer</button></div></div>';
  document.body.appendChild(ov);
  const fin=()=> ov.remove();
  ov.querySelector('#e-annuler').onclick=fin;
  ov.addEventListener('click',e=>{ if(e.target===ov) fin(); });
  const g=(id)=> ov.querySelector('#'+id).value.trim();
  ov.querySelector('#e-ok').onclick=async()=>{
    const maj={ id:a.id, nom:g('e-nom'), prenom:g('e-prenom'), commune:g('e-commune'), numero_carte:g('e-carte'),
      date_remise:ov.querySelector('#e-date').value||null, telephone:g('e-tel'), email:g('e-mail'), adresse:g('e-adresse') };
    if(!maj.nom){ toast('Nom requis', true); return; }
    try{ await appelAmbassadeurModifier(maj); fin(); toast('Modifié'); await chargerAmbassadeurs(); }
    catch(e){ toast('Échec : '+e.message, true); }
  };
}

/* ------------------- HACKATHONS ------------------- */
const STATUTS_HK=[['planifie','Planifié'],['en_cours','En cours'],['termine','Terminé']];
const ROLES_HK=[['participant','Participant'],['mentor','Mentor'],['jury','Jury'],['organisation','Organisation']];
const LIBROLE=(r)=> ({participant:'Participant',mentor:'Mentor',jury:'Jury',organisation:'Organisation'})[r]||r;
let HK_SELECT=null; // id de l'édition ouverte

el('btn-hk-creer').onclick = ()=>{
  const nom=el('hk-nom').value.trim(), lieu=el('hk-lieu').value.trim(), date=el('hk-date').value||null;
  if(!nom){ toast('Nom de l\'édition requis', true); return; }
  (async()=>{
    try{ await appelHackathonCreer(nom, lieu, date); el('hk-nom').value=''; el('hk-lieu').value=''; el('hk-date').value=''; toast('Édition créée'); await chargerHackathons(); }
    catch(e){ toast('Échec : '+e.message, true); }
  })();
};

async function chargerHackathons(){
  const box=el('hk-editions'); box.innerHTML='<div class="chargement"><div class="spin"></div>Chargement…</div>';
  let liste;
  try{ liste=await appelHackathons(); }catch(e){ box.innerHTML='<div class="vide">Erreur : '+echap(e.message)+'</div>'; return; }
  el('compte-hk').textContent=liste.length+' édition'+(liste.length>1?'s':'');
  if(!liste.length){ box.innerHTML='<div class="vide">Aucune édition. Crée la première ci-dessus.</div>'; el('hk-detail').classList.add('cache'); HK_SELECT=null; return; }
  box.innerHTML=liste.map((h,k)=>`
    <div class="av-ligne">
      <div class="corps"><div class="titre2">${echap(h.nom)}</div>
        <div class="ssx">${h.lieu?echap(h.lieu)+' · ':''}${h.date_event?dateCourte(h.date_event):'date à définir'}</div>
        <div class="ref">${h.nb_participants} participant${h.nb_participants>1?'s':''} · ${h.nb_laureats} lauréat${h.nb_laureats>1?'s':''}</div></div>
      ${selStatut(STATUTS_HK, h.statut, k)}
      <button class="mini" data-hkopen="${k}">Participants</button>
      ${MOI.admin?`<button class="mini danger" data-hkdel="${k}">Suppr.</button>`:''}
    </div>`).join('');
  box.querySelectorAll('.statut-sel').forEach(sel=> sel.onchange=()=>{ const h=liste[+sel.dataset.k]; majStatut(()=> appelHackathonStatut(h.id, sel.value), chargerHackathons); });
  box.querySelectorAll('[data-hkopen]').forEach(b=> b.onclick=()=>{ ouvrirEdition(liste[+b.dataset.hkopen]); });
  box.querySelectorAll('[data-hkdel]').forEach(b=> b.onclick=()=>{ supprimerEdition(liste[+b.dataset.hkdel]); });
  if(HK_SELECT){ const h=liste.find(x=>x.id===HK_SELECT); if(h) ouvrirEdition(h); else { el('hk-detail').classList.add('cache'); HK_SELECT=null; } }
}

async function supprimerEdition(h){
  if(!await confirmer(`Supprimer l'édition « ${h.nom} » et tous ses participants ? Action irréversible.`)) return;
  try{ await appelHackathonSupprimer(h.id); if(HK_SELECT===h.id){ HK_SELECT=null; el('hk-detail').classList.add('cache'); } toast('Édition supprimée'); await chargerHackathons(); }
  catch(e){ toast('Échec : '+e.message, true); }
}

async function ouvrirEdition(h){
  HK_SELECT=h.id;
  const d=el('hk-detail'); d.classList.remove('cache');
  d.innerHTML='<div class="chargement"><div class="spin"></div>Chargement…</div>';
  let parts;
  try{ parts=await appelHackathonParticipants(h.id); }catch(e){ d.innerHTML='<div class="vide">Erreur : '+echap(e.message)+'</div>'; return; }
  d.innerHTML=`
    <div class="barre" style="margin-top:14px"><strong>Participants — ${echap(h.nom)}</strong><span class="compte">${parts.length}</span></div>
    <div class="pers-ajout">
      <div class="pers-form">
        <input id="pt-nom" type="text" placeholder="nom">
        <input id="pt-prenom" type="text" placeholder="prénom (facultatif)">
        <input id="pt-equipe" type="text" placeholder="équipe (facultatif)">
        <input id="pt-projet" type="text" placeholder="projet (facultatif)">
        <select id="pt-role">${ROLES_HK.map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select>
        <label class="pt-lau"><input id="pt-laureat" type="checkbox"> Lauréat</label>
        <button class="mini" id="btn-pt-ajouter">Ajouter</button>
      </div>
    </div>
    <div id="pt-liste"></div>`;
  el('btn-pt-ajouter').onclick = ()=>{
    const nom=el('pt-nom').value.trim();
    if(!nom){ toast('Nom requis', true); return; }
    const p={nom, prenom:el('pt-prenom').value.trim(), equipe:el('pt-equipe').value.trim(), projet:el('pt-projet').value.trim(), role:el('pt-role').value, laureat:el('pt-laureat').checked};
    (async()=>{
      try{ await appelParticipantAjouter(h.id, p); toast('Participant ajouté'); await ouvrirEdition(h); await chargerHackathons(); }
      catch(e){ toast('Échec : '+e.message, true); }
    })();
  };
  rendreParticipants(h, parts);
}

function rendreParticipants(h, parts){
  const box=el('pt-liste');
  if(!parts.length){ box.innerHTML='<div class="vide">Aucun participant pour cette édition.</div>'; return; }
  box.innerHTML=parts.map((p,k)=>`
    <div class="av-ligne">
      <div class="corps"><div class="titre2">${echap((p.prenom?p.prenom+' ':'')+p.nom)} ${p.laureat?'<span class="tag lau">Lauréat</span>':''}</div>
        <div class="ssx">${p.equipe?'Équipe '+echap(p.equipe):''}${p.projet?' · '+echap(p.projet):''}${p.ville?' · '+echap(p.ville):''}</div>
        <div class="ref">${LIBROLE(p.role)}${p.telephone?' · '+echap(p.telephone):''}${p.email?' · '+echap(p.email):''}</div></div>
      <button class="mini" data-ptlau="${k}">${p.laureat?'Retirer lauréat':'Marquer lauréat'}</button>
      <button class="mini danger" data-ptdel="${k}">Retirer</button>
    </div>`).join('');
  box.querySelectorAll('[data-ptlau]').forEach(b=> b.onclick=async()=>{ const p=parts[+b.dataset.ptlau]; try{ await appelParticipantLaureat(p.id, !p.laureat); await ouvrirEdition(h); await chargerHackathons(); }catch(e){ toast('Échec : '+e.message, true);} });
  box.querySelectorAll('[data-ptdel]').forEach(b=> b.onclick=async()=>{ const p=parts[+b.dataset.ptdel]; if(!await confirmer(`Retirer ${p.nom} de cette édition ?`)) return; try{ await appelParticipantRetirer(p.id); await ouvrirEdition(h); await chargerHackathons(); }catch(e){ toast('Échec : '+e.message, true);} });
}

/* =================================================================
   COUCHE DONNÉES : réel (Supabase RPC) ou démo (en mémoire)
   ================================================================= */
async function appelMoi(){
  if(MODE==='demo') return {nom:'Gédéon (démo)',role:'admin',admin:true,aal:'aal2'};
  const {data,error}=await sb.rpc('odyris_moi'); if(error) throw error; return data;
}
async function appelPersonnes(){
  if(MODE==='demo') return DEMO.personnes;
  const {data,error}=await sb.rpc('odyris_personnes'); if(error) throw error; return data||[];
}
async function appelFiche(cle){
  if(MODE==='demo') return DEMO.fiche(cle);
  const {data,error}=await sb.rpc('odyris_fiche',{p_cle:cle}); if(error) throw error; return data;
}
async function appelValider(type, ref){
  if(MODE==='demo') return DEMO.valider(type, ref);
  if(type==='paiement'){ const {data,error}=await sb.rpc('odyris_valider_paiement',{p_reference:ref}); if(error) throw error; return data; }
  const {error}=await sb.rpc('odyris_valider_don',{p_reference:ref}); if(error) throw error; return null;
}
async function appelJournal(){
  if(MODE==='demo') return DEMO.journal;
  const {data,error}=await sb.rpc('odyris_journal_lire',{p_limit:100}); if(error) throw error; return data||[];
}
async function appelErreurs(){
  if(MODE==='demo') return [];
  const {data,error}=await sb.rpc('odyris_erreurs_lire',{p_limit:100}); if(error) throw error; return data||[];
}
async function appelBord(){
  if(MODE==='demo') return DEMO.bord();
  const {data,error}=await sb.rpc('odyris_tableau_bord'); if(error) throw error; return data;
}
async function appelAValider(){
  if(MODE==='demo') return DEMO.aValider();
  const {data,error}=await sb.rpc('odyris_a_valider'); if(error) throw error; return data||[];
}
async function appelPersonnelLister(){
  if(MODE==='demo') return DEMO.personnel();
  const {data,error}=await sb.rpc('odyris_personnel_lister'); if(error) throw error; return data||[];
}
async function appelPersonnelAjouter(email, nom, role){
  if(MODE==='demo') return DEMO.persAjouter(email, nom, role);
  const {error}=await sb.rpc('odyris_personnel_ajouter',{p_email:email,p_nom:nom,p_role:role}); if(error) throw error;
}
async function appelCreerAcces(email, nom, role, pass){
  // En démo uniquement : on simule la création en ajoutant au personnel.
  if(MODE==='demo') return DEMO.persAjouter(email, nom, role);
  // En réel, l'appel passe par sb.functions.invoke('odyris-creer-acces') dans creerAcces().
}
async function appelPersonnelRole(uid, role){
  if(MODE==='demo') return DEMO.persRole(uid, role);
  const {error}=await sb.rpc('odyris_personnel_role',{p_user_id:uid,p_role:role}); if(error) throw error;
}
async function appelPersonnelRetirer(uid){
  if(MODE==='demo') return DEMO.persRetirer(uid);
  const {error}=await sb.rpc('odyris_personnel_retirer',{p_user_id:uid}); if(error) throw error;
}
async function appelDons(statut){
  if(MODE==='demo') return DEMO.dons(statut);
  const {data,error}=await sb.rpc('odyris_dons',{p_statut:statut||null}); if(error) throw error; return data||[];
}
async function appelCommandes(){
  if(MODE==='demo') return DEMO.commandes();
  const {data,error}=await sb.rpc('odyris_commandes'); if(error) throw error; return data||[];
}
async function appelCommandeStatut(ref, statut){
  if(MODE==='demo') return DEMO.cmdStatut(ref, statut);
  const {error}=await sb.rpc('odyris_commande_statut',{p_reference:ref,p_statut:statut}); if(error) throw error;
}
async function appelBenevoles(){
  if(MODE==='demo') return DEMO.benevoles();
  const {data,error}=await sb.rpc('odyris_benevoles'); if(error) throw error; return data||[];
}
async function appelBenevoleStatut(ref, statut){
  if(MODE==='demo') return DEMO.benStatut(ref, statut);
  const {error}=await sb.rpc('odyris_benevole_statut',{p_reference:ref,p_statut:statut}); if(error) throw error;
}
async function appelCandidatures(type){
  if(MODE==='demo') return DEMO.candidatures(type);
  const {data,error}=await sb.rpc('odyris_candidatures',{p_type:type||null}); if(error) throw error; return data||[];
}
async function appelCandidatureStatut(ref, statut){
  if(MODE==='demo') return DEMO.canStatut(ref, statut);
  const {error}=await sb.rpc('odyris_candidature_statut',{p_reference:ref,p_statut:statut}); if(error) throw error;
}
async function appelMessages(){
  if(MODE==='demo') return DEMO.msgListe();
  const {data,error}=await sb.rpc('odyris_messages_lister',{p_limite:100}); if(error) throw error; return data||[];
}
async function appelMessagePoster(texte){
  if(MODE==='demo') return DEMO.msgPoster(texte);
  const {error}=await sb.rpc('odyris_message_poster',{p_texte:texte}); if(error) throw error;
}
async function appelMessageSupprimer(id){
  if(MODE==='demo') return DEMO.msgSupprimer(id);
  const {error}=await sb.rpc('odyris_message_supprimer',{p_id:id}); if(error) throw error;
}
async function appelAmbassadeurs(statut){
  if(MODE==='demo') return DEMO.ambListe(statut);
  const {data,error}=await sb.rpc('odyris_ambassadeurs_lister',{p_statut:statut||null}); if(error) throw error; return data||[];
}
async function appelAmbassadeurCreer(a){
  if(MODE==='demo') return DEMO.ambCreer(a);
  const {error}=await sb.rpc('odyris_ambassadeur_creer',{p_nom:a.nom,p_prenom:a.prenom||null,p_commune:a.commune||null,p_numero_carte:a.numero_carte||null,p_date_remise:a.date_remise||null,p_email:a.email||null,p_telephone:a.telephone||null,p_adresse:a.adresse||null}); if(error) throw error;
}
async function appelAmbassadeurModifier(a){
  if(MODE==='demo') return DEMO.ambModifier(a);
  const {error}=await sb.rpc('odyris_ambassadeur_modifier',{p_id:a.id,p_nom:a.nom,p_prenom:a.prenom||null,p_commune:a.commune||null,p_numero_carte:a.numero_carte||null,p_date_remise:a.date_remise||null,p_email:a.email||null,p_telephone:a.telephone||null,p_adresse:a.adresse||null}); if(error) throw error;
}
async function appelAmbassadeurStatut(id, statut){
  if(MODE==='demo') return DEMO.ambStatut(id, statut);
  const {error}=await sb.rpc('odyris_ambassadeur_statut',{p_id:id,p_statut:statut}); if(error) throw error;
}
async function appelAmbassadeurSupprimer(id){
  if(MODE==='demo') return DEMO.ambSupprimer(id);
  const {error}=await sb.rpc('odyris_ambassadeur_supprimer',{p_id:id}); if(error) throw error;
}
async function appelHackathons(){
  if(MODE==='demo') return DEMO.hkListe();
  const {data,error}=await sb.rpc('odyris_hackathons_lister'); if(error) throw error; return data||[];
}
async function appelHackathonCreer(nom, lieu, date){
  if(MODE==='demo') return DEMO.hkCreer(nom, lieu, date);
  const {error}=await sb.rpc('odyris_hackathon_creer',{p_nom:nom,p_lieu:lieu||null,p_date:date||null}); if(error) throw error;
}
async function appelHackathonStatut(id, statut){
  if(MODE==='demo') return DEMO.hkStatut(id, statut);
  const {error}=await sb.rpc('odyris_hackathon_statut',{p_id:id,p_statut:statut}); if(error) throw error;
}
async function appelHackathonSupprimer(id){
  if(MODE==='demo') return DEMO.hkSupprimer(id);
  const {error}=await sb.rpc('odyris_hackathon_supprimer',{p_id:id}); if(error) throw error;
}
async function appelHackathonParticipants(id){
  if(MODE==='demo') return DEMO.hkParticipants(id);
  const {data,error}=await sb.rpc('odyris_hackathon_participants',{p_hackathon_id:id}); if(error) throw error; return data||[];
}
async function appelParticipantAjouter(id, p){
  if(MODE==='demo') return DEMO.ptAjouter(id, p);
  const {error}=await sb.rpc('odyris_participant_ajouter',{p_hackathon_id:id,p_nom:p.nom,p_prenom:p.prenom||null,p_equipe:p.equipe||null,p_projet:p.projet||null,p_role:p.role||'participant',p_laureat:!!p.laureat,p_telephone:p.telephone||null,p_email:p.email||null,p_ville:p.ville||null}); if(error) throw error;
}
async function appelParticipantLaureat(id, laureat){
  if(MODE==='demo') return DEMO.ptLaureat(id, laureat);
  const {error}=await sb.rpc('odyris_participant_laureat',{p_id:id,p_laureat:!!laureat}); if(error) throw error;
}
async function appelParticipantRetirer(id){
  if(MODE==='demo') return DEMO.ptRetirer(id);
  const {error}=await sb.rpc('odyris_participant_retirer',{p_id:id}); if(error) throw error;
}

/* ------------------- DONNÉES DE DÉMO ------------------- */
const DEMO = (()=> {
  const personnes = [
    {cle:'237691000001',nom:'Salla Mbarga',telephone:'+237 6 91 00 00 01',email:'salla.mbarga@exemple.cm',ville:'Yaoundé',roles:['coureur','donateur'],nb_operations:3,premier:'2026-10-02',dernier:'2026-11-20',don_total:5000},
    {cle:'237692000002',nom:'Awa NdONGO',telephone:'+237 6 92 00 00 02',email:'',ville:'Douala',roles:['donateur'],nb_operations:1,premier:'2026-11-10',dernier:'2026-11-10',don_total:0},
    {cle:'237693000003',nom:'Jean-Paul Essomba',telephone:'+237 6 93 00 00 03',email:'jp.essomba@exemple.cm',ville:'Yaoundé',roles:['coureur'],nb_operations:1,premier:'2026-11-18',dernier:'2026-11-18',don_total:0},
    {cle:'237694000004',nom:'Marie Fotso',telephone:'+237 6 94 00 00 04',email:'marie.fotso@exemple.cm',ville:'Bafoussam',roles:['benevole','coureur'],nb_operations:2,premier:'2026-09-15',dernier:'2026-11-05',don_total:0},
    {cle:'237695000005',nom:'Boris Kamga',telephone:'+237 6 95 00 00 05',email:'',ville:'Yaoundé',roles:['boutique'],nb_operations:1,premier:'2026-11-22',dernier:'2026-11-22',don_total:0},
  ];
  const fiches = {
    '237691000001':{personne:personnes[0],operations:[
      {role:'donateur',libelle:'Don au Fonds de solidarité',date:'2026-11-20',montant:5000,statut:'valide',reference:'DON-A1B2C3'},
      {role:'coureur',libelle:'Inscription 10 km — travailleur',date:'2026-11-18',montant:1000,statut:'paiement_declare',reference:'ODY-7788AA'},
      {role:'donateur',libelle:'Don au Fonds de solidarité',date:'2026-10-02',montant:2000,statut:'en_attente',reference:'DON-9900BB'},
    ]},
    '237692000002':{personne:personnes[1],operations:[
      {role:'donateur',libelle:'Don au Fonds de solidarité',date:'2026-11-10',montant:3000,statut:'paiement_declare',reference:'DON-CD12EF'},
    ]},
    '237693000003':{personne:personnes[2],operations:[
      {role:'coureur',libelle:'Inscription 5 km — étudiant',date:'2026-11-18',montant:500,statut:'en_attente',reference:'ODY-4455CC'},
    ]},
    '237694000004':{personne:personnes[3],operations:[
      {role:'benevole',libelle:'Bénévolat — logistique, accueil',date:'2026-11-05',montant:null,statut:'confirmee',reference:'BEN-220011'},
      {role:'coureur',libelle:'Inscription 3 km — étudiant',date:'2026-09-15',montant:500,statut:'paye',reference:'ODY-1122DD'},
    ]},
    '237695000005':{personne:personnes[4],operations:[
      {role:'boutique',libelle:'Commande boutique — t-shirt',date:'2026-11-22',montant:null,statut:'nouvelle',reference:'CMD-556677'},
    ]},
  };
  const journal = [
    {at:'2026-11-22T09:14:00Z',acteur_nom:'Gédéon (démo)',action:'valider_paiement',cible:'ODY-1122DD',aal:'aal2',details:{dossard:10234}},
    {at:'2026-11-20T16:40:00Z',acteur_nom:'Gédéon (démo)',action:'valider_don',cible:'DON-A1B2C3',aal:'aal2',details:{montant:5000}},
  ];
  const toutesOps=()=>{ let r=[]; for(const k in fiches){ const p=fiches[k].personne; for(const o of fiches[k].operations) r.push({...o, nomP:p.nom, tel:p.telephone}); } return r; };
  let equipe=[
    {user_id:'u-moi', email:'gedeon.tchuisseu@odyssee-env.org', nom:'Gédéon (démo)', role:'admin', created_at:'2026-09-01', est_moi:true},
    {user_id:'u-1', email:'awa.ndongo@odyssee-env.org', nom:'Awa Ndongo', role:'agent', created_at:'2026-10-12', est_moi:false},
  ];
  let dons=[
    {reference:'DON-A1B2C3', nom:'Salla Mbarga', telephone:'+237 6 91 00 00 01', montant:5000, statut:'valide', operateur:'orange', transaction_id:'OM112233', created_at:'2026-11-20'},
    {reference:'DON-CD12EF', nom:'Awa Ndongo', telephone:'+237 6 92 00 00 02', montant:3000, statut:'paiement_declare', operateur:'mtn', transaction_id:'MTN99881', created_at:'2026-11-10'},
    {reference:'DON-9900BB', nom:'Anonyme', telephone:'+237 6 93 00 00 09', montant:2000, statut:'en_attente', operateur:null, transaction_id:null, created_at:'2026-10-02'},
  ];
  let commandes=[
    {reference:'CMD-556677', nom:'Boris Kamga', telephone:'+237 6 95 00 00 05', articles:[{article:'T-shirt',taille:'L'}], statut:'nouvelle', created_at:'2026-11-22'},
    {reference:'CMD-334455', nom:'Marie Fotso', telephone:'+237 6 94 00 00 04', articles:[{article:'Casquette'},{article:'Gourde'}], statut:'payee', created_at:'2026-11-18'},
  ];
  let benevoles=[
    {reference:'BEN-220011', nom:'Fotso', prenom:'Marie', telephone:'+237 6 94 00 00 04', email:'marie.fotso@exemple.cm', ville:'Bafoussam', missions:['logistique','accueil'], statut:'retenu', created_at:'2026-11-05'},
    {reference:'BEN-220012', nom:'Eboa', prenom:'Jean', telephone:'+237 6 96 00 00 06', email:null, ville:'Yaoundé', missions:['sécurité'], statut:'nouveau', created_at:'2026-11-21'},
  ];
  let candidatures=[
    {reference:'CAN-770011', type:'partenaire', nom:'Brasseries SA', prenom:null, organisation:'Brasseries du Cameroun', telephone:'+237 6 97 00 00 07', email:'rse@brasseries.cm', ville:'Douala', titre:'Sponsoring maillots', message:'Nous proposons de financer les maillots de la course en échange de visibilité.', statut:'en_cours', created_at:'2026-11-15'},
    {reference:'CAN-770012', type:'ambassadeur', nom:'Tchatchoua', prenom:'Ida', organisation:null, telephone:'+237 6 98 00 00 08', email:'ida@exemple.cm', ville:'Yaoundé', titre:null, message:'Je souhaite devenir ambassadrice environnement.', statut:'nouveau', created_at:'2026-11-19'},
  ];
  let messages=[
    {id:'m-1', auteur:'u-1', auteur_nom:'Awa Ndongo', texte:'Bonjour l\'équipe ! Les inscriptions avancent bien, +37 cette semaine.', created_at:'2026-11-27T09:00:00Z', est_moi:false},
    {id:'m-2', auteur:'u-moi', auteur_nom:'Gédéon (démo)', texte:'Super 👍 On fait le point à 17h sur les paiements à valider ?', created_at:'2026-11-27T09:05:00Z', est_moi:true},
  ];
  let ambassadeurs=[
    {id:'amb-1', nom:'Tchatchoua', prenom:'Ida', commune:'Ixelles', numero_carte:'AMB-2026-001', date_remise:'2026-10-01', email:'ida@exemple.be', telephone:'+32 470 00 00 01', adresse:'Rue de la Paix 10, Ixelles', statut:'actif'},
    {id:'amb-2', nom:'Mbarga', prenom:'Aïcha', commune:'Schaerbeek', numero_carte:'AMB-2026-002', date_remise:'2026-10-15', email:null, telephone:'+32 470 00 00 02', adresse:null, statut:'actif'},
  ];
  let hackathons=[
    {id:'hk-1', nom:'Green Hackathon Yaoundé #1', lieu:'Yaoundé', date_event:'2026-07-03', statut:'termine', created_at:'2026-07-03'},
    {id:'hk-2', nom:'Green Hackathon Yaoundé #2', lieu:'Yaoundé', date_event:'2026-12-19', statut:'planifie', created_at:'2026-11-01'},
  ];
  let hkParts=[
    {id:'pt-1', hackathon_id:'hk-1', nom:'Essomba', prenom:'Paul', equipe:'EcoTri', projet:'Tri intelligent', role:'participant', laureat:true, telephone:null, email:'paul@ex.cm', ville:'Yaoundé'},
    {id:'pt-2', hackathon_id:'hk-1', nom:'Ngo', prenom:'Marie', equipe:'EcoTri', projet:'Tri intelligent', role:'participant', laureat:true, telephone:null, email:null, ville:null},
    {id:'pt-3', hackathon_id:'hk-1', nom:'Kamga', prenom:'Jean', equipe:'Compost+', projet:'Compostage urbain', role:'mentor', laureat:false, telephone:null, email:null, ville:'Yaoundé'},
  ];
  return {
    personnes, journal,
    fiche:(cle)=> fiches[cle]||null,
    msgListe:()=> messages.map(m=>({...m})),
    msgPoster:(t)=>{ messages.push({id:'m-'+Date.now(), auteur:'u-moi', auteur_nom:'Gédéon (démo)', texte:t, created_at:new Date().toISOString(), est_moi:true}); },
    msgSupprimer:(id)=>{ messages=messages.filter(m=>m.id!==id); },
    ambListe:(s)=> ambassadeurs.filter(a=>!s||a.statut===s).map(a=>({...a})),
    ambCreer:(a)=>{ ambassadeurs.push({id:'amb-'+Date.now(), statut:'actif', prenom:null, commune:null, numero_carte:null, date_remise:null, email:null, telephone:null, adresse:null, ...a}); },
    ambModifier:(a)=>{ const x=ambassadeurs.find(y=>y.id===a.id); if(x) Object.assign(x, a); },
    ambStatut:(id,st)=>{ const x=ambassadeurs.find(y=>y.id===id); if(x) x.statut=st; },
    ambSupprimer:(id)=>{ ambassadeurs=ambassadeurs.filter(y=>y.id!==id); },
    hkListe:()=> hackathons.map(h=>({...h, nb_participants:hkParts.filter(p=>p.hackathon_id===h.id).length, nb_laureats:hkParts.filter(p=>p.hackathon_id===h.id&&p.laureat).length})),
    hkCreer:(nom,lieu,date)=>{ hackathons.unshift({id:'hk-'+Date.now(), nom, lieu:lieu||null, date_event:date||null, statut:'planifie', created_at:new Date().toISOString()}); },
    hkStatut:(id,st)=>{ const h=hackathons.find(x=>x.id===id); if(h) h.statut=st; },
    hkSupprimer:(id)=>{ hackathons=hackathons.filter(x=>x.id!==id); hkParts=hkParts.filter(p=>p.hackathon_id!==id); },
    hkParticipants:(id)=> hkParts.filter(p=>p.hackathon_id===id).map(p=>({...p})),
    ptAjouter:(id,p)=>{ hkParts.push({id:'pt-'+Date.now(), hackathon_id:id, nom:p.nom, prenom:p.prenom||null, equipe:p.equipe||null, projet:p.projet||null, role:p.role||'participant', laureat:!!p.laureat, telephone:p.telephone||null, email:p.email||null, ville:p.ville||null}); },
    ptLaureat:(id,l)=>{ const p=hkParts.find(x=>x.id===id); if(p) p.laureat=!!l; },
    ptRetirer:(id)=>{ hkParts=hkParts.filter(x=>x.id!==id); },
    personnel:()=> equipe.map(m=>({...m})),
    persAjouter:(email,nom,role)=>{ if(!equipe.find(m=>m.email===email.toLowerCase())) equipe.push({user_id:'u-'+Date.now(), email:email.toLowerCase(), nom:nom||null, role:role||'agent', created_at:new Date().toISOString(), est_moi:false}); },
    persRole:(uid,role)=>{ const m=equipe.find(x=>x.user_id===uid); if(m){ if(m.role==='admin'&&role==='agent'&&equipe.filter(x=>x.role==='admin').length<=1) throw new Error('Il doit rester au moins un administrateur.'); m.role=role; } },
    persRetirer:(uid)=>{ const m=equipe.find(x=>x.user_id===uid); if(m&&m.est_moi) throw new Error('Vous ne pouvez pas vous retirer vous-même.'); if(m&&m.role==='admin'&&equipe.filter(x=>x.role==='admin').length<=1) throw new Error('Il doit rester au moins un administrateur.'); equipe=equipe.filter(x=>x.user_id!==uid); },
    dons:(s)=> dons.filter(d=>!s||d.statut===s).map(d=>({...d})),
    commandes:()=> commandes.map(c=>({...c})),
    cmdStatut:(ref,st)=>{ const c=commandes.find(x=>x.reference===ref); if(c) c.statut=st; },
    benevoles:()=> benevoles.map(b=>({...b})),
    benStatut:(ref,st)=>{ const b=benevoles.find(x=>x.reference===ref); if(b) b.statut=st; },
    candidatures:(t)=> candidatures.filter(c=>!t||c.type===t).map(c=>({...c})),
    canStatut:(ref,st)=>{ const c=candidatures.find(x=>x.reference===ref); if(c) c.statut=st; },
    bord:()=>{
      const ops=toutesOps(), ins=ops.filter(o=>o.role==='coureur'), dn=ops.filter(o=>o.role==='donateur');
      const collecte=dn.filter(o=>o.statut==='valide').reduce((s,o)=>s+(o.montant||0),0);
      return {
        inscriptions:{ total:ins.length, payes:ins.filter(o=>o.statut==='paye').length, paiement_declare:ins.filter(o=>o.statut==='paiement_declare').length, en_attente:ins.filter(o=>o.statut==='en_attente').length, annule:0 },
        dons:{ valides_total:collecte, valides_count:dn.filter(o=>o.statut==='valide').length, paiement_declare:dn.filter(o=>o.statut==='paiement_declare').length },
        commandes:{ nouvelle:ops.filter(o=>o.role==='boutique'&&o.statut==='nouvelle').length, confirmee:0, payee:0, livree:0 },
        a_valider:ops.filter(o=>(o.role==='coureur'||o.role==='donateur')&&o.statut==='paiement_declare').length,
        fonds:{ collecte, donateurs:dn.filter(o=>o.statut==='valide').length, objectif:5000000 }
      };
    },
    aValider:()=> toutesOps().filter(o=>(o.role==='coureur'||o.role==='donateur')&&o.statut==='paiement_declare')
      .map(o=>({ type:o.role==='coureur'?'inscription':'don', reference:o.reference, nom:o.nomP, telephone:o.tel, montant:o.montant, operateur:'orange', transaction_id:'OM-DEMO-'+o.reference.slice(-4), declare_at:o.date })),
    valider:(type,ref)=>{
      for(const k in fiches){ for(const o of fiches[k].operations){ if(o.reference===ref){
        if(type==='paiement'){ o.statut='paye'; const d=10000+Math.floor(Math.random()*5000); journal.unshift({at:new Date().toISOString(),acteur_nom:'Gédéon (démo)',action:'valider_paiement',cible:ref,aal:'aal2',details:{dossard:d}}); return d; }
        else { o.statut='valide'; journal.unshift({at:new Date().toISOString(),acteur_nom:'Gédéon (démo)',action:'valider_don',cible:ref,aal:'aal2',details:{montant:o.montant}}); return null; }
      }}}
      return null;
    }
  };
})();

async function demarrerDemo(){ await entrerApp(); }
