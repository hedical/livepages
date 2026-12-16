// ============================================================================
// shared/cctp-hebdo.js — Adoption de l'analyse CCTP, semaine par semaine.
// Calculs de la page adoption-cctp-hebdo.html (courbes par DR, agence,
// rédacteur ; part des RICT précédés d'une analyse IA).
//
// Source : items de la card 161 (KPICctpRict.parsePayload). Périmètre :
//  - RICT DIFFUSÉS depuis le 12/10/2026 (les RICT en cours ne comptent pas) ;
//  - créés depuis le 12/10/2026 quand la card expose CreatedAt ;
//  - indice 0 seulement quand la card expose Index : un réindiçage (indice 1,
//    2…) est un nouveau Report de la même affaire, le compter aussi
//    défavorisait le taux (correction d'Elia, décembre 2026) ;
//  - « avec IA » = au moins une analyse CCTP terminée avant la diffusion
//    (item.avecIa, AnalysesAvant > 0) ;
//  - seuil de 500 k€ sur le montant prévisionnel des travaux quand la card
//    expose ForecastAmount (montant absent = moins de 500 k€).
// Rédacteur = Report.createdById (item.author). Agence : son agence principale
// S+, à défaut celle de la majorité de ses affaires (code du n° d'affaire).
//
// Chargé en <script> classique ; expose le namespace global `KPICctpHebdo`.
// Importable en Node pour les tests.
// ============================================================================

const KPICctpHebdo = (function () {
    'use strict';

    const DEBUT = '2026-10-12';
    const SEUIL = 500000;

    // 'YYYY-MM-DD' de la date d'un texte ISO ('2026-10-20T10:00:00'), ou null.
    function dayOf(text) {
        const s = text === null || text === undefined ? '' : String(text).trim();
        const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (m) return `${m[1]}-${m[2]}-${m[3]}`;
        const d = new Date(s);
        if (!s || isNaN(d)) return null;
        return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    }

    function addDays(iso, n) {
        const d = new Date(iso + 'T12:00:00Z');
        d.setUTCDate(d.getUTCDate() + n);
        return d.toISOString().slice(0, 10);
    }

    // Lundi de la semaine d'une date (même découpage que date_trunc('week') de Postgres).
    function weekOf(text) {
        const day = dayOf(text);
        if (!day) return null;
        const d = new Date(day + 'T12:00:00Z');
        return addDays(day, -((d.getUTCDay() + 6) % 7));
    }

    // Monaco n'a pas de DR dans S+ : rattachée à la DR Sud Est.
    function drOf(p) {
        if (p.dr) return p.dr;
        if (p.agence === 'MCCT' || /^MONACO/i.test(p.ca || '')) return 'DR Sud Est';
        return 'DR non renseignée';
    }

    function _capitalize(t) {
        return String(t).toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
    }

    // « Prénom Nom » ; à défaut, tiré de l'adresse prenom.nom@…
    function displayName(p) {
        if (p.prenom || p.nom) return [p.prenom, p.nom].filter(Boolean).map(_capitalize).join(' ');
        const local = String(p.email || '').split('@')[0];
        return local ? _capitalize(local.replace(/[._]+/g, ' ')) : '—';
    }

    function _majority(counts) {
        let best = '', n = 0;
        counts.forEach((c, k) => { if (c > n || (c === n && k < best)) { best = k; n = c; } });
        return best;
    }

    /**
     * Statistiques hebdomadaires par rédacteur.
     * options.refDay : jour de référence des « 7 derniers jours » ('YYYY-MM-DD'),
     *                  par défaut le dernier jour de diffusion observé.
     * Returns { semaines, personnes: [{email, prenom, nom, agence, ca, dr,
     *           sem: {lundi: [rict, avecIa, petits, grosAvecIa]}}],
     *           finDonnees, j7, hasAmount, hasCreatedAt, hasIndex,
     *           exclusAvantDebut, exclusIndices }
     */
    function buildStats(items, options) {
        const opts = options || {};
        const list = (items || []).filter(it => it && it.diffuse !== false);
        const hasAmount = list.some(it => it.forecastAmount !== null && it.forecastAmount !== undefined);
        const hasCreatedAt = list.some(it => it.reportCreatedAt);
        const hasIndex = list.some(it => it.index !== null && it.index !== undefined);

        // Agence → DR et code analytique, relevés sur toute la card.
        const drByAgency = new Map(), caByAgency = new Map();
        (items || []).forEach(it => {
            if (it.authorAgency && it.authorDirection && !drByAgency.has(it.authorAgency)) drByAgency.set(it.authorAgency, it.authorDirection);
            if (it.agency && it.direction && !drByAgency.has(it.agency)) drByAgency.set(it.agency, it.direction);
            if (it.authorAgency && it.authorCA && !caByAgency.has(it.authorAgency)) caByAgency.set(it.authorAgency, it.authorCA);
        });

        const pers = new Map(), sems = new Set(), seen = new Set();
        let finDonnees = null, exclusAvantDebut = 0, exclusIndices = 0;
        const eligible = [];
        list.forEach(it => {
            if (!it.reportId || seen.has(it.reportId)) return;
            seen.add(it.reportId);
            const day = dayOf(it.diffusedAt || it.createdAt);
            if (!day || day < DEBUT) return;
            if (hasCreatedAt && it.reportCreatedAt) {
                const created = dayOf(it.reportCreatedAt);
                if (created && created < DEBUT) { exclusAvantDebut++; return; }
            }
            if (hasIndex && it.index > 0) { exclusIndices++; return; }
            if (!finDonnees || day > finDonnees) finDonnees = day;
            const petit = hasAmount ? !(it.forecastAmount >= SEUIL) : false;
            eligible.push({ it, day, petit });
            const email = it.author;
            if (!email) return;
            const w = weekOf(day);
            sems.add(w);
            let p = pers.get(email);
            if (!p) {
                p = { email, prenom: it.authorFirstname || '', nom: it.authorLastname || '', agence: it.authorAgency || '',
                      ca: it.authorCA || '', dr: it.authorDirection || '', sem: {}, _aff: new Map() };
                pers.set(email, p);
            }
            if (it.agencyCode) p._aff.set(it.agencyCode, (p._aff.get(it.agencyCode) || 0) + 1);
            const v = p.sem[w] || (p.sem[w] = [0, 0, 0, 0]);
            v[0]++;
            if (it.avecIa) v[1]++;
            if (petit) v[2]++;
            if (it.avecIa && !petit) v[3]++;
        });

        const personnes = [...pers.values()].map(p => {
            if (!p.agence) p.agence = _majority(p._aff);
            if (!p.dr) p.dr = drByAgency.get(p.agence) || '';
            if (!p.ca) p.ca = caByAgency.get(p.agence) || '';
            delete p._aff;
            return p;
        });

        let j7 = null;
        const refDay = opts.refDay || finDonnees;
        if (hasAmount && refDay) {
            const du = addDays(refDay, -6);
            const last = eligible.filter(e => e.day >= du && e.day <= refDay && !e.petit);
            j7 = { du, au: refDay, gros: last.length, grosIa: last.filter(e => e.it.avecIa).length };
        }

        return { semaines: [...sems].sort(), personnes, finDonnees, j7, hasAmount, hasCreatedAt, hasIndex, exclusAvantDebut, exclusIndices };
    }

    // Arrondi au dixième de pourcentage ; null sans dénominateur.
    function _pct1(a, b) {
        return b > 0 ? Math.round(a / b * 1000) / 10 : null;
    }

    /**
     * Série semaine par semaine d'un groupe de rédacteurs, sur les semaines
     * données : valeurs de la semaine (r, i, m, g) et cumuls (R, I, M, G).
     * pct / pctGros : cumulés ; pctS / pctGrosS : la semaine seule.
     */
    function serie(personnes, semaines) {
        let R = 0, I = 0, M = 0, G = 0;
        return semaines.map(w => {
            let r = 0, i = 0, m = 0, g = 0;
            personnes.forEach(p => { const v = p.sem && p.sem[w]; if (v) { r += v[0]; i += v[1]; m += v[2]; g += v[3]; } });
            R += r; I += i; M += m; G += g;
            return { w, r, i, m, g, R, I, M, G,
                pct: _pct1(I, R), pctGros: _pct1(G, R - M), pctS: _pct1(i, r), pctGrosS: _pct1(g, r - m) };
        });
    }

    const NIVEAUX = [
        { k: 'dr', l: 'Direction régionale' },
        { k: 'agence', l: 'Agence' },
        { k: 'collab', l: 'Collaborateur' },
    ];

    function keyOf(niv, p) {
        if (niv === 'dr') return drOf(p);
        if (niv === 'agence') return p.agence || 'Agence non renseignée';
        return p.email;
    }

    /**
     * Lignes d'une maille (DR, agence ou collaborateur) sur les semaines
     * données ; seules celles qui ont au moins un RICT sur la période.
     */
    function entities(personnes, niv, semaines) {
        const groups = new Map();
        personnes.forEach(p => { const k = keyOf(niv, p); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); });
        return [...groups.entries()].map(([k, pers]) => {
            const s = serie(pers, semaines);
            const last = s[s.length - 1] || { R: 0, I: 0, M: 0, G: 0, pct: null, pctGros: null };
            const before = s[s.length - 2];
            const p0 = pers[0];
            let nom = k, sous = '';
            if (niv === 'agence') sous = [...new Set(pers.map(x => x.ca).filter(Boolean))].join(', ');
            if (niv === 'collab') { nom = displayName(p0); sous = p0.agence || ''; }
            return { k, nom, sous, dr: niv === 'dr' ? '' : drOf(p0), serie: s,
                R: last.R, I: last.I, M: last.M, G: last.G, pct: last.pct, pctGros: last.pctGros,
                evol: before && before.pct !== null && last.pct !== null ? Math.round((last.pct - before.pct) * 10) / 10 : null };
        }).filter(e => e.R > 0);
    }

    /**
     * Rédacteurs ayant utilisé l'IA, semaine par semaine ou en cumul :
     * n rédacteurs ayant diffusé, u d'entre eux avec au moins un RICT avec IA.
     */
    function redacteurs(personnes, semaines, cumul) {
        const vus = new Set(), utils = new Set();
        let RR = 0, II = 0;
        return semaines.map(w => {
            let n = 0, u = 0, r = 0, i = 0;
            personnes.forEach(p => {
                const v = p.sem && p.sem[w];
                if (!v || !v[0]) return;
                n++; r += v[0]; i += v[1]; vus.add(p.email);
                if (v[1]) { u++; utils.add(p.email); }
            });
            RR += r; II += i;
            return cumul
                ? { w, n: vus.size, u: utils.size, r: RR, i: II, tp: _pct1(utils.size, vus.size), tr: _pct1(II, RR) }
                : { w, n, u, r, i, tp: _pct1(u, n), tr: _pct1(i, r) };
        });
    }

    return { DEBUT, SEUIL, NIVEAUX, dayOf, addDays, weekOf, drOf, displayName, buildStats, serie, entities, redacteurs };
})();

// Navigateur : namespace global. Node (tests) : module CommonJS.
if (typeof window !== 'undefined') window.KPICctpHebdo = KPICctpHebdo;
if (typeof module !== 'undefined' && module.exports) module.exports = KPICctpHebdo;
