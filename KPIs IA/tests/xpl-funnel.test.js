// Tests du code des nœuds n8n « Fenêtres funnel » / « Fusion funnel »
// (tools/n8n-xpl-funnel.js) : découpage mensuel de l'appel Apex et fusion.
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../tools/n8n-xpl-funnel.js');

test('monthlyWindows — mois contigus, du départ au mois suivant inclus', () => {
    const w = F.monthlyWindows(new Date('2026-11-20T05:00:00Z'), '2025-11-01');
    assert.equal(w[0].from, '2025-11-01');
    assert.equal(w[0].to, '2025-12-01');
    assert.deepEqual(w[w.length - 1], { from: '2026-12-01', to: '2027-01-01' });
    assert.equal(w.length, 14);
    for (let i = 1; i < w.length; i++) assert.equal(w[i].from, w[i - 1].to);
});

test('monthlyWindows — départ par défaut couvre le premier marché (07/2025)', () => {
    const w = F.monthlyWindows(new Date('2026-11-20T05:00:00Z'));
    assert.ok(w[0].from <= '2025-07-01');
});

test('mergeFunnel — dédoublonne à la frontière et trie par date décroissante', () => {
    const a = { count: 2, data: [{ marcheId: 'm2', dateDetection: '2026-02-01T00:00:00.000Z', leads: [] }, { marcheId: 'm1', dateDetection: '2026-01-15T10:00:00.000Z', leads: [] }] };
    const b = { count: 2, data: [{ marcheId: 'm3', dateDetection: '2026-02-20T08:00:00.000Z', leads: [{ id: 'l1' }] }, { marcheId: 'm2', dateDetection: '2026-02-01T00:00:00.000Z', leads: [] }] };
    const r = F.mergeFunnel([a, b], 2);
    assert.equal(r.count, 3);
    assert.deepEqual(r.data.map(m => m.marcheId), ['m3', 'm2', 'm1']);
    assert.equal(r.data[0].leads.length, 1);
});

test('mergeFunnel — une fenêtre manquante ou invalide : rien (pas de funnel tronqué)', () => {
    const ok = { count: 0, data: [] };
    assert.equal(F.mergeFunnel([ok], 2), null);
    assert.equal(F.mergeFunnel([ok, { error: 'x' }], 2), null);
    assert.equal(F.mergeFunnel([], 0).count, 0);
});
