// ============================================================================
// Milo · Assistant — usage de l'assistant Milo, spécialité « Assistant ».
//
// Source : milo_assistant.json (bucket DataFromMetabase), signé par le webhook
// passwordROI sous MILO_ASSISTANT_URL. Le fichier est l'historique des relevés
// de la console Milo, fusionnés par le workflow n8n de dépôt (kpis-ia-milo) ;
// lecture et calculs dans shared/milo.js.
//
// Agrégats seulement : aucune personne, aucun message. Le coût affiché est une
// PART de la dépense OpenRouter (Pilotage IA), jamais un coût en plus.
// ============================================================================

const M = KPIMilo;
const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const C = { ink: '#1A1A1A', graphite: '#595959', stone: '#B6B9AD', stone45: '#DADACF' };

const S = { historique: null, periode: '30' };

const entier = v => v === null || v === undefined ? '—' : Math.round(v).toLocaleString('fr-FR');
const dec = (v, n) => v === null || v === undefined || !isFinite(v) ? '—'
    : v.toLocaleString('fr-FR', { minimumFractionDigits: n, maximumFractionDigits: n });
const usd = (v, n) => dec(v, n === undefined ? 0 : n) + ' $';
const pct = v => v === null || v === undefined || !isFinite(v) ? '—' : dec(v * 100, 1) + ' %';
const jjmm = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '';
const jjmmaa = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '';

function sv(tag, a, p) {
    const e = document.createElementNS(NS, tag);
    for (const k in a) e.setAttribute(k, a[k]);
    if (p) p.appendChild(e);
    return e;
}

// ==================== ACCÈS ====================

async function authenticate(password) {
    try {
        const r = await fetch(KPI.WEBHOOK_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: password });
        if (!r.ok) return null;
        return KPI.parseUrlsResponse(await r.text());
    } catch (e) {
        console.warn('Webhook indisponible :', e);
        return null;
    }
}

let urls = null;

async function start() {
    let saved = null;
    try { saved = localStorage.getItem('roi_password'); } catch (_) {}
    if (saved) {
        urls = await authenticate(saved);
        if (urls) { await load(); return; }
    }
    $('login-modal').classList.remove('hidden');
    $('password-input').focus();
}

$('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('password-input'), button = $('login-button'), text = $('login-text'), err = $('login-error');
    const password = input.value.trim();
    if (!password) return;
    button.disabled = true; text.textContent = 'Connexion…'; err.classList.add('hidden');
    urls = await authenticate(password);
    if (urls) {
        try { localStorage.setItem('roi_password', password); } catch (_) {}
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
    try { localStorage.removeItem('roi_password'); } catch (_) {}
    location.reload();
});
$('retry-btn').addEventListener('click', () => load());
$('periode').addEventListener('change', (e) => { S.periode = e.target.value; render(); });

// ==================== DONNÉES ====================

async function load() {
    $('loading').classList.remove('hidden');
    $('error').classList.add('hidden');
    $('main-content').classList.add('hidden');
    try {
        if (!urls.MILO_ASSISTANT_URL) {
            throw new Error('le webhook ne renvoie pas encore MILO_ASSISTANT_URL (fichier non câblé dans n8n)');
        }
        const r = await fetch(urls.MILO_ASSISTANT_URL, { cache: 'no-store' });
        if (!r.ok) throw new Error('fichier Milo indisponible (' + r.status + ')');
        const h = M.lireHistorique(await r.text());
        if (!h || !h.jours.length) throw new Error('fichier Milo illisible ou vide');
        S.historique = h;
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

function bornes() {
    const jours = S.historique.jours;
    const au = jours[jours.length - 1].jour;
    if (S.periode === 'tout') return { du: jours[0].jour, au };
    const d = new Date(au + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() - Number(S.periode) + 1);
    const du = d.toISOString().slice(0, 10);
    return { du: du < jours[0].jour ? jours[0].jour : du, au };
}

// ==================== RENDU ====================

function carte(titre, valeur, sous) {
    const div = document.createElement('div');
    div.className = 'at-card p-4';
    const t = document.createElement('p'); t.className = 'text-sm text-graphite'; t.textContent = titre;
    const v = document.createElement('p'); v.className = 'at-title text-3xl text-ink mt-1 tabular'; v.textContent = valeur;
    div.append(t, v);
    (Array.isArray(sous) ? sous : [sous]).filter(Boolean).forEach((s) => {
        const p = document.createElement('p'); p.className = 'text-xs text-graphite mt-1'; p.textContent = s;
        div.append(p);
    });
    return div;
}

function render() {
    const h = S.historique;
    const { du, au } = bornes();
    const t = M.totaux(h, du, au);
    const dernier = h.releves[h.releves.length - 1];
    const syn = (dernier && dernier.synthese) || {};

    $('maj-badge').textContent = 'Relevé du ' + jjmmaa(String(h.maj).slice(0, 10));
    $('maj-badge').classList.remove('hidden');
    $('periode-texte').textContent = 'du ' + jjmmaa(du) + ' au ' + jjmmaa(au) + ' · ' + t.jours + ' jours';

    const trous = [];
    const attendus = Math.round((new Date(au) - new Date(du)) / 86400000) + 1;
    if (t.jours < attendus) trous.push((attendus - t.jours) + ' jour(s) sans relevé sur la période');
    if (t.partiels) trous.push(t.partiels + ' jour(s) partiel(s), à compléter par le prochain relevé');
    $('avertissement').textContent = trous.length ? 'À savoir : ' + trous.join(' ; ') + '.' : '';
    $('avertissement').classList.toggle('hidden', !trous.length);

    // Jours ouvrés (lun.–ven.) de la période : base de la moyenne quotidienne.
    const ouvres = h.jours.filter(j => j.jour >= du && j.jour <= au && [1, 2, 3, 4, 5].includes(new Date(j.jour + 'T12:00:00Z').getUTCDay()));
    const echOuvres = ouvres.reduce((s, j) => s + (j.echanges || 0), 0);
    const coutSpec = syn.coutUsd && syn.coutUsd.specialite;
    const coutTot = syn.coutUsd && syn.coutUsd.total;

    const k = $('kpis');
    k.innerHTML = '';
    k.append(
        carte('Échanges', entier(t.echanges), [
            ouvres.length ? entier(echOuvres / ouvres.length) + ' par jour ouvré en moyenne' : null,
            t.taches ? entier(t.taches) + ' tâches programmées exécutées (' + entier(t.alertes) + ' alertes), hors échanges' : null,
        ]),
        carte('Taux d\'erreur', pct(t.tauxErreur), entier(t.erreurs) + ' échanges en erreur'),
        carte('Qualité (30 j au dernier relevé)', syn.noteMoyenne != null ? dec(syn.noteMoyenne, 1) + ' / 5' : '—', [
            syn.tempsMedianS != null ? 'temps de réponse médian : ' + dec(syn.tempsMedianS, 1) + ' s' : null,
            syn.echangesEnsemble ? pct(syn.echanges / syn.echangesEnsemble) + ' des échanges Milo passent par l\'Assistant' : null,
        ]),
        carte('Coût Milo sur la période', usd(t.coutMiloUsd), [
            coutSpec && coutTot ? 'Assistant : ' + pct(coutSpec / coutTot) + ' du coût Milo (30 j)' : null,
            coutSpec && syn.echanges ? usd(coutSpec / syn.echanges, 2) + ' par échange Assistant, tâches comprises (30 j)' : null,
            'déjà compris dans la dépense OpenRouter',
        ]),
    );

    const jours = h.jours.filter(j => j.jour >= du && j.jour <= au);
    barres($('c-echanges'), jours, j => j.echanges || 0, v => entier(v) + ' échanges');
    barres($('c-cout'), jours, j => j.coutMiloUsd || 0, v => usd(v, 2));

    const tb = $('semaines');
    tb.innerHTML = '';
    M.parSemaine({ jours }).slice().reverse().forEach((s) => {
        const tr = document.createElement('tr');
        [jjmmaa(s.semaine), s.jours + (s.jours < 7 ? ' / 7' : ''), entier(s.echanges), entier(s.erreurs), usd(s.coutMiloUsd, 2)]
            .forEach((v, i) => {
                const td = document.createElement('td');
                td.className = 'px-4 py-2' + (i ? ' text-right' : '');
                td.textContent = v;
                tr.append(td);
            });
        tb.append(tr);
    });
}

// Histogramme quotidien minimal, avec infobulle.
function barres(conteneur, jours, valeur, libelle) {
    conteneur.innerHTML = '';
    const W = 560, H = 220, G = 36, B = 22, T = 8;
    const svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img' }, conteneur);
    const max = Math.max(1, ...jours.map(valeur));
    const pas = (W - G - 4) / Math.max(1, jours.length);
    const y = v => H - B - (v / max) * (H - B - T);
    [0, 0.5, 1].forEach((f) => {
        const v = max * f;
        sv('line', { x1: G, x2: W, y1: y(v), y2: y(v), stroke: C.stone45, 'stroke-width': 1 }, svg);
        const tx = sv('text', { x: G - 4, y: y(v) + 3, 'text-anchor': 'end', class: 'axe' }, svg);
        tx.textContent = max >= 10 ? Math.round(v).toLocaleString('fr-FR') : dec(v, 1);
    });
    const tip = document.createElement('div');
    tip.className = 'tip hidden';
    conteneur.parentElement.append(tip);
    const etiquettes = Math.max(1, Math.ceil(jours.length / 8));
    jours.forEach((j, i) => {
        const v = valeur(j);
        const x = G + i * pas + pas * 0.15;
        const r = sv('rect', {
            x, y: y(v), width: Math.max(1, pas * 0.7), height: Math.max(0, H - B - y(v)),
            fill: j.partiel ? C.stone : C.ink, rx: 1.5,
        }, svg);
        r.addEventListener('mousemove', (e) => {
            tip.textContent = jjmmaa(j.jour) + ' · ' + libelle(v) + (j.partiel ? ' (partiel)' : '');
            tip.classList.remove('hidden');
            const box = conteneur.parentElement.getBoundingClientRect();
            tip.style.left = (e.clientX - box.left + 12) + 'px';
            tip.style.top = (e.clientY - box.top - 10) + 'px';
        });
        r.addEventListener('mouseleave', () => tip.classList.add('hidden'));
        if (i % etiquettes === 0) {
            const tx = sv('text', { x: x + pas * 0.35, y: H - 6, 'text-anchor': 'middle', class: 'axe' }, svg);
            tx.textContent = jjmm(j.jour);
        }
    });
}

start();
