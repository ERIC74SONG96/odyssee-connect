-- Tests de la migration 028 : vérification interne d'une invitation pour la création de compte.
\set ON_ERROR_STOP on
begin;
insert into public.organisations (id, slug, nom) values ('00000000-0000-0000-0000-00000028a000', 'org-28', 'Organisation 28') on conflict do nothing;
insert into public.invitations_equipe (id, organisation_id, role, jeton_hash, email, expire_le) values
  ('00000000-0000-0000-0000-0000000280c1', '00000000-0000-0000-0000-00000028a000', 'admin', public._empreinte(repeat('1', 64)), null, now() + interval '1 day'),
  ('00000000-0000-0000-0000-0000000280c2', '00000000-0000-0000-0000-00000028a000', 'admin', public._empreinte(repeat('2', 64)), 'reserve@exemple.be', now() + interval '1 day'),
  ('00000000-0000-0000-0000-0000000280c3', '00000000-0000-0000-0000-00000028a000', 'admin', public._empreinte(repeat('3', 64)), null, now() - interval '1 second');
insert into public.invitations_equipe (id, organisation_id, role, jeton_hash, expire_le, annulee_le) values
  ('00000000-0000-0000-0000-0000000280c4', '00000000-0000-0000-0000-00000028a000', 'admin', public._empreinte(repeat('4', 64)), now() + interval '1 day', now());
do $t$ begin
  if has_function_privilege('anon', 'public._invitation_utilisable(text, text)', 'execute')
     or has_function_privilege('authenticated', 'public._invitation_utilisable(text, text)', 'execute') then
    raise exception 'ÉCHEC : _invitation_utilisable exécutable par un client'; end if;
  if not has_function_privilege('service_role', 'public._invitation_utilisable(text, text)', 'execute') then raise exception 'ÉCHEC : service_role'; end if;
  if public._invitation_utilisable(repeat('1', 64), 'qui@exemple.be') <> '00000000-0000-0000-0000-0000000280c1' then raise exception 'ÉCHEC : invitation libre'; end if;
  if public._invitation_utilisable(repeat('2', 64), ' RESERVE@exemple.be ') <> '00000000-0000-0000-0000-0000000280c2' then raise exception 'ÉCHEC : adresse réservée (casse)'; end if;
  if public._invitation_utilisable(repeat('2', 64), 'autre@exemple.be') is not null then raise exception 'ÉCHEC : adresse réservée contournée'; end if;
  if public._invitation_utilisable(repeat('3', 64), 'x@exemple.be') is not null then raise exception 'ÉCHEC : invitation expirée'; end if;
  if public._invitation_utilisable(repeat('4', 64), 'x@exemple.be') is not null then raise exception 'ÉCHEC : invitation annulée'; end if;
  if public._invitation_utilisable('pas-un-jeton', 'x@exemple.be') is not null then raise exception 'ÉCHEC : jeton mal formé'; end if;
end $t$;
rollback;
\echo 'verifier_028 : OK'
