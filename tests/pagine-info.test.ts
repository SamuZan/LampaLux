import { describe, expect, it } from 'vitest';
import { idAncoraFonte, INDIRIZZI, leggiRotta } from '../src/app/rotte.ts';
import {
  contaLicenze,
  famigliaLicenza,
  filtraPacchetti,
  licenzeGenerateSchema,
  type Pacchetto,
} from '../src/data/crediti.ts';
import { filtraFonti, riepilogoVoci, vociPerFonte, type Fonte } from '../src/data/fonti.ts';
import { FONTI, fontePerId } from '../src/data/registroFonti.ts';

/** Logica delle pagine Crediti e Fonti e della navigazione verso di esse (revisione R0). */

describe('navigazione (rotte)', () => {
  it('riconosce le pagine dall ancora dell indirizzo', () => {
    expect(leggiRotta('')).toEqual({ pagina: 'inizio' });
    expect(leggiRotta('#')).toEqual({ pagina: 'inizio' });
    expect(leggiRotta('#progetto')).toEqual({ pagina: 'app' });
    expect(leggiRotta('#guida')).toEqual({ pagina: 'guida', parte: null });
    expect(leggiRotta('#guida/forma')).toEqual({ pagina: 'guida', parte: 'forma' });
    expect(leggiRotta('#crediti')).toEqual({ pagina: 'crediti' });
    expect(leggiRotta('#/crediti')).toEqual({ pagina: 'crediti' });
    expect(leggiRotta('#fonti')).toEqual({ pagina: 'fonti', idFonte: null });
    expect(leggiRotta('#fonti/prusa-td-hueforge')).toEqual({
      pagina: 'fonti',
      idFonte: 'prusa-td-hueforge',
    });
    expect(leggiRotta('#installa')).toEqual({ pagina: 'installa' });
    expect(leggiRotta('#esempi-ui')).toEqual({ pagina: 'esempi' });
    expect(leggiRotta('#sconosciuta')).toEqual({ pagina: 'inizio' });
    expect(leggiRotta('#%E0%A4%A')).toEqual({ pagina: 'inizio' });
  });

  it('gli indirizzi generati si rileggono uguali', () => {
    expect(leggiRotta(INDIRIZZI.fonte('id con spazi'))).toEqual({
      pagina: 'fonti',
      idFonte: 'id con spazi',
    });
    expect(leggiRotta(INDIRIZZI.crediti).pagina).toBe('crediti');
    expect(leggiRotta(INDIRIZZI.app).pagina).toBe('app');
    expect(leggiRotta(INDIRIZZI.installa).pagina).toBe('installa');
    expect(leggiRotta(INDIRIZZI.inizio).pagina).toBe('inizio');
    expect(idAncoraFonte('prusa-td-hueforge')).toBe('fonte-prusa-td-hueforge');
  });
});

const pacchetto = (sovrascrivi: Partial<Pacchetto>): Pacchetto => ({
  id: 'a@1.0.0',
  nome: 'a',
  versione: '1.0.0',
  licenza: 'MIT',
  diretta: true,
  distribuito: true,
  eccezione: null,
  motivoEccezione: null,
  autore: null,
  repository: null,
  homepage: null,
  testoLicenza: null,
  testoNotice: null,
  ...sovrascrivi,
});

describe('pagina Crediti', () => {
  const pacchetti = [
    pacchetto({ id: 'three@1', nome: 'three', autore: 'mrdoob' }),
    pacchetto({ id: 'iro@5', nome: '@jaames/iro', licenza: 'MPL-2.0', autore: 'James Daniel' }),
    pacchetto({ id: 'b@1', nome: 'b', licenza: 'Apache-2.0', diretta: false }),
  ];

  it('filtra per testo (nome, autore, licenza) e per licenza', () => {
    expect(
      filtraPacchetti(pacchetti, { testo: 'THREE', licenza: 'tutte' }).map((p) => p.nome),
    ).toEqual(['three']);
    expect(filtraPacchetti(pacchetti, { testo: 'daniel', licenza: 'tutte' })).toHaveLength(1);
    expect(
      filtraPacchetti(pacchetti, { testo: '', licenza: 'Apache-2.0' }).map((p) => p.nome),
    ).toEqual(['b']);
    expect(filtraPacchetti(pacchetti, { testo: '  ', licenza: 'tutte' })).toHaveLength(3);
  });

  it('conta le licenze dalla più usata', () => {
    expect(contaLicenze([...pacchetti, pacchetto({ id: 'c@1', nome: 'c' })])[0]).toEqual([
      'MIT',
      2,
    ]);
  });

  it('assegna il gruppo di colore del badge', () => {
    expect(famigliaLicenza('MIT')).toBe('permissiva');
    expect(famigliaLicenza('BSD-2-Clause')).toBe('permissiva');
    expect(famigliaLicenza('Apache-2.0')).toBe('apache');
    expect(famigliaLicenza('MPL-2.0')).toBe('mpl');
    expect(famigliaLicenza('Apache-2.0 AND LGPL-3.0-or-later')).toBe('altra');
  });

  it('lo schema accetta il file generato', () => {
    const esempio = {
      generatoIl: '2026-10-30T10:00:00.000Z',
      strumento: 'license-checker-rseidelsohn',
      app: { nome: 'lampalux', versione: '0.0.1', commit: null, licenza: null },
      riepilogo: { totale: 1 },
      pacchetti: [pacchetto({})],
    };
    expect(licenzeGenerateSchema.safeParse(esempio).success).toBe(true);
  });
});

describe('pagina Fonti', () => {
  const fonte = (sovrascrivi: Partial<Fonte>): Fonte => ({
    id: 'x',
    categoria: 'lampadine',
    titolo: 'Scheda',
    editore: 'Editore',
    url: 'https://example.com',
    tipo: 'scheda_tecnica_produttore',
    consultatoIl: '2026-01-01',
    licenzaOTermini: '-',
    datiUsati: 'Lumen',
    affidabilita: 'alta',
    note: '',
    ...sovrascrivi,
  });
  const fonti = [
    fonte({ id: 'a', titolo: 'Scheda Philips' }),
    fonte({
      id: 'b',
      titolo: 'Wiki Polymaker',
      categoria: 'filamenti',
      affidabilita: 'media',
      editore: 'Città',
    }),
  ];

  it('filtra per testo senza accenti, categoria e affidabilità', () => {
    const tutte = { testo: '', categoria: 'tutte', affidabilita: 'tutte' } as const;
    expect(filtraFonti(fonti, { ...tutte, testo: 'philips' }).map((f) => f.id)).toEqual(['a']);
    expect(filtraFonti(fonti, { ...tutte, testo: 'citta' }).map((f) => f.id)).toEqual(['b']);
    expect(filtraFonti(fonti, { ...tutte, categoria: 'filamenti' }).map((f) => f.id)).toEqual([
      'b',
    ]);
    expect(filtraFonti(fonti, { ...tutte, affidabilita: 'alta' }).map((f) => f.id)).toEqual(['a']);
  });

  it('conta lampadine e filamenti verificati e stimati e trova il controllo più vecchio', () => {
    const voci = [
      {
        origine: 'src/data/bulbs/philips.json → a',
        sourceIds: ['a'],
        verified: true,
        checkedOn: '2026-03-01',
      },
      {
        origine: 'src/data/bulbs/ikea.json → b',
        sourceIds: ['a'],
        verified: false,
        checkedOn: '2026-01-15',
      },
      {
        origine: 'src/data/filaments/prusa.json → c',
        sourceIds: ['b'],
        verified: true,
        checkedOn: '2026-02-01',
      },
    ];
    expect(riepilogoVoci(voci)).toEqual({
      lampadine: { totale: 2, verificate: 1, stimate: 1 },
      filamenti: { totale: 1, verificate: 1, stimate: 0 },
      controlloPiuVecchio: '2026-01-15',
    });
    expect(vociPerFonte(voci).get('a')).toHaveLength(2);
    expect(riepilogoVoci([]).controlloPiuVecchio).toBeNull();
  });

  it('il registro usato dall interfaccia trova le fonti per id', () => {
    expect(FONTI.length).toBeGreaterThan(0);
    expect(fontePerId('prusa-td-hueforge')?.editore).toBe('Prusa Research a.s.');
    expect(fontePerId('non-esiste')).toBeUndefined();
  });
});
