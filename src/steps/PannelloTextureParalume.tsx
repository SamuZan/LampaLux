import { useCallback } from 'react';
import type { Sviluppo } from '../geometry/livelli.ts';
import { ripetizioniSulGiro } from '../geometry/texture/rilievo.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { modificaLivello } from '../store/azioniLivelli.ts';
import type { LivelloTexture } from '../store/schema.ts';
import { formattaNumero } from '../ui/numeri.ts';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { SceltaTexture } from './SceltaTexture.tsx';
import type { ApplicaTexture } from './textureProgetto.ts';

const t = testi.passoForma.parete.livelli.pannelloTexture;

/** Step 2, regolazioni di un livello texture del rilievo del paralume (compito 13.6). */
export function PannelloTextureParalume({
  livello,
  profonditaMm,
  sviluppo,
  modifica,
}: {
  livello: LivelloTexture;
  /** Profondità del rilievo, comune a tutti i livelli. */
  profonditaMm: number;
  sviluppo: Sviluppo;
  /** false se il livello non si può modificare così. Deve restare la stessa funzione. */
  modifica: (id: string, modifiche: Parameters<typeof modificaLivello>[1]) => boolean;
}) {
  const { id } = livello;
  const applica: ApplicaTexture = useCallback(
    // La profondità consigliata dal catalogo vale per la base: i livelli non la hanno e la ignorano.
    (modifiche) => modifica(id, modifiche),
    [id, modifica],
  );
  // La larghezza non dipende dalle proporzioni del disegno.
  const { ripetizioni, larghezzaMm } = ripetizioniSulGiro(sviluppo.giroMm, livello, 1);

  return (
    <>
      <p className="nota">
        <TestoConTermini testo={t.spiegazione} />
      </p>
      <SceltaTexture
        texture={{ ...livello, profonditaMm }}
        applica={applica}
        misura={
          <p className="nota">
            {formatta(t.misura, {
              larghezza: formattaNumero(larghezzaMm, 1),
              n: ripetizioni,
            })}
          </p>
        }
      />
    </>
  );
}
