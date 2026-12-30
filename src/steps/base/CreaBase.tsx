import { useEffect, useMemo, useRef } from 'react';
import { SEZIONI } from '../../geometry/sezioni/index.ts';
import {
  conCavo,
  internoBase,
  piantaEffettiva,
  puntiFianco,
  type ContestoBase,
} from '../../geometry/supporto/regoleBase.ts';
import { formatta } from '../../i18n/formatta.ts';
import testi from '../../i18n/testi.ts';
import { FIANCHI_PRONTI } from '../../store/basiPronte.ts';
import {
  PIANTE_BASE,
  RACCORDI_FIANCO,
  SEZIONI as TIPI_SEZIONE,
  type BasePersonalizzata,
} from '../../store/schema.ts';
import { EditorCurva } from '../../ui/EditorCurva.tsx';
import { formattaNumero } from '../../ui/numeri.ts';
import { Richiudibile } from '../../ui/Richiudibile.tsx';
import { SceltaOpzioni } from '../../ui/SceltaOpzioni.tsx';
import { RAGGIO_CONTORNO, SelettoreAngolo } from '../../ui/SelettoreAngolo.tsx';
import { TestoConTermini } from '../../ui/TestoConTermini.tsx';
import { MISURE_LAMPADA } from '../misure.ts';
import { SliderParametri, SliderParametro } from '../SliderParametro.tsx';
import {
  adattaMisure,
  giro,
  raggioMinimoA,
  uscitaInRientranza,
  tracciatoPianta,
} from './baseProgetto.ts';
import { DisegnoInterno, MiniaturaFianco, MiniaturaPianta } from './DisegniBase.tsx';
import { AltezzaBase, LarghezzaBase, ZavorraBase, type ControlloBaseProps } from './MisureBase.tsx';
import { SceltaAlimentazione } from './SceltaAlimentazione.tsx';

const t = testi.passoTipo.base;

/** Passi del selettore dell'uscita del cavo, in gradi. */
const PASSO_USCITA = 5;
const PASSO_GRANDE_USCITA = 45;

/** Sotto questa lunghezza il solco del cavo non si nota (scelta di progetto). */
const SOLCO_VISIBILE_MM = 2;

export interface CreaBaseProps extends ControlloBaseProps {
  contesto: ContestoBase;
  /** Arrivando dal pulsante «Personalizza», che sparisce: il focus passa qui. */
  conFocus: boolean;
}

/** «Crea la tua»: pianta, fianco, interno e cavo. */
export function CreaBase({ lampada, contesto, conFocus, onCambia }: CreaBaseProps) {
  const { personalizzata } = lampada.base;
  const { fianco } = personalizzata;
  const pianta = piantaEffettiva(lampada);
  const segue = pianta.tipo === 'segue_paralume';
  const contenitore = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (conFocus) contenitore.current?.focus();
  }, [conFocus]);

  const cambia = (modifiche: Partial<BasePersonalizzata>) =>
    onCambia({ personalizzata: { ...personalizzata, ...modifiche } });
  const cambiaPianta = (modifiche: Partial<BasePersonalizzata['pianta']>) =>
    cambia({ pianta: { ...pianta, ...modifiche } });
  /** Una forma pronta da terra può volere una base più larga, per reggere il paralume in cima. */
  const scegliFianco = (scelto: BasePersonalizzata['fianco']) => {
    const base = {
      ...lampada.base,
      personalizzata: { ...personalizzata, fianco: structuredClone(scelto) },
    };
    onCambia(lampada.tipo === 'terra' ? adattaMisure({ ...lampada, base }, contesto).base : base);
  };

  const interno = useMemo(() => internoBase(lampada, contesto), [lampada, contesto]);
  const minimo = (h: number) => raggioMinimoA(interno?.minimi ?? [], h);
  const presenti = [...new Set(interno?.ingombri.map((o) => o.tipo)), 'vietata' as const];
  const cavo = conCavo(lampada);
  const conPowerBank = lampada.alimentazione.tipo === 'power_bank';
  // Con il power bank la stessa direzione sceglie il lato della finestra di ricarica.
  const testiUscita = conPowerBank ? t.interno.powerBank : t.interno;
  const uscita = Math.round(giro(personalizzata.uscitaCavoDeg)) % 360;
  const rientranza = uscitaInRientranza(personalizzata);

  return (
    <div ref={contenitore} tabIndex={-1} className="base-crea">
      <Richiudibile livello={4} className="gruppo" titolo={t.pianta.titolo} apertoIniziale>
        <p className="nota">
          <TestoConTermini testo={t.pianta.introduzione} />
        </p>
        <SceltaOpzioni
          aspetto="compatta"
          legenda={t.pianta.legenda}
          valore={pianta.tipo}
          onCambia={(tipo) => cambiaPianta({ tipo })}
          opzioni={(lampada.tipo === 'terra' ? PIANTE_BASE : TIPI_SEZIONE).map((tipo) => ({
            valore: tipo,
            etichetta:
              tipo === 'segue_paralume' ? t.piantaSegueParalume : testi.geometria.sezioni[tipo],
            illustrazione: (
              <MiniaturaPianta
                pianta={{ tipo, parametri: pianta.parametri, proporzione: 1, rotazioneDeg: 0 }}
              />
            ),
          }))}
        />
        {segue ? (
          <p className="nota">{t.pianta.segueParalume}</p>
        ) : (
          <>
            <SliderParametri
              // Lo schiacciamento della pianta è lo slider «Proporzione» qui sotto, per ogni forma.
              definizioni={(SEZIONI[pianta.tipo]?.parametri ?? []).filter(
                (d) => d.chiave !== 'proporzione',
              )}
              valori={pianta.parametri}
              onCambia={(chiave, valore) =>
                cambiaPianta({ parametri: { ...pianta.parametri, [chiave]: valore } })
              }
            />
            <LarghezzaBase lampada={lampada} onCambia={onCambia} />
            <SliderParametro
              definizione={MISURE_LAMPADA.proporzioneBase}
              valori={{ proporzioneBase: pianta.proporzione }}
              onCambia={(_, proporzione) => cambiaPianta({ proporzione })}
            />
            {/* Un cerchio pieno girato resta uguale. */}
            {(pianta.tipo !== 'cerchio' || pianta.proporzione < 1) && (
              <SliderParametro
                definizione={MISURE_LAMPADA.rotazioneBase}
                valori={{ rotazioneBaseDeg: pianta.rotazioneDeg }}
                onCambia={(_, rotazioneDeg) => cambiaPianta({ rotazioneDeg })}
              />
            )}
          </>
        )}
      </Richiudibile>

      <Richiudibile livello={4} className="gruppo" titolo={t.fianco.titolo} apertoIniziale>
        <p className="nota">
          <TestoConTermini testo={t.fianco.introduzione} />
        </p>
        <div role="group" aria-label={t.fianco.partenze} className="base-partenze">
          {FIANCHI_PRONTI.map(({ id, fianco: pronto }) => (
            <button
              key={id}
              type="button"
              // Se la pianta segue il paralume la cima è larga quanto lui: di più non si può.
              disabled={segue && (pronto.punti.at(-1)?.r ?? 1) < 1}
              onClick={() => scegliFianco(pronto)}
            >
              <MiniaturaFianco fianco={pronto} />
              {t.fianchi[id]}
            </button>
          ))}
        </div>
        {segue && <p className="nota">{t.fianco.cimaPiena}</p>}
        <SceltaOpzioni
          aspetto="compatta"
          legenda={t.fianco.raccordo}
          valore={fianco.raccordo}
          onCambia={(raccordo) => cambia({ fianco: { ...fianco, raccordo } })}
          opzioni={RACCORDI_FIANCO.map((r) => ({ valore: r, etichetta: t.fianco.raccordi[r] }))}
        />
        {interno && (
          <>
            <EditorCurva
              punti={puntiFianco(fianco.punti)}
              altezzaMm={interno.altezzaMm}
              raggioMm={interno.raggioMm}
              onCambia={(punti) => cambia({ fianco: { ...fianco, punti } })}
              base={{
                spigoli: fianco.raccordo === 'spigolo',
                interno: <DisegnoInterno interno={interno} />,
                minimo,
              }}
            />
            <p className="nota">
              {conPowerBank
                ? t.fianco.legendaPowerBank
                : cavo
                  ? t.fianco.legenda
                  : t.fianco.legendaSenzaCavo}
            </p>
            <ul className="base-legenda">
              {presenti.map((tipo) => (
                <li key={tipo}>
                  <svg viewBox="0 0 16 16" aria-hidden="true">
                    <rect className={`base-ingombro--${tipo}`} x="1" y="1" width="14" height="14" />
                  </svg>
                  {t.fianco.ingombri[tipo]}
                </li>
              ))}
            </ul>
            {interno.solcoMm >= SOLCO_VISIBILE_MM && (
              <p className="nota">
                {formatta(t.fianco.solco, { mm: formattaNumero(interno.solcoMm, 0) })}
              </p>
            )}
          </>
        )}
      </Richiudibile>

      <Richiudibile livello={4} className="gruppo" titolo={t.interno.titolo} apertoIniziale>
        <AltezzaBase lampada={lampada} onCambia={onCambia} />
        <ZavorraBase lampada={lampada} onCambia={onCambia} />
        <SceltaAlimentazione />
        {/* Senza cavo l'uscita scelta resta salvata: tornando al filo si ritrova. */}
        {cavo && (
          <SelettoreAngolo
            etichetta={testiUscita.uscita}
            istruzioni={formatta(testiUscita.aiutoUscita, {
              passo: PASSO_USCITA,
              passoGrande: PASSO_GRANDE_USCITA,
            })}
            valore={uscita}
            testoValore={formatta(t.interno.valoreUscita, { gradi: uscita })}
            contorno={tracciatoPianta(pianta, RAGGIO_CONTORNO)}
            passo={PASSO_USCITA}
            passoGrande={PASSO_GRANDE_USCITA}
            onCambia={(uscitaCavoDeg) => cambia({ uscitaCavoDeg })}
          />
        )}
        {cavo && rientranza !== null && (
          <div className="base-consiglio">
            <p>{testiUscita.punta}</p>
            <button type="button" onClick={() => cambia({ uscitaCavoDeg: rientranza })}>
              {t.interno.spostaUscita}
            </button>
          </div>
        )}
      </Richiudibile>
    </div>
  );
}
