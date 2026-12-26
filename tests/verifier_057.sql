-- Tests de la migration 057 : quiz corrigés par le serveur, articles de boutique nettoyés.
\set ON_ERROR_STOP on
begin;
insert into public.contenus (id, type, titre, publie, quiz) values
  ('00000000-0000-0000-0000-000000570c01', 'quiz', 'Quiz 57', true,
   '[{"q":"Un ?","choix":["a","b","c"],"bonne":2,"explication":"Parce que c."},{"q":"Deux ?","choix":["x","y"],"bonne":0}]'),
  ('00000000-0000-0000-0000-000000570c02', 'quiz', 'Brouillon 57', false, '[{"q":"Caché ?","choix":["a","b"],"bonne":1}]');
set local role anon;
do $t$ declare v jsonb; r jsonb; begin
  select quiz into v from public.contenus_publics() where id = '00000000-0000-0000-0000-000000570c01';
  if v is null or jsonb_array_length(v) <> 2 then raise exception 'ÉCHEC : quiz absent'; end if;
  if v::text like '%bonne%' or v::text like '%explication%' then raise exception 'ÉCHEC : réponses livrées (%)', v; end if;
  if v -> 0 ->> 'q' <> 'Un ?' or jsonb_array_length(v -> 0 -> 'choix') <> 3 then raise exception 'ÉCHEC : question abîmée'; end if;
  r := public.verifier_reponse_quiz('00000000-0000-0000-0000-000000570c01', 0, 2);
  if not (r ->> 'juste')::boolean or (r ->> 'bonne')::int <> 2 or r ->> 'explication' <> 'Parce que c.' then raise exception 'ÉCHEC : correction (%)', r; end if;
  r := public.verifier_reponse_quiz('00000000-0000-0000-0000-000000570c01', 1, 1);
  if (r ->> 'juste')::boolean or (r ->> 'bonne')::int <> 0 then raise exception 'ÉCHEC : mauvaise réponse acceptée'; end if;
  begin perform public.verifier_reponse_quiz('00000000-0000-0000-0000-000000570c02', 0, 1); raise exception 'ÉCHEC : brouillon lisible';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.verifier_reponse_quiz('00000000-0000-0000-0000-000000570c01', 5, 0); raise exception 'ÉCHEC : question hors liste';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.verifier_reponse_quiz('00000000-0000-0000-0000-000000570c01', 0, 3); raise exception 'ÉCHEC : réponse hors liste';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
do $t$ declare ref text; a jsonb; begin
  ref := public.creer_commande('{"nom":"Client 57","telephone":"+32470570057","articles":[{"id":"tshirt","qte":2,"taille":"M","prix":0,"note":"<b>x</b>"},{"id":"tote","qte":1}]}');
  reset role;
  select articles into a from public.commandes where reference = ref;
  if a <> '[{"id":"tshirt","qte":2,"taille":"M"},{"id":"tote","qte":1,"taille":null}]'::jsonb then raise exception 'ÉCHEC : articles non nettoyés (%)', a; end if;
  set local role anon;
  begin perform public.creer_commande('{"nom":"C","telephone":"+32470570058","articles":[{"id":"tshirt","qte":1},{"id":"tshirt","qte":1}]}'); raise exception 'ÉCHEC : doublon accepté';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.creer_commande('{"nom":"C","telephone":"+32470570058","articles":[{"id":"T SHIRT","qte":1}]}'); raise exception 'ÉCHEC : identifiant libre accepté';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.creer_commande('{"nom":"C","telephone":"+32470570058","articles":[{"id":"tote","qte":"x"}]}'); raise exception 'ÉCHEC : quantité invalide acceptée';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
reset role;
\echo 'verifier_057 : OK'
rollback;
