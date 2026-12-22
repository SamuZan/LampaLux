import { useId, useRef, useState, type ChangeEvent } from 'react';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';

export interface CaricaImmagineProps {
  etichetta: string;
  /** Immagine attuale come data URL (come è salvata nel progetto), o null. */
  valore: string | null;
  /** `nomeFile` c'è solo quando si sceglie un file. */
  onCambia: (dataUrl: string | null, nomeFile?: string) => void;
  /** Dimensione massima del file scelto. */
  massimoMb?: number;
  /**
   * Lato massimo (px) dell'immagine salvata: le più grandi vengono ridotte, perché finiscono nel
   * progetto in IndexedDB e in ogni richiesta al worker, che comunque le legge a 512 px.
   */
  latoMassimoPx?: number;
  /** Tipi MIME accettati; senza, qualsiasi immagine che il browser sa leggere. */
  formati?: readonly string[];
}

/**
 * Legge il file come data URL PNG, ridotto se un lato supera `latoMassimo`. Si ridisegna sempre su
 * un canvas: il formato salvato è uno solo (quello che lo schema del progetto accetta), la
 * trasparenza resta e si perdono i metadati del file originale (es. la posizione GPS delle foto).
 */
async function leggiRidotta(file: File, latoMassimo: number): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const scala = Math.min(1, latoMassimo / Math.max(bitmap.width, bitmap.height));
    const tela = document.createElement('canvas');
    tela.width = Math.max(1, Math.round(bitmap.width * scala));
    tela.height = Math.max(1, Math.round(bitmap.height * scala));
    tela.getContext('2d')?.drawImage(bitmap, 0, 0, tela.width, tela.height);
    return tela.toDataURL('image/png');
  } finally {
    bitmap.close();
  }
}

/**
 * Scelta di un'immagine dal dispositivo, letta come data URL e ridotta se grande (resta nel
 * browser, non viene inviata da nessuna parte). Mostra una miniatura e permette di toglierla.
 *
 * Esempio:
 *   <CaricaImmagine etichetta="Immagine per i fori" valore={pattern.immagineDataUrl} onCambia={…} />
 */
export function CaricaImmagine({
  etichetta,
  valore,
  onCambia,
  massimoMb = 4,
  latoMassimoPx = 512,
  formati,
}: CaricaImmagineProps) {
  const t = testi.ui.immagine;
  const id = useId();
  const campo = useRef<HTMLInputElement>(null);
  const [errore, setErrore] = useState('');

  const suFile = (evento: ChangeEvent<HTMLInputElement>) => {
    const file = evento.target.files?.[0];
    evento.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrore(t.formatoNonValido);
      return;
    }
    if (formati && !formati.includes(file.type)) {
      setErrore(t.formatoNonAccettato);
      return;
    }
    if (file.size > massimoMb * 1024 * 1024) {
      setErrore(formatta(t.troppoGrande, { mb: massimoMb }));
      return;
    }
    setErrore('');
    leggiRidotta(file, latoMassimoPx).then(
      (dataUrl) => onCambia(dataUrl, file.name),
      () => setErrore(t.formatoNonValido),
    );
  };

  return (
    <div className="carica-immagine">
      <span className="carica-immagine-etichetta" id={`${id}-etichetta`}>
        {etichetta}
      </span>
      <div className="carica-immagine-riga">
        {valore && <img className="carica-immagine-miniatura" src={valore} alt={t.anteprima} />}
        <input
          ref={campo}
          id={id}
          type="file"
          accept={formati?.join(',') ?? 'image/*'}
          className="solo-lettori"
          aria-labelledby={`${id}-etichetta`}
          onChange={suFile}
        />
        <button type="button" onClick={() => campo.current?.click()}>
          {valore ? t.cambia : t.scegli}
        </button>
        {valore && (
          <button type="button" onClick={() => onCambia(null)}>
            {t.rimuovi}
          </button>
        )}
      </div>
      {errore && (
        <p className="carica-immagine-errore" role="alert">
          {errore}
        </p>
      )}
      <p className="nota">{t.nota}</p>
    </div>
  );
}
