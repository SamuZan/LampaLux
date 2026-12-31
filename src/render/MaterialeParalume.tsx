import type { ThreeElements } from '@react-three/fiber';
import { forwardRef, useLayoutEffect, useMemo } from 'react';
import {
  BufferAttribute,
  type BufferGeometry,
  type MeshStandardMaterial,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { indiceZona, materialiParete } from '../steps/risultatiProgetto.ts';
import type { Progetto } from '../store/schema.ts';
import {
  applicaLuceParete,
  attenuazioni,
  ATTENUAZIONE,
  spessoriVertici,
  type UniformiParete,
} from './luceParete.ts';

/** Scrive nella geometria quanta luce passa in ogni vertice; senza rilievo la parete è uniforme. */
function scriviAttenuazione(
  geometria: BufferGeometry,
  { modalita, spessoreMm, rilievo }: Progetto['paralume']['parete'],
  materiale: Progetto['materiale'],
): void {
  const materiali = materialiParete(materiale);
  const conRilievo = modalita === 'spessore' && rilievo.attivo && rilievo.profonditaMm > 0;
  const principale = typeof materiali === 'string' ? undefined : materiali[0];
  if (!conRilievo || typeof materiali === 'string' || !principale) {
    geometria.deleteAttribute(ATTENUAZIONE);
    return;
  }
  const posizioni = geometria.getAttribute('position').array;
  // Il doppio: dove la parete è inclinata lo spessore lungo il raggio è più grande.
  const spessori = spessoriVertici(posizioni, spessoreMm, 2 * (spessoreMm + rilievo.profonditaMm));
  const uv = geometria.getAttribute('uv').array;
  const valori = attenuazioni(
    spessori,
    spessoreMm,
    (k) => materiali[indiceZona(materiale.zone, uv[k * 2 + 1] ?? 0) + 1] ?? principale,
  );
  geometria.setAttribute(ATTENUAZIONE, new BufferAttribute(valori, 1));
}

type Props = Omit<ThreeElements['meshStandardMaterial'], 'ref'> & {
  geometria: BufferGeometry | null;
  parete: Progetto['paralume']['parete'];
  materiale: Progetto['materiale'];
  /** Quota della lampadina e raggio del paralume, nel sistema della mesh (m). */
  quotaLuce: number;
  raggio: number;
};

/** Plastica del paralume nelle viste veloci: accesa, mostra la luce che attraversa la parete. */
export const MaterialeParalume = forwardRef<MeshStandardMaterial, Props>(function MaterialeParalume(
  { geometria, parete, materiale, quotaLuce, raggio, ...props },
  ref,
) {
  useLayoutEffect(() => {
    if (geometria) scriviAttenuazione(geometria, parete, materiale);
  }, [geometria, parete, materiale]);

  const uniformi = useMemo(
    (): UniformiParete => ({ quotaLuce: { value: 0 }, raggioParete: { value: 1 } }),
    [],
  );
  useLayoutEffect(() => {
    aggiorna(uniformi, quotaLuce, raggio);
  }, [uniformi, quotaLuce, raggio]);
  const prima = useMemo(
    () => (shader: WebGLProgramParametersWithUniforms) => applicaLuceParete(shader, uniformi),
    [uniformi],
  );

  return (
    <meshStandardMaterial
      ref={ref}
      {...props}
      onBeforeCompile={prima}
      customProgramCacheKey={chiaveProgramma}
    />
  );
});

const chiaveProgramma = () => 'luce-parete';

function aggiorna(u: UniformiParete, quotaLuce: number, raggio: number): void {
  u.quotaLuce.value = quotaLuce;
  u.raggioParete.value = raggio;
}
