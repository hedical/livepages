// ============================================================================
// tools/n8n-milo-depot.js — code du nœud « Fusionner le relevé » du workflow
// n8n « KPIs IA — Dépôt Milo Assistant » (webhook kpis-ia-milo).
//
// Le nœud reçoit le relevé (milo_releve.json, produit par tools/milo-releve.js)
// et l'historique actuel du bucket (absent au premier dépôt), les fusionne avec
// KPIMilo.mergeHistorique — dont le code source est RECOPIÉ ici, pour que n8n
// et la page appliquent exactement la même règle — puis rend le fichier
// milo_assistant.json à déposer.
//
//     node tools/n8n-milo-depot.js          → imprime le code du nœud
//
// Le jeton partagé n'est PAS ici (repo public) : il vit dans le nœud
// « Contrôler le relevé » du workflow, à lire via get_workflow_details.
// ============================================================================

const KPIMilo = require('../shared/milo.js');

// Plancher de garde : un historique qui perdrait des jours est refusé (un
// relevé mal copié ne doit jamais effacer le passé).
function fusionnerPourDepot(historiqueTexte, releve) {
    const fusionner = KPIMilo.mergeHistorique;
    let historique = null;
    if (historiqueTexte) {
        try { historique = JSON.parse(String(historiqueTexte).replace(/^﻿/, '')); } catch (e) { historique = null; }
        if (!historique || historique.type !== 'milo-historique') historique = null;
    }
    const avant = historique ? historique.jours.length : 0;
    const apres = fusionner(historique, releve);
    if (apres.jours.length < avant) throw new Error('La fusion perdrait des jours (' + avant + ' → ' + apres.jours.length + ')');
    return { historique: apres, joursAvant: avant, joursApres: apres.jours.length };
}

// Code autonome du nœud n8n (mode runOnceForAllItems). Entrée : l'item du nœud
// « Lire l'historique » (corps texte de milo_assistant.json, ou erreur 400/404
// au premier dépôt) ; le relevé vient du nœud « Contrôler le relevé ».
function nodeCode() {
    return [
        '// Généré par tools/n8n-milo-depot.js — ne pas modifier à la main.',
        'const mergeHistorique = ' + KPIMilo.mergeHistorique.toString() + ';',
        'const KPIMilo = { mergeHistorique };',
        'const fusionnerPourDepot = ' + fusionnerPourDepot.toString() + ';',
        'const releve = $(\'Contrôler le relevé\').first().json.releve;',
        'const lu = $input.first().json;',
        '// Lecture brute : n8n range le corps texte sous `data`. Seul un fichier ABSENT',
        '// (premier dépôt) autorise à repartir de zéro : toute autre erreur de lecture',
        '// arrête tout, sans quoi l\'historique serait écrasé par ce seul relevé.',
        'if (lu && lu.error) {',
        '  const msg = JSON.stringify(lu.error);',
        '  if (!/not.?found|404/i.test(msg)) throw new Error(\'Lecture de l\\\'historique impossible : \' + msg);',
        '}',
        'const texte = lu && !lu.error && typeof lu.data === \'string\' ? lu.data : (lu && lu.type === \'milo-historique\' ? JSON.stringify(lu) : null);',
        'if (lu && !lu.error && texte === null) throw new Error(\'Historique illisible : réponse inattendue du bucket\');',
        'const r = fusionnerPourDepot(texte, releve);',
        'const buf = Buffer.from(JSON.stringify(r.historique), \'utf8\');',
        'return [{',
        '  json: { joursAvant: r.joursAvant, joursApres: r.joursApres, releves: r.historique.releves.length, maj: r.historique.maj },',
        '  binary: { data: await this.helpers.prepareBinaryData(buf, \'milo_assistant.json\', \'application/json\') }',
        '}];',
    ].join('\n');
}

if (require.main === module) {
    process.stdout.write(nodeCode() + '\n');
} else {
    module.exports = { fusionnerPourDepot, nodeCode };
}
