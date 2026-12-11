-- =====================================================================
-- 022 · Premier organisateur sans site web : CMCI-Centre Universitaire
-- Bruxelles, « Soirée du Nouvel An 2027 » (gratuite, billets QR).
-- Informations reprises de l'affiche officielle fournie par l'organisateur.
-- Relançable : met à jour l'organisation et l'événement s'ils existent.
-- =====================================================================
insert into public.organisations (slug, nom, type, description, couleur, couleur_accent, statut)
values ('cmci-centre-universitaire', 'CMCI-Centre Universitaire Bruxelles', 'association',
        'Communauté chrétienne du Centre Universitaire de Bruxelles (Belgique).', '#0B2A6B', '#C9A227', 'active')
on conflict (slug) do update set nom = excluded.nom, description = excluded.description,
  couleur = excluded.couleur, couleur_accent = excluded.couleur_accent;

insert into public.evenements (rubrique, type, titre, resume, description, date_debut, date_fin, date_texte, lieu, ville,
                               inscription, publie, slug, organisation_id, image)
select 'evenement', 'soiree', 'Soirée du Nouvel An 2027',
       'Louanges, adorations et actions de grâce, buffet offert, cadeaux et surprises. Entrée gratuite sur inscription.',
       'Au programme : louanges, adorations et actions de grâce ; buffet offert ; cadeaux, ambiance et surprises.' || chr(10) || chr(10) ||
       'Dress code : bleu nuit, bleu ciel, blanc et or.' || chr(10) || chr(10) ||
       'Entrée gratuite. Inscrivez-vous (vous pouvez inscrire votre famille) : votre pass QR sera scanné à l''arrivée.' || chr(10) || chr(10) ||
       'Contact : +32 466 14 31 24 / +32 485 07 94 39',
       date '2026-12-31', date '2026-12-31', 'Jeudi 31 décembre 2026 · à partir de 20 h',
       'Neerwindenstraat 53, 3400 Landen', 'Landen', 'participation', true, 'cmci-nouvel-an-2027', o.id,
       'https://inscription.odyssee-env.com/images/cmci-nouvel-an-2027.jpg'
  from public.organisations o where o.slug = 'cmci-centre-universitaire'
on conflict (slug) do update set titre = excluded.titre, resume = excluded.resume, description = excluded.description,
  date_debut = excluded.date_debut, date_fin = excluded.date_fin, date_texte = excluded.date_texte, lieu = excluded.lieu,
  ville = excluded.ville, inscription = excluded.inscription, organisation_id = excluded.organisation_id, image = excluded.image, type = excluded.type;
