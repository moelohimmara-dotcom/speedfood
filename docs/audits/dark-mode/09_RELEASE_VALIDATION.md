# Validation

| Élément | Valeur |
|---|---|
| Pages inventoriées / inspectées / non testées | 130 / 108 / 22 |
| Anomalies détectées / corrigées / ouvertes | 14 / 10 / 4 (P3) |
| P0, P1, P2 ouverts | 0 parmi les anomalies relevées |
| Construction | OK |
| Mode sombre web | corrigé sur le périmètre testé |
| Mode clair | mesures inchangées |
| Déploiement web | fait le 13/12/2026, version `b84653b8` |
| Publication mobile | non faite |

**Décision : NO-GO pour déclarer l'audit complet** (écrans mobiles, Firefox, WebKit, appareils réels et 22 pages non testés).
Le correctif web est en production, déployé sur accord. Contrôlé : 11 pages et 12 contrôles du thème, sans connexion à un compte.
Retour arrière : revenir à la version de site `fac3ed40`.

Mobile : audit partiel (`11_MOBILE.md`). Le mode sombre ne doit pas être ouvert au public en l'état.
