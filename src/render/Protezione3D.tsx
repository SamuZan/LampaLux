import { Component, type ErrorInfo, type ReactNode } from 'react';
import testi from '../i18n/testi.ts';

/**
 * Protezione delle anteprime 3D (revisione R11). Senza WebGL (scheda video assente, bloccata o
 * driver rotto) three.js lancia «Error creating WebGL context» mentre crea il `Canvas`: senza un
 * confine di errore React smonta tutta l'app e resta una pagina vuota. Qui l'errore si ferma
 * all'anteprima, che diventa un messaggio; il resto del wizard (valori, calcoli, export dei file
 * da stampare) continua a funzionare.
 *
 * WebGL può mancare anche dopo il controllo iniziale: in Windows Sandbox la scheda video virtuale
 * a volte non si avvia, Chromium riavvia tre volte il processo grafico e poi blocca WebGL. Con
 * `onErrore` chi usa la protezione mostra la sua alternativa (la vetrina dell'inizio torna alla
 * sagoma) e qui non si disegna niente.
 *
 * È una classe perché React intercetta gli errori di rendering solo con `getDerivedStateFromError`
 * / `componentDidCatch`, che non esistono come hook.
 */

/** Vero se l'errore viene da WebGL (contesto non creato o perso). */
function erroreWebgl(errore: unknown): boolean {
  const messaggio = errore instanceof Error ? errore.message : String(errore);
  return /webgl/i.test(messaggio);
}

interface Protezione3DProps {
  children: ReactNode;
  /** Classe del messaggio al posto dell'anteprima. */
  classe?: string;
  /** Avvisa chi usa la protezione, che mostra la sua alternativa: niente messaggio qui. */
  onErrore?: () => void;
}

interface Protezione3DStato {
  fallita: boolean;
  webgl: boolean;
}

export class Protezione3D extends Component<Protezione3DProps, Protezione3DStato> {
  override state: Protezione3DStato = { fallita: false, webgl: false };

  static getDerivedStateFromError(errore: unknown): Protezione3DStato {
    return { fallita: true, webgl: erroreWebgl(errore) };
  }

  override componentDidCatch(errore: unknown, info: ErrorInfo): void {
    console.error('Anteprima 3D non disponibile', errore, info.componentStack);
    this.props.onErrore?.();
  }

  override render(): ReactNode {
    if (!this.state.fallita) return this.props.children;
    if (this.props.onErrore) return null;
    return (
      <p className={this.props.classe ?? 'anteprima-errore'} role="alert">
        {this.state.webgl ? testi.anteprima.senzaWebgl : testi.anteprima.errore}
      </p>
    );
  }
}
