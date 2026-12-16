# AnalyzTech - KPIs IA Groupe BTP Consultants

Tableau de bord d'analyse des données d'utilisation des fonctionnalités IA déployées dans l'entreprise.

## Fonctionnalités

- **Indicateurs généraux** :
  - Utilisation totales des fonctionnalités IA
  - Gain total estimé en heures
  - Nombre total d'utilisateurs

- **Indicateurs par fonctionnalité** :
  - Descriptif sommaire des travaux
  - Auto Contacts
  - Comparateur d'indices

- **Filtres** :
  - Filtrage par période (date de début et date de fin)
  - Filtrage par agence

## Utilisation

Ouvrez simplement le fichier `index.html` dans votre navigateur web. Aucune installation ou serveur n'est nécessaire !

### Option 1 : Double-clic
Double-cliquez sur le fichier `index.html` pour l'ouvrir dans votre navigateur par défaut.

### Option 2 : Serveur local (optionnel)
Si vous rencontrez des problèmes avec les requêtes CORS, vous pouvez utiliser un serveur HTTP local :

```bash
# Avec Python 3
python -m http.server 8000

# Avec Python 2
python -m SimpleHTTPServer 8000

# Avec Node.js (npx)
npx http-server

# Avec PHP
php -S localhost:8000
```

Puis ouvrez `http://localhost:8000` dans votre navigateur.

## Structure des données

Les données sont récupérées depuis un bucket Supabase et filtrent automatiquement les affaires contenant "YIELD" dans le numéro de contrat.

## Technologies

- HTML5
- CSS3 (Tailwind CSS via CDN)
- JavaScript (Vanilla JS)
- Aucune dépendance externe requise (sauf Tailwind CDN)

## Fichiers

- `index.html` : Structure HTML du tableau de bord
- `app.js` : Logique JavaScript pour le traitement des données et l'affichage
- `pilotage-ia.html` / `pilotage-ia.js` : Page « Pilotage économique » (coût, budget, retour)
- `copil-ia.html` / `copil-ia.js` : Page « COPIL IA » (adoption mensuelle, hausses et baisses, par grand métier)
- `claude-ia.html` / `claude-ia.js` : Page « Claude » (adoption, production, skills et fonctionnalités Claude, Team Groupe et Pôle PPI)
- `shared/claude.js` : Composition des indicateurs Claude, vue par Team ou réunie (namespace `KPIClaude`, testé par `tests/claude.test.js`)
- `shared/copil.js` : Calcul des indicateurs COPIL et cibles (namespace `KPICopil`)
- `autocontact-sps.html` / `autocontact-sps.js` : Page « Autocontact SPS » (contacts créés dans BTP Force)
- `analyse-cctp.html` / `analyse-cctp.js` : Page « Analyse CCTP vs Référentiel » (card Metabase 160)
- `tools/n8n-cctp-analyztech.js` : Code du nœud n8n « CCTP AnalyzTech » qui écrit `analyse_cctp_at.json` (analyses CCTP lancées dans AnalyzTech, testé par `tests/cctp-at.test.js`)
- `tools/csv-to-autocontact-sps.js` : Convertit un export CSV du backoffice BTP Force en `autocontact_sps.json` (fichier Supabase de la brique SPS)
- `milo-assistant.html` / `milo-assistant.js` : Page « Milo · Assistant » (relevés de la console Milo, spécialité Assistant)
- `shared/milo.js` : Lecture du tableau de bord de la console Milo, fusion des relevés, agrégats (namespace `KPIMilo`)
- `tools/milo-releve.js` : Convertit le texte du tableau de bord Milo en `milo_releve.json` à déposer
- `tools/n8n-milo-depot.js` : Génère le code du nœud n8n « Fusionner le relevé » (dépôt Milo)
- `shared/utils.js` : Module partagé (parsing CSV/JSON, dates, prédicats métier, constantes)
- `shared/costs.js` : Module de calcul économique (registre, relevés OpenRouter, KPIs, projection)
- `shared/last-update.js` : Date de dernière mise à jour des données sous le titre de chaque page (namespace `KPILastUpdate`, voir « Date de mise à jour des données »)
- `shared/analyztech-tailwind.js`, `shared/analyztech-theme.css`, `shared/analyztech-theme.js`, `shared/analyztech-wordmark*.svg` : Habillage charte AnalyzTech (voir « Charte AnalyzTech »)
- `tests/utils.test.js`, `tests/costs.test.js` : Tests des modules partagés
- `README.md` : Documentation du projet

## Développement

### Charte AnalyzTech (habillage de toutes les pages)

Toutes les pages suivent la guideline AnalyzTech V1.0 : six couleurs (Digital White
`#FFFDF6`, Off White `#F8F5EB`, Stone Grey `#B6B9AD`, Graphite `#595959`, Black `#1A1A1A`,
Compliant Green `#BAF266`), sans ombre ni dégradé, police Inter Tight (substitut web de
KMR Apparat), logo `shared/analyztech-wordmark.svg` en en-tête.

L'habillage ne touche pas aux calculs : il tient dans quatre fichiers partagés.

| Fichier | Rôle |
|---|---|
| `shared/analyztech-tailwind.js` | redirige **toutes** les palettes Tailwind vers la charte — y compris les classes que les scripts écrivent dans le HTML généré. Nuances 50–300 claires, 500–950 foncées : un `bg-x-50 text-x-700` reste lisible |
| `shared/analyztech-theme.css` | composants (`at-btn`, `at-card`, `at-field`, `at-hero`, `at-title`, `at-num`, `at-back`, `at-logo`), badges `bg-x-100 text-x-800`, jauges, couleurs inline des profils d'adoption |
| `shared/analyztech-theme.js` | recolore les graphiques Chart.js à leur construction (sous-classe de `Chart`) : couleurs de la charte pour les graphes à peu de séries (≤ 2 courbes, ≤ 4 séries de barres) ; au-delà, **palette catégorielle de 8 teintes** validée daltonisme (exception assumée à la charte, pour la lisibilité), puis texture au-delà de 8. Un graphe déjà dessiné avec cette palette (COPIL IA) est laissé tel quel ; courbes de référence en graphite pointillé ; camemberts colorés par entité |
| `shared/analyztech-wordmark*.svg` | logo officiel (noir ; blanc cassé pour fond noir) |

**Ordre de chargement obligatoire** dans le `<head>` :

```html
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600&display=swap">
<link rel="stylesheet" href="shared/analyztech-theme.css">
<script src="https://cdn.tailwindcss.com"></script>
<script src="shared/analyztech-tailwind.js"></script>           <!-- juste après Tailwind -->
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
<script src="shared/analyztech-theme.js"></script>              <!-- juste après chart.js -->
```

Une nouvelle page peut donc garder ses classes Tailwind habituelles : elles sortent aux
couleurs de la charte. Pour les surfaces, préférer les jetons `paper`, `off`, `stone`,
`graphite`, `ink`, `compliant` et les composants `at-*`. Combinaisons autorisées par la
charte : noir sur Off White, noir sur Stone Grey, Off White sur Graphite, Off White sur noir,
vert sur noir, noir sur vert — jamais de vert en texte sur fond clair.

### Page Claude (`claude-ia.html`)

Page accessible depuis la tuile « Claude » (tag « Tous », dernière de la grille
des fonctionnalités, visible quel que soit le filtre filiale). Elle lit
`claude_kpis.json` (URL signée `CLAUDE_KPIS_URL`), sans autre source.

**Chaîne d'alimentation**, chaque lundi :

1. une tâche planifiée Claude (Claude in Chrome, compte `hedi.calabrese@databuildr.com`,
   admin des deux organisations) télécharge, pour la Team Groupe puis le Pôle PPI,
   trois exports de la console Claude (Analytique) : Membres > Tout voir > Exporter
   en CSV (30 j), Skills > Tout voir > Télécharger le CSV (30 j), Claude Code >
   Utilisation > Télécharger le CSV (mois en cours) ;
2. elle envoie chaque fichier au webhook n8n `kpis-ia-claude-exports` (workflow
   « KPIs IA — Dépôt exports Claude », en-tête `x-kpis-token`) ;
3. le workflow range le CSV dans `DataFromMetabase/claude/<groupe|ppi>/` (copie
   datée + `_latest`) et met à jour `claude_kpis.json` : une entrée par Team et par
   jour de dépôt, sections `membres`, `skills`, `fonctionnalites`.

Les CSV contiennent noms et e-mails : ils restent dans le bucket privé et ne
passent jamais par ce dépôt public. `claude_kpis.json` ne porte que des agrégats,
plus le top 20 des utilisateurs (lu derrière le mot de passe, comme les autres pages).

L'export console n'offre que des fenêtres de 30, 60 ou 90 jours : la page montre
des fenêtres glissantes de 30 jours relevées chaque semaine, et l'évolution
compare deux relevés successifs.

### Date de mise à jour des données (`shared/last-update.js`)

Chaque page de données affiche sous son titre « Données mises à jour le … ».
C'est la date des **fichiers du bucket** (en-tête `Last-Modified` des URLs
signées, c.-à-d. l'heure d'écriture par n8n), pas celle de l'ouverture de la
page. Le module enveloppe `window.fetch` : aucune page n'a à le câbler. La date
affichée est la plus récente des fichiers lus ; l'infobulle donne le détail
fichier par fichier (utile pour repérer une source qui ne se rafraîchit plus).

À charger dans le `<head>`, **avant** le script de page. Pour placer le texte
ailleurs que sous le `h1`, prévoir un élément `id="data-updated-at"`. La page
COPIL IA, qui ne charge rien, reçoit la date par l'instantané du tableau de bord
(`dataUpdatedAt`). Non chargé sur `methode-adoption.html` et
`explorer-comparaisons.html` (pas de données).

### Module partagé (`shared/utils.js`)

Toute fonction pure dupliquée entre plusieurs pages doit vivre dans `shared/utils.js`
(namespace global `KPI`). Les pages qui l'utilisent le chargent AVANT leur script :

```html
<script src="shared/utils.js"></script>
<script src="ma-page.js"></script>
```

Les fonctions locales des pages délèguent au module (même nom, même signature) pour
ne pas casser les call sites existants. Pages migrées : `index.html` (app.js),
`descriptif.html`, `retention.html`, `analyse-ao.html`.

Constantes métier centralisées : `KPI.DESCRIPTIF_TYPE`, `KPI.AO_MODULE_START_DATE`
(mise en place du module Analyse AO : 06/06/2026 — les marchés détectés avant sont exclus).

### Pilotage économique (`pilotage-ia.html`)

Page macro, accessible depuis le bouton « Pilotage économique » de l'en-tête du
dashboard. Elle croise la **dépense IA réelle** avec les **gains déjà calculés**.
Calculs **globaux, niveau groupe** : aucune ventilation par fonctionnalité.

Toute la logique de calcul vit dans `shared/costs.js` (namespace `KPICosts`),
testée en Node. `pilotage-ia.js` ne fait que charger, orchestrer et peindre.

**Ordre de chargement obligatoire** :

```html
<script src="shared/utils.js"></script>
<script src="shared/costs.js"></script>
<script src="pilotage-ia.js"></script>
```

#### Sécurité : la clé OpenRouter ne doit jamais entrer dans ce repo

Ces pages sont déployées vers un repo **public** (`hedical/livepages`). Une clé
dans du JS navigateur serait publiquement lisible, et une clé Management
OpenRouter peut **créer et supprimer des clés** du compte.

La clé vit donc **uniquement dans les credentials n8n**. Le front ne lit qu'un
fichier de relevés déjà signé, et ne contacte jamais `openrouter.ai`.

#### Les trois sources de dépense

| Source | Périmètre |
|---|---|
| **API OpenRouter** (via n8n → bucket → URL signée `OPENROUTER_USAGE_URL`) | fait foi pour l'inférence, sur tout mois qu'elle couvre — mais seulement à partir du jour où le job tourne |
| **Exports CSV « total usage »** (déposés dans le bucket, signés par n8n → `OPENROUTER_EXPORT*`) | rattrapent l'inférence *antérieure* au job — le seul moyen de récupérer le passé. Source **partagée** : tous les postes voient la même chose |
| **Les mêmes exports importés à la main** dans la page | dépannage avant que le bucket ne soit câblé. Local à un navigateur, et **écarté** s'il double un export du bucket |
| **Registre saisi** (`localStorage`) | tout le hors-inférence (infra, OCR, licences) **et** l'inférence des mois qu'aucune des deux autres sources ne couvre |

Les deux premières sources se **cumulent** sans double comptage : ce sont des
séries de clés distinctes, et le moteur ne compte que des *deltas*. Le premier
relevé d'une clé pose une référence et n'est jamais compté comme de la dépense —
même si son cumulé vaut déjà plusieurs milliers de dollars.

**Règle anti-double-comptage** : sur un mois couvert par l'API, une ligne de
registre de catégorie `inference` est exclue du total **et signalée dans l'UI**
(bandeau « Lignes exclues du total »). Jamais silencieusement.

Le `totalCostInDollars` des briques chat/expert n'entre **jamais** dans le total.
Il n'est pas non plus affiché comme « écart » : en calcul globalisé, il couvre 8
briques sur 15, donc le comparer à la dépense OpenRouter totale produirait un
faux écart égal au coût des autres briques.

#### Contrainte d'historique OpenRouter

`GET /api/v1/keys` (Management key) retourne `usage` (cumulé) et
`usage_daily/weekly/monthly`. **Il n'existe aucun endpoint d'historique.**
`usage_monthly` est remis à zéro le 1er du mois UTC : une exécution n8n manquée
en fin de mois perdrait le mois définitivement, sans aucun signal.

Le job relève donc **`usage` cumulé chaque jour** et **empile** les relevés dans
`openrouter_usage.json` (lecture-modification-écriture, **jamais d'écrasement** :
le fichier *est* l'historique). La dépense mensuelle est calculée par **delta de
cumulé**, réparti au prorata du temps sur les mois traversés — insensible aux
relevés manquants, et sans le décalage d'un jour qu'introduirait une affectation
au seul mois de la borne haute.

Format attendu de chaque relevé (les alias `ts`/`date`, `usage`/`usageCumule`
sont tolérés, comme les 4 enveloppes de données du projet) :

```json
[ { "ts": "2026-08-24T00:05:00Z", "keyName": "prod", "usageCumule": 2400 } ]
```

Conséquences assumées :
- les mois **antérieurs** au démarrage du job sont irrécupérables *par API* → à rattraper par l'export CSV (ci-dessous), ou à défaut à saisir dans le registre ;
- toute clé dont le **premier relevé** est à un cumulé non nul fait marquer *son* mois d'entrée en scène comme incomplet — pas le premier mois toutes clés confondues, sans quoi une série complète plus ancienne serait accusée à tort. La page tait ce signalement quand l'historique importé couvre déjà le mois ;
- une **baisse** du cumulé (clé recréée, rotation) est traitée comme un redémarrage de compteur, jamais comme un delta négatif, et remontée en anomalie.

#### Rattraper l'historique par l'export CSV

L'API ne sert que le cumulé de l'instant, mais le tableau de bord OpenRouter
sait exporter la dépense **jour par jour** : *Activity → Export CSV*, colonnes
`date__day, model, total_usage`. C'est le seul chemin vers le passé.

Deux chemins, le même parseur derrière :

- **le bucket** (en place) : l'export est déposé, signé par n8n, et lu par la
  page au chargement — tout le monde voit la même chose ;
- **l'import local** : section « Registre des coûts et réglages » → **Historique
  OpenRouter** → *Importer un export CSV*. Utile pour travailler avant le
  câblage n8n, mais ne vaut que pour ce navigateur.

La conversion est faite par `KPICosts.parseOpenRouterCsv` :

- les lignes sont agrégées **par jour**, toutes lignes de modèles confondues ;
- un relevé est émis pour **chaque** jour de la plage, jours sans dépense
  compris, avec une **ancre à 0** au début du premier jour ;
- le relevé de la journée `D` porte l'instant `D+1 à 00:00 UTC`. Chaque delta
  couvre donc exactement `]D, D+1]`, un intervalle qui ne franchit jamais une
  frontière de mois : l'attribution mensuelle est **exacte**, sans prorata.

#### Organisation des fichiers dans le bucket

**Un fichier par période, jamais « le plus récent gagne ».** La page additionne
*tous* les exports qu'on lui donne ; elle n'en choisit pas un. Prendre seulement
le plus récent perdrait tout ce que cet export ne couvre pas — et un export
demandé sur 12 mois glissants finira, avec le temps, par ne plus atteindre le
début de l'historique.

La règle est donc : des fichiers **disjoints**, à noms **stables**, un par ère ou
par année.

```
DataFromMetabase/
  explorer_total_usage_ancien-compte.csv   (figé : ce compte est fermé)
  explorer_total_usage_2026.csv            (remplacé par un export plus frais)
  explorer_total_usage_2027.csv            (le jour où l'export ne remonte plus assez loin)
```

Rafraîchir = **remplacer** le fichier de la période concernée, jamais en ajouter
un second qui la recouvre. Chaque fichier garde son nom, donc l'URL signée dans
n8n ne change pas.

Deux garde-fous couvrent les erreurs de manipulation :

- deux exports de **même plage et même total** (deux variables n8n sur le même
  fichier, ou un import local doublant le bucket) : le second est **écarté** du
  calcul et signalé. Deux comptes distincts ne produisent pas le même total au
  centime sur la même plage ;
- un recouvrement **partiel** est ambigu — deux comptes réellement actifs en même
  temps ont bien dépensé les deux. Il est donc **signalé mais pas corrigé** : au
  lecteur de retirer un fichier si c'est un doublon.

#### Câblage n8n des exports

✅ **Fait le 25/08/2026** (workflow « ROI Global », `nBkh9nC95rvreM3P`) :
`explorer_total_usage_2025-2026.csv` est le **17ᵉ** path signé, mappé sur
`OPENROUTER_EXPORT_2026`. Signé à **12 h** comme les autres, régénéré à chaque
authentification.

Pour ajouter un export (autre compte, autre année) — même mécanique que les 16
autres fichiers, sans rien de nouveau côté front :

1. Déposer l'export dans le bucket (`DataFromMetabase/`).
2. Ajouter son path au nœud **`Sign URLs`**.
3. Ajouter le mapping au nœud **`Build signed response`**, sous un nom qui
   **commence par `OPENROUTER_EXPORT`** :

   ```
   const OPENROUTER_EXPORT_ANCIEN = '<url signée>'
   const OPENROUTER_EXPORT_2026   = '<url signée>'
   ```

La page ramasse **toute** variable dont le nom commence par `OPENROUTER_EXPORT`,
par ordre alphabétique. Ajouter une année ou un ancien compte = **une ligne** de
plus dans n8n, sans toucher au code.

> **Durée de vie des jetons.** Toujours passer par `Sign URLs` (12 h, régénéré
> à chaque authentification). Un export signé « à la main » pour un an expirerait
> **en silence** : la page afficherait simplement une dépense d'inférence plus
> faible, sans erreur visible.

> **`update_workflow` n'écrit qu'un BROUILLON.** Sur cette instance, `versionId`
> (brouillon) et `activeVersionId` (production) sont distincts : sans
> `publish_workflow`, les webhooks continuent de servir l'ancienne version, sans
> aucun signal. Après toute modification, vérifier que `versionId ===
> activeVersionId`.

Le format est reniflé, pas déduit du nom : un export CSV rangé par erreur sous
`OPENROUTER_USAGE_URL` (la variable des relevés JSON du job) est lu quand même.
Mieux vaut lire un fichier mal rangé que d'afficher une page vide.

**Plusieurs exports coexistent, et c'est le cas normal.** Une migration de
compte OpenRouter laisse deux exports disjoints, chacun avec son propre compteur
cumulé. Chaque import reçoit donc sa **propre clé** (`import:csv1`, `import:csv2`,
…) et le moteur traite les séries indépendamment : jamais de faux delta au moment
de la bascule d'un compte à l'autre. Les imports sont listés un par un dans la
page, chacun retirable séparément.

Le **réimport du même fichier** est refusé (même plage *et* même total) : c'est
le seul chevauchement qui serait à coup sûr un double comptage. Deux exports qui
se recouvrent réellement sont, eux, additionnés — deux comptes actifs en même
temps ont bien dépensé les deux — mais le bandeau le signale explicitement.

L'historique importé vit dans `localStorage['kpi_openrouter_historique']` — donc
**local à ce navigateur**, comme le registre. Pour le partager, deux options :
convertir le CSV en `openrouter_usage.json` et le déposer dans le bucket (la
page le lira par `OPENROUTER_USAGE_URL`), ou réimporter le CSV sur chaque poste.

**Recouvrement avec le job** : `parseOpenRouterCsv` accepte `{ dateMin, dateMax }`
(bornes incluses). Quand le job tourne, borner l'import à la veille de son
démarrage — sinon la période commune serait comptée deux fois. Aucun garde-fou
automatique ne le fait pour ce cas-là : les deux sources s'additionnent par
construction.

> Les données de dépense ne partent **jamais** vers GitHub : `openrouter_usage.json`
> et `*usage*.csv` sont exclus de `.gitignore` **et** de `prepare-upload.ps1`
> (`robocopy /MIR` emporterait sinon tout fichier posé dans le dossier, et la
> cible du déploiement est un repo **public**).

#### Relevé quotidien OpenRouter (en service depuis le 16/12/2026)

Workflow n8n « KPIs IA — Relevé quotidien OpenRouter » (`zAZdI8qCg8Mxyv2x`), chaque nuit à
1 h 05 (Paris) : `GET /api/v1/keys?include_disabled=true` avec la clé **Management**
(credential Header Auth « OpenRouter Managment (KPIs IA) », jamais dans le repo), un relevé
`{ ts, keyName: "or:<hash>", nom, usageCumule }` par clé, **ajouté** à
`DataFromMetabase/openrouter_usage.json` (jamais d'écrasement ; seul un fichier absent autorise
à repartir de zéro), signé par ROI Global sous `OPENROUTER_USAGE_URL`. `keyName` = hash de la
clé, stable si elle est renommée.

**Raccord avec l'export CSV** : l'export (`OPENROUTER_EXPORT_2026`) est **figé** au
16/12/2026 15:46 UTC ; le premier relevé (référence, non compté) date du 16/12/2026 15:57 UTC.
Les 11 minutes entre les deux ne sont comptées nulle part. Le webhook de dépôt
`kpis-ia-openrouter-export` (`QO1sT1gDIkFNnO8B`) refuse désormais tout export qui dépasse le
16/12/2026 : un export plus long compterait deux fois la dépense commune.

Constat qui a mené ici (16/12/2026) : le relevé quotidien n'avait jamais été construit, et
Pilotage IA s'arrêtait au dernier export manuel (25/08). L'export a été rafraîchi
(Activity → Explore → Daily, depuis le 14/04/2026) avant le premier relevé.

#### Mistral : relevé mensuel de la console (depuis le 16/12/2026)

Usage **direct** de l'API Mistral (OCR aujourd'hui) — les modèles Mistral appelés via
OpenRouter sont déjà dans la dépense OpenRouter. Pas d'API de coût sans clé Admin, réservée
aux plans **Enterprise** : le coût se relève chaque mois dans la console.

1. Ouvrir la vue Coûts sur le mois, bornes à minuit heure de Paris exprimées en UTC, par ex. :
   `https://admin.mistral.ai/organization/usage?view=costs&from=2026-11-30T23:00:00.000Z&to=2026-12-31T23:00:00.000Z`
   (l'export CSV de la console ne donne que des pages, jamais des euros).
2. Copier le texte de la page **avec la ligne `URL: …`** (elle donne la période) dans un
   fichier hors du repo, puis `node tools/mistral-releve.js "<texte>.txt"` → `mistral_releve.json`
   (refuse une période à cheval sur deux mois et un détail qui ne rejoint pas le total).
3. Dépôt sur « KPIs IA — Dépôt Mistral » (`nxkxNJmPklcChdHo`, webhook POST `kpis-ia-mistral`,
   en-tête `x-kpis-token`, jeton dans le nœud « Contrôler le relevé ») :
   `curl -X POST -H "x-kpis-token: <jeton>" -F "file=@mistral_releve.json;filename=mistral_releve.json" https://databuildr.app.n8n.cloud/webhook/kpis-ia-mistral`
4. Fusion dans `DataFromMetabase/mistral_usage.json` (un mois complet l'emporte sur un
   partiel), signé `MISTRAL_USAGE_URL`. Pilotage IA l'ajoute comme fournisseur « Mistral »
   (catégorie OCR) et **écarte** toute ligne de registre dont le fournisseur est Mistral sur
   un mois relevé, en le signalant.

Relever le mois écoulé dans les premiers jours du mois suivant ; un relevé en cours de mois
est accepté (partiel) et sera remplacé par le relevé complet.

#### Câblage n8n (réalisé le 16/12/2026, voir ci-dessus)

1. **Cron quotidien** → `GET https://openrouter.ai/api/v1/keys`, en-tête
   `Authorization: Bearer <Management key>` stockée en **credential n8n**.
2. Pour chaque clé, produire `{ ts, keyName, usageCumule }` à partir de
   `name` et `usage`.
3. **Lire** `openrouter_usage.json` du bucket, **concaténer** les nouveaux
   relevés, **réécrire**. Ne jamais écraser : le fichier est l'historique.
4. Ajouter le path au nœud `Sign URLs` et le mapping
   `OPENROUTER_USAGE_URL` au nœud `Build signed response` du webhook
   `passwordROI`. La règle de tolérance existante s'applique : un fichier non
   signé donne une page sans inférence, pas un webhook cassé.

À faire au plus tôt — mais le passé n'est plus en jeu : l'export CSV le rattrape.

L'export du compte actuel démarre au **14/04/2026** (0,31 $ ce jour-là, une
journée d'amorçage) bien qu'il ait été demandé depuis le 23/08/2025 : ce n'est
pas une limite de rétention, c'est une **migration de compte**. La dépense
antérieure vit dans l'export de l'ancien compte, à importer en second — d'où le
support de plusieurs exports.

Ce qui reste en jeu sans le job, c'est la **fraîcheur** : l'historique importé
est figé à la date de l'export, et il faut réexporter à la main pour l'actualiser.

#### Schéma du registre

```js
// localStorage['kpi_couts_ia']
{ id, mois: '2026-08',
  categorie: 'inference' | 'infra' | 'licence' | 'ocr' | 'autre',
  fournisseur, libelle,
  montant,                  // strictement positif
  devise: 'EUR' | 'USD',
  nature: 'fixe' | 'variable' }

// localStorage['kpi_params_macro']
{ masseSalarialeAnnuelle, budgetAnnuelIA, tauxUsdEur,
  effectifOverride,         // null = effectif de population_cible.csv
  caGroupe, heuresAnnuelles }
```

**Limite assumée** : cette saisie est locale au navigateur. Elle n'est ni
partagée entre utilisateurs ni sauvegardée côté serveur, et un vidage de cache
l'efface. D'où l'export/import JSON, qui sert aussi de chemin de migration vers
un `couts_externes.csv` du bucket (pattern `population_cible.csv`) le jour où la
saisie doit devenir collective.

#### Instantané des gains

Le ratio de levier et le coût par heure gagnée ont besoin des heures gagnées et
des utilisateurs actifs. Plutôt que de recharger les 15 sources, `app.js` publie
en fin de `loadData()` un instantané compact (`publishGainsSnapshot`) dans
**`sessionStorage['kpi_snapshot_gains']`** :

```js
{ generatedAt, effectif,
  byMonth: { '2026-08': { hours, users } },   // users = uniques du mois
  totalUsersAllTime }
```

Il est toujours calculé **sans filtre** (date, filiale, direction, agence sont
neutralisés puis restaurés), pour que la page macro reçoive le périmètre groupe.

`sessionStorage` et non `localStorage` : effacé à la fermeture de l'onglet, donc
aucune donnée d'usage ne persiste sur le disque. **Corollaire : le lien de
l'en-tête navigue dans le même onglet** (pas de `target="_blank"`, un nouvel
onglet ne partagerait pas le `sessionStorage`). Instantané absent ⇒ ces deux
KPIs affichent « — », le reste de la page fonctionne.

#### Une dépense à zéro n'est pas « gratuit »

Quand aucun coût n'est relevé sur la période, tous les ratios dérivés affichent
« — » et non « 0 € ». Un « 0 € par heure gagnée » se lirait comme une conclusion
(l'IA ne coûte rien) alors que l'information réelle est une absence de donnée.
Même logique pour le bandeau de complétude, qui énonce en permanence ce que la
période couvre réellement et ce qui manque.

### Autocontact SPS (`autocontact-sps.html`)

Brique SPS alimentée par le backoffice **BTP Force** (`admin.btp-force.cloud/contacts`),
qui est l'application des SPS : **tout ce qui sort de cette plateforme est SPS**, y
compris les lignes en `@btp-consultants.fr` dont l'agence ou le service ressemble à du
CT. Ici la source EST le marqueur de BU — contrairement aux briques chat/expert, aucun
filtre n'est à appliquer sur les lignes.

**Récupération de la donnée.** Le bouton « Exporter en CSV » du backoffice ne tape aucun
endpoint CSV : il construit le fichier dans le navigateur à partir de l'API AppSync.

| | |
|---|---|
| Endpoint | `https://w6fjlldi3nawlgb4i3al37hrqi.appsync-api.eu-west-1.amazonaws.com/graphql` |
| Opération | `listContactTrackings(from, to, limit, nextToken)` — pagination **obligatoire** par `nextToken` (partition mensuelle), `limit: 1000` |
| Auth | header `authorization: <IdToken Cognito>` (pas d'API key) — User Pool `eu-west-1_b0AeJKfau`, app client `1qh8cppe612crcn8p4g8hi9vqe` |
| Dates | bornes en UTC depuis l'heure de Paris (`du` 00:00 locale → `T22:00:00.000Z` la veille) |

**Alimentation : Supabase, comme les autres briques.** Le fichier `autocontact_sps.json`
vit dans le bucket `DataFromMetabase`, est signé par le webhook `passwordROI` sous le nom
`AUTOCONTACT_SPS_URL` (12 h) et lu par la page — aucune URL de bucket en dur. La seule
différence avec les autres briques : **le fichier est déposé à la main**, parce que
l'extraction n'est pas automatisable sans compte de service Cognito. Le bouton
« Rafraîchir les données » du dashboard ne le régénère donc pas.

Cycle de mise à jour, tant que l'API n'est pas ouverte :

1. exporter le CSV depuis `admin.btp-force.cloud/contacts` (choix des dates) ;
2. `node tools/csv-to-autocontact-sps.js "<ancien export.csv>" "<nouvel export.csv>"` —
   les exports sont fusionnés et dédoublonnés sur `Contact - id`, le dernier cité l'emportant
   (passer du plus ancien au plus récent). Un nouvel export n'a donc à couvrir que la période
   depuis le précédent, avec un chevauchement : le dernier jour d'un export est souvent partiel ;
3. remplacer `autocontact_sps.json` dans le bucket `DataFromMetabase` — à la main, ou par le
   workflow n8n « KPIs IA — Dépôt Autocontact SPS » (webhook POST `kpis-ia-autocontact-sps`,
   en-tête `x-kpis-token`, champ multipart `file` nommé `autocontact_sps.json`). Le jeton est
   dans le nœud « Contrôler le fichier » du workflow, jamais dans ce dépôt public. Le workflow
   refuse un fichier hors format ou de moins de 1 000 lignes, pour ne pas effacer l'historique
   avec un export tronqué.

Le script de conversion produit **exactement la forme des items GraphQL** `listContactTrackings` :
le jour où l'accès API est ouvert, n8n produit le même fichier, et ni la page ni le webhook
ne bougent. Le parser de la page accepte de toute façon les deux formats (CSV du backoffice
séparé par `;` et JSON).

> **Le bucket est public.** Le script de conversion ne recopie donc PAS les colonnes
> nominatives des contacts externes (nom, prénom, email, téléphone, fonction, qualité, id) :
> la page ne compte que des volumes, elle n'en a pas besoin. Les exports bruts
> (`btpforce_contacts*.csv`) et le JSON converti restent hors du repo (`.gitignore` +
> `prepare-upload.ps1`), comme toutes les données du projet.

**Comptage.** `proposedCount` est porté par le **livrable**, pas par la ligne de contact :
le sommer ligne à ligne le multiplierait par le nombre de contacts créés. Il est donc
dédoublonné par `deliverableId` (même réflexe que la brique Géotech). Le gain en temps
reprend l'hypothèse de l'Autocontact CT : 90 s par contact créé via l'IA.


**Intégration au dashboard.** La tuile « Auto Contacts / BTP Consultants SPS » est calquée sur celle de
BTP Consultants — mêmes indicateurs, dans le même ordre : utilisations, contacts générés par IA,
total de contacts, utilisateurs uniques. La page détail reprend de même les quatre cartes de
`autocontact.html`, et y ajoute les deux indicateurs propres à BTP Force (contacts proposés
dédoublonnés, taux de retenue). Elle pointe vers la page détail ; `app.js` charge `AUTOCONTACT_SPS_URL` (source optionnelle : son
absence n'empêche pas le chargement) et marque chaque ligne `bu: 'SPS'`, ce qui suffit à
`getFilteredData` pour l'exclure de la filiale « BTP Consultants » et la rattacher à
« BTP Consultants SPS ». La brique alimente : le compteur d'utilisations (une affaire touchée
par l'IA = une utilisation, comme l'Autocontact CT), les utilisateurs uniques du Groupe
(seuls ceux qui ont créé un contact **via l'IA**), le gain total (`SECONDS_PER_CONTACT`, même
hypothèse que l'Autocontact CT), le poste « Auto SPS » du détail de gain et du graphe mensuel
empilé, les jauges d'objectifs, l'instantané `pilotage-ia` et la modale « Utilisateurs actifs »
(feature « Auto-contact (SPS) »). Elle n'alimente PAS les filtres direction/agence ni le
tableau d'adoption par agence : les agences SPS (« Agence Nantes ») ne portent pas le même
code que les agences CT (`NACT`), comme pour les briques chat/expert SPS.

Au passage : `initializeFeatureCards` ne cherchait qu’un id `<carte>-count`. Les deux tuiles
Auto Contacts affichent des « utilisations » (`<carte>-ops`) : elles n’étaient rattachées à aucun
élément et échappaient donc au filtre filiale. Un repli sur `-ops` les y soumet comme les autres.

### Milo · Assistant (`milo-assistant.html`)

Usage de l'assistant Milo, spécialité « Assistant » : échanges, erreurs, tâches programmées,
note, temps de réponse et coût du modèle, jour par jour. **Agrégats seulement** : la console ne
donne aucun échange nominatif exploitable ici, donc Milo n'entre **pas** dans le catalogue des
modules (ni note d'adoption, ni taux par agence). Tuile « Milo · Assistant » sur l'index.

La console (`milo-console.groupe-btp-consultants.fr`) est rendue côté serveur derrière le SSO,
sans export ni API : on en relève le **texte**, et elle ne montre que 30 jours glissants.
L'historique se construit donc relevé après relevé :

1. Console Milo → Tableau de bord → Spécialité « Assistant » → Afficher ; copier tout le texte
   de la page dans un fichier **hors du repo** (il porte le nom de la personne connectée).
2. `node tools/milo-releve.js "<texte>.txt" --le <instant ISO du relevé>` → `milo_releve.json`
   (contrôle : la somme des jours doit rejoindre la carte « échanges »).
3. Dépôt sur le workflow n8n « KPIs IA — Dépôt Milo Assistant » (webhook POST `kpis-ia-milo`,
   en-tête `x-kpis-token`, jeton lisible dans le nœud « Contrôler le relevé ») :
   `curl -X POST -H "x-kpis-token: <jeton>" -F "file=@milo_releve.json;filename=milo_releve.json" https://databuildr.app.n8n.cloud/webhook/kpis-ia-milo`
4. Le workflow fusionne le relevé dans `DataFromMetabase/milo_assistant.json`
   (`KPIMilo.mergeHistorique`, recopiée dans le nœud par `tools/n8n-milo-depot.js`), signé par
   « ROI Global » sous `MILO_ASSISTANT_URL`.

Règle de fusion : le premier et le dernier jour d'une fenêtre sont **partiels** ; un jour
complet l'emporte toujours sur un partiel, et à statut égal le relevé le plus récent gagne.
Relever au moins une fois toutes les 4 semaines pour ne pas laisser de trou.

**Coût** : la colonne « Milo » du tableau des coûts couvre toutes les spécialités visibles
(l'Assistant en fait ~97 %) et elle est **déjà facturée par OpenRouter**. Pilotage IA l'affiche
comme une part de l'inférence OpenRouter (« Dont Milo »), jamais comme un coût en plus.

### Analyse CCTP vs Référentiel (`analyse-cctp.html`)

Brique **qualité** avec un **gain de temps estimé** (pas de gain €) : l'IA confronte le CCTP
au référentiel réglementaire, mission par mission (L, P1, F, PV…), et produit des avis
Favorable / Suspendu / Défavorable. Ouverture à tous les utilisateurs S+ le 12/10/2026.

**Source** : card Metabase **160** (`AIDeliverable` type `CCTP_VS_REFERENTIEL`) → n8n
→ `analyse_cctp.json` → URL signée `ANALYSE_CCTP_URL`. Détail du schéma et du SQL dans
`metabase-queries.md`. Une ligne = une analyse. Les avis (~150 KB de `longResult` par
livrable) sont **agrégés en SQL** : le front ne reçoit que des compteurs.

**Parsing et agrégats partagés** dans `shared/utils.js` (`KPI.parseCctpPayload`,
`KPI.aggregateCctp`) et utilisés à la fois par la tuile du dashboard et par la page détail.
La colonne `Missions` contient des virgules et Metabase l'exporte entre guillemets : le
parseur passe par `KPI.parseFullCSV`, pas par le split naïf des briques AnalyticEvent.

KPIs affichés :

- **Analyses** : livrables `COMPLETED`. Les `ERROR` sont affichés à part (« lancements en erreur ») ;
- **Affaires, agences, utilisateurs** : l'utilisateur est l'**utilisateur réel** (arbitrage du
  30/10/2026) : la personne qui a injecté les avis dans S+ (event `Create Notice From AI CCTP`,
  colonne `Injecteurs` de la card 160), même sur l'affaire d'un collègue ; sans injection, le
  chargé d'affaires (`SubAffair.userId`), car `AIDeliverable` ne porte pas l'auteur du lancement.
  La règle vit dans `KPI.cctpUsageEvents`, partagée par la page, le total du dashboard, la note
  d'adoption (`shared/adoption.js`) et le COPIL (une requête par analyse) ;
- **Avis** : total (avec le nombre de « critiques » en sous-titre), part défavorable + suspendu, répartition par mission ;
- **Avis repris dans S+** (unité = l'avis) : par analyse, le plus grand entre les notices injectées
  (events `Create Notice From AI CCTP`, tracés depuis le 25/09/2026) et les avis statués à
  l'injection (`metadata.assignedStatusByCctpAvisId`) — une notice = un avis repris ;
- **Analyses exploitées dans S+** (unité = l'analyse) : au moins un avis repris, ou un rapport
  créé depuis l'analyse (`metadata.reportId`).

**Deux canaux : S+ et AnalyzTech** (05/11/2026). Des contrôleurs lancent l'analyse directement
dans AnalyzTech, hors S+. Ces analyses viennent de `analyse_cctp_at.json` (URL signée
`ANALYSE_CCTP_AT_URL`, optionnelle), écrit par le nœud n8n « CCTP AnalyzTech »
(`tools/n8n-cctp-analyztech.js`, détail dans `metabase-queries.md`, section « CCTP AnalyzTech »).
Les lignes ont les colonnes de la card 160 plus `Source = 'AT'`, `ProjectId`, `ProjectName` ;
`KPI.parseCctpRows` pose `item.source` (`'SPLUS'` ou `'AT'`). Les deux bases sont distinctes
(aucun livrable commun, vérifié le 05/11/2026) : on additionne sans dédoublonner.

- **Page CCTP** : filtre « Canal » (Tous / AnalyzTech / S+, `KPI.filterCctpBySource`) appliqué à
  toute la page sauf la section RICT (propre à S+) ; section « Canal d'utilisation »
  (`KPI.cctpSourceSplit`) : part des analyses et des utilisateurs par canal (AT seul, les deux,
  S+ seul), sur période / DR / agence, **quel que soit** le filtre Canal ; graphique d'évolution
  empilé par canal ; colonne « Canal » dans les dernières analyses ; « dont N AT » par agence.
- **Adoption hebdomadaire** (page CCTP, `KPI.cctpWeeklyActivity`) : pendant à la semaine de
  l'« Adoption mensuelle » du COPIL. Utilisateurs actifs de la semaine (lundi → dimanche, mêmes
  utilisateurs réels que le COPIL via `KPI.cctpUsageEvents`) ÷ contrôleurs du périmètre
  (`population_cible.csv` : agence choisie, sinon ses agences de la DR, sinon tout le CT), en
  courbes Tous / S+ / AnalyzTech. Suit DR et agence, ignore la période et le filtre Canal.
  Panneau : dernière semaine complète (± vs la précédente), nouveaux utilisateurs, semaine en
  cours (partielle, en pointillés) et **4 semaines glissantes** face à la cible du COPIL
  (`KPICopil.CIBLES.adoption`, > 50 %) — la cible est mensuelle, elle ne se lit pas sur une semaine.
- **Affaire** côté AT = le projet AnalyzTech (`KPI.cctpDossier` : contrat, sinon `AT:<projet>`).
- **Utilisateur** côté AT = la personne qui a lancé l'analyse (`createdByUserId`), sinon le
  propriétaire du projet. **Agence et DR** : reprises de la même personne dans S+ (analyses,
  injecteurs, rédacteurs de RICT — `KPI.cctpAttachAgencies`) ; une personne inconnue de S+ reste
  sans agence (comptée dans les totaux, pas dans le tableau par agence).
- **Exploitation, avis repris, déchet, gain** : notions S+ seules. Les taux se rapportent aux
  analyses / avis S+ (`operationsSplus`, `avisSplus`) ; en filtre AnalyzTech, « sans objet ».
- **Dashboard (tuile, gains, popup Utilisateurs), COPIL et page Adoption** : les analyses AT sont
  fusionnées dans les données CCTP (« Tous »), sans distinction de canal.

L'analyse compte dans le total « utilisations » du dashboard (1 analyse = 1 utilisation) et dans
les utilisateurs uniques. La page détail s'ouvre en mode « Depuis le début » : la brique a démarré
le 17/09/2026, et le mois en cours n'en montrerait qu'une fraction.

**Gain de temps** :

```
heures gagnées = avis repris dans S+ × minutes par avis ÷ 60
```

- **Seuls les avis repris dans S+ comptent**, pas les avis émis : un avis que personne ne reprend
  n'a remplacé aucun travail. Le gain suit donc les filtres de période, DR et agence.
- **Minutes par avis** : 3,86 par défaut (`KPI.CCTP_GAIN.minutesParAvis`) =
  **90 min par affaire** (`minutesParAffaire`) ÷ **~23,3 avis moyens par affaire**, moyenne relevée
  depuis le lancement officiel du 12/10/2026 (`dateLancement`). Les 23,3 avis ne sont pas stockés :
  `KPI.cctpAvisParAffaireCalibrage()` les déduit des deux constantes, qui restent ainsi cohérentes.
- L'encadré « D'où viennent les … min par avis ? » affiche ce calibrage, puis la moyenne
  **recalculée en direct** (`KPI.cctpAvisParAffaire`, toutes données depuis le 12/10, filtres
  ignorés) et les minutes par avis qu'elle donnerait à 90 min par affaire : si l'écart se creuse,
  c'est le signal pour recalibrer.
- **Modifiable** via le bouton « Paramètres » de la section. Le réglage est stocké dans
  `localStorage['cctp_parameters']`, donc **propre à chaque navigateur**, comme celui du descriptif.
  Une valeur personnalisée est signalée sous l'encadré. Revenir au défaut efface la clé.
- **Intégré au gain total du dashboard** (`calculateGains` dans `app.js`, constante
  `MINUTES_PER_AVIS_CCTP`) : carte « Gain total », poste « CCTP » du détail, série « Analyse CCTP »
  du graphe mensuel empilé, jauges d'objectifs, instantané `pilotage-ia` et heures CT du COPIL.
  Les avis repris sont attribués au **mois de l'analyse**. Le dashboard utilise **toujours la valeur
  par défaut** : le réglage personnalisé de la page est local à un navigateur, et le laisser modifier
  le total ferait afficher deux gains différents à deux postes. Pour changer l'hypothèse pour tout le
  monde, modifier `KPI.CCTP_GAIN.minutesParAvis`.

**Adoption dans les RICT** (card 161, `shared/cctp-rict.js`, namespace `KPICctpRict`) : on
compare, RICT par RICT, ce que l'IA a produit avec ce que le chargé d'affaires a mis dans son
rapport. Taux de recours (analyse lancée avant diffusion), part IA du rapport (adoption rapportée
au maximum accessible), taux d'utilisation des avis IA et déchet par mission. Les définitions, les
limites (un avis IA réécrit à la main compte comme humain) et le SQL sont dans
`metabase-queries.md`, card 161. Le module est partagé avec la page Adoption :
`KPICctpRict.groupBy(items, i => i.author)` donne le taux d'usage par rédacteur,
`i => i.authorAgency` par agence.

**RICT en cours** (card 161, `Statut = EN_COURS`) : RICT non diffusés, créés ou modifiés depuis le
12/10, ou contenant des avis IA. Les tableaux par agence (page Adoption) et par rédacteur (popup
Utilisateurs) affichent **RICT diffusés / RICT en cours / Total**, avec une ligne de total ; les
taux (recours, part IA, utilisation) restent calculés sur les seuls RICT diffusés. Un rédacteur
qui injecte des avis IA dans un brouillon n'est donc plus invisible.

Deux déchets coexistent sur la page, chacun nommé : celui des **analyses exploitées** (card 160,
toutes dates : avis non repris ÷ avis générés) et celui **dans les RICT** (card 161 : avis IA émis
avant diffusion et absents du RICT diffusé, décomposé en « injectés puis supprimés » et
« jamais injectés », ventilé par mission).

### COPIL IA (`copil-ia.html`)

Page de décision du COPIL IA, accessible par le bouton « COPIL IA » de l'en-tête (même
onglet, comme la page Pilotage). Elle est lue par un agent qui fait la mise en forme du
deck : ce n'est pas une page par fonctionnalité (les pages dédiées existent pour ça),
mais une vue des hausses et des baisses pour décider. Tous les chiffres affichés sont
aussi publiés en JSON (bloc « Données du mois » et `window.COPIL_DATA`).

Décision du COPIL de septembre 2026 : les modules ne sont plus pilotés en heures gagnées.
Grands métiers : **pôle Conformité** = CT, SPS, Diag ; **PPI** = Citae (Nextiim et MBAcity
ne sont pas encore tracés).

- **Adoption mensuelle** : utilisateurs actifs du mois ÷ population du métier — mensuelle
  et non cumulée, pour voir un mois qui décroche. CT = effectif de `population_cible.csv` ;
  les autres populations sont dans `KPICopil.POPULATIONS` (`null` tant que non renseignées :
  l'adoption s'affiche alors en nombre d'utilisateurs, jamais en % d'un dénominateur inventé) ;
- **Systématisation** : parmi les utilisateurs actifs du mois, part de *leurs* dossiers du
  mois traités avec le module (ex. : 80 CT ont fait un descriptif IA ; ils ont émis 281 RICT,
  dont 169 avec l'IA → 60 %). Mesurable seulement quand la source porte aussi les dossiers
  traités **sans** IA : Descriptif RICT, Autocontact CT, Autocontact SPS. Pas l'analyse CCTP ;
- **Requêtes par utilisateur** : usages du mois ÷ utilisateurs actifs (usage libre = messages).

Usage libre : une série « chat + expert » par métier, plus son détail **Chat projet** et
**Expert technique** (`kind: 'libre-detail'`, `parent` = la série d'ensemble), pour voir
lequel des deux tire une variation. Le détail n'entre pas dans le total du métier.

Descriptif RICT : le seuil de 100 mots retenu en COPIL s'applique aux dossiers **et** aux
utilisateurs — d'où un nombre d'utilisateurs qui peut différer de la tuile du dashboard.

Contenu : synthèse du mois · adoption CT, tous modules et par module, avec la **cible
d'adoption globale** (> 50 % fin 2026 ; décidée pour l'analyse CCTP, retenue pour l'ensemble) ·
utilisateurs actifs par métier en petits multiples (échelle propre, sinon le volume CT
écrase les autres) · carte des hausses et baisses sur 6 mois (5 indicateurs) · variations à
expliquer · systématisation · messages par utilisateur de l'usage libre · heures pour mémoire.

**Variations** : détectées par seuils fixes (`KPICopil.FLUCTUATION` : ±20 % sur un volume,
±10 points sur un taux, base ≥ 5), **sans LLM**. La page ne stocke aucun commentaire :
l'explication est rédigée par l'agent ou en séance.

**Données** : `app.js` publie en fin de `loadData()` l'instantané
`sessionStorage['kpi_snapshot_copil']` (`publishCopilSnapshot`, filtres neutralisés par
`withFiltersCleared`, agrégats seulement, aucun email), avec une série par module et une
par métier (tous modules, un utilisateur compté une fois par mois). Le calcul est dans
`shared/copil.js` (namespace `KPICopil`, testé par `tests/copil.test.js`), qui porte aussi
les **cibles** : 772 h / mois et 9 256 h / an (source unique, reprise par les jauges du
dashboard) et la cible d'adoption (cible intermédiaire fin mars à fixer, affichée comme telle).

### Tests

```bash
node --test tests/utils.test.js
```

```bash
node --test tests/copil.test.js
```

```bash
node --test tests/costs.test.js
```

Aucune dépendance requise (Node >= 18). À lancer avant tout commit touchant
`shared/utils.js` ou `shared/costs.js`. `prepare-upload.ps1` bloque déjà le
packaging si les tests échouent.

### Git

Les secrets (`cred sf.txt`, `.env`) et les données de test (`sample_ao_data.json`)
sont exclus via `.gitignore` et ne doivent JAMAIS être committés.

## Notes

- L'application fonctionne entièrement côté client
- Les données sont récupérées depuis Supabase via l'API publique
- Aucune installation de dépendances n'est requise
- Compatible avec tous les navigateurs modernes
