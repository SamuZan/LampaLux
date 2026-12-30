import testi from '../../i18n/testi.ts';
import { passaA } from '../../store/alimentazione.ts';
import { useApp } from '../../store/progetto.ts';
import type { Alimentazione } from '../../store/schema.ts';
import { SceltaOpzioni } from '../../ui/SceltaOpzioni.tsx';
import { TestoConTermini } from '../../ui/TestoConTermini.tsx';
import { SceltaPowerBank } from './SceltaPowerBank.tsx';

const t = testi.passoTipo.base.alimentazione;

/** «A filo» / «A batteria» e, a batteria, quale: la lampadina ricaricabile è la preferita. */
export function SceltaAlimentazione() {
  const lampada = useApp((s) => s.progetto.lampada);
  const aggiorna = useApp((s) => s.aggiornaSezione);
  const { alimentazione } = lampada;
  const { tipo } = alimentazione;
  const passa = (nuovo: Alimentazione['tipo']) => aggiorna('lampada', passaA(lampada, nuovo));
  return (
    <>
      <SceltaOpzioni
        aspetto="compatta"
        legenda={t.legenda}
        valore={tipo === 'filo' ? 'filo' : 'batteria'}
        onCambia={(v) => passa(v === 'filo' ? 'filo' : 'lampadina_ricaricabile')}
        opzioni={(['filo', 'batteria'] as const).map((v) => ({ valore: v, etichetta: t[v] }))}
      />
      {tipo !== 'filo' && (
        <SceltaOpzioni
          legenda={t.tipoBatteria}
          valore={tipo}
          onCambia={passa}
          opzioni={(['lampadina_ricaricabile', 'power_bank'] as const).map((v) => ({
            valore: v,
            etichetta: t.opzioni[v].nome,
            descrizione: t.opzioni[v].descrizione,
          }))}
        />
      )}
      <p className="nota">
        <TestoConTermini testo={t.note[tipo]} />
      </p>
      {alimentazione.tipo === 'power_bank' && <SceltaPowerBank powerBank={alimentazione} />}
    </>
  );
}
