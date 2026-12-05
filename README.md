# LeadFlow — bêta privée

CRM de prospection pour une petite équipe d'apporteurs d'affaires. Frontend React/Vite, authentification et données Supabase, prêt à être configuré pour un déploiement Cloudflare Pages.

## Important : état du livrable

Ce dépôt est un **socle bêta à configurer et tester**, pas un service déjà hébergé ni un produit certifié pour des données sensibles. Il ne contient aucune clé ni aucun compte. Ne l'utilise pas pour des données clients réelles avant d'avoir effectué les vérifications de sécurité et les tests décrits ci-dessous.

## Fonctionnalités incluses

- Connexion par email/mot de passe (pas d'inscription publique).
- Rôles `admin` et `rep`.
- Les apporteurs voient leurs prospects assignés ; l'admin voit l'ensemble.
- Création et suivi des prospects.
- Attribution des prospects par l'admin.
- Confirmation des ventes réservée à l'admin.
- Tableau de bord, pipeline, export CSV et journal d'activité.
- Estimation des commissions à 10 %, 15 % et 20 % selon les ventes gagnées.

Le barème de commission est une règle de démonstration. Il doit correspondre au contrat réellement signé, préciser la période de calcul et la base HT/TTC, et être validé avant tout paiement.

## 1. Prérequis

- Node.js 20 ou plus récent
- Un compte Supabase
- Un compte Cloudflare pour le déploiement
- Git (recommandé)

## 2. Créer le backend Supabase

1. Crée un projet sur https://supabase.com (plan Free pour une bêta limitée).
2. Ouvre **SQL Editor**.
3. Copie-colle tout le contenu de `supabase/schema.sql`, puis exécute-le.
4. Dans **Authentication > Providers**, garde Email activé.
5. Désactive les inscriptions publiques si le réglage est disponible dans ton projet.
6. Dans **Authentication > Users**, crée ton compte admin avec ton adresse email et un mot de passe robuste.
7. Dans SQL Editor, exécute en remplaçant l'adresse :
   ```sql
   update public.profiles
   set role = 'admin', full_name = 'Ton nom'
   where email = 'TON_EMAIL';
   ```
8. Invite chaque apporteur depuis **Authentication > Users > Invite user**. Le déclencheur SQL crée son profil avec le rôle `rep` automatiquement.
9. Vérifie que chaque profil apparaît dans `public.profiles`. N'accorde jamais le rôle `admin` à un apporteur.

### Clés Supabase

Dans **Project Settings > API**, récupère :
- Project URL
- anon/public key

Ne mets JAMAIS la `service_role` key dans le frontend. Elle contourne les règles RLS.

## 3. Lancer en local

```bash
npm install
cp .env.example .env
```

Remplis `.env` :
```env
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=ta_cle_anon
```

Puis :
```bash
npm run dev
```

Ouvre l'URL locale indiquée par Vite.

Pour vérifier la compilation :
```bash
npm run build
npm run preview
```

## 4. Déploiement gratuit de test

Cloudflare Pages propose un niveau gratuit avec limites d'utilisation. Connecte le dépôt Git, choisis le preset **Vite**, la commande `npm run build` et le répertoire `dist`. Ajoute les deux variables d'environnement Supabase dans les paramètres du projet Cloudflare Pages.

Documentation : https://developers.cloudflare.com/pages/

Le domaine `*.pages.dev` est fourni. Un nom de domaine personnalisé est généralement payant.

Attention : les offres gratuites peuvent changer, être limitées et ne fournissent pas toutes les garanties d'un hébergement professionnel avec SLA et sauvegardes.

## 5. Parcours de test bêta

1. Connecte-toi avec le compte admin.
2. Invite deux adresses email de test depuis Supabase.
3. Connecte-toi dans une fenêtre privée avec le compte du commercial A.
4. Ajoute un prospect.
5. Connecte-toi avec le commercial B : il ne doit pas voir le prospect de A.
6. Connecte-toi en admin : tu dois voir les deux prospects.
7. Attribue un prospect à un autre commercial.
8. Vérifie que le commercial initial ne le voit plus.
9. Fais passer le prospect à `Transmis au dirigeant`.
10. En admin, marque-le `Gagné` et vérifie l'estimation de commission.

## 6. Vérifications obligatoires avant données réelles

- Tester les politiques RLS avec au moins deux comptes représentants et un compte admin.
- Vérifier qu'un représentant ne peut pas lire ou modifier les prospects d'un autre en appelant directement l'API.
- Tester l'accès aux profils, journaux et exports.
- Vérifier les règles d'attribution, d'édition et de clôture des ventes. Les changements de statut et l'attribution passent par des fonctions SQL dédiées ; les représentants ne disposent pas d'un droit UPDATE direct sur la table des prospects.
- Mettre en place des sauvegardes/export réguliers : le plan Supabase Free n'inclut pas les sauvegardes automatiques.
- Configurer un SMTP transactionnel avant d'inviter une équipe plus large.
- Ajouter politique de confidentialité, base légale, durée de conservation et procédure d'effacement RGPD.
- Ne stocker que les informations professionnelles nécessaires. Respecter les règles applicables à la prospection et aux oppositions.
- Ne jamais saisir de mots de passe, données bancaires ou données sensibles dans les notes CRM.

## 7. Limites connues de cette bêta

- Les comptes sont créés depuis le tableau de bord Supabase, pas depuis une interface d'invitation intégrée.
- Les commissions sont des estimations et ne constituent pas une comptabilité de paie.
- Les seuils de commission sont calculés sur le nombre total de ventes gagnées du commercial dans la version actuelle ; aucun reset mensuel n'est appliqué.
- Pas de synchronisation email, téléphonie, WhatsApp ou calendrier.
- Pas de rappels automatiques ni de tâches planifiées.
- Pas de facturation ni de paiement des commissions.
- Pas de gestion multi-entreprises / multi-tenant.
- Le journal d'activité initial est minimal.
- Le code doit être revu et testé avant usage réel.

## Stack

- React + TypeScript + Vite
- Supabase Auth + PostgreSQL + Row Level Security
- Cloudflare Pages pour l'hébergement de test

## Coût

Le code est fourni sans licence payante ajoutée. Supabase propose un plan gratuit avec quotas, et Cloudflare Pages/Workers dispose aussi de quotas gratuits. Les projets gratuits peuvent être mis en pause ou limités. Le plan Vercel Hobby, contrairement à une idée répandue, est réservé à un usage personnel/non commercial ; ce projet ne s'appuie donc pas dessus.

Sources :
- https://supabase.com/pricing
- https://developers.cloudflare.com/pages/
- https://developers.cloudflare.com/workers/platform/limits/
- https://vercel.com/legal/terms


## Mise à jour UI et suppression des prospects (version 2)

Cette version ajoute une interface mobile dédiée pour les fiches prospects, des notifications qui se ferment automatiquement, une icône SVG de marque et la suppression sécurisée des prospects par l'administrateur uniquement.

### Mise à jour d'un projet Supabase déjà configuré

1. Ouvre Supabase > SQL Editor.
2. Copie-colle le contenu de `supabase/migrations/20261205_admin_delete_lead.sql`.
3. Exécute la requête. Elle ajoute la fonction RPC `delete_lead`, qui vérifie le rôle administrateur côté serveur.
4. Ne donne jamais de droits `DELETE` directs sur la table `leads` aux comptes apporteurs.

### Personnaliser l'icône

- Icône affichée dans l'onglet du navigateur : remplace `public/favicon.svg` par ton propre SVG en conservant ce chemin, ou modifie le lien `rel="icon"` dans `index.html`.
- Icône affichée dans l'application : dans `src/App.tsx`, cherche `BriefcaseBusiness` dans l'import `lucide-react` et dans les éléments `brand-mark`. Tu peux le remplacer par une autre icône Lucide, par exemple `Building2`, `Network`, `Layers3` ou `ChartNoAxesCombined`.
- Pour modifier la couleur de l'icône et son fond, cherche `.brand-mark` dans `src/style.css`.

Après chaque modification : commit/push sur GitHub, puis Cloudflare Pages reconstruira le site automatiquement si le déploiement Git est activé.
