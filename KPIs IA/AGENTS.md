# KPIs IA — consignes de développement

Tableau de bord statique (HTML + JS sans build), publié sur livepages (repo public). Les données
arrivent par URLs signées du webhook n8n (workflow « ROI Global ») : jamais d'URL de bucket en dur.

## Ajouter ou modifier un module IA (une « brique »)

Le catalogue `KPIAdoption.catalogue` ([shared/adoption.js](shared/adoption.js)) est la seule liste
des modules. Un module se déclare à deux endroits, pas plus :

1. une entrée dans le catalogue (`id`, `label`, `filiale`, `source`, `events`) ;
2. sa lecture dans `CATALOGUE_SOURCES` ([shared/sources.js](shared/sources.js)) : variables d'URL
   du webhook et fonction de lecture.

Les pages qui chargent par `loadCatalogueSources` + `KPIAdoption.sourcesFor` le reçoivent sans
modification : **agencesCT**, **adoption-agences** (et la popup Utilisateurs d'index, qui lit le
catalogue). `methode-adoption` liste les modules depuis le catalogue.

Pages transverses qui chargent encore leurs sources à la main : à mettre à jour séparément
tant qu'elles ne sont pas migrées (liste tenue dans `EXEMPT` de [tests/pages.test.js](tests/pages.test.js)) :

- `app.js` (index) : chargement source par source dans `loadData` ;
- `retention.js` : liste à la main, en retard sur le catalogue ;
- `explorer-chats.js` : périmètre chats seulement.

Pages propres à une brique (analyse-cctp, analyse-geotechnique, descriptif, chat-*, expert-*…) :
à créer ou modifier pour la brique elle-même.

Après tout changement de brique, vérifier aussi : `shared/copil.js` + `copil-ia.js` (COPIL),
`shared/costs.js` (gains), `MODULE_COLORS` de `copil-ia.js` et d'`agencesCT.js` (couleur du module).

## Tests

```bash
node --test tests/
```

`prepare-upload.ps1` relance les tests (liste explicite : y ajouter tout nouveau fichier de test)
et refuse de packager si l'un échoue. `tests/pages.test.js` échoue si un module du catalogue n'a pas de source déclarée, si une page
transverse lit plusieurs sources de modules à la main sans exemption motivée, ou si une page
qui charge par le catalogue n'inclut pas `utils → sources → adoption → cctp-rict` avant son script.

## Conventions

- Modules partagés chargés en `<script>` classiques, dans l'ordre `shared/utils.js` →
  `shared/sources.js` → `shared/adoption.js` → `shared/cctp-rict.js` → script de page.
- Population cible = contrôleurs seuls (carte 136, colonne `Controleurs`) : au dénominateur
  comme au numérateur.
- SPS partage le domaine `@btp-consultants.fr` : il est isolé par sa source, jamais par le domaine.
- Déploiement : `prepare-upload.ps1` puis dépôt sur livepages.
