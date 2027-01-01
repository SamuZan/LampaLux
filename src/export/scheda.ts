import type { RisultatiProgetto } from '../confronto/calcolaRisultati.ts';
import { ATTACCHI_PORTALAMPADA } from '../data/attacchi.ts';
import {
  confrontaLivello,
  LIVELLO_LUCE_PREDEFINITO,
  livelloLucePerId,
} from '../data/livelliLuce.ts';
import { voceMassa } from '../data/masseComponenti.ts';
import { sistemaPerId } from '../data/multimateriale.ts';
import { altezzaEffettivaMm } from '../geometry/supporto/regoleBase.ts';
import type { MeshIndicizzata } from '../geometry/tipi.ts';
import { formatta } from '../i18n/formatta.ts';
import { LOCALE } from '../i18n/lingua.ts';
import { nomeSistema } from '../i18n/nomiMultimateriale.ts';
import testi from '../i18n/testi.ts';
import { lampadinaScelta } from '../render/luceLampadina.ts';
import { FILAMENTI } from '../data/filamenti.ts';
import { formattaOra } from '../steps/formattaOra.ts';
import { trovaMateriale } from '../steps/risultatiProgetto.ts';
import { motiviTermici } from '../steps/testiTermici.ts';
import { descriviFilamento } from '../steps/zoneColore.ts';
import { alimentazioneInUso } from '../store/alimentazione.ts';
import { cctEffettiva } from '../store/luce.ts';
import type { Progetto } from '../store/schema.ts';
import { formattaNumero } from '../ui/numeri.ts';
import { cambiDelPezzo, modoColore, tratti } from './3mf/index.ts';
import type { RigaGuida } from './3mf/guida.ts';
import { guidaAlimentazione, vaniFatti } from './alimentazione.ts';
import { filamentoDiffusore } from './diffusore.ts';
import { guidaKitLed } from './kitLed.ts';

/**
 * Contenuto della scheda riepilogativa dello step 7 (compito 7.4b), pronto da impaginare
 * (src/app/SchedaLampada.tsx). Nessun calcolo nuovo: i numeri sono quelli del confronto A/B e dello
 * step 6 (`calcolaRisultatiProgetto`). I prezzi si leggono dal progetto, così cambiarli nella scheda
 * non fa ripartire i calcoli. I testi possono avere i termini del glossario `[[id|parola]]`.
 */

export interface RigaScheda {
  etichetta: string;
  valore: string;
  /** Riquadro di colore davanti al valore. */
  hex?: string;
  sourceIds?: readonly string[] | undefined;
}

export interface FilamentoScheda {
  /** Pezzi che lo usano. */
  uso: string;
  nome: string;
  hex: string | null;
  /** Grammi, costo o perché mancano. */
  quantita: string;
  sourceIds: readonly string[];
}

export interface Scheda {
  nome: string;
  sottotitolo: string;
  /** I numeri grandi in cima ai risultati; vuoto se la luce non si può calcolare. */
  inEvidenza: RigaScheda[];
  /** Perché manca la luce; null se c'è. */
  motivoSenzaLuce: string | null;
  misure: RigaScheda[];
  lampadina: RigaScheda[];
  pezzi: { nome: string; quantita: number }[];
  filamenti: FilamentoScheda[];
  /** Sistema multimateriale o quote dei cambi, e avvertenza sui grammi. */
  noteFilamenti: string[];
  risultati: RigaScheda[];
  /** Perché il controllo termico non è «sicuro»; vuoto se lo è. */
  noteCalore: string[];
  comprare: RigaGuida[];
}

const t = testi.scheda;
const num = (v: number, decimali = 0) => formattaNumero(v, decimali);
/** Millimetri con un decimale solo se serve. */
const mm = (v: number) => num(v, Math.abs(v - Math.round(v)) < 0.05 ? 0 : 1);
const nomeTipo = (tipo: Progetto['lampada']['tipo']) => testi.anteprima.tipi[tipo];

/** «Philips Hue» + «Hue White» → «Philips Hue White»: la marca non si ripete nel modello. */
export function nomeLampadina({ brand, model }: { brand: string; model: string }): string {
  const parole = brand.split(' ');
  const k = parole.findIndex((_, i) => `${model} `.startsWith(`${parole.slice(i).join(' ')} `));
  return [...(k < 0 ? parole : parole.slice(0, k)), model].join(' ');
}

function ingombro({ posizioni }: MeshIndicizzata): [number, number, number] {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let k = 0; k < posizioni.length; k++) {
    const v = posizioni[k] ?? 0;
    min[k % 3] = Math.min(min[k % 3] ?? v, v);
    max[k % 3] = Math.max(max[k % 3] ?? v, v);
  }
  const lato = (i: number) => (max[i] ?? 0) - (min[i] ?? 0);
  return [lato(0), lato(1), lato(2)];
}

function misure(p: Progetto, r: RisultatiProgetto): RigaScheda[] {
  const { lampada, paralume } = p;
  const { supporto, paralume: geo } = r.anteprima;
  const m = t.misure;
  const tondo = (d: number, h: number) => formatta(m.tondo, { d: mm(d), h: mm(h) });
  const righe: RigaScheda[] = [];
  let altezzaParalume = paralume.altezzaMm;
  if (paralume.modello && geo) {
    const [x, y, z] = ingombro(geo);
    altezzaParalume = z;
    righe.push({
      etichetta: m.paralume,
      valore: formatta(m.scatola, { x: mm(x), y: mm(y), z: mm(z) }),
    });
  } else {
    righe.push(
      { etichetta: m.paralume, valore: tondo(paralume.diametroMm, paralume.altezzaMm) },
      { etichetta: m.parete, valore: formatta(m.mm, { v: mm(paralume.parete.spessoreMm) }) },
    );
  }

  if (lampada.tipo === 'sospensione') {
    righe.push({
      etichetta: m.cavo,
      valore: formatta(m.mm, { v: mm(lampada.sospensione.lunghezzaCavoMm) }),
    });
    return righe;
  }
  const alta = altezzaEffettivaMm(lampada);
  if (lampada.tipo === 'terra') {
    righe.push({ etichetta: m.zoccolo, valore: formatta(m.mm, { v: mm(alta) }) });
  } else {
    const lato = supporto?.diametroBaseMm ?? lampada.base.diametroMm;
    const { modo, forma, personalizzata } = lampada.base;
    const tonda =
      modo === 'standard'
        ? forma === 'rotonda'
        : personalizzata.pianta.tipo === 'cerchio' && personalizzata.pianta.proporzione === 1;
    const valore = tonda
      ? tondo(lato, alta)
      : modo === 'standard'
        ? formatta(m.scatola, { x: mm(lato), y: mm(lato), z: mm(alta) })
        : formatta(m.massima, { d: mm(lato), h: mm(alta) });
    righe.push({ etichetta: m.base, valore });
  }
  if (lampada.tipo === 'piantana') {
    const { diametroSteloMm, altezzaSteloMm } = lampada.piantana;
    righe.push({ etichetta: m.stelo, valore: tondo(diametroSteloMm, altezzaSteloMm) });
  }
  if (supporto) {
    righe.push({
      etichetta: m.totale,
      valore: formatta(m.mm, { v: mm(supporto.quotaParalumeMm + altezzaParalume) }),
    });
  }
  if (r.stabilita.stato === 'calcolato') {
    righe.push({
      etichetta: m.peso,
      valore: formatta(m.pesoValore, { g: num(Math.round(r.stabilita.massaTotaleG / 10) * 10) }),
    });
  }
  return righe;
}

function lampadina(p: Progetto): RigaScheda[] {
  const l = lampadinaScelta(p.lampadina);
  const m = t.lampadina;
  if (!l) return [{ etichetta: m.modello, valore: m.daScegliere }];
  // Le lampadine dell'utente non hanno fonti: sono misure sue.
  const sourceIds = 'sourceIds' in l ? l.sourceIds : undefined;
  const righe: RigaScheda[] = [{ etichetta: m.modello, valore: nomeLampadina(l), sourceIds }];
  if (l.code && !l.model.includes(l.code)) righe.push({ etichetta: m.codice, valore: l.code });
  righe.push(
    { etichetta: m.attacco, valore: testi.passoForma.attacco.tipi[l.base] },
    { etichetta: m.luce, valore: formatta(m.luceValore, { w: num(l.watt, 1), lm: num(l.lumen) }) },
  );
  const cct = cctEffettiva(l, p.lampadina);
  if (cct !== null)
    righe.push({ etichetta: m.cct, valore: formatta(m.cctValore, { k: num(cct) }) });
  return righe;
}

function pezzi(r: RisultatiProgetto): Scheda['pezzi'] {
  const elenco = new Map<string, number>();
  const n = r.stampa.pezzi ?? 1;
  elenco.set(n > 1 ? t.pezzi.paralumeDiviso : t.pezzi.paralume, n);
  for (const { tipo, quoteMontaggioMm } of r.anteprima.supporto?.parti ?? []) {
    const nome = testi.geometria.parti[tipo];
    elenco.set(nome, (elenco.get(nome) ?? 0) + quoteMontaggioMm.length);
  }
  return [...elenco].map(([nome, quantita]) => ({ nome, quantita }));
}

function filamenti(p: Progetto, r: RisultatiProgetto): Pick<Scheda, 'filamenti' | 'noteFilamenti'> {
  const m = t.filamenti;
  const { materiale } = p;
  const filo = r.paralume.filamento;
  const prezzo = p.simulazione.costi.prezzoFilamentoEuroKg;
  const densita = (id: string) => trovaMateriale(id, materiale, FILAMENTI)?.base ?? null;
  const voce = (
    uso: string,
    id: string | null,
    grammi: number | null,
    massimo: boolean,
  ): FilamentoScheda => {
    const d = id === null ? null : descriviFilamento(id, materiale);
    const base = id === null ? null : densita(id);
    const g = (v: number) => num(v, v < 10 ? 1 : 0);
    const quantita =
      grammi === null
        ? id === null
          ? ''
          : base?.densityGcm3 == null
            ? testi.passoSimulazione.risultati.filamento.senzaDensitaFilamento
            : '—'
        : formatta(prezzo === null ? m.grammi : m.grammiEuro, {
            g: g(grammi),
            euro: num((grammi / 1000) * (prezzo ?? 0), 2),
          });
    return {
      uso,
      nome: d?.nome ?? m.daScegliere,
      hex: d?.hex ?? null,
      quantita: massimo && grammi !== null ? formatta(m.alMassimo, { quantita }) : quantita,
      sourceIds: grammi === null ? [] : (base?.sourceIds ?? []),
    };
  };

  const righe: FilamentoScheda[] = filo?.perFilamento
    ? filo.perFilamento.map((f) => voce(m.paralume, f.filamentId, f.grammi, false))
    : [
        ...(materiale.zone.length > 0
          ? new Set(materiale.zone.map((z) => z.filamentId))
          : [materiale.filamentId]),
      ].map((id) => voce(m.paralume, id, filo?.grammiParalume ?? null, false));

  const parti = r.anteprima.supporto?.parti ?? [];
  const volume = (diffusore: boolean) =>
    parti
      .filter((x) => (x.tipo === 'diffusore') === diffusore)
      .reduce((s, x) => s + x.volumeMm3 * x.quoteMontaggioMm.length, 0);
  // g/cm³ → g/mm³: un centimetro cubo sono 1000 mm³.
  const grammiDi = (id: string | null, mm3: number) => {
    const d = id === null ? null : (densita(id)?.densityGcm3 ?? null);
    return d === null ? null : (mm3 * d) / 1000;
  };
  if (parti.some((x) => x.tipo === 'diffusore')) {
    const id = filamentoDiffusore(p);
    righe.push(voce(testi.geometria.parti.diffusore, id, grammiDi(id, volume(true)), false));
  }
  const altri = parti.some((x) => x.tipo !== 'diffusore');
  if (altri) {
    const id = materiale.filamentId;
    righe.push(voce(m.altri[p.lampada.tipo], id, grammiDi(id, volume(false)), true));
  }

  const note: string[] = [];
  const modo = modoColore(p);
  const sistema = sistemaPerId(p.export.sistemaMultimateriale);
  if (modo === 'volumi' && sistema) {
    note.push(formatta(m.sistema, { nome: nomeSistema(sistema) }));
  }
  const geo = r.anteprima.paralume;
  if (modo === 'quote') {
    // Diviso in pezzi, ogni pezzo ha le sue quote: stanno nelle istruzioni del 3MF.
    if (!geo || geo.divisione) note.push(m.cambiNelleIstruzioni);
    else {
      const { cambi } = cambiDelPezzo(
        geo,
        geo,
        tratti(materiale),
        geo.capovolta,
        materiale.stampa.altezzaStratoMm,
      );
      const elenco = cambi.map((c) =>
        formatta(m.cambio, {
          mm: num(c.quotaMm, 2),
          nome: descriviFilamento(c.filamentId, materiale)?.nome ?? c.filamentId,
        }),
      );
      note.push(formatta(m.cambi, { elenco: elenco.join('; ') }));
    }
  }
  if (altri) note.push(m.notaMassimo);
  return { filamenti: righe, noteFilamenti: note };
}

function luceInEvidenza(r: RisultatiProgetto): RigaScheda[] {
  const { luce } = r.paralume;
  if (!luce.ok) return [];
  const e = t.evidenza;
  const { flussoUscitaLm, perdita, colore } = luce.paralume;
  const notte = r.notte.ok ? r.notte.riepilogo.pavimento : null;
  return [
    { etichetta: e.uscita, valore: formatta(e.lm, { v: num(flussoUscitaLm) }) },
    { etichetta: e.persa, valore: formatta(e.percento, { v: num(perdita * 100) }) },
    {
      etichetta: e.colore,
      valore: formatta(e.kelvin, { v: num(Math.round(colore.temperatura.cctK / 10) * 10) }),
      hex: colore.schermo.hex,
    },
    ...(notte ? [{ etichetta: e.notte, valore: formatta(e.lux, { v: num(notte.medioLux) }) }] : []),
  ];
}

function risultati(p: Progetto, r: RisultatiProgetto): RigaScheda[] {
  const m = t.risultati;
  const righe: RigaScheda[] = [];
  const livello = livelloLucePerId(LIVELLO_LUCE_PREDEFINITO);
  if (r.notte.ok) {
    const { riepilogo } = r.notte;
    const stat = livello.superficie === 'pavimento' ? riepilogo.pavimento : riepilogo.pianoLavoro;
    if (stat) {
      righe.push({
        etichetta: m.notte,
        valore: formatta(m.livello[confrontaLivello(stat.medioLux, livello)], {
          min: num(livello.intervalloLux.min),
          max: num(livello.intervalloLux.max),
        }),
        sourceIds: livello.sourceIds,
      });
    }
  }
  if (r.giorno.ok) {
    const { riepilogo, soleNoto, fattoreLuceDiurna } = r.giorno;
    // Senza il luogo, o con il sole tramontato, la riga ripeterebbe i lux della notte.
    const lux = num(riepilogo.pavimento?.medioLux ?? 0);
    const luxNotte = num(r.notte.ok ? (r.notte.riepilogo.pavimento?.medioLux ?? 0) : 0);
    if (soleNoto && lux !== luxNotte) {
      righe.push({
        etichetta: formatta(m.giorno, { ora: formattaOra(p.simulazione.minutiDelGiorno) }),
        valore: formatta(m.luxPavimento, { v: lux }),
      });
    }
    // Stanza senza finestre: lo zero non dice niente.
    if (fattoreLuceDiurna && fattoreLuceDiurna.medio >= 0.05) {
      righe.push({
        etichetta: m.fld,
        valore: formatta(t.evidenza.percento, { v: num(fattoreLuceDiurna.medio, 1) }),
      });
    }
  }
  const s = r.stabilita;
  righe.push({
    etichetta: m.stabilita,
    valore:
      s.stato === 'calcolato'
        ? formatta(m.stabile[s.livello], { gradi: num(s.angoloGradi) })
        : s.stato === 'non_serve'
          ? m.appesa
          : m.nonCalcolata,
  });
  righe.push({
    etichetta: m.calore,
    valore: r.termico.ok
      ? formatta(m.caloreValore, {
          esito: testi.passoMateriale.termico.livelli[r.termico.esito.livello],
          gradi: num(r.termico.esito.temperaturaPareteC),
        })
      : m.nonCalcolata,
    ...(r.termico.ok ? { sourceIds: ['lampalux-stima-termica'] } : {}),
  });
  const { energia } = r.paralume;
  if (energia) {
    const { oreUsoGiorno, prezzoEnergiaEuroKwh } = p.simulazione.costi;
    const dati = {
      kwh: num(energia.kwhAnno, 1),
      ore: num(oreUsoGiorno, oreUsoGiorno % 1 ? 1 : 0),
      euro: num(energia.kwhAnno * (prezzoEnergiaEuroKwh ?? 0), 2),
    };
    righe.push({
      etichetta: m.consumo,
      valore: formatta(prezzoEnergiaEuroKwh === null ? m.consumoValore : m.consumoEuro, dati),
    });
  }
  return righe;
}

function comprare(p: Progetto, r: RisultatiProgetto): RigaGuida[] {
  const c = t.comprare;
  const { lampada, paralume } = p;
  const { supporto } = r.anteprima;
  const luce = lampadinaScelta(p.lampadina);
  const alimentazione = alimentazioneInUso(lampada);
  const riga = (testo: string, sourceIds?: readonly string[]): RigaGuida => ({
    testo,
    rientro: 0,
    sourceIds,
  });

  // Kit LED e power bank hanno già il loro elenco nella guida di stampa: si usa quello.
  const sezione = (sezioni: { titolo: string | null; righe: RigaGuida[] }[], titolo: string) =>
    sezioni.find((s) => s.titolo === titolo)?.righe ?? [];
  const kit = sezione(guidaKitLed(p).sezioni, testi.esportazioneKit.sezioneComprare);
  const righe: RigaGuida[] = [...kit];
  if (alimentazione === 'power_bank') {
    const batteria = sezione(
      guidaAlimentazione(p, vaniFatti(supporto?.parti ?? [])).sezioni,
      testi.esportazioneAlimentazione.sezioneComprare,
    );
    // La prima riga è la luce: con il kit c'è già.
    righe.push(...(kit.length > 0 ? batteria.slice(1) : batteria));
  } else {
    if (kit.length === 0) {
      righe.push(
        riga(luce ? formatta(c.lampadina, { nome: nomeLampadina(luce) }) : c.lampadinaDaScegliere),
      );
      const { tipo, integrato, fissaggio } = paralume.attacco;
      const misure = ATTACCHI_PORTALAMPADA.attacchi.find((a) => a.id === tipo);
      if (tipo === 'LED_STRIP') righe.push(riga(c.alimentatore));
      else if (misure && integrato) {
        const ghiera = fissaggio === 'ghiera' ? misure.ghiera : null;
        righe.push(
          ghiera
            ? riga(
                formatta(c.portalampadaGhiera, { tipo, filetto: ghiera.filetto }),
                ghiera.sourceIds,
              )
            : riga(
                formatta(
                  alimentazione === 'lampadina_ricaricabile'
                    ? c.portalampadaBatteria
                    : c.portalampada,
                  { tipo },
                ),
              ),
        );
        if (!ghiera || lampada.tipo !== 'sospensione')
          righe.push(riga(c.tubetto, misure.raccordo.sourceIds));
      }
    }
    if (alimentazione === 'filo') {
      righe.push(
        riga(
          lampada.tipo === 'sospensione'
            ? formatta(c.cavoSospensione, { m: num(lampada.sospensione.lunghezzaCavoMm / 1000, 2) })
            : c.cavo,
        ),
      );
    }
  }
  if (supporto?.lunghezzaTuboMm) {
    righe.push(
      riga(
        formatta(c.tubo, {
          d: mm(lampada.piantana.diametroSteloMm),
          mm: num(supporto.lunghezzaTuboMm),
        }),
      ),
    );
  }
  if (supporto?.zavorra) {
    const sabbia = voceMassa('sabbia');
    const g = (supporto.zavorra.volumeMm3 * sabbia.valore) / 1000;
    righe.push(riga(formatta(c.sabbia, { g: num(Math.ceil(g / 50) * 50) }), sabbia.sourceIds));
  }
  if ((r.stampa.pezzi ?? 1) > 1) righe.push(riga(c.colla));
  return righe;
}

export function creaScheda(p: Progetto, r: RisultatiProgetto): Scheda {
  const { luce } = r.paralume;
  return {
    nome: p.meta.nome,
    sottotitolo: formatta(t.sottotitolo, {
      tipo: nomeTipo(p.lampada.tipo),
      data: new Date(p.meta.modificatoIl).toLocaleDateString(LOCALE, { dateStyle: 'long' }),
    }),
    inEvidenza: luceInEvidenza(r),
    motivoSenzaLuce: luce.ok ? null : testi.passoSimulazione.risultati.luce.motivi[luce.motivo],
    misure: misure(p, r),
    lampadina: lampadina(p),
    pezzi: pezzi(r),
    ...filamenti(p, r),
    risultati: risultati(p, r),
    noteCalore: r.termico.ok && r.termico.esito.livello !== 'ok' ? motiviTermici(r.termico) : [],
    comprare: comprare(p, r),
  };
}
