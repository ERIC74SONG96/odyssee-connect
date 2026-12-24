-- 048 : dans la liste des inscrits, le responsable peut faire entrer une personne sans scanner
-- (et annuler cette entrée), et bloquer / débloquer un billet.
--
--   - org_marquer_entree(événement, référence, entrée) : owner / admin (et équipe L'Odyssée).
--     Entrée : refusée pour une inscription annulée ou un billet bloqué ; sans effet si déjà entrée.
--     Annuler l'entrée : la personne redevient « inscrite » (le scan pourra la faire entrer).
--   - org_bloquer_billet(événement, référence, bloqué) : owner / admin. Un billet bloqué est refusé
--     au scan et à la saisie manuelle (résultat « desactive ») ; il ne change pas la personne déjà entrée.
--   - pointer_billet : même fonction que 042, avec le refus des billets bloqués.
--   - org_inscrits : même fonction que 023, renvoie aussi « bloque ».
-- Chaque action est journalisée (pointages pour l'entrée manuelle, journal Odyris pour tout).

alter table public.participations add column if not exists billet_bloque boolean not null default false;

do $$ begin
  alter table public.pointages drop constraint if exists pointages_resultat_check;
  alter table public.pointages add constraint pointages_resultat_check
    check (resultat in ('accepte','deja','invalide','autre_evenement','annule','verification','bloque','expire','desactive','entree_manuelle','entree_annulee'));
end $$;

create or replace function public.pointer_billet(p_code text, p_evenement uuid, p_tel4 text default null)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_code text := btrim(coalesce(p_code, '')); v_p public.participations; v_autre boolean := false; v_res text;
        v_manuel boolean := false; v_tel4 text := public._chiffres(coalesce(p_tel4, ''));
        v_fin timestamptz := public._fin_billets(p_evenement);
begin
  if not public._peut_pointer(p_evenement) then raise exception 'Accès réservé à l''équipe d''accueil de cet événement'; end if;
  if v_code ~ '^ODC\|B\|[0-9a-f]{64}\|?$' then
    select * into v_p from public.participations
     where jeton_hash = public._empreinte(split_part(v_code, '|', 3)) and evenement_id = p_evenement for update;
    if v_p.id is null then
      v_autre := exists (select 1 from public.participations where jeton_hash = public._empreinte(split_part(v_code, '|', 3)));
    end if;
  elsif upper(v_code) ~ '^PAR-[A-Z0-9]{4,12}$' then
    v_manuel := true;
    select * into v_p from public.participations where reference = upper(v_code) and evenement_id = p_evenement for update;
    -- Saisie manuelle : pas d'indication « autre événement » (sinon un agent pourrait tester
    -- des références pour savoir lesquelles existent dans d'autres événements).
  end if;

  if v_manuel and v_p.id is not null and (select count(*) from public.pointages x where x.participation_id = v_p.id and x.manuel
        and x.resultat = 'verification' and x.created_at > now() - interval '15 minutes') >= 5 then
    v_res := 'bloque';
  elsif v_manuel and v_p.id is not null and (length(v_tel4) <> 4 or right(public._chiffres(v_p.telephone), 4) <> v_tel4) then
    v_res := 'verification';
  elsif v_p.id is null then v_res := case when v_autre then 'autre_evenement' else 'invalide' end;
  elsif v_p.statut = 'annule' then v_res := 'annule';
  elsif v_p.billet_bloque then v_res := 'desactive';
  elsif v_fin is not null and now() >= v_fin then v_res := 'expire';
  elsif v_p.arrivee_le is not null then v_res := 'deja';
  else
    update public.participations set arrivee_le = now(), arrivee_par = auth.uid(), statut = 'present'
     where id = v_p.id and arrivee_le is null returning * into v_p;
    v_res := 'accepte';
  end if;
  insert into public.pointages (evenement_id, participation_id, agent, resultat, manuel) values (p_evenement, v_p.id, auth.uid(), v_res, v_manuel);

  return jsonb_build_object('resultat', v_res,
    'prenom', case when v_p.id is not null and v_res in ('accepte','deja') then v_p.prenom end,
    'initiale', case when v_p.id is not null and v_res in ('accepte','deja') then left(v_p.nom, 1) end,
    'personnes', case when v_p.id is not null and v_res in ('accepte','deja') then v_p.personnes end,
    'reference', case when v_p.id is not null and v_res in ('accepte','deja') then v_p.reference end,
    'arrivee_le', case when v_res in ('accepte','deja') then v_p.arrivee_le end,
    'fin_billets', case when v_res = 'expire' then v_fin end);
end $$;
revoke all on function public.pointer_billet(text, uuid, text) from public, anon, authenticated;
grant execute on function public.pointer_billet(text, uuid, text) to authenticated;

create or replace function public.org_inscrits(p_evenement uuid, p_recherche text default null,
                                               p_limite integer default 200, p_decalage integer default 0)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner','admin','lecteur']);
        v_q text := nullif(btrim(coalesce(p_recherche, '')), '');
        v_lim integer := greatest(1, least(coalesce(p_limite, 200), 1000));
        v_motif text; v_chiffres text;
        v_res jsonb;
begin
  if v_q is not null and char_length(v_q) > 80 then raise exception 'Recherche trop longue'; end if;
  v_motif := '%' || public._echapper_like(v_q) || '%';
  v_chiffres := public._chiffres(v_q);
  with base as (
    select p.*, a.titre as activite
      from public.participations p left join public.activites a on a.id = p.activite_id
     where p.evenement_id = p_evenement
       and (v_q is null
            or p.reference ilike v_motif escape '\'
            or p.nom ilike v_motif escape '\'
            or p.prenom ilike v_motif escape '\'
            or coalesce(p.email, '') ilike v_motif escape '\'
            or (coalesce(v_chiffres, '') <> '' and public._chiffres(p.telephone) like '%' || v_chiffres || '%'))
  )
  select jsonb_build_object(
      'total', (select count(*) from base),
      'lignes', coalesce((select jsonb_agg(jsonb_build_object(
          'reference', b.reference, 'created_at', b.created_at, 'prenom', b.prenom, 'nom', b.nom,
          'telephone', b.telephone, 'email', b.email, 'personnes', b.personnes, 'statut', b.statut,
          'activite', b.activite, 'arrivee_le', b.arrivee_le, 'bloque', b.billet_bloque) order by b.created_at desc)
        from (select * from base order by created_at desc limit v_lim offset greatest(coalesce(p_decalage, 0), 0)) b), '[]'::jsonb))
    into v_res;
  perform public._odyris_log('organisateur_liste_inscrits', p_evenement::text,
                             jsonb_build_object('role', v_role, 'recherche', v_q is not null, 'lignes', jsonb_array_length(v_res -> 'lignes')));
  return v_res;
end $$;
revoke all on function public.org_inscrits(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.org_inscrits(uuid, text, integer, integer) to authenticated;

create or replace function public.org_marquer_entree(p_evenement uuid, p_reference text, p_entree boolean)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner','admin']);
        v public.participations;
begin
  select * into v from public.participations
   where evenement_id = p_evenement and reference = upper(btrim(coalesce(p_reference, ''))) for update;
  if v.id is null then raise exception 'Inscription introuvable'; end if;
  if coalesce(p_entree, false) then
    if v.statut = 'annule' then raise exception 'Cette inscription est annulée'; end if;
    if v.billet_bloque then raise exception 'Ce billet est bloqué : débloquez-le d''abord'; end if;
    if v.arrivee_le is null then
      update public.participations set arrivee_le = now(), arrivee_par = auth.uid(), statut = 'present'
       where id = v.id returning * into v;
      insert into public.pointages (evenement_id, participation_id, agent, resultat, manuel)
        values (p_evenement, v.id, auth.uid(), 'entree_manuelle', true);
    end if;
  else
    if v.arrivee_le is not null then
      update public.participations set arrivee_le = null, arrivee_par = null,
             statut = case when statut = 'present' then 'inscrit' else statut end
       where id = v.id returning * into v;
      insert into public.pointages (evenement_id, participation_id, agent, resultat, manuel)
        values (p_evenement, v.id, auth.uid(), 'entree_annulee', true);
    end if;
  end if;
  perform public._odyris_log(case when coalesce(p_entree, false) then 'organisateur_entree_manuelle' else 'organisateur_entree_annulee' end,
                             v.reference, jsonb_build_object('evenement', p_evenement, 'role', v_role));
  return jsonb_build_object('reference', v.reference, 'statut', v.statut, 'arrivee_le', v.arrivee_le, 'bloque', v.billet_bloque);
end $$;
revoke all on function public.org_marquer_entree(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.org_marquer_entree(uuid, text, boolean) to authenticated;

create or replace function public.org_bloquer_billet(p_evenement uuid, p_reference text, p_bloque boolean)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner','admin']);
        v public.participations;
begin
  select * into v from public.participations
   where evenement_id = p_evenement and reference = upper(btrim(coalesce(p_reference, ''))) for update;
  if v.id is null then raise exception 'Inscription introuvable'; end if;
  update public.participations set billet_bloque = coalesce(p_bloque, false) where id = v.id returning * into v;
  perform public._odyris_log(case when v.billet_bloque then 'organisateur_billet_bloque' else 'organisateur_billet_debloque' end,
                             v.reference, jsonb_build_object('evenement', p_evenement, 'role', v_role));
  return jsonb_build_object('reference', v.reference, 'statut', v.statut, 'arrivee_le', v.arrivee_le, 'bloque', v.billet_bloque);
end $$;
revoke all on function public.org_bloquer_billet(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.org_bloquer_billet(uuid, text, boolean) to authenticated;
