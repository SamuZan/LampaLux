// Genera l'immagine della litofania di esempio (src/data/presets/lampade.json, esempio
// «litofania»): un paesaggio notturno disegnato con la matematica (luna, colline, abeti), nessuna
// foto. PNG in scala di grigi a 8 bit, senza filtri di riga, scritto nel JSON come data URL.
// Uso: node scripts/genera-immagine-esempio.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const LARGHEZZA = 384;
const ALTEZZA = 160;
const FILE = new URL('../src/data/presets/lampade.json', import.meta.url);
const ID_ESEMPIO = 'litofania';

// Generatore pseudocasuale con seme fisso: l'immagine è sempre la stessa.
let seme = 7;
const caso = () => {
  seme = (seme * 1103515245 + 12345) % 2147483648;
  return seme / 2147483648;
};

/** Grigio 0–1 (0 = nero = parete più spessa, 1 = bianco = parete sottile, più luce). */
function pixel(x, y) {
  const u = x / LARGHEZZA;
  const v = y / ALTEZZA;
  // Cielo: chiaro in alto, un po' più scuro verso l'orizzonte.
  let g = 0.92 - 0.25 * v;
  // Luna piena con qualche cratere.
  const dl = Math.hypot(x - 280, y - 42);
  if (dl < 24) {
    g = 1;
    for (const [cx, cy, r] of [
      [272, 36, 6],
      [288, 50, 4],
      [284, 33, 3],
    ])
      if (Math.hypot(x - cx, y - cy) < r) g = 0.85;
  } else if (dl < 34) g = Math.max(g, 1 - (dl - 24) * 0.012);
  // Colline lontane e vicine: più vicine = più scure (parete più spessa).
  const lontane = 0.62 + 0.08 * Math.sin(u * 2 * Math.PI * 2 + 0.6) + 0.04 * Math.sin(u * 37);
  const vicine = 0.78 + 0.06 * Math.sin(u * 2 * Math.PI * 3 + 2) + 0.02 * Math.sin(u * 61);
  if (v > lontane) g = 0.45;
  if (v > vicine) g = 0.18;
  return g;
}

function immagine() {
  const valori = new Float32Array(LARGHEZZA * ALTEZZA);
  for (let y = 0; y < ALTEZZA; y++)
    for (let x = 0; x < LARGHEZZA; x++) valori[y * LARGHEZZA + x] = pixel(x, y);
  // Abeti sulle colline vicine: triangoli scuri.
  for (let k = 0; k < 14; k++) {
    const cx = Math.floor(caso() * LARGHEZZA);
    const base = Math.floor(ALTEZZA * (0.8 + caso() * 0.06));
    const alto = 14 + Math.floor(caso() * 14);
    for (let dy = 0; dy < alto; dy++) {
      const meta = Math.floor((dy / alto) * 6) + 1;
      for (let dx = -meta; dx <= meta; dx++) {
        const x = (cx + dx + LARGHEZZA) % LARGHEZZA;
        const y = base - alto + dy;
        if (y >= 0) valori[y * LARGHEZZA + x] = 0.12;
      }
    }
  }
  return valori;
}

// ── PNG minimo (IHDR, IDAT, IEND) ───────────────────────────────────────────

const TABELLA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(dati) {
  let c = 0xffffffff;
  for (const b of dati) c = TABELLA_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function blocco(tipo, dati) {
  const lunghezza = Buffer.alloc(4);
  lunghezza.writeUInt32BE(dati.length);
  const corpo = Buffer.concat([Buffer.from(tipo, 'ascii'), dati]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([lunghezza, corpo, crc]);
}
function png(valori) {
  const intestazione = Buffer.alloc(13);
  intestazione.writeUInt32BE(LARGHEZZA, 0);
  intestazione.writeUInt32BE(ALTEZZA, 4);
  intestazione[8] = 8; // bit per canale
  intestazione[9] = 0; // scala di grigi
  const righe = Buffer.alloc((LARGHEZZA + 1) * ALTEZZA);
  for (let y = 0; y < ALTEZZA; y++) {
    righe[y * (LARGHEZZA + 1)] = 0; // nessun filtro
    for (let x = 0; x < LARGHEZZA; x++)
      righe[y * (LARGHEZZA + 1) + 1 + x] = Math.round(valori[y * LARGHEZZA + x] * 255);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    blocco('IHDR', intestazione),
    blocco('IDAT', deflateSync(righe, { level: 9 })),
    blocco('IEND', Buffer.alloc(0)),
  ]);
}

const dataUrl = `data:image/png;base64,${png(immagine()).toString('base64')}`;
const esempi = JSON.parse(readFileSync(FILE, 'utf8'));
const esempio = esempi.esempi.find((e) => e.id === ID_ESEMPIO);
const livello = esempio?.progetto.paralume.parete.rilievo.livelli.find(
  (l) => l.tipo === 'immagine',
);
if (!livello) throw new Error(`Livello immagine dell'esempio «${ID_ESEMPIO}» non trovato`);
livello.immagineDataUrl = dataUrl;
writeFileSync(FILE, `${JSON.stringify(esempi, null, 2)}\n`);
console.log(`Immagine ${LARGHEZZA} × ${ALTEZZA} px scritta (${dataUrl.length} caratteri).`);
