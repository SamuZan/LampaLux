import { useMemo } from 'react';
import {
  ALTEZZE_OCCHI,
  giudizioSera,
  SOGLIE_MELANOPICHE,
  type PosizioneOcchi,
} from '../data/circadiano.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { ediOcchi, rapportoMelanopico, type EdiOcchi } from '../physics/melanopico.ts';
import { useIlluminamento } from '../store/illuminamento.ts';
import { useApp } from '../store/progetto.ts';
import { formattaNumero } from '../ui/numeri.ts';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { SourceLink } from '../ui/SourceLink.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Warning } from '../ui/Warning.tsx';
import type { RisultatoLuce } from './risultatiProgetto.ts';
import './PannelloLuceStanza.css';

const t = testi.passoSimulazione.circadiano;
const tab = t.tabella;
const lx = (v: number) => formatta(tab.valoreLux, { valore: formattaNumero(v, 0) });

export interface PannelloCircadianoProps {
  /** Luce del paralume (useLuceParalume dello step 6): dà lo spettro in uscita. */
  luce: RisultatoLuce | null;
}

interface RigaOcchi {
  id: PosizioneOcchi;
  altezzaM: number;
  sourceIds: readonly string[];
  edi: EdiOcchi | null;
}

/**
 * Pannello «Luce e ritmo circadiano» dello step 6 (compito 8.4): melanopic EDI all'altezza degli
 * occhi (seduti, in piedi), indicatore per la sera o confronto con la soglia del giorno, soglie
 * con la fonte, consiglio e avviso che non è un consiglio medico.
 */
export function PannelloCircadiano({ luce }: PannelloCircadianoProps) {
  const giorno = useApp((s) => s.progetto.simulazione.modalita) === 'giorno';
  const { risultato, inCorso, motivo } = useIlluminamento();
  const rapporto = luce?.ok ? rapportoMelanopico(luce.paralume.spettroUscita) : null;

  const righe = useMemo((): RigaOcchi[] | null => {
    if (!risultato) return null;
    // Senza lampada (di giorno) la sua parte è zero: il rapporto non conta.
    const der = motivo !== null ? 0 : rapporto;
    if (der === null) return null;
    return ALTEZZE_OCCHI.map((a) => {
      const griglia = risultato.occhi.find((o) => o.altezzaM === a.altezzaM);
      return { ...a, edi: griglia ? ediOcchi(griglia, der) : null };
    });
  }, [risultato, rapporto, motivo]);

  const seduti = righe?.find((r) => r.id === 'seduti')?.edi ?? null;
  const giudizio = seduti ? giudizioSera(seduti.medioLx) : null;
  const sopraGiorno = seduti ? seduti.medioLx >= SOGLIE_MELANOPICHE.giornoMinimoLx : false;
  const fontiSoglie = SOGLIE_MELANOPICHE.sourceIds;

  return (
    <Richiudibile
      livello={3}
      className="gruppo-parametri pannello-luce"
      titolo={t.titolo}
      riassunto={!giorno && giudizio ? t.giudizio[giudizio] : undefined}
    >
      <p className="nota">
        <TestoConTermini testo={t.introduzione} />
      </p>

      {!righe ? (
        <p className="nota" role="status">
          {inCorso ? t.calcolo : t.senzaLuce}
        </p>
      ) : (
        <>
          {rapporto !== null && motivo === null && (
            <dl className="risultati-elenco">
              <div className="risultato-riga">
                <dt>
                  <TestoConTermini testo={t.rapporto} />
                </dt>
                <dd>
                  {formatta(t.valoreRapporto, { valore: formattaNumero(rapporto, 2) })}{' '}
                  <SourceLink id="cie-s026-alpha-opic-dataset" />
                </dd>
              </div>
            </dl>
          )}
          <div className="pannello-luce__tabella">
            <table>
              <caption>{tab.titolo}</caption>
              <thead>
                <tr>
                  <th scope="col">{tab.posizione}</th>
                  <th scope="col">
                    <TestoConTermini testo={tab.verticale} />
                  </th>
                  <th scope="col">{tab.ediMedio}</th>
                  <th scope="col">{tab.ediMassimo}</th>
                </tr>
              </thead>
              <tbody>
                {righe.map((riga) => (
                  <tr key={riga.id}>
                    <th scope="row">
                      {formatta(t.posizioni[riga.id], {
                        altezza: formattaNumero(riga.altezzaM, 1),
                      })}{' '}
                      {riga.sourceIds.map((id) => (
                        <SourceLink key={id} id={id} />
                      ))}
                    </th>
                    <td>{riga.edi ? lx(riga.edi.luxMedi) : tab.nessunValore}</td>
                    <td>{riga.edi ? lx(riga.edi.medioLx) : tab.nessunValore}</td>
                    <td>{riga.edi ? lx(riga.edi.massimoLx) : tab.nessunValore}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {seduti && giudizio && (
            <div role="status">
              {giorno ? (
                <p>
                  {formatta(t.esitoGiorno[sopraGiorno ? 'sopra' : 'sotto'], {
                    valore: formattaNumero(seduti.medioLx, 0),
                  })}
                </p>
              ) : (
                <p>
                  <strong className={`indicatore-circadiano indicatore-circadiano--${giudizio}`}>
                    {t.giudizio[giudizio]}
                  </strong>{' '}
                  {formatta(t.esitoSera, { valore: formattaNumero(seduti.medioLx, 0) })}
                </p>
              )}
            </div>
          )}
          <p>
            {formatta(t.soglie, {
              ore: formattaNumero(SOGLIE_MELANOPICHE.oreSeraPrimaDelSonno, 0),
              sera: formattaNumero(SOGLIE_MELANOPICHE.seraMassimoLx, 0),
              giorno: formattaNumero(SOGLIE_MELANOPICHE.giornoMinimoLx, 0),
              sonno: formattaNumero(SOGLIE_MELANOPICHE.sonnoMassimoLx, 0),
            })}{' '}
            {fontiSoglie.map((id) => (
              <SourceLink key={id} id={id} />
            ))}
          </p>
          {giudizio && (
            <p>
              <TestoConTermini testo={giorno ? t.consiglio.giorno : t.consiglio[giudizio]} />
            </p>
          )}
          {giorno && <p className="nota">{t.notaGiorno}</p>}
          <p className="nota">{t.limiti}</p>
        </>
      )}
      <Warning livello="attenzione">{t.nonMedico}</Warning>
    </Richiudibile>
  );
}
