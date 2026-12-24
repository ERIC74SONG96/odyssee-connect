-- Tests de la migration 047 : envoi du billet par e-mail (préparation côté base).
\set ON_ERROR_STOP on
begin;
insert into public.evenements (id, rubrique, type, titre, publie, slug, date_debut, date_texte, inscription) values
  ('00000000-0000-0000-0000-000000470e01', 'evenement', 'autre', 'Soirée 47', true, 'soiree-47', current_date, 'Jeudi · 20h00', 'participation');
insert into public.participations (evenement_id, reference, prenom, nom, telephone, email, personnes, statut, jeton_hash) values
  ('00000000-0000-0000-0000-000000470e01', 'PAR-47A1', 'Awa', 'Un', '+32470470001', ' Awa@Exemple.be ', 2, 'inscrit', public._empreinte(repeat('a', 64))),
  ('00000000-0000-0000-0000-000000470e01', 'PAR-47A2', 'Bob', 'Deux', '+32470470002', null, 1, 'inscrit', public._empreinte(repeat('b', 64))),
  ('00000000-0000-0000-0000-000000470e01', 'PAR-47A3', 'Cé', 'Trois', '+32470470003', 'ce@exemple.be', 1, 'annule', public._empreinte(repeat('c', 64)));

-- Droits : réservée à la clé de service
do $t$ begin
  if has_function_privilege('anon', 'public._billet_pour_email(text, text)', 'execute')
     or has_function_privilege('authenticated', 'public._billet_pour_email(text, text)', 'execute') then
    raise exception 'ÉCHEC : _billet_pour_email ouverte au public';
  end if;
  if not has_function_privilege('service_role', 'public._billet_pour_email(text, text)', 'execute') then
    raise exception 'ÉCHEC : service_role sans accès';
  end if;
end $t$;

do $t$ declare r jsonb; begin
  -- Bon billet : adresse de l'inscription (nettoyée), infos de l'événement, envoi noté
  r := public._billet_pour_email('par-47a1', repeat('a', 64));
  if not (r ->> 'ok')::boolean or r ->> 'email' <> 'awa@exemple.be' or r ->> 'titre' <> 'Soirée 47' or r ->> 'reference' <> 'PAR-47A1' then
    raise exception 'ÉCHEC : billet valable %', r;
  end if;
  if r::text like '%+3247047%' or r ? 'jeton' then raise exception 'ÉCHEC : données en trop %', r; end if;
  if (select billet_email_nb from public.participations where reference = 'PAR-47A1') <> 1 then raise exception 'ÉCHEC : envoi non noté'; end if;
  -- Deuxième envoi immédiat : trop tôt
  r := public._billet_pour_email('PAR-47A1', repeat('a', 64));
  if r ->> 'raison' <> 'trop_tot' then raise exception 'ÉCHEC : délai entre envois %', r; end if;
  -- Mauvais jeton, autre billet, format invalide
  r := public._billet_pour_email('PAR-47A1', repeat('b', 64));
  if r ->> 'raison' <> 'invalide' then raise exception 'ÉCHEC : mauvais jeton accepté %', r; end if;
  r := public._billet_pour_email('PAR-47A1', 'abc');
  if r ->> 'raison' <> 'invalide' then raise exception 'ÉCHEC : jeton mal formé %', r; end if;
  -- Sans adresse ; billet annulé
  r := public._billet_pour_email('PAR-47A2', repeat('b', 64));
  if r ->> 'raison' <> 'sans_email' then raise exception 'ÉCHEC : billet sans e-mail %', r; end if;
  r := public._billet_pour_email('PAR-47A3', repeat('c', 64));
  if r ->> 'raison' <> 'invalide' then raise exception 'ÉCHEC : billet annulé %', r; end if;
  -- Plafond par billet
  update public.participations set billet_email_le = now() - interval '2 minutes', billet_email_nb = 5 where reference = 'PAR-47A1';
  r := public._billet_pour_email('PAR-47A1', repeat('a', 64));
  if r ->> 'raison' <> 'limite' then raise exception 'ÉCHEC : plafond par billet %', r; end if;
  -- Plafond par adresse (10 billets en 24 h)
  update public.participations set billet_email_nb = 0 where reference = 'PAR-47A1';
  insert into public.participations (evenement_id, reference, prenom, nom, telephone, email, personnes, statut, billet_email_le)
    select '00000000-0000-0000-0000-000000470e01', 'PAR-47Z' || g, 'X', 'Y', '+3247047100' || g, 'AWA@exemple.be', 1, 'inscrit', now() - interval '1 hour'
    from generate_series(0, 9) g;
  r := public._billet_pour_email('PAR-47A1', repeat('a', 64));
  if r ->> 'raison' <> 'limite' then raise exception 'ÉCHEC : plafond par adresse %', r; end if;
end $t$;

rollback;
\echo '047 billet par e-mail : OK'
