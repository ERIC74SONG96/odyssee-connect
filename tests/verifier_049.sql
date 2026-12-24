-- Tests de la migration 049 : e-mail (et téléphone) obligatoires pour toute inscription publique.
\set ON_ERROR_STOP on
begin;
insert into public.evenements (id, rubrique, type, titre, publie, slug, date_debut, inscription) values
  ('00000000-0000-0000-0000-000000490e01', 'evenement', 'autre', 'Soirée 49', true, 'soiree-49', current_date + 4, 'participation');
set local role anon;
do $t$ declare b jsonb; base jsonb := jsonb_build_object('evenement_id', '00000000-0000-0000-0000-000000490e01', 'nom', 'N', 'prenom', 'P', 'telephone', '+32470490001', 'consentement', true); begin
  begin perform public.creer_billet(base); raise exception 'ÉCHEC : billet sans e-mail';
  exception when raise_exception then if sqlerrm not like '%e-mail obligatoire%' then raise; end if; end;
  begin perform public.creer_billet(base || '{"email":"   "}'); raise exception 'ÉCHEC : billet e-mail vide';
  exception when raise_exception then if sqlerrm not like '%e-mail obligatoire%' then raise; end if; end;
  begin perform public.creer_billet(base || '{"email":"pas-une-adresse"}'); raise exception 'ÉCHEC : billet e-mail invalide';
  exception when raise_exception then if sqlerrm not like '%e-mail invalide%' then raise; end if; end;
  begin perform public.creer_billet((base - 'telephone') || '{"email":"a@exemple.be"}'); raise exception 'ÉCHEC : billet sans téléphone';
  exception when raise_exception then if sqlerrm not like '%téléphone%' then raise; end if; end;
  begin perform public.creer_participation(base); raise exception 'ÉCHEC : participation sans e-mail';
  exception when raise_exception then if sqlerrm not like '%e-mail obligatoire%' then raise; end if; end;
  begin perform public.creer_participation_activite(jsonb_build_object('activite_id', gen_random_uuid(), 'nom', 'N', 'prenom', 'P', 'telephone', '+32470490002'));
    raise exception 'ÉCHEC : activité sans e-mail';
  exception when raise_exception then if sqlerrm not like '%e-mail obligatoire%' then raise; end if; end;
  begin perform public.creer_benevole(jsonb_build_object('nom', 'N', 'prenom', 'P', 'telephone', '+32470490003', 'consentement', true));
    raise exception 'ÉCHEC : bénévole sans e-mail';
  exception when raise_exception then if sqlerrm not like '%e-mail obligatoire%' then raise; end if; end;
  begin perform public.creer_inscription(jsonb_build_object('nom', 'N', 'prenom', 'P', 'telephone', '+237699049001', 'sexe', 'M', 'date_naissance', '1990-01-01', 'epreuve', '10km'));
    raise exception 'ÉCHEC : course sans e-mail';
  exception when raise_exception then if sqlerrm not like '%e-mail obligatoire%' then raise; end if; end;
  -- Adresse valable : acceptée, enregistrée nettoyée
  b := public.creer_billet(base || '{"email":"  Awa@Exemple.BE "}');
  perform set_config('t49.ref', b ->> 'reference', true);
end $t$;
reset role;
do $t$ begin
  if (select email from public.participations where reference = current_setting('t49.ref')) <> 'awa@exemple.be' then raise exception 'ÉCHEC : adresse non enregistrée'; end if;
  if has_function_privilege('anon', 'public._creer_billet_v048(jsonb)', 'execute') or has_function_privilege('anon', 'public._email_inscription(jsonb)', 'execute') then
    raise exception 'ÉCHEC : fonction interne exposée';
  end if;
end $t$;
rollback;
\echo '049 e-mail obligatoire : OK'
