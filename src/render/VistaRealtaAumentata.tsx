import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Matrix4, Vector3, type BufferGeometry, type Group } from 'three';
import testi from '../i18n/testi.ts';
import { useApp } from '../store/progetto.ts';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { quotaSorgenteMm } from '../geometry/attacco.ts';
import { lampadinaScelta } from './luceLampadina.ts';
import { INTENSITA_PER_RAGGIO2 } from './luceBase.ts';
import { misureLampada } from './misureLampada.ts';
import { ModelloLampada } from './ModelloLampada.tsx';
import { Protezione3D } from './Protezione3D.tsx';
import {
  opzioniSessione,
  quotaOrigineAR,
  realtaAumentataDisponibile,
  scegliAppoggio,
} from './realtaAumentata.ts';
import type { StatoSupporto } from './useSupportoLampada.ts';

/**
 * «Vedi nella tua stanza» (compito 8.6): la lampada a grandezza reale sul pavimento o sul mobile ripreso dalla
 * fotocamera, con WebXR `immersive-ar` e hit-test (Chrome su Android). Il pulsante compare solo se
 * il browser dice di saper aprire la sessione. La ripresa la mostra il browser dietro la tela: la
 * pagina non riceve i pixel della fotocamera (realtaAumentata.ts), quindi non salva né invia nulla.
 */

const t = testi.anteprima.realtaAumentata;
const LUCE_AR = { distanza: 2, ombre: true };

interface ScenaARProps {
  sessione: XRSession;
  geometriaParalume: BufferGeometry | null;
  supporto: StatoSupporto;
  onAppoggiata: () => void;
}

function ScenaAR({ sessione, geometriaParalume, supporto, onAppoggiata }: ScenaARProps) {
  const gl = useThree((s) => s.gl);
  const lampada = useApp((s) => s.progetto.lampada);
  const paralume = useApp((s) => s.progetto.paralume);
  const altezzaStanzaM = useApp((s) => s.progetto.stanza.altezzaM);
  const scelta = useApp((s) => lampadinaScelta(s.progetto.lampadina));
  const misure = misureLampada(lampada, paralume, supporto, quotaSorgenteMm(paralume, scelta));
  const origine = quotaOrigineAR(lampada.tipo, misure, altezzaStanzaM);

  // Le sospensioni si misurano dal pavimento: per loro i punti sui mobili non servono.
  const sulMobile = lampada.tipo !== 'sospensione';
  const sorgentePiani = useRef<XRHitTestSource | null>(null);
  const sorgentePunti = useRef<XRHitTestSource | null>(null);
  const mirino = useRef<Group>(null);
  const gruppo = useRef<Group>(null);
  const puntoMirino = useRef<Vector3 | null>(null);
  const appoggiata = useRef(false);

  useEffect(() => {
    let attiva = true;
    gl.xr.setReferenceSpaceType('local');
    void gl.xr.setSession(sessione);
    void sessione.requestReferenceSpace('viewer').then(async (spazio) => {
      const chiedi = async (tipo: XRHitTestTrackableType, dove: typeof sorgentePiani) => {
        const s = await sessione.requestHitTestSource?.({ space: spazio, entityTypes: [tipo] });
        if (!s) return;
        if (attiva) dove.current = s;
        else s.cancel();
      };
      await chiedi('plane', sorgentePiani);
      // Facoltativi: se il browser non offre i punti, restano i piani.
      if (sulMobile) {
        await chiedi('point', sorgentePunti).catch((e: unknown) =>
          console.warn('Punti per la realtà aumentata non disponibili:', e),
        );
      }
    });
    // Un tocco sullo schermo (evento «select») appoggia la lampada dove punta il mirino.
    const suTocco = () => {
      const punto = puntoMirino.current;
      if (!punto || !gruppo.current) return;
      gruppo.current.position.copy(punto);
      gruppo.current.visible = true;
      if (!appoggiata.current) onAppoggiata();
      appoggiata.current = true;
    };
    sessione.addEventListener('select', suTocco);
    return () => {
      attiva = false;
      sessione.removeEventListener('select', suTocco);
      for (const s of [sorgentePiani, sorgentePunti]) {
        s.current?.cancel();
        s.current = null;
      }
    };
  }, [gl, sessione, onAppoggiata, sulMobile]);

  const matrice = useRef(new Matrix4());
  useFrame((_stato, _delta, frame?: XRFrame) => {
    const spazio = gl.xr.getReferenceSpace();
    const posa = (sorgente: XRHitTestSource | null) =>
      frame && sorgente && spazio
        ? frame.getHitTestResults(sorgente)[0]?.getPose(spazio)?.transform.matrix
        : undefined;
    const risultato = scegliAppoggio(posa(sorgentePiani.current), posa(sorgentePunti.current));
    if (!mirino.current) return;
    if (!risultato) {
      mirino.current.visible = false;
      puntoMirino.current = null;
      return;
    }
    matrice.current.fromArray(risultato);
    mirino.current.visible = true;
    mirino.current.matrix.copy(matrice.current);
    puntoMirino.current = new Vector3().setFromMatrixPosition(matrice.current);
    // Finché non è appoggiata, la lampada segue il mirino.
    if (!appoggiata.current && gruppo.current) {
      gruppo.current.position.copy(puntoMirino.current);
      gruppo.current.visible = true;
    }
  });

  return (
    <>
      {/* La luce vera della stanza non si conosce: una luce diffusa tenue per vedere la forma. */}
      <hemisphereLight args={['#ffffff', '#8a7f72', 0.9]} />
      {/* Mirino: la posa del hit-test ha l'asse Y lungo la normale del pavimento; l'anello nasce
          sul piano XY e si corica. */}
      <group ref={mirino} matrixAutoUpdate={false} visible={false}>
        <mesh rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.07, 0.09, 40]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      </group>
      <group ref={gruppo} visible={false}>
        <group position={[0, origine, 0]}>
          <ModelloLampada
            misure={misure}
            geometriaParalume={geometriaParalume}
            supporto={supporto}
            luce={{ ...LUCE_AR, intensita: INTENSITA_PER_RAGGIO2 * misure.raggio ** 2 }}
            sempreAccesa
          />
        </group>
      </group>
    </>
  );
}

interface VistaRealtaAumentataProps {
  geometriaParalume: BufferGeometry | null;
  supporto: StatoSupporto;
}

/** Pulsante «Vedi nella tua stanza» e, durante la sessione, la tela WebXR con i comandi. */
export function VistaRealtaAumentata({ geometriaParalume, supporto }: VistaRealtaAumentataProps) {
  const [disponibile, setDisponibile] = useState(false);
  const [avvio, setAvvio] = useState(false);
  const [sessione, setSessione] = useState<XRSession | null>(null);
  const [appoggiata, setAppoggiata] = useState(false);
  const [errore, setErrore] = useState(false);
  const sovrapposizione = useRef<HTMLDivElement>(null);
  // Stabile: una funzione nuova a ogni render riavvierebbe la sessione in ScenaAR.
  const segnaAppoggiata = useCallback(() => setAppoggiata(true), []);

  useEffect(() => {
    let attivo = true;
    void realtaAumentataDisponibile(navigator.xr).then((si) => {
      if (attivo) setDisponibile(si);
    });
    return () => {
      attivo = false;
    };
  }, []);

  useEffect(() => {
    if (!sessione) return;
    const fine = () => {
      setSessione(null);
      setAvvio(false);
      setAppoggiata(false);
    };
    sessione.addEventListener('end', fine);
    return () => sessione.removeEventListener('end', fine);
  }, [sessione]);

  if (!disponibile) return null;

  const apri = async () => {
    const xr = navigator.xr;
    if (!xr) return;
    setErrore(false);
    // La sovrapposizione deve esistere ed essere visibile prima di chiedere la sessione.
    flushSync(() => setAvvio(true));
    try {
      const s = await xr.requestSession('immersive-ar', opzioniSessione(sovrapposizione.current));
      setSessione(s);
    } catch (e) {
      console.error('Realtà aumentata non avviata:', e);
      setAvvio(false);
      setErrore(true);
    }
  };

  return (
    <>
      <button type="button" className="anteprima-pianta" onClick={() => void apri()}>
        {t.pulsante}
      </button>
      {errore && (
        <p className="anteprima-motivo" role="alert">
          <TestoConTermini testo={t.errore} />
        </p>
      )}
      {createPortal(
        <div ref={sovrapposizione} className="realta-aumentata" hidden={!avvio}>
          {/* Senza WebGL il messaggio prende il posto della scena; «Esci» resta sotto. */}
          {sessione && (
            <Protezione3D>
              <Canvas
                className="realta-aumentata-tela"
                shadows="percentage"
                gl={{ alpha: true, antialias: true }}
                camera={{ near: 0.01, far: 40 }}
                aria-hidden="true"
              >
                <ScenaAR
                  sessione={sessione}
                  geometriaParalume={geometriaParalume}
                  supporto={supporto}
                  onAppoggiata={segnaAppoggiata}
                />
              </Canvas>
            </Protezione3D>
          )}
          <div className="realta-aumentata-comandi">
            <p role="status">{appoggiata ? t.istruzioneSposta : t.istruzione}</p>
            <p className="realta-aumentata-nota">{t.privacy}</p>
            <button type="button" className="anteprima-pianta" onClick={() => void sessione?.end()}>
              {t.esci}
            </button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
