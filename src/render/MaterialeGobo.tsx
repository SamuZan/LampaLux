import type { ThreeElements } from '@react-three/fiber';
import { useContext, useMemo } from 'react';
import type { WebGLProgramParametersWithUniforms } from 'three';
import { applicaGobo, GoboContesto } from './goboParalume.ts';
import { applicaSole, SoleContesto } from './luceSole.ts';

/**
 * MeshStandardMaterial che, dentro la stanza, riceve la luce della lampada attraverso il gobo del
 * paralume (GoboContesto, compito 5.3a) e la luce del sole attraverso finestre e porte, con
 * l'ombra del paralume (SoleContesto, compito 6.1a). Fuori dalla stanza è un MeshStandardMaterial
 * normale.
 */
export function MaterialeGobo(props: ThreeElements['meshStandardMaterial']) {
  const gobo = useContext(GoboContesto);
  const sole = useContext(SoleContesto);
  const prima = useMemo(
    () =>
      gobo || sole
        ? (shader: WebGLProgramParametersWithUniforms) => {
            if (gobo) applicaGobo(shader, gobo);
            if (sole) applicaSole(shader, sole);
          }
        : null,
    [gobo, sole],
  );
  // three.js riconosce i programmi dal testo di onBeforeCompile, uguale nei due casi: la chiave
  // dice quali iniezioni ci sono.
  const chiave = `gobo:${gobo ? 1 : 0};sole:${sole ? 1 : 0}`;
  // Senza iniezioni non si passa onBeforeCompile: three.js lo chiama sempre, non può essere undefined.
  return prima ? (
    <meshStandardMaterial {...props} onBeforeCompile={prima} customProgramCacheKey={() => chiave} />
  ) : (
    <meshStandardMaterial {...props} />
  );
}
