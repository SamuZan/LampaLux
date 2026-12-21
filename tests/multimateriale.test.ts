import { describe, expect, it } from 'vitest';
import dati from '../src/data/multimateriale.json';
import {
  datiMultimaterialeSchema,
  FAMIGLIE_3MF,
  multimaterialeDopoCambioStampante,
  multimaterialePredefinito,
  SISTEMA_MANUALE,
  SISTEMI_MULTIMATERIALE,
  sistemiPerStampante,
} from '../src/data/multimateriale.ts';
import { STAMPANTE_PERSONALIZZATA, STAMPANTI } from '../src/data/stampante.ts';
import { leggiProgetto } from '../src/store/fileProgetto.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { VERSIONE_SCHEMA } from '../src/store/schema.ts';

/** Sistemi multimateriale (src/data/multimateriale.json), scelta nel progetto e migrazione 3 → 4. */

const idStampanti = STAMPANTI.map((s) => s.id);
const copia = () => JSON.parse(JSON.stringify(dati)) as typeof dati;
type Sistema = (typeof dati.sistemi)[number];
const primo = (d: typeof dati) => d.sistemi[0] as Sistema;

describe('validatore dei sistemi multimateriale', () => {
  it('accetta i dati del progetto', () => {
    const esito = datiMultimaterialeSchema(idStampanti).safeParse(dati);
    expect(esito.error?.issues ?? []).toEqual([]);
  });

  it('rifiuta stampanti non in elenco, id ripetuti e il manuale mancante', () => {
    const schema = datiMultimaterialeSchema(idStampanti);
    const stampanteIgnota = copia();
    primo(stampanteIgnota).stampantiCompatibili = ['non-esiste'];
    expect(schema.safeParse(stampanteIgnota).success).toBe(false);

    const ripetuti = copia();
    ripetuti.sistemi.push(primo(ripetuti));
    expect(schema.safeParse(ripetuti).success).toBe(false);

    const senzaManuale = copia();
    senzaManuale.sistemi = senzaManuale.sistemi.filter((s) => s.id !== SISTEMA_MANUALE);
    expect(schema.safeParse(senzaManuale).success).toBe(false);
  });

  it('un sistema con hardware deve avere slicer, famiglia e numero di filamenti', () => {
    const schema = datiMultimaterialeSchema(idStampanti);
    const senzaFamiglia = copia();
    (primo(senzaFamiglia) as { famiglia3mf: string | null }).famiglia3mf = null;
    expect(schema.safeParse(senzaFamiglia).success).toBe(false);
    const tipoSbagliato = copia();
    primo(tipoSbagliato).tipo = 'scanner';
    expect(schema.safeParse(tipoSbagliato).success).toBe(false);
  });

  it('ha le tre famiglie di formato 3MF e i sistemi richiesti dal compito', () => {
    expect(FAMIGLIE_3MF).toEqual(['bambu_orca', 'prusaslicer', '3mf_standard']);
    const id = SISTEMI_MULTIMATERIALE.map((s) => s.id);
    for (const atteso of [
      'bambu-ams',
      'bambu-ams-lite',
      'bambu-ams-2-pro',
      'prusa-mmu3',
      'prusa-xl-multiutensile',
      'prusa-indx',
      'creality-cfs',
      'anycubic-ace-pro',
      'elegoo-canvas',
      'flashforge-ifs',
      'snapmaker-u1',
      'qidi-box',
      SISTEMA_MANUALE,
    ])
      expect(id).toContain(atteso);
  });
});

describe('sistemi per stampante', () => {
  it('ogni stampante, anche quella con misure a mano, ha almeno il sistema manuale', () => {
    for (const id of [...idStampanti, STAMPANTE_PERSONALIZZATA]) {
      const sistemi = sistemiPerStampante(id).map((s) => s.id);
      expect(sistemi, id).toContain(SISTEMA_MANUALE);
      expect(sistemi.at(-1), id).toBe(SISTEMA_MANUALE);
    }
    expect(sistemiPerStampante(STAMPANTE_PERSONALIZZATA).map((s) => s.id)).toEqual([
      SISTEMA_MANUALE,
    ]);
  });

  it('predefinito: AMS lite per la A1, MMU3 per la MK4S, manuale per la K1C', () => {
    expect(multimaterialePredefinito('bambu-a1')).toEqual({
      sistemaMultimateriale: 'bambu-ams-lite',
      slicer: 'bambu_orca',
    });
    expect(multimaterialePredefinito('prusa-mk4s')).toEqual({
      sistemaMultimateriale: 'prusa-mmu3',
      slicer: 'prusaslicer',
    });
    expect(multimaterialePredefinito('creality-k1c')).toEqual({
      sistemaMultimateriale: SISTEMA_MANUALE,
      slicer: '3mf_standard',
    });
    expect(multimaterialePredefinito(STAMPANTE_PERSONALIZZATA).slicer).toBe('3mf_standard');
  });

  it('cambio di stampante: tiene il sistema se funziona ancora, altrimenti il predefinito', () => {
    const ams2 = { sistemaMultimateriale: 'bambu-ams-2-pro', slicer: '3mf_standard' } as const;
    expect(multimaterialeDopoCambioStampante('bambu-p2s', ams2)).toEqual(ams2);
    expect(multimaterialeDopoCambioStampante('prusa-mk4s', ams2)).toEqual(
      multimaterialePredefinito('prusa-mk4s'),
    );
    const manuale = { sistemaMultimateriale: SISTEMA_MANUALE, slicer: 'bambu_orca' } as const;
    expect(multimaterialeDopoCambioStampante('prusa-mk4s', manuale)).toEqual({
      sistemaMultimateriale: SISTEMA_MANUALE,
      slicer: 'prusaslicer',
    });
  });
});

describe('progetto: sistema multimateriale e slicer', () => {
  it('un progetto nuovo ha il predefinito della stampante di riferimento', () => {
    const p = creaProgettoPredefinito('Nuovo');
    expect(p.versioneSchema).toBe(VERSIONE_SCHEMA);
    expect(p.export.sistemaMultimateriale).toBe('bambu-ams-lite');
    expect(p.export.slicer).toBe('bambu_orca');
  });

  it('migrazione 3 → 4: ogni progetto riceve il predefinito della sua stampante', () => {
    const attuale = creaProgettoPredefinito('Vecchio');
    const { sistemaMultimateriale: _s, slicer: _f, ...esportazione } = attuale.export;
    void _s;
    void _f;
    const versione3 = (stampante: string) => ({
      ...attuale,
      versioneSchema: 3,
      export: { ...esportazione, stampante: { ...esportazione.stampante, id: stampante } },
    });

    const a1 = leggiProgetto(versione3('bambu-a1'));
    expect(a1.ok && a1.progetto.export.sistemaMultimateriale).toBe('bambu-ams-lite');
    expect(a1.ok && a1.progetto.versioneSchema).toBe(VERSIONE_SCHEMA);
    expect(a1.ok && a1.progetto.materiale).toEqual(attuale.materiale);

    const k1c = leggiProgetto(versione3('creality-k1c'));
    expect(k1c.ok && k1c.progetto.export).toMatchObject({
      sistemaMultimateriale: SISTEMA_MANUALE,
      slicer: '3mf_standard',
    });

    const mia = leggiProgetto(versione3(STAMPANTE_PERSONALIZZATA));
    expect(mia.ok && mia.progetto.export.sistemaMultimateriale).toBe(SISTEMA_MANUALE);
  });

  it('un progetto della versione 1 arriva alla 4 con stampante e sistema predefiniti', () => {
    const attuale = creaProgettoPredefinito('Molto vecchio');
    const { dividiInParti, impostazioniBambuStudio } = attuale.export;
    const esito = leggiProgetto({
      ...attuale,
      versioneSchema: 1,
      export: { dividiInParti, impostazioniBambuStudio },
    });
    expect(esito.ok && esito.progetto.export).toEqual(attuale.export);
  });
});
