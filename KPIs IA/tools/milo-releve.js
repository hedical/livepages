// ============================================================================
// tools/milo-releve.js — texte du tableau de bord de la console Milo, filtré
// sur la spécialité Assistant, → relevé JSON à déposer.
//
//     node tools/milo-releve.js "releve.txt" [--le 2026-12-16T15:45:00+01:00] [sortie.json]
//
// 1. Console Milo → Tableau de bord → Spécialité « Assistant » → Afficher.
// 2. Copier tout le texte de la page dans un fichier (hors du repo : il porte
//    le nom de la personne connectée).
// 3. Lancer ce script ; --le = instant du relevé (par défaut : maintenant). Il
//    sert à dater les jours, que la console affiche sans année.
// 4. Déposer le JSON produit (milo_releve.json) sur le webhook n8n
//    kpis-ia-milo : il le FUSIONNE dans DataFromMetabase/milo_assistant.json,
//    que le webhook passwordROI signe sous MILO_ASSISTANT_URL.
//
//     curl -X POST -H "x-kpis-token: <jeton>" \
//          -F "file=@milo_releve.json;filename=milo_releve.json" \
//          https://databuildr.app.n8n.cloud/webhook/kpis-ia-milo
//
// Le relevé ne contient que des agrégats : aucun e-mail, aucun message.
// ============================================================================

const fs = require('fs');
const path = require('path');
const KPIMilo = require('../shared/milo.js');

const args = process.argv.slice(2);
let le = null;
const iLe = args.indexOf('--le');
if (iLe >= 0) { le = args[iLe + 1]; args.splice(iLe, 2); }
const [entree, sortieArg] = args;
if (!entree) {
    console.error('Usage : node tools/milo-releve.js "<texte du tableau de bord>.txt" [--le <ISO>] [sortie.json]');
    process.exit(1);
}
const sortie = sortieArg || path.join(path.dirname(entree), 'milo_releve.json');

const releve = KPIMilo.parseReleve(fs.readFileSync(entree, 'utf8'), { le: le || undefined });
fs.writeFileSync(sortie, JSON.stringify(releve, null, 2) + '\n', 'utf8');

const t = KPIMilo.totaux(KPIMilo.mergeHistorique(null, releve));
console.log('Relevé ' + releve.specialite + ' du ' + releve.le + ' : ' + releve.jours.length + ' jours ('
    + releve.fenetre.du + ' → ' + releve.fenetre.au + ')');
console.log('  échanges ' + t.echanges + ' (carte : ' + releve.synthese.echanges + ')'
    + ' · erreurs ' + t.erreurs + ' · tâches ' + t.taches
    + ' · coût Milo ' + t.coutMiloUsd.toFixed(2) + ' $ (carte : ' + releve.synthese.coutUsd.total + ' $)');
if (releve.synthese.echanges != null && releve.synthese.echanges !== t.echanges) {
    console.warn('  ATTENTION : la somme des jours ne rejoint pas la carte « échanges » — relire la copie.');
}
console.log('→ ' + sortie);
