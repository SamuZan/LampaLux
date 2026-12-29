import testi from '../../i18n/testi.ts';
import { MODELLI_BASE, type ModelloBase } from '../../store/basiPronte.ts';
import { basePersonalizzataPredefinita } from '../../store/schema.ts';
import { SceltaOpzioni } from '../../ui/SceltaOpzioni.tsx';
import { MiniaturaBase } from './DisegniBase.tsx';

const t = testi.passoTipo.base;

export type IdModello = ModelloBase['id'] | 'classica';

const { pianta, fianco } = basePersonalizzataPredefinita();

/** Griglia delle basi pronte; `classica` è quella con il fianco dritto, senza disegno. */
export function SceltaModello({
  valore,
  classica,
  onCambia,
}: {
  /** null = il disegno non è un modello pronto. */
  valore: IdModello | null;
  /** Testi della Classica per questo tipo di lampada; null = non si propone. */
  classica: { nome: string; descrizione: string } | null;
  onCambia: (id: IdModello) => void;
}) {
  return (
    <div className="base-modelli">
      <SceltaOpzioni<IdModello | ''>
        legenda={t.legendaModelli}
        valore={valore ?? ''}
        onCambia={(id) => id && onCambia(id)}
        opzioni={[
          ...(classica
            ? [
                {
                  valore: 'classica' as const,
                  etichetta: classica.nome,
                  descrizione: classica.descrizione,
                  illustrazione: <MiniaturaBase pianta={pianta} fianco={fianco} altezza={0.22} />,
                },
              ]
            : []),
          ...MODELLI_BASE.map(({ id, personalizzata, misure }) => ({
            valore: id,
            etichetta: t.modelli[id].nome,
            descrizione: t.modelli[id].descrizione,
            illustrazione: (
              <MiniaturaBase
                pianta={personalizzata.pianta}
                fianco={personalizzata.fianco}
                altezza={(2 * misure.tavolo.altezzaMm) / misure.tavolo.diametroMm}
              />
            ),
          })),
        ]}
      />
    </div>
  );
}
