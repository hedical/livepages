# Sauvegarde des requêtes SQL Metabase — KPIs IA

> **Pourquoi ce fichier ?**
> Backup des 5 cards SQL natives créées dans la collection **KPI IA** (id `17`) sur l'instance `https://metabase.btp-force.cloud`. À utiliser si une card est supprimée, archivée par erreur, ou si la connexion entre n8n et Metabase casse.
>
> Toutes les requêtes ciblent la database **S+** (id `2`, PostgreSQL).

---

## Table des matières

1. [Cards créées](#cards-créées)
2. [Notes de schéma BTP S+](#notes-de-schéma-btp-s)
3. [Card 134 — Descriptif Sommaire (full)](#card-134--descriptif-sommaire-full)
4. [Card 135 — Autocontact](#card-135--autocontact)
5. [Card 136 — Population Cible (agrégée)](#card-136--population-cible-agrégée)
6. [Card 137 — Comparateur Indices](#card-137--comparateur-indices)
7. [Card 138 — Descriptif Sommaire LEAN](#card-138--descriptif-sommaire-lean)
8. [Requêtes diagnostiques](#requêtes-diagnostiques)
9. [Recréer une card via l'API Metabase](#recréer-une-card-via-lapi-metabase)

---

## Cards créées

| Card | Nom complet | Volume typique | Consommée par |
|---|---|---|---|
| **134** | KPIs IA - Descriptif Sommaire (SQL) | ~10 700 lignes, ~100 MB | `explorer-descriptifs.html` (HTML complet pour analyse similarité IA vs original) |
| **135** | KPIs IA - Autocontact (SQL) | ~70 000 lignes, ~12 MB | dashboards index + `autocontact.html` |
| **136** | KPIs IA - Population Cible (SQL) | ~47 lignes (1 / agence), <1 KB | dashboards (remplace l'ancien CSV statique `population_cible.csv`) |
| **137** | KPIs IA - Comparateur Indices (SQL) | ~214 lignes, <1 MB | dashboards index + `comparateur.html` |
| **138** | KPIs IA - Descriptif Sommaire LEAN (SQL) | ~10 700 lignes, ~5.5 MB | dashboards index + `descriptif.html` (sans le HTML brut, juste les comptes de mots et flag IA) |
| **139** | KPIs IA - Analyse Géotechnique (SQL) | ~24 lignes, <50 KB | dashboards index + `analyse-geotechnique.html` (brique qualité — pas de gain heures/€) |
| **158** | KPIs IA - Analyse Acoustique (SQL) | 0 ligne au lancement (module neuf) | dashboards index + `analyse-acoustique.html` (clone card 139, filtre `ILIKE '%acousti%'`) |
| **160** | KPIs IA - Analyse CCTP vs Référentiel (SQL) | 1 ligne / analyse, ~26 lignes au 02/10/2026, <10 KB | dashboards index + `analyse-cctp.html` (AIDeliverable `CCTP_VS_REFERENTIEL`, avis agrégés en SQL) |
| **161** | KPIs IA - CCTP : adoption dans les RICT (SQL) | 1 ligne / RICT diffusé depuis le 12/10/2026 + RICT en cours, ~1 400 lignes, ~3 s | `analyse-cctp.html` (adoption dans les RICT, déchet par mission) + page Adoption, via `shared/cctp-rict.js` |
| **n/a — Salesforce REST** | API XPL Funnel | ~5 000 marchés / ~250 leads, ~800 KB | dashboards index + `analyse-ao.html` (funnel IA AO — n'utilise PAS Metabase, voir section dédiée) |

> ⚠️ **134 vs 138** : 134 garde le HTML brut des descriptions (utile pour comparer texte source vs sortie IA), 138 strip le HTML et précalcule `descriptionWordCount` + `hasAi`. Pour les dashboards qui ne font que compter, prends **138** (20× plus léger).

---

## Notes de schéma BTP S+

> Comprises pendant le diagnostic — précieux pour debug futur.

### Tables centrales

| Table | Rôle | Colonnes clés |
|---|---|---|
| `Report` | Rapports émis (RICT, RFCT, FED, FDV, FRPB, RVRAT, RAH, FRA) | `id`, `reportType`, `subAffairId`, `name`, `diffusedAt`, `analyticalCenter`, `productionService`, `createdById` (FK User), `rictDetailId` |
| `SubAffair` | Tranche d'une affaire | `id`, `userId` (FK User), `subAffairDetailId` (FK SubAffairDetail) |
| `SubAffairDetail` | Détails métier d'une SubAffair (contrat, description) | `id`, `contractNumber`, `descriptionOfConcernedBuilding`, ~50 autres colonnes métier |
| `AIDeliverable` | Sortie d'un job IA | `id`, `type` (USER-DEFINED enum), `longResult` (jsonb), `aiProjectId` |
| `AIProject` | Projet IA (lié à une SubAffair) | `id`, `subAffairId`, `name` |
| `Contact` | Contacts liés à une affaire | `id`, `email`, `subAffairId`, `companyId`, `fromAI` (bool), `firstName`, `lastName`, `phone`, `role`, `position` |
| `User` | Comptes utilisateur BTP S+ | `id`, `email`, `firstname`, `lastname`, `isEnabled`, `position`, `matricule` |
| `AgencyToUser` | Table d'association User × Agence | `userId`, `agencyId`, `isMain` |
| `Agency` | Agences | `id`, `name`, `productionService`, `analyticalCenter`, `management`, `parentId` |

### Relations clés (FK explicites)

```
Report.subAffairId      → SubAffair.id
Report.createdById      → User.id
Report.diffusedById     → User.id

SubAffair.userId             → User.id
SubAffair.subAffairDetailId  → SubAffairDetail.id

AIDeliverable.aiProjectId → AIProject.id
AIProject.subAffairId     → SubAffair.id

Contact.subAffairId → SubAffair.id
Contact.companyId   → Company.id

AgencyToUser.userId   → User.id
AgencyToUser.agencyId → Agency.id
```

### Pièges à connaître

- **Pas de FK directe `AIDeliverable → Report`** : la jointure passe par `AIDeliverable.aiProjectId → AIProject.subAffairId = Report.subAffairId`. Comme une SubAffair peut avoir plusieurs Reports ET plusieurs AIDeliverables, **utiliser `LEFT JOIN LATERAL ... LIMIT 1`** pour éviter le produit cartésien.
- **`Report.analyticalCenter` et `Report.productionService` sont des colonnes TEXT** (pas des FK vers Agency). La jointure vers `Agency` se fait par **égalité de productionService**.
- **`Agency` n'a pas de relation directe vers User** : User ↔ Agency passe par `AgencyToUser` (m:n) avec un flag `isMain` pour l'agence principale.
- **Le `descriptionOfC_83730214` de l'ancien export Metabase** correspond en réalité à `SubAffairDetail.descriptionOfConcernedBuilding`. Le suffixe `_83730214` est juste un ID interne Metabase.
- **`type` est un enum USER-DEFINED** côté Postgres : toujours caster en `::text` pour les comparaisons string.

### Types d'AIDeliverable observés (en mai 2026)

| `type` | Count cumulé | Card associée |
|---|---|---|
| `DESCRIPTIF_SOMMAIRE_DES_TRAVAUX` | 3 135 | 134, 138 |
| `AUTOCONTACT` | 1 253 | 135 |
| `COMPARATEUR_INDICES` | 238 | 137 |
| `ETUDE_GEOTECHNIQUE` | 82 | (la brique géotech consomme `AnalyticEvent` cf. card 139, pas `AIDeliverable` directement) |
| `ETUDE_ACOUSTIQUE` | 42 (oct. 2026) | 158 |
| `CCTP_VS_REFERENTIEL` | 42 (oct. 2026) | **160** |

### Types de Report observés (en mai 2026, depuis 2025-01-01)

| `reportType` | Count | Utilisation dans dashboards |
|---|---|---|
| `FED` | 48 421 | — |
| `FDV` | 29 058 | — |
| `RICT` | 10 754 | **Card 134 / 138** (descriptif filtre sur RICT) |
| `RFCT` | 8 626 | — |
| `FRPB` | 7 684 | — |
| `RVRAT` | 1 569 | — |
| `RAH` | 1 389 | — |
| `FRA` | 172 | — |

---

## Card 134 — Descriptif Sommaire (full)

**URL :** `https://metabase.btp-force.cloud/question/134`
**Collection :** KPI IA (id 17)
**Format de sortie :** ~10 700 lignes, JSON ~100 MB (à cause des descriptions HTML)

### SQL

```sql
SELECT
    r."id"                                AS "id",
    sad."contractNumber"                  AS "SubAffairDetail - SubAffairDetailId__contractNumber",
    sad."descriptionOfConcernedBuilding"  AS "SubAffairDetail - SubAffairDetailId__descriptionOfC_83730214",
    aid."longResult"->>'description'      AS "AIDeliverable__longResult → description",
    aid."type"::text                      AS "AIDeliverable__type",
    r."diffusedAt"                        AS "Report__diffusedAt",
    r."reportType"::text                  AS "Report__reportType",
    r."name"                              AS "Report__name",
    u."email"                             AS "User - UserId__email",
    a."analyticalCenter"                  AS "Agency - AgencyId__analyticalCenter",
    a."productionService"                 AS "Agency - AgencyId__productionService",
    a."management"                        AS "Agency - AgencyId__management"
FROM "Report" r
LEFT JOIN "SubAffair" sa
    ON sa."id" = r."subAffairId"
LEFT JOIN "SubAffairDetail" sad
    ON sad."id" = sa."subAffairDetailId"
LEFT JOIN LATERAL (
    SELECT aid.*
    FROM "AIDeliverable" aid
    JOIN "AIProject" ap ON ap."id" = aid."aiProjectId"
    WHERE ap."subAffairId" = sa."id"
      AND aid."type"::text = 'DESCRIPTIF_SOMMAIRE_DES_TRAVAUX'
    ORDER BY aid."createdAt" DESC
    LIMIT 1
) aid ON true
LEFT JOIN "User" u
    ON u."id" = r."createdById"
LEFT JOIN "Agency" a
    ON a."productionService" = r."productionService"
WHERE r."diffusedAt" >= '2025-01-01'
  AND r."reportType"::text = 'RICT'
  AND (sad."contractNumber" IS NULL OR sad."contractNumber" NOT LIKE '%YIELD%')
ORDER BY r."diffusedAt" DESC
```

### Description (pour le formulaire Metabase)

> Reconstruit le dataset Descriptif consommé par le dashboard KPIs IA. Base = Report (RICT diffusés depuis 2025-01-01), LEFT JOIN LATERAL vers AIDeliverable de type DESCRIPTIF_SOMMAIRE_DES_TRAVAUX via AIProject. Affaires YIELD exclues.

### Volume attendu

- ~10 722 lignes (RICT diffusés depuis 2025-01-01, hors YIELD)
- 0 duplication (grâce au `LATERAL LIMIT 1`)
- ~12-15% des rows ont `AIDeliverable__type` non-null (= les RICT où le descriptif IA a été utilisé)

---

## Card 135 — Autocontact

**URL :** `https://metabase.btp-force.cloud/question/135`
**Collection :** KPI IA (id 17)
**Format de sortie :** ~70 000 lignes, JSON ~10-15 MB

### SQL

```sql
SELECT
    sa."id"                          AS "ID",
    sad."contractNumber"             AS "SubAffairDetail - SubAffairDetailId → ContractNumber",
    sad."id"                         AS "SubAffairDetail - SubAffairDetailId → ID",
    u."email"                        AS "User - UserId → Email",
    c."fromAI"                       AS "Contact → FromAI",
    c."createdAt"                    AS "Contact → CreatedAt",
    c."email"                        AS "Contact → Email",
    c."role"                         AS "Contact → Role",
    c."firstName"                    AS "Contact → FirstName",
    c."lastName"                     AS "Contact → LastName",
    c."position"::text               AS "Contact → Position",
    c."phone"                        AS "Contact → Phone",
    a."management"                   AS "Agency - AgencyId → Management",
    a."productionService"            AS "Agency - AgencyId → ProductionService",
    co."name"                        AS "Company - CompanyId → Name",
    ap."id"                          AS "AIProject → ID",
    aid."type"::text                 AS "AIDeliverable → Type",
    aid."id"                         AS "AIDeliverable → ID"
FROM "SubAffair" sa
INNER JOIN "Contact" c
    ON c."subAffairId" = sa."id"
LEFT JOIN "SubAffairDetail" sad
    ON sad."id" = sa."subAffairDetailId"
LEFT JOIN "User" u
    ON u."id" = sa."userId"
LEFT JOIN "Company" co
    ON co."id" = c."companyId"
LEFT JOIN "AgencyToUser" atu
    ON atu."userId" = u."id" AND atu."isMain" = true
LEFT JOIN "Agency" a
    ON a."id" = atu."agencyId"
LEFT JOIN LATERAL (
    SELECT aid.*, ap.id AS ap_id
    FROM "AIDeliverable" aid
    JOIN "AIProject" ap ON ap."id" = aid."aiProjectId"
    WHERE ap."subAffairId" = sa."id"
      AND aid."type"::text = 'AUTOCONTACT'
    ORDER BY aid."createdAt" DESC
    LIMIT 1
) aid ON true
LEFT JOIN "AIProject" ap
    ON ap."id" = aid."aiProjectId"
WHERE c."createdAt" >= '2025-01-01'
  AND (sad."contractNumber" IS NULL OR sad."contractNumber" NOT LIKE '%YIELD%')
ORDER BY c."createdAt" DESC
```

### Description

> Reconstruit le dataset Autocontact consommé par le dashboard KPIs IA. Base = Contact via SubAffair depuis 2025-01-01, joins User/Company/Agency (via AgencyToUser isMain), LEFT JOIN LATERAL vers AIDeliverable de type AUTOCONTACT. Affaires YIELD exclues. **`fromAI` NON filtré côté SQL** — le dashboard filtre côté JS pour calculer le taux d'adoption (numérateur AI / dénominateur total).

### Volume attendu

- ~70 948 lignes (tous contacts depuis 2025-01-01, hors YIELD)
- ~13 200 lignes avec `fromAI = true` (≈ 18.5% des contacts générés par IA)

---

## Card 136 — Population Cible (agrégée)

**URL :** `https://metabase.btp-force.cloud/question/136`
**Collection :** KPI IA (id 17)
**Format de sortie :** ~39 lignes, <1 KB
**Format colonnes :** `DR`, `Agence`, `Effectif` — drop-in pour remplacer l'ancien CSV statique `population_cible.csv`

### SQL

```sql
SELECT
    a."management"          AS "DR",
    a."productionService"   AS "Agence",
    COUNT(DISTINCT u."id")  AS "Effectif",
    string_agg(DISTINCT lower(trim(u."email")), ' ') AS "Controleurs"
FROM "Agency" a
JOIN "AgencyToUser" atu
    ON atu."agencyId" = a."id" AND atu."isMain" = true
JOIN "User" u
    ON u."id" = atu."userId"
   AND u."isEnabled" = true
   AND u."position"::text IN ('TECHNICAL_CONTROLLER', 'TECHNICAL_CONTROLLER_ELECTRICITY')
WHERE a."productionService" IS NOT NULL
  AND a."productionService" <> 'ADMIN'
GROUP BY a."management", a."productionService"
ORDER BY a."management", a."productionService"
```

### Description

> Population cible CT : 1 ligne par agence (DR/Agence/Effectif). Effectif = contrôleurs techniques (`position` `TECHNICAL_CONTROLLER` ou `TECHNICAL_CONTROLLER_ELECTRICITY`), comptes actifs (`isEnabled`), rattachés à cette agence principale (`AgencyToUser.isMain`). Agence `ADMIN` et agences sans code exclues.

### Volume attendu

- 39 agences, **247 contrôleurs** au 11/11/2026 (221 CT + 35 CT électricité, moins 5 comptes ADMIN et 4 sans code agence)

### Historique

- **11/11/2026 — restriction aux contrôleurs.** Avant, la carte comptait tous les comptes S+ actifs, tous postes confondus : 371 retenus par la page (380 moins 9 comptes sans code agence, que le parseur ignore), dont 40 assistantes, 40 directeurs d'agence, 19 responsables de groupe, 12 directeurs régionaux et les comptes ADMIN/support. Le « ÷ 371 CT » du COPIL de novembre était donc faux.
- **Effet de bord :** l'effectif alimente aussi le taux horaire des gains (`app.js`, `getHourlyRate` = 44 M€ ÷ (effectif × 1 607 h)) : 73,8 €/h à 371, **110,9 €/h à 247**. Les gains en € et en % de temps augmentent de 50 % à compter de ce changement.
- **11/11/2026 — colonne `Controleurs`** (adresses séparées par des espaces, sans virgule ni guillemet, donc sans échappement CSV). La page s'en sert pour filtrer le numérateur CT sur la même population que l'effectif : `parsePopulationControllers` (shared/sources.js), `KPICopil.inPopulation` (instantané COPIL, `app.js`), couverture par agence (`collectAgencyScores`) et `agencyAppropriation(..., { controllers })` (page Adoption agences). Colonne absente (ancien fichier) : pas de filtre. Octobre 2026 : CCTP 74/247 = 30 %, usage libre 155/247 = 63 %, Descriptif 99, Autocontact 62. Les lecteurs historiques ne lisent que les 3 premières colonnes et ignorent celle-ci.
- Avant la carte 136 : CSV statique de 192 contrôleurs (39 agences).

---

## Card 137 — Comparateur Indices

**URL :** `https://metabase.btp-force.cloud/question/137`
**Collection :** KPI IA (id 17)
**Format de sortie :** ~214 lignes, <1 MB

### SQL

```sql
SELECT
    aid."id"                                       AS "ID",
    sad."contractNumber"                           AS "ContractNumber",
    ap."id"                                        AS "AIProject → ID",
    aid."longResult"#>'{indexComparator,items}'    AS "LongResult → IndexComparator → Items",
    aid."longResult"                                AS "AIDeliverable → LongResult",
    aid."createdAt"                                AS "AIDeliverable → CreatedAt",
    aid."id"                                       AS "AIDeliverable → ID",
    u."email"                                      AS "User - UserId → Email",
    a."productionService"                          AS "Agency - AgencyId → ProductionService",
    a."management"                                 AS "Agency - AgencyId → Management"
FROM "AIDeliverable" aid
LEFT JOIN "AIProject" ap
    ON ap."id" = aid."aiProjectId"
LEFT JOIN "SubAffair" sa
    ON sa."id" = ap."subAffairId"
LEFT JOIN "SubAffairDetail" sad
    ON sad."id" = sa."subAffairDetailId"
LEFT JOIN "User" u
    ON u."id" = sa."userId"
LEFT JOIN "AgencyToUser" atu
    ON atu."userId" = u."id" AND atu."isMain" = true
LEFT JOIN "Agency" a
    ON a."id" = atu."agencyId"
WHERE aid."type"::text = 'COMPARATEUR_INDICES'
  AND aid."createdAt" >= '2025-01-01'
  AND (sad."contractNumber" IS NULL OR sad."contractNumber" NOT LIKE '%YIELD%')
ORDER BY aid."createdAt" DESC
```

### Description

> Reconstruit le dataset Comparateur d'Indices. Base = AIDeliverable filtré type=COMPARATEUR_INDICES depuis 2025-01-01. Chaîne AIDeliverable → AIProject → SubAffair → SubAffairDetail (contractNumber), SubAffair → User → AgencyToUser(isMain) → Agency. JSON `longResult.indexComparator.items` extrait pour comptage de pages.

### Volume attendu

- ~214 lignes (COMPARATEUR_INDICES depuis 2025-01-01, hors YIELD)
- L'opérateur `#>` extrait directement le tableau `items` du jsonb (sans avoir à le parser côté client).

---

## Card 138 — Descriptif Sommaire LEAN

**URL :** `https://metabase.btp-force.cloud/question/138`
**Collection :** KPI IA (id 17)
**Format de sortie :** ~10 700 lignes, **~5.5 MB** (au lieu de 100 MB pour la card 134)

> **À utiliser pour les dashboards** quand n8n est limité en mémoire. Les comptes de mots et le flag IA sont précalculés en SQL, donc le frontend skip le parsing HTML coûteux.

### SQL

```sql
SELECT
    r."id"                                            AS "id",
    sad."contractNumber"                              AS "SubAffairDetail - SubAffairDetailId__contractNumber",
    r."diffusedAt"                                    AS "Report__diffusedAt",
    r."reportType"::text                              AS "Report__reportType",
    r."name"                                          AS "Report__name",
    u."email"                                         AS "User - UserId__email",
    a."analyticalCenter"                              AS "Agency - AgencyId__analyticalCenter",
    a."productionService"                             AS "Agency - AgencyId__productionService",
    a."management"                                    AS "Agency - AgencyId__management",
    aid."type"::text                                  AS "AIDeliverable__type",
    (aid."type" IS NOT NULL)                          AS "hasAi",
    COALESCE(ARRAY_LENGTH(
        REGEXP_SPLIT_TO_ARRAY(
            TRIM(REGEXP_REPLACE(
                REGEXP_REPLACE(COALESCE(sad."descriptionOfConcernedBuilding", ''), '<[^>]+>', ' ', 'g'),
                '[^a-zA-ZÀ-ÿ]+', ' ', 'g'
            )),
            '\s+'
        ),
        1
    ), 0)                                              AS "descriptionWordCount",
    COALESCE(ARRAY_LENGTH(
        REGEXP_SPLIT_TO_ARRAY(
            TRIM(REGEXP_REPLACE(
                REGEXP_REPLACE(COALESCE(aid."longResult"->>'description', ''), '<[^>]+>', ' ', 'g'),
                '[^a-zA-ZÀ-ÿ]+', ' ', 'g'
            )),
            '\s+'
        ),
        1
    ), 0)                                              AS "aiResultWordCount"
FROM "Report" r
LEFT JOIN "SubAffair" sa
    ON sa."id" = r."subAffairId"
LEFT JOIN "SubAffairDetail" sad
    ON sad."id" = sa."subAffairDetailId"
LEFT JOIN LATERAL (
    SELECT aid.*
    FROM "AIDeliverable" aid
    JOIN "AIProject" ap ON ap."id" = aid."aiProjectId"
    WHERE ap."subAffairId" = sa."id"
      AND aid."type"::text = 'DESCRIPTIF_SOMMAIRE_DES_TRAVAUX'
    ORDER BY aid."createdAt" DESC
    LIMIT 1
) aid ON true
LEFT JOIN "User" u
    ON u."id" = r."createdById"
LEFT JOIN "Agency" a
    ON a."productionService" = r."productionService"
WHERE r."diffusedAt" >= '2025-01-01'
  AND r."reportType"::text = 'RICT'
  AND (sad."contractNumber" IS NULL OR sad."contractNumber" NOT LIKE '%YIELD%')
ORDER BY r."diffusedAt" DESC
```

### Description

> Version lean (sans HTML) du Descriptif Sommaire. WordCount précalculé en SQL. ~5.5 MB vs ~100 MB pour card 134. Idem que 134 pour les meta, mais remplace `descriptionOfConcernedBuilding` et `longResult.description` par leur word count + un flag `hasAi`.

### Explication du word count

```
COALESCE(ARRAY_LENGTH(
    REGEXP_SPLIT_TO_ARRAY(
        TRIM(REGEXP_REPLACE(
            REGEXP_REPLACE(COALESCE(text, ''), '<[^>]+>', ' ', 'g'),  -- strip HTML
            '[^a-zA-ZÀ-ÿ]+', ' ', 'g'                                  -- only keep letters
        )),
        '\s+'                                                          -- split on whitespace
    ),
    1
), 0)                                                                  -- 0 if null
```

Équivalent au JS `countWords(extractText(html))` mais ~50× plus rapide car appliqué une seule fois en base au lieu de 10 000× côté client.

---

## Card 139 — Analyse Géotechnique

**URL :** `https://metabase.btp-force.cloud/question/139`
**Collection :** KPI IA (id 17)
**Format de sortie :** ~24 lignes, <50 KB
**Source :** Table `AnalyticEvent` (id 74) — pas `AIDeliverable`. Cette brique journalise des events frontend, pas des livrables IA.

### Schéma de la table source

`AnalyticEvent` est un event log JSON. Colonnes utiles :

- `name` : type d'event (ex: `Create Notice From AI Geotech`, `Create Report From AI Geotech`)
- `date` : timestamp de l'event
- `properties` (jsonb) : contient `deliverable.{id, documentId, longResult}`, `report.{id, name}`, `notices[]`, `subAffair.{contractNumber, userId}`
- `context` (jsonb) : contient `user.{email, firstname, lastname, position, role, isEnabled, featureGroup}`, `mainAgency.{management, productionService}`

### ⚠️ Duplication structurelle à connaître

**1 opération IA géotech ⇒ 2 events** émis dans la même transaction (~30-50 ms d'écart), partageant le même `properties.deliverable.id` :

- `Create Notice From AI Geotech` : porte `properties.notices[]` (array de notices générées, normalement 1 par event)
- `Create Report From AI Geotech` : porte `properties.report.{id, name}` (le rapport créé qui inclut la notice)

**Conséquence :** côté frontend, déduper par `DeliverableId` pour obtenir le vrai nombre d'opérations. La card 139 ne déduplique PAS en SQL pour préserver la visibilité Notice vs Report.

### SQL

```sql
SELECT
    "id"                                                                AS "EventId",
    "name"                                                              AS "EventName",
    "date"                                                              AS "EventDate",
    "properties"->'deliverable'->>'id'                                  AS "DeliverableId",
    "properties"->'deliverable'->>'documentId'                          AS "DocumentId",
    "properties"->'report'->>'id'                                       AS "ReportId",
    "properties"->'report'->>'name'                                     AS "ReportName",
    jsonb_array_length(COALESCE("properties"->'notices', '[]'::jsonb))  AS "NoticesCount",
    "properties"->'notices'->0->>'id'                                   AS "FirstNoticeId",
    "properties"->'notices'->0->>'number'                               AS "FirstNoticeNumber",
    "properties"->'subAffair'->>'contractNumber'                        AS "ContractNumber",
    "properties"->'subAffair'->>'userId'                                AS "SubAffairUserId",
    "context"->'user'->>'email'                                         AS "UserEmail",
    "context"->'user'->>'firstname'                                     AS "UserFirstname",
    "context"->'user'->>'lastname'                                      AS "UserLastname",
    "context"->'user'->>'position'                                      AS "UserPosition",
    "context"->'user'->>'role'                                          AS "UserRole",
    ("context"->'user'->>'isEnabled')::boolean                          AS "UserIsEnabled",
    "context"->'mainAgency'->>'management'                              AS "DR",
    "context"->'mainAgency'->>'productionService'                       AS "Agence"
FROM "AnalyticEvent"
WHERE "name" ILIKE '%geotech%'
  AND (
    "properties"->'subAffair'->>'contractNumber' IS NULL
    OR "properties"->'subAffair'->>'contractNumber' NOT ILIKE '%YIELD%'
  )
ORDER BY "date" DESC
```

### Description

> Reconstruit le dataset Analyse Géotechnique consommé par le dashboard KPIs IA. Source = `AnalyticEvent` filtrée sur `name ILIKE '%geotech%'` (Notice + Report). Exclut les contrats YIELD-STUDIO. Pas de `longResult` ni de `notices[].comment` pour rester léger. La déduplication par `DeliverableId` (1 opération = 1 Notice + 1 Report) est faite côté frontend.

### Volume attendu (mai 2026)

- ~24 lignes (12 Notice + 12 Report après exclusion YIELD)
- 12 opérations IA distinctes (= DeliverableId distincts)
- ~10 utilisateurs uniques

### Câblage n8n / Supabase

Pour que `analyse-geotechnique.html` consomme les données, la réponse du webhook `passwordROI` doit exposer la variable `GEOTECH_URL` :

```
GEOTECH_URL = 'https://qzgtxehqogkgsujclijk.supabase.co/storage/v1/object/public/DataFromMetabase/analyse_geotechnique.json'
```

Le workflow n8n doit fetch `/api/card/139/query/json` (binary streaming), puis upload sur Supabase Storage à cette URL. Sans ce câblage, la tuile dashboard affiche 0 et la page détail affiche un message d'erreur clair.

---

## Card 158 — Analyse Acoustique

**URL :** `https://metabase.btp-force.cloud/question/158`
**Collection :** KPI IA (id 17)
**Source :** Table `AIDeliverable` filtrée `type = 'ETUDE_ACOUSTIQUE'` — **PAS `AnalyticEvent`** :
contrairement à la géotech, le module acoustique ne journalise aucun event frontend
(vérifié le 10/07/2026 : `AnalyticEvent` ne contient que `Open Documents Tab` et les 2 events Geotech).
**Consommé par :** tuile index + `analyse-acoustique.html` (brique qualité — pas de gain heures/€).
**KPIs :** opérations IA (= générations, dédup `DeliverableId`), affaires uniques (`ContractNumber`), utilisateurs uniques, notices injectées et rapports créés dans S+.

### SQL

Chaîne de jointure identique à la card 137 (comparateur). Les noms de colonnes sont
**alignés sur la card 139** (`EventId`/`EventName`/`EventDate`/`DeliverableId`...) pour
garder le parseur front commun aux deux briques AnalyticEvent/AIDeliverable ;
`ReportId`/`NoticesCount` etc. sont NULL/0.

```sql
SELECT
    aid."id"                    AS "EventId",
    aid."type"::text            AS "EventName",       -- 'ETUDE_ACOUSTIQUE'
    aid."createdAt"             AS "EventDate",
    aid."id"                    AS "DeliverableId",
    NULL                        AS "DocumentId",
    rep."reportId"              AS "ReportId",        -- dernier rapport créé depuis le livrable
    NULL                        AS "ReportName",      -- volontairement NULL : un nom à virgule casserait le split CSV du front
    COALESCE(nt."notices", 0)   AS "NoticesCount",    -- notices injectées dans S+
    NULL AS "FirstNoticeId", NULL AS "FirstNoticeNumber",
    sad."contractNumber"        AS "ContractNumber",
    sa."userId"                 AS "SubAffairUserId",
    u."email"                   AS "UserEmail",
    NULL AS "UserFirstname", NULL AS "UserLastname",
    NULL AS "UserPosition", NULL AS "UserRole", NULL AS "UserIsEnabled",
    a."management"              AS "DR",
    a."productionService"       AS "Agence",
    COALESCE(rep."reports", 0)  AS "ReportsCount"     -- nb de rapports créés
FROM "AIDeliverable" aid
LEFT JOIN "AIProject" ap ON ap."id" = aid."aiProjectId"
LEFT JOIN "SubAffair" sa ON sa."id" = ap."subAffairId"
LEFT JOIN "SubAffairDetail" sad ON sad."id" = sa."subAffairDetailId"
LEFT JOIN "User" u ON u."id" = sa."userId"
LEFT JOIN "AgencyToUser" atu ON atu."userId" = u."id" AND atu."isMain" = true
LEFT JOIN "Agency" a ON a."id" = atu."agencyId"
LEFT JOIN LATERAL (
    SELECT sum(jsonb_array_length(COALESCE(e."properties"->'notices', '[]'::jsonb))) AS "notices"
    FROM "AnalyticEvent" e
    WHERE e."name" ILIKE 'Create Notice From AI Acousti%'
      AND e."properties"->'deliverable'->>'id' = aid."id"
) nt ON true
LEFT JOIN LATERAL (
    SELECT count(*) AS "reports",
           (array_agg(e."properties"->'report'->>'id' ORDER BY e."date" DESC))[1] AS "reportId"
    FROM "AnalyticEvent" e
    WHERE e."name" ILIKE 'Create Report From AI Acousti%'
      AND e."properties"->'deliverable'->>'id' = aid."id"
) rep ON true
WHERE aid."type"::text = 'ETUDE_ACOUSTIQUE'
  AND (sad."contractNumber" IS NULL OR sad."contractNumber" NOT LIKE '%YIELD%')
ORDER BY aid."createdAt" DESC
```

> **02/10/2026** : la card lit désormais l'injection dans S+. Les events
> `Create Notice From AI Acoustic` / `Create Report From AI Acoustic` existent depuis le
> 23/07/2026 et sont rattachés au livrable par `properties.deliverable.id` (100 % des events
> retrouvent leur `AIDeliverable`). Ils sont agrégés **sur la ligne du livrable**, et non
> ajoutés comme lignes : l'email d'un event est celui de la personne qui injecte, ce qui
> gonflerait les utilisateurs uniques (comptés sur le chargé d'affaires, comme card 137).

### Volume (10/07/2026)

- 10 livrables `ETUDE_ACOUSTIQUE` en base, dont **9 tests YIELD-STUDIO** (exclus) →
  **1 ligne** en sortie (première exécution production le 08/06/2026).
- Au 02/10/2026 : 12 livrables de production, 2 rapports créés et 5 notices injectées dans S+
  (events hors YIELD ; 4 livrables de test YIELD ont aussi des events, exclus).

### Câblage n8n / Supabase (workflow « ROI Global ») — ✅ EN PLACE (10/07/2026)

- Chaîne de refresh : `Acoustique` (card 158 `/query/csv`) → `Convert to File16` (toJson)
  → `POST Acoustique` (upsert `analyse_acoustique.json`), branchée sur le webhook
  `refresh-kpis` et vers `Respond to Webhook` — miroir exact de la chaîne géotech.
- Nœud `Sign URLs` : 16 paths (dont `analyse_acoustique.json`).
- Nœud `Build signed response` : mapping `ANALYSE_ACOUSTIQUE_URL` ajouté, et le nœud
  est désormais **tolérant** : un fichier en erreur de signature est ignoré (le front
  affiche 0 pour cette brique) au lieu de faire tomber tout le webhook ; il ne throw
  que si AUCUNE URL n'est signée.
- Le fichier a été primé manuellement dans le bucket (format n8n `[{data: "csv"}]`) —
  les refresh suivants le mettront à jour automatiquement.

Le front tolère l'absence de `ANALYSE_ACOUSTIQUE_URL` : tuile à 0 + message clair sur la page détail.

---

## Card 160 — Analyse CCTP vs Référentiel

**URL :** `https://metabase.btp-force.cloud/question/160`
**Collection :** KPI IA (id 17)
**Source :** Table `AIDeliverable` filtrée `type = 'CCTP_VS_REFERENTIEL'` (chaîne de jointure de la card 158).
**Consommé par :** tuile index + `analyse-cctp.html` (brique qualité — pas de gain heures/€).
**Format :** 1 ligne = 1 livrable (= 1 analyse), ~8 KB pour 26 lignes.

### Structure de la donnée source

`longResult.cctp` (jsonb, **~150 KB par livrable** — jamais exporté tel quel) :

| Clé | Contenu |
|---|---|
| `missions` | codes des missions traitées, ex. `["L","P1","F"]` |
| `missionsStatus[]` | statut par mission (`COMPLETED`, `nonInstruit`, `totalElements`…) |
| `summary` | `totalMissions`, `completedMissions`, `failedMissions`, `totalElements`, `totalObservations`, `totalNonConformites`, `avis{favorable,suspendu,defavorable,aVerifier,sansObjet,erreur}` |
| `avis[]` | un avis par élément : `missionCode`, `missionLabel`, `statut` (`favorable` / `suspendu` / `defavorable` / `a_verifier`), `criticite` (`faible` / `modere` / `eleve` / `critique`), `horsMission`, `nc`, `riskAssessment`, `sources[]`, `commentaire` |
| `extraction`, `warnings` | données intermédiaires |

**Exploitation dans S+** (l'utilisateur coche des remarques et les injecte dans un rapport initial) :

- `AIDeliverable.metadata.reportId` : rapport initial créé depuis l'analyse ;
- `AIDeliverable.metadata.assignedStatusByCctpAvisId` : `{ avisId: 'Suspended' | 'Unfavorable' | 'Favorable' }` — statut d'avis choisi à l'injection ;
- `AnalyticEvent` `Create Notice From AI CCTP` (`properties.deliverable.id`, `properties.notices[]`) et `Create Report From AI CCTP` — events frontend, depuis le 25/09/2026.

> `AIDeliverable.status` vaut `COMPLETED` ou `ERROR` (`longResult` NULL). Les erreurs sont comptées à part côté front (« lancements en erreur »), jamais comme analyses.

### SQL

Les avis sont **agrégés en SQL** (LATERAL sur `jsonb_array_elements`) : le front ne reçoit que des compteurs.
`AvisParMission` est une chaîne `code:n;code:n` (parsée par `KPI.parseMissionCounts`).
`Missions` contient des virgules : Metabase l'exporte **entre guillemets** — le front parse avec
`KPI.parseFullCSV`, pas avec le split naïf des briques AnalyticEvent.

```sql
SELECT
    aid."id"                                         AS "EventId",
    aid."type"::text                                 AS "EventName",
    aid."createdAt"                                  AS "EventDate",
    aid."id"                                         AS "DeliverableId",
    aid."status"::text                               AS "Status",
    sad."contractNumber"                             AS "ContractNumber",
    sa."userId"                                      AS "SubAffairUserId",
    u."email"                                        AS "UserEmail",
    a."management"                                   AS "DR",
    a."productionService"                            AS "Agence",
    (SELECT string_agg(m, ',') FROM jsonb_array_elements_text(COALESCE(aid."longResult"->'cctp'->'missions', '[]'::jsonb)) m) AS "Missions",
    COALESCE((aid."longResult"->'cctp'->'summary'->>'totalMissions')::int, 0)      AS "TotalMissions",
    COALESCE((aid."longResult"->'cctp'->'summary'->>'failedMissions')::int, 0)     AS "FailedMissions",
    COALESCE((aid."longResult"->'cctp'->'summary'->>'totalElements')::int, 0)      AS "TotalElements",
    COALESCE(av."total", 0)                          AS "TotalAvis",
    COALESCE(av."favorable", 0)                      AS "AvisFavorable",
    COALESCE(av."suspendu", 0)                       AS "AvisSuspendu",
    COALESCE(av."defavorable", 0)                    AS "AvisDefavorable",
    COALESCE(av."autre", 0)                          AS "AvisAutre",
    COALESCE(av."critique", 0)                       AS "AvisCritique",
    COALESCE(av."eleve", 0)                          AS "AvisEleve",
    COALESCE(av."horsMission", 0)                    AS "AvisHorsMission",
    av."parMission"                                  AS "AvisParMission",
    aid."metadata"->>'reportId'                      AS "ReportId",
    (SELECT count(*) FROM jsonb_object_keys(COALESCE(aid."metadata"->'assignedStatusByCctpAvisId', '{}'::jsonb))) AS "AvisInjectes",
    COALESCE(ev."notices", 0)                        AS "NoticesCreees",
    ev."injecteurs"                                  AS "Injecteurs"
FROM "AIDeliverable" aid
LEFT JOIN "AIProject" ap ON ap."id" = aid."aiProjectId"
LEFT JOIN "SubAffair" sa ON sa."id" = ap."subAffairId"
LEFT JOIN "SubAffairDetail" sad ON sad."id" = sa."subAffairDetailId"
LEFT JOIN "User" u ON u."id" = sa."userId"
LEFT JOIN "AgencyToUser" atu ON atu."userId" = u."id" AND atu."isMain" = true
LEFT JOIN "Agency" a ON a."id" = atu."agencyId"
LEFT JOIN LATERAL (
    SELECT count(*)                                                  AS "total",
           count(*) FILTER (WHERE x->>'statut' = 'favorable')        AS "favorable",
           count(*) FILTER (WHERE x->>'statut' = 'suspendu')         AS "suspendu",
           count(*) FILTER (WHERE x->>'statut' = 'defavorable')      AS "defavorable",
           count(*) FILTER (WHERE x->>'statut' NOT IN ('favorable','suspendu','defavorable')) AS "autre",
           count(*) FILTER (WHERE x->>'criticite' = 'critique')      AS "critique",
           count(*) FILTER (WHERE x->>'criticite' = 'eleve')         AS "eleve",
           count(*) FILTER (WHERE (x->>'horsMission')::boolean)      AS "horsMission",
           (SELECT string_agg(mc || ':' || n, ';' ORDER BY mc) FROM (
                SELECT y->>'missionCode' mc, count(*) n
                FROM jsonb_array_elements(aid."longResult"->'cctp'->'avis') y GROUP BY 1) pm) AS "parMission"
    FROM jsonb_array_elements(COALESCE(aid."longResult"->'cctp'->'avis', '[]'::jsonb)) x
) av ON true
LEFT JOIN LATERAL (
    SELECT sum(jsonb_array_length(COALESCE(e."properties"->'notices', '[]'::jsonb))) AS "notices",
           string_agg(DISTINCT lower(e."context"->'user'->>'email')
                      || '|' || COALESCE(e."context"->'mainAgency'->>'productionService', '')
                      || '|' || COALESCE(e."context"->'mainAgency'->>'management', ''), ';') AS "injecteurs"
    FROM "AnalyticEvent" e
    WHERE e."name" = 'Create Notice From AI CCTP'
      AND e."properties"->'deliverable'->>'id' = aid."id"
) ev ON true
WHERE aid."type"::text = 'CCTP_VS_REFERENTIEL'
  AND (sad."contractNumber" IS NULL OR sad."contractNumber" NOT LIKE '%YIELD%')
ORDER BY aid."createdAt" DESC
```

### Description

> Dataset Analyse CCTP vs Référentiel du dashboard KPIs IA. 1 ligne = 1 livrable AIDeliverable type='CCTP_VS_REFERENTIEL'. Chaîne de jointure card 158. Les avis (longResult.cctp.avis[]) sont agrégés en SQL (verdict, criticité, par mission) pour ne pas exporter le longResult (~150 KB/livrable). Injection dans S+ : metadata.assignedStatusByCctpAvisId (AvisInjectes) + events AnalyticEvent 'Create Notice From AI CCTP' (NoticesCreees). Exclut YIELD-STUDIO.

### Volume (02/10/2026)

- 42 livrables en base, dont **16 tests YIELD-STUDIO** (8 en `ERROR`, exclus) → **26 analyses** de production, toutes `COMPLETED`, du 17/09 au 02/10/2026.
- 22 affaires, 16 utilisateurs (chargé d'affaires de l'affaire), 14 agences.
- 627 avis : 184 favorables, 375 suspendus, 66 défavorables, 2 à vérifier ; 250 de criticité « critique ».
- Missions : L (325 avis), P1 (216), F (78), PV (49). La mission S n'est pas encore ouverte dans S+.
- 7 analyses exploitées dans S+ (rapport créé et/ou remarques injectées), 19 notices injectées.
- Ouverture de la brique à tous les utilisateurs S+ prévue le **12/10/2026**.

> **Utilisateur réel = injecteur, sinon chargé d'affaires** (arbitrage du 30/10/2026).
> `AIDeliverable` ne porte pas l'auteur du lancement : seul l'event `Create Notice From AI CCTP`
> dit qui s'est servi de l'analyse (`context.user`, avec son agence `context.mainAgency`). La
> colonne `Injecteurs` (`email|agence|DR`, séparés par `;`) alimente `KPI.cctpUsageEvents` :
> une analyse injectée par un collègue est attribuée à ce collègue, pas au chargé d'affaires.
> Sans injection, l'analyse reste au chargé d'affaires (`SubAffair.userId`). Au 30/10/2026,
> 99 analyses ont un injecteur, et dans 18 injections l'injecteur n'est pas le chargé d'affaires.

### Câblage n8n / Supabase (workflow « ROI Global »)

- Chaîne de refresh : `CCTP` (card 160 `/query/csv`) → `Convert to File17` (toJson)
  → `POST CCTP` (upsert `analyse_cctp.json`), branchée sur le webhook `refresh-kpis` et
  vers `Respond to Webhook` — miroir de la chaîne acoustique.
- Les en-têtes des nœuds `CCTP` et `POST CCTP` ne contiennent **aucune clé** : ils lisent
  par expression ceux des nœuds `Acoustique` (`x-api-key`) et `POST Acoustique`
  (`Authorization`, `apikey`), ex. `{{ $('Acoustique').params.headerParameters.parameters[0].value }}`.
  ⚠️ Renommer ou supprimer ces deux nœuds casse la chaîne CCTP.
- Nœud `Sign URLs` : `analyse_cctp.json` ajouté (19 paths).
- Nœud `Build signed response` : mapping `ANALYSE_CCTP_URL`.

Le front tolère l'absence de `ANALYSE_CCTP_URL` : tuile à 0 + message clair sur la page détail.

---

## CCTP AnalyzTech — analyses lancées hors S+ (`analyse_cctp_at.json`)

Pas une card Metabase : l'API AnalyzTech, lue par le nœud Code **« CCTP AnalyzTech »** du
workflow « ROI Global » (source : `tools/n8n-cctp-analyztech.js`, à recoller dans le nœud après
toute modification).

**Chaîne :** `Token AnalyzTech` (jeton JWT déjà utilisé par l'auto-contrôle) → `CCTP AnalyzTech`
→ `CCTP AT OK ?` (IF : seuls les items avec `DeliverableId` passent) → `Convert to File CCTP AT`
(toJson) → `POST CCTP AT` (upsert `analyse_cctp_at.json`) → `Respond to Webhook`. Le nœud Code
sort aussi un item `_diag` (comptages ou message d'erreur) : c'est lui qu'on lit dans
l'exécution n8n pour diagnostiquer, l'IF l'écarte de l'upload. `Sign URLs` + `Build signed response` : `analyse_cctp_at.json` →
`ANALYSE_CCTP_AT_URL` (commun aux webhooks `passwordROI` et `passwordadoption`).
Aucune clé dans le code : clé API lue dans `GET Auto Control1`, en-têtes Supabase dans
`POST Acoustique`. Un nœud Code lit `$('X').params` **en brut, sans évaluer les
expressions** : dans `Token AnalyzTech`, `x-api-key` n'est qu'une expression vers
`GET Auto Control1`, et la lire là envoyait le texte de l'expression → 401 (run 19276).
Le code refuse désormais toute valeur commençant par `=`.

**Routes** (spec `https://api.analyztech.com/api-json`) :

| Route | Usage |
|---|---|
| `GET /v1/deliverables?type=CCTP_VS_REFERENTIEL` | liste superadmin : id, statut, dates, `createdByUserId`, projet, attribution company/BU — sans contenu |
| `GET /v1/deliverables/{id}` | `long_result` (~160 KB) : `avis[]`, `input.missions`, `summary` — même forme que `longResult.cctp` de S+, mais à la racine |
| `GET /v1/users/{id}` | e-mail du lanceur (`createdByUserId` renseigné depuis le 19/10/2026) |
| `GET /v1/admin/projects-by-type` | e-mail du propriétaire du projet, pour les livrables antérieurs |

**Règles :**
- Une ligne = un livrable `COMPLETED` ou `ERROR`, colonnes de la card 160 + `Source = 'AT'`,
  `ProjectId`, `ProjectName`, `UpdatedAt` ; `ContractNumber`, `DR`, `Agence`, injection vides.
- Périmètre : lanceur `@btp-consultants.fr` ; lanceur inconnu (projet supprimé) → retenu si
  l'attribution historique pointe la company « Groupe BTP-Consultants » (`ec82845a…`).
  Comptes Databuildr et autres clients écartés.
- **Incrémental** : le fichier précédent est relu ; un livrable final au même `updatedAt` est
  repris tel quel, seul le détail des nouveaux est téléchargé (premier passage ~30 s, 190 détails).
- **Jamais d'erreur par-dessus la donnée** : jeton absent, liste illisible → seul `_diag` sort,
  l'IF ne laisse rien passer, le fichier précédent reste.
- **Mémoire** : chaque détail (~160 KB) est converti en ligne dès réception puis abandonné (au plus
  5 en mémoire). La version qui gardait les 190 détails avant calcul a fait planter un run complet
  (exécution 19273, 05/11/2026).
- S+ et AnalyzTech sont deux bases distinctes : 0 id commun entre la card 160 (277 livrables)
  et l'API (198) au 05/11/2026.

**Volume (05/11/2026, essai à blanc)** : 194 livrables retenus (190 analyses + erreurs), 37
utilisateurs dont 27 utilisent aussi S+, du 07/07 au 02/11/2026 ; 15 analyses AT seulement
depuis le 12/10 (ouverture S+), contre 190 dans S+.

---

## Card 161 — CCTP : adoption dans les RICT

**URL :** `https://metabase.btp-force.cloud/question/161`
**Collection :** KPI IA (id 17)
**Format :** 1 ligne = 1 RICT diffusé depuis le 12/10/2026 (lancement officiel CCTP), hors YIELD, **plus les RICT en cours** touchés par l'IA (`Statut = EN_COURS`, ajouté le 30/10/2026). 1 010 diffusés + 409 en cours au 22/11/2026, ~390 KB. Requête ~3 s depuis l'optimisation du 22/11/2026.
**Durée :** ~3 s. ⚠️ Le proxy de metabase.btp-force.cloud coupe toute requête à **120 s** (504 « upstream request timeout ») ; le timeout de 3 min du nœud n8n n'y change rien. Du 20 au 22/11/2026, la card dépassait 120 s et le nœud `CCTP RICT` échouait sans bloquer le workflow (continueErrorOutput) : fichier figé.

**Optimisation du 22/11/2026 (résultat identique, 1 419 lignes comparées cellule par cellule) :**
- `n."status" IN (...)` sans `::text` : la conversion empêchait l'index `(status, reportId)` de `Notice` (4,2 M lignes) ; bloc `nt` de 16 s à 2 s sur une semaine.
- `ai_rep` : rapports contenant un avis IA calculés une fois, au lieu d'un parcours de `Notice` par brouillon (bloc `rict` de 35 s à 1 s).
- Agrégats par RICT (`ana_n`, `emis_n`, `nt_n`, `nt_mis`, `inj`, `inj_date`) joints une fois, au lieu de sous-requêtes ligne par ligne (total de 116 s à 2,6 s).

**Colonnes ajoutées le 22/11/2026** pour `adoption-cctp-hebdo.html` : `CreatedAt` (Report.createdAt), `ForecastAmount` (SubAffairDetail.forecastAmount), `AuthorFirstname`, `AuthorLastname`, `AuthorCA` (Agency.analyticalCenter de l'agence principale du rédacteur).

**Colonne `Index` ajoutée le 16/12/2026** (`Report.index`) : 0 = RICT initial, 1, 2… = réindiçages, chacun étant un `Report` distinct de la même affaire. Toujours renseignée sur les RICT diffusés, vide sur les brouillons. `shared/cctp-rict.js` (`parseRows`) écarte les indices > 0 pour toutes les pages depuis le 16/12/2026 (correction d'Elia : compter les réindiçages défavorisait le taux — au 16/12, RICT créés et diffusés depuis le 12/10 : 23,3 % tous indices contre 25,1 % à l'indice 0 ; ≥ 500 k€ : 28,5 % contre 35,8 %). Effet sur l'ensemble des RICT diffusés depuis le 12/10 : recours 23,3 % → 25,5 %, part IA des avis 3,1 % → 4,5 %, avis IA utilisés 4,2 % → 5,8 % ; perdus : 59 avis IA et 130 injections faits directement dans un réindiçage.
**Consommé par :** `analyse-cctp.html` (section « Adoption dans les RICT », déchet par mission) et la page Adoption (taux d'usage par personne / agence), via `shared/cctp-rict.js` (`KPICctpRict`).
`adoption-cctp-hebdo.html` (adoption semaine par semaine par DR, agence, rédacteur ; `shared/cctp-hebdo.js`) lit en plus les colonnes `CreatedAt` (RICT créés depuis le 12/10), `ForecastAmount` (seuil de 500 k€), `AuthorFirstname`, `AuthorLastname`, `AuthorCA` ; elles restent facultatives côté front (ancien fichier : la page signale le manque).
**Webhook :** `ANALYSE_CCTP_RICT_URL` (fichier `analyse_cctp_rict.json`).

### Ce que la card permet de mesurer

| Mesure | Calcul (`KPICctpRict.aggregate`) | Au 28/10/2026 |
|---|---|---|
| Taux de recours | RICT avec analyse CCTP **avant** diffusion ÷ RICT diffusés | 97 / 482 = 20 % |
| Part IA du rapport | avis d'origine IA ÷ avis du RICT, sur les RICT avec IA | 159 / 3 706 = 4,3 % |
| Taux d'utilisation | avis d'origine IA ÷ avis émis par l'IA, sur les RICT avec IA | 159 / 2 486 = 6,4 % |
| Déchet | 1 − taux d'utilisation, décomposé en « injectés puis supprimés » et « jamais injectés » | 461 injectés, dont 302 supprimés |

### RICT en cours (depuis le 30/10/2026)

Deux besoins : ne pas rendre invisible un rédacteur qui injecte des avis IA dans un RICT pas
encore diffusé, et montrer le **volume d'activité** RICT par agence et par rédacteur (diffusés,
en cours, total). Sont inclus les RICT **non diffusés et non supprimés** qui sont :
- **actifs depuis le lancement** : créés ou modifiés (`Report.updatedAt`) depuis le 12/10
  (arbitrage du 30/10/2026 : les ~1 600 vieux brouillons dormants sont exclus) ;
- **ou touchés par l'IA** : analyse CCTP terminée sur l'affaire depuis le 12/10, ou avis IA
  déjà présents dans le rapport.

Au 30/10/2026 : 269 RICT en cours, dont 24 avec analyse IA et 13 contenant des avis IA.

- `Statut` = `DIFFUSE` ou `EN_COURS` ; `DerniereActiviteIa` = dernière analyse ou injection ;
  `DerniereModification` = `Report.updatedAt`. La plus récente des deux sert de date aux filtres
  de période pour un RICT en cours.
- Pour un RICT en cours, « avant diffusion » devient « jusqu'à maintenant » (`LOCALTIMESTAMP`).
- Côté front (`KPICctpRict.aggregate`), ils ne comptent **dans aucun taux** (recours, part IA,
  utilisation, déchet) : arbitrage du 30/10/2026, les taux restent sur les RICT diffusés. Ils sont
  exposés à part (`enCours`, `enCoursAvecIa`, `enCoursAvecAvisIa`, `enCoursAvisIa`) et
  `rictTotal` = diffusés + en cours (colonnes « RICT diffusés / RICT en cours / Total »).
- Le filtre `Report.deletedAt IS NULL` a été ajouté en même temps (sans effet au 30/10 : aucun
  RICT supprimé dans le périmètre).

### Comment on sait qu'un avis du RICT vient de l'IA

`Notice` n'a **aucun marqueur IA**. L'origine vient des events `AnalyticEvent`
`Create Notice From AI CCTP` : `properties.notices[].id` donne l'id exact de chaque notice créée
par l'injection. Une notice du RICT dont l'id figure dans ces events est « d'origine IA ».

- `Notice.deletedAt` n'est jamais renseigné : une notice supprimée disparaît physiquement. Une
  notice injectée (id présent dans les events) et absente de `Notice` = **injectée puis supprimée**.
- Un avis IA réécrit à la main dans une notice neuve compte comme humain : la part IA et le taux
  d'utilisation sont des **minimums**.

### Règles de calcul

- **Comparables uniquement** : avis `Favorable` / `Suspended` / `Unfavorable` côté S+,
  `favorable` / `suspendu` / `defavorable` côté IA. « Hors mission », « Sans objet » et
  « à vérifier » sont exclus des deux côtés.
- **Analyse avant diffusion** : `AIDeliverable.createdAt < Report.diffusedAt`, même `SubAffair`.
- **Relances** : une affaire peut être analysée plusieurs fois (29 affaires au 28/10). Pour chaque
  (RICT, mission), seule la **dernière** analyse terminée avant la diffusion qui couvre la mission
  compte (`DISTINCT ON`), sinon les avis d'une relance seraient comptés deux fois.
- **Missions** : l'IA produit L, P1, S, F, PV. Dans S+, un avis S est classé SEI, SH ou STI, et un
  avis L parfois LE : regroupés en familles (SEI/SH/STI → S, LE → L). Les autres missions S+
  (HAND, AV, PH, PS…) tombent dans « Autre » et ne sont pas ventilées.
- **Personnes** : `UserEmail/DR/Agence` = chargé d'affaires (`SubAffair.userId`, convention de
  la card 160) ; `AuthorEmail/AuthorDR/AuthorAgence` = rédacteur du RICT (`Report.createdById`).
  Ils diffèrent dans 38 RICT sur 482 (8 %).

### SQL

```sql
WITH ai_ev AS (
    SELECT DISTINCT n->>'id' AS nid, e."properties"->'report'->>'id' AS rid
    FROM "AnalyticEvent" e
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(e."properties"->'notices', '[]'::jsonb)) n
    WHERE e."name" = 'Create Notice From AI CCTP'
),
ai AS (SELECT DISTINCT nid FROM ai_ev),
-- Rapports contenant encore au moins un avis d'origine IA : calculé une fois
-- (recherche par clé primaire de Notice), au lieu d'un parcours de Notice par brouillon.
ai_rep AS (
    SELECT DISTINCT n2."reportId" AS rid
    FROM ai JOIN "Notice" n2 ON n2."id" = ai.nid
    WHERE n2."deletedAt" IS NULL
),
rict AS (
    SELECT r."id", r."subAffairId", r."diffusedAt", r."updatedAt", r."createdAt", r."index", sad."contractNumber", sad."forecastAmount", sa."userId", r."createdById",
           (r."diffusedAt" IS NOT NULL) AS diffuse
    FROM "Report" r
    JOIN "SubAffair" sa ON sa."id" = r."subAffairId"
    JOIN "SubAffairDetail" sad ON sad."id" = sa."subAffairDetailId"
    WHERE r."reportType"::text = 'RICT'
      AND r."deletedAt" IS NULL
      AND COALESCE(sad."contractNumber", '') NOT LIKE '%YIELD%'
      AND (
        r."diffusedAt" >= '2026-10-12'
        -- RICT en cours : non diffusés et actifs depuis le lancement (créés ou
        -- modifiés depuis le 12/10), ou touchés par l'IA (analyse terminée sur
        -- l'affaire depuis le 12/10, avis IA déjà présents dans le rapport).
        OR (r."diffusedAt" IS NULL AND (
            r."createdAt" >= '2026-10-12' OR r."updatedAt" >= '2026-10-12'
            OR EXISTS (SELECT 1 FROM "AIProject" ap2
                    JOIN "AIDeliverable" d2 ON d2."aiProjectId" = ap2."id"
                    WHERE ap2."subAffairId" = r."subAffairId"
                      AND d2."type"::text = 'CCTP_VS_REFERENTIEL'
                      AND d2."status"::text = 'COMPLETED'
                      AND d2."createdAt" >= '2026-10-12')
            OR r."id" IN (SELECT rid FROM ai_rep)))
      )
),
ana AS (
    SELECT DISTINCT ON (rict."id", m) rict."id" AS rid, m AS mission, d."id" AS did
    FROM rict
    JOIN "AIProject" ap ON ap."subAffairId" = rict."subAffairId"
    JOIN "AIDeliverable" d ON d."aiProjectId" = ap."id"
    CROSS JOIN LATERAL jsonb_array_elements_text(COALESCE(d."longResult"->'cctp'->'missions', '[]'::jsonb)) m
    WHERE d."type"::text = 'CCTP_VS_REFERENTIEL'
      AND d."status"::text = 'COMPLETED'
      AND d."createdAt" < COALESCE(rict."diffusedAt", LOCALTIMESTAMP)
    ORDER BY rict."id", m, d."createdAt" DESC
),
emis AS (
    SELECT ana.rid, ana.mission, count(*) AS n
    FROM ana
    JOIN "AIDeliverable" d ON d."id" = ana.did
    CROSS JOIN LATERAL jsonb_array_elements(d."longResult"->'cctp'->'avis') a
    WHERE a->>'missionCode' = ana.mission
      AND a->>'statut' IN ('favorable', 'suspendu', 'defavorable')
    GROUP BY 1, 2
),
nt AS (
    SELECT n."reportId" AS rid, (ai.nid IS NOT NULL) AS ia,
           (SELECT min(CASE WHEN nm."mission" IN ('SEI', 'SH', 'STI', 'S') THEN 'S'
                            WHEN nm."mission" IN ('L', 'LE') THEN 'L'
                            WHEN nm."mission" IN ('P1', 'F', 'PV') THEN nm."mission" END)
            FROM "NoticeMission" nm WHERE nm."noticeId" = n."id") AS mission,
           n."id" AS nid
    FROM "Notice" n
    JOIN rict ON rict."id" = n."reportId"
    LEFT JOIN ai ON ai.nid = n."id"
    WHERE n."deletedAt" IS NULL
      -- Sans ::text : la comparaison sur l'enum garde l'index (status, reportId) de Notice (4 M lignes).
      AND n."status" IN ('Favorable', 'Suspended', 'Unfavorable')
),
-- Agrégats par RICT, calculés une fois (et non relus ligne par ligne dans le SELECT final).
ana_n AS (
    SELECT ana.rid, count(DISTINCT ana.did) AS n, max(d."createdAt") AS last
    FROM ana JOIN "AIDeliverable" d ON d."id" = ana.did
    GROUP BY ana.rid
),
emis_n AS (
    SELECT rid, sum(n) AS n, string_agg(mission || ':' || n, ';' ORDER BY mission) AS par
    FROM emis GROUP BY rid
),
nt_n AS (
    SELECT rid, count(*) AS n, count(*) FILTER (WHERE ia) AS ia FROM nt GROUP BY rid
),
nt_mis AS (
    SELECT rid, string_agg(mission || ':' || c, ';' ORDER BY mission) AS par
    FROM (SELECT rid, COALESCE(mission, 'Autre') AS mission, count(*) AS c FROM nt WHERE ia GROUP BY 1, 2) x
    GROUP BY rid
),
inj AS (
    SELECT rid, count(*) AS n,
           count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM "Notice" n WHERE n."id" = ai_ev.nid AND n."deletedAt" IS NULL)) AS suppr
    FROM ai_ev GROUP BY rid
),
inj_date AS (
    SELECT e."properties"->'report'->>'id' AS rid, max(e."date")::timestamp AS d
    FROM "AnalyticEvent" e
    WHERE e."name" = 'Create Notice From AI CCTP'
    GROUP BY 1
)
SELECT
    rict."id"                                         AS "ReportId",
    rict."diffusedAt"                                 AS "DiffusedAt",
    CASE WHEN rict.diffuse THEN 'DIFFUSE' ELSE 'EN_COURS' END AS "Statut",
    rict."createdAt"                                  AS "CreatedAt",
    rict."forecastAmount"                             AS "ForecastAmount",
    rict."index"                                      AS "Index",
    GREATEST(ana_n.last, inj_date.d)                  AS "DerniereActiviteIa",
    CASE WHEN rict.diffuse THEN NULL ELSE rict."updatedAt" END AS "DerniereModification",
    rict."contractNumber"                             AS "ContractNumber",
    u."email"                                         AS "UserEmail",
    au."email"                                        AS "AuthorEmail",
    aag."management"                                  AS "AuthorDR",
    aag."productionService"                           AS "AuthorAgence",
    au."firstname"                                    AS "AuthorFirstname",
    au."lastname"                                     AS "AuthorLastname",
    aag."analyticalCenter"                            AS "AuthorCA",
    ag."management"                                   AS "DR",
    ag."productionService"                            AS "Agence",
    COALESCE(ana_n.n, 0)                              AS "AnalysesAvant",
    COALESCE(emis_n.n, 0)                             AS "AvisIaEmis",
    emis_n.par                                        AS "AvisIaEmisParMission",
    COALESCE(nt_n.n, 0)                               AS "AvisRapport",
    COALESCE(nt_n.ia, 0)                              AS "AvisRapportIa",
    nt_mis.par                                        AS "AvisRapportIaParMission",
    COALESCE(inj.n, 0)                                AS "AvisIaInjectes",
    COALESCE(inj.suppr, 0)                            AS "AvisIaSupprimes"
FROM rict
LEFT JOIN ana_n    ON ana_n.rid    = rict."id"
LEFT JOIN emis_n   ON emis_n.rid   = rict."id"
LEFT JOIN nt_n     ON nt_n.rid     = rict."id"
LEFT JOIN nt_mis   ON nt_mis.rid   = rict."id"
LEFT JOIN inj      ON inj.rid      = rict."id"
LEFT JOIN inj_date ON inj_date.rid = rict."id"
LEFT JOIN "User" u ON u."id" = rict."userId"
LEFT JOIN "User" au ON au."id" = rict."createdById"
LEFT JOIN "AgencyToUser" aatu ON aatu."userId" = au."id" AND aatu."isMain" = true
LEFT JOIN "Agency" aag ON aag."id" = aatu."agencyId"
LEFT JOIN "AgencyToUser" atu ON atu."userId" = u."id" AND atu."isMain" = true
LEFT JOIN "Agency" ag ON ag."id" = atu."agencyId"
ORDER BY rict."diffusedAt" DESC
```

### Câblage n8n (workflow « ROI Global ») — ✅ publié le 28/10/2026

- Chaîne `CCTP RICT` (card 161 `/query/csv`, timeout 180 s) → `Convert to File CCTP RICT`
  → `POST CCTP RICT` (upsert `analyse_cctp_rict.json`), branchée sur le webhook `refresh-kpis`
  (donc aussi sur le refresh quotidien de 6 h, qui appelle ce webhook).
- En-têtes lus par expression sur `Acoustique` / `POST Acoustique`, comme la chaîne CCTP.
- `Sign URLs` + `Build signed response` : `analyse_cctp_rict.json` → `ANALYSE_CCTP_RICT_URL`.

---

## Brique Analyse AO — pas de Metabase, source = API Salesforce REST

> ⚠️ Cette brique est différente des autres : elle ne tape **pas** sur Metabase. Elle consomme directement l'endpoint Apex REST `XPLFunnelRestApi` exposé par Salesforce. Documentation complète : [API REST — XPL Funnel](https://app.notion.com/p/btp-consultants/API-REST-XPL-Funnel-373e3f197e2480098487cb4c1ec44db4).

### Endpoint et auth

- **URL prod** : `https://gbtp.my.salesforce.com/services/apexrest/xpl/funnel/`
- **Auth** : OAuth 2.0 Client Credentials (External Client App côté Salesforce)
- **Token endpoint** : `https://gbtp.my.salesforce.com/services/oauth2/token`
- **Paramètres recommandés** : `?limit=5000` (le funnel actuel tient en ~5 000 marchés sur les 3 derniers mois)

### Format de réponse

```json
{
  "count": 5000,
  "data": [
    {
      "marcheId": "a31bE000008Ag03QAC",
      "refMarche": "MP#45027788",
      "typeAvis": "Avis d'appel à concurrence",
      "dateDetection": "2026-06-01T00:00:00.000Z",
      "leads": [
        {
          "id": "00QbE...",
          "dateCreation": "2026-06-02T23:04:05.000Z",
          "ownerName": "Nigella GUILLAUME",
          "agence": "Direction Opérationnelle",
          "dateConvertedOpp": null,
          "opportunity": null
        }
      ]
    }
  ]
}
```

### KPIs calculés côté frontend

| KPI | Formule |
|---|---|
| **AO Captés** | `data.length` (tous les marchés détectés) |
| **AO Filtrés** | marchés où `leads.length > 0` (l'IA a créé au moins un lead) |
| **AO Analysés** | total des leads (`Σ leads.length`) |
| **AO Opportunité** | leads où `opportunity != null` |

### Câblage n8n / Supabase

Le frontend (`analyse-ao.html` + tuile dashboard) attend une URL `ANALYSE_AO_URL` exposée par le webhook `passwordROI`, pointant vers un fichier JSON sur Supabase Storage :

```
ANALYSE_AO_URL = 'https://qzgtxehqogkgsujclijk.supabase.co/storage/v1/object/public/DataFromMetabase/analyse_ao.json'
```

**Workflow n8n à créer (déclenchement manuel pour l'instant) :**

```
[Manual Trigger]
       │
       ▼
[HTTP Request : Get SF Token]
   POST  https://gbtp.my.salesforce.com/services/oauth2/token
   Body (form-urlencoded) :
     grant_type    = client_credentials
     client_id     = {{ $credentials.salesforceXpl.clientId }}
     client_secret = {{ $credentials.salesforceXpl.clientSecret }}
   → renvoie { access_token, instance_url, ... }
       │
       ▼
[HTTP Request : Get Funnel]
   GET  https://gbtp.my.salesforce.com/services/apexrest/xpl/funnel/?limit=5000
   Headers :
     Authorization = Bearer {{ $json.access_token }}
   Response Format : JSON
       │
       ▼
[Supabase : Upload]
   Bucket   : DataFromMetabase
   Path     : analyse_ao.json
   Content  : {{ JSON.stringify($json) }}
   MIME     : application/json
   Upsert   : true (overwrite à chaque run)
```

**Credentials n8n à créer** (recommandé : credential dédiée pour réutilisation future) :
- **Type** : *Custom Auth* ou simplement deux variables exposées dans une *Generic Credential*
- **Nom** : `SF XPL Client Credentials`
- **Champs** :
  - `SF_CLIENT_ID` = Consumer Key de l'External Client App (`gbtp.my.salesforce.com`)
  - `SF_CLIENT_SECRET` = Consumer Secret
  - `SF_INSTANCE_URL` = `https://gbtp.my.salesforce.com`
- **Référencement** : `{{ $credentials.sfXplClientCreds.SF_CLIENT_ID }}` dans le node Token

> 💡 Le token a une durée de vie limitée (typiquement 2 h). Comme le workflow est en déclenchement manuel et qu'il fait token + funnel en chaîne, pas besoin de caching — le token est généré à chaque run.

**Mise à jour du webhook `passwordROI`** : ajouter une ligne dans la réponse :

```
DESCRIPTIF_URL  = 'https://...'
AUTOCONTACT_URL = 'https://...'
COMPARATEUR_URL = 'https://...'
NF_HABITAT_URL  = 'https://...'
GEOTECH_URL     = 'https://...'
ANALYSE_AO_URL          = 'https://qzgtxehqogkgsujclijk.supabase.co/storage/v1/object/public/DataFromMetabase/analyse_ao.json'   ← NEW
```

### Test sans n8n (mode fallback local)

Si `ANALYSE_AO_URL` n'est pas encore exposée dans le webhook, le frontend retombe automatiquement sur `sample_ao_data.json` à la racine du projet. Pour générer ce fichier sample en PowerShell :

```powershell
$body = @{
  grant_type    = 'client_credentials'
  client_id     = '<consumer_key>'
  client_secret = '<consumer_secret>'
}
$tok = Invoke-RestMethod -Uri "https://gbtp.my.salesforce.com/services/oauth2/token" -Method POST -Body $body
$headers = @{ "Authorization" = "Bearer $($tok.access_token)" }
$data = Invoke-RestMethod -Uri "https://gbtp.my.salesforce.com/services/apexrest/xpl/funnel/?limit=5000" -Method GET -Headers $headers
$data | ConvertTo-Json -Depth 10 -Compress | Out-File -FilePath "sample_ao_data.json" -Encoding utf8
```

> Ce fallback **n'est utilisé que tant que le webhook ne renvoie pas `ANALYSE_AO_URL`**. Une fois n8n câblé, le fallback n'est plus consulté.

### Volume attendu

- ~5 000 marchés captés sur les ~3 derniers mois (selon le scraper XPL)
- ~250 leads créés (taux de filtrage IA ~5%)
- 0-5 opportunités selon le mois (taux de conversion lead → opp encore très faible début 2026)

---

## Requêtes diagnostiques

### Lister les colonnes d'une table

```sql
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'AIDeliverable'
ORDER BY ordinal_position;
```

### Chercher une FK dans toute la base

```sql
SELECT table_name, column_name
FROM information_schema.columns
WHERE column_name ILIKE '%reportid%'  -- ou autre pattern
ORDER BY table_name, column_name;
```

### Compter les types d'AIDeliverable

```sql
SELECT type::text AS t, COUNT(*) AS n
FROM "AIDeliverable"
GROUP BY type
ORDER BY n DESC;
```

### Compter les types de Report depuis une date

```sql
SELECT "reportType"::text AS rt, COUNT(*) AS n
FROM "Report"
WHERE "diffusedAt" >= '2025-01-01'
GROUP BY "reportType"
ORDER BY n DESC;
```

### Vérifier la cardinalité Report ↔ AIDeliverable par SubAffair

```sql
WITH ai_per_subaffair AS (
    SELECT ap."subAffairId", COUNT(*) c
    FROM "AIDeliverable" aid
    JOIN "AIProject" ap ON ap.id = aid."aiProjectId"
    WHERE aid.type::text = 'DESCRIPTIF_SOMMAIRE_DES_TRAVAUX'
    GROUP BY ap."subAffairId"
)
SELECT c AS deliverables_per_subaffair, COUNT(*) AS nb_subaffairs
FROM ai_per_subaffair
GROUP BY c
ORDER BY c;
```

---

## Recréer une card via l'API Metabase

> Méthode utilisée pendant la session — utile si une card est supprimée et que tu veux la recréer rapidement par script.

### Pré-requis

Être connecté à Metabase dans un navigateur (cookie de session). Ouvrir la console F12 sur n'importe quelle page Metabase et exécuter :

```javascript
fetch('/api/card', {
  method: 'POST',
  credentials: 'include',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    name: 'KPIs IA - Descriptif Sommaire (SQL)',  // ← change selon la card
    description: 'Description ici…',
    collection_id: 17,                              // ← collection KPI IA
    dataset_query: {
      database: 2,                                  // ← S+ database
      type: 'native',
      native: {
        query: `SELECT ... ton SQL ici ...`,
        'template-tags': {}
      }
    },
    display: 'table',
    visualization_settings: {},
    type: 'question'
  })
})
.then(r => r.json())
.then(d => console.log('Created card', d.id));
```

### Modifier une card existante (PUT)

Même payload que ci-dessus mais `method: 'PUT'` et URL `'/api/card/<ID>'`.

### Tester l'output d'une card

```javascript
fetch('/api/card/138/query/json', {
  method: 'POST',
  credentials: 'include',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({})
})
.then(r => r.json())
.then(d => console.log('Rows:', d.length, 'First:', d[0]));
```

---

## Endpoints API pour n8n

Pour fetcher les datasets depuis n8n (binary streaming pour éviter l'OOM sur les gros fichiers) :

| Endpoint | Format | Usage |
|---|---|---|
| `POST /api/card/{id}/query/json` | JSON array | À utiliser dans n8n HTTP Request node avec **Response Format = File** (binaire) |
| `POST /api/card/{id}/query/csv` | CSV | Alternative si n8n préfère le CSV |
| `POST /api/card/{id}/query` | JSON Metabase brut | Inclut les métadonnées Metabase (verbeux, déconseillé) |

L'auth se fait via :
- Cookie de session Metabase (si même navigateur connecté)
- OU header `X-Metabase-Session: <session-token>` (à générer via `POST /api/session` avec login/password)
- OU header `X-API-Key: <api-key>` (à générer dans Metabase Admin → API keys)

### Exemple n8n HTTP Request node

```
Method:           POST
URL:              https://metabase.btp-force.cloud/api/card/138/query/json
Authentication:   Header → X-API-Key: <ta-clé>
Response Format:  File  ← CRUCIAL pour éviter l'OOM
Body:             {} (ou laisser vide)
```

Ensuite, le binary peut être uploadé tel quel sur Supabase Storage.

---

*Dernière mise à jour : 22 mai 2026*
