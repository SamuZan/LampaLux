import { sistemaPerId } from '../../data/multimateriale.ts';
import { nomeFamiglia, nomeSistema } from '../../i18n/nomiMultimateriale.ts';
import { formatta } from '../../i18n/formatta.ts';
import testi from '../../i18n/testi.ts';
import type { Progetto } from '../../store/schema.ts';
import { formattaNumero } from '../../ui/numeri.ts';
import { altoEStretto } from '../../geometry/stampabilita.ts';
import type { MeshIndicizzata } from '../../geometry/tipi.ts';
import { analizzaTesto } from '../../ui/termini.ts';
import { guidaAlimentazione, type VaniFatti } from '../alimentazione.ts';
import { guidaDiffusore } from '../diffusore.ts';
import { guidaKitLed } from '../kitLed.ts';
import type { PiattoPronto } from './index.ts';
import type { Filamento3mf } from './nucleo.ts';

/**
 * Guida «Come stampare» (compito 7.1d): una sola fonte per `istruzioni.txt` nello ZIP e per la
 * finestra che Lampalux mostra dopo l'export. Le righe sono testi di it.json, con i termini del
 * glossario marcati `[[id|parola]]` (nel file di testo restano solo le parole).
 */

export interface RigaGuida {
  testo: string;
  /** 0 = riga della sezione, 1 = dettaglio della riga sopra. */
  rientro: 0 | 1;
  /** Fonti del dato scritto nella riga, mostrate nell'app con `SourceLink`. */
  sourceIds?: readonly string[] | undefined;
}

export interface SezioneGuida {
  /** null per l'intestazione (slicer e sistema). */
  titolo: string | null;
  righe: RigaGuida[];
  /** Le precauzioni si mostrano come avviso. */
  precauzioni?: boolean;
}

export interface GuidaStampa {
  nomeProgetto: string;
  sezioni: SezioneGuida[];
}

export interface IngressoGuida {
  progetto: Progetto;
  modo: 'uno' | 'volumi' | 'quote';
  filamenti: readonly Filamento3mf[];
  piatti: readonly PiattoPronto[];
  lunghezzaTuboMm: number | null;
  /** Il paralume si stampa capovolto (attacco in alto). */
  capovolta: boolean;
  /** Il paralume è diviso in pezzi da incollare. */
  diviso: boolean;
  /** C'è la parte `diffusore` tra i pezzi (compito 9.2c). */
  diffusoreStampato: boolean;
  /** Vani del power bank e della sabbia fatti dalla geometria (compito 14.4d). */
  vani: VaniFatti;
}

/** Sotto questa profondità un rilievo è «sottile» e si consigliano strati più bassi: scelta di progetto. */
const RILIEVO_SOTTILE_MM = 1;
/** Fonte: `prusa-help-altezza-strato` (sources.json); sotto questa misura la pagina lo sconsiglia. */
const STRATO_FINE_MM = 0.1;

const t3 = testi.esportazione3mf;
const tp = testi.precauzioni;
const mm = (v: number) => formattaNumero(v, 2);
const riga = (testo: string, rientro: 0 | 1 = 0): RigaGuida => ({ testo, rientro });

export function guidaStampa({
  progetto,
  modo,
  filamenti,
  piatti,
  lunghezzaTuboMm,
  capovolta,
  diviso,
  diffusoreStampato,
  vani,
}: IngressoGuida): GuidaStampa {
  const sistema = sistemaPerId(progetto.export.sistemaMultimateriale);
  const sezioni: SezioneGuida[] = [
    {
      titolo: null,
      righe: [
        riga(formatta(t3.slicer, { slicer: nomeFamiglia(progetto.export.slicer) })),
        riga(
          formatta(t3.sistema, {
            sistema: sistema ? nomeSistema(sistema) : progetto.export.sistemaMultimateriale,
          }),
        ),
      ],
    },
  ];

  // Nello step 7 le istruzioni si leggono prima di creare i file: i nomi non ci sono ancora.
  const file: RigaGuida[] = piatti.length === 0 ? [riga(t3.fileDaScaricare)] : [];
  if (piatti.length > 1) file.push(riga(formatta(t3.piuPiatti, { n: piatti.length })));
  for (const p of piatti) {
    const pezzi = p.piatto.oggetti
      .map((o) => formatta(t3.pezzo, { nome: o.nome, quantita: o.copie.length }))
      .join(', ');
    file.push(riga(formatta(t3.file, { file: p.nomeFile, pezzi })));
    if (p.fuoriMisura) file.push(riga(t3.fuoriMisura, 1));
  }
  sezioni.push({ titolo: t3.sezioneFile, righe: file });

  const elencoFilamenti = filamenti.map((f, i) =>
    riga(formatta(t3.filamento, { n: i + 1, nome: f.nome, hex: f.hex.toUpperCase() })),
  );
  if (modo === 'volumi') elencoFilamenti.push(riga(t3.notaVolumi));
  if (modo === 'quote') {
    elencoFilamenti.push(
      riga(sistema?.tipo === 'manuale_a_quota' ? t3.notaManuale : t3.notaVaseZone),
    );
  }
  sezioni.push({
    titolo: modo === 'volumi' ? t3.filamentiSlot : t3.filamenti,
    righe: elencoFilamenti,
  });

  // Impostazioni consigliate (le stesse per tutti i piatti tranne il vase mode).
  const stampa = progetto.materiale.stampa;
  const scritte =
    piatti.length > 0
      ? piatti.every((p) => p.scritto.impostazioniNelFile)
      : progetto.export.slicer === 'prusaslicer';
  const inVase = progetto.paralume.parete.modalita === 'vase_mode';
  sezioni.push({
    titolo: t3.impostazioni,
    righe: [
      riga(formatta(t3.strato, { mm: mm(stampa.altezzaStratoMm) })),
      ...(piatti.length === 0 && inVase
        ? [riga(formatta(t3.vaseMode, { file: t3.fileParalume }))]
        : []),
      // Con più piatti uguali, o prima di crearli, basta una riga sola.
      ...((piatti.length > 1 && piatti.every((p) => !p.piatto.impostazioni.vaseMode)) ||
      (piatti.length === 0 && !inVase)
        ? [riga(formatta(t3.pareti, { file: t3.tuttiIFile, n: stampa.pareti }))]
        : piatti.map((p) =>
            riga(
              p.piatto.impostazioni.vaseMode
                ? formatta(t3.vaseMode, { file: p.nomeFile })
                : formatta(t3.pareti, { file: p.nomeFile, n: stampa.pareti }),
            ),
          )),
      riga(
        scritte
          ? t3.impostazioniNelFile
          : progetto.export.slicer === 'bambu_orca'
            ? t3.impostazioniAManoSlicer
            : t3.impostazioniAMano,
      ),
    ],
  });

  const conCambi = piatti.filter((p) => p.piatto.cambi.length > 0);
  if (conCambi.length > 0) {
    sezioni.push({
      titolo: t3.sezioneCambi,
      righe: conCambi.flatMap((p) => [
        riga(
          formatta(t3.cambiFile, {
            file: p.nomeFile,
            inizio: p.piatto.filamenti[p.piatto.oggetti[0]?.volumi[0]?.filamento ?? 0]?.nome ?? '',
          }),
        ),
        ...p.piatto.cambi.map((c) =>
          riga(
            formatta(t3.cambio, {
              quota: mm(c.quotaMm),
              fine: mm(c.fineStratoMm),
              nome: c.filamento.nome,
              hex: c.filamento.hex.toUpperCase(),
            }),
            1,
          ),
        ),
        riga(p.scritto.cambiNelFile ? t3.cambiNelFile : t3.cambiAMano, 1),
      ]),
    });
  }

  // Kit LED piatto: kit, cosa comprare, stampa dell'inserto, montaggio (compito 9.1d).
  const kit = guidaKitLed(progetto);
  sezioni.push(...kit.sezioni);
  // Diffusore: filamento, come si stampa e montaggio (compito 9.2c).
  sezioni.push(...guidaDiffusore(progetto, diffusoreStampato));

  // Montaggio a filo o a batteria e come si accende (compiti 14.4a e 14.4d).
  const alimentazione = guidaAlimentazione(progetto, vani);
  sezioni.push(...alimentazione.sezioni);

  const precauzioni: RigaGuida[] = [...kit.precauzioni, ...alimentazione.precauzioni];
  if (piatti.some((p) => p.piatto.impostazioni.vaseMode)) precauzioni.push(riga(tp.vaseMode));
  if (capovolta) precauzioni.push(riga(tp.capovolto));
  if (diviso) precauzioni.push(riga(tp.pezzi));
  precauzioni.push(
    ...consiglioBrim(
      piatti.flatMap((p) =>
        p.piatto.oggetti.map((o) => ({ nome: o.nome, volumi: o.volumi.map((v) => v.mesh) })),
      ),
    ),
  );
  precauzioni.push(...precauzioniTexture(progetto));
  if (lunghezzaTuboMm) {
    precauzioni.push(riga(formatta(testi.esportazione.tubo, { mm: Math.round(lunghezzaTuboMm) })));
  }
  precauzioni.push(riga(t3.orientamento), riga(t3.controlla));
  sezioni.push({ titolo: t3.sezionePrecauzioni, righe: precauzioni, precauzioni: true });

  return { nomeProgetto: progetto.meta.nome, sezioni };
}

/** Texture sul fianco di base o zoccolo: niente supporti e, se è sottile, strati più bassi (13.3). */
function precauzioniTexture({ lampada, materiale }: Progetto): RigaGuida[] {
  const { sorgente, profonditaMm } = lampada.base.texture;
  if (lampada.tipo === 'sospensione' || sorgente.tipo === 'nessuna') return [];
  const strato = consiglioStrato(profonditaMm, materiale.stampa.altezzaStratoMm);
  return [riga(tp.texture), ...(strato ? [riga(strato)] : [])];
}

/** Brim per i pezzi alti e stretti (segmenti dello stelo), che poggiano su poco piatto. */
export function consiglioBrim(
  pezzi: readonly { nome: string; volumi: readonly MeshIndicizzata[] }[],
): RigaGuida[] {
  const nomi = [...new Set(pezzi.filter((p) => altoEStretto(p.volumi)).map((p) => p.nome))];
  return nomi.length > 0 ? [riga(formatta(tp.brim, { pezzi: nomi.join(', ') }))] : [];
}

/** Consiglio sull'altezza dello strato per un rilievo sottile; null se non serve. */
export function consiglioStrato(profonditaMm: number, altezzaStratoMm: number): string | null {
  return profonditaMm < RILIEVO_SOTTILE_MM && altezzaStratoMm > STRATO_FINE_MM
    ? formatta(tp.textureStrato, { mm: mm(STRATO_FINE_MM) })
    : null;
}

/** Testo senza i marcatori del glossario: `[[id|parola]]` → «parola». */
export function senzaMarcatori(testo: string): string {
  return analizzaTesto(testo)
    .map((p) => (p.tipo === 'testo' ? p.valore : (p.testo ?? p.id)))
    .join('');
}

/** `istruzioni.txt`: UTF-8 con BOM e righe Windows, come `pezzi.txt`. */
export function guidaInTesto(guida: GuidaStampa): string {
  const righe = [
    formatta(t3.titolo, { nome: guida.nomeProgetto }),
    ...sezioniInRighe(guida.sezioni),
  ];
  return String.fromCharCode(0xfeff) + righe.join('\r\n');
}

/** Sezioni come righe di testo, ognuna preceduta da una riga vuota (anche per `pezzi.txt`). */
export function sezioniInRighe(sezioni: readonly SezioneGuida[]): string[] {
  const righe: string[] = [];
  for (const s of sezioni) {
    righe.push('');
    if (s.titolo) righe.push(`${s.titolo}:`);
    const base = s.titolo ? '  ' : '';
    for (const r of s.righe) {
      righe.push(`${base}${r.rientro ? '  ' : ''}${senzaMarcatori(r.testo)}`);
    }
  }
  return righe;
}
