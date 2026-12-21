import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

export interface OpzioneColore<V extends string> {
  valore: V;
  etichetta: string;
  /** Colore del campione accanto alla voce (#rrggbb); null = nessun campione. */
  colore: string | null;
}

export interface TendinaColoriProps<V extends string> {
  /** Etichetta visibile sopra il pulsante. */
  etichetta: string;
  opzioni: readonly OpzioneColore<V>[];
  valore: V;
  onCambia: (valore: V) => void;
}

/**
 * Menu a tendina con un campione di colore accanto a ogni voce: il <select> nativo non può
 * mostrarlo. Segue lo schema «select-only combobox» delle ARIA Authoring Practices: pulsante con
 * `role="combobox"`, elenco `role="listbox"`; frecce, Home/Fine, Invio o spazio per scegliere, Esc
 * per chiudere, clic fuori per chiudere.
 *
 * Esempio:
 *   <TendinaColori etichetta="Materiale" valore={id} onCambia={setId}
 *     opzioni={[{ valore: 'bianco', etichetta: 'Bianco', colore: '#ffffff' }]} />
 */
export function TendinaColori<V extends string>({
  etichetta,
  opzioni,
  valore,
  onCambia,
}: TendinaColoriProps<V>) {
  const id = useId();
  const radice = useRef<HTMLDivElement>(null);
  const pulsante = useRef<HTMLButtonElement>(null);
  const [aperta, setAperta] = useState(false);
  const indiceScelto = Math.max(
    opzioni.findIndex((o) => o.valore === valore),
    0,
  );
  const [attiva, setAttiva] = useState(indiceScelto);
  const scelta = opzioni[indiceScelto];

  // Clic o tocco fuori: si chiude senza cambiare la scelta.
  useEffect(() => {
    if (!aperta) return;
    const suTocco = (evento: PointerEvent) => {
      if (!radice.current?.contains(evento.target as Node)) setAperta(false);
    };
    document.addEventListener('pointerdown', suTocco);
    return () => document.removeEventListener('pointerdown', suTocco);
  }, [aperta]);

  // La voce attiva resta visibile quando l'elenco scorre.
  useEffect(() => {
    if (aperta) document.getElementById(`${id}-${attiva}`)?.scrollIntoView({ block: 'nearest' });
  }, [aperta, attiva, id]);

  const apri = () => {
    setAttiva(indiceScelto);
    setAperta(true);
  };
  const scegli = (indice: number) => {
    const opzione = opzioni[indice];
    if (opzione && opzione.valore !== valore) onCambia(opzione.valore);
    setAperta(false);
    pulsante.current?.focus();
  };

  const suTasto = (evento: KeyboardEvent<HTMLButtonElement>) => {
    const ultimo = opzioni.length - 1;
    const muovi = (indice: number) => {
      evento.preventDefault();
      if (!aperta) apri();
      setAttiva(Math.min(Math.max(indice, 0), ultimo));
    };
    switch (evento.key) {
      case 'ArrowDown':
        return muovi(aperta ? attiva + 1 : indiceScelto);
      case 'ArrowUp':
        return muovi(aperta ? attiva - 1 : indiceScelto);
      case 'Home':
        return muovi(0);
      case 'End':
        return muovi(ultimo);
      case 'Enter':
      case ' ':
        evento.preventDefault();
        if (aperta) scegli(attiva);
        else apri();
        return;
      case 'Escape':
        if (aperta) {
          evento.preventDefault();
          setAperta(false);
        }
        return;
      case 'Tab':
        setAperta(false);
        return;
    }
  };

  return (
    <div className="tendina-colori" ref={radice}>
      <span id={`${id}-etichetta`} className="tendina-colori-etichetta">
        {etichetta}
      </span>
      <button
        ref={pulsante}
        type="button"
        role="combobox"
        className="tendina-colori-pulsante"
        aria-haspopup="listbox"
        aria-expanded={aperta}
        aria-controls={`${id}-elenco`}
        aria-labelledby={`${id}-etichetta ${id}-valore`}
        aria-activedescendant={aperta ? `${id}-${attiva}` : undefined}
        onClick={() => (aperta ? setAperta(false) : apri())}
        onKeyDown={suTasto}
      >
        <Campione colore={scelta?.colore ?? null} />
        <span id={`${id}-valore`} className="tendina-colori-testo">
          {scelta?.etichetta}
        </span>
        <span className="tendina-colori-freccia" aria-hidden="true" />
      </button>
      <ul
        id={`${id}-elenco`}
        role="listbox"
        aria-labelledby={`${id}-etichetta`}
        className="tendina-colori-elenco"
        hidden={!aperta}
        tabIndex={-1}
      >
        {opzioni.map((o, i) => (
          <li
            key={o.valore}
            id={`${id}-${i}`}
            role="option"
            aria-selected={o.valore === valore}
            className={`tendina-colori-voce${i === attiva ? ' tendina-colori-voce--attiva' : ''}`}
            // pointerdown: la scelta arriva prima che il pulsante perda il focus.
            onPointerDown={(e) => {
              e.preventDefault();
              scegli(i);
            }}
            onPointerEnter={() => setAttiva(i)}
          >
            <Campione colore={o.colore} />
            <span>{o.etichetta}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Campione({ colore }: { colore: string | null }) {
  return (
    <span
      className={`tendina-colori-campione${colore ? '' : ' tendina-colori-campione--vuoto'}`}
      style={colore ? { background: colore } : undefined}
      aria-hidden="true"
    />
  );
}
