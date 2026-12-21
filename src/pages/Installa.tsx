import { useEffect } from 'react';
import testi from '../i18n/testi.ts';
import { formatta, formattaByte } from '../i18n/formatta.ts';
import { installaApp, usePwa } from '../store/pwa.ts';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { PaginaInfo } from './PaginaInfo.tsx';

const t = testi.installa;

/**
 * Pagina «Installa l'app» (compito 8.1b): stato dell'installazione e dell'offline su questo
 * dispositivo, istruzioni per browser, cosa funziona senza internet, spazio usato nella memoria
 * del browser. Lo stato viene da `usePwa` (src/store/pwa.ts).
 */

function Passi({ titolo, passi }: { titolo: string; passi: readonly string[] }) {
  return (
    <>
      <h3>{titolo}</h3>
      <ol className="passi-installazione">
        {passi.map((passo) => (
          <li key={passo}>{passo}</li>
        ))}
      </ol>
    </>
  );
}

export default function Installa() {
  const richiesta = usePwa((s) => s.richiestaInstallazione);
  const installata = usePwa((s) => s.installata);
  const offlinePronto = usePwa((s) => s.offlinePronto);
  const spazio = usePwa((s) => s.spazio);
  const aggiornaSpazio = usePwa((s) => s.aggiornaSpazio);

  // Lo spazio cambia a ogni salvataggio: si rilegge ogni volta che la pagina si apre.
  useEffect(() => {
    void aggiornaSpazio();
  }, [aggiornaSpazio]);

  const statoInstallazione = installata
    ? t.stato.installata
    : richiesta
      ? t.stato.pronta
      : t.stato.nonInstallabile;

  return (
    <PaginaInfo titolo={t.titolo} pagina="installa">
      <section className="pagina-info-intro">
        <p>
          <TestoConTermini testo={t.intro} />
        </p>
      </section>

      <section aria-labelledby="titolo-stato-installazione">
        <h2 id="titolo-stato-installazione">{t.stato.titolo}</h2>
        <ul className="stato-installazione">
          <li className={installata || richiesta ? 'stato--ok' : undefined}>
            {statoInstallazione}
            {!installata && richiesta && (
              <>
                {' '}
                <button type="button" className="primario" onClick={() => void installaApp()}>
                  {t.stato.installaOra}
                </button>
              </>
            )}
          </li>
          <li className={offlinePronto ? 'stato--ok' : undefined}>
            {offlinePronto ? t.stato.offlinePronto : t.stato.offlineNonPronto}
          </li>
        </ul>
      </section>

      <section aria-labelledby="titolo-come-installare">
        <h2 id="titolo-come-installare">{t.comeInstallare}</h2>
        <Passi titolo={t.pc.titolo} passi={t.pc.passi} />
        <Passi titolo={t.android.titolo} passi={t.android.passi} />
        <Passi titolo={t.ios.titolo} passi={t.ios.passi} />
        <p className="nota">
          <TestoConTermini testo={t.ios.limiti} />
        </p>
      </section>

      <section aria-labelledby="titolo-offline">
        <h2 id="titolo-offline">{t.offline.titolo}</h2>
        <p>
          <TestoConTermini testo={t.offline.intro} />
        </p>
        <ul>
          {t.offline.funziona.map((voce) => (
            <li key={voce}>{voce}</li>
          ))}
        </ul>
        <p>{t.offline.nonFunziona}</p>
        <p>{t.offline.aggiornamenti}</p>
      </section>

      <section aria-labelledby="titolo-spazio">
        <h2 id="titolo-spazio">{t.spazio.titolo}</h2>
        {spazio ? (
          <>
            <p className="spazio-usato">
              <strong>
                {formatta(t.spazio.usato, {
                  usato: formattaByte(spazio.usatoByte),
                  quota: formattaByte(spazio.quotaByte),
                })}
              </strong>{' '}
              <button type="button" onClick={() => void aggiornaSpazio()}>
                {t.spazio.aggiorna}
              </button>
            </p>
            <p className="nota">
              <TestoConTermini testo={t.spazio.dettaglio} />
            </p>
            <p className={spazio.persistente ? 'stato--ok' : undefined}>
              {spazio.persistente === true
                ? t.spazio.protetto
                : spazio.persistente === false
                  ? t.spazio.nonProtetto
                  : t.spazio.sconosciuto}
            </p>
          </>
        ) : (
          <p className="nota">{t.spazio.nonDisponibile}</p>
        )}
      </section>
    </PaginaInfo>
  );
}
