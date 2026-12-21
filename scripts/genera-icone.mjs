/**
 * Genera le icone PNG dell'app installabile (compito 8.1a) da public/icone/logo.svg.
 *
 * Uscite in public/icone/:
 *   - icona-192.png, icona-512.png      icone normali: quadrato con angoli arrotondati
 *   - icona-maskable-512.png            icona «maskable»: quadrato pieno, simbolo ridotto perché
 *                                       Android può ritagliarla in cerchio (zona sicura = cerchio di
 *                                       diametro 80 %: https://w3c.github.io/manifest/#icon-masks)
 *   - apple-touch-icon-180.png          per «Aggiungi alla schermata Home» su iPhone/iPad
 *
 * Uscita in desktop/risorse/ (compito 11.3, fuori da public/ perché non serve all'app web):
 *   - icona.ico                         icona dell'eseguibile per Windows, stesso disegno di
 *                                       icona-512.png, 7 immagini (16, 24, 32, 48, 64, 128, 256 px)
 *
 * Lo sfondo è il colore --sfondo del tema notte (src/app/app.css). Strumento: @resvg/resvg-js
 * (MPL-2.0, solo in sviluppo: i PNG generati si committano).
 *
 * Esecuzione: `npm run icone`.
 */
import { Resvg } from '@resvg/resvg-js';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const radice = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cartella = join(radice, 'public/icone');
const SFONDO = '#141127';

const logo = readFileSync(join(cartella, 'logo.svg'), 'utf8');
// Contenuto del logo senza il tag <svg> esterno: viene annidato in un nuovo <svg>.
const simbolo = logo.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');

/** SVG quadrato di 512 unità: sfondo (angoli `raggio`) e simbolo ridotto a `scala`. */
function composizione(scala, raggio) {
  const lato = 512 * scala;
  const scarto = (512 - lato) / 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">` +
    `<rect width="512" height="512" rx="${raggio}" fill="${SFONDO}"/>` +
    `<svg x="${scarto}" y="${scarto}" width="${lato}" height="${lato}" viewBox="0 0 512 512">` +
    `${simbolo}</svg></svg>`
  );
}

function disegna(svg, pixel) {
  return new Resvg(svg, { fitTo: { mode: 'width', value: pixel } }).render().asPng();
}

function scrivi(nome, svg, pixel) {
  const png = disegna(svg, pixel);
  writeFileSync(join(cartella, nome), png);
  console.log(`${nome}: ${pixel}×${pixel} px, ${png.length} byte`);
}

const normale = composizione(0.9, 96);
scrivi('icona-192.png', normale, 192);
scrivi('icona-512.png', normale, 512);
scrivi('apple-touch-icon-180.png', normale, 180);
// Simbolo entro il cerchio di raggio 230 del logo: 230 × 0.8 = 184 < 204,8 (zona sicura).
scrivi('icona-maskable-512.png', composizione(0.8, 0), 512);

/**
 * File ICO con immagini PNG (formato accettato da Windows Vista in poi): intestazione ICONDIR di
 * 6 byte (riservato 0, tipo 1 = icona, numero di immagini), una voce ICONDIRENTRY di 16 byte per
 * immagine (larghezza e altezza in un byte, 0 = 256; colori 0; riservato 0; piani 1; 32 bit per
 * pixel; lunghezza e posizione dei dati), poi i PNG uno dopo l'altro.
 * Formato: https://learn.microsoft.com/en-us/previous-versions/ms997538(v=msdn.10)
 */
function ico(immagini) {
  const testa = Buffer.alloc(6 + 16 * immagini.length);
  testa.writeUInt16LE(0, 0);
  testa.writeUInt16LE(1, 2);
  testa.writeUInt16LE(immagini.length, 4);
  let posizione = testa.length;
  immagini.forEach(({ pixel, png }, i) => {
    const voce = 6 + 16 * i;
    testa.writeUInt8(pixel >= 256 ? 0 : pixel, voce);
    testa.writeUInt8(pixel >= 256 ? 0 : pixel, voce + 1);
    testa.writeUInt8(0, voce + 2);
    testa.writeUInt8(0, voce + 3);
    testa.writeUInt16LE(1, voce + 4);
    testa.writeUInt16LE(32, voce + 6);
    testa.writeUInt32LE(png.length, voce + 8);
    testa.writeUInt32LE(posizione, voce + 12);
    posizione += png.length;
  });
  return Buffer.concat([testa, ...immagini.map((i) => i.png)]);
}

const cartellaDesktop = join(radice, 'desktop/risorse');
mkdirSync(cartellaDesktop, { recursive: true });
const icona = ico(
  [16, 24, 32, 48, 64, 128, 256].map((pixel) => ({ pixel, png: disegna(normale, pixel) })),
);
writeFileSync(join(cartellaDesktop, 'icona.ico'), icona);
console.log(`desktop/risorse/icona.ico: 16-256 px, ${icona.length} byte`);
