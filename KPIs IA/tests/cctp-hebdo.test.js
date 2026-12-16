// Tests du module shared/cctp-hebdo.js (adoption CCTP semaine par semaine)
// Lancer :  node --test tests/cctp-hebdo.test.js

const { test } = require('node:test');
const assert = require('node:assert/strict');
const R = require('../shared/cctp-rict.js');
const H = require('../shared/cctp-hebdo.js');

const row = o => Object.assign({ Statut: 'DIFFUSE', AnalysesAvant: 0 }, o);

test('weekOf — lundi de la semaine, comme date_trunc(\'week\')', () => {
    assert.equal(H.weekOf('2026-10-12T08:00:00'), '2026-10-12'); // lundi
    assert.equal(H.weekOf('2026-10-18T23:59:00'), '2026-10-12'); // dimanche
    assert.equal(H.weekOf('2026-10-19'), '2026-10-19');
    assert.equal(H.weekOf('2026-11-01T10:00:00.000'), '2026-10-26');
    assert.equal(H.weekOf(''), null);
});

test('buildStats — périmètre : diffusés depuis le 12/10, en cours exclus, rédacteur et agence', () => {
    const items = R.parseRows([
        row({ ReportId: 'a', DiffusedAt: '2026-10-13T10:00:00', ContractNumber: 'C-CT75-1-', AuthorEmail: 'A@x.fr', AuthorAgence: 'CT75', AuthorDR: 'DR IDF', AnalysesAvant: 1 }),
        row({ ReportId: 'b', DiffusedAt: '2026-10-21T10:00:00', ContractNumber: 'C-CT75-2-', AuthorEmail: 'a@x.fr', AuthorAgence: 'CT75', AuthorDR: 'DR IDF' }),
        // diffusé avant le lancement : hors périmètre
        row({ ReportId: 'c', DiffusedAt: '2026-10-09T10:00:00', ContractNumber: 'C-CT75-3-', AuthorEmail: 'a@x.fr' }),
        // en cours : jamais compté
        row({ ReportId: 'd', Statut: 'EN_COURS', DiffusedAt: '', ContractNumber: 'C-CT75-4-', AuthorEmail: 'a@x.fr', AnalysesAvant: 1 }),
        // sans agence principale : agence de la majorité de ses affaires, DR relevée sur la card
        row({ ReportId: 'e', DiffusedAt: '2026-10-22T10:00:00', ContractNumber: 'C-CT75-5-', AuthorEmail: 'b@x.fr', AnalysesAvant: 1 }),
    ]);
    const s = H.buildStats(items);
    assert.deepEqual(s.semaines, ['2026-10-12', '2026-10-19']);
    assert.equal(s.finDonnees, '2026-10-22');
    assert.equal(s.hasAmount, false);
    assert.equal(s.j7, null);
    const a = s.personnes.find(p => p.email === 'a@x.fr');
    assert.deepEqual(a.sem, { '2026-10-12': [1, 1, 0, 1], '2026-10-19': [1, 0, 0, 0] });
    const b = s.personnes.find(p => p.email === 'b@x.fr');
    assert.equal(b.agence, 'CT75');
    assert.equal(b.dr, 'DR IDF');
});

test('buildStats — RICT créés avant le 12/10 exclus quand CreatedAt est exposé', () => {
    const items = R.parseRows([
        row({ ReportId: 'a', DiffusedAt: '2026-10-13', CreatedAt: '2026-10-01', AuthorEmail: 'a@x.fr' }),
        row({ ReportId: 'b', DiffusedAt: '2026-10-13', CreatedAt: '2026-10-12', AuthorEmail: 'a@x.fr' }),
    ]);
    const s = H.buildStats(items);
    assert.equal(s.hasCreatedAt, true);
    assert.equal(s.exclusAvantDebut, 1);
    assert.deepEqual(s.personnes[0].sem['2026-10-12'], [1, 0, 0, 0]);
});

test('buildStats — indice 0 seulement quand Index est exposé (réindiçages exclus)', () => {
    const items = R.parseRows([
        row({ ReportId: 'a', DiffusedAt: '2026-10-13', AuthorEmail: 'a@x.fr', Index: '0', AnalysesAvant: 1 }),
        row({ ReportId: 'b', DiffusedAt: '2026-10-14', AuthorEmail: 'a@x.fr', Index: '1' }),
        row({ ReportId: 'c', DiffusedAt: '2026-10-15', AuthorEmail: 'a@x.fr', Index: '2' }),
        row({ ReportId: 'd', Statut: 'EN_COURS', DiffusedAt: '', AuthorEmail: 'a@x.fr', Index: '' }),
    ]);
    // Réindiçages écartés dès la lecture ; brouillon sans indice conservé.
    assert.deepEqual(items.map(i => i.reportId), ['a', 'd']);
    assert.equal(items[1].index, null);
    const s = H.buildStats(items);
    assert.equal(s.hasIndex, true);
    assert.deepEqual(s.personnes[0].sem['2026-10-12'], [1, 1, 0, 1]);
    // Ancien fichier sans colonne Index : tout compte.
    const old = H.buildStats(R.parseRows([row({ ReportId: 'a', DiffusedAt: '2026-10-13', AuthorEmail: 'a@x.fr' }), row({ ReportId: 'b', DiffusedAt: '2026-10-14', AuthorEmail: 'a@x.fr' })]));
    assert.equal(old.hasIndex, false);
    assert.equal(old.personnes[0].sem['2026-10-12'][0], 2);
});

test('buildStats — seuil de 500 k€ et 7 derniers jours', () => {
    const items = R.parseRows([
        row({ ReportId: 'a', DiffusedAt: '2026-10-13', AuthorEmail: 'a@x.fr', ForecastAmount: '800000', AnalysesAvant: 1 }),
        row({ ReportId: 'b', DiffusedAt: '2026-10-20', AuthorEmail: 'a@x.fr', ForecastAmount: '500000', AnalysesAvant: 1 }),
        row({ ReportId: 'c', DiffusedAt: '2026-10-21', AuthorEmail: 'a@x.fr', ForecastAmount: '499999', AnalysesAvant: 1 }),
        row({ ReportId: 'd', DiffusedAt: '2026-10-22', AuthorEmail: 'a@x.fr', ForecastAmount: '' }),
    ]);
    const s = H.buildStats(items, { refDay: '2026-10-22' });
    assert.equal(s.hasAmount, true);
    const sem = s.personnes[0].sem;
    // [RICT, avec IA, < 500 k€ (montant vide compris), ≥ 500 k€ avec IA]
    assert.deepEqual(sem['2026-10-12'], [1, 1, 0, 1]);
    assert.deepEqual(sem['2026-10-19'], [3, 2, 2, 1]);
    assert.deepEqual(s.j7, { du: '2026-10-16', au: '2026-10-22', gros: 1, grosIa: 1 });
});

test('serie, entities, redacteurs — cumuls, maille et rédacteurs', () => {
    const personnes = [
        { email: 'a@x.fr', agence: 'CT75', dr: 'DR IDF', sem: { w1: [2, 1, 0, 1], w2: [2, 2, 1, 1] } },
        { email: 'b@x.fr', agence: 'CT92', dr: 'DR IDF', sem: { w1: [2, 0, 2, 0] } },
        { email: 'c@x.fr', agence: 'MCCT', dr: '', sem: { w2: [1, 0, 0, 0] } },
    ];
    const s = H.serie(personnes, ['w1', 'w2']);
    assert.equal(s[0].pctS, 25);
    assert.equal(s[1].pctS, 66.7);
    assert.equal(s[1].pct, 42.9); // 3 / 7
    assert.equal(s[1].pctGros, 50); // 2 / (7 − 3)
    const drs = H.entities(personnes, 'dr', ['w1', 'w2']);
    assert.deepEqual(drs.map(e => [e.k, e.R, e.I]).sort(), [['DR IDF', 6, 3], ['DR Sud Est', 1, 0]]);
    const coll = H.entities(personnes, 'collab', ['w2']);
    assert.equal(coll.length, 2); // b n'a rien diffusé sur la période
    assert.equal(coll.find(e => e.k === 'a@x.fr').nom, 'A');
    const hebdo = H.redacteurs(personnes, ['w1', 'w2'], false);
    assert.deepEqual([hebdo[0].u, hebdo[0].n, hebdo[1].u, hebdo[1].n], [1, 2, 1, 2]);
    const cumul = H.redacteurs(personnes, ['w1', 'w2'], true);
    assert.deepEqual([cumul[1].u, cumul[1].n, cumul[1].tp], [1, 3, 33.3]);
});

test('displayName — prénom et nom, à défaut tirés de l\'adresse', () => {
    assert.equal(H.displayName({ prenom: 'JEAN-MARC', nom: 'DUPONT', email: 'x' }), 'Jean-Marc Dupont');
    assert.equal(H.displayName({ email: 'marie.durand@btp-consultants.fr' }), 'Marie Durand');
});
