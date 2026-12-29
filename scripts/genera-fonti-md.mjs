/**
 * Genera docs/FONTI_DATI.md (versione leggibile su GitHub del registro delle fonti) a partire da
 * src/data/sources.json, contando quante voci dei database usano ciascuna fonte.
 *
 * Esecuzione: `npm run sources`. La validazione completa (schema zod, fonti inesistenti,
 * voci verificate senza fonte primaria) è in tests/fonti.test.ts: qui si controlla solo il minimo
 * per non generare un documento sbagliato.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const radice = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { fonti } = JSON.parse(readFileSync(join(radice, 'src/data/sources.json'), 'utf-8'));

const CATEGORIE = {
  lampadine: 'Lampadine',
  filamenti: 'Filamenti',
  fisica_colore: 'Fisica e colore',
  sole_cielo: 'Sole e cielo',
  stanza_luce: 'Stanza e livelli di luce',
  misure_utente: "Misure dell'utente",
  componenti_stampa: 'Portalampada, componenti e stampa',
};
const TIPI = {
  scheda_tecnica_produttore: 'Scheda tecnica del produttore',
  documentazione_produttore: 'Documentazione del produttore',
  database_community: 'Database della community',
  norma_o_standard: 'Norma o standard',
  pubblicazione_scientifica: 'Pubblicazione scientifica',
  tabella_ufficiale: 'Tabella ufficiale',
  misura_utente: "Misura dell'utente",
  stima_interna: 'Stima interna',
};
const OBBLIGATORI = [
  'id',
  'categoria',
  'titolo',
  'editore',
  'url',
  'tipo',
  'consultatoIl',
  'affidabilita',
];

for (const fonte of fonti) {
  const mancanti = OBBLIGATORI.filter((campo) => !fonte[campo]);
  if (mancanti.length || !CATEGORIE[fonte.categoria] || !TIPI[fonte.tipo]) {
    console.error(
      `Fonte non valida (${fonte.id ?? '?'}): campi mancanti o sconosciuti ${mancanti.join(', ')}`,
    );
    process.exit(1);
  }
}

// ── Conteggio degli utilizzi (stesse regole di src/data/fonti.ts) ──────────

const utilizzi = new Map(fonti.map((fonte) => [fonte.id, []]));

function file(cartella, estensione) {
  if (!existsSync(cartella)) return [];
  return readdirSync(cartella).flatMap((nome) => {
    const percorso = join(cartella, nome);
    if (statSync(percorso).isDirectory()) return file(percorso, estensione);
    return percorso.endsWith(estensione) ? [percorso] : [];
  });
}

function visita(valore, origine) {
  if (Array.isArray(valore)) return valore.forEach((v) => visita(v, origine));
  if (typeof valore !== 'object' || valore === null) return;
  if (Array.isArray(valore.sourceIds)) {
    for (const id of valore.sourceIds) utilizzi.get(id)?.push(`${origine} → ${valore.id ?? '?'}`);
  }
  Object.values(valore).forEach((v) => visita(v, origine));
}

const cartelleDati = ['bulbs', 'filaments', 'presets'].map((c) => join(radice, 'src/data', c));
cartelleDati.push(join(radice, 'src/physics/data'));
for (const percorso of [
  ...cartelleDati.flatMap((c) => file(c, '.json')),
  join(radice, 'src/data/attacchi.json'),
  join(radice, 'src/data/stampante.json'),
  join(radice, 'src/data/multimateriale.json'),
  join(radice, 'src/data/powerbank.json'),
]) {
  visita(
    JSON.parse(readFileSync(percorso, 'utf-8')),
    relative(radice, percorso).replace(/\\/g, '/'),
  );
}
for (const percorso of file(join(radice, 'src/physics'), '.ts')) {
  const testo = readFileSync(percorso, 'utf-8');
  for (const [, id] of testo.matchAll(/sourceId\s*:\s*['"]?([a-z0-9]+(?:-[a-z0-9]+)*)/g)) {
    utilizzi.get(id)?.push(relative(radice, percorso).replace(/\\/g, '/'));
  }
}

// ── Documento ───────────────────────────────────────────────────────────────

const cella = (testo) =>
  String(testo ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\n/g, ' ');
const date = fonti.map((f) => f.consultatoIl).sort();
const perAffidabilita = (livello) => fonti.filter((f) => f.affidabilita === livello).length;

const righe = [
  '# Fonti dei dati',
  '',
  '<!-- File generato da `npm run sources` a partire da src/data/sources.json: non modificarlo a mano. -->',
  '',
  '> **In English:** this is the list of every source behind the data Lampalux uses (bulb lumens, filament translucency, colour tables, light levels). It is generated from `src/data/sources.json` and is in Italian: titles, publishers and URLs are as published, the notes are in Italian. Each entry lists title, publisher, URL, type, date consulted, licence or terms, data used, reliability (*alta* = high, *media* = medium, *bassa* = low) and notes.',
  '',
  'Ogni numero usato da Lampalux (lumen delle lampadine, trasparenza dei filamenti, tabelle di colore, livelli di luce) rimanda a una di queste fonti tramite il campo `sourceIds`.',
  '',
  '- **Affidabilità**: alta = dato ufficiale del produttore o di un ente; media = community o valori tipici; bassa = stima.',
  '- **Verificato / stimato**: una voce è *verificata* se almeno una sua fonte è una scheda tecnica, una documentazione del produttore o una tabella ufficiale; altrimenti è *stimata*.',
  '- Le simulazioni sono stime (circa ±20–30% senza calibrazione) e i dati dei produttori possono cambiare nel tempo.',
  '',
  '## Riepilogo',
  '',
  `- Fonti registrate: ${fonti.length} (affidabilità alta ${perAffidabilita('alta')}, media ${perAffidabilita('media')}, bassa ${perAffidabilita('bassa')})`,
  `- Consultazione più vecchia: ${date[0] ?? '—'}`,
  `- Fonti non ancora usate da nessuna voce: ${[...utilizzi.values()].filter((u) => u.length === 0).length}`,
  '',
];

for (const [categoria, etichetta] of Object.entries(CATEGORIE)) {
  const gruppo = fonti
    .filter((fonte) => fonte.categoria === categoria)
    .sort((a, b) => a.titolo.localeCompare(b.titolo, 'it'));
  if (gruppo.length === 0) continue;
  righe.push(`## ${etichetta}`, '');
  for (const fonte of gruppo) {
    const usi = utilizzi.get(fonte.id);
    righe.push(
      `### <a id="fonte-${fonte.id}"></a>${fonte.titolo}`,
      '',
      '| Campo | Valore |',
      '|---|---|',
      `| Id | \`${fonte.id}\` |`,
      `| Editore | ${cella(fonte.editore)} |`,
      `| Link | <${fonte.url}> |`,
      `| Tipo | ${TIPI[fonte.tipo]} |`,
      `| Affidabilità | ${fonte.affidabilita} |`,
      `| Consultata il | ${fonte.consultatoIl} |`,
      `| Licenza o termini | ${cella(fonte.licenzaOTermini)} |`,
      `| Dati usati | ${cella(fonte.datiUsati)} |`,
      `| Voci che la usano | ${usi.length === 0 ? 'nessuna (per ora)' : usi.length} |`,
      ...(fonte.note ? [`| Note | ${cella(fonte.note)} |`] : []),
      '',
    );
  }
}

righe.push(
  '## Limiti e precisione',
  '',
  '- I risultati della simulazione sono stime, indicativamente ±20–30% senza calibrazione del materiale, non calcoli certificati.',
  '- I valori delle norme tecniche (es. livelli di illuminamento consigliati) sono indicativi e arrotondati: non sostituiscono la norma.',
  '- I dati dei produttori possono cambiare: la data di consultazione indica quando sono stati controllati.',
  "- Per segnalare un errore, indica l'id della fonte o della voce e il valore corretto con il link alla fonte.",
  '',
);

writeFileSync(join(radice, 'docs/FONTI_DATI.md'), righe.join('\n'));
console.log(`docs/FONTI_DATI.md: ${fonti.length} fonti.`);
