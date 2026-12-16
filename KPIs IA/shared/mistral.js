// ============================================================================
// shared/mistral.js — coût Mistral relevé dans la console d'administration.
//
// SOURCE : admin.mistral.ai → Usage → onglet « Coûts », sur une période d'un
// mois calendaire (adresse ?view=costs&from=<ISO>&to=<ISO>). La console affiche
// le « coût total estimé » en euros et son détail (modèle, composant, usage, prix
// unitaire, coût). Son export CSV, lui, ne donne que des volumes (pages) : on
// relève donc le TEXTE de la vue Coûts, que parseReleve transforme en relevé.
//
// Pas d'API sans clé Admin (plans Enterprise seulement) : relevé mensuel à la
// main, déposé sur le webhook n8n kpis-ia-mistral, qui le fusionne dans
// DataFromMetabase/mistral_usage.json (signé MISTRAL_USAGE_URL).
//
// Usage DIRECT de l'API Mistral (OCR aujourd'hui) : les modèles Mistral appelés
// via OpenRouter sont déjà dans la dépense OpenRouter et n'apparaissent pas ici.
//
// Chargé après shared/utils.js. Expose `KPIMistral` (window) ; importable en Node.
// ============================================================================

const KPIMistral = (function () {
    'use strict';

    const TZ = 'Europe/Paris';

    // « 232,05€ » → 232.05 ; « 58,39 k » → 58390 ; « 1,2 M » → 1200000.
    function nombre(s) {
        if (s == null) return null;
        const m = /^\s*([\d\s  ]*\d(?:,\d+)?)\s*([kKM])?/.exec(String(s).replace('€', ''));
        if (!m) return null;
        let n = Number(m[1].replace(/[\s  ]/g, '').replace(',', '.'));
        if (m[2] === 'k' || m[2] === 'K') n *= 1e3;
        if (m[2] === 'M') n *= 1e6;
        return isFinite(n) ? Math.round(n * 1e6) / 1e6 : null;
    }

    // Instant → { jour: 'AAAA-MM-JJ', heure: 'HH:MM' } à l'heure de Paris.
    function local(iso) {
        const d = new Date(iso);
        const p = {};
        new Intl.DateTimeFormat('en-CA', {
            timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
            hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
        }).formatToParts(d).forEach((x) => { p[x.type] = x.value; });
        return { jour: p.year + '-' + p.month + '-' + p.day, heure: p.hour + ':' + p.minute };
    }

    function moisSuivant(mois) {
        const [a, m] = mois.split('-').map(Number);
        return m === 12 ? (a + 1) + '-01' : a + '-' + String(m + 1).padStart(2, '0');
    }

    // Texte de la vue Coûts (avec la ligne « URL: … » de la page, ou les bornes
    // passées en options) → relevé d'UN mois calendaire.
    function parseReleve(texte, options) {
        const o = options || {};
        const le = o.le || new Date().toISOString();
        const t = String(texte || '');
        const lignes = t.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

        let from = o.from, to = o.to;
        const url = /[?&]from=([^&\s]+)&to=([^&\s]+)/.exec(t);
        if (url) { from = from || decodeURIComponent(url[1]); to = to || decodeURIComponent(url[2]); }
        if (!from || !to || isNaN(new Date(from)) || isNaN(new Date(to))) {
            throw new Error('Période introuvable : ouvrir la vue Coûts avec ?view=costs&from=…&to=… (ou passer from/to).');
        }
        if (!/view=costs/.test(t) && !o.from) {
            throw new Error('Ce n\'est pas la vue « Coûts » de la console Mistral (?view=costs).');
        }
        const d = local(from), a = local(to);
        const mois = d.jour.slice(0, 7);
        const finMois = moisSuivant(mois) + '-01';
        if (a.jour > finMois || (a.jour === finMois && a.heure !== '00:00')) {
            throw new Error('Le relevé doit tenir dans un seul mois (' + mois + ') : il va jusqu\'au ' + a.jour + ' ' + a.heure + '.');
        }
        const complet = d.jour === mois + '-01' && d.heure === '00:00' && a.jour === finMois && a.heure === '00:00';

        const iTotal = lignes.indexOf('Coût total estimé');
        if (iTotal < 0) throw new Error('« Coût total estimé » introuvable dans le texte.');
        const coutEur = nombre(lignes[iTotal + 1]);
        const iReq = lignes.indexOf('Total des requêtes API');
        const requetes = iReq >= 0 ? nombre(lignes[iReq + 1]) : null;

        // Tableau « Coûts des modèles » : 6 cellules par ligne après l'en-tête
        // Modèle / Composant / Zone / Usage / Prix unitaire / Coût.
        const detail = [];
        const iTab = lignes.indexOf('Coûts des modèles');
        if (iTab >= 0) {
            let i = lignes.indexOf('Coût', iTab);
            if (i < 0) throw new Error('En-tête du tableau des coûts introuvable.');
            for (i = i + 1; i + 5 < lignes.length && !/résultats?$/.test(lignes[i]); i += 6) {
                const [modele, composant, zone, usage, prix, cout] = lignes.slice(i, i + 6);
                const unite = (/\/\s*(\S+)\s*$/.exec(prix) || [])[1] || null;
                detail.push({
                    modele, composant, zone,
                    usage: nombre(usage), unite,
                    prixUnitaireEur: nombre(prix),
                    coutEur: nombre(cout),
                });
            }
        }
        if (detail.length) {
            const somme = detail.reduce((s, x) => s + (x.coutEur || 0), 0);
            if (Math.abs(somme - coutEur) > 0.05) {
                throw new Error('Le détail (' + somme.toFixed(2) + ' €) ne rejoint pas le total (' + coutEur + ' €) : relire la copie.');
            }
        }
        return {
            type: 'mistral-releve', version: 1,
            le: new Date(le).toISOString(),
            mois, du: d.jour + ' ' + d.heure, au: a.jour + ' ' + a.heure, complet,
            coutEur, requetes, detail,
        };
    }

    // Fusionne un relevé dans l'historique (ou null). AUTONOME : son code est
    // recopié tel quel dans le nœud n8n de dépôt (tools/n8n-mistral-depot.js).
    // Un mois complet l'emporte sur un partiel ; à statut égal, la couverture la
    // plus longue (« au » le plus tardif), puis le relevé le plus récent.
    function mergeHistorique(historique, releve) {
        if (!releve || releve.type !== 'mistral-releve' || !/^\d{4}-\d{2}$/.test(releve.mois) || typeof releve.coutEur !== 'number') {
            throw new Error('Relevé Mistral attendu (type mistral-releve)');
        }
        const h = historique && historique.type === 'mistral-historique'
            ? historique
            : { type: 'mistral-historique', version: 1, mois: [] };
        const parMois = new Map((h.mois || []).map(m => [m.mois, m]));
        const ancien = parMois.get(releve.mois);
        let garder = false;
        if (ancien) {
            if (ancien.complet && !releve.complet) garder = true;
            else if (ancien.complet === releve.complet) {
                if (String(ancien.au) > String(releve.au)) garder = true;
                else if (String(ancien.au) === String(releve.au) && String(ancien.releveLe) > String(releve.le)) garder = true;
            }
        }
        if (!garder) {
            parMois.set(releve.mois, {
                mois: releve.mois, du: releve.du, au: releve.au, complet: releve.complet,
                coutEur: releve.coutEur, requetes: releve.requetes, detail: releve.detail || [],
                releveLe: releve.le,
            });
        }
        const mois = Array.from(parMois.values()).sort((a, b) => a.mois.localeCompare(b.mois));
        const maj = mois.reduce((x, m) => (String(m.releveLe) > x ? String(m.releveLe) : x), '');
        return { type: 'mistral-historique', version: 1, maj, mois };
    }

    // Coût par mois pour Pilotage IA : { 'AAAA-MM': { eur, complet, au } }.
    function eurParMois(historique) {
        const out = {};
        ((historique && historique.mois) || []).forEach((m) => {
            out[m.mois] = { eur: Number(m.coutEur) || 0, complet: !!m.complet, au: m.au };
        });
        return out;
    }

    function lireHistorique(texte) {
        try {
            const h = JSON.parse(String(texte || '').replace(/^﻿/, ''));
            return h && h.type === 'mistral-historique' && Array.isArray(h.mois) ? h : null;
        } catch (e) {
            return null;
        }
    }

    return { parseReleve, mergeHistorique, eurParMois, lireHistorique, nombre, local };
})();

if (typeof window !== 'undefined') window.KPIMistral = KPIMistral;
if (typeof module !== 'undefined' && module.exports) module.exports = KPIMistral;
