-- Test de la migration 014 : odyris_personnel_lister fonctionne avec un
-- auth.users.email en varchar (type réel Supabase) — pas d'erreur de structure.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000014aa', 'admin14@exemple.cm') on conflict do nothing;
insert into public.staff (user_id, nom, role) values
  ('00000000-0000-0000-0000-0000000014aa', 'Admin Quatorze', 'admin') on conflict do nothing;

set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000014aa';
do $t$
declare n int; v_mail text;
begin
  select count(*) into n from public.odyris_personnel_lister();
  if n < 1 then raise exception 'ÉCHEC : personnel_lister ne renvoie rien'; end if;
  select email into v_mail from public.odyris_personnel_lister() where user_id = '00000000-0000-0000-0000-0000000014aa';
  if v_mail <> 'admin14@exemple.cm' then raise exception 'ÉCHEC : e-mail inattendu : %', v_mail; end if;
end $t$;
reset role;

\echo 'Migration 014 : tous les tests passent'
rollback;
