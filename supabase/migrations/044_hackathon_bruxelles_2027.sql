-- =====================================================================
-- 044 · Brussels Green Hackathon 2027 : informations de la page officielle
-- =====================================================================
-- Mise à jour d'après https://www.odyssee-env.org/hackathon-bruxelles/ (23/12/2026) :
-- titre, résumé, lieu de la finale (ULB, Campus du Solbosch), ville. Aucune image
-- (l'illustration générée par IA est retirée de l'application). Ne touche qu'à cet
-- événement, par son slug. Relançable.
-- =====================================================================
update public.evenements set
  titre = 'Brussels Green Hackathon 2027',
  resume = 'Dix équipes d''étudiants de toute la Belgique s''attaquent à un vrai problème environnemental de Bruxelles, du 20 février à la finale du 24 avril 2027 à l''ULB.',
  date_debut = '2027-04-24',
  date_texte = 'Samedi 24 avril 2027',
  lieu = 'ULB, Campus du Solbosch',
  ville = 'Bruxelles',
  image = null
where slug = 'brussels-hackathon-2027';
