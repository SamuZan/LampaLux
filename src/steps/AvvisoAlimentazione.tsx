import type { Lampadina } from '../data/schemaLampadina.ts';
import testi from '../i18n/testi.ts';
import {
  alimentazioneInUso,
  alimentazioniLampadina,
  passaA,
  type FiltroAlimentazione,
} from '../store/alimentazione.ts';
import { useApp } from '../store/progetto.ts';
import type { Alimentazione } from '../store/schema.ts';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Warning } from '../ui/Warning.tsx';

const t = testi.passoLampadina.alimentazione;
const cambia = testi.passoTipo.base.controlli.cambiaAlimentazione;

/** Perché una luce che vuole `adatta` non va con l'alimentazione `inUso`. */
function motivo(inUso: Alimentazione['tipo'], adatta: Alimentazione['tipo']): string {
  if (adatta === 'power_bank') return t.usb;
  if (inUso === 'power_bank') return adatta === 'filo' ? t.rete : t.haBatteria;
  return inUso === 'filo' ? t.soloBatteria : t.nonRicaricabile;
}

export interface AvvisoAlimentazioneProps {
  lampadina: Lampadina;
  /** Mostra nell'elenco le sole luci per quell'alimentazione, oppure tutte (null). */
  onMostra: (solo: FiltroAlimentazione | null) => void;
}

/**
 * La lampadina scelta non funziona con l'alimentazione della lampada (regola `luce`): due uscite,
 * cambiare lampadina o alimentazione. Niente si cambia da solo.
 */
export function AvvisoAlimentazione({ lampadina, onMostra }: AvvisoAlimentazioneProps) {
  const lampada = useApp((s) => s.progetto.lampada);
  const aggiorna = useApp((s) => s.aggiornaSezione);
  const adatte = alimentazioniLampadina(lampadina);
  const inUso = alimentazioneInUso(lampada);
  const [adatta] = adatte;
  if (!adatta || adatte.includes(inUso)) return null;
  const mostra = {
    filo: t.mostraTutte,
    lampadina_ricaricabile: t.mostraRicaricabili,
    power_bank: t.mostraUsb,
  }[inUso];
  return (
    <Warning livello="attenzione" titolo={t.titolo}>
      <p>
        <TestoConTermini testo={motivo(inUso, adatta)} />
      </p>
      <div className="lampadina-uscite">
        <button type="button" onClick={() => onMostra(inUso === 'filo' ? null : inUso)}>
          {mostra}
        </button>
        {/* La sospensione pende dal suo cavo: lì la scelta «a batteria» non c'è. */}
        {lampada.tipo !== 'sospensione' && (
          <button type="button" onClick={() => aggiorna('lampada', passaA(lampada, adatta))}>
            {cambia[adatta]}
          </button>
        )}
      </div>
    </Warning>
  );
}
