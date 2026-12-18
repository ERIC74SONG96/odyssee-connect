-- =====================================================================
-- 028 · Invitation d'équipe : création du compte sans ouvrir les inscriptions
-- =====================================================================
-- Les inscriptions publiques sont FERMÉES sur le projet Supabase (réglage
-- « Allow new users to sign up » désactivé) : personne ne peut créer de compte
-- librement. Une personne qui a reçu un lien d'invitation valide crée donc son
-- compte par la fonction serveur invitation-creer-compte, qui vérifie le jeton
-- avec la fonction interne ci-dessous, crée le compte NON confirmé et déclenche
-- l'e-mail de confirmation. Le rôle n'est accordé qu'après confirmation (027).
-- Non destructif, relançable.
-- =====================================================================

-- Interne (fonction serveur uniquement) : l'invitation est-elle utilisable par cette adresse ?
-- Renvoie l'identifiant de l'invitation, ou null (jeton faux, annulé, utilisé, expiré, adresse réservée différente).
create or replace function public._invitation_utilisable(p_jeton text, p_email text) returns uuid
language sql stable security definer set search_path = public as $$
  select i.id from public.invitations_equipe i
   where coalesce(p_jeton, '') ~ '^[0-9a-f]{64}$'
     and i.jeton_hash = public._empreinte(p_jeton)
     and i.annulee_le is null and i.utilisee_le is null and i.expire_le > now()
     and (i.email is null or i.email = lower(btrim(p_email)))
   limit 1;
$$;
revoke all on function public._invitation_utilisable(text, text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public._invitation_utilisable(text, text) to service_role';
  end if;
end $$;

-- Limite ATOMIQUE de 3 comptes créés par invitation (relecture ChatGPT) : un seul UPDATE
-- conditionnel réserve une place ; des requêtes simultanées sur la même invitation sont
-- sérialisées par le verrou de ligne et ré-évaluent la condition « comptes_crees < 3 ».
alter table public.invitations_equipe add column if not exists comptes_crees integer not null default 0;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'invitations_equipe_comptes_chk') then
    alter table public.invitations_equipe add constraint invitations_equipe_comptes_chk check (comptes_crees between 0 and 3);
  end if;
end $$;

-- Interne (fonction serveur) : réserve une place de création. Renvoie l'identifiant de
-- l'invitation, ou null si elle n'est pas utilisable par cette adresse ou si les 3 places sont prises.
create or replace function public._reserver_creation_compte(p_jeton text, p_email text) returns uuid
language sql volatile security definer set search_path = public as $$
  update public.invitations_equipe i set comptes_crees = i.comptes_crees + 1
   where coalesce(p_jeton, '') ~ '^[0-9a-f]{64}$'
     and i.jeton_hash = public._empreinte(p_jeton)
     and i.annulee_le is null and i.utilisee_le is null and i.expire_le > now()
     and (i.email is null or i.email = lower(btrim(p_email)))
     and i.comptes_crees < 3
  returning i.id;
$$;
-- Interne : rend la place si la création du compte a échoué (aucun compte créé).
create or replace function public._liberer_creation_compte(p_id uuid) returns void
language sql volatile security definer set search_path = public as $$
  update public.invitations_equipe set comptes_crees = greatest(comptes_crees - 1, 0) where id = p_id;
$$;
revoke all on function public._reserver_creation_compte(text, text) from public, anon, authenticated;
revoke all on function public._liberer_creation_compte(uuid) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public._reserver_creation_compte(text, text) to service_role';
    execute 'grant execute on function public._liberer_creation_compte(uuid) to service_role';
  end if;
end $$;

-- Anti-sondage (relecture Gemini) : chaque appel de la fonction serveur qui passe la
-- vérification du lien consomme une tentative, ATOMIQUEMENT ; au plus 10 par invitation.
-- Un lien qui fuite ne permet donc ni de tester de nombreuses adresses (« compte existant ? »)
-- ni d'envoyer des e-mails de confirmation en série.
alter table public.invitations_equipe add column if not exists tentatives integer not null default 0;
create or replace function public._tentative_invitation(p_jeton text, p_email text) returns uuid
language sql volatile security definer set search_path = public as $$
  update public.invitations_equipe i set tentatives = i.tentatives + 1
   where coalesce(p_jeton, '') ~ '^[0-9a-f]{64}$'
     and i.jeton_hash = public._empreinte(p_jeton)
     and i.annulee_le is null and i.utilisee_le is null and i.expire_le > now()
     and (i.email is null or i.email = lower(btrim(p_email)))
     and i.tentatives < 10
  returning i.id;
$$;
revoke all on function public._tentative_invitation(text, text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public._tentative_invitation(text, text) to service_role';
  end if;
end $$;
