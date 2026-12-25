-- =====================================================================
-- 053 · Journal des comptes publics, limite de billets par adresse
-- =====================================================================
-- Revue 2 n°83 : le journal Odyris note la création et la suppression des comptes
--   publics (identifiant du compte seulement, jamais l'adresse ni le nom).
--   La trace de création ne peut jamais bloquer une inscription : toute erreur y est ignorée.
-- Revue 2 n°86 : au plus 5 billets actifs (non annulés) par adresse e-mail et par
--   événement. Un groupe s'inscrit avec un seul billet (jusqu'à 20 personnes) : la limite
--   freine les inscriptions en série sans gêner une famille.
-- Non destructif, relançable.
-- =====================================================================

-- 1. Journal : création d'un compte (déclencheur sur auth.users)
create or replace function public._journal_compte_cree() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    insert into public.odyris_journal (acteur, acteur_nom, action, cible, details, aal)
    values (new.id, null, 'compte_public_cree', new.id::text, '{}'::jsonb, null);
  exception when others then
    -- la trace ne doit jamais empêcher la création du compte ; l'échec reste visible dans les journaux Postgres
    raise warning 'odc : trace de création de compte impossible (%)', sqlerrm;
  end;
  return new;
end $$;
revoke all on function public._journal_compte_cree() from public, anon, authenticated;

drop trigger if exists odc_journal_compte_cree on auth.users;
create trigger odc_journal_compte_cree after insert on auth.users
  for each row execute function public._journal_compte_cree();

-- 2. Journal : suppression de son compte (même règle qu'en 045, plus la trace)
create or replace function public.supprimer_mon_compte()
returns void language plpgsql volatile security definer set search_path = public, auth, pg_temp as $$
declare v_uid uuid := public._exiger_compte();
begin
  if exists (select 1 from public.staff where user_id = v_uid)
     or exists (select 1 from public.membres_organisation where user_id = v_uid) then
    raise exception 'Ce compte fait partie d''une équipe : demandez d''abord à être retiré de l''équipe';
  end if;
  perform public.detacher_mes_inscriptions();
  delete from public.profils_publics where compte_id = v_uid;
  insert into public.odyris_journal (acteur, acteur_nom, action, cible, details, aal)
  values (v_uid, null, 'compte_public_supprime', v_uid::text, '{}'::jsonb, public._odyris_aal());
  delete from auth.users where id = v_uid;
end $$;
revoke all on function public.supprimer_mon_compte() from public, anon, authenticated;
grant execute on function public.supprimer_mon_compte() to authenticated;

-- 3. Limite de billets par adresse et par événement
create or replace function public._limite_billets_adresse(p jsonb, p_email text) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_ev uuid;
begin
  begin v_ev := nullif(p ->> 'evenement_id', '')::uuid; exception when others then return; end;
  if v_ev is null then return; end if;   -- la fonction d'origine refuse elle-même un événement manquant
  -- même verrou (même clé) que les inscriptions de l'événement (033) : pas de dépassement par envois
  -- simultanés ; une collision de clé entre deux événements ne ferait que les attendre l'un l'autre
  perform pg_advisory_xact_lock(hashtext('participation-' || v_ev::text));
  if (select count(*) from public.participations
       where evenement_id = v_ev and statut <> 'annule' and lower(btrim(coalesce(email, ''))) = p_email) >= 5 then
    raise exception 'Cette adresse e-mail a déjà 5 billets pour cet événement. Pour inscrire plusieurs personnes, indiquez leur nombre dans un seul billet (jusqu''à 20).';
  end if;
end $$;
revoke all on function public._limite_billets_adresse(jsonb, text) from public, anon, authenticated;

create or replace function public.creer_billet(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_email text := public._email_inscription(p);
begin
  perform public._limite_billets_adresse(p, v_email);
  return public._creer_billet_v048(p || jsonb_build_object('email', v_email));
end $$;

create or replace function public.creer_participation(p jsonb)
returns text language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_email text := public._email_inscription(p);
begin
  perform public._limite_billets_adresse(p, v_email);
  return public._creer_participation_v048(p || jsonb_build_object('email', v_email));
end $$;

revoke all on function public.creer_billet(jsonb) from public, anon, authenticated;
revoke all on function public.creer_participation(jsonb) from public, anon, authenticated;
grant execute on function public.creer_billet(jsonb) to anon, authenticated;
grant execute on function public.creer_participation(jsonb) to anon, authenticated;
