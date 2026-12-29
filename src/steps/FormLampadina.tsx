import { useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ALIMENTAZIONI_MODULO,
  ATTACCHI,
  COMANDI_USB,
  CONTROLLI,
  DRIVER_MODULO,
  FISSAGGI_MODULO,
  RICARICHE,
  TECNOLOGIE,
} from '../data/schemaLampadina.ts';
import { ESTENSIONI_FOTOMETRICHE, leggiFileFotometrico } from '../import/fileFotometrico.ts';
import testi from '../i18n/testi.ts';
import { formatta, oggi } from '../i18n/formatta.ts';
import {
  bozzaConFotometria,
  bozzaVuota,
  chiedeIntervalloCct,
  creaLampadina,
  nuovoIdLampadina,
  puoEssereRicaricabile,
  type Bozza,
  type CampoBozza,
} from '../store/lampadineUtente.ts';
import { Interruttore } from '../ui/Interruttore.tsx';
import { formattaNumero } from '../ui/numeri.ts';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Tooltip } from '../ui/Tooltip.tsx';
import { Warning } from '../ui/Warning.tsx';
import type { LampadinaUtente } from '../data/schemaLampadina.ts';

const t = testi.passoLampadina;
const CAMPI = t.form.campi;
const M = t.form.modulo;
const R = t.form.ricaricabile;
const ERRORI_FILE = t.fotometria.errori as Record<string, string>;
const AVVISI_FILE = t.fotometria.avvisi as Record<string, string>;

interface CampoProps {
  campo: CampoBozza;
  bozza: Bozza;
  errore: boolean;
  onCambia: (campo: CampoBozza, valore: string) => void;
  /** Tastiera numerica sui telefoni. */
  numerico?: boolean;
  /** Opzioni per una tendina: [valore, testo]. */
  opzioni?: readonly (readonly [string, string])[];
}

/** Un campo del form: etichetta, aiuto (?), unità e messaggio d'errore collegato al campo. */
function Campo({ campo, bozza, errore, onCambia, numerico, opzioni }: CampoProps) {
  const id = useId();
  const testo = CAMPI[campo] as {
    etichetta: string;
    aiuto: string;
    errore: string;
    unita?: string;
  };
  const descrizione = errore ? `${id}-errore` : undefined;
  const comune = {
    id,
    name: campo,
    'aria-invalid': errore || undefined,
    'aria-describedby': descrizione,
    value: String(bozza[campo]),
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      onCambia(campo, e.target.value),
  };
  return (
    <div className={`campo ${errore ? 'campo--errore' : ''}`}>
      <div className="campo-intestazione">
        <label htmlFor={id}>{testo.etichetta}</label>
        <Tooltip argomento={testo.etichetta}>
          <TestoConTermini testo={testo.aiuto} />
        </Tooltip>
      </div>
      <div className="campo-valore">
        {opzioni ? (
          <select {...comune}>
            {opzioni.map(([valore, etichetta]) => (
              <option key={valore} value={valore}>
                {etichetta}
              </option>
            ))}
          </select>
        ) : (
          <input
            {...comune}
            type="text"
            inputMode={numerico ? 'decimal' : undefined}
            autoComplete="off"
          />
        )}
        {testo.unita && <span className="campo-unita">{testo.unita}</span>}
      </div>
      {errore && (
        <p id={descrizione} className="campo-errore">
          {testo.errore}
        </p>
      )}
    </div>
  );
}

type StatoFile =
  | { tipo: 'nessuno' }
  | { tipo: 'letto'; nome: string; flusso: number; avvisi: string[] }
  | { tipo: 'errore'; messaggio: string };

export interface FormLampadinaProps {
  onAggiungi: (lampadina: LampadinaUtente) => void;
}

/** Form della lampadina personalizzata, con l'import facoltativo di un file IES o EULUMDAT. */
export function FormLampadina({ onAggiungi }: FormLampadinaProps) {
  const [bozza, setBozza] = useState<Bozza>(bozzaVuota);
  const [errori, setErrori] = useState<CampoBozza[]>([]);
  const [statoFile, setStatoFile] = useState<StatoFile>({ tipo: 'nessuno' });
  const [messaggio, setMessaggio] = useState('');
  const idFile = useId();
  const inputFile = useRef<HTMLInputElement>(null);
  const modulo = useRef<HTMLFormElement>(null);

  const cambia = (campo: CampoBozza, valore: string | boolean) => {
    setBozza((b) => ({ ...b, [campo]: valore }));
    setErrori((e) => e.filter((x) => x !== campo));
  };

  const caricaFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const esito = await leggiFileFotometrico(file);
    if (!esito.ok) {
      setStatoFile({ tipo: 'errore', messaggio: ERRORI_FILE[esito.errore] ?? esito.errore });
      return;
    }
    const nuova = bozzaConFotometria(bozza, file.name, esito.fotometria);
    setBozza(nuova);
    setErrori([]);
    setStatoFile({
      tipo: 'letto',
      nome: file.name,
      flusso: Number(nuova.lumen.replace(',', '.')),
      avvisi: esito.avvisi.map((a) => AVVISI_FILE[a] ?? a),
    });
  };

  const togliFile = () => {
    setBozza((b) => ({ ...b, fotometria: null }));
    setStatoFile({ tipo: 'nessuno' });
    if (inputFile.current) inputFile.current.value = '';
  };

  const svuota = () => {
    togliFile();
    setBozza(bozzaVuota());
    setErrori([]);
    setMessaggio('');
  };

  const invia = (e: FormEvent) => {
    e.preventDefault();
    const esito = creaLampadina(bozza, nuovoIdLampadina(), oggi());
    if (!esito.ok) {
      setErrori(esito.errori);
      setMessaggio(t.form.errori);
      // Il primo campo sbagliato riceve il focus, così chi usa la tastiera lo trova subito.
      requestAnimationFrame(() =>
        modulo.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    onAggiungi(esito.lampadina);
    svuota();
    setMessaggio(formatta(t.form.aggiunta, { nome: esito.lampadina.model }));
  };

  const campo = (nome: CampoBozza, altro: Partial<CampoProps> = {}) => (
    <Campo campo={nome} bozza={bozza} errore={errori.includes(nome)} onCambia={cambia} {...altro} />
  );
  const intervallo = chiedeIntervalloCct(bozza.control);

  return (
    <form ref={modulo} className="form-lampadina" onSubmit={invia} noValidate>
      <p>
        <TestoConTermini testo={t.form.introduzione} />
      </p>

      <fieldset className="form-lampadina-file">
        <legend>{t.fotometria.titolo}</legend>
        <p className="nota">{t.fotometria.descrizione}</p>
        <input
          ref={inputFile}
          id={idFile}
          type="file"
          accept={ESTENSIONI_FOTOMETRICHE}
          className="input-file"
          onChange={(e) => void caricaFile(e)}
        />
        <label htmlFor={idFile} className="pulsante-file">
          {t.fotometria.carica}
        </label>
        <div aria-live="polite">
          {statoFile.tipo === 'letto' && (
            <>
              <p>
                {formatta(t.fotometria.caricato, {
                  nome: statoFile.nome,
                  flusso: formattaNumero(statoFile.flusso, 0),
                })}{' '}
                <button type="button" onClick={togliFile}>
                  {t.fotometria.rimuovi}
                </button>
              </p>
              {statoFile.avvisi.map((avviso) => (
                <Warning key={avviso} livello="attenzione">
                  {avviso}
                </Warning>
              ))}
            </>
          )}
          {statoFile.tipo === 'errore' && (
            <Warning livello="problema">{statoFile.messaggio}</Warning>
          )}
        </div>
      </fieldset>

      <div className="form-lampadina-campi">
        {campo('brand')}
        {campo('model')}
        {campo('code')}
        {campo('base', { opzioni: ATTACCHI.map((a) => [a, a] as const) })}
        {campo('technology', { opzioni: TECNOLOGIE.map((v) => [v, t.tecnologie[v]] as const) })}
        {campo('control', { opzioni: CONTROLLI.map((v) => [v, t.controlli[v]] as const) })}
        {campo('watt', { numerico: true })}
        {campo('lumen', { numerico: true })}
        {intervallo ? (
          <>
            {campo('cctMin', { numerico: true })}
            {campo('cctMax', { numerico: true })}
          </>
        ) : (
          campo('cctK', { numerico: true })
        )}
        {campo('cri', { numerico: true })}
        {campo('beamAngleDeg', { numerico: true })}
        {campo('diametro', { numerico: true })}
        {bozza.base === 'LED_STRIP'
          ? campo('lengthM', { numerico: true })
          : campo('altezza', { numerico: true })}
      </div>

      {bozza.base === 'MODULO_LED' && (
        <fieldset className="form-lampadina-modulo">
          <legend>{M.titolo}</legend>
          <p className="nota">
            <TestoConTermini testo={M.descrizione} />
          </p>
          <div className="form-lampadina-campi">
            {campo('discoD', { numerico: true })}
            {campo('discoSpessore', { numerico: true })}
            {campo('fissaggio', {
              opzioni: FISSAGGI_MODULO.map((v) => [v, M.fissaggi[v]] as const),
            })}
            {bozza.fissaggio === 'viti' && (
              <>
                {campo('viteFori', { numerico: true })}
                {campo('viteInterasse', { numerico: true })}
                {campo('viteDiametro', { numerico: true })}
              </>
            )}
            {bozza.fissaggio === 'magneti' && (
              <>
                {campo('magnetiNumero', { numerico: true })}
                {campo('magnetiDiametro', { numerico: true })}
                {campo('piastrina', {
                  opzioni: (['', 'si', 'no'] as const).map((v) => [v, M.piastrina[v]] as const),
                })}
              </>
            )}
            {campo('driver', { opzioni: DRIVER_MODULO.map((v) => [v, M.driver[v]] as const) })}
            {bozza.driver === 'esterno' && (
              <>
                {campo('driverL', { numerico: true })}
                {campo('driverW', { numerico: true })}
                {campo('driverH', { numerico: true })}
                {campo('cavo', { numerico: true })}
              </>
            )}
            {campo('alimentazione', {
              opzioni: ALIMENTAZIONI_MODULO.map((v) => [v, M.alimentazioni[v]] as const),
            })}
            {bozza.alimentazione === 'bassa_tensione' && campo('volt', { numerico: true })}
          </div>
          <Interruttore
            etichetta={CAMPI.ce.etichetta}
            aiuto={<TestoConTermini testo={CAMPI.ce.aiuto} />}
            attivo={bozza.ce}
            onCambia={(ce) => cambia('ce', ce)}
          />
        </fieldset>
      )}

      {bozza.base === 'LED_STRIP' && (
        <Interruttore
          etichetta={CAMPI.usb.etichetta}
          aiuto={CAMPI.usb.aiuto}
          attivo={bozza.usb}
          onCambia={(usb) => cambia('usb', usb)}
        />
      )}
      {bozza.base === 'LED_STRIP' && bozza.usb && (
        <div className="form-lampadina-campi">
          {campo('corrente', { numerico: true })}
          {campo('comando', {
            opzioni: [
              ['', t.form.comando] as const,
              ...COMANDI_USB.map((v) => [v, t.comandi[v]] as const),
            ],
          })}
        </div>
      )}

      {puoEssereRicaricabile(bozza.base) && (
        <Interruttore
          etichetta={CAMPI.ricaricabile.etichetta}
          aiuto={<TestoConTermini testo={CAMPI.ricaricabile.aiuto} />}
          attivo={bozza.ricaricabile}
          onCambia={(attivo) => cambia('ricaricabile', attivo)}
        />
      )}
      {bozza.ricaricabile && puoEssereRicaricabile(bozza.base) && (
        <fieldset className="form-lampadina-modulo">
          <legend>{R.titolo}</legend>
          <div className="form-lampadina-campi">
            {campo('lumenABatteria', { numerico: true })}
            {campo('autonomia', { numerico: true })}
            {campo('ricarica', {
              opzioni: [
                ['', R.ricarica] as const,
                ...RICARICHE.map((v) => [v, t.ricariche[v]] as const),
              ],
            })}
            {campo('telecomando', {
              opzioni: (['', 'si', 'no'] as const).map((v) => [v, R.telecomando[v]] as const),
            })}
            {campo('massa', { numerico: true })}
          </div>
        </fieldset>
      )}

      <Interruttore
        etichetta={CAMPI.smart.etichetta}
        aiuto={CAMPI.smart.aiuto}
        attivo={bozza.smart}
        onCambia={(smart) => cambia('smart', smart)}
      />

      <p className="form-lampadina-messaggio" role="status">
        {messaggio}
      </p>
      <div className="form-lampadina-azioni">
        <button type="submit" className="primario">
          {t.form.salva}
        </button>
        <button type="button" onClick={svuota}>
          {t.form.svuota}
        </button>
      </div>
    </form>
  );
}
