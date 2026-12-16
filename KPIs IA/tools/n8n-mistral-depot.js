// ============================================================================
// tools/n8n-mistral-depot.js — code du nœud « Fusionner le relevé » du workflow
// n8n « KPIs IA — Dépôt Mistral » (webhook kpis-ia-mistral).
//
// Même mécanique que le dépôt Milo : le nœud reçoit le relevé (contrôlé par
// « Contrôler le relevé ») et l'historique actuel du bucket, les fusionne avec
// KPIMistral.mergeHistorique — dont le code source est RECOPIÉ ici — et rend
// mistral_usage.json à déposer.
//
//     node tools/n8n-mistral-depot.js          → imprime le code du nœud
//
// Le jeton partagé n'est PAS ici (repo public).
// ============================================================================

const KPIMistral = require('../shared/mistral.js');

function fusionnerPourDepot(historiqueTexte, releve) {
    const fusionner = KPIMistral.mergeHistorique;
    let historique = null;
    if (historiqueTexte) {
        try { historique = JSON.parse(String(historiqueTexte).replace(/^﻿/, '')); } catch (e) { historique = null; }
        if (!historique || historique.type !== 'mistral-historique') historique = null;
    }
    const avant = historique ? historique.mois.length : 0;
    const apres = fusionner(historique, releve);
    if (apres.mois.length < avant) throw new Error('La fusion perdrait des mois (' + avant + ' → ' + apres.mois.length + ')');
    return { historique: apres, moisAvant: avant, moisApres: apres.mois.length };
}

function nodeCode() {
    return [
        '// Généré par tools/n8n-mistral-depot.js — ne pas modifier à la main.',
        'const mergeHistorique = ' + KPIMistral.mergeHistorique.toString() + ';',
        'const KPIMistral = { mergeHistorique };',
        'const fusionnerPourDepot = ' + fusionnerPourDepot.toString() + ';',
        'const releve = $(\'Contrôler le relevé\').first().json.releve;',
        'const lu = $input.first().json;',
        '// Seul un fichier ABSENT (premier dépôt) autorise à repartir de zéro.',
        'if (lu && lu.error) {',
        '  const msg = JSON.stringify(lu.error);',
        '  if (!/not.?found|404/i.test(msg)) throw new Error(\'Lecture de l\\\'historique impossible : \' + msg);',
        '}',
        'const texte = lu && !lu.error && typeof lu.data === \'string\' ? lu.data : null;',
        'if (lu && !lu.error && texte === null) throw new Error(\'Historique illisible : réponse inattendue du bucket\');',
        'const r = fusionnerPourDepot(texte, releve);',
        'const buf = Buffer.from(JSON.stringify(r.historique), \'utf8\');',
        'return [{',
        '  json: { moisAvant: r.moisAvant, moisApres: r.moisApres, mois: releve.mois, organisation: releve.organisation || \'AnalyzTech\', coutEur: releve.coutEur, complet: releve.complet, maj: r.historique.maj },',
        '  binary: { data: await this.helpers.prepareBinaryData(buf, \'mistral_usage.json\', \'application/json\') }',
        '}];',
    ].join('\n');
}

if (require.main === module) {
    process.stdout.write(nodeCode() + '\n');
} else {
    module.exports = { fusionnerPourDepot, nodeCode };
}
