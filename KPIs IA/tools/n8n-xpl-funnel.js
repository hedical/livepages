// ============================================================================
// tools/n8n-xpl-funnel.js — code des nœuds n8n « Fenêtres funnel » et
// « Fusion funnel » (workflow « ROI Global »), qui écrivent `analyse_ao.json`.
//
// Ce fichier est la source de vérité : on le colle tel quel dans les DEUX nœuds
// Code (mode « Run Once for All Items »). Le nœud reconnaît son rôle à la forme
// de ce qu'il reçoit. Hors n8n ($input absent), il exporte ses fonctions pures
// pour les tests (tests/xpl-funnel.test.js).
//
// Pourquoi : la classe Apex XPLFunnelRestApi (GET /services/apexrest/xpl/funnel)
// lit tous les marchés, puis leurs leads, opportunités et propriétaires, dans UNE
// transaction. Salesforce y plafonne la lecture à 50 000 lignes. Au-delà,
// l'appel échoue (« Too many query rows: 50001 », depuis le 13/11/2026 :
// ~50 700 marchés). L'API accepte `from` / `to` (dates de détection) : on
// l'appelle donc par mois, soit environ 4 000 marchés par appel, loin du
// plafond.
//
// Chaîne : Get SF Token → Fenêtres funnel (1 item par mois) → Get XPL Funnel
//          (HTTP, 1 appel par item, sortie d'erreur non reliée) → Fusion funnel
//          → Convert to File15 → POST Analyse AO (upsert analyse_ao.json)
//
// Garde-fou : si un seul mois manque (appel en erreur), « Fusion funnel » ne
// sort rien. Le fichier précédent reste en place : on n'écrit jamais de funnel
// tronqué.
// ============================================================================

// Premier mois interrogé. Les marchés commencent en 07/2025 ; un mois de marge.
const START = '2025-06-01';

const iso = d => d.toISOString().slice(0, 10);
const firstOfMonth = (y, m) => new Date(Date.UTC(y, m, 1));

// Fenêtres mensuelles [from, to] de START jusqu'au mois suivant `now` inclus.
// `to` = 1er du mois suivant : l'Apex compare `<=` à minuit, donc les fenêtres
// se touchent à minuit, sans trou. Un marché pile à minuit peut sortir deux
// fois : la fusion dédoublonne.
function monthlyWindows(now, start) {
    const s = new Date((start || START) + 'T00:00:00Z');
    const end = firstOfMonth(now.getUTCFullYear(), now.getUTCMonth() + 2);
    const out = [];
    for (let d = s; d < end; d = firstOfMonth(d.getUTCFullYear(), d.getUTCMonth() + 1)) {
        out.push({ from: iso(d), to: iso(firstOfMonth(d.getUTCFullYear(), d.getUTCMonth() + 1)) });
    }
    return out;
}

// Réponses {count, data} des fenêtres → une réponse {count, data}, au format de
// l'appel unique d'avant : dédoublonnée par marcheId, triée par date de
// détection décroissante. Renvoie null si une fenêtre manque ou est invalide.
function mergeFunnel(payloads, expected) {
    if (!Array.isArray(payloads) || payloads.length !== expected) return null;
    if (payloads.some(p => !p || !Array.isArray(p.data))) return null;
    const byId = new Map();
    payloads.forEach(p => p.data.forEach(m => { if (m && m.marcheId && !byId.has(m.marcheId)) byId.set(m.marcheId, m); }));
    const data = [...byId.values()].sort((a, b) => String(b.dateDetection || '').localeCompare(String(a.dateDetection || '')));
    return { count: data.length, data };
}

if (typeof $input === 'undefined') {
    module.exports = { monthlyWindows, mergeFunnel, START };
} else {
    const items = $input.all();
    const first = (items[0] && items[0].json) || {};
    if (first.access_token && !Array.isArray(first.data)) {
        // « Fenêtres funnel » : jeton Salesforce → un item par mois.
        return monthlyWindows(new Date()).map(w => ({ json: Object.assign({ access_token: first.access_token }, w) }));
    }
    // « Fusion funnel » : réponses réussies de Get XPL Funnel.
    const expected = $('Fenêtres funnel').all().length;
    const merged = mergeFunnel(items.map(i => i.json), expected);
    return merged ? [{ json: merged }] : [];
}
