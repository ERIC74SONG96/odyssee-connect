-- Tests de la migration 048 : entrée manuelle et blocage de billet depuis la liste des inscrits.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000048a1', 'owner48@exemple.be'), ('00000000-0000-0000-0000-0000000048a2', 'scan48@exemple.be'),
  ('00000000-0000-0000-0000-0000000048a3', 'lect48@exemple.be')
on conflict do nothing;
insert into public.organisations (id, slug, nom) values ('00000000-0000-0000-0000-00000048a000', 'org-48', 'Organisation 48') on conflict do nothing;
insert into public.membres_organisation (organisation_id, user_id, role) values
  ('00000000-0000-0000-0000-00000048a000', '00000000-0000-0000-0000-0000000048a1', 'owner'),
  ('00000000-0000-0000-0000-00000048a000', '00000000-0000-0000-0000-0000000048a2', 'scanner'),
  ('00000000-0000-0000-0000-00000048a000', '00000000-0000-0000-0000-0000000048a3', 'lecteur');
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, date_debut, inscription) values
  ('00000000-0000-0000-0000-000000480e01', 'evenement', 'autre', 'Soirée 48', true, 'soiree-48', '00000000-0000-0000-0000-00000048a000', current_date, 'participation');
insert into public.participations (evenement_id, reference, prenom, nom, telephone, personnes, statut, jeton_hash) values
  ('00000000-0000-0000-0000-000000480e01', 'PAR-48A1', 'Awa', 'Un', '+32470480001', 1, 'inscrit', public._empreinte(repeat('a', 64))),
  ('00000000-0000-0000-0000-000000480e01', 'PAR-48A2', 'Bob', 'Deux', '+32470480002', 1, 'inscrit', public._empreinte(repeat('b', 64))),
  ('00000000-0000-0000-0000-000000480e01', 'PAR-48A3', 'Cé', 'Trois', '+32470480003', 1, 'annule', public._empreinte(repeat('c', 64)));

set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000048a1';
do $t$ declare r jsonb; begin
  -- Entrée manuelle puis annulation
  r := public.org_marquer_entree('00000000-0000-0000-0000-000000480e01', 'par-48a1', true);
  if r ->> 'statut' <> 'present' or r ->> 'arrivee_le' is null then raise exception 'ÉCHEC : entrée manuelle %', r; end if;
  r := public.pointer_billet('ODC|B|' || repeat('a', 64), '00000000-0000-0000-0000-000000480e01');
  if r ->> 'resultat' <> 'deja' then raise exception 'ÉCHEC : scan après entrée manuelle %', r; end if;
  r := public.org_marquer_entree('00000000-0000-0000-0000-000000480e01', 'PAR-48A1', false);
  if r ->> 'statut' <> 'inscrit' or r ->> 'arrivee_le' is not null then raise exception 'ÉCHEC : annulation de l''entrée %', r; end if;
  r := public.pointer_billet('ODC|B|' || repeat('a', 64), '00000000-0000-0000-0000-000000480e01');
  if r ->> 'resultat' <> 'accepte' then raise exception 'ÉCHEC : scan après annulation %', r; end if;
  -- Inscription annulée : pas d'entrée manuelle
  begin perform public.org_marquer_entree('00000000-0000-0000-0000-000000480e01', 'PAR-48A3', true); raise exception 'ÉCHEC : annulée entrée';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  -- Blocage : scan et saisie manuelle refusés, entrée manuelle refusée ; déblocage rétablit
  r := public.org_bloquer_billet('00000000-0000-0000-0000-000000480e01', 'PAR-48A2', true);
  if not (r ->> 'bloque')::boolean then raise exception 'ÉCHEC : blocage %', r; end if;
  r := public.pointer_billet('ODC|B|' || repeat('b', 64), '00000000-0000-0000-0000-000000480e01');
  if r ->> 'resultat' <> 'desactive' or r ->> 'prenom' is not null then raise exception 'ÉCHEC : scan d''un billet bloqué %', r; end if;
  r := public.pointer_billet('PAR-48A2', '00000000-0000-0000-0000-000000480e01', '0002');
  if r ->> 'resultat' <> 'desactive' then raise exception 'ÉCHEC : saisie manuelle d''un billet bloqué %', r; end if;
  begin perform public.org_marquer_entree('00000000-0000-0000-0000-000000480e01', 'PAR-48A2', true); raise exception 'ÉCHEC : bloqué entré';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  r := public.org_inscrits('00000000-0000-0000-0000-000000480e01', 'PAR-48A2');
  if not (r -> 'lignes' -> 0 ->> 'bloque')::boolean then raise exception 'ÉCHEC : liste sans « bloque » %', r; end if;
  r := public.org_bloquer_billet('00000000-0000-0000-0000-000000480e01', 'PAR-48A2', false);
  r := public.pointer_billet('ODC|B|' || repeat('b', 64), '00000000-0000-0000-0000-000000480e01');
  if r ->> 'resultat' <> 'accepte' then raise exception 'ÉCHEC : scan après déblocage %', r; end if;
end $t$;

-- Scanner et lecteur : ni entrée manuelle ni blocage
set local request.jwt.uid = '00000000-0000-0000-0000-0000000048a2';
do $t$ begin
  begin perform public.org_marquer_entree('00000000-0000-0000-0000-000000480e01', 'PAR-48A1', false); raise exception 'ÉCHEC : scanner autorisé';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.org_bloquer_billet('00000000-0000-0000-0000-000000480e01', 'PAR-48A1', true); raise exception 'ÉCHEC : scanner bloque';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000048a3';
do $t$ begin
  begin perform public.org_bloquer_billet('00000000-0000-0000-0000-000000480e01', 'PAR-48A1', true); raise exception 'ÉCHEC : lecteur bloque';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
reset role;
do $t$ begin
  if has_function_privilege('anon', 'public.org_marquer_entree(uuid, text, boolean)', 'execute')
     or has_function_privilege('anon', 'public.org_bloquer_billet(uuid, text, boolean)', 'execute') then
    raise exception 'ÉCHEC : ouvert à anon';
  end if;
end $t$;
rollback;
\echo '048 entrée manuelle et blocage : OK'
