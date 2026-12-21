import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import type { Vector3 } from 'three';
import { muoviCamera, PASSO_VERTICALE, type ComandoCamera } from './cameraTastiera.ts';

export type EsegueComando = (comando: ComandoCamera) => void;

/** La parte di OrbitControls usata dalle scene. */
export interface Controlli {
  target: Vector3;
  enabled: boolean;
  update: () => void;
  addEventListener: (tipo: 'change', f: () => void) => void;
  removeEventListener: (tipo: 'change', f: () => void) => void;
}

interface CameraDaTastieraProps {
  registra: (esegui: EsegueComando | null) => void;
  /** Angolo massimo dalla verticale, come maxPolarAngle di OrbitControls. */
  polareMax: number;
}

/**
 * Collega la tastiera alla camera: registra una funzione che sposta la camera intorno al punto
 * osservato da OrbitControls e poi aggiorna i controlli.
 */
export function CameraDaTastiera({ registra, polareMax }: CameraDaTastieraProps) {
  const camera = useThree((stato) => stato.camera);
  const controlli = useThree((stato) => stato.controls) as unknown as Controlli | null;
  const invalida = useThree((stato) => stato.invalidate);

  useEffect(() => {
    if (!controlli) return;
    registra((comando) => {
      const bersaglio = controlli.target;
      if (comando === 'alza' || comando === 'abbassa') {
        // Camera e punto osservato salgono o scendono insieme; l'eventuale limite lo applica la scena.
        const passo = camera.position.distanceTo(bersaglio) * PASSO_VERTICALE;
        const dy = comando === 'alza' ? passo : -passo;
        bersaglio.y += dy;
        camera.position.y += dy;
        controlli.update();
        invalida();
        return;
      }
      const offset = camera.position.clone().sub(bersaglio);
      const nuovo = muoviCamera(offset, comando, {
        polareMax,
        distanzaMin: 0.05,
        distanzaMax: 20,
      });
      camera.position.set(bersaglio.x + nuovo.x, bersaglio.y + nuovo.y, bersaglio.z + nuovo.z);
      camera.lookAt(bersaglio);
      controlli.update();
      invalida();
    });
    return () => registra(null);
  }, [camera, controlli, invalida, registra, polareMax]);
  return null;
}
