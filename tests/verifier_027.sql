-- Tests de la migration 027 : équipe d'un événement gérée par le super-admin.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000027a1', 'membre27@exemple.be'),
  ('00000000-0000-0000-0000-0000000027a2', 'owner27@exemple.be'),
  ('00000000-0000-0000-0000-0000000027d1', 'Admin27@Exemple.cm') on conflict do nothing;
insert into public.staff (user_id, nom, role) values ('00000000-0000-0000-0000-0000000027d1', 'Admin 27', 'admin') on conflict do nothing;
insert into public.organisations (id, slug, nom) values ('00000000-0000-0000-0000-00000027a000', 'org-27', 'Organisation 27') on conflict do nothing;
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, date_debut) values
  ('00000000-0000-0000-0000-000000270e01', 'evenement', 'soiree', 'Soirée 27', true, 'soiree-27', '00000000-0000-0000-0000-00000027a000', current_date + 5);
insert into public.membres_organisation (organisation_id, user_id, role) values
  ('00000000-0000-0000-0000-00000027a000', '00000000-0000-0000-0000-0000000027a1', 'scanner'),
  ('00000000-0000-0000-0000-00000027a000', '00000000-0000-0000-0000-0000000027a2', 'owner');

-- Fonction interne : réservée à la clé de service
do $t$ begin
  if has_function_privilege('authenticated', 'public._id_utilisateur_par_email(text)', 'execute')
     or has_function_privilege('anon', 'public._id_utilisateur_par_email(text)', 'execute') then
    raise exception 'ÉCHEC : _id_utilisateur_par_email exécutable par un client';
  end if;
  if not has_function_privilege('service_role', 'public._id_utilisateur_par_email(text)', 'execute') then
    raise exception 'ÉCHEC : la clé de service ne peut pas chercher un compte';
  end if;
  if public._id_utilisateur_par_email('  ADMIN27@exemple.CM ') <> '00000000-0000-0000-0000-0000000027d1' then raise exception 'ÉCHEC : recherche par e-mail (casse, espaces)'; end if;
  if public._id_utilisateur_par_email('inconnu@exemple.be') is not null then raise exception 'ÉCHEC : compte inconnu trouvé'; end if;
end $t$;

-- Un responsable d'organisation (non super-admin) ne gère pas l'équipe ici
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000027a2';
do $t$ begin
  begin perform public.equipe_evenement('00000000-0000-0000-0000-000000270e01'); raise exception 'ÉCHEC : un owner lit l''équipe (e-mails)';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
  begin perform public.retirer_equipe_evenement('00000000-0000-0000-0000-000000270e01', '00000000-0000-0000-0000-0000000027a1'); raise exception 'ÉCHEC : un owner retire';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
  begin perform public.equipe_autoriser_acces(); raise exception 'ÉCHEC : un owner autorisé à créer des comptes';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
end $t$;

-- Super-admin SANS double authentification récente : création et retrait refusés
set local request.jwt.uid = '00000000-0000-0000-0000-0000000027d1';
set local request.jwt.aal = 'aal1';
do $t$ begin
  begin perform public.equipe_autoriser_acces(); raise exception 'ÉCHEC : création autorisée sans MFA';
  exception when raise_exception then if sqlerrm not like '%double authentification%' then raise; end if; end;
  begin perform public.retirer_equipe_evenement('00000000-0000-0000-0000-000000270e01', '00000000-0000-0000-0000-0000000027a1'); raise exception 'ÉCHEC : retrait sans MFA';
  exception when raise_exception then if sqlerrm not like '%double authentification%' then raise; end if; end;
end $t$;
set local request.jwt.aal = 'aal2';
set local request.jwt.mfa_ts = '1700000000';   -- second facteur trop ancien
do $t$ begin
  begin perform public.equipe_autoriser_acces(); raise exception 'ÉCHEC : création autorisée avec une MFA ancienne';
  exception when raise_exception then if sqlerrm not like '%Reconfirmez%' then raise; end if; end;
end $t$;
-- Super-admin avec MFA récente : autorisé ; lit l'équipe et retire une personne
set local request.jwt.mfa_ts = '';
do $t$ declare r jsonb; begin
  if public.equipe_autoriser_acces() is not true then raise exception 'ÉCHEC : super-admin avec MFA refusé'; end if;
  -- Le dernier responsable ne peut pas être retiré
  begin perform public.retirer_equipe_evenement('00000000-0000-0000-0000-000000270e01', '00000000-0000-0000-0000-0000000027a2'); raise exception 'ÉCHEC : dernier owner retiré';
  exception when raise_exception then if sqlerrm not like '%dernier responsable%' then raise; end if; end;
  r := public.equipe_evenement('00000000-0000-0000-0000-000000270e01');
  if r -> 'organisation' ->> 'slug' <> 'org-27' or jsonb_array_length(r -> 'membres') <> 2 then raise exception 'ÉCHEC : équipe %', r; end if;
  if not (r -> 'membres')::text like '%membre27@exemple.be%' then raise exception 'ÉCHEC : e-mail absent'; end if;
  perform public.retirer_equipe_evenement('00000000-0000-0000-0000-000000270e01', '00000000-0000-0000-0000-0000000027a1');
  if jsonb_array_length(public.equipe_evenement('00000000-0000-0000-0000-000000270e01') -> 'membres') <> 1 then raise exception 'ÉCHEC : retrait'; end if;
end $t$;
reset role;
do $t$ begin
  if not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-0000000027a1') then raise exception 'ÉCHEC : le compte a été supprimé'; end if;
  if not exists (select 1 from public.odyris_journal where action = 'equipe_retirer') then raise exception 'ÉCHEC : retrait non journalisé'; end if;
end $t$;
-- ---------- Invitation par lien ---------------------------------------
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000027e1', 'invitee@exemple.be', now()),
  ('00000000-0000-0000-0000-0000000027e2', 'pasconfirme@exemple.be', null),
  ('00000000-0000-0000-0000-0000000027e3', 'autre@exemple.be', now()) on conflict do nothing;
create temp table t27 (k text primary key, v text) on commit drop;
grant all on t27 to anon, authenticated;
set local role authenticated;
-- Owner (non super-admin) : ne crée pas d'invitation
set local request.jwt.uid = '00000000-0000-0000-0000-0000000027a2';
do $t$ begin
  begin perform public.creer_invitation_equipe('00000000-0000-0000-0000-000000270e01', 'admin'); raise exception 'ÉCHEC : un owner crée une invitation';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
end $t$;
-- Super-admin sans MFA : création et annulation refusées ; avec MFA : crée
set local request.jwt.uid = '00000000-0000-0000-0000-0000000027d1';
set local request.jwt.aal = 'aal1';
do $t$ begin
  begin perform public.creer_invitation_equipe('00000000-0000-0000-0000-000000270e01', 'admin'); raise exception 'ÉCHEC : invitation sans MFA';
  exception when raise_exception then if sqlerrm not like '%double authentification%' then raise; end if; end;
  begin perform public.annuler_invitation_equipe(gen_random_uuid()); raise exception 'ÉCHEC : annulation sans MFA';
  exception when raise_exception then if sqlerrm not like '%double authentification%' then raise; end if; end;
end $t$;
set local request.jwt.aal = 'aal2';
set local request.jwt.mfa_ts = '1700000000';
do $t$ begin
  begin perform public.annuler_invitation_equipe(gen_random_uuid()); raise exception 'ÉCHEC : annulation avec MFA ancienne';
  exception when raise_exception then if sqlerrm not like '%Reconfirmez%' then raise; end if; end;
end $t$;
set local request.jwt.mfa_ts = '';
set local request.jwt.aal = 'aal2';
do $t$ declare r jsonb; begin
  r := public.creer_invitation_equipe('00000000-0000-0000-0000-000000270e01', 'admin');
  if r ->> 'jeton' !~ '^[0-9a-f]{64}$' then raise exception 'ÉCHEC : jeton %', r; end if;
  insert into t27 values ('libre', r ->> 'jeton'), ('libre_id', r ->> 'id');
  r := public.creer_invitation_equipe('00000000-0000-0000-0000-000000270e01', 'scanner', 'Reserve@Exemple.be ');
  insert into t27 values ('reserve', r ->> 'jeton');
  r := public.creer_invitation_equipe('00000000-0000-0000-0000-000000270e01', 'lecteur');
  insert into t27 values ('annulee', r ->> 'jeton'), ('annulee_id', r ->> 'id');
  perform public.annuler_invitation_equipe((r ->> 'id')::uuid);   -- MFA récente : acceptée
  begin perform public.creer_invitation_equipe('00000000-0000-0000-0000-000000270e01', 'staff'); raise exception 'ÉCHEC : rôle inventé';
  exception when raise_exception then if sqlerrm not like 'Rôle invalide%' then raise; end if; end;
  if jsonb_array_length(public.equipe_evenement('00000000-0000-0000-0000-000000270e01') -> 'invitations') <> 2 then raise exception 'ÉCHEC : invitations en attente'; end if;
  if (public.equipe_evenement('00000000-0000-0000-0000-000000270e01'))::text ~ '[0-9a-f]{64}' then raise exception 'ÉCHEC : jeton ou empreinte exposé'; end if;
end $t$;
reset role;
-- Le jeton n'est pas stocké en clair
do $t$ begin
  if exists (select 1 from public.invitations_equipe where jeton_hash = (select v from t27 where k = 'libre')) then raise exception 'ÉCHEC : jeton en clair'; end if;
end $t$;
-- Aperçu public
set local role anon;
set local request.jwt.uid = '';
do $t$ declare r jsonb; begin
  r := public.apercu_invitation_equipe((select v from t27 where k = 'libre'));
  if (r ->> 'valide')::boolean is not true or r ->> 'role' <> 'admin' or r ->> 'organisation' <> 'Organisation 27' then raise exception 'ÉCHEC : aperçu %', r; end if;
  r := public.apercu_invitation_equipe((select v from t27 where k = 'reserve'));
  if r::text like '%reserve@%' or (r ->> 'email_reserve')::boolean is not true then raise exception 'ÉCHEC : adresse réservée exposée %', r; end if;
  if public.apercu_invitation_equipe((select v from t27 where k = 'annulee')) ->> 'raison' <> 'annulee' then raise exception 'ÉCHEC : annulée'; end if;
  if public.apercu_invitation_equipe(repeat('b', 64)) ->> 'raison' <> 'invalide' then raise exception 'ÉCHEC : faux jeton'; end if;
  begin perform public.accepter_invitation_equipe((select v from t27 where k = 'libre')); raise exception 'ÉCHEC : anonyme accepte';
  exception when insufficient_privilege then null; end;
end $t$;
reset role;
-- Acceptation
set local role authenticated;
set local request.jwt.aal = 'aal1';
set local request.jwt.uid = '00000000-0000-0000-0000-0000000027e2';   -- adresse non confirmée
do $t$ begin
  begin perform public.accepter_invitation_equipe((select v from t27 where k = 'libre')); raise exception 'ÉCHEC : adresse non confirmée acceptée';
  exception when raise_exception then if sqlerrm not like 'Confirmez d''abord%' then raise; end if; end;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000027e3';   -- mauvaise adresse pour l'invitation réservée
do $t$ begin
  begin perform public.accepter_invitation_equipe((select v from t27 where k = 'reserve')); raise exception 'ÉCHEC : invitation réservée acceptée par un autre';
  exception when raise_exception then if sqlerrm not like '%réservée%' then raise; end if; end;
  begin perform public.accepter_invitation_equipe((select v from t27 where k = 'annulee')); raise exception 'ÉCHEC : invitation annulée acceptée';
  exception when raise_exception then if sqlerrm not like '%annulée%' then raise; end if; end;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000027e1';
do $t$ declare r jsonb; begin
  r := public.accepter_invitation_equipe((select v from t27 where k = 'libre'));
  if r ->> 'role' <> 'admin' or r ->> 'slug' <> 'soiree-27' then raise exception 'ÉCHEC : acceptation %', r; end if;
  if public.mon_role_evenement('00000000-0000-0000-0000-000000270e01') <> 'admin' then raise exception 'ÉCHEC : rôle non accordé'; end if;
  -- Rouvrir le lien : sans effet ; un autre ne peut plus l'utiliser
  r := public.accepter_invitation_equipe((select v from t27 where k = 'libre'));
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000027e3';
do $t$ begin
  begin perform public.accepter_invitation_equipe((select v from t27 where k = 'libre')); raise exception 'ÉCHEC : lien réutilisé';
  exception when raise_exception then if sqlerrm not like '%déjà été utilisée%' then raise; end if; end;
end $t$;
-- Un responsable n'est jamais rétrogradé par une invitation
set local request.jwt.uid = '00000000-0000-0000-0000-0000000027d1';
set local request.jwt.aal = 'aal2';
do $t$ declare r jsonb; begin
  r := public.creer_invitation_equipe('00000000-0000-0000-0000-000000270e01', 'lecteur');
  insert into t27 values ('pour_owner', r ->> 'jeton');
end $t$;
set local request.jwt.aal = 'aal1';
reset role;
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000027a2';
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000027a2';
do $t$ begin
  if public.accepter_invitation_equipe((select v from t27 where k = 'pour_owner')) ->> 'role' <> 'owner' then raise exception 'ÉCHEC : owner rétrogradé'; end if;
end $t$;
reset role;
-- Dernier responsable : ni rétrogradé ni retiré par aucun chemin ; suppression de l'organisation possible
do $t$ begin
  begin update public.membres_organisation set role = 'admin' where user_id = '00000000-0000-0000-0000-0000000027a2'; raise exception 'ÉCHEC : dernier owner rétrogradé';
  exception when raise_exception then if sqlerrm not like '%dernier responsable%' then raise; end if; end;
  begin delete from public.membres_organisation where user_id = '00000000-0000-0000-0000-0000000027a2'; raise exception 'ÉCHEC : dernier owner supprimé';
  exception when raise_exception then if sqlerrm not like '%dernier responsable%' then raise; end if; end;
end $t$;
-- Expiration
update public.invitations_equipe set expire_le = now() - interval '1 second' where id = (select v from t27 where k = 'libre_id')::uuid;
do $t$ begin
  if not exists (select 1 from public.odyris_journal where action = 'equipe_accepter_invitation') then raise exception 'ÉCHEC : acceptation non journalisée'; end if;
  if has_table_privilege('authenticated', 'public.invitations_equipe', 'select') or has_table_privilege('anon', 'public.invitations_equipe', 'select') then
    raise exception 'ÉCHEC : table des invitations lisible par les clients';
  end if;
end $t$;

rollback;
\echo 'verifier_027 : OK'
