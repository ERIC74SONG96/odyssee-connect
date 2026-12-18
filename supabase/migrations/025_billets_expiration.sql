-- =====================================================================
-- 025 · Expiration des billets QR à la fin de l'événement
-- =====================================================================
-- Règle : un billet est valable jusqu'au lendemain du dernier jour de
-- l'événement à 06:00 (heure de Bruxelles = heure de Yaoundé/Kinshasa en
-- hiver), pour couvrir les soirées qui finissent après minuit.
-- Exemple : soirée du jeudi 24/12 → billet valable jusqu'au 25/12 à 06:00.
-- L'équipe peut fixer une autre heure de fin (colonne fin_billets).
-- Après cette heure, le scan répond « Billet expiré » : il n'enregistre
-- plus d'entrée. Un événement sans date n'expire pas.
-- Rappel (021, inchangé) : 1er scan = « Entrée autorisée » (arrivée
-- enregistrée) ; scans suivants = « Déjà entré à HH:MM ».
-- Non destructif, relançable.
-- =====================================================================

alter table public.evenements add column if not exists fin_billets timestamptz;

create or replace function public._fin_billets(p_evenement uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select coalesce(e.fin_billets,
           ((coalesce(e.date_fin, e.date_debut) + 1)::timestamp + interval '6 hours') at time zone 'Europe/Brussels')
    from public.evenements e where e.id = p_evenement;
$$;
revoke all on function public._fin_billets(uuid) from public, anon, authenticated;

do $$ begin
  alter table public.pointages drop constraint if exists pointages_resultat_check;
  alter table public.pointages add constraint pointages_resultat_check
    check (resultat in ('accepte','deja','invalide','autre_evenement','annule','verification','bloque','expire'));
end $$;

create or replace function public.pointer_billet(p_code text, p_evenement uuid, p_tel4 text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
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
    if v_p.id is null then v_autre := exists (select 1 from public.participations where reference = upper(v_code)); end if;
  end if;

  if v_manuel and v_p.id is not null and (select count(*) from public.pointages x where x.participation_id = v_p.id and x.manuel
        and x.resultat = 'verification' and x.created_at > now() - interval '15 minutes') >= 5 then
    v_res := 'bloque';
  elsif v_manuel and v_p.id is not null and (length(v_tel4) <> 4 or right(public._chiffres(v_p.telephone), 4) <> v_tel4) then
    v_res := 'verification';
  elsif v_p.id is null then v_res := case when v_autre then 'autre_evenement' else 'invalide' end;
  elsif v_p.statut = 'annule' then v_res := 'annule';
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
revoke all on function public.pointer_billet(text, uuid, text) from public;
grant execute on function public.pointer_billet(text, uuid, text) to authenticated;
