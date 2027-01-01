import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { GuidaStampa } from '../export/3mf/guida.ts';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import {
  creaNuovoProgetto,
  esportaProgettoCorrente,
  esporta3mf,
  esportaPezzi,
  importaFileProgetto,
  messaggioErrore,
} from '../store/azioniProgetto.ts';
import { useGalleria } from '../store/galleria.ts';
import { useGlossario } from '../store/glossario.ts';
import { confrontaCon, duplicaEConfronta } from './azioniConfronto.ts';
import { FinestraGuidaStampa } from './FinestraGuidaStampa.tsx';
import { FinestraSceltaB } from './FinestraSceltaB.tsx';
import { FinestraLinkProgetto } from './FinestraLinkProgetto.tsx';
import { useApp } from '../store/progetto.ts';
import { installaApp, usePwa } from '../store/pwa.ts';
import { SceltaLingua } from '../ui/SceltaLingua.tsx';
import { useMenuATendina } from '../ui/useMenuATendina.ts';
import { PannelloProgetti } from './PannelloProgetti.tsx';
import { INDIRIZZI } from './rotte.ts';
import { useTema } from './tema.ts';
import { inDesktop } from './desktop.ts';
import { VoceInstalla } from './VoceInstalla.tsx';

// Intestazione: nome del progetto, stato del salvataggio e menu Progetto.
export function Intestazione() {
  const nome = useApp((s) => s.progetto.meta.nome);
  const idProgetto = useApp((s) => s.progetto.meta.id);
  const statoSalvataggio = useApp((s) => s.statoSalvataggio);
  const rinomina = useApp((s) => s.rinomina);
  const apriGlossario = useGlossario((s) => s.apri);
  const apriGalleria = useGalleria((s) => s.apri);
  const [tema, cambiaTema] = useTema();
  const online = usePwa((s) => s.online);
  // «Installa l'app» solo se il browser ha emesso beforeinstallprompt e l'app non è installata.
  const installabile = usePwa((s) => s.richiestaInstallazione !== null && !s.installata);

  const [bozzaNome, setBozzaNome] = useState(nome);
  const [nomeMostrato, setNomeMostrato] = useState({ nome, idProgetto });
  const [pannelloAperto, setPannelloAperto] = useState(false);
  const [linkAperto, setLinkAperto] = useState(false);
  const [sceltaBAperta, setSceltaBAperta] = useState(false);
  const [messaggio, setMessaggio] = useState('');
  const [guida, setGuida] = useState<GuidaStampa | null>(null);
  const [avvisoGuida, setAvvisoGuida] = useState('');
  const menu = useRef<HTMLDetailsElement>(null);
  const menuInfo = useRef<HTMLDetailsElement>(null);
  useMenuATendina(menu);
  useMenuATendina(menuInfo);
  const sceltaFile = useRef<HTMLInputElement>(null);

  // Allinea il campo quando cambia progetto (apertura, importazione, nuovo).
  if (nomeMostrato.nome !== nome || nomeMostrato.idProgetto !== idProgetto) {
    setNomeMostrato({ nome, idProgetto });
    setBozzaNome(nome);
  }

  // Il nome non può essere vuoto: si applica solo quando l'utente lascia il campo.
  const confermaNome = () => {
    const pulito = bozzaNome.trim();
    if (pulito && pulito !== nome) rinomina(pulito);
    else setBozzaNome(nome);
  };

  const chiudiMenu = () => menu.current?.removeAttribute('open');

  // Il pulsante che ha aperto «I miei progetti» è nel menu ormai chiuso: il focus torna su
  // «Progetto», altrimenti finirebbe sulla pagina e chi usa la tastiera perderebbe il punto.
  const chiudiPannelloProgetti = () => {
    setPannelloAperto(false);
    menu.current?.querySelector('summary')?.focus();
  };

  const esegui = (operazione: () => void | Promise<void>) => {
    chiudiMenu();
    setMessaggio('');
    void operazione();
  };

  const suFileScelto = async (evento: ChangeEvent<HTMLInputElement>) => {
    const file = evento.target.files?.[0];
    evento.target.value = '';
    if (!file) return;
    const esito = await importaFileProgetto(file);
    setMessaggio(
      esito.ok
        ? formatta(testi.progetto.importato, { nome: esito.progetto.meta.nome })
        : messaggioErrore(esito),
    );
    if (!esito.ok && esito.dettagli.length > 0) console.warn(esito.dettagli);
  };

  return (
    <header className="intestazione">
      <h1 className="intestazione-marchio">
        <a href={INDIRIZZI.inizio} aria-label={testi.inizio.torna}>
          {testi.app.titolo}
        </a>
      </h1>

      <form
        className="intestazione-nome"
        onSubmit={(evento: FormEvent) => {
          evento.preventDefault();
          confermaNome();
        }}
      >
        <label htmlFor="nome-progetto" className="solo-lettori">
          {testi.progetto.etichettaNome}
        </label>
        <input
          id="nome-progetto"
          value={bozzaNome}
          maxLength={120}
          onChange={(evento) => setBozzaNome(evento.target.value)}
          onBlur={confermaNome}
        />
        <span className={`stato-salvataggio stato-salvataggio--${statoSalvataggio}`}>
          {testi.progetto.stato[statoSalvataggio]}
        </span>
        {/* Si annuncia solo l'errore: «Modifiche in corso…» a ogni modifica sarebbe solo rumore. */}
        <span className="solo-lettori" role="alert">
          {statoSalvataggio === 'errore' ? testi.progetto.stato.errore : ''}
        </span>
        {/* Senza rete: «Offline» a vista, la frase intera ai lettori di schermo; vuoto online. */}
        <span
          className="stato-rete"
          aria-live="polite"
          title={online ? undefined : testi.pwa.offline}
        >
          {online ? '' : testi.pwa.offlineBreve}
          <span className="solo-lettori">{online ? '' : testi.pwa.offlineDettaglio}</span>
        </span>
      </form>

      <button
        type="button"
        onClick={() => apriGlossario(null)}
        aria-haspopup="dialog"
        data-apre-glossario
      >
        {testi.glossario.apri}
      </button>

      <details className="menu" ref={menu}>
        <summary>{testi.progetto.menu}</summary>
        <div className="menu-voci">
          <button type="button" onClick={() => esegui(creaNuovoProgetto)}>
            {testi.progetto.nuovo}
          </button>
          <button
            type="button"
            onClick={() => {
              menu.current?.querySelector('summary')?.focus();
              esegui(() => apriGalleria());
            }}
          >
            {testi.progetto.nuovoDaEsempio}
          </button>
          <button type="button" onClick={() => esegui(() => setPannelloAperto(true))}>
            {testi.progetto.miei}
          </button>
          <button
            type="button"
            onClick={() =>
              esegui(() =>
                duplicaEConfronta().catch((errore: unknown) => {
                  console.error(errore);
                  setMessaggio(testi.confronto.vista.errori.operazione);
                }),
              )
            }
          >
            {testi.progetto.duplicaVariante}
          </button>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => esegui(() => setSceltaBAperta(true))}
          >
            {testi.progetto.confronta}
          </button>
          <button
            type="button"
            onClick={() =>
              esegui(async () => {
                setMessaggio(testi.progetto.stlInCorso);
                setMessaggio(await esportaPezzi());
              })
            }
          >
            {testi.progetto.esportaStl}
          </button>
          <button
            type="button"
            onClick={() =>
              esegui(async () => {
                setMessaggio(testi.progetto.treMfInCorso);
                const esito = await esporta3mf();
                // Riuscito: l'esito va solo nella guida; fallito: resta nel messaggio.
                setMessaggio(esito.guida ? '' : esito.messaggio);
                setAvvisoGuida(esito.guida ? esito.messaggio : '');
                setGuida(esito.guida);
              })
            }
          >
            {testi.progetto.esporta3mf}
          </button>
          <button type="button" onClick={() => esegui(esportaProgettoCorrente)}>
            {testi.progetto.esporta}
          </button>
          <button type="button" onClick={() => esegui(() => sceltaFile.current?.click())}>
            {testi.progetto.importa}
          </button>
          {/* Un indirizzo app:// non si apre su un altro PC: nel desktop si condivide il .json (11.0). */}
          {!inDesktop() && (
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => esegui(() => setLinkAperto(true))}
            >
              {testi.progetto.copiaLink}
            </button>
          )}
        </div>
      </details>
      {/* Info in fondo a destra, solo con il simbolo: il nome lo leggono i lettori di schermo. */}
      <details className="menu menu--info" ref={menuInfo}>
        <summary title={testi.info.menu}>
          <span aria-hidden="true">i</span>
          <span className="solo-lettori">{testi.info.menu}</span>
        </summary>
        <div className="menu-voci">
          <a href={INDIRIZZI.guida} onClick={() => menuInfo.current?.removeAttribute('open')}>
            {testi.info.guida}
          </a>
          <a href={INDIRIZZI.crediti} onClick={() => menuInfo.current?.removeAttribute('open')}>
            {testi.info.crediti}
          </a>
          <a href={INDIRIZZI.fonti} onClick={() => menuInfo.current?.removeAttribute('open')}>
            {testi.info.fonti}
          </a>
          <VoceInstalla onClick={() => menuInfo.current?.removeAttribute('open')} />
          {installabile && (
            <button
              type="button"
              onClick={() => {
                menuInfo.current?.removeAttribute('open');
                void installaApp();
              }}
            >
              {testi.info.installaOra}
            </button>
          )}
        </div>
      </details>
      {/* Interruttore del tema: premuto = scuro. Il simbolo mostra il tema attuale. */}
      <button
        type="button"
        className="pulsante-tema"
        aria-pressed={tema === 'dark'}
        title={testi.tema.aiuto}
        onClick={cambiaTema}
      >
        <span aria-hidden="true">{tema === 'dark' ? '☾' : '☀'}</span>
        <span className="solo-lettori">{testi.tema.scuro}</span>
      </button>
      {/* Lingua all'estremo destro, accanto al tema. */}
      <SceltaLingua />
      <input
        ref={sceltaFile}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(evento) => void suFileScelto(evento)}
      />

      {messaggio && (
        <p className="intestazione-messaggio" role="alert">
          {messaggio}
          <button type="button" onClick={() => setMessaggio('')}>
            {testi.progetto.chiudi}
          </button>
        </p>
      )}

      <FinestraGuidaStampa guida={guida} avviso={avvisoGuida} onChiudi={() => setGuida(null)} />

      {linkAperto && (
        <FinestraLinkProgetto
          onChiudi={() => {
            setLinkAperto(false);
            menu.current?.querySelector('summary')?.focus();
          }}
        />
      )}

      {sceltaBAperta && (
        <FinestraSceltaB
          onChiudi={() => {
            setSceltaBAperta(false);
            menu.current?.querySelector('summary')?.focus();
          }}
          onScelto={(id) => {
            setSceltaBAperta(false);
            confrontaCon(id).catch((errore: unknown) => {
              console.error(errore);
              setMessaggio(testi.confronto.vista.errori.operazione);
            });
          }}
        />
      )}

      <PannelloProgetti
        aperto={pannelloAperto}
        onChiudi={chiudiPannelloProgetti}
        onMessaggio={setMessaggio}
      />
    </header>
  );
}
