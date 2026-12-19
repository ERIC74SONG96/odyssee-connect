-- Tests de la migration 032 : lien de visio réservé au responsable et aux administrateurs.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000032a1', 'owner32@exemple.be'), ('00000000-0000-0000-0000-0000000032a2', 'admin32@exemple.be'),
  ('00000000-0000-0000-0000-0000000032a3', 'lect32@exemple.be'), ('00000000-0000-0000-0000-0000000032a4', 'scan32@exemple.be') on conflict do nothing;
insert into public.organisations (id, slug, nom) values ('00000000-0000-0000-0000-00000032a000', 'org-32', 'Organisation 32') on conflict do nothing;
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, date_debut, en_ligne, lieu, lien_visio) values
  ('00000000-0000-0000-0000-000000320e01', 'evenement', 'webinaire', 'Webinaire 32', true, 'webinaire-32', '00000000-0000-0000-0000-00000032a000', current_date + 3, true, 'En ligne', 'https://meet.exemple.be/abc-32');
insert into public.membres_organisation (organisation_id, user_id, role) values
  ('00000000-0000-0000-0000-00000032a000', '00000000-0000-0000-0000-0000000032a1', 'owner'), ('00000000-0000-0000-0000-00000032a000', '00000000-0000-0000-0000-0000000032a2', 'admin'),
  ('00000000-0000-0000-0000-00000032a000', '00000000-0000-0000-0000-0000000032a3', 'lecteur'), ('00000000-0000-0000-0000-00000032a000', '00000000-0000-0000-0000-0000000032a4', 'scanner');
set local role authenticated;
do $t$ declare r jsonb; u text; begin
  foreach u in array array['00000000-0000-0000-0000-0000000032a1', '00000000-0000-0000-0000-0000000032a2'] loop
    perform set_config('request.jwt.uid', u, true);
    r := public.org_visio('00000000-0000-0000-0000-000000320e01');
    if r ->> 'lien_visio' <> 'https://meet.exemple.be/abc-32' or (r ->> 'lien_masque')::boolean then raise exception 'ÉCHEC : % ne voit pas le lien (%)', u, r; end if;
  end loop;
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000032a3', true);
  r := public.org_visio('00000000-0000-0000-0000-000000320e01');
  if r ->> 'lien_visio' is not null or (r ->> 'lien_masque')::boolean is not true or (r ->> 'en_ligne')::boolean is not true then raise exception 'ÉCHEC : le lecteur voit le lien privé (%)', r; end if;
  perform set_config('request.jwt.uid', '00000000-0000-0000-0000-0000000032a4', true);
  begin perform public.org_visio('00000000-0000-0000-0000-000000320e01'); raise exception 'ÉCHEC : l''accueil (scanner) lit la visio';
  exception when raise_exception then if sqlerrm not like 'Accès réservé%' then raise; end if; end;
end $t$;
reset role;
rollback;
\echo 'verifier_032 : OK'
