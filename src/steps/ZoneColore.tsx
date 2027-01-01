import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { sistemaPerId, sistemiPerStampante } from '../data/multimateriale.ts';
import { formatta } from '../i18n/formatta.ts';
import { nomeSistema } from '../i18n/nomiMultimateriale.ts';
import testi from '../i18n/testi.ts';
import {
  aggiungiFascia,
  attivaZone,
  dividiFascia,
  eliminaFascia,
  FASCIA_MINIMA,
  impostaFilamentoFascia,
  impostaSistemaMultimateriale,
  PASSO_CONFINE,
  spostaConfine,
} from '../store/azioniMateriale.ts';
import { useEsitoGeometria } from '../store/esitoGeometria.ts';
import { useApp } from '../store/progetto.ts';
import type { Progetto } from '../store/schema.ts';
import { Interruttore } from '../ui/Interruttore.tsx';
import { formattaNumero } from '../ui/numeri.ts';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { SourceLink } from '../ui/SourceLink.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Warning } from '../ui/Warning.tsx';
import { SceltaFilamento } from './SceltaFilamento.tsx';
import { avvisiZone, descriviFilamento, type AvvisoZone } from './zoneColore.ts';

const t = testi.passoMateriale.zone;

const mm = (x: number) => formattaNumero(x, 0);

interface BarraFasceProps {
  zone: Progetto['materiale']['zone'];
  altezzaMm: number;
  hexDi: (filamentId: string) => string;
}

/**
 * Barra verticale del paralume: le fasce dal basso, i confini trascinabili con il puntatore e
 * spostabili con la tastiera (role="slider"). Durante il trascinamento la posizione resta locale e
 * si salva al rilascio, così il calcolo della luce non riparte a ogni movimento.
 */
function BarraFasce({ zone, altezzaMm, hexDi }: BarraFasceProps) {
  const barra = useRef<HTMLDivElement>(null);
  const [trascina, setTrascina] = useState<{ indice: number; posizione: number } | null>(null);
  const confine = (k: number) =>
    trascina?.indice === k ? trascina.posizione : (zone[k + 1]?.da ?? 1);

  const posizioneDa = (e: PointerEvent) => {
    const r = barra.current?.getBoundingClientRect();
    if (!r || r.height <= 0) return null;
    return 1 - (e.clientY - r.top) / r.height;
  };
  const limitata = (k: number, x: number) =>
    Math.min(
      Math.max(x, (zone[k]?.da ?? 0) + FASCIA_MINIMA),
      (zone[k + 1]?.a ?? 1) - FASCIA_MINIMA,
    );

  const tasto = (k: number, e: KeyboardEvent) => {
    const passi: Record<string, number> = {
      ArrowUp: PASSO_CONFINE,
      ArrowRight: PASSO_CONFINE,
      ArrowDown: -PASSO_CONFINE,
      ArrowLeft: -PASSO_CONFINE,
      PageUp: 10 * PASSO_CONFINE,
      PageDown: -10 * PASSO_CONFINE,
    };
    const passo = passi[e.key];
    if (passo === undefined) return;
    e.preventDefault();
    spostaConfine(k, confine(k) + passo);
  };

  return (
    <div className="barra-fasce" ref={barra} role="group" aria-label={t.barra}>
      {zone.map((z) => (
        <div
          key={z.id}
          className="barra-fascia"
          style={{
            bottom: `${z.da * 100}%`,
            height: `${(z.a - z.da) * 100}%`,
            backgroundColor: hexDi(z.filamentId),
          }}
        />
      ))}
      {zone.slice(0, -1).map((z, k) => {
        const c = confine(k);
        return (
          <div
            key={z.id}
            role="slider"
            tabIndex={0}
            className="barra-confine"
            style={{ bottom: `${c * 100}%` }}
            aria-label={formatta(t.confine, { sotto: k + 1, sopra: k + 2 })}
            aria-orientation="vertical"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(c * 100)}
            aria-valuetext={formatta(t.valoreConfine, { mm: mm(c * altezzaMm) })}
            onKeyDown={(e) => tasto(k, e)}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              e.currentTarget.focus();
              setTrascina({ indice: k, posizione: c });
            }}
            onPointerMove={(e) => {
              if (trascina?.indice !== k) return;
              const x = posizioneDa(e);
              if (x !== null) setTrascina({ indice: k, posizione: limitata(k, x) });
            }}
            onPointerUp={() => {
              if (trascina?.indice === k) spostaConfine(k, trascina.posizione);
              setTrascina(null);
            }}
            onPointerCancel={() => setTrascina(null)}
          />
        );
      })}
    </div>
  );
}

function TestoAvviso({ avviso, sistema }: { avviso: AvvisoZone; sistema: string }) {
  const quote = (q: number[]) => q.map((x) => `${formattaNumero(x, 1)} mm`).join(', ');
  switch (avviso.tipo) {
    case 'troppi_filamenti':
      return (
        <p>
          {formatta(t.avvisi.troppiFilamenti, {
            n: avviso.filamenti,
            massimo: avviso.massimo,
            sistema,
          })}
        </p>
      );
    case 'pause':
      return (
        <p>
          <TestoConTermini
            testo={formatta(avviso.quoteMm.length === 1 ? t.avvisi.pausa : t.avvisi.pause, {
              n: avviso.quoteMm.length,
              quote: quote(avviso.quoteMm),
            })}
          />
        </p>
      );
    case 'tipi_diversi':
      return (
        <>
          <p>
            <TestoConTermini testo={t.avvisi.tipiDiversi} />
          </p>
          <ul>
            {avviso.filamenti.map((f) => (
              <li key={f.id}>
                {formatta(t.avvisi.tipoFilamento, { nome: f.nome, tipo: f.type })}
                {f.tgC !== null && (
                  <TestoConTermini
                    testo={formatta(t.avvisi.tg, { valore: formattaNumero(f.tgC, 0) })}
                  />
                )}{' '}
                {f.sourceIds.map((id) => (
                  <SourceLink key={id} id={id} />
                ))}
              </li>
            ))}
          </ul>
        </>
      );
    case 'confine_a_sbalzo':
      return (
        <p>
          <TestoConTermini testo={formatta(t.avvisi.sbalzo, { quote: quote(avviso.quoteMm) })} />
        </p>
      );
  }
}

/**
 * Step 4, «Più colori» (compito 7.1b): sistema multimateriale (filtrato dalla stampante), fasce
 * del paralume dal basso con l'editor a barra e gli avvisi di stampa. Modifica lo stato solo con
 * le azioni di src/store/azioniMateriale.ts.
 */
export function ZoneColore() {
  const materiale = useApp((s) => s.progetto.materiale);
  const esportazione = useApp((s) => s.progetto.export);
  const altezzaMm = useApp((s) => s.progetto.paralume.altezzaMm);
  const parete = useEsitoGeometria((s) => s.datiParalume?.pareteFisica ?? null);
  const idSistema = useId();

  const sistemi = sistemiPerStampante(esportazione.stampante.id);
  const sistema = sistemaPerId(esportazione.sistemaMultimateriale);
  const { zone } = materiale;
  const attive = zone.length >= 2;

  const avvisi = useMemo(
    () => avvisiZone({ materiale, sistema, altezzaMm, parete }),
    [materiale, sistema, altezzaMm, parete],
  );
  const hexDi = (id: string) => descriviFilamento(id, materiale)?.hex ?? '#808080';
  const nomeScelto = sistema ? nomeSistema(sistema) : '';

  return (
    <Richiudibile
      livello={3}
      className="gruppo-parametri"
      titolo={t.titolo}
      riassunto={attive ? formatta(testi.riassunti.fasce, { n: zone.length }) : testi.riassunti.no}
      apertoIniziale={attive}
    >
      <p className="nota">
        <TestoConTermini testo={t.introduzione} />
      </p>

      <div className="campo-stampante campo-sistema">
        <label htmlFor={idSistema}>{t.sistema}</label>
        <select
          id={idSistema}
          value={esportazione.sistemaMultimateriale}
          onChange={(e) => impostaSistemaMultimateriale(e.target.value)}
        >
          {sistemi.map((s) => {
            const nome = nomeSistema(s);
            return (
              <option key={s.id} value={s.id}>
                {s.numeroMassimoFilamenti === null
                  ? formatta(t.manuale, { nome })
                  : formatta(t.fino, { nome, n: s.numeroMassimoFilamenti })}
              </option>
            );
          })}
        </select>
        {sistema && (
          <span className="fonti-sistema">
            {sistema.sourceIds.map((id) => (
              <SourceLink key={id} id={id} />
            ))}
          </span>
        )}
      </div>

      {materiale.filamentId === null ? (
        <p className="nota">{t.nessunFilamento}</p>
      ) : (
        <Interruttore
          etichetta={t.attiva}
          attivo={attive}
          aiuto={t.aiutoAttiva}
          onCambia={attivaZone}
        />
      )}

      {attive && (
        <div className="editor-fasce">
          <BarraFasce zone={zone} altezzaMm={altezzaMm} hexDi={hexDi} />
          <div className="elenco-fasce">
            <p className="nota">{t.aiutoBarra}</p>
            <ol className="lista-fasce">
              {zone.map((z, k) => {
                const n = k + 1;
                const titolo =
                  k === 0
                    ? formatta(t.fasciaBasso, { n })
                    : k === zone.length - 1
                      ? formatta(t.fasciaAlto, { n })
                      : formatta(t.fascia, { n });
                return (
                  <li key={z.id} className="fascia-riga">
                    <span
                      className="colore-preview"
                      style={{ backgroundColor: hexDi(z.filamentId) }}
                    />
                    <span className="fascia-titolo">
                      <strong>{titolo}</strong>{' '}
                      {formatta(t.quote, { da: mm(z.da * altezzaMm), a: mm(z.a * altezzaMm) })}
                    </span>
                    <SceltaFilamento
                      etichetta={formatta(t.filamento, { n })}
                      valore={z.filamentId}
                      personalizzati={materiale.personalizzati}
                      onCambia={(id) => impostaFilamentoFascia(z.id, id)}
                    />
                    <span className="fascia-azioni">
                      <button
                        type="button"
                        className="pulsante-secondario"
                        aria-label={formatta(t.dividiEtichetta, { n })}
                        disabled={z.a - z.da < 2 * FASCIA_MINIMA}
                        onClick={() => dividiFascia(z.id)}
                      >
                        {t.dividi}
                      </button>
                      <button
                        type="button"
                        className="pulsante-secondario"
                        aria-label={formatta(t.eliminaEtichetta, { n })}
                        onClick={() => eliminaFascia(z.id)}
                      >
                        {t.elimina}
                      </button>
                    </span>
                  </li>
                );
              })}
            </ol>
            <button
              type="button"
              className="pulsante-secondario"
              onClick={() => aggiungiFascia(materiale.filamentId ?? zone[0]?.filamentId ?? '')}
            >
              {t.aggiungi}
            </button>
          </div>
        </div>
      )}

      {avvisi.length > 0 && (
        <Warning livello="attenzione" titolo={t.avvisi.titolo}>
          {avvisi.map((a) => (
            <TestoAvviso key={a.tipo} avviso={a} sistema={nomeScelto} />
          ))}
        </Warning>
      )}
    </Richiudibile>
  );
}
