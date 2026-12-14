# Jira KPI Dashboard

Tableau de bord KPI Jira (sprints, worklogs, épics, support, performance des équipes, point hebdo) enrichi par l'IA. Monorepo yarn 1 : `backend/` (Node 20, Express, Socket.io, MongoDB, Redis, TypeScript) et `frontend/` (React 18, Vite, TailwindCSS, Recharts, Zustand).

## Documentation de référence

- `SPECS.md` : vision, principes d'architecture, parcours et règles métier.
- `DATA-MODEL.md` : modèle de données.
- `docs/PLAN-ACTION.md` : milestones et backlog des user stories (issues GitHub `[US-xxx]`).
- `docs/adr/` : décisions techniques (une décision = un ADR, reporté dans `SPECS.md` et `DATA-MODEL.md`).
- `docs/` : documentation fonctionnelle par domaine (index : `docs/README.md`).
- `docs/qa/` : plans de tests (`docs/qa/plans/`) et leur suivi.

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
- Après chaque changement fonctionnel, mettre à jour la page concernée de `docs/` dans la même PR (rôle `documentaliste`).

## Profil SDLC

Section lue par les rôles du plugin `8aria-nexus` : ils n'ont **aucune** connaissance du projet en dehors d'elle et de la documentation ci-dessus. Les rôles la citent sous la forme « Profil SDLC § <rubrique> ».

### Branches

- Branche d'intégration : `develop` (déployée en préprod à chaque push)
- Flux : `develop` → `main` (production), sans branche `release`
- Préfixes : `claude/` (sessions Claude), `feature/`, `fix/`, `fix/securite-`, `chore/`, `chore/deps-`, `docs/`

### Commandes

`<base>` désigne la référence de comparaison (`origin/develop` en général, `HEAD` pour un pre-commit). Monorepo yarn 1 sans outil de graphe : les contrôles portent sur `backend/` et `frontend/` entiers, la commande « paquets affectés » dit lesquels sont touchés.

| Usage | Commande |
|-------|----------|
| installer | `yarn install:all` (+ `yarn --cwd e2e install --frozen-lockfile` pour les E2E) |
| contrôles statiques (affecté) | `yarn lint && yarn --cwd frontend typecheck && yarn --cwd backend build` |
| tests + couverture (affecté) | `yarn --cwd backend test:coverage --coverageReporters=json-summary --coverageReporters=text` (si `backend/` touché) ; `yarn --cwd frontend test --coverage` (si `frontend/` touché) |
| contrôles complets (affecté) | `yarn lint && yarn --cwd frontend typecheck && yarn test` |
| E2E | `yarn --cwd e2e test` (cible `E2E_BASE_URL`, défaut `http://localhost:3000`) |
| non-régression (TNR) | `yarn test` en local ; en préprod, `.github/workflows/e2e-preprod.yml` après chaque push sur `develop` (un échec ouvre une issue `non-regression`) |
| paquets affectés | `git diff --name-only <base>...HEAD \| cut -d/ -f1 \| sort -u` |
| audit des dépendances | `yarn --cwd backend audit --groups dependencies` ; `yarn --cwd frontend audit --groups dependencies` |

### Couverture

- Seuil : 80 % des lignes, 70 % des branches et 80 % des fonctions sur le back-end (`backend/jest.config.js`) ; le front-end est mesuré sans seuil.
- Synthèse lue par le testeur : `backend/coverage/coverage-summary.json`, `frontend/coverage/coverage-summary.json`.
- Bloquant en CI : non (la CI lance `yarn test` sans couverture) ; le testeur vérifie le seuil back-end en local.

### Architecture

Règles que `developpeur`, `review-archi` et `reviewer` font respecter :

- Back-end DDD : `backend/src/domain/` ne contient que des règles pures sans I/O, chaque fichier avec son `.test.ts` voisin ; `application/` orchestre (services, use cases, DTO) ; `infrastructure/` porte les clients externes (Jira, Monday, Brevo, Microsoft, email), le cache et le conteneur d'injection (`Container.ts`) ; `routes/` reste fin et délègue.
- Toute nouvelle route a son test supertest (`backend/docs/testing-routes.md`) et passe par `authMiddleware` et `requirePage` sauf route publique justifiée.
- Front-end : la logique de calcul vit dans `frontend/src/domain/` (testée), les composants dans `src/components/`, l'état global dans `src/store/useStore.ts`, les appels API dans `src/services/` ; aucun appel HTTP depuis un composant.
- Les calculs de KPI se font dans `domain/` (back ou front), jamais dans les routes ni dans le JSX.
- Pas de nouvelle dépendance sans justification dans la PR ; versions verrouillées par `yarn.lock`.

### Invariants critiques

Règles dont la violation est toujours **bloquante** ; `qa` en tire des cas de test, `securite` et `review-archi` les vérifient à chaque incrément :

- Contrôle d'accès côté API : chaque route protégée revérifie en base le compte actif, la version de session et les droits de page du rôle (`requirePage`) ; l'interface ne fait jamais foi. Un test de route couvre le refus (401 sans session, 403 sans la page).
- Super admin jamais attribué automatiquement (ni par SSO, ni par invitation, ni par semis des rôles).
- Organisation : un compte n'agit que dans son organisation ; SSO Microsoft limité aux tenants et domaines autorisés d'une organisation active.
- Données personnelles : aucune dans les logs (`backend/src/utils/noPersonalDataInLogs.test.ts`) ; textes libres de performance, taux horaires et secrets d'intégration chiffrés en base ; les secrets ne sont jamais renvoyés par l'API ; export, anonymisation et rétention RGPD préservés.
- Performance : la portée de lecture suit `performanceScope` (manager / équipe / accès global) ; aucune donnée d'un collaborateur hors portée.
- Révocation des sessions lors d'un changement de rôle, d'une désactivation, d'un reset de mot de passe ou d'une anonymisation.

### Rôles utilisateurs

Voir `docs/utilisateurs-roles-authentification.md`. Les droits sont des pages visibles par rôle (dashboard, users, support, epics, marketing, produit, pointHebdo, gestionUtilisateurs, performance, performanceDashboard, couts, wip), plus l'indicateur `performanceGlobalAccess`.

- Sans rôle : dashboard et performance.
- Utilisateur : idem.
- Dev : + support, pointHebdo, wip.
- PO : + users, epics, pointHebdo, wip.
- Product : + produit, pointHebdo.
- Marketing : + marketing.
- Rôle personnalisé : pages cochées par un super admin.
- Super admin : toutes les pages, administration des comptes, rôles, rétention, intégrations et réglages WIP.

### Interface et design system

- Design system : pas de design system formalisé ; TailwindCSS (`frontend/tailwind.config.js`) et graphiques Recharts.
- Règles : réutiliser les composants existants de `frontend/src/components/` et les couleurs et espacements du thème Tailwind ; pas de couleur en dur hors thème ; textes en français ; contraste et navigation clavier respectés.
- Paquet de tokens : sans objet.

### Routage des revues

Revues lancées par l'orchestrateur après un testeur vert, selon les chemins touchés par le diff :

| Revue | Quand |
|-------|-------|
| `review-conformite` | toujours |
| `review-qualite` | code applicatif touché (`backend/src/**`, `frontend/src/**`) et diff > ~30 lignes hors tests |
| `review-archi` | `backend/src/domain/**`, `backend/src/infrastructure/**`, `backend/src/middleware/**`, `backend/src/config/**`, manifestes de dépendances (`package.json`, `yarn.lock`), config de build (`tsconfig*.json`, `vite.config.ts`, `jest.config.js`, `Dockerfile`, `docker-compose*.yml`), `.github/workflows/**`, `docs/adr/**` |
| `review-ui` | `frontend/src/components/**`, `frontend/src/contexts/**`, `frontend/src/App.tsx`, `frontend/tailwind.config.js`, `frontend/src/index.css` |
| `securite` | incrément sensible (rubrique suivante) |

### Zones sensibles

Un incrément qui touche l'une d'elles déclenche toujours la revue `securite` :

- Authentification, sessions et droits : `backend/src/middleware/**`, `backend/src/application/services/AuthService.ts`, `backend/src/routes/authRoutes.ts`, `backend/src/infrastructure/microsoft/**`, rôles et pages (`requirePage`, `wipPageAccess`).
- Données personnelles et chiffrement : `personalDataService`, `retentionService`, `encryptionMigration`, `backend/src/infrastructure/crypto/**`, `backend/src/utils/logger.ts`.
- Secrets et intégrations : `backend/src/infrastructure/(jira|monday|brevo|email)/**`, paramètres d'intégration, `organizationRoutes`, `costRoutes` (taux horaires).
- Performance (évaluations, portée) : `backend/src/domain/performance/**`, `performanceRoutes`.
- Toute nouvelle route, toute dépendance ajoutée, tout fichier Docker, `docker-compose*`, workflow GitHub ou `env.prod.template`.

### Sécurité (spécifique au projet)

Points que `securite` ajoute à sa grille générique :

- Jetons Jira, Monday, Brevo et Microsoft : jamais côté client ni dans les logs (`sanitizeMicrosoftAccessToken`), jamais renvoyés par l'API.
- Limitation de débit conservée sur connexion, reset, SSO, invitations et API globale (`rateLimits.ts`) ; contrôle d'origine (`originCheck.ts`) sur les requêtes à état.
- Réponses identiques que l'email existe ou non (mot de passe oublié) ; liens d'invitation (72 h) et de reset (1 h) à usage unique.
- Socket.io : connexion authentifiée et diffusion limitée aux données autorisées pour l'utilisateur.
- Imports de fichiers (Excel) : taille et type contrôlés, aucune formule exécutée.

### Validation

- Validation des rapports finaux (✋ correctifs, fin d'US) : `artefact`.

### Aikido

- Nom du dépôt pour `aikido_scan_paths` : jira-kpi-dashboard.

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

Ce dépôt utilise le plugin **8aria-nexus** (activé dans `.claude/settings.json`) : `/8aria-nexus:orchestrateur <US-xxx>` pilote une US, un bug ou une tâche technique de bout en bout (analyste → ✋ spec → qa → developpeur ↔ testeur → revues → ✋ correctifs → PR brouillon → documentaliste) ; `/8aria-nexus:orchestrateur aikido` lance un triage de sécurité. Les rôles, leurs niveaux de modèle, les hooks (garde-fou de modèle, relevé des tokens dans `.claude/logs/usage.jsonl`) et les règles de frugalité sont ceux du plugin, qui fait foi : pas de surcharge locale dans `.claude/agents/`.

- Après le déploiement en préprod, un échec de `.github/workflows/e2e-preprod.yml` ouvre une issue `non-regression`, analysée par le rôle `qa`.
- Au démarrage de chaque session, le hook `.claude/hooks/issues-ouvertes.cjs` affiche les issues GitHub ouvertes, regroupées par label `etat:*` (silencieux sans `gh` authentifié).
- Une tâche par session : `/clear` entre deux US. La compaction automatique se déclenche à 70 % de la fenêtre (`CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` dans `.claude/settings.json`).

### Avec Cursor

Cursor ne lit pas les plugins Claude Code : `.cursor/agents`, `.cursor/rules`, `.cursor/hooks.json` et `.cursor/config/model-tiers.json` sont générés par le plugin. Depuis la racine, `node <plugin>/scripts/sync-cursor.cjs` (à relancer après chaque mise à jour du plugin ; `--check` pour vérifier). Cursor charge ce fichier via `.cursor/rules/projet.mdc` ; lancer les rôles en sous-agents pour que leur niveau de modèle s'applique.
