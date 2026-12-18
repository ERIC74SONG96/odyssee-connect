-- =====================================================================
-- 030 · Chemin de recherche fixe pour les fonctions utilitaires
-- =====================================================================
-- Signalé par le Security Advisor de Supabase (« Function Search Path
-- Mutable ») : quatre fonctions d'aide de 001 n'avaient pas de search_path
-- fixe. Elles ne sont pas SECURITY DEFINER, mais elles sont appelées par des
-- fonctions qui le sont : on fige leur chemin comme pour toutes les autres.
-- Aucun changement de comportement. Non destructif, relançable.
-- =====================================================================
alter function public._appareil_valide(text)                       set search_path = public;
alter function public._chiffres(text)                              set search_path = public;
alter function public._tel_valide(text)                            set search_path = public;
alter function public._texte(jsonb, text, integer, boolean)        set search_path = public;
