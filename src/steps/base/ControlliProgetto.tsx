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
import { passaA } from '../../store/alimentazione.ts';
import { useEsitoGeometria } from '../../store/esitoGeometria.ts';
import { ID_STEP, useApp } from '../../store/progetto.ts';
import type { Alimentazione, Progetto } from '../../store/schema.ts';
import { formattaNumero } from '../../ui/numeri.ts';
import { Richiudibile } from '../../ui/Richiudibile.tsx';
import { TestoConTermini } from '../../ui/TestoConTermini.tsx';
import { calcolaStabilita } from '../stabilitaProgetto.ts';
import { ID_STABILITA, PARTI_BASE } from './contestoBase.ts';

const t = testi.passoTipo.base.controlli;
const ICONE: Record<EsitoRegola['esito'], string> = { ok: '✓', corretta: '✎', attenzione: '⚠' };

/** Correzioni che la geometria fa anche sulla base classica; le altre lì sono solo consigli. */
const CORRETTE_SEMPRE: readonly IdRegolaBase[] = ['altezza', 'cavo', 'sabbia'];

/** Regole che, oltre a «Sistema», portano dove si può rimediare. */
const CON_USCITA: readonly IdRegolaBase[] = ['stabilita', 'batteria', 'luce'];

const luci = testi.passoLampadina.alimentazione;

/**
 * Alimentazione da proporre se la luce non va con quella scelta (regola `luce`): la preferita della
 * luce, power bank compreso. Le misure le mette `passaA`.
 */
const alimentazioneAdatta = ({ id, limite }: EsitoRegola): Alimentazione['tipo'] | null =>
  id === 'luce' && typeof limite === 'string' ? limite : null;

const numero = (v: EsitoRegola['valore'], arrotonda: (n: number) => number) =>
  typeof v === 'number' ? formattaNumero(arrotonda(v), 0) : '';

/** Misure e limiti arrotondati in modo che la differenza si legga sempre («meno di» resta meno). */
function testoFuori(
  { id, valore, limite, correzione }: EsitoRegola,
  { alimentazione }: Progetto['lampada'],
): string {
  const { fuori } = t.regole[id];
  if (id === 'batteria' && alimentazione.tipo === 'power_bank') {
    if (limite === null) return t.powerBank.troppoGrande;
    return formatta(correzione ? t.powerBank.base : t.powerBank.paralume, {
      valore: numero(valore, Math.floor),
      limite: numero(limite, Math.ceil),
    });
  }
  if (id === 'luce') {
    if (limite === 'power_bank') return luci.usb;
    if (valore === 'power_bank') return limite === 'filo' ? luci.rete : luci.haBatteria;
    return valore === 'filo' ? t.luceAFilo : fuori;
  }
  // Gli stessi gradi del pannello «Stabilità».
  if (id === 'stabilita' && typeof valore === 'number')
    return formatta(fuori, {
      valore: formattaNumero(Math.max(valore, 0), 1),
      limite: numero(limite, Math.ceil),
    });
  if (id === 'pareti')
    return formatta(fuori, { limite: typeof limite === 'number' ? formattaNumero(limite, 1) : '' });
  const oltre = id === 'sbalzi' || id === 'piatto';
  return formatta(fuori, {
    valore: numero(valore, oltre ? Math.ceil : Math.floor),
    limite: numero(limite, oltre ? Math.floor : Math.ceil),
  });
}

/** Con il power bank la regola `batteria` guarda se entra nel vano, non la ricarica. */
const nomeRegola = (id: IdRegolaBase, { alimentazione }: Progetto['lampada']) =>
  id === 'batteria' && alimentazione.tipo === 'power_bank' ? t.powerBank.nome : t.regole[id].nome;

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
  const lampadina = useApp((s) => s.progetto.lampadina);
  const vaiAStep = useApp((s) => s.vaiAStep);
  const materiale = useApp((s) => s.progetto.materiale);
  const paralume = useApp((s) => s.progetto.paralume);
  const datiParalume = useEsitoGeometria((s) => s.datiParalume);
  const datiSupporto = useEsitoGeometria((s) => s.datiSupporto);
  const sabbiaFatta = useEsitoGeometria((s) => !s.supporto.avvisi.includes('sabbia_non_entra'));
  const titolo = useRef<HTMLHeadingElement>(null);
  const [fatto, setFatto] = useState('');

  const completo = useMemo((): ContestoBase => {
    const s = calcolaStabilita(
      { lampada, lampadina, materiale, paralume },
      datiParalume,
      datiSupporto,
    );
    return { ...contesto, sabbiaFatta, stabilita: s.stato === 'calcolato' ? s : null };
  }, [contesto, sabbiaFatta, lampada, lampadina, materiale, paralume, datiParalume, datiSupporto]);

  // La mesh vera ha l'ultima parola sul piatto: il rilievo su un fianco inclinato sporge un po' di più.
  const fuoriDalPiatto = datiSupporto?.parti.some(
    (p) => !p.entraNelPiatto && PARTI_BASE.includes(p.tipo),
  );
  const righe = useMemo(
    () =>
      controllaBase(lampada, completo).map((r) => {
        const { id } = r;
        const soloConsiglio =
          r.esito === 'corretta' &&
          lampada.base.modo === 'standard' &&
          !CORRETTE_SEMPRE.includes(id);
        const diPoco = id === 'piatto' && r.esito === 'ok' && fuoriDalPiatto;
        const esito = soloConsiglio || diPoco ? 'attenzione' : r.esito;
        const testo = diPoco
          ? t.piattoDiPoco
          : esito === 'ok'
            ? id === 'batteria' && lampada.alimentazione.tipo === 'power_bank'
              ? t.powerBank.ok
              : formatta(t.regole[id].ok, { verso: versoScelto(lampada) })
            : testoFuori(r, lampada);
        return {
          id,
          esito,
          testo,
          siSistema: r.correzione !== null,
          adatta: alimentazioneAdatta(r),
        };
      }),
    [lampada, completo, fuoriDalPiatto],
  );

  const sistema = (id: IdRegolaBase) => {
    // Sulla lampada del momento: l'elenco può essere un passo indietro.
    const { progetto, aggiornaSezione } = useApp.getState();
    const regola = controllaBase(progetto.lampada, completo).find((r) => r.id === id);
    const adatta = regola && alimentazioneAdatta(regola);
    if (adatta) aggiornaSezione('lampada', passaA(progetto.lampada, adatta));
    else if (regola?.correzione) aggiornaSezione('lampada', regola.correzione);
    setFatto(formatta(t.sistemato, { regola: nomeRegola(id, lampada) }));
    // Il pulsante sparisce: il focus non deve perdersi.
    titolo.current?.focus();
  };
  const vaiAllaStabilita = () => {
    const pannello = document.getElementById(ID_STABILITA);
    pannello?.scrollIntoView({ block: 'start' });
    const pulsante = pannello?.querySelector('button');
    if (pulsante?.getAttribute('aria-expanded') === 'false') pulsante.click();
    pulsante?.focus({ preventScroll: true });
  };

  // In vista solo ciò che chiede attenzione; il resto è una riga da aprire.
  const daVedere = righe.filter((r) => r.esito !== 'ok');
  const aPosto = righe.filter((r) => r.esito === 'ok');
  const voce = ({ id, esito, testo, siSistema, adatta }: (typeof righe)[number]) => (
    <li key={id} className={`base-controllo base-controllo--${esito}`} data-regola={id}>
      <span className="base-controllo-icona" aria-hidden="true">
        {ICONE[esito]}
      </span>
      <div>
        <p>
          <strong>{nomeRegola(id, lampada)}</strong>
          <span className="base-controllo-esito">{t.esiti[esito]}</span>
        </p>
        <p>
          <TestoConTermini testo={testo} />
        </p>
        {esito !== 'ok' && (siSistema || CON_USCITA.includes(id)) && (
          <div className="base-azioni">
            {(siSistema || adatta) && (
              <button
                type="button"
                aria-label={
                  adatta
                    ? undefined
                    : formatta(t.sistemaEtichetta, { regola: nomeRegola(id, lampada) })
                }
                onClick={() => sistema(id)}
              >
                {adatta ? t.cambiaAlimentazione[adatta] : t.sistema}
              </button>
            )}
            {id === 'luce' && (
              <button type="button" onClick={() => vaiAStep(ID_STEP.indexOf('lampadina'))}>
                {t.cambiaLampadina}
              </button>
            )}
            {/* Se basta allargare la base c'è già «Sistema»: il paralume non c'entra. */}
            {id === 'batteria' && !siSistema && (
              <button type="button" onClick={() => vaiAStep(ID_STEP.indexOf('forma'))}>
                {t.vaiForma}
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
  );

  return (
    <section className="base-controlli" aria-labelledby="titolo-controlli-base">
      <h4 id="titolo-controlli-base" ref={titolo} tabIndex={-1}>
        {t.titolo}
      </h4>
      {daVedere.length > 0 && <ul>{daVedere.map(voce)}</ul>}
      {aPosto.length > 0 && (
        <Richiudibile
          titolo={aPosto.length === 1 ? t.unoAPosto : formatta(t.aPosto, { n: aPosto.length })}
        >
          <ul>{aPosto.map(voce)}</ul>
        </Richiudibile>
      )}
      {righe.some((r) => r.esito === 'corretta') && <p className="nota">{t.notaCorretta}</p>}
      <p role="status" className="nota">
        {fatto}
      </p>
    </section>
  );
}
