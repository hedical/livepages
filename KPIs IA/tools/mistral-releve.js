// ============================================================================
// tools/mistral-releve.js — texte de la vue « Coûts » de la console Mistral
// (un mois calendaire) → relevé JSON à déposer.
//
//     node tools/mistral-releve.js "releve.txt" [sortie.json]
//
// 1. Ouvrir, pour le mois voulu (bornes à minuit, heure de Paris, en UTC) :
//    https://admin.mistral.ai/organization/usage?view=costs&from=2026-10-31T23:00:00.000Z&to=2026-11-30T23:00:00.000Z
// 2. Copier tout le texte de la page dans un fichier, en gardant une ligne
//    « URL: <adresse> » (la lecture par Claude dans Chrome la fournit) : c'est
//    elle qui donne la période.
// 3. Lancer ce script, puis déposer le JSON sur le webhook n8n kpis-ia-mistral :
//
//     curl -X POST -H "x-kpis-token: <jeton>" \
//          -F "file=@mistral_releve.json;filename=mistral_releve.json" \
//          https://databuildr.app.n8n.cloud/webhook/kpis-ia-mistral
//
// Le workflow le fusionne dans DataFromMetabase/mistral_usage.json, signé
// MISTRAL_USAGE_URL : Pilotage IA l'affiche comme fournisseur « Mistral ».
// ============================================================================

const fs = require('fs');
const path = require('path');
const KPIMistral = require('../shared/mistral.js');

const [entree, sortieArg] = process.argv.slice(2);
if (!entree) {
    console.error('Usage : node tools/mistral-releve.js "<texte de la vue Coûts>.txt" [sortie.json]');
    process.exit(1);
}
const sortie = sortieArg || path.join(path.dirname(entree), 'mistral_releve.json');
const r = KPIMistral.parseReleve(fs.readFileSync(entree, 'utf8'));
fs.writeFileSync(sortie, JSON.stringify(r, null, 2) + '\n', 'utf8');
console.log('Relevé Mistral ' + r.mois + (r.complet ? ' (mois complet)' : ' (partiel : ' + r.du + ' → ' + r.au + ')')
    + ' : ' + r.coutEur.toFixed(2) + ' €, ' + r.detail.length + ' ligne(s) de détail');
r.detail.forEach(d => console.log('  ' + d.modele + ' · ' + d.composant + ' : ' + d.usage + ' ' + (d.unite || '') + ' → ' + d.coutEur + ' €'));
console.log('→ ' + sortie);
