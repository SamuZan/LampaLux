import { Component, type ErrorInfo, type ReactNode } from 'react';
import testi from '../i18n/testi.ts';
import { dimenticaUltimoProgetto } from '../store/archivio.ts';
import { salvaSubito } from '../store/autosalvataggio.ts';
import { esportaProgettoCorrente } from '../store/azioniProgetto.ts';
import { INDIRIZZI } from './rotte.ts';

/**
 * Ultima rete di tutta l'app: un errore non previsto (un progetto con dati strani, un pezzo
 * dell'app che non si scarica più dopo un aggiornamento) smonterebbe tutto e resterebbe una pagina
 * vuota. Qui diventa un messaggio, da cui si può ricaricare, scaricare il progetto aperto o
 * ripartire dall'inizio senza riaprirlo: se l'errore viene dal progetto, ricaricare non basta.
 * L'anteprima 3D ha la sua protezione (src/render/Protezione3D.tsx).
 */

const t = testi.app.errore;

async function riparti(dimentica: boolean): Promise<void> {
  // `salvaSubito` non fallisce mai; se l'archivio non risponde si ricarica comunque.
  await salvaSubito();
  if (dimentica) {
    await dimenticaUltimoProgetto().catch((errore: unknown) => console.error(errore));
    window.history.replaceState(null, '', INDIRIZZI.inizio);
  }
  window.location.reload();
}

export class ProtezioneApp extends Component<{ children: ReactNode }, { fallita: boolean }> {
  override state = { fallita: false };

  static getDerivedStateFromError(): { fallita: boolean } {
    return { fallita: true };
  }

  override componentDidCatch(errore: unknown, info: ErrorInfo): void {
    console.error('Errore non previsto', errore, info.componentStack);
  }

  override render(): ReactNode {
    if (!this.state.fallita) return this.props.children;
    return (
      <main className="errore-app" role="alert">
        <h1>{t.titolo}</h1>
        <p>{t.testo}</p>
        <div className="errore-app-azioni">
          <button type="button" className="primario" onClick={() => void riparti(false)}>
            {t.ricarica}
          </button>
          <button type="button" onClick={() => void riparti(true)}>
            {t.inizio}
          </button>
          <button type="button" onClick={esportaProgettoCorrente}>
            {t.scarica}
          </button>
        </div>
      </main>
    );
  }
}
