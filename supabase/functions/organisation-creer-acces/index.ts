// Edge Function : le super-admin donne un accès d'équipe à un événement.
//
// Pourquoi une fonction serveur : créer un compte avec un mot de passe exige la
// clé de service Supabase, qui ne doit JAMAIS être dans une page web. Elle reste
// ici, côté serveur (injectée par Supabase).
//
// Entrée (POST, JSON) : { evenement_id, email, role: 'owner'|'admin'|'scanner'|'lecteur', password? }
// En-tête : Authorization: Bearer <jeton du super-admin connecté>
// Sortie (toujours HTTP 200) : { ok: true, cree, compte_existant, role, organisation } ou { ok: false, error }
//
// Règles :
//  - réservé au super-admin (public.est_admin() vrai pour l'appelant) ;
//  - les droits portent sur l'ORGANISATION de l'événement (membres_organisation) ;
//    un événement de L'Odyssée sans organisation est refusé (équipe gérée dans Odyris) ;
//  - compte inexistant : créé déjà confirmé avec le mot de passe saisi (8 caractères min.) ;
//  - compte existant : on ajoute seulement le rôle ; son mot de passe n'est JAMAIS modifié
//    ici (sinon un admin pourrait prendre la main sur n'importe quel compte) ;
//  - le mot de passe n'est ni journalisé, ni renvoyé ; l'action est journalisée.

import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json' } });
const ROLES = ['owner', 'admin', 'scanner', 'lecteur'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, error: 'Méthode non autorisée' });

  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!jwt) return json({ ok: false, error: 'Non connecté' });
  const url = Deno.env.get('SUPABASE_URL')!;
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  // 1) L'appelant est-il super-admin ? (vérifié par la base, avec SON jeton)
  const asCaller = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${jwt}` } }, auth: { persistSession: false } });
  const { data: who, error: whoErr } = await asCaller.auth.getUser(jwt);
  if (whoErr || !who?.user) return json({ ok: false, error: 'Session expirée : reconnectez-vous' });
  const { data: estAdmin, error: aErr } = await asCaller.rpc('est_admin');
  if (aErr || estAdmin !== true) return json({ ok: false, error: 'Accès réservé aux administrateurs' });

  // 2) Entrées
  let body: any;
  try { body = await req.json(); } catch { return json({ ok: false, error: 'Requête invalide' }); }
  const evenementId = String(body?.evenement_id ?? '');
  const email = String(body?.email ?? '').trim().toLowerCase();
  const role = String(body?.role ?? '').toLowerCase();
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!UUID.test(evenementId)) return json({ ok: false, error: 'Événement invalide' });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) return json({ ok: false, error: 'Adresse e-mail invalide' });
  if (!ROLES.includes(role)) return json({ ok: false, error: 'Rôle invalide' });
  if (password && (password.length < 8 || password.length > 72)) return json({ ok: false, error: 'Mot de passe : 8 à 72 caractères' });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // 3) Organisation de l'événement
  const { data: ev, error: evErr } = await admin.from('evenements').select('id, titre, organisation_id').eq('id', evenementId).maybeSingle();
  if (evErr || !ev) return json({ ok: false, error: 'Événement introuvable' });
  if (!ev.organisation_id) return json({ ok: false, error: "Cet événement appartient à L'Odyssée : son équipe se gère dans Odyris." });
  const { data: org } = await admin.from('organisations').select('id, nom, statut').eq('id', ev.organisation_id).maybeSingle();
  if (!org || org.statut !== 'active') return json({ ok: false, error: 'Organisation introuvable ou suspendue' });

  // 4) Compte : existant (rôle seulement) ou nouveau (e-mail + mot de passe, déjà confirmé)
  const { data: existant, error: idErr } = await admin.rpc('_id_utilisateur_par_email', { p_email: email });
  if (idErr) { console.error('organisation-creer-acces: recherche', idErr.message); return json({ ok: false, error: 'Recherche du compte impossible' }); }
  let userId: string | null = existant ?? null;
  let cree = false;
  if (!userId) {
    if (!password) return json({ ok: false, error: 'Nouveau compte : choisissez un mot de passe (8 caractères minimum)' });
    const { data: c, error: cErr } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (cErr || !c?.user?.id) { console.error('organisation-creer-acces: createUser', cErr?.message); return json({ ok: false, error: 'Création du compte impossible' }); }
    userId = c.user.id; cree = true;
  }

  // 5) Rôle dans l'organisation de l'événement
  const { error: mErr } = await admin.from('membres_organisation')
    .upsert({ organisation_id: org.id, user_id: userId, role }, { onConflict: 'organisation_id,user_id' });
  if (mErr) { console.error('organisation-creer-acces: membre', mErr.message); return json({ ok: false, error: cree ? 'Compte créé, mais le rôle n\'a pas pu être ajouté : réessayez' : 'Ajout du rôle impossible' }); }

  // 6) Journal (sans mot de passe)
  const { error: jErr } = await admin.from('odyris_journal').insert({
    acteur: who.user.id, action: cree ? 'equipe_creer_compte' : 'equipe_ajouter_role', cible: email,
    details: { evenement: ev.id, organisation: org.id, role },
  });
  if (jErr) console.error('organisation-creer-acces: journal', jErr.message);

  return json({ ok: true, cree, compte_existant: !cree, role, organisation: org.nom });
});
