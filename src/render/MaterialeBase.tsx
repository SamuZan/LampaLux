import type { ThreeElements } from '@react-three/fiber';
import { forwardRef, useLayoutEffect, useMemo } from 'react';
import type { MeshStandardMaterial, WebGLProgramParametersWithUniforms } from 'three';
import { applicaLuceBase, type UniformiBase } from './luceBase.ts';

type Props = Omit<ThreeElements['meshStandardMaterial'], 'ref'> & {
  /** Raggio, altezza e quota del fondo del paralume nel sistema del pezzo (m). */
  raggio: number;
  altezza: number;
  fondo: number;
};

/**
 * Base, zoccolo e stelo nelle viste della sola lampada: `emissive` è la luce della parete accesa,
 * che il pezzo riceve secondo la distanza (luceBase.ts). Nella stanza c'è MaterialeGobo.
 */
export const MaterialeBase = forwardRef<MeshStandardMaterial, Props>(function MaterialeBase(
  { raggio, altezza, fondo, ...props },
  ref,
) {
  const uniformi = useMemo(
    (): UniformiBase => ({
      raggioParalume: { value: 1 },
      altezzaParalume: { value: 1 },
      fondoParalume: { value: 0 },
    }),
    [],
  );
  useLayoutEffect(() => {
    aggiorna(uniformi, raggio, altezza, fondo);
  }, [uniformi, raggio, altezza, fondo]);
  const prima = useMemo(
    () => (shader: WebGLProgramParametersWithUniforms) => applicaLuceBase(shader, uniformi),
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

const chiaveProgramma = () => 'luce-base';

function aggiorna(u: UniformiBase, raggio: number, altezza: number, fondo: number): void {
  u.raggioParalume.value = raggio;
  u.altezzaParalume.value = altezza;
  u.fondoParalume.value = fondo;
}
