// ============================================================================
// Adoption de l'analyse CCTP, semaine par semaine — BTP Consultants, CT.
//
// Part des RICT diffusés précédés d'une analyse CCTP vs référentiel, par
// direction régionale, agence et rédacteur, semaine par semaine. Source :
// card 161 (ANALYSE_CCTP_RICT_URL, shared/cctp-rict.js) ; calculs dans
// shared/cctp-hebdo.js.
//
// Accès : mot de passe agences (webhook passwordadoption) ou mot de passe du
// tableau de bord (passwordROI), mémorisé avec la page adoption-agences.
// ============================================================================

const WEBHOOKS = [
    'https://databuildr.app.n8n.cloud/webhook/passwordadoption',
    KPI.WEBHOOK_URL,
];
const STORE_KEY = 'adoption_password';
const H = KPICctpHebdo;

const $ = id => document.getElementById(id);
const S = { stats: null, debut: null, fin: null, niv: 'dr', ent: null, cq: '', ctri: 'gros', csens: -1, cmin: false, vueR: 'sem' };
try { S.vueR = localStorage.getItem('adoption-cctp-vueR') === 'cumul' ? 'cumul' : 'sem'; } catch (_) {}

// ==================== OUTILS ====================

const el = (tag, props, ...kids) => {
    const e = document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v;
        else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach(c => { if (c !== null && c !== undefined && c !== false) e.append(c instanceof Node ? c : String(c)); });
    return e;
};
const NS = 'http://www.w3.org/2000/svg';
const sv = (tag, a, p) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
const pct0 = (a, b) => b ? Math.round(a / b * 100) + ' %' : '—';
const fmt1 = v => v === null || v === undefined ? '—' : (Math.round(v * 10) / 10).toLocaleString('fr-FR') + ' %';
const jj = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '';
const jjaa = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '';
const classeGros = t => t === null ? '' : t > 70 ? 't-ok' : t >= 25 ? 't-att' : 't-ko';
const C = { ink: '#1A1A1A', graphite: '#595959', stone: '#B6B9AD', stone45: '#DADACF', green: '#BAF266', paper: '#FFFDF6' };

function toast(t) {
    const e = $('toast'); e.textContent = t; e.classList.remove('hidden');
    clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.add('hidden'), 2600);
}

// ==================== ACCÈS ====================

async function authenticate(password) {
    for (const url of WEBHOOKS) {
        try {
            const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: password });
            if (!r.ok) continue;
            const found = KPI.parseUrlsResponse(await r.text());
            if (found.ANALYSE_CCTP_RICT_URL) return found;
        } catch (e) {
            console.warn('Webhook indisponible :', url, e);
        }
    }
    return null;
}

function storedPassword() {
    try { return localStorage.getItem(STORE_KEY) || localStorage.getItem('roi_password'); } catch (_) { return null; }
}

let urls = null;

async function start() {
    const saved = storedPassword();
    if (saved) {
        urls = await authenticate(saved);
        if (urls) { await load(); return; }
        try { localStorage.removeItem(STORE_KEY); } catch (_) {}
    }
    $('login-modal').classList.remove('hidden');
    $('password-input').focus();
}

$('login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const input = $('password-input'), button = $('login-button'), text = $('login-text'), err = $('login-error');
    const password = input.value.trim();
    if (!password) return;
    button.disabled = true; text.textContent = 'Connexion…'; err.classList.add('hidden');
    urls = await authenticate(password);
    if (urls) {
        try { localStorage.setItem(STORE_KEY, password); } catch (_) {}
        $('login-modal').classList.add('hidden');
        await load();
    } else {
        err.classList.remove('hidden');
        input.value = '';
        input.focus();
    }
    button.disabled = false; text.textContent = 'Se connecter';
});

$('logout-btn').addEventListener('click', () => {
    try { localStorage.removeItem(STORE_KEY); } catch (_) {}
    location.reload();
});
$('retry-btn').addEventListener('click', () => load());

// ==================== DONNÉES ====================

async function load() {
    $('loading').classList.remove('hidden');
    $('error').classList.add('hidden');
    $('main-content').classList.add('hidden');
    try {
        const r = await fetch(urls.ANALYSE_CCTP_RICT_URL);
        if (!r.ok) throw new Error('fichier des RICT indisponible (' + r.status + ')');
        const items = KPICctpRict.parsePayload(await r.text());
        // « 7 derniers jours » : jusqu'au jour de génération du fichier (refresh n8n quotidien).
        const latest = typeof KPILastUpdate !== 'undefined' ? KPILastUpdate.latest() : null;
        S.stats = H.buildStats(items, { refDay: latest ? H.dayOf(new Date(latest).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' })) : null });
        if (!S.stats.semaines.length) throw new Error('aucun RICT diffusé depuis le 12/10/2026 dans le fichier');
        const ws = S.stats.semaines;
        S.debut = ws[0]; S.fin = ws[ws.length - 1];
        if (!S.stats.hasAmount) S.ctri = 'pct';
        S.ent = null;
        $('loading').classList.add('hidden');
        $('main-content').classList.remove('hidden');
        render();
    } catch (e) {
        console.error(e);
        $('loading').classList.add('hidden');
        $('error').classList.remove('hidden');
        $('error-message').textContent = 'Les données n\'ont pas pu être chargées : ' + e.message + '.';
    }
}

const semainesPeriode = () => S.stats.semaines.filter(w => w >= S.debut && w <= S.fin);

// Rédacteurs avec leurs RICT de la période.
function personnesPeriode() {
    return S.stats.personnes.map(p => {
        let rict = 0, ia = 0;
        for (const [w, v] of Object.entries(p.sem)) if (w >= S.debut && w <= S.fin) { rict += v[0]; ia += v[1]; }
        return Object.assign({}, p, { rict, ia });
    }).filter(p => p.rict > 0);
}

function finAffichee() {
    const f = H.addDays(S.fin, 6);
    return S.stats.finDonnees && S.stats.finDonnees < f ? S.stats.finDonnees : f;
}

// ==================== RENDU ====================

function render() {
    renderPeriode();
    renderKpis(personnesPeriode());
    renderMaille();
    renderRedacteurs();
}

function renderPeriode() {
    const ws = S.stats.semaines;
    for (const [id, key] of [['sem-debut', 'debut'], ['sem-fin', 'fin']]) {
        const sel = $(id);
        sel.replaceChildren(...ws.map(w => new Option(jjaa(w), w)));
        sel.value = S[key];
    }
    const pb = $('period-badge');
    pb.textContent = `RICT diffusés du ${jjaa(S.debut)} au ${jjaa(finAffichee())}`;
    pb.classList.remove('hidden');
    const rb = $('ref-badge');
    rb.textContent = `Diffusions jusqu'au ${jjaa(S.stats.finDonnees)}`;
    rb.classList.remove('hidden');

    const gaps = [];
    if (!S.stats.hasCreatedAt) gaps.push('la date de création des RICT (les RICT créés avant le 12/10 mais diffusés depuis sont comptés)');
    if (!S.stats.hasAmount) gaps.push('le montant prévisionnel des travaux (pas de lecture au seuil de 500 k€)');
    if (!S.stats.hasIndex) gaps.push('l\'indice des RICT (les réindiçages sont comptés comme des RICT)');
    $('data-gaps').textContent = gaps.length ? 'La source (card Metabase 161) ne fournit pas encore ' + gaps.join(', ni ') + '.' : '';
    $('data-gaps').classList.toggle('hidden', !gaps.length);
}

function renderKpis(ps) {
    const util = ps.filter(p => p.ia > 0).length;
    const rict = ps.reduce((s, p) => s + p.rict, 0), ia = ps.reduce((s, p) => s + p.ia, 0);
    const j7 = S.stats.j7;
    const tiles = [
        [pct0(util, ps.length), 'des rédacteurs ont utilisé l\'IA', `${util} sur ${ps.length} rédacteurs ayant diffusé un RICT`],
        [pct0(ia, rict), 'des RICT précédés d\'une analyse IA', `${ia} sur ${rict} RICT diffusés`],
        j7 ? [pct0(j7.grosIa, j7.gros), 'des RICT ≥ 500 k€ des 7 derniers jours précédés d\'une analyse IA', `${j7.grosIa} sur ${j7.gros} · du ${jj(j7.du)} au ${jj(j7.au)}`]
           : ['—', 'des RICT ≥ 500 k€ des 7 derniers jours précédés d\'une analyse IA', 'montant des travaux absent de la source'],
    ];
    $('kpis').replaceChildren(...tiles.map(([v, l, s], i) => el('div', { class: (i === 1 ? 'at-hero' : 'at-card') + ' px-5 py-4' },
        el('p', { class: 'at-num text-4xl' + (i === 1 ? '' : ' text-ink'), text: v }),
        el('p', { class: 'text-sm mt-2' + (i === 1 ? ' text-off' : ' text-ink'), text: l }),
        el('p', { class: 'text-xs mt-1 tabular' + (i === 1 ? ' text-stone' : ' text-graphite'), text: s }))));
}

// Courbe générique (SVG) : séries de valeurs alignées sur pts.
function courbe(box, pts, series, opts) {
    box.replaceChildren();
    const W = 520, Ht = 220, ml = 44, mr = 46, mt = 18, mb = 26;
    const svg = sv('svg', { viewBox: `0 0 ${W} ${Ht}`, role: 'img', 'aria-label': opts.aria }, box);
    const max = opts.max || Math.max(1, ...series.flatMap(s => s.vals.filter(v => v !== null)));
    const top = opts.max ? opts.max : Math.ceil(max * 1.15);
    const x = i => pts.length < 2 ? (ml + W - mr) / 2 : ml + 10 + i * (W - ml - mr - 20) / (pts.length - 1);
    const y = v => mt + (Ht - mt - mb) * (1 - v / top);
    (opts.ticks || [0, Math.round(top / 2), top]).forEach(t => {
        sv('line', { x1: ml, x2: W - mr, y1: y(t), y2: y(t), stroke: C.stone45, 'stroke-width': 1 }, svg);
        sv('text', { x: ml - 6, y: y(t) + 3, 'text-anchor': 'end', class: 'axe' }, svg).textContent = opts.unit ? t + opts.unit : t;
    });
    pts.forEach((p, i) => { sv('text', { x: x(i), y: Ht - 7, 'text-anchor': 'middle', class: 'axe' }, svg).textContent = jj(p.w); });
    series.forEach(s => {
        const known = s.vals.map((v, i) => v === null ? null : `${x(i)},${y(v)}`);
        const k0 = known.findIndex(Boolean), k1 = known.length - 1 - [...known].reverse().findIndex(Boolean);
        // Semaines sans RICT : pointillé fin entre les points connus.
        if (k0 >= 0 && !s.dash && known.slice(k0, k1 + 1).some(c => !c)) {
            sv('polyline', { points: known.filter(Boolean).join(' '), fill: 'none', stroke: s.color, 'stroke-width': 1.25, 'stroke-dasharray': '1 4', 'stroke-linecap': 'round', opacity: .75 }, svg);
        }
        let seg = [];
        const draw = () => { if (seg.length > 1) sv('polyline', { points: seg.join(' '), fill: 'none', stroke: s.color, 'stroke-width': s.width || 2.5, 'stroke-dasharray': s.dash || '', 'stroke-linejoin': 'round' }, svg); seg = []; };
        known.forEach(c => { if (c) seg.push(c); else draw(); }); draw();
        if (s.points) s.vals.forEach((v, i) => {
            if (v === null) return;
            sv('circle', { cx: x(i), cy: y(v), r: 4, fill: s.dot || s.color, stroke: s.dotStroke || C.paper, 'stroke-width': 1.5 }, svg);
            if (!s.label) return;
            let ly = y(v) - 8;
            if (s.labelBelow) {
                if (y(v) + 14 <= Ht - mb - 1) ly = y(v) + 14;
                else if (series.some(o => o !== s && o.label && o.vals[i] !== null && Math.abs(y(o.vals[i]) - y(v)) < 22)) return;
            }
            sv('text', { x: x(i), y: ly, 'text-anchor': 'middle', class: 'axe', 'font-weight': 500, fill: C.ink, stroke: C.paper, 'stroke-width': 3, 'paint-order': 'stroke', 'stroke-linejoin': 'round' }, svg).textContent = s.label(v);
        });
        if (s.end) { let k = s.vals.length - 1; while (k >= 0 && s.vals[k] === null) k--; if (k >= 0) sv('text', { x: x(k) + 8, y: y(s.vals[k]) + 4, class: 'axe', fill: s.color, 'font-weight': 500 }, svg).textContent = s.end(s.vals[k]); }
    });
    bulles(box.parentElement, svg, pts.map((p, i) => ({ x: x(i), lines: opts.bulle(p, i) })), mt, Ht - mt - mb, 60);
}

// Zones de survol : une infobulle par semaine.
function bulles(parent, svg, zones, top, height, width) {
    const tip = parent.querySelector('.tip') || parent.appendChild(el('div', { class: 'tip hidden' }));
    zones.forEach(z => {
        const r = sv('rect', { x: z.x - width / 2, y: top, width, height, fill: 'transparent' }, svg);
        r.addEventListener('mousemove', ev => {
            tip.replaceChildren(...z.lines.map((l, j) => j === 0 ? el('b', { text: l }) : el('div', { text: l })));
            tip.classList.remove('hidden');
            const b = parent.getBoundingClientRect();
            tip.style.left = Math.max(4, Math.min(ev.clientX - b.left + 10, b.width - tip.offsetWidth - 6)) + 'px';
            tip.style.top = (ev.clientY - b.top + 10) + 'px';
        });
        r.addEventListener('mouseleave', () => tip.classList.add('hidden'));
    });
}

function lignesTriees(liste) {
    const q = S.cq.trim().toLowerCase();
    const rows = liste.filter(e => (!S.cmin || e.R >= 5) && (!q || (e.nom + ' ' + e.sous + ' ' + e.dr + ' ' + e.k).toLowerCase().includes(q)));
    const keys = { nom: e => e.nom, sous: e => e.sous || '', dr: e => e.dr || '', rict: e => e.R, ia: e => e.I, pct: e => e.pct ?? -1, gros: e => e.pctGros ?? -1 };
    const key = keys[S.ctri] || keys.pct;
    return rows.sort((a, b) => {
        const va = key(a), vb = key(b);
        const c = typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb), 'fr');
        return c * S.csens || b.R - a.R;
    });
}

function renderMaille() {
    const weeks = semainesPeriode();
    const amount = S.stats.hasAmount;
    $('onglets-niv').replaceChildren(...H.NIVEAUX.map(n => el('button', {
        type: 'button', role: 'tab', 'aria-selected': S.niv === n.k ? 'true' : 'false',
        onclick: () => { S.niv = n.k; const t = lignesTriees(H.entities(S.stats.personnes, n.k, weeks)); S.ent = t.length ? t[0].k : null; renderMaille(); },
    }, n.l)));

    const reseau = H.serie(S.stats.personnes, weeks);
    const liste = H.entities(S.stats.personnes, S.niv, weeks);
    const sel = S.ent ? liste.find(e => e.k === S.ent) : null;
    const lastR = reseau[reseau.length - 1] || { R: 0, I: 0 };
    const cible = sel || { nom: 'Réseau', serie: reseau, R: lastR.R, I: lastR.I };
    $('ent-titre').textContent = cible.nom;
    $('ent-sous').textContent = sel
        ? [cible.sous, cible.dr].filter(Boolean).concat(`${cible.I} RICT avec IA sur ${cible.R}`).join(' · ')
        : `${cible.I} RICT avec IA sur ${cible.R} · cliquez une ligne pour afficher sa courbe`;
    $('ent-reseau').classList.toggle('hidden', !sel);

    const pts = cible.serie;
    const lire = p => !p || p.pctS === null ? 'aucun RICT diffusé' : `${fmt1(p.pctS)} (${p.i}/${p.r})`;
    courbe($('c-pct'), pts, [
        { vals: reseau.map(p => p.pctS), color: C.graphite, dash: '5 4', width: 1.5, end: sel ? v => fmt1(v) : null },
        { vals: pts.map(p => p.pctS), color: C.ink, points: true, dot: C.green, dotStroke: C.ink, label: v => fmt1(v) },
    ], { max: 100, ticks: [0, 25, 50, 75, 100], unit: '%',
        aria: `% de RICT avec analyse IA par semaine, ${cible.nom} : ` + pts.map(p => jj(p.w) + ' ' + fmt1(p.pctS)).join(', '),
        bulle: (p, i) => [`Semaine du ${jj(p.w)}`, `${cible.nom} : ${lire(pts[i])}`, ...(sel ? [`Réseau : ${lire(reseau[i])}`] : [])] });
    courbe($('c-vol'), pts, [
        { vals: pts.map(p => p.r), color: C.stone, points: true, label: v => v },
        { vals: pts.map(p => p.i), color: C.ink, points: true, label: v => v, labelBelow: true },
    ], { aria: `RICT de la semaine, ${cible.nom} : ` + pts.map(p => `${jj(p.w)} ${p.i} sur ${p.r}`).join(', '),
        bulle: (p, i) => [`Semaine du ${jj(p.w)}`, `${pts[i].r} RICT, dont ${pts[i].i} avec IA`] });

    // Tableau
    const rows = lignesTriees(liste);
    const colSous = S.niv === 'agence' ? (liste.some(e => e.sous) ? 'Code analytique' : null) : S.niv === 'collab' ? 'Agence' : null;
    const colDr = S.niv !== 'dr';
    const th = (k, label, attrs) => {
        const on = S.ctri === k;
        const b = el('button', { type: 'button', class: on ? 'actif' : '', onclick: () => {
            if (S.ctri === k) S.csens = -S.csens; else { S.ctri = k; S.csens = ['nom', 'sous', 'dr'].includes(k) ? 1 : -1; }
            renderMaille();
        } }, label, el('span', { class: 'fl', 'aria-hidden': 'true', text: on ? (S.csens > 0 ? '▲' : '▼') : '↕' }));
        return el('th', Object.assign({ class: 'px-4 py-3', 'aria-sort': on ? (S.csens > 0 ? 'ascending' : 'descending') : 'none' }, attrs || {}), b);
    };
    const right = { class: 'px-4 py-3 text-right' };
    $('cumul-thead').replaceChildren(el('tr', null,
        th('nom', H.NIVEAUX.find(n => n.k === S.niv).l),
        colSous ? th('sous', colSous) : null,
        colDr ? th('dr', 'DR', { class: 'px-4 py-3 col-opt' }) : null,
        th('rict', 'RICT cumulés', right), th('ia', 'dont avec IA', right),
        th('pct', '% cumulé', { class: 'px-4 py-3 text-right', title: 'RICT avec analyse IA ÷ RICT diffusés, sur la période' }),
        amount ? th('gros', '% cumulé ≥ 500 k€', { class: 'px-4 py-3 text-right', title: 'RICT avec analyse IA ÷ RICT, sur les seules affaires d\'au moins 500 k€ de travaux' }) : null,
        el('th', { class: 'px-4 py-3 font-medium col-opt', text: amount ? '% par semaine ≥ 500 k€' : '% par semaine',
            title: '% de RICT avec analyse IA de chaque semaine, sans cumul' + (amount ? ', sur les seules affaires d\'au moins 500 k€ de travaux' : '') })));

    const ncol = 5 + (colSous ? 1 : 0) + (colDr ? 1 : 0) + (amount ? 1 : 0);
    const spKey = amount ? 'pctGrosS' : 'pctS';
    $('cumul-tbody').replaceChildren(...(rows.length ? rows.map(e => {
        const reading = e.serie.map(p => jj(p.w) + ' : ' + (p[spKey] === null ? 'aucun RICT' + (amount ? ' ≥ 500 k€' : '')
            : `${fmt1(p[spKey])} (${amount ? p.g + '/' + (p.r - p.m) : p.i + '/' + p.r})`)).join(' · ');
        const sp = sv('svg', { width: 96, height: 26, role: 'img', 'aria-label': `% par semaine de ${e.nom} : ` + reading });
        sv('title', {}, sp).textContent = reading;
        const xs = i => 6 + i * (84 / Math.max(1, e.serie.length - 1)), ys = v => 22 - v / 100 * 19;
        sv('line', { x1: 3, x2: 93, y1: 24.5, y2: 24.5, stroke: C.stone45, 'stroke-width': 1 }, sp);
        let seg = [];
        const draw = () => { if (seg.length > 1) sv('polyline', { points: seg.join(' '), fill: 'none', stroke: C.ink, 'stroke-width': 1.75, 'stroke-linejoin': 'round' }, sp); seg = []; };
        e.serie.forEach((p, i) => { if (p[spKey] === null) draw(); else seg.push(`${xs(i)},${ys(p[spKey])}`); }); draw();
        e.serie.forEach((p, i) => { if (p[spKey] !== null) sv('circle', { cx: xs(i), cy: ys(p[spKey]), r: i === e.serie.length - 1 ? 2.8 : 1.8, fill: C.ink }, sp); });
        const pick = () => { S.ent = e.k; renderMaille(); $('ent-titre').scrollIntoView({ block: 'start', behavior: 'smooth' }); };
        return el('tr', { class: 'ligne' + (S.ent === e.k ? ' sel' : ''), tabindex: '0', onclick: pick, onkeydown: ev => { if (ev.key === 'Enter') pick(); } },
            el('td', { class: 'px-4 py-2.5 font-medium text-ink', text: e.nom }),
            colSous ? el('td', { class: 'px-4 py-2.5 text-graphite' + (S.niv === 'collab' ? ' font-mono' : ''), text: e.sous || '—' }) : null,
            colDr ? el('td', { class: 'px-4 py-2.5 text-graphite col-opt', text: e.dr }) : null,
            el('td', { class: 'px-4 py-2.5 text-right tabular whitespace-nowrap' }, String(e.R),
                amount ? el('span', { class: 'block text-xs text-graphite', title: 'RICT sur des affaires de moins de 500 k€ de travaux', text: `dont ${e.M} < 500 k€` }) : null),
            el('td', { class: 'px-4 py-2.5 text-right tabular', text: e.I }),
            el('td', { class: 'px-4 py-2.5 text-right tabular whitespace-nowrap', text: fmt1(e.pct) }),
            amount ? el('td', { class: 'px-4 py-2.5 text-right', title: `${e.G} RICT avec IA sur ${e.R - e.M} RICT d'affaires ≥ 500 k€` },
                el('span', { class: 'taux tabular ' + classeGros(e.pctGros), text: fmt1(e.pctGros) })) : null,
            el('td', { class: 'px-4 py-2.5 col-opt' }, sp));
    }) : [el('tr', null, el('td', { colspan: ncol, class: 'px-4 py-8 text-center text-graphite', text: 'Aucune ligne pour ces critères.' }))]));
}

function renderRedacteurs() {
    const box = $('courbe');
    box.replaceChildren();
    const cumul = S.vueR === 'cumul';
    $('vue-sw-r').replaceChildren(...[['sem', 'Par semaine'], ['cumul', 'En cumul']].map(([k, l]) => el('button', {
        type: 'button', 'aria-pressed': S.vueR === k ? 'true' : 'false',
        onclick: () => { S.vueR = k; try { localStorage.setItem('adoption-cctp-vueR', k); } catch (_) {} renderRedacteurs(); },
    }, l)));
    $('t-redac').textContent = cumul ? 'Rédacteurs ayant utilisé l\'IA, en cumul' : 'Rédacteurs ayant utilisé l\'IA, par semaine';
    $('n-redac').textContent = cumul
        ? 'Part des rédacteurs qui ont diffusé au moins un RICT depuis le début de la période et en ont fait précéder au moins un d\'une analyse IA. La ligne claire montre la part cumulée des RICT.'
        : 'Part des rédacteurs qui ont diffusé un RICT dans la semaine et en ont fait précéder au moins un d\'une analyse IA. La ligne claire montre la part des RICT.';
    const pts = H.redacteurs(S.stats.personnes, semainesPeriode(), cumul);
    const W = 560, Ht = 190, ml = 34, mr = 12, mt = 16, mb = 24;
    const svg = sv('svg', { viewBox: `0 0 ${W} ${Ht}`, role: 'img', 'aria-label': $('t-redac').textContent + ' : ' + pts.map(p => jj(p.w) + ' ' + fmt1(p.tp)).join(', ') }, box);
    const x = i => pts.length < 2 ? (ml + W - mr) / 2 : ml + 14 + i * (W - ml - mr - 28) / (pts.length - 1);
    const y = v => mt + (Ht - mt - mb) * (1 - v / 100);
    [0, 25, 50, 75, 100].forEach(t => {
        sv('line', { x1: ml, x2: W - mr, y1: y(t), y2: y(t), stroke: C.stone45, 'stroke-width': 1 }, svg);
        sv('text', { x: ml - 6, y: y(t) + 3, 'text-anchor': 'end', class: 'axe' }, svg).textContent = t + '%';
    });
    const line = (k, color, w) => { const d = pts.map((p, i) => p[k] === null ? null : `${x(i)},${y(p[k])}`).filter(Boolean).join(' '); if (d) sv('polyline', { points: d, fill: 'none', stroke: color, 'stroke-width': w, 'stroke-linejoin': 'round' }, svg); };
    line('tr', C.stone, 1.5);
    line('tp', C.ink, 2.5);
    pts.forEach((p, i) => {
        if (p.tp !== null) {
            sv('circle', { cx: x(i), cy: y(p.tp), r: 4, fill: C.green, stroke: C.ink, 'stroke-width': 1.5 }, svg);
            sv('text', { x: x(i), y: y(p.tp) - 8, 'text-anchor': 'middle', class: 'axe', 'font-weight': 500, fill: C.ink, stroke: C.paper, 'stroke-width': 3, 'paint-order': 'stroke' }, svg).textContent = fmt1(p.tp);
        }
        sv('text', { x: x(i), y: Ht - 6, 'text-anchor': 'middle', class: 'axe' }, svg).textContent = jj(p.w);
    });
    bulles($('bloc-redac'), svg, pts.map((p, i) => ({ x: x(i), lines: [
        (cumul ? 'Cumul jusqu\'à la semaine du ' : 'Semaine du ') + jj(p.w),
        `${p.u} rédacteurs sur ${p.n} (${fmt1(p.tp)})`,
        `${p.i} RICT avec IA sur ${p.r} (${fmt1(p.tr)})`] })), mt, Ht - mt - mb, 48);

    $('methode').textContent = 'Un RICT est éligible s\'il a été diffusé dans la période choisie, depuis le 12/10/2026 (ouverture du module à tous)'
        + (S.stats.hasCreatedAt ? ' et créé depuis cette date' : '')
        + ', hors affaires YIELD.'
        + (S.stats.hasIndex ? ' Seul l\'indice initial (indice 0) compte : un réindiçage (indice 1, 2…) n\'est pas un nouveau RICT.' : '')
        + ' Il compte « avec IA » si une analyse CCTP vs référentiel a été terminée sur l\'affaire avant sa diffusion.'
        + (S.stats.hasAmount ? ' Le seuil de 500 k€ porte sur le montant prévisionnel des travaux de l\'affaire dans S+ (montant absent = moins de 500 k€).' : '')
        + ' Le rédacteur est la personne qui a créé le RICT dans S+ ; son agence est son agence principale dans S+ ou, à défaut, celle de la majorité de ses affaires.'
        + ' Les agrégats par agence et par DR suivent ce rattachement du rédacteur. Monaco, sans DR dans S+, est rattachée à la DR Sud Est.'
        + ' Source : card Metabase 161, mise à jour chaque jour par n8n.';
}

// ==================== EXPORT ====================

function exportCsv() {
    if (!S.stats) return;
    const weeks = semainesPeriode();
    const head = ['Maille', 'Nom', 'Code analytique / agence', 'DR', 'Semaine du', 'RICT de la semaine', 'dont avec IA', '% de la semaine', 'RICT cumulés', 'dont avec IA (cumul)', '% cumulé'];
    if (S.stats.hasAmount) head.push('dont RICT < 500 k€ (cumul)', 'RICT ≥ 500 k€ avec IA (cumul)', '% cumulé ≥ 500 k€');
    const lignes = [head];
    const ligne = (maille, nom, sous, dr, p) => {
        const l = [maille, nom, sous, dr, p.w, p.r, p.i, p.pctS ?? '', p.R, p.I, p.pct ?? ''];
        if (S.stats.hasAmount) l.push(p.M, p.G, p.pctGros ?? '');
        return l;
    };
    H.serie(S.stats.personnes, weeks).forEach(p => lignes.push(ligne('Réseau', 'Réseau', '', '', p)));
    H.NIVEAUX.forEach(n => H.entities(S.stats.personnes, n.k, weeks).forEach(e =>
        e.serie.forEach(p => lignes.push(ligne(n.l, e.nom, e.sous, e.dr || (n.k === 'dr' ? e.nom : ''), p)))));
    const cell = v => { const s = v === null || v === undefined ? '' : String(v); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const csv = '﻿' + lignes.map(l => l.map(cell).join(';')).join('\r\n');
    const a = el('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })),
        download: `adoption-cctp_${jjaa(S.debut)}-${jjaa(finAffichee())}`.replace(/\//g, '-') + '.csv' });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Export CSV téléchargé');
}

// ==================== ÉVÉNEMENTS ====================

$('sem-debut').addEventListener('change', e => { S.debut = e.target.value; if (S.fin < S.debut) S.fin = S.debut; render(); });
$('sem-fin').addEventListener('change', e => { S.fin = e.target.value; if (S.debut > S.fin) S.debut = S.fin; render(); });
$('ent-reseau').addEventListener('click', () => { S.ent = null; renderMaille(); });
$('btn-csv').addEventListener('click', exportCsv);
$('cumul-q').addEventListener('input', e => { S.cq = e.target.value; renderMaille(); });
$('cumul-min').addEventListener('change', e => { S.cmin = e.target.checked; renderMaille(); });

start();
