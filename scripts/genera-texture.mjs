/**
 * Converte le mappe di altezza originali (Poly Haven, ambientCG) nelle immagini del catalogo delle
 * texture (src/data/texture/): grigio a 8 bit, 512 px, senza i dislivelli larghi, contrasto disteso
 * su 0-1 (1 = sporge).
 *
 * Uso: npm run texture -- <cartella degli originali>
 * Gli originali stanno fuori dal repository. L'elenco viene da catalogo.json; il nome del file
 * originale si ricava da `origine.url`:
 *   - https://polyhaven.com/a/<id>   → <id>_disp_1k.png (mappa «Displacement», PNG 1K)
 *   - https://ambientcg.com/a/<Id>   → <Id>_1K-PNG_Displacement.png (dentro <Id>_1K-PNG.zip)
 *
 * sharp è già installata (catena di manifold-3d, scripts/licenze-eccezioni.json): serve solo qui,
 * in Node, e non entra nell'app.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const LATO = 512;
const QUALITA_WEBP = 95;
/** Quota di pixel tagliata a ogni estremo: pochi punti isolati non devono schiacciare il resto. */
const TAGLIO = 0.002;
/**
 * Raggio (sigma, in pixel) della sfocatura che isola i dislivelli larghi da togliere. Nelle scansioni
 * occupano buona parte dell'altezza e il disegno risulterebbe più basso della profondità scelta.
 * Scelto a occhio: più piccolo svuota le pietre grandi, più grande lascia ondulati i mattoni.
 */
const SIGMA_DISLIVELLI = 24;
const LIMITE_BYTE = 1.5 * 1024 * 1024;

const DESTINAZIONE = fileURLToPath(new URL('../src/data/texture/', import.meta.url));
const cartella = process.argv[2];
if (!cartella) {
  console.error('Uso: npm run texture -- <cartella degli originali>');
  process.exit(1);
}

function nomeOriginale(url) {
  const { hostname, pathname } = new URL(url);
  const id = pathname.split('/').pop();
  if (hostname === 'polyhaven.com') return `${id}_disp_1k.png`;
  if (hostname === 'ambientcg.com') return `${id}_1K-PNG_Displacement.png`;
  throw new Error(`Sito non previsto: ${url}`);
}

/** Altezze a 16 bit del primo canale (gli altri, se ci sono, sono copie o trasparenza). */
async function leggiAltezze(percorso) {
  const { data, info } = await sharp(percorso)
    .toColourspace('grey16')
    .raw({ depth: 'ushort' })
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const fattore = width / LATO;
  if (width !== height || !Number.isInteger(fattore))
    throw new Error(`${percorso}: ${width}×${height}, atteso un quadrato multiplo di ${LATO}`);
  return {
    pixel: new Uint16Array(data.buffer, data.byteOffset, data.byteLength / 2),
    lato: width,
    canali: channels,
    fattore,
  };
}

/** Media di blocchi interi: a differenza di un filtro con bordo, la ripetizione resta esatta. */
function riduci({ pixel, lato, canali, fattore }) {
  const ridotta = new Float64Array(LATO * LATO);
  for (let y = 0; y < lato; y++)
    for (let x = 0; x < lato; x++)
      ridotta[Math.floor(y / fattore) * LATO + Math.floor(x / fattore)] +=
        pixel[(y * lato + x) * canali] / fattore ** 2;
  return ridotta;
}

/** Sfocatura gaussiana lungo un verso; l'immagine continua dall'altro lato, come quando si ripete. */
function sfoca(altezze, passo, passoAltro) {
  const raggio = 3 * SIGMA_DISLIVELLI;
  const pesi = Array.from({ length: 2 * raggio + 1 }, (_, i) =>
    Math.exp(-((i - raggio) ** 2) / (2 * SIGMA_DISLIVELLI ** 2)),
  );
  const somma = pesi.reduce((a, b) => a + b);
  const sfocata = new Float64Array(altezze.length);
  for (let j = 0; j < LATO; j++)
    for (let i = 0; i < LATO; i++) {
      let h = 0;
      for (const [k, peso] of pesi.entries())
        h += peso * altezze[j * passoAltro + ((i + k - raggio + LATO) % LATO) * passo];
      sfocata[j * passoAltro + i * passo] = h / somma;
    }
  return sfocata;
}

/** Toglie i dislivelli larghi: resta il disegno. */
function appiattisci(altezze) {
  const larghe = sfoca(sfoca(altezze, 1, LATO), LATO, 1);
  return altezze.map((h, i) => h - larghe[i]);
}

function distendi(altezze) {
  const ordinate = Float64Array.from(altezze).sort();
  const minimo = ordinate[Math.floor(TAGLIO * (ordinate.length - 1))];
  const massimo = ordinate[Math.ceil((1 - TAGLIO) * (ordinate.length - 1))];
  if (!(massimo > minimo)) throw new Error('mappa piatta');
  return Buffer.from(
    altezze.map((h) =>
      Math.round(255 * Math.min(1, Math.max(0, (h - minimo) / (massimo - minimo)))),
    ),
  );
}

const { texture } = JSON.parse(readFileSync(join(DESTINAZIONE, 'catalogo.json'), 'utf8'));
const originali = texture.map((t) => join(cartella, nomeOriginale(t.origine.url)));
const mancanti = originali.filter((percorso) => !existsSync(percorso));
if (mancanti.length > 0) {
  console.error(`Mancano gli originali:\n${mancanti.join('\n')}`);
  process.exit(1);
}

let totale = 0;
for (const [i, t] of texture.entries()) {
  const grigi = distendi(appiattisci(riduci(await leggiAltezze(originali[i]))));
  const immagine = await sharp(grigi, { raw: { width: LATO, height: LATO, channels: 1 } })
    .webp({ quality: QUALITA_WEBP, effort: 6 })
    .toBuffer();
  writeFileSync(join(DESTINAZIONE, t.file), immagine);
  totale += immagine.length;
  console.log(`${t.file.padEnd(28)} ${(immagine.length / 1024).toFixed(1)} KiB`);
}
console.log(`Totale: ${(totale / 1024 / 1024).toFixed(2)} MiB`);
if (totale > LIMITE_BYTE) {
  console.error('Il catalogo supera 1,5 MiB.');
  process.exit(1);
}
