import type { Griglia } from './superficie.ts';
import type { MeshIndicizzata } from './tipi.ts';

/**
 * Chiude la parete in un solido: superficie esterna, superficie interna e i due bordi (anelli
 * piatti in basso e in alto). Il risultato è un «tubo» chiuso, cioè una mesh manifold di genus 1.
 * Triangoli in senso antiorario visti da fuori (normali verso l'esterno del materiale).
 */
export function chiudiParete(esterna: Griglia, interna: Griglia): MeshIndicizzata {
  const { anelli, segmenti } = esterna;
  const perGriglia = anelli * segmenti;
  const posizioni = new Float32Array(perGriglia * 2 * 3);
  [...esterna.punti, ...interna.punti].forEach((p, k) => {
    posizioni[k * 3] = p.x;
    posizioni[k * 3 + 1] = p.y;
    posizioni[k * 3 + 2] = p.z;
  });

  const est = (i: number, j: number) => i * segmenti + (j % segmenti);
  const int = (i: number, j: number) => perGriglia + i * segmenti + (j % segmenti);
  const triangoli: number[] = [];
  const quad = (a: number, b: number, c: number, d: number) => triangoli.push(a, b, c, a, c, d);

  for (let j = 0; j < segmenti; j++) {
    for (let i = 0; i < anelli - 1; i++) {
      // Esterno: normale verso fuori.
      quad(est(i, j), est(i, j + 1), est(i + 1, j + 1), est(i + 1, j));
      // Interno: normale verso l'asse (ordine opposto).
      quad(int(i, j), int(i + 1, j), int(i + 1, j + 1), int(i, j + 1));
    }
    // Bordo in basso: normale verso il basso.
    quad(est(0, j), int(0, j), int(0, j + 1), est(0, j + 1));
    // Bordo in alto: normale verso l'alto.
    const alto = anelli - 1;
    quad(est(alto, j), est(alto, j + 1), int(alto, j + 1), int(alto, j));
  }
  return { posizioni, indici: Uint32Array.from(triangoli) };
}

/**
 * Solido pieno per la modalità vase mode: superficie esterna chiusa da un fondo e da un coperchio
 * piatti. Lo slicer ricava da solo la parete (una linea) stampando a spirale; per un paralume
 * aperto si impostano 0 strati di fondo. I tappi sono «ventagli» dal centro dell'anello sull'asse:
 * vanno bene perché ogni anello gira intorno all'asse (il punto j è all'angolo 2πj/n).
 */
export function chiudiPieno(esterna: Griglia): MeshIndicizzata {
  const { anelli, segmenti, punti } = esterna;
  const perGriglia = anelli * segmenti;
  const posizioni = new Float32Array((perGriglia + 2) * 3);
  punti.forEach((p, k) => posizioni.set([p.x, p.y, p.z], k * 3));
  const centroBasso = perGriglia;
  const centroAlto = perGriglia + 1;
  posizioni.set([0, 0, punti[0]?.z ?? 0], centroBasso * 3);
  posizioni.set([0, 0, punti[perGriglia - 1]?.z ?? 0], centroAlto * 3);

  const est = (i: number, j: number) => i * segmenti + (j % segmenti);
  const triangoli: number[] = [];
  const alto = anelli - 1;
  for (let j = 0; j < segmenti; j++) {
    for (let i = 0; i < alto; i++) {
      triangoli.push(est(i, j), est(i, j + 1), est(i + 1, j + 1));
      triangoli.push(est(i, j), est(i + 1, j + 1), est(i + 1, j));
    }
    triangoli.push(centroBasso, est(0, j + 1), est(0, j));
    triangoli.push(centroAlto, est(alto, j), est(alto, j + 1));
  }
  return { posizioni, indici: Uint32Array.from(triangoli) };
}

export interface VerificaVarieta {
  /** Ogni spigolo è condiviso da esattamente due triangoli, con verso opposto. */
  manifold: boolean;
  spigoliProblematici: number;
  /** Caratteristica di Eulero V − E + F. */
  eulero: number;
  /** Genus di una mesh connessa e chiusa: (2 − χ) / 2. */
  genus: number;
}

/**
 * Controllo topologico indipendente da manifold-3d: una mesh chiusa e orientata ha ogni spigolo
 * percorso una volta in un verso e una volta nel verso opposto.
 */
export function verificaVarieta(mesh: MeshIndicizzata): VerificaVarieta {
  const { indici } = mesh;
  const numVertici = mesh.posizioni.length / 3;
  const chiave = (a: number, b: number) => a * numVertici + b;
  const spigoli = new Map<number, number>();
  for (let t = 0; t < indici.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = indici[t + k] ?? 0;
      const b = indici[t + ((k + 1) % 3)] ?? 0;
      spigoli.set(chiave(a, b), (spigoli.get(chiave(a, b)) ?? 0) + 1);
    }
  }
  let problematici = 0;
  for (const [k, conteggio] of spigoli) {
    const a = Math.floor(k / numVertici);
    const b = k % numVertici;
    if (conteggio !== 1 || spigoli.get(chiave(b, a)) !== 1) problematici++;
  }
  const usati = new Set(indici).size;
  const facce = indici.length / 3;
  const eulero = usati - spigoli.size / 2 + facce;
  return {
    manifold: problematici === 0,
    spigoliProblematici: problematici,
    eulero,
    genus: (2 - eulero) / 2,
  };
}

/** Volume con il teorema della divergenza (somma dei tetraedri con l'origine), in mm³. */
export function volumeMesh(mesh: MeshIndicizzata): number {
  const { posizioni: p, indici } = mesh;
  let somma = 0;
  for (let t = 0; t < indici.length; t += 3) {
    const a = (indici[t] ?? 0) * 3;
    const b = (indici[t + 1] ?? 0) * 3;
    const c = (indici[t + 2] ?? 0) * 3;
    const [ax, ay, az] = [p[a] ?? 0, p[a + 1] ?? 0, p[a + 2] ?? 0];
    const [bx, by, bz] = [p[b] ?? 0, p[b + 1] ?? 0, p[b + 2] ?? 0];
    const [cx, cy, cz] = [p[c] ?? 0, p[c + 1] ?? 0, p[c + 2] ?? 0];
    somma += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return somma / 6;
}
