# Rapport de reprise (version publique)

12 décembre 2026. Reprise du projet sur une machine réinstallée.

## Résultat
Le code est récupéré depuis GitHub, les dépendances s'installent depuis le verrou, le typecheck, le lint et les tests passent, et le site se construit et se lance.

## Stack
Monorepo npm : `apps/web` (Next.js sur Cloudflare Workers), `apps/api` (Hono), `apps/mobile` (Expo), `packages/shared`, `supabase/` (Postgres avec RLS), `mobile/` (ancien client Kotlin).

## Incident de déploiement du 12 décembre
La montée de Next.js vers 16.5.1 avec `@opennextjs/cloudflare` 1.20.6 a donné des erreurs 500 en production pendant moins d'une minute (`Unexpected loadManifest(/.next/server/preview-props.json) call!`). La version précédente a été rétablie. Le passage à `@opennextjs/cloudflare` 1.21.0 a corrigé le problème, après aperçu local et essai sans trafic.

**Leçon :** voir `CONTINUITE.md` §4.

## Non vérifié
Connexion, commande, consoles, notifications, essais Android natifs.

## Constats mineurs
- `/entrer` : l'accroche ne cite que Facebook, alors que Google est proposé en premier.
- `/entrer` : l'exemple de numéro de téléphone diffère de celui des réservations.

Le rapport complet est conservé hors du dépôt public.
