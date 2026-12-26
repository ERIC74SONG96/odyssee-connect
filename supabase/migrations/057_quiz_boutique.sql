-- =====================================================================
-- 057 · Quiz corrigés par le serveur, articles de la boutique nettoyés
-- =====================================================================
-- Revue 1 n°79 : la liste publique des contenus livrait les bonnes réponses des quiz
-- (champ « bonne ») et les explications. Elle ne les livre plus ; la réponse à une
-- question est vérifiée par verifier_reponse_quiz, question par question, une fois la
-- réponse choisie (même déroulé à l'écran qu'avant).
-- Revue 1 n°78 : une précommande gardait tels quels les articles envoyés par le
-- navigateur (champs en plus possibles). Ils sont désormais reconstruits : identifiant
-- (lettres minuscules, chiffres, tirets), quantité 1 à 10, taille facultative courte,
-- un identifiant une seule fois. Rien d'autre n'est enregistré.
-- Non destructif, relançable.
-- =====================================================================

create or replace function public.contenus_publics()
returns table (id uuid, type text, theme text, titre text, resume text, corps text, lien text, quiz jsonb, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.type, c.theme, c.titre, c.resume, c.corps, c.lien,
         case when jsonb_typeof(c.quiz) = 'array'
              then (select coalesce(jsonb_agg(x - 'bonne' - 'explication' order by n), '[]'::jsonb)
                      from jsonb_array_elements(c.quiz) with ordinality as t(x, n)) end,
         c.created_at
    from public.contenus c where c.publie order by c.created_at desc;
$$;
revoke all on function public.contenus_publics() from public;
grant execute on function public.contenus_publics() to anon, authenticated;

create or replace function public.verifier_reponse_quiz(p_contenu uuid, p_question integer, p_reponse integer)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare q jsonb;
begin
  select c.quiz -> p_question into q from public.contenus c
   where c.id = p_contenu and c.publie and c.type = 'quiz' and jsonb_typeof(c.quiz) = 'array';
  if q is null or p_reponse is null or p_reponse < 0 or p_reponse >= jsonb_array_length(coalesce(q -> 'choix', '[]'::jsonb)) then
    raise exception 'Question introuvable';
  end if;
  return jsonb_build_object('bonne', (q ->> 'bonne')::integer,
                            'juste', (q ->> 'bonne')::integer = p_reponse,
                            'explication', coalesce(q ->> 'explication', ''));
end $$;
revoke all on function public.verifier_reponse_quiz(uuid, integer, integer) from public;
grant execute on function public.verifier_reponse_quiz(uuid, integer, integer) to anon, authenticated;

create or replace function public._articles_commande(p_art jsonb) returns jsonb
language plpgsql immutable set search_path = public, pg_temp as $$
declare a jsonb; v_id text; v_qte integer; v_taille text; v_res jsonb := '[]'::jsonb; v_vus text[] := '{}';
begin
  if jsonb_typeof(p_art) <> 'array' or jsonb_array_length(p_art) not between 1 and 12 then
    raise exception 'Panier invalide';
  end if;
  for a in select * from jsonb_array_elements(p_art) loop
    if jsonb_typeof(a) <> 'object' then raise exception 'Article invalide'; end if;
    v_id := a ->> 'id';
    begin v_qte := (a ->> 'qte')::integer; exception when others then v_qte := null; end;
    v_taille := nullif(btrim(coalesce(a ->> 'taille', '')), '');
    if v_id is null or v_id !~ '^[a-z0-9-]{1,40}$' or v_qte is null or v_qte not between 1 and 10
       or (v_taille is not null and v_taille !~ '^[A-Za-z0-9 ]{1,8}$') or v_id = any (v_vus) then
      raise exception 'Article invalide';
    end if;
    v_vus := v_vus || v_id;
    v_res := v_res || jsonb_build_array(jsonb_build_object('id', v_id, 'qte', v_qte, 'taille', v_taille));
  end loop;
  return v_res;
end $$;
revoke all on function public._articles_commande(jsonb) from public, anon, authenticated;

-- Même enveloppe que 054 (plafonds), avec les articles reconstruits.
create or replace function public.creer_commande(p jsonb)
returns text language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_tel text := public._chiffres(coalesce(p ->> 'telephone', ''));
        v_art jsonb := public._articles_commande(p -> 'articles');
begin
  perform pg_advisory_xact_lock(hashtext('commandes-global'));
  if (select count(*) from public.commandes where public._chiffres(telephone) = v_tel and created_at > now() - interval '1 day') >= 3 then
    raise exception 'Trop de commandes avec ce numéro aujourd''hui : contactez l''organisation.';
  end if;
  if (select count(*) from public.commandes where created_at > now() - interval '1 day') >= 200 then
    raise exception 'Beaucoup de commandes aujourd''hui : réessayez demain ou contactez l''organisation.';
  end if;
  return public._creer_commande_v054(jsonb_set(p, '{articles}', v_art));
end $$;
revoke all on function public.creer_commande(jsonb) from public;
grant execute on function public.creer_commande(jsonb) to anon, authenticated;
