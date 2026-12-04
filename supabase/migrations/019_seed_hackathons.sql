-- 019_seed_hackathons.sql
-- Crée les deux événements hackathon publics (Bruxelles et Yaoundé) en production.
-- Idempotent : réexécutable sans doublon grâce au slug unique (ajouté en 018).
-- Thème vert par défaut (couleurs laissées nulles). Les visuels de héros sont
-- servis côté application via le mappage slug -> image (aucune colonne requise).

insert into public.evenements
  (rubrique, type, titre, resume, date_debut, date_texte, ville, inscription, publie, slug)
values
  ('evenement', 'hackathon', 'Brussels Green Hackathon',
   'Innovation et environnement : des équipes développent des solutions pour la ville durable.',
   '2027-04-24', 'Samedi 24 avril 2027', 'Bruxelles, Belgique', 'participation', true, 'brussels-hackathon-2027'),
  ('evenement', 'hackathon', 'Yaoundé Green Hackathon',
   'Innovation et environnement : des équipes imaginent des solutions pour une ville plus propre et durable.',
   '2027-07-03', 'Samedi 3 juillet 2027', 'Yaoundé, Cameroun', 'participation', true, 'yaounde-green-hackathon-2027')
on conflict (slug) do nothing;
