import { useEffect, type RefObject } from 'react';

/**
 * Comportamento atteso di un menu a tendina basato su <details>: Esc lo chiude e riporta il focus
 * sul pulsante (<summary>), un clic o tocco fuori lo chiude. Il <details> da solo non lo fa.
 *
 * Esempio:
 *   const menu = useRef<HTMLDetailsElement>(null);
 *   useMenuATendina(menu);
 *   <details ref={menu}><summary>Progetto</summary>…</details>
 */
export function useMenuATendina(menu: RefObject<HTMLDetailsElement | null>): void {
  useEffect(() => {
    const suTasto = (evento: KeyboardEvent) => {
      const elemento = menu.current;
      if (evento.key !== 'Escape' || !elemento?.open) return;
      elemento.open = false;
      elemento.querySelector('summary')?.focus();
    };
    const suTocco = (evento: PointerEvent) => {
      const elemento = menu.current;
      if (elemento?.open && !elemento.contains(evento.target as Node)) elemento.open = false;
    };
    document.addEventListener('keydown', suTasto);
    document.addEventListener('pointerdown', suTocco);
    return () => {
      document.removeEventListener('keydown', suTasto);
      document.removeEventListener('pointerdown', suTocco);
    };
  }, [menu]);
}
