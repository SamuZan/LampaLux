import type { DefinizioneSezione, Punto2 } from '../tipi.ts';

/** Cerchio di raggio 1, campionato in n punti equidistanti (n-gono regolare inscritto). */
export const cerchio: DefinizioneSezione = {
  id: 'cerchio',
  parametri: [],
  punti(n) {
    const punti: Punto2[] = [];
    for (let i = 0; i < n; i++) {
      const angolo = (2 * Math.PI * i) / n;
      punti.push({ x: Math.cos(angolo), y: Math.sin(angolo) });
    }
    return punti;
  },
};
