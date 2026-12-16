// ============================================================================
// shared/milo.js — Milo, spécialité « Assistant » : relevés de la console.
//
// SOURCE : le tableau de bord de la console Milo
// (https://milo-console.groupe-btp-consultants.fr/?specialite=perso), filtré
// sur la spécialité Assistant. La console est rendue côté serveur derrière le
// SSO, sans export ni API : on en relève le TEXTE (Ctrl+A, Ctrl+C, ou lecture
// par Claude dans Chrome), que parseReleve transforme en relevé JSON.
//
// La console ne montre que les 30 derniers jours : l'historique se construit en
// FUSIONNANT les relevés successifs (mergeHistorique). La fusion tourne côté
// n8n, dans le workflow de dépôt (tools/n8n-milo-depot.js en génère le code) :
// l'historique vit dans le bucket, pas sur un poste.
//
// AGRÉGATS SEULEMENT : aucun e-mail, aucun contenu d'échange. Milo n'entre donc
// pas dans le catalogue des modules (pas de note d'adoption, pas d'agence).
//
// COÛT : la colonne « Milo » du tableau des coûts couvre TOUTES les spécialités
// visibles (pas le seul Assistant), et elle est déjà facturée par OpenRouter :
// c'est une PART de la dépense OpenRouter, jamais un coût à y ajouter.
//
// Chargé après shared/utils.js. Expose `KPIMilo` (window) ; importable en Node.
// ============================================================================

const KPIMilo = (function () {
    'use strict';

    const MOIS = {
        'janv': 1, 'jan': 1, 'févr': 2, 'fevr': 2, 'fév': 2, 'fev': 2, 'mars': 3, 'mar': 3,
        'avr': 4, 'mai': 5, 'juin': 6, 'juil': 7, 'août': 8, 'aout': 8,
        'sept': 9, 'sep': 9, 'oct': 10, 'nov': 11, 'déc': 12, 'dec': 12,
    };
    const JOUR_RE = /^(lun|mar|mer|jeu|ven|sam|dim)\.?\s+(\d{1,2})\s+([a-zéèûô]+)\.?\s*(.*)$/i;

    // « 1 869,80 » (espaces fines ou insécables) → 1869.8 ; « — » → null.
    function nombre(s) {
        if (s == null) return null;
        const t = String(s).replace(/[\s  $]/g, '').replace(',', '.');
        if (!t || t === '—' || t === '-') return null;
        const n = Number(t);
        return isFinite(n) ? n : null;
    }

    function pad(n) { return String(n).padStart(2, '0'); }

    // Jour de la console (« mer. 16 déc. », sans année) → « 2026-12-16 ».
    // L'année est celle du relevé, ou la précédente pour un mois postérieur.
    function dateDuJour(jj, moisTxt, le) {
        const m = MOIS[String(moisTxt).toLowerCase().replace(/\.$/, '')];
        if (!m) return null;
        const ref = new Date(le);
        let annee = ref.getFullYear();
        if (m > ref.getMonth() + 1) annee -= 1;
        return annee + '-' + pad(m) + '-' + pad(Number(jj));
    }

    // Section « titre » → { colonnes, lignes: [{ jour, cellules }] }.
    // `cellRe` découpe la fin de ligne en cellules quand il y a plusieurs
    // colonnes de données (APEX, MILO…).
    function lireTableau(lignes, debut, cellRe, le) {
        let i = debut + 1;
        while (i < lignes.length && !/^JOUR\b/i.test(lignes[i])) i++;
        if (i >= lignes.length) return null;
        const colonnes = lignes[i].replace(/^JOUR\s*/i, '').trim()
            .replace(/HORS CONVERSATION/i, 'HORS_CONVERSATION').split(/\s+/).map(c => c.toUpperCase());
        const out = [];
        for (i = i + 1; i < lignes.length; i++) {
            const m = JOUR_RE.exec(lignes[i]);
            if (!m) break;
            const jour = dateDuJour(m[2], m[3], le);
            if (!jour) break;
            const reste = m[4].trim();
            const cellules = colonnes.length === 1 ? [reste] : (reste.match(cellRe) || []).map(c => c.trim());
            out.push({ jour, cellules });
        }
        return { colonnes, lignes: out };
    }

    function cellule(tab, ligne, nom) {
        const k = tab.colonnes.indexOf(nom);
        return k >= 0 ? ligne.cellules[k] : undefined;
    }

    function indexDe(lignes, re) {
        for (let i = 0; i < lignes.length; i++) if (re.test(lignes[i])) return i;
        return -1;
    }

    // Carte « valeur / libellé » : la valeur est sur la ligne au-dessus.
    function carte(lignes, libelle) {
        const i = lignes.indexOf(libelle);
        return i > 0 ? { valeur: lignes[i - 1], suite: lignes[i + 1] || '' } : null;
    }

    // Texte du tableau de bord filtré sur une spécialité → relevé JSON.
    // options.le : instant du relevé (ISO) ; par défaut maintenant.
    function parseReleve(texte, options) {
        const le = (options && options.le) || new Date().toISOString();
        if (isNaN(new Date(le).getTime())) throw new Error('Date de relevé invalide : ' + le);
        const lignes = String(texte || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);

        const iJour = indexDe(lignes, /^Par jour\b/i);
        if (iJour < 0) throw new Error('Section « Par jour » introuvable : est-ce bien le tableau de bord de la console Milo ?');
        const spec = /^Par jour\s*·\s*(.+)$/i.exec(lignes[iJour]);
        if (!spec) throw new Error('Relevé non filtré : choisir la spécialité (Assistant) puis « Afficher » avant de copier la page.');
        const specialite = spec[1].trim();

        const echRe = /—|\d+\s*·\s*[\d,]+\s*s(?:\s+\d+\s+erreurs?)?/g;
        const tEch = lireTableau(lignes, iJour, echRe, le);
        if (!tEch || !tEch.lignes.length) throw new Error('Aucune ligne dans « Par jour ».');

        const jours = new Map();
        tEch.lignes.forEach((l) => {
            const c = cellule(tEch, l, 'MILO') || '';
            const m = /^(\d+)\s*·\s*([\d,]+)\s*s(?:\s+(\d+)\s+erreurs?)?/.exec(c);
            jours.set(l.jour, {
                jour: l.jour,
                echanges: m ? Number(m[1]) : 0,
                tempsMedianS: m ? nombre(m[2]) : null,
                erreurs: m && m[3] ? Number(m[3]) : 0,
            });
        });

        const iTaches = indexDe(lignes, /^Tâches programmées, par jour/i);
        if (iTaches >= 0) {
            const tT = lireTableau(lignes, iTaches, /—|\d+\s*·[^—]*?rien(?:\s+\d+\s+en échec)?/g, le);
            (tT ? tT.lignes : []).forEach((l) => {
                const j = jours.get(l.jour);
                if (!j) return;
                const c = cellule(tT, l, 'MILO') || '';
                const n = /^(\d+)/.exec(c);
                const al = /(\d+)\s+alertes?/.exec(c);
                const ech = /(\d+)\s+en échec/.exec(c);
                j.taches = n ? Number(n[1]) : 0;
                j.alertes = al ? Number(al[1]) : 0;
                j.tachesEchec = ech ? Number(ech[1]) : 0;
            });
        }

        let coutTotalUsd = null;
        let coutSpecialiteUsd = null;
        const iCout = indexDe(lignes, /^Coût du modèle, par jour/i);
        if (iCout >= 0) {
            const tC = lireTableau(lignes, iCout, /—|[\d\s  ]*\d,\d+\s*\$/g, le);
            (tC ? tC.lignes : []).forEach((l) => {
                const j = jours.get(l.jour);
                if (j) j.coutMiloUsd = nombre(cellule(tC, l, 'MILO')) || 0;
            });
            const bloc = lignes.slice(iCout, iCout + 6).join(' ');
            const tot = /Total\s*:\s*([\d\s  ]+,\d+)\s*\$/.exec(bloc);
            coutTotalUsd = tot ? nombre(tot[1]) : null;
            const reSpec = new RegExp('Par spécialité\\s*:.*?' + specialite.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
                + '\\s*:\\s*([\\d\\s\\u00a0\\u202f]+,\\d+)\\s*\\$', 'i');
            const ps = reSpec.exec(bloc);
            coutSpecialiteUsd = ps ? nombre(ps[1]) : null;
        }

        const synthese = {};
        const e = carte(lignes, 'échanges');
        if (e) {
            const m = /^(\d[\d\s  ]*)(?:·\s*dont\s+(\d+))?/.exec(e.valeur);
            if (m) synthese.echanges = nombre(m[1]);
            if (m && m[2]) synthese.echangesWeb = Number(m[2]);
            const ens = /ensemble\s*:\s*([\d\s  ]+)/.exec(e.suite);
            if (ens) synthese.echangesEnsemble = nombre(ens[1]);
        }
        const note = carte(lignes, 'note moyenne');
        if (note) synthese.noteMoyenne = nombre((/^([\d,]+)/.exec(note.valeur) || [])[1]);
        const basses = carte(lignes, 'notes 1 ou 2 (sur les notées)');
        if (basses) synthese.notesBasses = nombre((/^(\d+)/.exec(basses.valeur) || [])[1]);
        const tps = carte(lignes, 'temps de réponse médian');
        if (tps) synthese.tempsMedianS = nombre((/^([\d,]+)/.exec(tps.valeur) || [])[1]);
        const pers = carte(lignes, 'personnes avec des tâches');
        if (pers) {
            synthese.personnesAvecTaches = nombre((/^(\d+)/.exec(pers.valeur) || [])[1]);
            const act = /(\d+)\s+tâches actives/.exec(pers.valeur);
            if (act) synthese.tachesActives = Number(act[1]);
        }
        synthese.coutUsd = { total: coutTotalUsd, specialite: coutSpecialiteUsd };

        const liste = Array.from(jours.values()).sort((a, b) => a.jour.localeCompare(b.jour));
        return {
            type: 'milo-releve',
            version: 1,
            le: new Date(le).toISOString(),
            specialite,
            fenetre: { du: liste[0].jour, au: liste[liste.length - 1].jour },
            synthese,
            jours: liste,
        };
    }

    // Fusionne un relevé dans l'historique (ou null) et renvoie le nouvel
    // historique. AUTONOME (aucune référence extérieure) : son code source est
    // recopié tel quel dans le nœud n8n de dépôt.
    //
    // Le premier et le dernier jour d'une fenêtre de 30 jours glissants sont
    // PARTIELS (la fenêtre démarre et s'arrête à l'heure du relevé). Un jour
    // complet l'emporte toujours sur un jour partiel ; à statut égal, le relevé
    // le plus récent gagne.
    function mergeHistorique(historique, releve) {
        if (!releve || releve.type !== 'milo-releve' || !Array.isArray(releve.jours) || !releve.fenetre) {
            throw new Error('Relevé Milo attendu (type milo-releve)');
        }
        const h = historique && historique.type === 'milo-historique'
            ? historique
            : { type: 'milo-historique', version: 1, specialite: releve.specialite, releves: [], jours: [] };
        if (h.specialite !== releve.specialite) {
            throw new Error('Spécialité du relevé (' + releve.specialite + ') ≠ historique (' + h.specialite + ')');
        }
        const parJour = new Map((h.jours || []).map(j => [j.jour, j]));
        releve.jours.forEach((j) => {
            const partiel = j.jour === releve.fenetre.du || j.jour === releve.fenetre.au;
            const neuf = Object.assign({}, j, { partiel, releveLe: releve.le });
            const ancien = parJour.get(j.jour);
            if (ancien) {
                if (!ancien.partiel && partiel) return;
                if (ancien.partiel === partiel && String(ancien.releveLe) > String(releve.le)) return;
            }
            parJour.set(j.jour, neuf);
        });
        const releves = (h.releves || []).filter(r => r.le !== releve.le);
        releves.push({ le: releve.le, fenetre: releve.fenetre, synthese: releve.synthese });
        releves.sort((a, b) => String(a.le).localeCompare(String(b.le)));
        return {
            type: 'milo-historique',
            version: 1,
            specialite: h.specialite,
            maj: releves[releves.length - 1].le,
            releves,
            jours: Array.from(parJour.values()).sort((a, b) => a.jour.localeCompare(b.jour)),
        };
    }

    // Totaux d'une plage de jours [du, au] (« AAAA-MM-JJ », bornes incluses).
    function totaux(historique, du, au) {
        const jours = ((historique && historique.jours) || [])
            .filter(j => (!du || j.jour >= du) && (!au || j.jour <= au));
        const t = { jours: jours.length, echanges: 0, erreurs: 0, taches: 0, alertes: 0, tachesEchec: 0, coutMiloUsd: 0, partiels: 0 };
        jours.forEach((j) => {
            t.echanges += j.echanges || 0;
            t.erreurs += j.erreurs || 0;
            t.taches += j.taches || 0;
            t.alertes += j.alertes || 0;
            t.tachesEchec += j.tachesEchec || 0;
            t.coutMiloUsd += j.coutMiloUsd || 0;
            if (j.partiel) t.partiels += 1;
        });
        t.premierJour = jours.length ? jours[0].jour : null;
        t.dernierJour = jours.length ? jours[jours.length - 1].jour : null;
        t.tauxErreur = t.echanges > 0 ? t.erreurs / t.echanges : null;
        return t;
    }

    // Coût Milo par mois (« AAAA-MM » → USD) et nombre de jours couverts.
    function coutParMois(historique) {
        const out = {};
        ((historique && historique.jours) || []).forEach((j) => {
            const m = j.jour.slice(0, 7);
            if (!out[m]) out[m] = { usd: 0, jours: 0 };
            out[m].usd += j.coutMiloUsd || 0;
            out[m].jours += 1;
        });
        return out;
    }

    // Lundi (« AAAA-MM-JJ ») de la semaine d'un jour.
    function lundi(jour) {
        const d = new Date(jour + 'T12:00:00Z');
        d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
        return d.toISOString().slice(0, 10);
    }

    // Série hebdomadaire : [{ semaine, echanges, erreurs, coutMiloUsd, jours }].
    function parSemaine(historique) {
        const m = new Map();
        ((historique && historique.jours) || []).forEach((j) => {
            const s = lundi(j.jour);
            if (!m.has(s)) m.set(s, { semaine: s, echanges: 0, erreurs: 0, coutMiloUsd: 0, jours: 0 });
            const e = m.get(s);
            e.echanges += j.echanges || 0;
            e.erreurs += j.erreurs || 0;
            e.coutMiloUsd += j.coutMiloUsd || 0;
            e.jours += 1;
        });
        return Array.from(m.values()).sort((a, b) => a.semaine.localeCompare(b.semaine));
    }

    // Lit le fichier du bucket (texte JSON) ; null s'il n'est pas un historique.
    function lireHistorique(texte) {
        try {
            const h = JSON.parse(String(texte || '').replace(/^﻿/, ''));
            return h && h.type === 'milo-historique' && Array.isArray(h.jours) ? h : null;
        } catch (e) {
            return null;
        }
    }

    return { parseReleve, mergeHistorique, totaux, coutParMois, parSemaine, lundi, lireHistorique, nombre };
})();

if (typeof window !== 'undefined') window.KPIMilo = KPIMilo;
if (typeof module !== 'undefined' && module.exports) module.exports = KPIMilo;
