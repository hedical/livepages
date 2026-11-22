// ============================================================================
// tools/csv-to-autocontact-sps.js — convertit un export CSV du backoffice
// BTP Force (admin.btp-force.cloud/contacts) en `autocontact_sps.json`, le
// fichier que la page Autocontact SPS lit dans le bucket Supabase.
//
//     node tools/csv-to-autocontact-sps.js "export.csv" [sortie.json]
//     node tools/csv-to-autocontact-sps.js "ancien.csv" "recent.csv" [sortie.json]
//
// Plusieurs exports : ils sont FUSIONNÉS, dédoublonnés sur `Contact - id`, le
// fichier cité en dernier l'emportant (exports à chevauchement : le backoffice
// plafonne la période, et le dernier jour d'un export est souvent partiel).
// Les fichiers sont donc à passer du plus ancien au plus récent.
//
// Puis déposer le JSON produit dans le bucket `DataFromMetabase` (remplacer le
// fichier existant). Le webhook passwordROI le signe déjà sous le nom
// AUTOCONTACT_SPS_URL : rien d'autre à faire, la page prend la nouvelle donnée
// à la prochaine ouverture.
//
// DEUX RÈGLES qui expliquent ce script :
//   1. Le bucket est PUBLIC. Les colonnes nominatives des contacts externes
//      (nom, prénom, email, téléphone, fonction, qualité, id) ne sont donc PAS
//      recopiées — la page n'en a pas besoin, elle ne compte que des volumes.
//   2. La forme de sortie est celle des items GraphQL `listContactTrackings`.
//      Le jour où l'accès API est ouvert, n8n produira le même fichier et la
//      page n'aura pas à changer.
// ============================================================================

const fs = require('fs');
const path = require('path');
const KPI = require('../shared/utils.js');

const args = process.argv.slice(2);
const outPathArg = args.length > 1 && /\.json$/i.test(args[args.length - 1]) ? args.pop() : null;
const csvPaths = args;
if (!csvPaths.length) {
    console.error('Usage : node tools/csv-to-autocontact-sps.js "<export.csv>" ["<export plus récent.csv>"…] [sortie.json]');
    process.exit(1);
}
const outPath = outPathArg || path.join(path.dirname(csvPaths[csvPaths.length - 1]), 'autocontact_sps.json');

const COLUMNS = {
    date: 'Date',
    heure: 'Heure',
    origine: 'Origine',
    email: 'Utilisateur - email',
    nom: 'Utilisateur - nom',
    prenom: 'Utilisateur - prénom',
    direction: 'Direction',
    agence: 'Agence',
    service: 'Service de production',
    centre: 'Centre analytique',
    contactType: 'Contact - type',
    societe: 'Société',
    affaireNum: 'Affaire - numéro',
    affaireNom: 'Affaire - nom',
    projet: 'Projet IA',
    livrable: 'Livrable IA',
    typeLivrable: 'Type de livrable',
    proposes: 'Contacts proposés par le livrable'
};

// Clé de dédoublonnage entre exports : lue, jamais recopiée dans la sortie.
const CONTACT_ID = 'Contact - id';

const get = (row, i) => (i < row.length ? row[i] : '');
const nullIfEmpty = v => (v && v.trim() !== '' ? v : null);

// Lignes de tous les exports, indexées par identifiant de contact : un contact
// présent dans deux exports garde la version du plus récent (cité en dernier).
const merged = new Map();
let anonymous = 0;
for (const csvPath of csvPaths) {
    const rows = KPI.parseFullCSV(fs.readFileSync(csvPath, 'utf8').replace(/^﻿/, ''), ';');
    if (rows.length < 2) {
        console.error('CSV vide ou illisible :', csvPath);
        process.exit(1);
    }
    const headers = rows[0];
    const idx = {};
    const missing = [];
    for (const [key, label] of Object.entries(COLUMNS)) {
        idx[key] = headers.indexOf(label);
        if (idx[key] < 0) missing.push(label);
    }
    if (missing.length) {
        console.error(`Colonnes absentes de ${path.basename(csvPath)} (le backoffice a changé ?) :`, missing.join(', '));
        process.exit(1);
    }
    const iId = headers.indexOf(CONTACT_ID);
    if (iId < 0 && csvPaths.length > 1) {
        console.error(`Colonne « ${CONTACT_ID} » absente de ${path.basename(csvPath)} : fusion sans doublons impossible.`);
        process.exit(1);
    }
    let count = 0;
    rows.slice(1).forEach((row, i) => {
        const id = iId >= 0 ? get(row, iId) : '';
        merged.set(id || `#${anonymous++}`, { row, idx, file: path.basename(csvPath), line: i + 2 });
        count++;
    });
    console.log(`${path.basename(csvPath)} : ${count} lignes`);
}

const ignored = [];
const items = [...merged.values()].map(({ row, idx, file, line }) => {
    const date = KPI.parseFrDateTime(get(row, idx.date), get(row, idx.heure));
    if (!date) { ignored.push(`${file}:${line}`); return null; }
    return {
        createdAt: date.toISOString(),
        sourceType: get(row, idx.origine).toUpperCase() === 'IA' ? 'IA' : 'MANUAL',
        userEmail: get(row, idx.email),
        userFirstname: get(row, idx.prenom),
        userLastname: get(row, idx.nom),
        direction: nullIfEmpty(get(row, idx.direction)),
        agencyName: nullIfEmpty(get(row, idx.agence)),
        productionService: nullIfEmpty(get(row, idx.service)),
        analyticCenter: nullIfEmpty(get(row, idx.centre)),
        contactType: nullIfEmpty(get(row, idx.contactType)),
        companyName: nullIfEmpty(get(row, idx.societe)),
        affairNumber: nullIfEmpty(get(row, idx.affaireNum)),
        affairName: nullIfEmpty(get(row, idx.affaireNom)),
        projectId: nullIfEmpty(get(row, idx.projet)),
        deliverableId: nullIfEmpty(get(row, idx.livrable)),
        deliverableType: nullIfEmpty(get(row, idx.typeLivrable)),
        proposedCount: parseInt(get(row, idx.proposes), 10) || 0
    };
}).filter(Boolean).sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));

fs.writeFileSync(outPath, JSON.stringify(items), 'utf8');

const ia = items.filter(i => i.sourceType === 'IA').length;
const dates = items.map(i => i.createdAt).sort();
console.log(`${items.length} lignes écrites dans ${outPath}`);
console.log(`  dont IA : ${ia} · saisie manuelle : ${items.length - ia}`);
console.log(`  période : ${dates[0]} → ${dates[dates.length - 1]}`);
if (ignored.length) console.log(`  lignes ignorées (date illisible) : ${ignored.join(', ')}`);
console.log('\nÀ faire : remplacer autocontact_sps.json dans le bucket Supabase DataFromMetabase.');
