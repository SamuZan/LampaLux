import atkinsonLatino from '@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2?url';
import atkinsonLatinoEsteso from '@fontsource-variable/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-ext-wght-normal.woff2?url';
import bricolageLatino from '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2?url';
import bricolageLatinoEsteso from '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-ext-wght-normal.woff2?url';
import type { LivelloRilievo } from './livelli.ts';

/**
 * Font dei testi del rilievo, caricati nel Web Worker della geometria (FontFace + `self.fonts`)
 * dagli stessi file woff2 dell'interfaccia (@fontsource-variable, licenza OFL-1.1, già nei
 * Crediti). Sono font variabili (peso 200–800): il grassetto è il peso 700. Si caricano solo i
 * sottoinsiemi latino e latino esteso, con gli intervalli Unicode dei file CSS del pacchetto.
 */

type FontLivello = Extract<LivelloRilievo, { tipo: 'testo' }>['font'];

const LATINO =
  'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const LATINO_ESTESO =
  'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';

const FILE: Record<FontLivello, { famiglia: string; latino: string; esteso: string }> = {
  atkinson: {
    famiglia: 'Lampalux Atkinson Hyperlegible Next',
    latino: atkinsonLatino,
    esteso: atkinsonLatinoEsteso,
  },
  bricolage: {
    famiglia: 'Lampalux Bricolage Grotesque',
    latino: bricolageLatino,
    esteso: bricolageLatinoEsteso,
  },
};

/** I font dei worker (WorkerGlobalScope.fonts) non sono nei tipi DOM. */
interface AmbitoConFont {
  fonts?: { add(font: FontFace): void };
}

const caricati = new Map<FontLivello, Promise<string>>();

async function carica(font: FontLivello): Promise<string> {
  const ambito = self as unknown as AmbitoConFont;
  if (typeof FontFace === 'undefined' || !ambito.fonts) throw new Error('FontFace non disponibile');
  const { famiglia, latino, esteso } = FILE[font];
  const facce = [
    new FontFace(famiglia, `url(${latino})`, { weight: '200 800', unicodeRange: LATINO }),
    new FontFace(famiglia, `url(${esteso})`, { weight: '200 800', unicodeRange: LATINO_ESTESO }),
  ];
  await Promise.all(facce.map((f) => f.load()));
  for (const f of facce) ambito.fonts.add(f);
  return famiglia;
}

/** Nome della famiglia da usare in `ctx.font`, una volta caricato il font. */
export function famigliaFont(font: FontLivello): Promise<string> {
  let promessa = caricati.get(font);
  if (!promessa) {
    promessa = carica(font);
    caricati.set(font, promessa);
    promessa.catch(() => caricati.delete(font));
  }
  return promessa;
}
