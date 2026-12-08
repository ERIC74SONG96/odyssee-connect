-- 020_seed_10km_kinshasa.sql
-- Crée l'événement public « 10 KM de l'Odyssée de Kinshasa 2027 » (samedi 10 juillet 2027).
-- Idempotent : réexécutable sans doublon grâce au slug unique (ajouté en 018).
--
-- Inscription « aucune » pour l'instant : l'espace s'ouvre via #event/10km-kinshasa-2027
-- et affiche « Les inscriptions ouvriront prochainement, sous réserve des autorisations ».
-- Le flux de course existant (« course20km ») est propre au 10 KM de Yaoundé : prix en FCFA
-- et paiement Mobile Money au Cameroun. Il ne doit pas servir à Kinshasa tant qu'un canal
-- de paiement en RDC (USD/CDF) n'est pas en place.
-- Thème vert par défaut (couleurs laissées nulles), comme les autres événements.
-- À appliquer après 018.

insert into public.evenements
  (rubrique, type, titre, resume, date_debut, date_texte, ville, inscription, publie, slug)
values
  ('evenement', 'course', '10 KM de l''Odyssée de Kinshasa 2027',
   'Course solidaire de 3, 5 et 10 km au profit du Fonds de solidarité. Inscriptions bientôt, sous réserve des autorisations.',
   '2027-07-10', 'Samedi 10 juillet 2027', 'Kinshasa, RD Congo', 'aucune', true, '10km-kinshasa-2027')
on conflict (slug) do nothing;
