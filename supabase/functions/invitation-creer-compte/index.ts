// Edge Function : une personne invitée crée son compte d'équipe (e-mail + mot de passe).
//
// Pourquoi : les inscriptions publiques sont FERMÉES sur le projet Supabase. Seule une
// personne qui détient un lien d'invitation valide (migration 027) peut créer un compte,
// et uniquement par cette fonction serveur (clé de service, jamais dans l'appli).
//
// Entrée (POST, JSON) : { jeton, email, password }
// Sortie (toujours HTTP 200) : { ok: true } ou { ok: false, error, code? }
//   code 'existe' : un compte existe déjà avec cette adresse → l'appli propose « Me connecter ».
//
// Règles :
//  - jeton vérifié par la base (_tentative_invitation : valide, non utilisé, non annulé,
//    non expiré, adresse identique si l'invitation est réservée) ; chaque appel consomme une
//    tentative, au plus 10 par invitation (anti-sondage des adresses et anti-spam d'e-mails) ;
//  - compte créé NON confirmé ; Supabase envoie l'e-mail de confirmation, dont le lien
//    ramène sur l'invitation (adresse de retour fixée ici, jamais fournie par le client) ;
//  - le rôle n'est accordé qu'après confirmation de l'adresse (accepter_invitation_equipe) ;
//  - au plus 3 comptes créés par invitation, limite ATOMIQUE en base (_reserver_creation_compte :
//    un UPDATE conditionnel réserve une place ; la place est rendue si la création échoue) ;
//  - le mot de passe n'est ni journalisé ni renvoyé ; l'action est journalisée.

import { createClient } from 'npm:@supabase/supabase-js@2.119.2';

const CORS = {
  // Audit S9 : seul le site qui appelle cette fonction est autorisé (plus « * »).
  'Access-Control-Allow-Origin': Deno.env.get('ORIGINE_AUTORISEE') || 'https://inscription.odyssee-env.com',
  'Vary': 'Origin',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json' } });
// Adresse de l'appli (retour du lien de confirmation). Réglable par le secret APP_URL.
const APP_URL = (Deno.env.get('APP_URL') || 'https://inscription.odyssee-env.com/').replace(/\/?$/, '/');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, error: 'Méthode non autorisée' });

  let body: any;
  try { body = await req.json(); } catch { return json({ ok: false, error: 'Requête invalide' }); }
  const jeton = String(body?.jeton ?? '');
  const email = String(body?.email ?? '').trim().toLowerCase();
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!/^[0-9a-f]{64}$/.test(jeton)) return json({ ok: false, error: "Lien d'invitation invalide" });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) return json({ ok: false, error: 'Adresse e-mail invalide' });
  if (!/^(?=.*[A-Za-z])(?=.*\d)[\s\S]{12,72}$/.test(password)) return json({ ok: false, error: 'Mot de passe : 12 à 72 caractères, avec lettres et chiffres' });

  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });

  // 1) Invitation utilisable par cette adresse ? (consomme une tentative, 10 au plus, atomiquement)
  const { data: invId, error: iErr } = await admin.rpc('_tentative_invitation', { p_jeton: jeton, p_email: email });
  if (iErr) { console.error('invitation-creer-compte: invitation', iErr.message); return json({ ok: false, error: 'Vérification impossible : réessayez' }); }
  if (!invId) return json({ ok: false, error: "Ce lien d'invitation n'est plus valable (expiré, utilisé, trop de tentatives) ou il est réservé à une autre adresse e-mail." });

  const pub = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false } });
  const envoyerConfirmation = () => pub.auth.resend({ type: 'signup', email, options: { emailRedirectTo: `${APP_URL}?invitation=${encodeURIComponent(jeton)}` } });

  // 3) Compte existant ?
  //    - confirmé : la personne se connecte avec son mot de passe (jamais modifié ici) ;
  //    - pas encore confirmé (e-mail perdu) : on renvoie seulement l'e-mail de confirmation.
  const { data: existant } = await admin.rpc('_id_utilisateur_par_email', { p_email: email });
  if (existant) {
    const { data: u } = await admin.auth.admin.getUserById(existant);
    if (u?.user?.email_confirmed_at) return json({ ok: false, code: 'existe', error: 'Un compte existe déjà avec cette adresse : connectez-vous avec votre mot de passe.' });
    const { error: rErr } = await envoyerConfirmation();
    if (rErr) { console.error('invitation-creer-compte: renvoi', rErr.message); return json({ ok: false, error: "L'e-mail de confirmation n'a pas pu partir : réessayez dans quelques minutes." }); }
    return json({ ok: true, renvoye: true });
  }

  // 4) Réservation atomique d'une place (3 au plus par invitation), puis création NON confirmée
  const { data: place, error: pErr } = await admin.rpc('_reserver_creation_compte', { p_jeton: jeton, p_email: email });
  if (pErr) { console.error('invitation-creer-compte: réservation', pErr.message); return json({ ok: false, error: 'Vérification impossible : réessayez' }); }
  if (!place) return json({ ok: false, error: "Trop de comptes créés avec ce lien (ou lien plus valable) : demandez un nouveau lien à la personne qui vous a invité." });
  const { data: c, error: cErr } = await admin.auth.admin.createUser({ email, password, email_confirm: false });
  if (cErr || !c?.user?.id) {
    console.error('invitation-creer-compte: createUser', cErr?.message);
    await admin.rpc('_liberer_creation_compte', { p_id: place });   // aucun compte créé : la place est rendue
    return json({ ok: false, error: 'Création du compte impossible : réessayez' });
  }
  const { error: rErr } = await envoyerConfirmation();
  if (rErr) console.error('invitation-creer-compte: e-mail de confirmation', rErr.message);

  // 5) Journal (sans mot de passe)
  const { error: jErr } = await admin.from('odyris_journal').insert({
    acteur: c.user.id, action: 'invitation_creer_compte', cible: String(invId), details: { email_envoye: !rErr },
  });
  if (jErr) console.error('invitation-creer-compte: journal', jErr.message);

  // Si l'e-mail n'est pas parti, refaire « Créer mon compte » avec la même adresse le renverra (étape 3).
  if (rErr) return json({ ok: false, error: "Compte créé, mais l'e-mail de confirmation n'a pas pu partir : refaites « Créer mon compte » avec la même adresse dans quelques minutes." });
  return json({ ok: true });
});
