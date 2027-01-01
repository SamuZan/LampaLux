import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

/**
 * Le zone sempre scure devono ridefinire i colori di app.css: nella build light-dark() diventa una
 * variabile calcolata dove è scritta, e dal root arriverebbe quella del tema chiaro.
 */
it('ogni zona con color-scheme: dark è nell’elenco dei colori di app.css', () => {
  const css = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.css'))
    .map((f) => readFileSync(join('src', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''));
  const regole = css.flatMap((c) =>
    [...c.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
      selettore: m[1] ?? '',
      corpo: m[2] ?? '',
    })),
  );
  const colori = regole.find((r) => r.corpo.includes('--testo: light-dark('));
  const scure = regole
    .filter((r) => /color-scheme:\s*dark/.test(r.corpo))
    .flatMap((r) => r.selettore.split(','))
    .map((s) => s.trim())
    .filter((s) => !s.startsWith(':root[data-theme'));
  expect(scure.length).toBeGreaterThan(0);
  for (const s of scure) expect(colori?.selettore, s).toContain(s.split(/\s+/).at(-1));
});
