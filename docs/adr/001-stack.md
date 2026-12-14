# ADR-001 : Stack technique du projet (décision rétrospective)

- **Statut** : accepté
- **Date** : 2026-12-14

> Décision rétrospective : elle consigne la stack déjà en production. Les dates et alternatives étudiées à l'origine ne sont pas connues (à confirmer).

## Contexte
Le projet est un tableau de bord KPI Jira (sprints, worklogs, épics, support, performance, point hebdo), alimenté par Jira, Monday et Brevo, avec mises à jour en temps réel et données personnelles à protéger. Il est déjà en production. Cette décision fixe la stack de référence pour les prochaines évolutions.

## Options envisagées
Les options écartées à l'origine ne sont pas documentées (à confirmer). Seule la stack retenue est décrite ici.

| Option | Pour | Contre |
|--------|------|--------|
| Stack retenue (voir Décision) | Un seul langage (TypeScript) sur tout le projet ; écosystème large ; tests et CI en place. | Cache et limites de débit en mémoire, donc pas de partage entre instances. |

## Décision
- **Dépôt** : monorepo yarn 1 (`packageManager` yarn 1.22.22) avec `backend/`, `frontend/` et `e2e/`. Un `yarn.lock` par paquet ; scripts racine (`install:all`, `lint`, `test`, `dev`). Pas de workspaces ni d'outil de graphe.
- **Backend** : Node 20 (`engines` >= 20.19.0), Express, Socket.io, TypeScript, MongoDB via Mongoose. Architecture DDD : `domain/` (règles pures), `application/`, `infrastructure/` (clients Jira, Monday, Brevo, email, Microsoft, cache, chiffrement, `Container.ts`), `routes/`.
- **Redis** : déclaré dans les fichiers Docker Compose (`REDIS_URL`). Le code backend n'utilise aujourd'hui qu'un cache en mémoire (à confirmer).
- **Frontend** : React 18, Vite, TailwindCSS, Recharts, Zustand. Logique de calcul dans `src/domain/`.
- **Tests** : Jest et supertest (backend), Vitest (frontend), Playwright (`e2e/`). Seuil de couverture back-end : 80 % lignes, 70 % branches, 80 % fonctions.
- **Qualité locale** : ESLint, typecheck, hook husky `pre-commit` (lint, typecheck, tests).
- **Conteneurs** : Docker, un `Dockerfile` par application, plusieurs `docker-compose*.yml` (local, prod, préprod, variantes de déploiement).
- **CI/CD** : GitHub Actions.
  - `ci.yml` : lint, tests, build et build Docker sur push et PR vers `main` et `develop`.
  - `cd.yml` : images sur `ghcr.io`, déploiement par SSH ou webhook Portainer.
  - `e2e-preprod.yml` : non-régression Playwright après déploiement en préprod.
- **Environnements** : `develop` déployée en préprod (`jira-kpi-preprod.imagiro.fr`) à chaque push ; `main` en production ; flux `develop` → `main`, sans branche `release`. Revue humaine obligatoire avant merge.

## Conséquences
- Toute nouvelle logique métier va dans `domain/` avec son test ; toute nouvelle route a son test supertest.
- Pas de nouvelle dépendance sans justification dans la PR.
- Un passage à plusieurs instances du backend demanderait un cache et des limites de débit partagés (Redis par exemple) : nouvelle décision à prendre alors.
- Reports : `SPECS.md` (§ 2, 3.1, 3.5) ; `DATA-MODEL.md` (section « Cache et clés temporaires »).
