-- =====================================================================
-- 063 · Ajouter un invité depuis l'espace organisateur
--  · Un responsable ou un administrateur ajoute une personne venue sans inscription : le prénom suffit,
--    le reste se complète plus tard. Elle compte parmi les inscrits et, si elle était là, les présents.
--  · Le formulaire public ne change pas : nom, téléphone, e-mail et accord y restent obligatoires.
--  · Aucun accord n'est inventé : consentement_le reste vide pour ces personnes.
-- Relançable sans erreur. Aucune donnée existante n'est modifiée.
-- =====================================================================

alter table public.participations add column if not exists ajout_equipe boolean not null default false;
alter table public.participations add column if not exists ajoute_par uuid references auth.users(id) on delete set null;

-- L'organisateur décide : la date limite ne bloque que les inscriptions du public.
-- (ajout_equipe n'est écrit que par org_ajouter_invite : la table n'est pas modifiable directement.)
create or replace function public._inscriptions_ouvertes() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_fin timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('participation-' || new.evenement_id::text));
  if new.ajout_equipe then return new; end if;
  select inscriptions_fin into v_fin from public.evenements where id = new.evenement_id;
  if v_fin is not null and clock_timestamp() > v_fin then
    raise exception 'Les inscriptions à cet événement sont closes';
  end if;
  return new;
end $$;
revoke all on function public._inscriptions_ouvertes() from public, anon, authenticated;

-- Champs communs à l'ajout et au complément. Vide = inconnu ; rempli = contrôlé comme dans le formulaire public.
create or replace function public._invite_champs(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_prenom text; v_nom text; v_tel text; v_mail text := null; v_nb integer;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Informations invalides'; end if;
  v_prenom := public._texte(p, 'prenom', 80, false);
  if v_prenom is null then raise exception 'Indiquez au moins le prénom'; end if;
  v_nom := coalesce(public._texte(p, 'nom', 80, false), '');
  v_tel := coalesce(public._texte(p, 'telephone', 20, false), '');
  if v_tel <> '' and not public._tel_valide(v_tel) then raise exception 'Numéro de téléphone invalide'; end if;
  if nullif(btrim(coalesce(p ->> 'email', '')), '') is not null then v_mail := public._email_inscription(p); end if;
  begin v_nb := coalesce(nullif(btrim(coalesce(p ->> 'personnes', '')), '')::integer, 1);
  exception when others then raise exception 'Nombre de personnes invalide'; end;
  if v_nb not between 1 and 20 then raise exception 'Nombre de personnes invalide'; end if;
  return jsonb_build_object('prenom', v_prenom, 'nom', v_nom, 'telephone', v_tel, 'email', v_mail, 'personnes', v_nb);
end $$;
revoke all on function public._invite_champs(jsonb) from public, anon, authenticated;

create or replace function public.org_ajouter_invite(p_evenement uuid, p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner', 'admin']);
        c jsonb := public._invite_champs(p);
        v_ev public.evenements; v public.participations; v_cle uuid; v_cat text; v_arr timestamptz := null; v_total bigint;
begin
  perform pg_advisory_xact_lock(hashtext('participation-' || p_evenement::text));
  select * into v_ev from public.evenements where id = p_evenement;
  if v_ev.inscription is distinct from 'participation' then raise exception 'Cet événement ne prend pas d''inscriptions dans l''application'; end if;
  -- Clé créée par l'appareil : un second envoi (réseau coupé, double toucher) ne crée pas de doublon.
  begin v_cle := coalesce(nullif(p ->> 'cle', '')::uuid, gen_random_uuid()); exception when others then raise exception 'Informations invalides'; end;
  select * into v from public.participations where id = v_cle;
  if v.id is not null then
    if v.evenement_id <> p_evenement or not v.ajout_equipe then raise exception 'Informations invalides'; end if;
    return jsonb_build_object('reference', v.reference, 'arrivee_le', v.arrivee_le, 'deja', true, 'depasse', false);
  end if;
  v_cat := nullif(btrim(coalesce(p ->> 'categorie', '')), '');
  if v_cat is not null and not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(v_ev.categories) = 'array' then v_ev.categories else '[]'::jsonb end) x where x ->> 'id' = v_cat) then
    raise exception 'Catégorie invalide';
  end if;
  if coalesce(p ->> 'present', '') = 'true' then
    begin v_arr := coalesce(nullif(p ->> 'arrivee_le', '')::timestamptz, now()); exception when others then raise exception 'Heure d''arrivée invalide'; end;
    if not isfinite(v_arr) or v_arr > now() + interval '5 minutes' or v_arr < v_ev.date_debut::timestamptz - interval '1 day' then raise exception 'L''heure d''arrivée ne correspond pas à l''événement'; end if;
  end if;
  insert into public.participations (id, reference, evenement_id, prenom, nom, telephone, email, personnes, categorie, statut, arrivee_le, arrivee_par, ajout_equipe, ajoute_par)
  values (v_cle, public._nouvelle_reference('PAR', 'participations'), p_evenement, c ->> 'prenom', c ->> 'nom', c ->> 'telephone', c ->> 'email', (c ->> 'personnes')::integer, v_cat,
          case when v_arr is null then 'inscrit' else 'present' end, v_arr, case when v_arr is null then null else auth.uid() end, true, auth.uid())
  returning * into v;
  if v_arr is not null then
    insert into public.pointages (created_at, evenement_id, participation_id, agent, resultat, manuel) values (v_arr, p_evenement, v.id, auth.uid(), 'entree_manuelle', true);
  end if;
  select coalesce(sum(personnes), 0) into v_total from public.participations where evenement_id = p_evenement and statut <> 'annule';
  perform public._odyris_log('organisateur_ajouter_invite', v.reference, jsonb_build_object('evenement', p_evenement, 'role', v_role, 'present', v_arr is not null));
  return jsonb_build_object('reference', v.reference, 'arrivee_le', v.arrivee_le, 'deja', false, 'depasse', v_ev.places is not null and v_total > v_ev.places);
end $$;
revoke all on function public.org_ajouter_invite(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.org_ajouter_invite(uuid, jsonb) to authenticated;

-- Compléter une personne ajoutée par l'équipe. Les inscriptions faites par les invités eux-mêmes ne sont pas modifiables ici.
create or replace function public.org_completer_invite(p_evenement uuid, p_reference text, p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_role text := public._exiger_role_evenement(p_evenement, array['owner', 'admin']);
        c jsonb := public._invite_champs(p); v public.participations;
begin
  perform pg_advisory_xact_lock(hashtext('participation-' || p_evenement::text));
  select * into v from public.participations where evenement_id = p_evenement and reference = upper(btrim(coalesce(p_reference, ''))) for update;
  if v.id is null then raise exception 'Inscription introuvable'; end if;
  if not v.ajout_equipe then raise exception 'Cette personne s''est inscrite elle-même : ses informations ne se modifient pas ici'; end if;
  if v.statut = 'annule' then raise exception 'Cette inscription est annulée'; end if;
  update public.participations set prenom = c ->> 'prenom', nom = c ->> 'nom', telephone = c ->> 'telephone', email = c ->> 'email', personnes = (c ->> 'personnes')::integer
   where id = v.id;
  perform public._odyris_log('organisateur_completer_invite', v.reference, jsonb_build_object('evenement', p_evenement, 'role', v_role));
  return jsonb_build_object('reference', v.reference);
end $$;
revoke all on function public.org_completer_invite(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.org_completer_invite(uuid, text, jsonb) to authenticated;

-- Liste des inscrits : identique à 059, plus « ajoute » (personne ajoutée par l'équipe).
create or replace function public.org_inscrits(p_evenement uuid, p_recherche text default null,
                                               p_limite integer default 200, p_decalage integer default 0)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare r jsonb := public._org_inscrits_v058(p_evenement, p_recherche, p_limite, p_decalage);
        v_cats jsonb := (select e.categories from public.evenements e where e.id = p_evenement);
begin
  return jsonb_set(r, '{lignes}', coalesce((
    select jsonb_agg(l || (select jsonb_build_object('ajoute', x.ajout_equipe, 'categorie',
             coalesce((select c ->> 'nom' from jsonb_array_elements(coalesce(v_cats, '[]'::jsonb)) c where c ->> 'id' = x.categorie), x.categorie))
                from public.participations x where x.evenement_id = p_evenement and x.reference = l ->> 'reference')
           order by n)
      from jsonb_array_elements(r -> 'lignes') with ordinality as t(l, n)), '[]'::jsonb));
end $$;
revoke all on function public.org_inscrits(uuid, text, integer, integer) from public, anon, authenticated;
grant execute on function public.org_inscrits(uuid, text, integer, integer) to authenticated;
