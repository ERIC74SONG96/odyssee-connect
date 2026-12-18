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
do $t$ begin
  if has_function_privilege('anon', 'public._reserver_creation_compte(text, text)', 'execute')
     or has_function_privilege('authenticated', 'public._liberer_creation_compte(uuid)', 'execute') then raise exception 'ÉCHEC : réservation exécutable par un client'; end if;
  -- 3 places, puis refus ; une place rendue peut resservir ; jamais plus de 3
  if public._reserver_creation_compte(repeat('1', 64), 'a@exemple.be') is null then raise exception 'ÉCHEC : place 1'; end if;
  if public._reserver_creation_compte(repeat('1', 64), 'b@exemple.be') is null then raise exception 'ÉCHEC : place 2'; end if;
  if public._reserver_creation_compte(repeat('1', 64), 'c@exemple.be') is null then raise exception 'ÉCHEC : place 3'; end if;
  if public._reserver_creation_compte(repeat('1', 64), 'd@exemple.be') is not null then raise exception 'ÉCHEC : 4e place accordée'; end if;
  perform public._liberer_creation_compte('00000000-0000-0000-0000-0000000280c1');
  if public._reserver_creation_compte(repeat('1', 64), 'd@exemple.be') is null then raise exception 'ÉCHEC : place rendue non réutilisable'; end if;
  if (select comptes_crees from public.invitations_equipe where id = '00000000-0000-0000-0000-0000000280c1') <> 3 then raise exception 'ÉCHEC : compteur'; end if;
  -- Invitation réservée / expirée / annulée : aucune place
  if public._reserver_creation_compte(repeat('2', 64), 'autre@exemple.be') is not null then raise exception 'ÉCHEC : réservation pour une autre adresse'; end if;
  if public._reserver_creation_compte(repeat('3', 64), 'x@exemple.be') is not null then raise exception 'ÉCHEC : réservation sur invitation expirée'; end if;
  if public._reserver_creation_compte(repeat('4', 64), 'x@exemple.be') is not null then raise exception 'ÉCHEC : réservation sur invitation annulée'; end if;
  -- Anti-sondage : 10 tentatives au plus par invitation, puis refus
  if has_function_privilege('anon', 'public._tentative_invitation(text, text)', 'execute')
     or has_function_privilege('authenticated', 'public._tentative_invitation(text, text)', 'execute') then raise exception 'ÉCHEC : tentative exécutable par un client'; end if;
  for n in 1..10 loop
    if public._tentative_invitation(repeat('1', 64), 'x' || n || '@exemple.be') is null then raise exception 'ÉCHEC : tentative % refusée', n; end if;
  end loop;
  if public._tentative_invitation(repeat('1', 64), 'y@exemple.be') is not null then raise exception 'ÉCHEC : 11e tentative acceptée'; end if;
  if public._tentative_invitation(repeat('2', 64), 'autre@exemple.be') is not null then raise exception 'ÉCHEC : tentative pour une autre adresse'; end if;
end $t$;
rollback;
\echo 'verifier_028 : OK'
