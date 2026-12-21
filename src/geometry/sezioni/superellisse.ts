import { valore } from '../parametri.ts';
import type { DefinizioneParametro, DefinizioneSezione, Punto2 } from '../tipi.ts';

/** 2 = ellisse; più alto = più squadrata (con i lati che restano curvi). */
const esponente: DefinizioneParametro = {
  chiave: 'esponente',
  predefinito: 4,
  min: 1.5,
  max: 8,
  passo: 0.5,
  unita: 'numero',
};

/** Larghezza nella direzione corta rispetto a quella lunga (1 = forma simmetrica). */
const proporzione: DefinizioneParametro = {
  chiave: 'proporzione',
  predefinito: 1,
  min: 0.4,
  max: 1,
  passo: 0.05,
  unita: 'rapporto',
};

/**
 * Superellisse |x|^m + |y/b|^m = 1, campionata negli angoli 2πi/n con l'equazione polare
 * r(θ) = (|cos θ|^m + |sin θ / b|^m)^(−1/m). È convessa per m ≥ 1, quindi ogni raggio la incontra
 * una sola volta. Il punto più lontano è a distanza 1 (lungo x), come chiede il contratto.
 */
export const superellisse: DefinizioneSezione = {
  id: 'superellisse',
  parametri: [esponente, proporzione],
  punti(n, valori) {
    const m = valore(valori, esponente);
    const b = valore(valori, proporzione);
    const punti: Punto2[] = [];
    for (let i = 0; i < n; i++) {
      const angolo = (2 * Math.PI * i) / n;
      const c = Math.cos(angolo);
      const s = Math.sin(angolo);
      const r = (Math.abs(c) ** m + Math.abs(s / b) ** m) ** (-1 / m);
      punti.push({ x: r * c, y: r * s });
    }
    // Con b ≤ 1 il massimo è r(0) = 1; la normalizzazione protegge da arrotondamenti.
    const massimo = Math.max(...punti.map((p) => Math.hypot(p.x, p.y)));
    return punti.map((p) => ({ x: p.x / massimo, y: p.y / massimo }));
  },
};
