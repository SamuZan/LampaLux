import { useEffect, useMemo } from 'react';
import { LatheGeometry, Vector2 } from 'three';
import type { Lampadina } from '../data/schemaLampadina.ts';
import { profiloLampadina, type Punto2 } from './profiloLampadina.ts';

const MM = 0.001;

const tornio = (punti: readonly Punto2[]) =>
  new LatheGeometry(
    punti.map(([r, y]) => new Vector2(r * MM, y * MM)),
    32,
  );

interface ModelloLampadinaProps {
  lampadina: Lampadina;
  /** Dove sta la luce (m): centro della lampadina o faccia del kit LED piatto. */
  centro: number;
  /** Vetro (o faccia del disco) verso il basso. */
  capovolta: boolean;
  /** Tinta del vetro quando è accesa, o null se è spenta. */
  coloreLuce: string | null;
}

/**
 * Modello indicativo della lampadina dentro il paralume (forma e ingombro, non realistico). È un
 * oggetto solido come gli altri: si vede solo guardando dentro la lampada (bocca o fori), mai
 * disegnato sopra il paralume.
 */
export function ModelloLampadina({
  lampadina,
  centro,
  capovolta,
  coloreLuce,
}: ModelloLampadinaProps) {
  const profilo = useMemo(() => profiloLampadina(lampadina), [lampadina]);
  const geometrie = useMemo(
    () => (profilo ? { attacco: tornio(profilo.attacco), vetro: tornio(profilo.vetro) } : null),
    [profilo],
  );
  useEffect(
    () => () => {
      geometrie?.attacco.dispose();
      geometrie?.vetro.dispose();
    },
    [geometrie],
  );
  if (!profilo || !geometrie) return null;

  return (
    <group position={[0, centro, 0]} rotation={[capovolta ? Math.PI : 0, 0, 0]}>
      <group position={[0, -profilo.luce * MM, 0]}>
        <mesh geometry={geometrie.attacco}>
          <meshStandardMaterial color="#b8b2a8" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh geometry={geometrie.vetro} userData={{ realistica: 'lampadina' }}>
          <meshStandardMaterial
            color="#f2f0ea"
            emissive={coloreLuce ?? '#000000'}
            emissiveIntensity={coloreLuce ? 0.9 : 0}
            roughness={0.3}
          />
        </mesh>
      </group>
    </group>
  );
}
