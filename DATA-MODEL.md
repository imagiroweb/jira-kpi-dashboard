# Jira KPI Dashboard — Modèle de données

> Tenu par l'agent `documentaliste`, cohérent avec `SPECS.md` et les ADR. Toute migration qui le modifie le met à jour.
>
> Source : schémas Mongoose de `backend/src/domain/**/entities/`, `backend/src/domain/settings/` et `backend/src/infrastructure/crypto/`. Base : MongoDB (Mongoose 9). Les noms de collection sont ceux de Mongoose par défaut (pluriel en minuscules), sauf `worklog_hours_daily` ; à confirmer en base.
> Les tickets, worklogs, épics, campagnes Brevo et items Monday ne sont pas stockés : ils sont lus à la demande depuis les services externes.

## Vue d'ensemble

```
Organization 1 ── n User n ── 1 Role
                    │ n ── 1 Team (Team.leadIds n ── n User)
                    ├── n UserActivityLog
                    └── n PerformanceReview n ── 1 PerformanceCycle
PerformanceReview ── (profil de poste) ── GeneralAssessmentReferentialProfile
Instantanés / réglages sans lien : DashboardSprintSnapshot, SupportSprintSnapshot,
WeeklySprintMeeting, WorklogHoursDaily, IntegrationSettings, WipSettings, EncryptionKey
```

| Entité | Rôle | Page fonctionnelle |
|--------|------|--------------------|
| User | Compte | `docs/utilisateurs-roles-authentification.md` |
| Role | Pages visibles | idem |
| Organization | SSO autorisé, rétention | idem, `docs/integrations-parametres.md` |
| UserActivityLog | Journal d'activité | idem |
| Team | Équipes et leads | `docs/equipes.md` |
| PerformanceCycle, PerformanceReview, GeneralAssessmentReferentialProfile | Performance | `docs/performance.md` |
| DashboardSprintSnapshot | Snapshots du dashboard | `docs/sprints-velocite.md` |
| SupportSprintSnapshot | Snapshots du support | `docs/support.md` |
| WorklogHoursDaily | Heures par projet et par jour | `docs/support-board-perf.md` |
| WeeklySprintMeeting | Point hebdo | `docs/point-hebdo-sprint.md` |
| IntegrationSettings | Jira, Monday, boards | `docs/integrations-parametres.md` |
| WipSettings | Réglages du Suivi WIP | `docs/wip.md` |
| EncryptionKey | Clés de chiffrement enveloppées | voir « Champs chiffrés » |

## Entités

Toutes les entités ont `createdAt` et `updatedAt` (option `timestamps`), sauf mention contraire. Colonne « Obl. » : oui si requis par le schéma.

### User
| Champ | Type | Obl. | Description / règle |
|-------|------|------|---------------------|
| email | chaîne chiffrée | oui | Normalisé (minuscules). Format validé sur la valeur en clair. |
| emailHash | chaîne | non | Empreinte HMAC de l'email : recherche exacte et unicité (index unique sparse). |
| password | chaîne | si `provider = local` | Hash bcrypt, jamais lu par défaut ; 12 caractères minimum. |
| firstName, lastName | chaîne | non | Nom. |
| provider | `local` / `microsoft` | non | Défaut `local`. |
| microsoftId | chaîne | non | Index unique sparse. |
| isActive | booléen | non | Défaut vrai. |
| role | `super_admin` | non | Seule valeur possible ; vide sinon. |
| roleId | réf. Role | non | Rôle personnalisé ou semé. |
| organizationId | réf. Organization | non | Index. |
| isPlatformAdmin | booléen | non | Défaut faux. Jamais attribué automatiquement. |
| teamId | réf. Team | non | Équipe actuelle. Index. |
| canManageTeamAssignment | booléen | non | Droit délégué à un lead. |
| hourlyRates | JSON chiffré | non | 0 à 3 taux `{ startDate, rate }` (validés dans `domain/user/hourlyRates`). |
| includedInCosts | booléen | non | Compte non SSO ajouté à la page Coûts. |
| lastLogin | date | non | |
| preferences.roadmapAdoria2026Filters | objet | non | `trimestre` (`all`, Q1 à Q4), `statut[]`, `team[]`. |
| passwordResetToken, passwordResetExpires | chaîne, date | non | Empreinte SHA-256 du jeton, expiration 1 h ; jamais lus par défaut. |
| tokenVersion | nombre | non | Incrémenté pour révoquer les sessions. Défaut 0. |
| deactivatedAt | date | non | Départ de la durée de conservation. |
| anonymizedAt | date | non | Compte anonymisé. |

### Role
| Champ | Type | Obl. | Description / règle |
|-------|------|------|---------------------|
| name | chaîne | oui | Unique. |
| pageVisibilities | objet de 12 booléens | non | Pages : dashboard, users, support, epics, marketing, produit, pointHebdo, gestionUtilisateurs, performance, performanceDashboard, couts, wip. Défauts faux : gestionUtilisateurs, performanceDashboard, couts. |
| performanceGlobalAccess | booléen | non | Portée globale performance. Défaut faux. |

### Organization
| Champ | Type | Obl. | Description / règle |
|-------|------|------|---------------------|
| name | chaîne | oui | |
| slug | chaîne | oui | Minuscules, chiffres, tirets. Unique. |
| isActive | booléen | non | Défaut vrai. |
| sso | liste `{ provider: microsoft, tenantId }` | non | `tenantId` au format GUID ; un tenant appartient à une seule organisation (index unique partiel). |
| allowedEmailDomains | liste de chaînes | non | Vide = pas de restriction de domaine. |
| allowLocalAccounts | booléen | non | Défaut faux. |
| retention.activityLogMonths | nombre 1 à 120 | non | Défaut 12. |
| retention.performanceReviewYears | nombre 1 à 50 | non | Défaut aucune purge. |
| retention.inactiveAccountMonths | nombre 1 à 120 | non | Défaut aucune purge. |

### UserActivityLog
| Champ | Type | Obl. | Description / règle |
|-------|------|------|---------------------|
| userId | réf. User | oui | Index composé `userId, timestamp` décroissant. |
| type | `login`, `page_view`, `error_500`, `password_reset_request`, `password_reset_complete` | oui | |
| timestamp | date | oui | Défaut maintenant. |
| meta | objet libre | non | `page`, `durationMs`, `path`, `count`, `emailSent` selon le type. |

### Team
| Champ | Type | Obl. | Description / règle |
|-------|------|------|---------------------|
| name | chaîne | oui | Unique. |
| leadIds | liste de réf. User | non | Index. Un lead voit les fiches de l'équipe. |

### PerformanceCycle
| Champ | Type | Obl. | Description / règle |
|-------|------|------|---------------------|
| label | chaîne | oui | Unique (ex. `S2-2026`). |
| startDate, endDate | date | oui | |
| status | `draft`, `active`, `closed` | non | Défaut `draft`. Un seul cycle actif (règle applicative, voir `docs/performance.md`). |

### PerformanceReview
Une fiche par couple collaborateur et cycle (index unique `user, cycle`). Autres index : `team, cycle` et `cycle, status`.

| Champ | Type | Obl. | Description / règle |
|-------|------|------|---------------------|
| user | réf. User | oui | Lien rompu à l'anonymisation (à confirmer dans le code ; voir `docs/utilisateurs-roles-authentification.md`). |
| cycle | réf. PerformanceCycle | oui | |
| team, teamNameSnapshot | réf. Team, chaîne | non | Équipe au moment du cycle. |
| objectives | liste | non | Chaque objectif : `id`, `title`, `description`, `weight` (0 à 1), `competencyAxes[]`, `krs[]`, `actions[]`, `selfAssessment`, `managerAssessment`. |
| objectives.krs | liste | non | `id`, `label`, `weight` (0 à 1), `progress` (0 à 100), `progressHistory[]` (valeur, note, lien de preuve, auteur, date). |
| objectives.actions | liste | non | `id`, `label`, `status` (`a_faire`, `en_cours`, `termine`), `dueDate`, auteurs, dates, `completedAt`. |
| objectives.*Assessment | objet | non | `status` (`non_atteint`, `partiellement_atteint`, `atteint`, `depasse`), `comment`, `coachingAction`. |
| qualitative | objet | non | `successes`, `challenges`, `growthAreas`, `overallReview`, chacun avec `self` et `manager`. |
| generalSelfAssessment, generalManagerAssessment | grille | non | 4 axes (technique, impact, collaboration, leadership), sous-critères `label`, `score` 1 à 5, `answer`. |
| generalAssessmentRoleProfile | `dev_back`, `dev_front`, `qa`, `dba` | non | Profil choisi par le manager. |
| status | `dossier_manquant`, `en_cours`, `complete` | non | Défaut `dossier_manquant`. |
| definedBy, createdBy, updatedBy | `{ id, name, role }` | createdBy oui | Rôle auteur : `collaborateur`, `lead`, `cto`. |
| anonymizedAt | date | non | Fiche anonymisée. |

### GeneralAssessmentReferentialProfile
| Champ | Type | Obl. | Description / règle |
|-------|------|------|---------------------|
| roleProfile | `dev_back`, `dev_front`, `qa`, `dba` | oui | Unique. |
| label | chaîne | oui | Libellé d'affichage. |
| axes | 4 listes de critères | non | Critère : `label` et `answers[]` (`text`, `points` 1 à 5). |
| updatedBy | `{ id, name }` | non | |

### DashboardSprintSnapshot
| Champ | Type | Obl. | Description / règle |
|-------|------|------|---------------------|
| sprintName | chaîne | oui | Index. |
| savedAt | date | oui | Index décroissant. |
| savedBy | `{ id, email, name }` | id, email oui | Index sur `savedBy.id`. Email en clair (voir « Données personnelles »). |
| dateRange | `{ from, to }` | oui | Chaînes. |
| projectsStats | liste | non | Par projet : points et tickets par statut, estimé, temps (heures), backlog. |
| totals | objet | non | Mêmes compteurs, tous projets. |
| notes | chaîne | non | |

### SupportSprintSnapshot
| Champ | Type | Obl. | Description / règle |
|-------|------|------|---------------------|
| sprintName | chaîne | oui | Index. |
| sprintId | chaîne | non | |
| savedAt, savedBy, dateRange, notes | idem dashboard | | Mêmes règles. |
| kpiData | objet | non | Compteurs et pondérations par statut, type, assigné, niveau, label, équipe ; backlog ; délais moyens ; pourcentages de résolution rapide ; pondération totale. |

### WorklogHoursDaily (collection `worklog_hours_daily`)
| Champ | Type | Obl. | Description / règle |
|-------|------|------|---------------------|
| projectKey | chaîne | oui | Majuscules. |
| date | chaîne `AAAA-MM-JJ` | oui | Fuseau des worklogs Jira. |
| hours | nombre | oui | Au moins 0. |

Index unique `projectKey, date` ; index `date`.

### WeeklySprintMeeting
| Champ | Type | Obl. | Description / règle |
|-------|------|------|---------------------|
| sprint | `{ name, number, goal, date }` | date oui | `date` au format `AAAA-MM-JJ`. Index sur `sprint.date`. |
| teams | liste | non | `id`, `name`, `role` (`dev`, `qa`), `boardId`, `metrics[]` (libellé, valeur, cible, source `jira` ou `manual`). |
| blockers | liste | non | Gravité (Faible, Moyen, Élevé, Critique), texte, besoin, responsable, résolu. |
| interactions | liste | non | De, vers, sujet, statut (À traiter, En cours, OK). |
| retro | objet | non | Listes `keep`, `stop`, `try`. |
| actions | liste | non | Texte, responsable, échéance, statut (À faire, En cours, Fait). |
| createdBy, updatedBy | `{ id, email, name }` | createdBy oui | Auteurs. |

Les lignes (blocages, interactions, actions) portent aussi `createdBy` et `updatedBy` `{ id, name }`. Index sur `createdAt` et `createdBy.id`.

### IntegrationSettings
Document unique, clé `default` (index unique sur `key`).

| Champ | Type | Obl. | Description / règle |
|-------|------|------|---------------------|
| key | chaîne | oui | `default`. |
| jiraUrl, jiraEmail | chaîne | non | |
| jiraApiToken | chaîne chiffrée | non | Jamais renvoyé : seulement « renseigné » et « vient de la base ». |
| mondayApiKey | chaîne chiffrée | non | Idem. |
| boardsConfigured | booléen | non | Une fois vrai, les listes ci-dessous remplacent les variables d'environnement. |
| dashboardBoardIds, qaBoardIds | liste de nombres | non | |

### WipSettings
Document unique, clé `default`.

| Champ | Type | Obl. | Description / règle |
|-------|------|------|---------------------|
| key | chaîne | oui | `default`. Unique. |
| startStatuses, endStatuses | listes de chaînes | non | Défauts dans `domain/wip/wipWeekly`. |
| defaultMaxPerDev | nombre | non | Défaut dans `domain/wip/wipSettings`. |
| teams | liste `{ team, devCount (>= 0), maxPerDev }` | non | `maxPerDev` vide = défaut. |
| updatedBy | chaîne | non | Id de l'utilisateur. |

### EncryptionKey
| Champ | Type | Obl. | Description / règle |
|-------|------|------|---------------------|
| keyId | chaîne | oui | Unique. |
| purpose | `data` / `index` | oui | Chiffrement des champs ou index aveugle (emailHash). |
| wrappedKey | chaîne | oui | Clé de données chiffrée par la clé maître (`DATA_ENCRYPTION_KEY`, hors base). |
| active | booléen | non | Défaut vrai. |

## Champs chiffrés

Chiffrement AES-256-GCM par champ, clé de données enveloppée par la clé maître (collection `EncryptionKey`). Scripts : `encryption:status`, `encryption:rotate-master-key`.

| Entité | Champs chiffrés |
|--------|-----------------|
| User | `email`, `hourlyRates` |
| IntegrationSettings | `jiraApiToken`, `mondayApiKey` |
| PerformanceReview | note et lien de preuve de chaque mise à jour de KR ; `comment` et `coachingAction` des évaluations d'objectif ; libellé des actions ; bilan qualitatif (`self`, `manager`) |

En clair dans PerformanceReview : titres et descriptions d'objectifs, libellés de KR, grilles générales, noms des auteurs.

## Données personnelles

| Donnée | Où | Traitement |
|--------|----|------------|
| Email, nom, prénom | User | Email chiffré. Anonymisation : email remplacé, compte désactivé, taux et préférences effacés. |
| Taux horaires | User | Chiffrés ; effacés à l'anonymisation ou au retrait de la liste des coûts. |
| Journal d'activité | UserActivityLog | Supprimé à l'anonymisation et au-delà de la rétention (12 mois par défaut). |
| Fiches de performance | PerformanceReview | Anonymisées (textes libres effacés, lien rompu) ; purge selon `retention.performanceReviewYears`. |
| Email et nom des auteurs | DashboardSprintSnapshot, SupportSprintSnapshot, WeeklySprintMeeting | Email en clair dans `savedBy` et `createdBy` ; nom remplacé par « Utilisateur supprimé » à l'anonymisation (voir `docs/utilisateurs-roles-authentification.md`). Traitement de l'email : à confirmer. |
| Textes libres du point hebdo | WeeklySprintMeeting | En clair, non modifiés à l'anonymisation. |
| Logs applicatifs | Fichiers | Aucune donnée personnelle (test `backend/src/utils/noPersonalDataInLogs.test.ts`). |

Export RGPD : par l'utilisateur ou par un super admin de la même organisation.

## Rétention

| Donnée | Durée | Mécanisme |
|--------|-------|-----------|
| Logs d'activité | 1 à 120 mois, défaut 12 | Purge quotidienne (première exécution 1 min après le démarrage, désactivable). |
| Fiches de performance | 1 à 50 ans après la fin du cycle, défaut aucune purge | Anonymisation. |
| Comptes désactivés | 1 à 120 mois après désactivation, défaut aucune purge | Anonymisation. |
| Snapshots, points hebdo, heures quotidiennes | Aucune purge repérée | À confirmer. |

Service : `backend/src/application/services/retentionService.ts`.

## Cache et clés temporaires

- Cache en mémoire du processus (`globalCache`, `CacheDecorator`) : perdu au redémarrage, non partagé entre instances, vidé à chaque synchronisation.
- Redis : déclaré dans les fichiers Docker Compose (`REDIS_URL`), mais aucun client Redis n'a été repéré dans le code backend. À confirmer.
- Clés notables du cache mémoire :

| Clé | Durée | Usage |
|-----|-------|-------|
| `support-kpi:active`, `support-kpi:range:{from}:{to}` | 30 min (`SUPPORT_KPI_CACHE_TTL_MINUTES`) | KPI support (nommage d'après `docs/support-board-perf.md`, à confirmer dans le code) |
| `support-build-ratio:{année}:{sprintFrom}:{sprintTo}` | 60 min | Ratio support / build |
| `claude-us-stats:{année}:{trimestre}` | 15 min | Indicateur US Claude |
| `epic-time-by-user:{clé épic}` | 15 min | Temps par personne d'un épic |
| `wip-jira-statuses` | 60 min | Statuts Jira du Suivi WIP |
| préfixe WIP + période, statuts, boards… | durée du service WIP | Résultat hebdomadaire du Suivi WIP |

- Limites de débit : en mémoire, par instance (`backend/src/middleware/rateLimits.ts`).
- Salles Socket.io : `project:{id}` et `meeting:{id}`.

## Invariants

- Unicité : `User.emailHash`, `User.microsoftId`, `Role.name`, `Team.name`, `PerformanceCycle.label`, `Organization.slug`, tenant SSO, `PerformanceReview(user, cycle)`, `WorklogHoursDaily(projectKey, date)`, `GeneralAssessmentReferentialProfile.roleProfile`, `EncryptionKey.keyId`, documents uniques `IntegrationSettings` et `WipSettings` (clé `default`).
- Un seul cycle de performance actif : règle applicative.
- Poids : objectifs et KR de 0 à 1, somme à 1 (tolérance 0,01) ; 4 objectifs maximum ; avancement de 0 à 100 (contrôlé par `domain/performance`).
- Rôle : `super_admin` est la seule valeur de `User.role` ; jamais attribué automatiquement.
- Sessions : `tokenVersion` incrémenté pour toute révocation.
- Cloisonnement par organisation : seul `User.organizationId` est posé ; les autres collections n'ont pas de champ d'organisation.
- Secrets d'intégration : jamais renvoyés par l'API.

## Historique des évolutions

| Date | Changement | ADR / US |
|------|------------|----------|
| 2026-12-14 | Création du document à partir des schémas existants (état de production, pas d'historique antérieur repris). | ADR-001 |
