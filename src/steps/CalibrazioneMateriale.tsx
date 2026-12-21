import { useId, useMemo, useState } from 'react';
import {
  FILAMENTI,
  riflettanzaPerCalcolo,
  tdPerCalcolo,
  type Filamento,
} from '../data/filamenti.ts';
import {
  materialePersonaleSchema,
  nuovoIdMateriale,
  type MaterialePersonale,
} from '../data/materialePersonale.ts';
import { scaricaFile } from '../export/scarica.ts';
import { meshInStlBinario } from '../export/stl.ts';
import {
  campioneCalibrazione,
  LARGHEZZA_GRADINO_MM,
  PROFONDITA_CAMPIONE_MM,
  SPESSORI_CAMPIONE_MM,
} from '../geometry/campioneCalibrazione.ts';
import { formatta, oggi } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { calibra, LUX_MINIMI_AFFIDABILI, pendenzaLuminosa } from '../physics/calibrazione.ts';
import { INDICE_RIFRAZIONE_PLA } from '../physics/constants.ts';
import { alphaDaTd } from '../physics/filamento.ts';
import { useApp } from '../store/progetto.ts';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { formattaNumero, leggiNumero } from '../ui/numeri.ts';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Warning } from '../ui/Warning.tsx';
import { materialeScelto } from './termicoProgetto.ts';

const t = testi.passoMateriale.calibrazione;
const tp = testi.passoMateriale.personali;
const n = INDICE_RIFRAZIONE_PLA;
const PASSI = ['stampa', 'preparazione', 'misura', 'risultato'] as const;

const elencoSpessori = SPESSORI_CAMPIONE_MM.map((s) => formattaNumero(s, 1)).join(' / ');

function scaricaCampione() {
  const stl = meshInStlBinario(campioneCalibrazione(), 'campione di calibrazione');
  scaricaFile(new Blob([stl], { type: 'model/stl' }), 'lampalux-campione-calibrazione.stl');
}

/** α luminoso che la calibrazione misurerebbe sugli stessi spessori secondo il database. */
function alphaDatabase(f: Filamento, spessori: readonly number[]): number | null {
  const td = tdPerCalcolo(f);
  const rInf = riflettanzaPerCalcolo(f);
  return td ? pendenzaLuminosa(alphaDaTd(td.tdMm, f.hex, n, rInf), spessori, n, rInf) : null;
}

function Elenco({ voci }: { voci: readonly string[] }) {
  return (
    <ol className="calibrazione-istruzioni">
      {voci.map((v) => (
        <li key={v}>
          <TestoConTermini testo={v} />
        </li>
      ))}
    </ol>
  );
}

interface CampoNumeroProps {
  etichetta: string;
  valore: string;
  onCambia: (testo: string) => void;
}

function CampoNumero({ etichetta, valore, onCambia }: CampoNumeroProps) {
  const id = useId();
  const errore = valore.trim() !== '' && leggiNumero(valore) === null;
  return (
    <div className="campo">
      <label htmlFor={id}>{etichetta}</label>
      <input
        id={id}
        inputMode="decimal"
        value={valore}
        aria-invalid={errore}
        aria-describedby={errore ? `${id}-errore` : undefined}
        onChange={(e) => onCambia(e.target.value)}
      />
      {errore && (
        <span id={`${id}-errore`} className="campo-errore">
          {t.numeroNonValido}
        </span>
      )}
    </div>
  );
}

/** Procedura guidata: campione a gradini, misure con il luxmetro, fit, materiale personale. */
export function CalibrazioneMateriale() {
  const materiale = useApp((s) => s.progetto.materiale);
  const aggiorna = useApp((s) => s.aggiornaSezione);
  const [passo, setPasso] = useState(0);
  const [riferimento, setRiferimento] = useState('');
  const [gradini, setGradini] = useState(() =>
    SPESSORI_CAMPIONE_MM.map((s) => ({ spessore: formattaNumero(s, 1), lux: '' })),
  );
  const [nome, setNome] = useState('');
  const [salvato, setSalvato] = useState(false);
  const idNome = useId();

  const scelto = materialeScelto(materiale);
  const base: Filamento | null =
    scelto?.tipo === 'database'
      ? scelto.filamento
      : (FILAMENTI.find(
          (f) => scelto?.tipo === 'personale' && f.id === scelto.materiale.filamentoBaseId,
        ) ?? null);

  const misure = useMemo(
    () => ({
      riferimentoLux: leggiNumero(riferimento) ?? 0,
      gradini: gradini.flatMap((g) => {
        const spessoreMm = leggiNumero(g.spessore);
        const lux = leggiNumero(g.lux);
        return spessoreMm === null || lux === null ? [] : [{ spessoreMm, lux }];
      }),
    }),
    [riferimento, gradini],
  );
  const esito = base ? calibra(misure, base.hex, n, riflettanzaPerCalcolo(base)) : null;

  const cambiaGradino = (i: number, campo: 'spessore' | 'lux', testo: string) => {
    setSalvato(false);
    setGradini((g) => g.map((v, k) => (k === i ? { ...v, [campo]: testo } : v)));
  };

  const salva = () => {
    if (!base || !esito?.ok) return;
    const r = esito.risultato;
    const nuovo: MaterialePersonale = {
      id: nuovoIdMateriale(),
      nome: nome.trim() || formatta(t.nomePredefinito, { filamento: base.colorName }),
      filamentoBaseId: base.id,
      type: base.type,
      hex: base.hex,
      tgC: base.tgC,
      alphaPerMm: [...r.alphaPerMm],
      riflettanzaInfinita: [...r.riflettanzaInfinita],
      alphaLuminosoPerMm: r.alphaLuminosoPerMm,
      tdEquivalenteMm: r.tdEquivalenteMm,
      trasmissioneSpessoreZero: r.trasmissioneSpessoreZero,
      r2: r.r2,
      misure: { riferimentoLux: misure.riferimentoLux, gradini: misure.gradini },
      altezzaStratoMm: materiale.stampa.altezzaStratoMm,
      calibratoIl: oggi(),
      origine: 'misura_utente',
    };
    const valido = materialePersonaleSchema.safeParse(nuovo);
    if (!valido.success) {
      console.error('Materiale personale non valido', valido.error.issues);
      return;
    }
    aggiorna('materiale', {
      personalizzati: [...materiale.personalizzati, valido.data],
      filamentId: valido.data.id,
    });
    setSalvato(true);
  };

  const confronto =
    base && esito?.ok
      ? alphaDatabase(
          base,
          misure.gradini.filter((g) => g.spessoreMm > 0 && g.lux > 0).map((g) => g.spessoreMm),
        )
      : null;

  return (
    <Richiudibile livello={3} className="gruppo-parametri calibrazione" titolo={t.titolo}>
      <p className="nota">
        <TestoConTermini testo={t.introduzione} />
      </p>

      <ol className="calibrazione-passi" aria-label={t.titolo}>
        {PASSI.map((p, i) => (
          <li key={p}>
            <button
              type="button"
              aria-current={i === passo ? 'step' : undefined}
              onClick={() => setPasso(i)}
            >
              {t.passi[p]}
            </button>
          </li>
        ))}
      </ol>

      <div className="calibrazione-contenuto">
        <h4>{t.passi[PASSI[passo] ?? 'stampa']}</h4>

        {passo === 0 && (
          <>
            <p>
              {formatta(t.campione, {
                n: SPESSORI_CAMPIONE_MM.length,
                larghezza: LARGHEZZA_GRADINO_MM,
                profondita: PROFONDITA_CAMPIONE_MM,
                spessori: elencoSpessori,
                lunghezza: LARGHEZZA_GRADINO_MM * SPESSORI_CAMPIONE_MM.length,
              })}
            </p>
            <button type="button" className="primario" onClick={scaricaCampione}>
              {t.scarica}
            </button>
            <Elenco voci={t.istruzioniStampa} />
            <p className="nota">
              <TestoConTermini testo={t.impostazioni} />
            </p>
          </>
        )}

        {passo === 1 && <Elenco voci={t.istruzioniPreparazione} />}

        {passo === 2 && (
          <>
            <Elenco voci={t.istruzioniMisura} />
            <p className="nota">{t.oscilla}</p>
            <fieldset className="calibrazione-tabella">
              <legend>{t.tabella}</legend>
              <CampoNumero
                etichetta={t.riferimento}
                valore={riferimento}
                onCambia={(v) => {
                  setSalvato(false);
                  setRiferimento(v);
                }}
              />
              {gradini.map((g, i) => (
                <div
                  key={i}
                  className="calibrazione-riga"
                  role="group"
                  aria-label={formatta(t.gradino, { i: i + 1 })}
                >
                  <span className="calibrazione-gradino">{formatta(t.gradino, { i: i + 1 })}</span>
                  <CampoNumero
                    etichetta={t.spessore}
                    valore={g.spessore}
                    onCambia={(v) => cambiaGradino(i, 'spessore', v)}
                  />
                  <CampoNumero
                    etichetta={t.lux}
                    valore={g.lux}
                    onCambia={(v) => cambiaGradino(i, 'lux', v)}
                  />
                </div>
              ))}
            </fieldset>
          </>
        )}

        {passo === 3 && (
          <div aria-live="polite">
            {!base ? (
              <p>
                <TestoConTermini testo={t.serveFilamento} />
              </p>
            ) : (
              <>
                <p className="nota">
                  {formatta(t.filamentoBase, {
                    nome: `${base.brand} ${base.line} ${base.colorName}`,
                  })}
                </p>
                {esito && !esito.ok && (
                  <Warning livello="problema">{t.errori[esito.errore]}</Warning>
                )}
                {esito?.ok && (
                  <>
                    <dl className="calibrazione-risultato">
                      <div>
                        <dt>
                          <TestoConTermini testo={t.alpha} />
                        </dt>
                        <dd>{formattaNumero(esito.risultato.alphaLuminosoPerMm, 3)} 1/mm</dd>
                      </div>
                      {esito.risultato.tdEquivalenteMm !== null && (
                        <div>
                          <dt>
                            <TestoConTermini testo={t.td} />
                          </dt>
                          <dd>{formattaNumero(esito.risultato.tdEquivalenteMm, 2)} mm</dd>
                        </div>
                      )}
                      <div>
                        <dt>{t.confronto}</dt>
                        <dd>
                          {confronto === null
                            ? t.confrontoAssente
                            : `${formattaNumero(confronto, 3)} 1/mm`}
                        </dd>
                      </div>
                    </dl>
                    {esito.risultato.trasmissioneSpessoreZero < 1 && (
                      <p className="nota">
                        {formatta(t.perdite, {
                          valore: formattaNumero(esito.risultato.trasmissioneSpessoreZero * 100, 0),
                        })}
                      </p>
                    )}
                    {esito.risultato.avvisi.length === 0 ? (
                      <p>{t.coerenti}</p>
                    ) : (
                      esito.risultato.avvisi.map((a) => (
                        <Warning key={a} livello="attenzione">
                          <TestoConTermini
                            testo={formatta(t.avvisi[a], { n: LUX_MINIMI_AFFIDABILI })}
                          />
                        </Warning>
                      ))
                    )}
                    <div className="campo">
                      <label htmlFor={idNome}>{t.nome}</label>
                      <input
                        id={idNome}
                        value={nome}
                        maxLength={80}
                        placeholder={formatta(t.nomePredefinito, { filamento: base.colorName })}
                        onChange={(e) => setNome(e.target.value)}
                      />
                    </div>
                    <button type="button" className="primario" disabled={salvato} onClick={salva}>
                      {t.salva}
                    </button>
                    {salvato && <p role="status">{t.salvato}</p>}
                  </>
                )}
              </>
            )}
            <p className="nota">{t.precisione}</p>
          </div>
        )}

        <div className="calibrazione-navigazione">
          <button type="button" disabled={passo === 0} onClick={() => setPasso((p) => p - 1)}>
            {t.indietro}
          </button>
          <button
            type="button"
            disabled={passo === PASSI.length - 1}
            onClick={() => setPasso((p) => p + 1)}
          >
            {t.avanti}
          </button>
        </div>
      </div>

      <MaterialiPersonali />
    </Richiudibile>
  );
}

function MaterialiPersonali() {
  const materiale = useApp((s) => s.progetto.materiale);
  const aggiorna = useApp((s) => s.aggiornaSezione);
  const elimina = (id: string) =>
    aggiorna('materiale', {
      personalizzati: materiale.personalizzati.filter((p) => p.id !== id),
      ...(materiale.filamentId === id ? { filamentId: null } : {}),
    });

  return (
    <div className="materiali-personali">
      <h4>{tp.titolo}</h4>
      {materiale.personalizzati.length === 0 ? (
        <p className="nota">{tp.nessuno}</p>
      ) : (
        <ul>
          {materiale.personalizzati.map((p) => {
            const inUso = p.id === materiale.filamentId;
            return (
              <li key={p.id} className={inUso ? 'scelto' : undefined}>
                <span className="colore-preview" style={{ backgroundColor: p.hex }} />
                <span className="materiale-personale-nome">
                  <strong>{p.nome}</strong>
                  <span className="nota">
                    {formatta(tp.dettagli, {
                      alpha: formattaNumero(p.alphaLuminosoPerMm, 3),
                      data: p.calibratoIl,
                    })}
                  </span>
                </span>
                <button
                  type="button"
                  aria-pressed={inUso}
                  onClick={() => aggiorna('materiale', { filamentId: p.id })}
                >
                  {inUso ? tp.inUso : tp.usa}
                </button>
                <button
                  type="button"
                  className="pericolo"
                  aria-label={formatta(tp.eliminaNome, { nome: p.nome })}
                  onClick={() => elimina(p.id)}
                >
                  {tp.elimina}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
