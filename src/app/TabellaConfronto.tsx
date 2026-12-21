import type { RisultatiProgetto } from '../confronto/calcolaRisultati.ts';
import {
  differenzeRisultati,
  type DifferenzaRisultato,
  type GruppoRisultati,
} from '../confronto/differenze.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { descriviFilamento } from '../steps/zoneColore.ts';
import type { Versione } from '../store/confronto.ts';
import type { Progetto } from '../store/schema.ts';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { SourceLink } from '../ui/SourceLink.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import {
  eColoreHex,
  etichettaRisultato,
  testoDifferenza,
  testoValoreRisultato,
} from './valoriConfronto.ts';

const t = testi.confronto;
const v = t.vista;
const MOTIVI_LUCE: Readonly<Record<string, string>> = testi.passoSimulazione.risultati.luce.motivi;

/** Perché manca un valore di `r` nel gruppo: il motivo della luce dove c'è, altrimenti generico. */
function motivoMancante(gruppo: GruppoRisultati, r: RisultatiProgetto, quale: Versione): string {
  const generico = formatta(v.motivoNonCalcolato, { quale: v.nomi[quale] });
  if (gruppo === 'paralume' && !r.paralume.luce.ok)
    return MOTIVI_LUCE[r.paralume.luce.motivo] ?? generico;
  if (gruppo === 'notte' && !r.notte.ok)
    return r.notte.motivo === 'errore'
      ? t.errori.calcolo
      : (MOTIVI_LUCE[r.notte.motivo] ?? generico);
  if (gruppo === 'giorno' && !r.giorno.ok) return t.errori.calcolo;
  return generico;
}

/** Fonti del dato di una riga in un progetto: lampadina per i lumen, filamento per i grammi. */
function fontiRiga(
  riga: DifferenzaRisultato,
  p: Progetto,
  r: RisultatiProgetto,
): readonly string[] {
  if (riga.id === 'paralume.lumenLampadina')
    return r.paralume.lampadina && 'sourceIds' in r.paralume.lampadina
      ? r.paralume.lampadina.sourceIds
      : [];
  const filamento =
    riga.id === 'costi.grammiFilamento'
      ? riga.filamentId
      : riga.id === 'costi.grammiParalume'
        ? p.materiale.filamentId
        : null;
  return filamento ? (descriviFilamento(filamento, p.materiale)?.sourceIds ?? []) : [];
}

interface Lato {
  quale: Versione;
  progetto: Progetto;
  risultati: RisultatiProgetto | null;
}

function CellaValore({ riga, lato }: { riga: DifferenzaRisultato; lato: Lato }) {
  const intestazione = v.colonne[lato.quale];
  if (!lato.risultati)
    return (
      <td data-colonna={intestazione} className="confronto-in-attesa">
        …
      </td>
    );
  const valore = lato.quale === 'a' ? riga.a : riga.b;
  const testo = testoValoreRisultato(riga, valore);
  return (
    <td data-colonna={intestazione}>
      {testo === null ? (
        <>
          <span aria-hidden="true">{v.mancante}</span>
          <small className="confronto-motivo">
            {<TestoConTermini testo={motivoMancante(riga.gruppo, lato.risultati, lato.quale)} />}
          </small>
        </>
      ) : (
        <>
          {typeof valore === 'string' && eColoreHex(valore) && (
            <span className="confronto-colore" style={{ background: valore }} aria-hidden="true" />
          )}
          {testo}
          {fontiRiga(riga, lato.progetto, lato.risultati).map((id) => (
            <SourceLink key={id} id={id} />
          ))}
        </>
      )}
    </td>
  );
}

function CellaDifferenza({ riga, pronti }: { riga: DifferenzaRisultato; pronti: boolean }) {
  if (!pronti)
    return (
      <td data-colonna={v.colonne.differenza} className="confronto-in-attesa">
        …
      </td>
    );
  const differenza = testoDifferenza(riga);
  return (
    <td
      data-colonna={v.colonne.differenza}
      className={`confronto-verso confronto-verso--${riga.verso}`}
    >
      <span className="confronto-verso-segno">
        <span aria-hidden="true">{v.icone[riga.verso]} </span>
        <span className="solo-lettori">{formatta(v.verso, { verso: '' })}</span>
        {t.versi[riga.verso]}
      </span>
      {differenza && <span className="confronto-verso-numero">{differenza}</span>}
    </td>
  );
}

interface TabellaConfrontoProps {
  a: Lato;
  b: Lato;
  nascondiUguali: boolean;
}

/**
 * Tabella dei risultati di A e B (compito 8.3b): un gruppo richiudibile per paralume, notte,
 * giorno, stampa e costi; colonne A, B e Differenza con il verso a parole e con un simbolo, non
 * solo con il colore. Finché un lato si calcola, la sua colonna mostra «…» e l'altra resta
 * visibile. «Nascondi» toglie le righe praticamente uguali (sotto il 5%, identiche comprese).
 */
export function TabellaConfronto({ a, b, nascondiUguali }: TabellaConfrontoProps) {
  const ra = a.risultati;
  const rb = b.risultati;
  const pronti = ra !== null && rb !== null;
  // Con un lato solo pronto, le righe vengono da quel lato confrontato con sé stesso.
  const righe =
    ra && rb
      ? differenzeRisultati(ra, rb)
      : ra
        ? differenzeRisultati(ra, ra)
        : rb
          ? differenzeRisultati(rb, rb)
          : [];
  const gruppi = (Object.keys(t.gruppi) as GruppoRisultati[]).map((g) => ({
    gruppo: g,
    righe: righe.filter((r) => r.gruppo === g),
  }));
  const giornoSenzaSole =
    (ra?.giorno.ok === true && !ra.giorno.soleNoto) ||
    (rb?.giorno.ok === true && !rb.giorno.soleNoto);

  return (
    <div className="confronto-tabella">
      {gruppi
        .filter((g) => g.righe.length > 0)
        .map(({ gruppo, righe: tutte }) => {
          const visibili =
            nascondiUguali && pronti
              ? tutte.filter((r) => r.verso !== 'praticamente_uguali')
              : tutte;
          return (
            <Richiudibile key={gruppo} livello={3} titolo={t.gruppi[gruppo]} apertoIniziale>
              {gruppo === 'giorno' && giornoSenzaSole && (
                <p className="nota">
                  <TestoConTermini testo={testi.passoSimulazione.giorno.senzaLuogo} />
                </p>
              )}
              {visibili.length === 0 ? (
                <p className="nota">{v.tutteUguali}</p>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th scope="col">{v.colonne.grandezza}</th>
                      <th scope="col">{v.colonne.a}</th>
                      <th scope="col">{v.colonne.b}</th>
                      <th scope="col">{v.colonne.differenza}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibili.map((riga) => (
                      <tr key={`${riga.id}-${riga.filamentId ?? ''}`}>
                        <th scope="row">
                          <TestoConTermini
                            testo={etichettaRisultato(
                              riga,
                              a.progetto.materiale,
                              b.progetto.materiale,
                            )}
                          />
                        </th>
                        <CellaValore riga={riga} lato={a} />
                        <CellaValore riga={riga} lato={b} />
                        <CellaDifferenza riga={riga} pronti={pronti} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Richiudibile>
          );
        })}
    </div>
  );
}
