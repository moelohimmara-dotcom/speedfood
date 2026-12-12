# Protocole de continuité

Complète `SAUVEGARDE-ET-RESTAURATION.md`, `RUNBOOK-EXPORT.md`, `PLAN-INCIDENT.md` et `SIGNATURE-CANDIDAT-EXPO.md`.

## 1. Ce qui doit survivre à la perte d'une machine
| Élément | Sauvegarde exigée |
|---|---|
| Code, migrations, documentation | pousser chaque branche de travail |
| Données et images | export régulier, copié sur un support externe chiffré |
| Secrets | gestionnaire de mots de passe |
| Clé de signature et mot de passe | deux supports distincts, ouverture vérifiée |
| Comptes des services | gestionnaire de mots de passe et codes de secours |

Aucun secret dans Git, dans un message, dans un nom de fichier ou en clair sur un disque.

## 2. Routine
**Début de session :** `git fetch --all --prune`, lire `PROJECT_STATE.md` puis `SESSION_HANDOFF.md`.
**Fin de session :** tests, mise à jour de ces deux fichiers, commits ciblés (jamais `git add -A`), push après accord.
**Chaque semaine :** vérifier que l'export planifié a réussi (`RUNBOOK-EXPORT.md`), puis `export:verifier`. Le script à planifier est `apps\web\scripts\export\lancer-export.cmd`.

## 3. Machine vierge (Windows)
1. Installer avec winget : `Git.Git`, `GitHub.cli`, `OpenJS.NodeJS.22`, `Microsoft.VCRedist.2015+.x64` (sans ce dernier, `workerd` ne démarre pas).
2. `gh auth login`, cloner le dépôt, `npm ci` à la racine.
3. Créer `apps/web/.env.local` à partir de `.env.example` et du gestionnaire de mots de passe.
4. `npm run typecheck`, `npm run test:unit`, `npm run test:api`, puis `npm test` dans `apps/mobile`.
5. Dans `apps/web` : `npm run build` et `npm run dev`. Sous PowerShell, utiliser `npx.cmd` si les scripts sont bloqués.

## 4. Avant tout déploiement
1. **Secrets hors du paquet.** OpenNext recopie `.env.local` dans le code du Worker. Pour construire la version de production, n'y laisser que les variables `NEXT_PUBLIC_*`, passer les autres par l'environnement du terminal, puis contrôler `.open-next`. `cf:deploy` reconstruit : la même précaution s'applique.
2. **Aperçu local.** Une construction réussie ne prouve pas que le Worker fonctionne : lancer l'aperçu et ouvrir de vraies pages. Un fichier `.dev.vars` temporaire n'est pas ignoré par Git : le supprimer aussitôt.
3. **Version sans trafic** (`opennextjs-cloudflare upload`), à essayer sur son adresse.
4. **Bascule** avec `wrangler versions deploy`, puis vérification. Retour arrière : `wrangler rollback`.

Déploiement seulement avec l'accord explicite de la propriétaire.
