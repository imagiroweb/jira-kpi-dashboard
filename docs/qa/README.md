# Qualité et tests

Maintenu par le rôle `qa` du plugin 8aria-nexus. Chaque spec validée reçoit un plan de tests dans `docs/qa/plans/` (modèle : `plans/_modele.md`) avant son développement. Le rôle `testeur` exécute le plan à chaque incrément et, en fin de plan, publie le rapport sur l'issue de l'US, puis met à jour la colonne « Mise à jour ».

Les IDs de cas `CT-xxx` sont uniques dans tout le dépôt ; chaque test automatisé cite le sien dans son nom.

## Niveaux de tests

| Niveau | Outil | Où | Quand |
|---|---|---|---|
| Unitaire | Jest / Vitest | `backend/src/**/*.test.ts`, `frontend/src/**/*.test.ts(x)` | Chaque PR (CI) |
| Routes API | Jest + supertest | `backend/src/routes/*.test.ts` | Chaque PR (CI) |
| E2E / non-régression | Playwright | `e2e/tests/` | Après chaque déploiement préprod, chaque nuit, à la demande |

## Non-régression préprod

Workflow `.github/workflows/e2e-preprod.yml`, cible `https://jira-kpi-preprod.imagiro.fr`. Secrets GitHub requis pour les parcours connectés : `E2E_USER_EMAIL`, `E2E_USER_PASSWORD` (compte de test dédié à la préprod). Sans eux, seuls les tests publics tournent. Un échec ouvre une issue avec le label `non-regression`.

## Plans de tests

| Plan | Spec | Mise à jour |
|---|---|---|
| [`plans/produit-roadmap-filtre-fac.md`](plans/produit-roadmap-filtre-fac.md) | [#66](https://github.com/imagiroweb/jira-kpi-dashboard/issues/66) | 2026-10-15 |
| [`plans/suivi-wip.md`](plans/suivi-wip.md) | [#79](https://github.com/imagiroweb/jira-kpi-dashboard/issues/79) | 2026-10-23 |

## Tests E2E

| Fichier | Parcours | Smoke |
|---|---|---|
| `e2e/tests/smoke.spec.ts` | API santé, affichage de l'écran de connexion | oui |
| `e2e/tests/auth.spec.ts` | Connexion avec le compte de test, refus d'un mauvais mot de passe | connexion |
| `e2e/tests/wip.spec.ts` | Ouverture de la page « Suivi WIP » depuis le menu (ignoré si le compte de test n'a pas la page) | oui |
