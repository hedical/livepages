// Tests de shared/milo.js (relevés de la console Milo, spécialité Assistant)
// et du code du nœud n8n de dépôt (tools/n8n-milo-depot.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../shared/milo.js');
const D = require('../tools/n8n-milo-depot.js');

// Extrait synthétique, à la forme du texte copié depuis la console.
const TEXTE = [
    'LECTEUR · … · LES 30 DERNIERS JOURS · ASSISTANT COMPARÉE À L\'ENSEMBLE',
    'Afficher',
    '1 204 · dont 3 sur la page web',
    'échanges',
    'ensemble : 2000 (60 % ici)',
    '4,2 / 5',
    'note moyenne',
    '18,1 s',
    'temps de réponse médian',
    '5 · 9 tâches actives',
    'personnes avec des tâches',
    'Par jour · Assistant',
    'Nombre d\'échanges (lien vers la liste) · temps de réponse médian.',
    'JOUR MILO',
    'sam. 2 janv. 4 · 7,3 s',
    'ven. 1 janv. 600 · 12 s 3 erreurs',
    'jeu. 31 déc. 600 · 13,8 s 1 erreur',
    'Tâches programmées, par jour · Assistant',
    'Exécutions des tâches programmées.',
    'JOUR MILO',
    'sam. 2 janv. 12 · 11 alertes · 1 rien',
    'ven. 1 janv. 47 · 42 alertes · 3 rien 2 en échec',
    'jeu. 31 déc. 8 · 7 alertes · 1 rien',
    'Coût du modèle, par jour',
    'Coût réel facturé par OpenRouter, en dollars. Total : 1 234,50 $.',
    'Par usage : réponses : 1 000,00 $ · tâches programmées : 234,50 $.',
    'Par spécialité : Assistant : 1 200,00 $ · Commerce : 34,50 $.',
    'JOUR TOTAL APEX MILO HORS CONVERSATION',
    'sam. 2 janv. 0,341 $ — 0,341 $ —',
    'ven. 1 janv. 1 011,73 $ 0,467 $ 1 011,26 $ 0,003 $',
    'jeu. 31 déc. 9,97 $ — 9,97 $ —',
].join('\n');

const LE = '2027-01-02T10:00:00+01:00';

test('parseReleve — jours datés à cheval sur deux années, cellules par colonne', () => {
    const r = M.parseReleve(TEXTE, { le: LE });
    assert.equal(r.specialite, 'Assistant');
    assert.deepEqual(r.fenetre, { du: '2026-12-31', au: '2027-01-02' });
    assert.deepEqual(r.jours.map(j => j.jour), ['2026-12-31', '2027-01-01', '2027-01-02']);
    const j1 = r.jours[1];
    assert.equal(j1.echanges, 600);
    assert.equal(j1.tempsMedianS, 12);
    assert.equal(j1.erreurs, 3);
    assert.equal(j1.taches, 47);
    assert.equal(j1.alertes, 42);
    assert.equal(j1.tachesEchec, 2);
    assert.equal(j1.coutMiloUsd, 1011.26);   // colonne MILO, pas TOTAL ni APEX
    assert.equal(r.jours[0].erreurs, 1);      // « 1 erreur » au singulier
    assert.equal(r.jours[2].erreurs, 0);      // pas d'erreur affichée
});

test('parseReleve — cartes de synthèse et coût de la spécialité', () => {
    const s = M.parseReleve(TEXTE, { le: LE }).synthese;
    assert.equal(s.echanges, 1204);
    assert.equal(s.echangesWeb, 3);
    assert.equal(s.echangesEnsemble, 2000);
    assert.equal(s.noteMoyenne, 4.2);
    assert.equal(s.tempsMedianS, 18.1);
    assert.equal(s.personnesAvecTaches, 5);
    assert.equal(s.tachesActives, 9);
    assert.deepEqual(s.coutUsd, { total: 1234.5, specialite: 1200 });
});

test('parseReleve — page non filtrée ou étrangère : refus explicite', () => {
    assert.throws(() => M.parseReleve(TEXTE.replace('Par jour · Assistant', 'Par jour'), { le: LE }), /non filtré/);
    assert.throws(() => M.parseReleve('Bonjour', { le: LE }), /introuvable/);
});

test('mergeHistorique — un jour complet l\'emporte sur un jour partiel', () => {
    const r1 = M.parseReleve(TEXTE, { le: LE });
    const h1 = M.mergeHistorique(null, r1);
    assert.equal(h1.jours.find(j => j.jour === '2027-01-02').partiel, true);
    assert.equal(h1.jours.find(j => j.jour === '2027-01-01').partiel, false);

    // Relevé suivant : le 02/01 est désormais complet, le 01/01 devient le
    // premier jour (partiel) de la nouvelle fenêtre.
    const r2 = {
        type: 'milo-releve', version: 1, le: '2027-01-03T18:00:00.000Z', specialite: 'Assistant',
        fenetre: { du: '2027-01-01', au: '2027-01-03' }, synthese: {},
        jours: [
            { jour: '2027-01-01', echanges: 10, erreurs: 0 },
            { jour: '2027-01-02', echanges: 40, erreurs: 0 },
            { jour: '2027-01-03', echanges: 5, erreurs: 0 },
        ],
    };
    const h2 = M.mergeHistorique(h1, r2);
    const parJour = Object.fromEntries(h2.jours.map(j => [j.jour, j]));
    assert.equal(parJour['2027-01-01'].echanges, 600);  // complet gardé
    assert.equal(parJour['2027-01-02'].echanges, 40);   // partiel remplacé
    assert.equal(parJour['2027-01-02'].partiel, false);
    assert.equal(parJour['2026-12-31'].echanges, 600);  // hors fenêtre : conservé
    assert.equal(h2.releves.length, 2);
    assert.equal(h2.maj, '2027-01-03T18:00:00.000Z');

    // Rejouer le même relevé ne change rien.
    assert.deepEqual(M.mergeHistorique(h2, r2), h2);
});

test('mergeHistorique — refuse un relevé d\'une autre spécialité', () => {
    const h = M.mergeHistorique(null, M.parseReleve(TEXTE, { le: LE }));
    const autre = Object.assign(M.parseReleve(TEXTE, { le: LE }), { specialite: 'Commerce' });
    assert.throws(() => M.mergeHistorique(h, autre), /Spécialité/);
});

test('totaux, coutParMois, parSemaine', () => {
    const h = M.mergeHistorique(null, M.parseReleve(TEXTE, { le: LE }));
    const t = M.totaux(h, '2027-01-01', '2027-01-31');
    assert.equal(t.jours, 2);
    assert.equal(t.echanges, 604);
    assert.equal(t.erreurs, 3);
    assert.equal(t.partiels, 1);
    const c = M.coutParMois(h);
    assert.deepEqual(Object.keys(c), ['2026-12', '2027-01']);
    assert.equal(c['2026-12'].usd, 9.97);
    assert.equal(M.lundi('2027-01-03'), '2026-12-28');
    assert.equal(M.parSemaine(h).length, 1);
    assert.equal(M.parSemaine(h)[0].echanges, 1204);
});

test('lireHistorique — tolère un fichier absent ou étranger', () => {
    assert.equal(M.lireHistorique(''), null);
    assert.equal(M.lireHistorique('{"a":1}'), null);
    const h = M.mergeHistorique(null, M.parseReleve(TEXTE, { le: LE }));
    assert.deepEqual(M.lireHistorique(JSON.stringify(h)), h);
});

test('dépôt n8n — premier dépôt, puis refus d\'une fusion qui perdrait des jours', () => {
    const r = M.parseReleve(TEXTE, { le: LE });
    const premier = D.fusionnerPourDepot(null, r);
    assert.equal(premier.joursAvant, 0);
    assert.equal(premier.joursApres, 3);
    const second = D.fusionnerPourDepot(JSON.stringify(premier.historique), r);
    assert.equal(second.joursApres, 3);
});

test('dépôt n8n — le code du nœud est autonome et embarque la règle de fusion', () => {
    const code = D.nodeCode();
    assert.match(code, /function mergeHistorique\(historique, releve\)/);
    assert.match(code, /Contrôler le relevé/);
    assert.doesNotMatch(code, /require\(/);
    // Le code doit au moins se compiler comme corps de fonction asynchrone.
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    assert.doesNotThrow(() => new AsyncFunction('$', '$input', code));
});
