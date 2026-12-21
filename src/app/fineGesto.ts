/**
 * Lavoro da fare alla fine del gesto (compito 8.5b): dopo `attesaMs` di quiete e, se in quel
 * momento un dito o il mouse è ancora premuto (trascinamento di uno slider, del rettangolo sulla
 * parete…), al suo rilascio. Così un calcolo lento non parte durante il trascinamento né a ogni
 * pressione di una freccia tenuta giù.
 */

let premuto = false;
let installato = false;
const inAttesa = new Set<() => void>();

function installa(): void {
  if (installato || typeof window === 'undefined') return;
  installato = true;
  window.addEventListener('pointerdown', () => (premuto = true), true);
  const rilascia = () => {
    premuto = false;
    const azioni = [...inAttesa];
    inAttesa.clear();
    azioni.forEach((a) => a());
  };
  window.addEventListener('pointerup', rilascia, true);
  window.addEventListener('pointercancel', rilascia, true);
}

/** Pianifica `azione`; la funzione restituita la annulla. */
export function dopoIlGesto(azione: () => void, attesaMs = 400): () => void {
  installa();
  const timer = setTimeout(() => {
    if (premuto) inAttesa.add(azione);
    else azione();
  }, attesaMs);
  return () => {
    clearTimeout(timer);
    inAttesa.delete(azione);
  };
}
