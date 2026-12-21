import { misureDiffusore } from '../geometry/diffusore.ts';
import type { MeshIndicizzata } from '../geometry/tipi.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { descriviFilamento } from '../steps/zoneColore.ts';
import type { Progetto } from '../store/schema.ts';
import type { RigaGuida, SezioneGuida } from './3mf/guida.ts';

/**
 * Diffusore nell'export (compito 9.2c): sezioni «Stampa del diffusore» e «Montaggio del
 * diffusore» della guida (istruzioni.txt del 3MF, pezzi.txt dello zip STL, step 7) e il solido
 * pieno per la vase mode del 3MF.
 */

const t = testi.esportazioneDiffusore;
const riga = (testo: string, rientro: 0 | 1 = 0): RigaGuida => ({ testo, rientro });

type ProgettoDiffusore = Pick<Progetto, 'materiale' | 'paralume'>;

/** Filamento del diffusore: il suo o, se non è scelto, quello del paralume (null = nessuno). */
export function filamentoDiffusore(progetto: ProgettoDiffusore): string | null {
  return progetto.paralume.diffusore.filamentoId ?? progetto.materiale.filamentId;
}

/**
 * Sezioni della guida. `stampato` = la parte `diffusore` c'è davvero tra i pezzi (guida possibile):
 * senza, niente sezioni (l'avviso `diffusore_senza_guida` lo spiega già nello step 2).
 */
export function guidaDiffusore(progetto: ProgettoDiffusore, stampato: boolean): SezioneGuida[] {
  const d = progetto.paralume.diffusore;
  if (!d.attivo || !stampato) return [];
  const m = misureDiffusore(d);

  const id = filamentoDiffusore(progetto);
  const descrizione = id ? descriviFilamento(id, progetto.materiale) : null;
  const stampa: RigaGuida[] = [
    riga(
      descrizione
        ? formatta(t.filamento, {
            nome: descrizione.nome + (d.filamentoId === null ? t.comeParalume : ''),
          })
        : t.filamentoNonScelto,
    ),
    riga(m.vaseMode ? t.vaseMode : m.chiusura === 'disco' ? t.discoSulPiatto : t.bordoSulPiatto),
  ];

  const baionetta = m.incastro === 'baionetta';
  const montaggio: RigaGuida[] = [
    riga(`1. ${t.passi.lampadina}`),
    riga(`2. ${t.passi.infila}`),
    riga(`3. ${baionetta ? t.passi.baionetta : m.dentino ? t.passi.scatto : t.passi.pressione}`),
    riga(baionetta ? t.passi.togliBaionetta : t.passi.togliPressione, 1),
  ];
  return [
    { titolo: t.sezioneStampa, righe: stampa },
    { titolo: t.sezioneMontaggio, righe: montaggio },
  ];
}

/** Il diffusore si stampa in vase mode (aperto, a pressione, senza dentino). */
export function diffusoreInVase(progetto: ProgettoDiffusore): boolean {
  const d = progetto.paralume.diffusore;
  return d.attivo && misureDiffusore(d).vaseMode;
}

/**
 * Cilindro pieno con lo stesso raggio esterno e la stessa altezza della mesh del diffusore: in
 * vase mode lo slicer stampa solo il contorno esterno, senza fondo né coperchio (come il paralume
 * in vase mode, che è un solido pieno). Il tubo cavo, con il foro interno, la spirale potrebbe non
 * accettarlo. Chiuso e con le normali verso l'esterno.
 */
export function cilindroPienoDa(mesh: MeshIndicizzata, segmenti = 128): MeshIndicizzata {
  const p = mesh.posizioni;
  let raggio = 0;
  let zMin = Infinity;
  let zMax = -Infinity;
  for (let k = 0; k < p.length; k += 3) {
    const x = p[k] ?? 0;
    const y = p[k + 1] ?? 0;
    const z = p[k + 2] ?? 0;
    raggio = Math.max(raggio, Math.hypot(x, y));
    zMin = Math.min(zMin, z);
    zMax = Math.max(zMax, z);
  }
  const n = segmenti;
  const posizioni = new Float32Array((2 * n + 2) * 3);
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n;
    const x = raggio * Math.cos(a);
    const y = raggio * Math.sin(a);
    posizioni.set([x, y, zMin], i * 3);
    posizioni.set([x, y, zMax], (n + i) * 3);
  }
  const cb = 2 * n;
  const ct = 2 * n + 1;
  posizioni.set([0, 0, zMin], cb * 3);
  posizioni.set([0, 0, zMax], ct * 3);
  const indici = new Uint32Array(n * 12);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    // Fianco (antiorario visto da fuori), coperchio verso +z, fondo verso −z.
    indici.set([i, j, n + j, i, n + j, n + i, ct, n + i, n + j, cb, j, i], i * 12);
  }
  return { posizioni, indici };
}
