# Donner l'accès à une organisation (espace organisateur)

Une organisation (club, école, entreprise, association) gère elle-même son événement dans l'appli :
`https://inscription.odyssee-env.com/#event/<slug>/organisateur` (lien « Espace organisateur » en bas de l'onglet Communauté de l'événement).

## Ce que chaque rôle peut faire

| Rôle | Tableau de bord | Liste des inscrits + export | Annuler une inscription | Programme (activités) | Textes et couleurs | Scanner les pass à l'entrée |
|---|---|---|---|---|---|---|
| `owner` (responsable) | oui | oui | oui | oui | oui | oui |
| `admin` | oui | oui | oui | oui | oui | oui |
| `lecteur` | oui | oui | non | lecture | non | non |
| `scanner` (accueil) | non | **non** | non | non | non | oui |
| Équipe L'Odyssée (`staff`) | oui, tous les événements | oui | oui | oui | oui | oui |

Restent décidés par L'Odyssée : le **titre**, la **date de référence** et la **publication** de l'événement.
Chaque consultation de la liste des inscrits, chaque annulation et chaque modification est enregistrée dans le journal d'Odyris (`odyris_journal`).

## Créer l'accès (Supabase, 2 minutes)

1. **Compte** — Supabase › *Authentication* › *Users* › *Add user* › *Create new user* : l'e-mail de la personne, un mot de passe provisoire, cocher *Auto Confirm User*.
   Transmettre le mot de passe **en main propre ou par téléphone**, jamais dans le même message que l'e-mail.
2. **Rôle** — Supabase › *SQL Editor* (remplacer les trois valeurs) :

```sql
-- Organisation (une seule fois par organisation)
insert into public.organisations (slug, nom, type)
values ('cmci-centre-universitaire', 'CMCI-Centre Universitaire Bruxelles', 'association')
on conflict (slug) do nothing;

-- Rattacher l'événement à l'organisation (si ce n'est pas déjà fait)
update public.evenements
   set organisation_id = (select id from public.organisations where slug = 'cmci-centre-universitaire')
 where slug = 'cmci-nouvel-an-2027';

-- Donner un rôle à la personne : owner, admin, lecteur ou scanner
insert into public.membres_organisation (organisation_id, user_id, role)
select o.id, u.id, 'scanner'
  from public.organisations o, auth.users u
 where o.slug = 'cmci-centre-universitaire' and u.email = 'accueil@exemple.org'
on conflict (organisation_id, user_id) do update set role = excluded.role;
```

3. **Vérifier** — la personne ouvre `#event/<slug>/organisateur` (ou `#event/<slug>/pointage` pour l'accueil) et se connecte.

## Retirer l'accès

```sql
delete from public.membres_organisation
 where user_id = (select id from auth.users where email = 'accueil@exemple.org')
   and organisation_id = (select id from public.organisations where slug = 'cmci-centre-universitaire');
```

Après l'événement, retirer les comptes `scanner` qui ne servent plus.

## Données personnelles

Les organisateurs ne voient que les inscrits de **leurs** événements, qui ont accepté à l'inscription que leurs coordonnées soient transmises à l'organisateur. Le fichier exporté (CSV) reste sous la responsabilité de l'organisation : à supprimer quand il ne sert plus.
