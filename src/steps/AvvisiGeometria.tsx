import { profiloStampa } from '../data/stampante.ts';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { dovePuntiIsole } from '../store/azioniProgetto.ts';
import { useEsitoGeometria, type EsitoParte } from '../store/esitoGeometria.ts';
import type { CodiceAvviso } from '../geometry/tipi.ts';
import { useApp } from '../store/progetto.ts';
import { formattaNumero } from '../ui/numeri.ts';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Warning } from '../ui/Warning.tsx';

const AVVISI = testi.geometria.avvisi as Record<string, string | undefined>;
const ERRORI = testi.geometria.errori as Record<string, string | undefined>;

interface AvvisiGeometriaProps {
  /** Di quali parti mostrare gli avvisi: il paralume (step 2), il supporto (step 1). */
  parti: readonly ('paralume' | 'supporto')[];
  /** Avvisi che lo step spiega già a modo suo e che qui non si ripetono. */
  nascondi?: readonly CodiceAvviso[];
  /** Solo questi avvisi, senza errori né isole (per una sezione dello step, es. l'attacco). */
  solo?: readonly CodiceAvviso[];
}

/**
 * Avvisi ed errori dell'ultima geometria calcolata per l'anteprima: rosso se la forma non si può
 * generare, giallo per i controlli di stampabilità e le scelte non applicate.
 */
export function AvvisiGeometria({ parti, nascondi = [], solo }: AvvisiGeometriaProps) {
  const esiti = useEsitoGeometria();
  // Le misure del piatto negli avvisi sono quelle della stampante scelta.
  const { volumeMm } = profiloStampa(useApp((s) => s.progetto.export.stampante));
  const elenco: EsitoParte[] = parti.map((p) => esiti[p]);
  const errori = solo ? [] : elenco.flatMap((e) => (e.errore ? [e.errore] : []));
  const avvisi = [...new Set(elenco.flatMap((e) => e.avvisi))].filter(
    (codice) =>
      codice !== 'isole_sospese' && !nascondi.includes(codice) && (!solo || solo.includes(codice)),
  );
  // Isole sospese: dal worker dei controlli (src/app/useControlloIsole.ts), solo se la forma
  // attuale si genera. Rosso, perché bloccano l'export dell'STL.
  const isole =
    !solo && parti.includes('paralume') && !esiti.paralume.errore && (esiti.isole?.numero ?? 0) > 0
      ? esiti.isole
      : null;
  if (errori.length === 0 && avvisi.length === 0 && !isole) return null;

  return (
    <section className="avvisi-geometria" aria-label={testi.passoForma.avvisi}>
      {errori.map((codice) => (
        <Warning key={codice} livello="problema" titolo={testi.passoForma.calcolo}>
          <TestoConTermini testo={ERRORI[codice] ?? codice} />
        </Warning>
      ))}
      {isole && (
        <Warning livello="problema" titolo={testi.passoForma.nonStampabile}>
          <TestoConTermini
            testo={formatta(testi.geometria.avvisi.isole_sospese, {
              dove: dovePuntiIsole(isole.numero),
              quota: formattaNumero(isole.primaQuotaMm ?? 0, 0),
            })}
          />
        </Warning>
      )}
      {avvisi.map((codice) => (
        <Warning key={codice} livello="attenzione">
          <TestoConTermini testo={formatta(AVVISI[codice] ?? codice, volumeMm)} />
        </Warning>
      ))}
    </section>
  );
}
