// Tests de shared/mistral.js (relevés de la vue « Coûts » de la console
// Mistral), du nœud n8n de dépôt et de la source Mistral de shared/costs.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../shared/mistral.js');
const D = require('../tools/n8n-mistral-depot.js');
const C = require('../shared/costs.js');

// Forme du texte lu sur admin.mistral.ai/organization/usage?view=costs (extrait).
function page(from, to, total, lignes) {
    return [
        'Title: Usage - Admin - Mistral',
        'URL: https://admin.mistral.ai/organization/usage?view=costs&from=' + from + '&to=' + to,
        'HC', 'AnalyzTech', 'Default Workspace', 'Utilisation de l\'organisation',
        'Exporter',
        'Total des requêtes API',
        '12,34 k',
        'Coût total estimé',
        total,
        'Requêtes API', 'Coûts', 'OCR',
        'Coûts des modèles',
        'Usage multiplié par le catalogue de prix correspondant de l\'organisation',
        total,
        'Modèle', 'Composant', 'Zone / niveau', 'Usage', 'Prix unitaire', 'Coût',
    ].concat(lignes, [lignes.length / 6 + ' résultats']).join('\n');
}
const NOV = page('2026-10-31T23:00:00.000Z', '2026-11-30T23:00:00.000Z', '232,05€', [
    'mistral-ocr-latest', 'pages / mistral-ocr-4', 'global / standard', '58,39 k', '0,0034€ / page', '198,51€',
    'mistral-ocr-latest', 'pages / mistral-ocr-4-annotation', 'global / standard', '7,89 k', '0,00425€ / page', '33,54€',
]);

test('parseReleve — mois complet, total, requêtes et détail', () => {
    const r = M.parseReleve(NOV, { le: '2026-12-16T17:00:00Z' });
    assert.equal(r.mois, '2026-11');
    assert.equal(r.complet, true);
    assert.equal(r.du, '2026-11-01 00:00');
    assert.equal(r.au, '2026-12-01 00:00');
    assert.equal(r.coutEur, 232.05);
    assert.equal(r.requetes, 12340);
    assert.equal(r.detail.length, 2);
    assert.deepEqual(r.detail[0], {
        modele: 'mistral-ocr-latest', composant: 'pages / mistral-ocr-4', zone: 'global / standard',
        usage: 58390, unite: 'page', prixUnitaireEur: 0.0034, coutEur: 198.51,
    });
});

test('parseReleve — mois en cours (partiel), refus d\'une période sur deux mois', () => {
    const dec = page('2026-11-30T23:00:00.000Z', '2026-12-16T16:21:00.000Z', '286,76€', [
        'mistral-ocr-latest', 'pages / mistral-ocr-4', 'global / standard', '77,96 k', '0,0034€ / page', '265,07€',
        'mistral-ocr-latest', 'pages / mistral-ocr-4-annotation', 'global / standard', '5,1 k', '0,00425€ / page', '21,68€',
    ]);
    const r = M.parseReleve(dec);
    assert.equal(r.mois, '2026-12');
    assert.equal(r.complet, false);
    assert.equal(r.au, '2026-12-16 17:21');
    const deuxMois = page('2026-10-31T23:00:00.000Z', '2026-12-16T16:21:00.000Z', '518,81€', []);
    assert.throws(() => M.parseReleve(deuxMois), /un seul mois/);
});

test('parseReleve — détail incohérent avec le total, ou page étrangère : refus', () => {
    assert.throws(() => M.parseReleve(NOV.replace('198,51€', '100,00€')), /ne rejoint pas le total/);
    assert.throws(() => M.parseReleve('Bonjour'), /Période introuvable/);
});

test('mergeHistorique — un mois complet l\'emporte, la couverture la plus longue sinon', () => {
    const partiel = { type: 'mistral-releve', le: '2026-11-20T10:00:00Z', mois: '2026-11', du: '2026-11-01 00:00', au: '2026-11-20 11:00', complet: false, coutEur: 100, detail: [] };
    const complet = M.parseReleve(NOV, { le: '2026-12-02T08:00:00Z' });
    let h = M.mergeHistorique(null, partiel);
    assert.equal(h.mois[0].coutEur, 100);
    h = M.mergeHistorique(h, complet);
    assert.equal(h.mois[0].coutEur, 232.05);
    assert.equal(M.mergeHistorique(h, partiel).mois[0].coutEur, 232.05); // le partiel ne revient pas
    assert.deepEqual(M.mergeHistorique(h, complet), h);                  // rejouer ne change rien
    assert.deepEqual(M.eurParMois(h), { '2026-11': { eur: 232.05, complet: true, au: '2026-12-01 00:00', organisations: ['AnalyzTech'] } });
});

test('dépôt n8n — fusion et code de nœud autonome', () => {
    const r = M.parseReleve(NOV);
    const premier = D.fusionnerPourDepot(null, r);
    assert.equal(premier.moisApres, 1);
    assert.equal(D.fusionnerPourDepot(JSON.stringify(premier.historique), r).moisApres, 1);
    const code = D.nodeCode();
    assert.match(code, /function mergeHistorique\(historique, releve\)/);
    assert.doesNotMatch(code, /require\(/);
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    assert.doesNotThrow(() => new AsyncFunction('$', '$input', code));
});

test('costs — Mistral s\'ajoute au total et écarte les saisies Mistral du même mois', () => {
    const registre = [
        { id: 'a', mois: '2026-11', categorie: 'ocr', fournisseur: 'Mistral', montant: 200, devise: 'EUR', nature: 'variable' },
        { id: 'b', mois: '2026-10', categorie: 'ocr', fournisseur: 'Mistral', montant: 50, devise: 'EUR', nature: 'variable' },
        { id: 'c', mois: '2026-11', categorie: 'infra', fournisseur: 'Supabase', montant: 25, devise: 'EUR', nature: 'fixe' },
    ];
    const ag = C.aggregateMonthly({ registre, mistral: { '2026-11': { eur: 232.05 } } });
    const nov = ag.parMois['2026-11'];
    assert.equal(nov.mistralEur, 232.05);
    assert.equal(nov.registreEur, 25);
    assert.equal(Math.round(nov.totalEur * 100) / 100, 257.05);
    assert.equal(nov.parFournisseur.Mistral, 232.05);
    assert.equal(nov.lignesIgnorees.length, 1);
    assert.match(nov.lignesIgnorees[0].motif, /console Mistral/);
    assert.equal(ag.parMois['2026-10'].registreEur, 50);  // mois non relevé : la saisie compte
    assert.deepEqual(ag.moisCouvertsMistral, ['2026-11']);
    const s = C.sumRange(ag.parMois, '2026-10', '2026-11');
    assert.equal(Math.round(s.mistralEur * 100) / 100, 232.05);
});

test('organisations — un relevé par mois ET par organisation, additionnés par eurParMois', () => {
    const r = (org, eur, complet) => ({ type: 'mistral-releve', version: 1, le: '2026-12-16T10:00:00.000Z', organisation: org,
        mois: '2026-11', du: '2026-11-01 00:00', au: complet ? '2026-12-01 00:00' : '2026-11-20 00:00', complet, coutEur: eur, requetes: 1, detail: [] });
    // Ancien relevé sans organisation : AnalyzTech par défaut.
    let h = M.mergeHistorique(null, Object.assign(r(null, 232.05, true), { organisation: undefined }));
    h = M.mergeHistorique(h, r('BTPConsultants', 100.5, false));
    assert.equal(h.mois.length, 2);
    h = M.mergeHistorique(h, r('BTPConsultants', 120, true));
    assert.equal(h.mois.length, 2);
    assert.deepEqual(M.eurParMois(h)['2026-11'], { eur: 352.05, complet: true, au: '2026-12-01 00:00', organisations: ['AnalyzTech', 'BTPConsultants'] });
    h = M.mergeHistorique(h, r('AnalyzTech', 50, false));
    assert.equal(h.mois.length, 2); // partiel AnalyzTech ignoré face au complet
});

test('parseReleve — organisation lue au-dessus du titre de la page', () => {
    assert.equal(M.parseReleve(NOV).organisation, 'AnalyzTech');
    assert.equal(M.parseReleve(NOV.replace('\nAnalyzTech\n', '\nBTPConsultants\n')).organisation, 'BTPConsultants');
    assert.equal(M.parseReleve(NOV, { organisation: 'X' }).organisation, 'X');
    assert.throws(() => M.parseReleve(NOV.replace("Utilisation de l'organisation", 'Autre titre')), /Organisation introuvable/);
});
