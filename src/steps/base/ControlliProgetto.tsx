import { useDeferredValue, useMemo, useRef, useState } from 'react';
import {
  altezzaEffettivaMm,
  controllaBase,
  versiPossibili,
  versoDiStampa,
  type ContestoBase,
  type EsitoRegola,
  type IdRegolaBase,
} from '../../geometry/supporto/regoleBase.ts';
import { formatta } from '../../i18n/formatta.ts';
import testi from '../../i18n/testi.ts';
import { useEsitoGeometria } from '../../store/esitoGeometria.ts';
import { useApp } from '../../store/progetto.ts';
import type { Progetto } from '../../store/schema.ts';
import { formattaNumero } from '../../ui/numeri.ts';
import { TestoConTermini } from '../../ui/TestoConTermini.tsx';
import { calcolaStabilita } from '../stabilitaProgetto.ts';
import { ID_STABILITA, PARTI_BASE } from './contestoBase.ts';

const t = testi.passoTipo.base.controlli;
/** `batteria` e `luce` arrivano con le basi a batteria (14.4): qui non hanno ancora i dati. */
type Spiegata = keyof typeof t.regole;
const spiegata = (id: IdRegolaBase): id is Spiegata => id in t.regole;

const ICONE: Record<EsitoRegola['esito'], string> = { ok: '✓', corretta: '✎', attenzione: '⚠' };

/** Correzioni che la geometria fa anche sulla base classica; le altre lì sono solo consigli. */
const CORRETTE_SEMPRE: readonly IdRegolaBase[] = ['altezza', 'cavo'];

const numero = (v: EsitoRegola['valore'], arrotonda: (n: number) => number) =>
  typeof v === 'number' ? formattaNumero(arrotonda(v), 0) : '';

/** Misure e limiti arrotondati in modo che la differenza si legga sempre («meno di» resta meno). */
function testoFuori({ id, valore, limite }: EsitoRegola & { id: Spiegata }): string {
  const { fuori } = t.regole[id];
  if (id === 'pareti')
    return formatta(fuori, { limite: typeof limite === 'number' ? formattaNumero(limite, 1) : '' });
  const oltre = id === 'sbalzi' || id === 'piatto';
  return formatta(fuori, {
    valore: numero(valore, oltre ? Math.ceil : Math.floor),
    limite: numero(limite, oltre ? Math.floor : Math.ceil),
  });
}

function versoScelto(lampada: Progetto['lampada']): string {
  const { base } = lampada;
  const versi = versiPossibili(lampada);
  if (base.modo === 'standard') return t.versi[lampada.tipo === 'terra' ? 'diritta' : 'capovolta'];
  const { fianco } = base.personalizzata;
  const altezzaMm = altezzaEffettivaMm(lampada);
  return t.versi[
    versoDiStampa(fianco, altezzaMm, base.diametroMm / 2, versi) ?? versi[0] ?? 'capovolta'
  ];
}

/**
 * «Controlli di progetto» (compito 14.3): le linee guida della base in parole semplici, sempre
 * visibili. Prende il posto degli avvisi `base_alzata` e `non_entra_nel_piatto` della base.
 */
export function ControlliProgetto({ contesto }: { contesto: ContestoBase }) {
  const attuale = useApp((s) => s.progetto.lampada);
  // Trascinando un punto prima si muove il disegno, poi si aggiorna l'elenco.
  const lampada = useDeferredValue(attuale);
  const materiale = useApp((s) => s.progetto.materiale);
  const paralume = useApp((s) => s.progetto.paralume);
  const datiParalume = useEsitoGeometria((s) => s.datiParalume);
  const datiSupporto = useEsitoGeometria((s) => s.datiSupporto);
  const titolo = useRef<HTMLHeadingElement>(null);
  const [fatto, setFatto] = useState('');

  const completo = useMemo((): ContestoBase => {
    const s = calcolaStabilita({ lampada, materiale, paralume }, datiParalume, datiSupporto);
    return { ...contesto, stabilita: s.stato === 'calcolato' ? s : null };
  }, [contesto, lampada, materiale, paralume, datiParalume, datiSupporto]);

  // La mesh vera ha l'ultima parola sul piatto: il rilievo su un fianco inclinato sporge un po' di più.
  const fuoriDalPiatto = datiSupporto?.parti.some(
    (p) => !p.entraNelPiatto && PARTI_BASE.includes(p.tipo),
  );
  const righe = useMemo(
    () =>
      controllaBase(lampada, completo).flatMap((r) => {
        const { id } = r;
        if (!spiegata(id)) return [];
        const soloConsiglio =
          r.esito === 'corretta' &&
          lampada.base.modo === 'standard' &&
          !CORRETTE_SEMPRE.includes(id);
        const diPoco = id === 'piatto' && r.esito === 'ok' && fuoriDalPiatto;
        const esito = soloConsiglio || diPoco ? 'attenzione' : r.esito;
        const testo = diPoco
          ? t.piattoDiPoco
          : esito === 'ok'
            ? formatta(t.regole[id].ok, { verso: versoScelto(lampada) })
            : testoFuori({ ...r, id });
        return [{ id, esito, testo, siSistema: r.correzione !== null }];
      }),
    [lampada, completo, fuoriDalPiatto],
  );

  const sistema = (id: Spiegata) => {
    // Sulla lampada del momento: l'elenco può essere un passo indietro.
    const { progetto, aggiornaSezione } = useApp.getState();
    const regola = controllaBase(progetto.lampada, completo).find((r) => r.id === id);
    if (regola?.correzione) aggiornaSezione('lampada', regola.correzione);
    setFatto(formatta(t.sistemato, { regola: t.regole[id].nome }));
    // Il pulsante sparisce: il focus non deve perdersi.
    titolo.current?.focus();
  };
  const vaiAllaStabilita = () => {
    const pannello = document.getElementById(ID_STABILITA);
    pannello?.scrollIntoView({ block: 'start' });
    pannello?.querySelector('button')?.focus({ preventScroll: true });
  };

  return (
    <section className="base-controlli" aria-labelledby="titolo-controlli-base">
      <h4 id="titolo-controlli-base" ref={titolo} tabIndex={-1}>
        {t.titolo}
      </h4>
      <p className="nota">{t.introduzione}</p>
      <ul>
        {righe.map(({ id, esito, testo, siSistema }) => (
          <li key={id} className={`base-controllo base-controllo--${esito}`} data-regola={id}>
            <span className="base-controllo-icona" aria-hidden="true">
              {ICONE[esito]}
            </span>
            <div>
              <p>
                <strong>{t.regole[id].nome}</strong>
                <span className="base-controllo-esito">{t.esiti[esito]}</span>
              </p>
              <p>
                <TestoConTermini testo={testo} />
              </p>
              {esito !== 'ok' && (siSistema || id === 'stabilita') && (
                <div className="base-azioni">
                  {siSistema && (
                    <button
                      type="button"
                      aria-label={formatta(t.sistemaEtichetta, { regola: t.regole[id].nome })}
                      onClick={() => sistema(id)}
                    >
                      {t.sistema}
                    </button>
                  )}
                  {id === 'stabilita' && (
                    <button type="button" onClick={vaiAllaStabilita}>
                      {t.vaiStabilita}
                    </button>
                  )}
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
      {righe.some((r) => r.esito === 'corretta') && <p className="nota">{t.notaCorretta}</p>}
      <p role="status" className="nota">
        {fatto}
      </p>
    </section>
  );
}
