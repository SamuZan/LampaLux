import { describe, expect, it } from 'vitest';
import {
  ATTIVITA_LUCE,
  confrontaLivello,
  LIVELLI_LUCE,
  livelliLuceSchema,
  livelloLucePerId,
} from '../src/data/livelliLuce.ts';
import testi from '../src/i18n/it.json';
import dati from '../src/data/presets/livelliLuce.json';

describe('livelli indicativi di illuminamento (presets/livelliLuce.json)', () => {
  it('ha una voce per ogni attività, con nome in it.json', () => {
    expect(LIVELLI_LUCE.map((l) => l.id).sort()).toEqual([...ATTIVITA_LUCE].sort());
    for (const id of ATTIVITA_LUCE)
      expect(testi.passoSimulazione.luceStanza.livelli.attivita[id]).toBeTruthy();
  });

  it('valori della fonte: lettura 300–500 lx sul piano di lavoro, corridoio 100–150 lx sul pavimento', () => {
    expect(livelloLucePerId('lettura')).toMatchObject({
      intervalloLux: { min: 300, max: 500 },
      superficie: 'piano_lavoro',
    });
    expect(livelloLucePerId('corridoio')).toMatchObject({
      intervalloLux: { min: 100, max: 150 },
      superficie: 'pavimento',
    });
  });

  it('il validatore rifiuta intervalli rovesciati, superfici sconosciute e id ripetuti', () => {
    const voce = dati.voci[0];
    const prova = (voci: unknown[]) =>
      livelliLuceSchema.safeParse({ descrizione: '', voci }).success;
    expect(prova([voce])).toBe(true);
    expect(prova([{ ...voce, intervalloLux: { min: 500, max: 300 } }])).toBe(false);
    expect(prova([{ ...voce, superficie: 'soffitto' }])).toBe(false);
    expect(prova([{ ...voce, sourceIds: [] }])).toBe(false);
    expect(prova([voce, voce])).toBe(false);
  });

  it('confronto: sotto, dentro (estremi compresi), sopra', () => {
    const lettura = livelloLucePerId('lettura');
    expect(confrontaLivello(299, lettura)).toBe('sotto');
    expect(confrontaLivello(300, lettura)).toBe('dentro');
    expect(confrontaLivello(500, lettura)).toBe('dentro');
    expect(confrontaLivello(501, lettura)).toBe('sopra');
  });
});
