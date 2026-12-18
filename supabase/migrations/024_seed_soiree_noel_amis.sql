-- =====================================================================
-- 024 · « Soirée entre amis – Spéciale Noël » (24 décembre 2026, Bruxelles)
-- Organisateur : Sylvester (particulier). Gratuite, billets QR scannés à
-- l'entrée (021). Informations reprises de l'affiche fournie.
-- Relançable : met à jour l'organisation et l'événement s'ils existent.
-- =====================================================================
insert into public.organisations (slug, nom, type, description, couleur, couleur_accent, statut)
values ('sylvester', 'Sylvester', 'autre', 'Organisateur de la Soirée entre amis – Spéciale Noël (Bruxelles).',
        '#A3121D', '#F2B33D', 'active')
on conflict (slug) do update set nom = excluded.nom, description = excluded.description,
  couleur = excluded.couleur, couleur_accent = excluded.couleur_accent;

insert into public.evenements (rubrique, type, titre, resume, description, date_debut, date_fin, date_texte, lieu, ville,
                               inscription, publie, slug, organisation_id, image)
select 'evenement', 'soiree', 'Soirée entre amis – Spéciale Noël',
       'Une soirée conviviale entre amis pour célébrer Noël ensemble ! Entrée gratuite sur inscription.',
       'Au programme : jeux, films, partages, musique et échanges.' || chr(10) || chr(10) ||
       'Entrée gratuite. Inscrivez-vous : votre pass QR sera scanné à l''arrivée.' || chr(10) || chr(10) ||
       'Tu es le/la bienvenu(e) !' || chr(10) || chr(10) ||
       'Contact : +32 465 33 94 48',
       date '2026-12-24', date '2026-12-24', 'Jeudi 24 décembre 2026 · à partir de 21 h',
       'Boulevard de la Cambre 32', 'Bruxelles', 'participation', true, 'soiree-noel-amis-2026', o.id,
       'https://inscription.odyssee-env.com/images/soiree-noel-amis-2026.jpg'
  from public.organisations o where o.slug = 'sylvester'
on conflict (slug) do update set titre = excluded.titre, resume = excluded.resume, description = excluded.description,
  date_debut = excluded.date_debut, date_fin = excluded.date_fin, date_texte = excluded.date_texte, lieu = excluded.lieu,
  ville = excluded.ville, inscription = excluded.inscription, organisation_id = excluded.organisation_id, image = excluded.image, type = excluded.type;
