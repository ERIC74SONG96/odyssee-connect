-- Tests de la migration 052 : lien du groupe WhatsApp d'un événement.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000052a1', 'owner52@exemple.be'), ('00000000-0000-0000-0000-0000000052a2', 'scan52@exemple.be') on conflict do nothing;
insert into public.organisations (id, slug, nom) values ('00000000-0000-0000-0000-00000052a000', 'org-52', 'Organisation 52') on conflict do nothing;
insert into public.membres_organisation (organisation_id, user_id, role) values
  ('00000000-0000-0000-0000-00000052a000', '00000000-0000-0000-0000-0000000052a1', 'owner'),
  ('00000000-0000-0000-0000-00000052a000', '00000000-0000-0000-0000-0000000052a2', 'scanner');
insert into public.evenements (id, rubrique, type, titre, publie, slug, organisation_id, date_debut, inscription, lieu) values
  ('00000000-0000-0000-0000-000000520e01', 'evenement', 'soiree', 'Soirée 52', true, 'soiree-52', '00000000-0000-0000-0000-00000052a000', current_date + 5, 'participation', 'Salle');
set local role authenticated;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000052a1';
do $t$ declare v text; begin
  perform public.org_modifier_lien_whatsapp('00000000-0000-0000-0000-000000520e01', 'https://chat.whatsapp.com/AbCdEfGhIjKlMnOp');
  select lien_whatsapp into v from public.evenements_publics() where id = '00000000-0000-0000-0000-000000520e01';
  if v is distinct from 'https://chat.whatsapp.com/AbCdEfGhIjKlMnOp' then raise exception 'ÉCHEC : lien non publié (%)', v; end if;
  begin perform public.org_modifier_lien_whatsapp('00000000-0000-0000-0000-000000520e01', 'javascript:alert(1)'); raise exception 'ÉCHEC : lien invalide accepté';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  begin perform public.org_modifier_lien_whatsapp('00000000-0000-0000-0000-000000520e01', 'https://evil.example/chat.whatsapp.com/abcdefghijk'); raise exception 'ÉCHEC : autre domaine accepté';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
  perform public.org_modifier_lien_whatsapp('00000000-0000-0000-0000-000000520e01', 'https://whatsapp.com/channel/0029VbDEpvCAzNc29NDYmb1b');
  perform public.org_modifier_lien_whatsapp('00000000-0000-0000-0000-000000520e01', '');
  select lien_whatsapp into v from public.evenements_publics() where id = '00000000-0000-0000-0000-000000520e01';
  if v is not null then raise exception 'ÉCHEC : lien non retiré'; end if;
end $t$;
set local request.jwt.uid = '00000000-0000-0000-0000-0000000052a2';
do $t$ begin
  begin perform public.org_modifier_lien_whatsapp('00000000-0000-0000-0000-000000520e01', 'https://chat.whatsapp.com/AbCdEfGhIjKlMnOp'); raise exception 'ÉCHEC : scanner autorisé';
  exception when others then if sqlerrm like 'ÉCHEC%' then raise; end if; end;
end $t$;
reset role;
-- Valeur abîmée posée directement : jamais renvoyée au public
update public.evenements set modules = modules || '{"lien_whatsapp":"https://x.example/"}'::jsonb where id = '00000000-0000-0000-0000-000000520e01';
do $t$ begin if (select lien_whatsapp from public.evenements_publics() where id = '00000000-0000-0000-0000-000000520e01') is not null then raise exception 'ÉCHEC : lien abîmé publié'; end if; end $t$;
\echo 'verifier_052 : OK'
rollback;
