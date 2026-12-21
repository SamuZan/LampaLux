import { z } from 'zod';
import { normalizzaPerRicerca } from '../i18n/formatta.ts';

/**
 * Schema di src/data/credits.manual.json: crediti che non vengono da npm (strumenti usati per
 * generare dati, progetti di riferimento, font e icone). Modificato a mano (CONTRIBUTING.it.md, «Dipendenze e licenze»).
 */

export const USO_SOLO_RIFERIMENTO = 'Consultato come riferimento, nessun codice copiato';

const dataIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data attesa nel formato AAAA-MM-GG');
const idVoce = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Id in kebab-case');

export const strumentoSchema = z.object({
  id: idVoce,
  nome: z.string().min(1),
  licenza: z.string().min(1),
  url: z.url(),
  /** Cosa è stato generato con lo strumento e dove si trova (es. "tabelle CIE in src/physics/data"). */
  generato: z.string().min(1),
});

export const riferimentoSchema = z.object({
  id: idVoce,
  nome: z.string().min(1),
  autore: z.string().min(1).nullable(),
  /** null = URL non ancora verificato: non si inventano indirizzi. */
  url: z.url().nullable(),
  /** SPDX se nota, altrimenti null. */
  licenza: z.string().min(1).nullable(),
  /** Dicitura esatta richiesta dalla specifica. */
  uso: z.union([
    z.literal(USO_SOLO_RIFERIMENTO),
    z
      .string()
      .regex(/^Codice adattato in: `[^`]+`$/, 'Formato: Codice adattato in: `percorso/file.ts`'),
  ]),
  consultatoIl: dataIso,
  /** true se nome, autore, URL e licenza sono stati controllati sulla pagina del progetto. */
  verificato: z.boolean(),
  note: z.string(),
});

export const fontIconaSchema = z.object({
  id: idVoce,
  nome: z.string().min(1),
  autore: z.string().min(1),
  licenza: z.string().min(1),
  url: z.url(),
});

export const creditiManualiSchema = z.object({
  strumenti: z.array(strumentoSchema),
  riferimenti: z.array(riferimentoSchema),
  fontIcone: z.array(fontIconaSchema),
});

export type CreditiManuali = z.infer<typeof creditiManualiSchema>;

// ── Dati generati da scripts/genera-licenze.mjs (src/data/generated/licenses.json) ──

export const pacchettoSchema = z.object({
  id: z.string(),
  nome: z.string(),
  versione: z.string(),
  licenza: z.string(),
  diretta: z.boolean(),
  /** false = installato ma non incluso nell'app per il browser (eccezione approvata). */
  distribuito: z.boolean(),
  eccezione: z.string().nullable(),
  motivoEccezione: z.string().nullable(),
  autore: z.string().nullable(),
  repository: z.string().nullable(),
  homepage: z.string().nullable(),
  testoLicenza: z.string().nullable(),
  testoNotice: z.string().nullable(),
});

export const licenzeGenerateSchema = z.object({
  generatoIl: z.iso.datetime(),
  strumento: z.string(),
  app: z.object({
    nome: z.string(),
    versione: z.string(),
    commit: z.string().nullable(),
    /** Testo del file LICENSE; null = licenza dell'app ancora da scegliere. */
    licenza: z.string().nullable(),
  }),
  pacchetti: z.array(pacchettoSchema),
});

export type Pacchetto = z.infer<typeof pacchettoSchema>;
export type LicenzeGenerate = z.infer<typeof licenzeGenerateSchema>;

/** Gruppo di licenza, per il colore del badge. */
export type FamigliaLicenza = 'permissiva' | 'apache' | 'mpl' | 'font' | 'altra';

export function famigliaLicenza(licenza: string): FamigliaLicenza {
  if (/^(MIT|ISC|0BSD|BSD-[23]-Clause|Unlicense|CC0-1\.0)$/.test(licenza)) return 'permissiva';
  if (/^Apache-2\.0$/.test(licenza)) return 'apache';
  if (/^MPL-2\.0$/.test(licenza)) return 'mpl';
  if (licenza === 'OFL-1.1') return 'font';
  return 'altra';
}

export interface FiltroPacchetti {
  testo: string;
  /** Licenza esatta, o 'tutte'. */
  licenza: string;
}

/** Pacchetti il cui nome, autore o licenza contengono il testo, con la licenza scelta. */
export function filtraPacchetti(
  pacchetti: readonly Pacchetto[],
  filtro: FiltroPacchetti,
): Pacchetto[] {
  const cercato = normalizzaPerRicerca(filtro.testo);
  return pacchetti.filter(
    (p) =>
      (filtro.licenza === 'tutte' || p.licenza === filtro.licenza) &&
      (!cercato ||
        [p.nome, p.autore ?? '', p.licenza].some((campo) =>
          normalizzaPerRicerca(campo).includes(cercato),
        )),
  );
}

/** Licenze presenti con il numero di pacchetti, dalla più usata. */
export function contaLicenze(pacchetti: readonly Pacchetto[]): [string, number][] {
  const conteggi = new Map<string, number>();
  for (const p of pacchetti) conteggi.set(p.licenza, (conteggi.get(p.licenza) ?? 0) + 1);
  return [...conteggi].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
