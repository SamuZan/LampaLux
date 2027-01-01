// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { passoRicordato, ricordaPasso } from '../src/store/passoRicordato.ts';
import { useApp } from '../src/store/progetto.ts';

/** Ricaricando la pagina si torna al passo in cui si era, solo per lo stesso progetto. */
describe('passo ricordato', () => {
  let smetti = () => {};
  afterEach(() => {
    smetti();
    window.sessionStorage.clear();
  });

  it('ricorda il passo del progetto aperto e non quello di un altro', () => {
    smetti = ricordaPasso();
    const { id } = useApp.getState().progetto.meta;
    useApp.getState().vaiAStep(5);
    expect(passoRicordato(id)).toBe(5);
    expect(passoRicordato('un-altro')).toBe(0);
    // Un progetto nuovo riparte dal primo passo.
    useApp.getState().nuovoProgetto();
    expect(passoRicordato(useApp.getState().progetto.meta.id)).toBe(0);
    expect(passoRicordato(id)).toBe(0);
  });

  it('valori rovinati o fuori dai limiti: si parte dal primo passo', () => {
    for (const v of ['rotto', '["a",99]', '["a",-1]', '["a","3"]', 'null', '{}']) {
      window.sessionStorage.setItem('lampalux-passo', v);
      expect(passoRicordato('a'), v).toBe(0);
    }
  });
});
