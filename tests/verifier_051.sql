-- Tests de la migration 051 : modifier, dupliquer un événement, date limite d'inscription.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000051a1', 'owner51@exemple.be'), ('00000000-0000-0000-0000-0000000051a2', 'scan51@exemple.be'),
  ('00000000-0000-0000-0000-0000000051a3', 'autre51@exemple.be')
on conflict do nothing;
insert into public.organisations (id, slug, nom) values ('00000000-0000-0000-0000-00000051a000', 'org-51', 'Organisation 51') on conflict do nothing;
insert into public.membres_organisation (organisation_id, user_id, role) values
  ('00000000-0000-0000-0000-00000051a000', '00000000-0000-0000-0000-0000000051a1', 'owner'),
  ('00000000-0000-0000-0000-00000051a000', '00000000-0000-0000-0000-0000000051a2', 'scanner');
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, date_debut, inscription, lieu, places) values
  ('00000000-0000-0000-0000-000000510e01', 'evenement', 'soiree', 'Soirée 51', true, 'soiree-51', '00000000-0000-0000-0000-00000051a000', current_date + 10, 'participation', 'Salle 51', 50);
insert into public.participations (evenement_id, reference, prenom, nom, telephone, personnes, statut) values
  ('00000000-0000-0000-0000-000000510e01', 'PAR-51A1', 'Awa', 'Un', '+32470510001', 3, 'inscrit');

set local role authenticated;
-- Responsable : modifie titre, lieu, places, date limite
set local request.jwt.uid = '00000000-0000-0000-0000-0000000051a1';
do $t$ begin
  perform public.org_modifier_evenement('00000000-0000-0000-0000-000000510e01', jsonb_build_object('titre', 'Soirée 51 bis', 'date_debut', (current_date + 12)::text,
    'heure_debut', '20:00', 'lieu', 'Salle B', 'ville', 'Bruxelles', 'places', '40', 'inscriptions_fin', (now() + interval '1 day')::text));
  if (select titre || '|' || lieu || '|' || places from public.evenements where id = '00000000-0000-0000-0000-000000510e01') <> 'Soirée 51 bis|Salle B|40' then raise exception 'ÉCHEC : modification non appliquée'; end if;
  -- Places en dessous des inscrits : refusé
  begin perform public.org_modifier_evenement('00000000-0000-0000-0000-000000510e01', jsonb_build_object('titre', 'X', 'date_debut', (current_date + 12)::text, 'lieu', 'L', 'places', '2'));
    raise exception 'ÉCHEC : places < inscrits acceptées'; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  -- Date limite après l'événement : refusée
  begin perform public.org_modifier_evenement('00000000-0000-0000-0000-000000510e01', jsonb_build_object('titre', 'X', 'date_debut', (current_date + 12)::text, 'lieu', 'L', 'inscriptions_fin', (current_date + 30)::text));
    raise exception 'ÉCHEC : date limite après l''événement acceptée'; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
-- Liste publique : nouveaux champs
do $t$ declare r record; begin
  select * into r from public.evenements_publics() where id = '00000000-0000-0000-0000-000000510e01';
  if r.heure_debut <> '20:00'::time or r.inscriptions_fin is null or r.organisation_id <> '00000000-0000-0000-0000-00000051a000' then raise exception 'ÉCHEC : evenements_publics %', r; end if;
end $t$;
-- Dupliquer : nouvelle date, même lieu, nouveau slug
do $t$ declare r jsonb; v public.evenements; begin
  r := public.org_dupliquer_evenement('00000000-0000-0000-0000-000000510e01', jsonb_build_object('date_debut', (current_date + 100)::text, 'titre', 'Soirée 51 · 2e édition'));
  select * into v from public.evenements where id = (r ->> 'id')::uuid;
  if v.lieu <> 'Salle B' or v.organisation_id <> '00000000-0000-0000-0000-00000051a000' or v.slug = 'soiree-51' or v.date_debut <> current_date + 100 or v.inscriptions_fin is not null then raise exception 'ÉCHEC : duplication %', row_to_json(v); end if;
  if (select count(*) from public.participations where evenement_id = v.id) <> 0 then raise exception 'ÉCHEC : inscrits copiés'; end if;
end $t$;
-- Scanner et compte extérieur : refusés
set local request.jwt.uid = '00000000-0000-0000-0000-0000000051a2';
do $t$ begin
  begin perform public.org_modifier_evenement('00000000-0000-0000-0000-000000510e01', jsonb_build_object('titre', 'Pirate', 'date_debut', (current_date + 12)::text, 'lieu', 'L'));
    raise exception 'ÉCHEC : scanner autorisé'; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.org_dupliquer_evenement('00000000-0000-0000-0000-000000510e01', jsonb_build_object('date_debut', (current_date + 50)::text));
    raise exception 'ÉCHEC : scanner duplique'; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000051a3';
do $t$ begin
  begin perform public.org_modifier_evenement('00000000-0000-0000-0000-000000510e01', jsonb_build_object('titre', 'Pirate', 'date_debut', (current_date + 12)::text, 'lieu', 'L'));
    raise exception 'ÉCHEC : compte extérieur autorisé'; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
reset role;
-- Date limite dépassée : plus d'inscription (quelle que soit la voie)
update public.evenements set inscriptions_fin = now() - interval '1 minute' where id = '00000000-0000-0000-0000-000000510e01';
do $t$ begin
  begin insert into public.participations (evenement_id, reference, prenom, nom, telephone, personnes, statut)
          values ('00000000-0000-0000-0000-000000510e01', 'PAR-51A2', 'Bob', 'Deux', '+32470510002', 1, 'inscrit');
    raise exception 'ÉCHEC : inscription après la date limite'; exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
update public.evenements set inscriptions_fin = null where id = '00000000-0000-0000-0000-000000510e01';
insert into public.participations (evenement_id, reference, prenom, nom, telephone, personnes, statut)
  values ('00000000-0000-0000-0000-000000510e01', 'PAR-51A3', 'Cé', 'Trois', '+32470510003', 1, 'inscrit');
\echo 'verifier_051 : OK'
rollback;
