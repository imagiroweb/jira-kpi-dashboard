# Jira KPI Dashboard

Tableau de bord KPI Jira (sprints, worklogs, épics, support, performance des équipes, point hebdo) enrichi par l'IA. Monorepo yarn 1 : `backend/` (Node 20, Express, Socket.io, MongoDB, Redis, TypeScript) et `frontend/` (React 18, Vite, TailwindCSS, Recharts, Zustand).

## Commandes

Depuis la racine :

```bash
yarn install:all          # installe racine + backend + frontend
yarn lint                 # ESLint backend + frontend
yarn --cwd frontend typecheck
yarn test                 # Jest (backend) + Vitest (frontend) + récapitulatif
yarn test:backend         # ou: yarn --cwd backend test:routes
yarn test:frontend
yarn --cwd e2e test      # E2E Playwright (E2E_BASE_URL, défaut http://localhost:3000)
yarn dev                  # backend + frontend en parallèle
```

Le hook husky `pre-commit` lance lint, typecheck et tests : ils doivent passer avant chaque commit. La CI (`.github/workflows/ci.yml`) refait lint, tests, build et build Docker sur chaque PR vers `main` ou `develop`.

## Architecture backend (DDD)

- `src/domain/` : entités, value objects et règles métier pures (pas d'I/O). Chaque fichier a son `.test.ts` voisin.
- `src/application/` : services applicatifs, use cases, DTO.
- `src/infrastructure/` : clients externes (Jira, Monday, Brevo, email), cache, conteneur d'injection (`Container.ts`).
- `src/routes/` : routes Express, toutes testées avec supertest (voir `backend/docs/testing-routes.md`).

Frontend : la logique de calcul vit dans `frontend/src/domain/`, les composants dans `src/components/`, l'état global dans `src/store/useStore.ts`, les appels API dans `src/services/`.

## Conventions

- Code, commentaires et documentation en français.
- Toute nouvelle logique métier va dans `domain/` avec ses tests ; toute nouvelle route a son test de route.
- Ne jamais committer de secrets (`.env`, `env.prod.template` sont ignorés).
- Une branche par tâche (`claude/<sujet>` pour Claude), PR vers `develop` (déployée en préprod sur `jira-kpi-preprod.imagiro.fr`), puis `develop` → `main` pour la prod. Revue humaine obligatoire avant tout merge.

## Profil SDLC

Section lue par les rôles du plugin `8aria-nexus` : ils n'ont **aucune** connaissance du projet en dehors d'elle et de la documentation ci-dessus (`docs/`). Les rôles la citent sous la forme « Profil SDLC § <rubrique> ». Garder les rubriques et leurs titres ; remplir chaque valeur ou écrire « sans objet ».

### Branches

- Branche d'intégration : `develop` (déployée en préprod sur `jira-kpi-preprod.imagiro.fr`)
- Flux : `develop` → `main` (prod), pas de branche `release`
- Préfixes : `feature/`, `fix/`, `fix/securite-`, `chore/`, `chore/deps-`, `docs/` ; `claude/<sujet>` pour les sessions Claude

### Commandes

`<base>` désigne la référence de comparaison (`origin/develop` en général, `HEAD` pour un pre-commit). Pas d'outil de monorepo : on lance les paquets touchés (`backend`, `frontend`, `e2e`).

| Usage | Commande |
|-------|----------|
| installer | `yarn install:all` |
| contrôles statiques (affecté) | `yarn --cwd backend lint && yarn --cwd backend tsc --noEmit` ; `yarn --cwd frontend lint && yarn --cwd frontend typecheck` ; `yarn --cwd e2e typecheck` |
| tests + couverture (affecté) | `yarn --cwd backend test:coverage` ; `yarn --cwd frontend test --coverage` |
| contrôles complets (affecté) | contrôles statiques puis tests + couverture des paquets touchés, puis `yarn --cwd <paquet> build` |
| E2E | `yarn --cwd e2e test` (Playwright, `E2E_BASE_URL`, défaut `http://localhost:3000`) ; `yarn --cwd e2e test:smoke` pour les cas `@smoke` |
| non-régression (TNR) | `.github/workflows/e2e-preprod.yml` : Playwright contre la préprod après chaque push sur `develop` ; en local `yarn test && yarn --cwd e2e test` |
| paquets affectés | `git diff --name-only <base>...HEAD` (préfixes `backend/`, `frontend/`, `e2e/`) |
| audit des dépendances | `yarn --cwd backend audit --groups dependencies --level <critical\|high> --json` ; idem `--cwd frontend` |

### Couverture

- Seuil : 80 % des lignes, 70 % des branches et 80 % des fonctions sur le back-end (`coverageThreshold` de `backend/jest.config.js`) ; front-end mesuré sans seuil.
- Synthèse lue par le testeur : sortie texte de `yarn --cwd backend test:coverage` ; `frontend/coverage/coverage-summary.json`.
- Bloquant en CI : non (la CI lance `yarn test` sans couverture ; le seuil back-end ne bloque que `test:coverage`).

### Architecture

Règles que `developpeur`, `review-archi` et `reviewer` font respecter :

- Back-end DDD : `src/domain/` = entités, value objects et règles métier pures, sans I/O, chacun avec son `.test.ts` voisin ; `src/application/` = services, use cases, DTO ; `src/infrastructure/` = clients externes (Jira, Monday, Brevo, Microsoft, email), cache, crypto, conteneur d'injection `Container.ts` ; `src/routes/` = routes Express.
- Le domaine n'importe ni l'application, ni l'infrastructure, ni Express ; les dépendances passent par `Container.ts`.
- Toute nouvelle route a son test supertest (`backend/docs/testing-routes.md`) ; toute nouvelle logique métier va dans `domain/` avec ses tests.
- Front-end : calcul dans `frontend/src/domain/`, composants dans `src/components/`, état global dans `src/store/useStore.ts` (Zustand), appels API dans `src/services/`.
- Code, commentaires et documentation en français ; après un changement fonctionnel, la page concernée de `docs/` est mise à jour dans la même PR.

### Invariants critiques

Règles dont la violation est toujours **bloquante** ; `qa` en tire des cas de test, `securite` et `review-archi` les vérifient à chaque incrément :

- Contrôle d'accès côté API : chaque route protégée passe par `authMiddleware` (compte actif et version de session revérifiés en base) puis `requirePage` pour la page concernée ; l'interface n'est jamais la seule garde.
- Administration (utilisateurs, rôles, organisation, rétention, réglages WIP) réservée au super admin ; le rôle `super_admin` n'est jamais attribué automatiquement.
- Révocation des sessions à chaque changement de rôle, désactivation, reset de mot de passe ou anonymisation.
- Champs chiffrés (`infrastructure/crypto`) : jamais lus ni écrits en clair hors du keyring ; aucune clé ni jeton (Jira, Monday, Brevo, Microsoft, JWT) dans le code, les logs ou le bundle front.
- RGPD : export et anonymisation complets, durées de rétention respectées.

### Rôles utilisateurs

- **Super admin** : toutes les pages ; gère les utilisateurs, rôles, organisation, rétention et réglages WIP ; accès global performance.
- **Rôles semés** (tous voient `dashboard` et `performance`) : Utilisateur (rien de plus), Dev (support, pointHebdo, wip), PO (users, epics, pointHebdo, wip), Product (produit, pointHebdo), Marketing (marketing).
- **Rôles personnalisés** : pages cochées par le super admin ; `performanceGlobalAccess` donne la portée « CTO » sur la performance.
- **Sans rôle** : `dashboard` et `performance` seulement.
- Détail : `docs/utilisateurs-roles-authentification.md`.

### Interface et design system

- Design system : aucun formalisé ; TailwindCSS (`frontend/tailwind.config.js`) et composants de `frontend/src/components/`.
- Règles : réutiliser les composants existants et les classes Tailwind du thème ; graphiques avec Recharts ; pas de couleurs en dur quand une classe du thème existe.
- Paquet de tokens : sans objet.

### Routage des revues

Revues lancées par l'orchestrateur après un testeur vert, selon les chemins touchés par le diff :

| Revue | Quand |
|-------|-------|
| `review-conformite` | toujours |
| `review-qualite` | code applicatif touché (`backend/src/**`, `frontend/src/**`) et diff > ~30 lignes hors tests |
| `review-archi` | `backend/src/domain/**`, `backend/src/infrastructure/**`, `backend/src/application/**`, `Container.ts`, `package.json` et `yarn.lock`, `Dockerfile`, `docker-compose*.yml`, `.github/workflows/**`, configs de build (`tsconfig*`, `vite.config.ts`, `jest.config.js`) |
| `review-ui` | `frontend/src/components/**`, `frontend/src/**/*.tsx`, `frontend/tailwind.config.js`, `frontend/src/index.css` |
| `securite` | incrément sensible (rubrique suivante) |

### Zones sensibles

Un incrément qui touche l'une d'elles déclenche toujours la revue `securite` :

- `backend/src/middleware/**` (auth, `requirePage`, origine, limitation de débit), `backend/src/routes/authRoutes.ts`, `backend/src/routes/organizationRoutes.ts`.
- `backend/src/config/**` (JWT, cookie de session, URI Mongo, chiffrement), `backend/src/infrastructure/crypto/**`, scripts `backend/src/scripts/admin/**`.
- Toute nouvelle route, tout nouveau client externe dans `infrastructure/`, le WebSocket (`backend/src/websocket/**`).
- Données personnelles (utilisateurs, worklogs, performance, coûts horaires), export ou anonymisation RGPD, rétention.
- Dépendance ajoutée ou montée de version majeure ; `Dockerfile`, `docker-compose*.yml`, workflows CI/CD.

### Sécurité (spécifique au projet)

Points que `securite` ajoute à sa grille générique :

- Connexion Microsoft : tenant en liste blanche et domaine d'email autorisé ; réponse identique au « mot de passe oublié » que l'email existe ou non ; liens à usage unique (1 h reset, 72 h invitation).
- Cookies de session (`sessionCookie.ts`) : `HttpOnly`, `Secure`, `SameSite` ; contrôle d'origine (`originCheck`) et limitation de débit sur l'authentification.
- Requêtes JQL construites via `infrastructure/jira/jql.ts`, jamais par concaténation d'une entrée utilisateur ; filtres MongoDB sans opérateur venu du client.
- Socket.io : authentification à la connexion et droits de page appliqués aux événements.
- Aucun secret dans `env.prod.template`, les fichiers `docker-compose*` ou le bundle front.

### Aikido

- Nom du dépôt pour `aikido_scan_paths` : `jira-kpi-dashboard`.

## Workflow agentique

La chaîne de travail est **Documentation → Analyse → Plan de tests → Dev → Review → Non-régression** :

1. **documentaliste** (`.claude/agents/documentaliste.md`) maintient la documentation fonctionnelle dans `docs/` à partir du code.
2. **analyste-metier** (`.claude/agents/analyste-metier.md`) cadre un besoin avec l'utilisateur en lisant **uniquement** `docs/`, puis rédige une spec (user stories + critères d'acceptation) dans une issue GitHub.
3. **qa** (`.claude/agents/qa.md`) écrit le plan de tests et les cas d'usage de la spec dans `docs/qa/plans/`.
4. La session principale (Dev) implémente la spec validée avec les tests du plan et ouvre une PR.
5. **reviewer** (`.claude/agents/reviewer.md`) relit la PR contre la spec et le plan de tests avant la revue humaine.
6. Après le déploiement en préprod (push sur `develop`), `.github/workflows/e2e-preprod.yml` lance la non-régression Playwright (`e2e/`). En cas d'échec, une issue `non-regression` est ouverte et l'agent **qa** l'analyse.

Après chaque changement fonctionnel, mettre à jour la page concernée de `docs/` dans la même PR (ou déléguer au documentaliste).

### Avec Cursor

Cursor charge ce fichier via `.cursor/rules/projet.mdc`. Les rôles s'appellent dans le chat avec `@analyste-metier`, `@documentaliste`, `@qa` et `@reviewer` ; le modèle conseillé est indiqué dans chaque règle. Les fichiers `.claude/agents/*.md` restent la source unique des rôles.
