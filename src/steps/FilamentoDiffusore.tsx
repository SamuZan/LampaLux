import { tdPerCalcolo } from '../data/filamenti.ts';
import testi from '../i18n/testi.ts';
import { useApp } from '../store/progetto.ts';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Warning } from '../ui/Warning.tsx';
import { SceltaFilamento } from './SceltaFilamento.tsx';
import { materialeScelto } from './termicoProgetto.ts';

const t = testi.passoMateriale.diffusore;

/**
 * Step 4, solo con il diffusore acceso (compito 9.2c): il suo filamento, con la stessa tendina
 * delle fasce e i traslucidi in cima. Vuoto = lo stesso del paralume (`filamentoId: null`).
 */
export function FilamentoDiffusore() {
  const diffusore = useApp((s) => s.progetto.paralume.diffusore);
  const materiale = useApp((s) => s.progetto.materiale);
  const aggiorna = useApp((s) => s.aggiornaSezione);
  if (!diffusore.attivo) return null;

  const id = diffusore.filamentoId ?? materiale.filamentId;
  const scelto = materialeScelto({ ...materiale, filamentId: id });
  // La limpidezza c'è solo per i filamenti del database.
  const limpidezza = scelto?.tipo === 'database' ? scelto.filamento.clarity : null;
  // Senza TD (nel database nessun traslucido ce l'ha) la luce si calcola solo dopo la calibrazione.
  const senzaTd = scelto?.tipo === 'database' && tdPerCalcolo(scelto.filamento) === null;
  const cambia = (valore: string) =>
    aggiorna('paralume', {
      diffusore: { ...diffusore, filamentoId: valore === '' ? null : valore },
    });

  return (
    <Richiudibile livello={3} className="gruppo-parametri" titolo={t.titolo} apertoIniziale>
      <p className="nota">
        <TestoConTermini testo={t.introduzione} />
      </p>
      <SceltaFilamento
        etichetta={t.etichetta}
        etichettaVisibile
        valore={diffusore.filamentoId ?? ''}
        personalizzati={materiale.personalizzati}
        onCambia={cambia}
        vuota={t.comeParalume}
        consigliati={{ etichetta: t.consigliati, filtro: (f) => f.clarity === 'translucent' }}
      />
      {limpidezza === 'opaque' && <Warning livello="attenzione">{t.opaco}</Warning>}
      {limpidezza === 'transparent' && <p className="nota">{t.trasparente}</p>}
      {senzaTd && (
        <p className="nota">
          <TestoConTermini testo={t.senzaTd} />
        </p>
      )}
    </Richiudibile>
  );
}
