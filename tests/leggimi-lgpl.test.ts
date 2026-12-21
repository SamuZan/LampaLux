// Nota LGPL del pacchetto per Windows (desktop/licenze/LEGGIMI-LGPL.txt, eccezione LGPL di
// Chromium decisa dall'utente il 2026-12-21): deve nominare le versioni di Electron e Chromium
// davvero incluse, perché dice dove trovare i sorgenti delle parti LGPL (FFmpeg, WebKit/Blink).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import crediti from '../src/data/generated/licenses.json';

const nota = readFileSync('desktop/licenze/LEGGIMI-LGPL.txt', 'utf8');
const versione = (prefisso: string) =>
  crediti.pacchetti.find((p) => p.id.startsWith(prefisso))?.versione;

describe('nota LGPL del pacchetto per Windows', () => {
  it('nomina le versioni di Electron e Chromium dei Crediti', () => {
    const electron = versione('electron@');
    const chromium = versione('chromium@');
    expect(electron).toBeTruthy();
    expect(chromium).toBeTruthy();
    expect(nota).toContain(`Electron ${electron}`);
    expect(nota).toContain(`Chromium ${chromium}`);
    expect(nota).toContain(`electron/tree/v${electron}`);
    expect(nota).toContain(`refs/tags/${chromium}`);
  });

  it('dice quali parti sono LGPL e dove sta il testo della licenza', () => {
    for (const testo of ['ffmpeg.dll', 'LGPL v2.1+', 'WebKit', 'LICENSES.chromium.html']) {
      expect(nota).toContain(testo);
    }
    expect(nota).toMatch(/revisione\s+[0-9a-f]{40}/);
  });
});
