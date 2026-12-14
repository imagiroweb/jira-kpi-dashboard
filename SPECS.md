# Jira KPI Dashboard — Spécifications

> Document de référence, tenu par l'agent `documentaliste`. Lu par `analyste-metier`, `qa` et `securite`. Toute décision technique y est reportée depuis son ADR.
>
> Projet en production. Ce document résume ; la page `docs/<domaine>.md` indiquée fait foi pour chaque domaine.

## 1. Vision

**Problème.** Les indicateurs d'équipe (sprints, temps passé, épics, support, performance) sont dispersés entre Jira, Monday et des fichiers Excel.

**Pour qui.** Les équipes de développement, QA, produit et marketing, leurs leads et le management d'une organisation (aujourd'hui Adoria, à confirmer comme seule organisation cliente).

**Valeur.** Un tableau de bord unique, alimenté par Jira (sprints, worklogs, épics, support), Monday (roadmap produit) et Brevo (marketing), avec suivi de la performance individuelle et point hebdomadaire collaboratif.

**Trajectoire.**
- État actuel : en production (`main`) et en préprod (`develop`).
- Évolutions futures : ajoutées en issues `[US-xxx]` (voir `docs/PLAN-ACTION.md`).
- L'enrichissement par IA est annoncé dans le README du projet mais n'est pas implémenté (voir `docs/integrations-parametres.md`).
- Le cloisonnement complet des données par organisation est prévu dans un lot dédié (commentaires du code) ; seul le rattachement des comptes à une organisation existe aujourd'hui.

## 2. Principes d'architecture

- Monorepo yarn 1 : `backend/` (Node 20, Express, Socket.io, MongoDB, TypeScript) et `frontend/` (React 18, Vite, TailwindCSS, Recharts, Zustand). Décision : `docs/adr/001-stack.md`.
- Backend en DDD :
  - `domain/` : règles pures, sans I/O, testées.
  - `application/` : services et use cases.
  - `infrastructure/` : clients Jira, Monday, Brevo, email, Microsoft, cache, chiffrement.
  - `routes/` : fines, protégées par `authMiddleware` et `requirePage`.
- Frontend : calculs dans `src/domain/`, composants dans `src/components/`, état dans `src/store/useStore.ts`, appels API dans `src/services/`.
- Sources externes : Jira Cloud, Monday.com, Brevo, SMTP, Microsoft Entra ID (SSO). Aucune n'est stockée en base, sauf des instantanés (snapshots) et l'agrégat d'heures quotidiennes.
- Données propres : MongoDB (voir `DATA-MODEL.md`).
- Cache : en mémoire, par instance. Redis est déclaré dans les fichiers Docker Compose mais le code backend n'en utilise pas (à confirmer).
- Temps réel : Socket.io, connexion authentifiée. Synchronisation planifiée (4 h par défaut). Voir `docs/temps-reel-planificateur.md`.
- Intégrations : paramétrables par un super admin, secrets chiffrés en base (voir `docs/integrations-parametres.md`).

## 3. Exigences transverses

### 3.1 Qualité et tests
- Back-end : Jest, un `.test.ts` voisin pour chaque fichier de `domain/`, un test supertest par route (`backend/docs/testing-routes.md`).
- Front-end : Vitest. E2E : Playwright (`e2e/`).
- Seuils de couverture back-end : 80 % des lignes, 70 % des branches, 80 % des fonctions (`backend/jest.config.js`). Front-end sans seuil.
- Le hook `pre-commit` lance lint, typecheck et tests. La CI lance lint, tests, build et build Docker sur chaque PR vers `main` ou `develop`. La couverture n'est pas bloquante en CI.
- Revue humaine obligatoire avant tout merge.

### 3.2 Documentation
- Documentation fonctionnelle par domaine dans `docs/` (index : `docs/README.md`), à jour dans la même PR que le changement.
- Plans de tests dans `docs/qa/plans/`. Décisions techniques dans `docs/adr/`.

### 3.3 Sécurité et données personnelles
Voir `docs/utilisateurs-roles-authentification.md`.
- Contrôle d'accès revérifié en base à chaque requête API (compte actif, version de session, page du rôle).
- Sessions révoquées sur changement de rôle, désactivation, reset de mot de passe, anonymisation.
- Chiffrement en base (AES-256-GCM) : email des comptes, taux horaires, jetons Jira et Monday, textes libres de performance (détail dans `DATA-MODEL.md`).
- Aucune donnée personnelle dans les logs. Secrets jamais renvoyés par l'API.
- RGPD : export, anonymisation, rétention configurable par organisation.
- Limitation de débit et contrôle d'origine sur les requêtes à état.
- SSO Microsoft limité aux tenants et domaines d'une organisation active.
- Super admin jamais attribué automatiquement.

### 3.4 Performance et disponibilité
- Caches mémoire (KPI support 30 min, ratio support / build 60 min, autres selon les services) et heures quotidiennes persistées. Voir `docs/support-board-perf.md`.
- Sondes de santé : `/api/health`, `/live`, `/ready` (publiques), `/detailed` (super admin).
- Planificateur et limites de débit en mémoire : pas de coordination entre plusieurs instances.
- Objectif de disponibilité chiffré : à confirmer.

### 3.5 CI/CD et environnements
- Branche `develop` : déployée en préprod (`jira-kpi-preprod.imagiro.fr`) à chaque push.
- Branche `main` : production. Flux `develop` → `main`, sans branche `release`.
- CI : `.github/workflows/ci.yml`. CD : `.github/workflows/cd.yml` (images Docker sur `ghcr.io`, déploiement par SSH ou webhook Portainer). Non-régression préprod : `.github/workflows/e2e-preprod.yml`.
- Procédure : `docs/DEPLOIEMENT.md`.

### 3.6 Interface et design system
- Pas de design system formalisé. TailwindCSS (`frontend/tailwind.config.js`) et graphiques Recharts.
- Règles : réutiliser les composants existants et le thème Tailwind, pas de couleur en dur hors thème, textes en français, contraste et navigation clavier respectés.
- Le menu n'affiche que les pages visibles pour le rôle ; seules les API sont protégées (pas de garde de page côté interface).

## 4. Rôles et droits

Les droits sont des pages visibles par rôle, relues à chaque appel API. Détail : `docs/utilisateurs-roles-authentification.md`.

| Rôle | Peut voir | Peut faire |
|------|-----------|------------|
| Sans rôle / Utilisateur | dashboard, performance | Consulter les KPI de sprint, sa propre fiche de performance, exporter ses données. |
| Dev | + support, pointHebdo, wip | Idem ; remplir le point hebdo ; consulter le Suivi WIP. |
| PO | + users, epics, pointHebdo, wip | Suivre épics et temps passé. |
| Product | + produit, pointHebdo | Piloter la roadmap Adoria, enregistrer ses filtres. |
| Marketing | + marketing | Consulter les statistiques Brevo. |
| Rôle personnalisé | pages cochées par un super admin | Selon les pages. Nouveau rôle : tout coché sauf gestionUtilisateurs, performanceDashboard, couts. |
| Lead (membre de `Team.leadIds`) | fiches de performance de son équipe | Définir objectifs et KR, évaluer, clôturer les fiches de son équipe. Rattacher à son équipe si délégation. |
| Accès global performance (`performanceGlobalAccess`) | toutes les fiches | Gérer équipes, cycles, référentiel, imports. |
| Rôle avec page `couts` | coûts horaires | Saisir les taux horaires, voir les coûts dans les épics. |
| Super admin | toutes les pages | Administrer comptes, rôles, rétention, intégrations, réglages WIP, logs d'activité ; anonymiser un compte. |
| Admin de plateforme (`isPlatformAdmin`) | organisations et SSO | Créé uniquement par script d'amorçage. Usage exact : à confirmer. |

Point à confirmer : aucune route ne modifie `performanceGlobalAccess` d'un rôle.

## 5. Parcours

| Parcours | Résumé | Page de référence |
|----------|--------|-------------------|
| Connexion et administration | Connexion locale ou Microsoft, mot de passe oublié, invitation, gestion des comptes et des rôles, logs, RGPD. | `docs/utilisateurs-roles-authentification.md` |
| Suivi de sprint | Choisir sprint actif ou période, lire cartes, burndown, résolus par jour, enregistrer un snapshot. | `docs/sprints-velocite.md` |
| Temps passé | Choisir projets et période, lire la charge par utilisateur. | `docs/worklogs-temps.md` |
| Suivi des épics | Lister, rechercher, ouvrir le détail, lire temps et coût par personne. | `docs/SUIVI_EPICS.md` |
| Support | Lire les KPI du board Support, enregistrer un snapshot. | `docs/support.md`, `docs/support-board-perf.md` |
| Produit et roadmap | Filtrer la roadmap Monday, encarts « Sans … », indicateur US Claude. | `docs/produit-roadmap-adoria.md` |
| Point hebdo | Document collaboratif Dev et QA, reconduit chaque semaine. | `docs/point-hebdo-sprint.md` |
| Performance | Objectifs, KR, auto-évaluation, évaluation manager, grille générale, actions, imports OKR. | `docs/performance.md` |
| Suivi WIP | WIP hebdomadaire par équipe, seuils, tickets terminés. | `docs/wip.md` |
| Équipes | Équipes, leads, rattachement, délégation. | `docs/equipes.md` |
| Coûts horaires | Taux datés et coût du temps passé. | `docs/couts-horaires.md` |
| Marketing | Campagnes, contacts, emails transactionnels Brevo (lecture seule). | `docs/marketing-brevo.md` |
| Intégrations et rétention | Jira, Monday, boards, rétention des données. | `docs/integrations-parametres.md` |
| Synchronisation | Planificateur, Socket.io, bouton Synchroniser. | `docs/temps-reel-planificateur.md` |

## 6. Règles métier

Les formules exactes sont dans les pages de référence. Points structurants :

- **Statut KPI d'un ticket** (sprints) : Résolu, QA, En cours, À faire, par catégorie Jira puis par nom du statut, dans cet ordre. Taux de complétion = arrondi(résolus / total x 100). Voir `docs/sprints-velocite.md`.
- **Convention de temps** : 1 jour = 8 h pour les conversions du dashboard (le suivi des épics utilise 7,5 h par jour pour le chiffrage de l'épic).
- **Support** : pondération par niveau (Faible 1-11, Moyen 12-15, Élevé 16-20, Très élevé >= 21) ; ratio support / build = heures support / (heures des projets configurés + release + support) x 100. Voir `docs/support.md`.
- **Performance** :
  - 4 objectifs maximum, somme des poids = 1 (tolérance 0,01).
  - Score de la fiche = somme(poids objectif x avancement objectif) / somme(poids objectif).
  - Une fiche par collaborateur et par cycle ; un seul cycle actif.
  - Voir `docs/performance.md`.
- **Coûts** : coût d'un jour = (secondes / 3600) x taux en vigueur ; 3 taux maximum par personne. Voir `docs/couts-horaires.md`.
- **WIP** : entrée au premier statut de départ, sortie au statut d'arrivée ; seuil d'équipe = devs x max par dev. Voir `docs/wip.md`.
- **Mot de passe** : 12 caractères minimum, majuscule, minuscule, chiffre, spécial. Invitation valable 72 h, reset 1 h, à usage unique.
- **Rétention** (par organisation) : logs d'activité 12 mois par défaut ; fiches de performance et comptes inactifs : pas de purge par défaut. Voir `docs/integrations-parametres.md`.

## 7. Périmètre

### 7.1 V1
Tout ce que décrivent les pages de `docs/` est en production. Le backlog historique n'a pas été repris en user stories.

### 7.2 Hors V1
- Enrichissement par IA (routes `/api/ai`, `/api/kpi`, `/api/excel` annoncées, non implémentées).
- Cloisonnement complet des données par organisation.
- Création de campagnes Brevo (lecture seule aujourd'hui).
- Suppression d'un rôle, modification de `performanceGlobalAccess` depuis l'interface.
- Cache partagé entre instances (Redis non utilisé par le code, à confirmer).
- Prochaines évolutions : issues `[US-xxx]`.
