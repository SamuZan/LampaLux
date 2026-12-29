import testi from '../../i18n/testi.ts';
import { useApp } from '../../store/progetto.ts';
import { SceltaOpzioni } from '../../ui/SceltaOpzioni.tsx';
import { TestoConTermini } from '../../ui/TestoConTermini.tsx';

const t = testi.passoTipo.base.alimentazione;

/**
 * «A filo» / «A batteria» (compito 14.4a). A batteria per ora c'è solo la lampadina ricaricabile:
 * quando ci sarà anche il power bank (14.4d) la scelta tra i due va qui sotto, al posto della nota.
 */
export function SceltaAlimentazione() {
  const { tipo } = useApp((s) => s.progetto.lampada.alimentazione);
  const aggiorna = useApp((s) => s.aggiornaSezione);
  return (
    <>
      <SceltaOpzioni
        aspetto="compatta"
        legenda={t.legenda}
        valore={tipo === 'filo' ? 'filo' : 'batteria'}
        onCambia={(v) =>
          aggiorna('lampada', {
            alimentazione: { tipo: v === 'filo' ? 'filo' : 'lampadina_ricaricabile' },
          })
        }
        opzioni={(['filo', 'batteria'] as const).map((v) => ({ valore: v, etichetta: t[v] }))}
      />
      <p className="nota">
        <TestoConTermini testo={t.note[tipo]} />
      </p>
    </>
  );
}
