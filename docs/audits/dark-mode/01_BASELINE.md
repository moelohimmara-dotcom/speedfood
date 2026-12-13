# État de référence (avant correction)

- Base : `origin/master` `7c689b05` (production du site : version `fac3ed40`). Repère de restauration : tag local `avant-audit-sombre`.
- Branche : `fix/dark-mode-comprehensive-audit`. La PR 145 (heure de Conakry), non fusionnée, n'en fait pas partie.
- Base de données : projet Supabase d'essai, jamais la production.

| Contrôle | Résultat avant correction |
|---|---|
| Types | OK |
| Tests web | OK |
| Tests API | 998 réussis, 0 échec |
| Tests mobile | 1331 réussis, 1 échec |
| Lint web | 0 erreur, 35 avertissements |
| `npm audit --omit=dev` | 19 vulnérabilités (1 critique, 7 élevées, 11 modérées) |

L'échec mobile venait d'un correctif antérieur (PR 141) : le faux accès aux données du test n'avait pas `lireHorairesRestaurant`. Le code réel l'avait ; les utilisateurs n'étaient pas touchés.
