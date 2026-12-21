import { useEffect, useMemo, useRef, useState } from 'react';
import { decodificaImmagine } from '../geometry/decodificaImmagine.ts';
import {
  confrontaOmbra,
  contrastoAtteso,
  contrastoBasso,
  LIMITI_LARGHEZZA_M,
  ombraSimulata,
  PARAMETRI_OMBRA,
  trasmissioneParete,
  type AvvisoOmbra,
  type ParametriOmbra,
} from '../geometry/ombraInversa.ts';
import { immagine as patternImmagine } from '../geometry/pattern/immagine.ts';
import type { MappaGrigi } from '../geometry/tipi.ts';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { quotaLumenPerBanda } from '../physics/colore.ts';
import { lampadinaScelta } from '../render/luceLampadina.ts';
import { raggioIngombroLampada, sistemaParete } from '../render/stanza.ts';
import { useMappaParalume } from '../render/useMappaParalume.ts';
import { spostaLampada } from '../store/azioniStanza.ts';
import { useEsitoGeometria } from '../store/esitoGeometria.ts';
import { useOmbra } from '../store/ombra.ts';
import { useApp } from '../store/progetto.ts';
import { PARETI } from '../store/schema.ts';
import { CaricaImmagine } from '../ui/CaricaImmagine.tsx';
import { Interruttore } from '../ui/Interruttore.tsx';
import { formattaNumero } from '../ui/numeri.ts';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { SceltaOpzioni } from '../ui/SceltaOpzioni.tsx';
import { Slider } from '../ui/Slider.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Warning, type LivelloAvviso } from '../ui/Warning.tsx';
import {
  lampadaSuParete,
  limitiDistanza,
  limitaOmbra,
  ombraSuParete,
  passoForiMm,
  posizioneADistanza,
  rettangoloOmbra,
  scenaOmbra,
  valutaDistanza,
  vistaNotturnaParete,
} from './ombraProgetto.ts';
import { materialiParete } from './risultatiProgetto.ts';
import { SliderParametri, SliderParametro } from './SliderParametro.tsx';
import { VistaParete } from './VistaParete.tsx';
import './PannelloOmbra.css';

/** Larghezza (px) della parete simulata e lato del confronto con l'immagine. */
const LARGHEZZA_VISTA_PX = 240;
const LATO_SIMULATA = 64;

const COLORE_FORO = [255, 226, 160] as const;
const COLORE_PARETE = [58, 63, 75] as const;
const COLORE_PONTE = [229, 72, 77] as const;
const COLORE_LUCE = [255, 236, 200] as const;

/** Parametri del retino del pattern «immagine» mostrati con l'ombra (le ripetizioni restano 1). */
const PARAMETRI_RETINO = patternImmagine.parametri.filter((d) => d.chiave !== 'ripetizioni');

const LIVELLI: Record<AvvisoOmbra, LivelloAvviso> = {
  ombra_immagine_mancante: 'attenzione',
  ombra_margini: 'problema',
  ombra_fuori_parete: 'problema',
  ombra_nessun_foro: 'attenzione',
  ombra_penombra: 'attenzione',
  ombra_lampadina_sconosciuta: 'attenzione',
  ombra_ponti: 'attenzione',
  ombra_isole: 'problema',
  ombra_oltre_bordo: 'attenzione',
};

interface TelaProps {
  mappa: MappaGrigi;
  colore: (valore: number, indice: number) => readonly [number, number, number];
  etichetta: string;
  /** Riquadro da segnare sopra (frazioni 0–1 della tela). */
  riquadro?: { x: number; y: number; larghezza: number; altezza: number };
}

/** Una MappaGrigi disegnata su un canvas, pixel per pixel. */
function Tela({ mappa, colore, etichetta, riquadro }: TelaProps) {
  const tela = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = tela.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    c.width = mappa.larghezza;
    c.height = mappa.altezza;
    const pixel = ctx.createImageData(mappa.larghezza, mappa.altezza);
    for (let k = 0; k < mappa.valori.length; k++) {
      const [r, g, b] = colore(mappa.valori[k] ?? 0, k);
      pixel.data.set([r, g, b, 255], k * 4);
    }
    ctx.putImageData(pixel, 0, 0);
    if (riquadro) {
      ctx.strokeStyle = 'rgba(120, 190, 255, 0.9)';
      ctx.lineWidth = Math.max(1, mappa.larghezza / 160);
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(
        riquadro.x * mappa.larghezza,
        riquadro.y * mappa.altezza,
        riquadro.larghezza * mappa.larghezza,
        riquadro.altezza * mappa.altezza,
      );
    }
  }, [mappa, colore, riquadro]);
  return <canvas ref={tela} className="ombra-tela" role="img" aria-label={etichetta} />;
}

const coloreLuce = (v: number) =>
  [COLORE_LUCE[0] * v, COLORE_LUCE[1] * v, COLORE_LUCE[2] * v] as const;

/** L'immagine bersaglio come MappaGrigi (la stessa lettura del worker), o null. */
function useBersaglio(dataUrl: string | null): MappaGrigi | null {
  const [mappa, setMappa] = useState<{ url: string; mappa: MappaGrigi } | null>(null);
  useEffect(() => {
    if (!dataUrl) return;
    let valido = true;
    decodificaImmagine(dataUrl).then(
      (m) => valido && setMappa({ url: dataUrl, mappa: m }),
      () => valido && setMappa(null),
    );
    return () => {
      valido = false;
    };
  }, [dataUrl]);
  return mappa && mappa.url === dataUrl ? mappa.mappa : null;
}

export interface PannelloOmbraProps {
  ombra: ParametriOmbra;
}

/**
 * «Ricrea un'ombra» nello step 2 (compito 8.5b): immagine, parete e posto dell'immagine, soglia e
 * costole, anteprima affiancata (immagine, fori sul paralume sviluppato, ombra simulata sulla
 * parete di notte con la somiglianza) e avvisi. La maschera la calcola src/app/useRicalcoloOmbra.ts
 * alla fine del gesto.
 */
export function PannelloOmbra({ ombra }: PannelloOmbraProps) {
  const t = testi.passoForma.fori.ombra;
  const paralume = useApp((s) => s.progetto.paralume);
  const stanza = useApp((s) => s.progetto.stanza);
  const lampada = useApp((s) => s.progetto.lampada);
  const statoLampadina = useApp((s) => s.progetto.lampadina);
  const materiale = useApp((s) => s.progetto.materiale);
  const aggiorna = useApp((s) => s.aggiornaSezione);
  const quota = useEsitoGeometria((s) => s.datiSupporto?.quotaParalumeMm ?? null);
  const { stato, risultato } = useOmbra();
  const mappa = useMappaParalume();
  const bersaglio = useBersaglio(ombra.immagineDataUrl);

  const scena = useMemo(
    () => scenaOmbra({ stanza, lampada, paralume }, quota, lampadinaScelta(statoLampadina)),
    [stanza, lampada, paralume, quota, statoLampadina],
  );
  const pattern = paralume.pattern;
  const cambiaOmbra = (modifiche: Partial<ParametriOmbra>) =>
    aggiorna('paralume', { pattern: { ...pattern, ombra: { ...ombra, ...modifiche } } });

  const aspetto = bersaglio ? bersaglio.altezza / bersaglio.larghezza : 1;
  const sistema = sistemaParete(ombra.parete, stanza.larghezzaM, stanza.profonditaM);
  const lampadaParete = lampadaSuParete(scena, ombra.parete);
  const raggioIngombro = raggioIngombroLampada(lampada, paralume);
  const limiti = limitiDistanza(stanza, ombra.parete, raggioIngombro);
  const rettangolo = rettangoloOmbra(ombra, aspetto);
  const nomeParete = t.parete.pareti[ombra.parete].toLowerCase();

  // Luce: quote dei lumen per banda della lampadina filtrata, se la cubemap c'è.
  const quote = useMemo(() => (mappa.ok ? quotaLumenPerBanda(mappa.spettro) : null), [mappa]);
  const simulata = useMemo(
    () =>
      mappa.ok && bersaglio
        ? ombraSimulata(
            mappa.mappa,
            scena,
            ombra,
            LATO_SIMULATA,
            Math.max(1, Math.round(LATO_SIMULATA * aspetto)),
            quote ?? undefined,
          )
        : null,
    [mappa, bersaglio, scena, ombra, aspetto, quote],
  );
  const somiglianza = simulata && bersaglio ? confrontaOmbra(bersaglio, simulata) : null;
  const notte = useMemo(
    () =>
      mappa.ok
        ? vistaNotturnaParete(
            mappa.mappa,
            scena,
            ombra.parete,
            LARGHEZZA_VISTA_PX,
            quote ?? undefined,
          )
        : null,
    [mappa, scena, ombra.parete, quote],
  );
  const riquadro = useMemo(
    () => ({
      x: rettangolo.sinistra / sistema.lunghezza,
      y: (stanza.altezzaM - rettangolo.alto) / stanza.altezzaM,
      larghezza: rettangolo.larghezza / sistema.lunghezza,
      altezza: rettangolo.altezza / stanza.altezzaM,
    }),
    [
      rettangolo.sinistra,
      rettangolo.alto,
      rettangolo.larghezza,
      rettangolo.altezza,
      sistema.lunghezza,
      stanza.altezzaM,
    ],
  );

  // Contrasto atteso: parete piena del materiale principale contro la lampadina nuda.
  const contrasto = useMemo(() => {
    if (!quote) return null;
    const materiali = materialiParete(materiale);
    if (typeof materiali === 'string' || !materiali[0]) return null;
    return contrastoAtteso(trasmissioneParete(materiali[0], paralume.parete.spessoreMm, quote));
  }, [quote, materiale, paralume.parete.spessoreMm]);

  const coloreMaschera = useMemo(() => {
    const ponti = risultato?.ponti;
    return (v: number, k: number) =>
      ponti?.[k] ? COLORE_PONTE : v >= 0.5 ? COLORE_FORO : COLORE_PARETE;
  }, [risultato]);

  // Avvisi del worker, poi contrasto e distanza della parete.
  const avvisi: { chiave: string; livello: LivelloAvviso; titolo: string; testo: string }[] = [];
  if (risultato) {
    for (const codice of risultato.avvisi) {
      if (codice === 'ombra_nessun_foro' && risultato.avvisi.includes('ombra_immagine_mancante'))
        continue;
      const voce = t.avvisi[codice];
      avvisi.push({
        chiave: codice,
        livello: LIVELLI[codice],
        titolo: voce.titolo,
        testo: formatta(voce.testo, {
          penombra: formattaNumero(risultato.penombraMm ?? 0, 0),
          persi: formattaNumero(risultato.dettagliPersi * 100, 0),
          ponti: risultato.numeroPonti,
          isole: risultato.isole,
        }),
      });
    }
  }
  if (contrasto !== null && contrastoBasso(contrasto)) {
    avvisi.push({
      chiave: 'contrasto',
      livello: 'attenzione',
      titolo: t.avvisi.contrasto.titolo,
      testo: formatta(t.avvisi.contrasto.testo, { contrasto: formattaNumero(contrasto, 1) }),
    });
  }
  const distanza = valutaDistanza(
    lampadaParete,
    rettangolo,
    {
      paralumeMm: risultato?.distanzaParalumeMm ?? null,
      pareteMm: risultato?.distanzaPareteMm ?? null,
    },
    passoForiMm(pattern),
  );
  if (ombra.immagineDataUrl && distanza.vicina) {
    avvisi.push({
      chiave: 'vicina',
      livello: 'attenzione',
      titolo: t.avvisi.vicina.titolo,
      testo: formatta(t.avvisi.vicina.testo, {
        angolo: formattaNumero(distanza.angoloMassimoDeg, 0),
      }),
    });
  }
  if (ombra.immagineDataUrl && distanza.lontana && distanza.foriInLarghezza !== null) {
    avvisi.push({
      chiave: 'lontana',
      livello: 'attenzione',
      titolo: t.avvisi.lontana.titolo,
      testo: formatta(t.avvisi.lontana.testo, {
        fori: formattaNumero(distanza.foriInLarghezza, 0),
      }),
    });
  }

  const ingrandimento =
    risultato?.distanzaParalumeMm && risultato.distanzaPareteMm
      ? risultato.distanzaPareteMm / risultato.distanzaParalumeMm
      : null;

  return (
    <div className="pannello-ombra">
      <p className="nota">
        <TestoConTermini testo={t.introduzione} />
      </p>
      <p className="nota" role="status">
        {stato === 'in_corso' ? t.inCalcolo : stato === 'errore' ? t.errore : ''}
      </p>

      {/* 1. Immagine */}
      <Richiudibile livello={4} className="gruppo" titolo={t.immagine.titolo} apertoIniziale>
        <CaricaImmagine
          etichetta={t.immagine.etichetta}
          valore={ombra.immagineDataUrl}
          onCambia={(immagineDataUrl) => cambiaOmbra({ immagineDataUrl })}
        />
        <p className="nota">
          <TestoConTermini testo={t.immagine.consigli} />
        </p>
      </Richiudibile>

      {/* 2. Parete e posto dell'immagine */}
      <Richiudibile livello={4} className="gruppo" titolo={t.parete.titolo} apertoIniziale>
        <SceltaOpzioni
          aspetto="compatta"
          legenda={t.parete.legenda}
          valore={ombra.parete}
          onCambia={(parete) => cambiaOmbra(ombraSuParete(ombra, scena, parete))}
          opzioni={PARETI.map((p) => ({ valore: p, etichetta: t.parete.pareti[p] }))}
        />
        <VistaParete
          lunghezzaM={sistema.lunghezza}
          altezzaM={stanza.altezzaM}
          lampada={lampadaParete}
          raggioLampadaM={paralume.diametroMm / 2000}
          posto={ombra}
          aspetto={aspetto}
          immagine={ombra.immagineDataUrl}
          descrizione={formatta(t.parete.vista, { parete: nomeParete })}
          onCambia={cambiaOmbra}
        />
        <Slider
          etichetta={t.parete.centroU}
          etichettaTesto={t.parete.centroU}
          unita="m"
          valore={ombra.centroM.u}
          min={0}
          max={sistema.lunghezza}
          passo={0.01}
          onCambia={(u) =>
            cambiaOmbra(
              limitaOmbra(
                { ...ombra, centroM: { ...ombra.centroM, u } },
                sistema.lunghezza,
                stanza.altezzaM,
              ),
            )
          }
        />
        <Slider
          etichetta={t.parete.centroV}
          etichettaTesto={t.parete.centroV}
          unita="m"
          valore={ombra.centroM.v}
          min={0}
          max={stanza.altezzaM}
          passo={0.01}
          onCambia={(v) =>
            cambiaOmbra(
              limitaOmbra(
                { ...ombra, centroM: { ...ombra.centroM, v } },
                sistema.lunghezza,
                stanza.altezzaM,
              ),
            )
          }
        />
        <Slider
          etichetta={t.parete.larghezza}
          etichettaTesto={t.parete.larghezza}
          aiuto={t.parete.aiutoLarghezza}
          unita="m"
          valore={ombra.larghezzaM}
          min={LIMITI_LARGHEZZA_M.min}
          max={LIMITI_LARGHEZZA_M.max}
          passo={LIMITI_LARGHEZZA_M.passo}
          predefinito={LIMITI_LARGHEZZA_M.predefinito}
          onCambia={(larghezzaM) => cambiaOmbra({ larghezzaM })}
        />
        <Slider
          etichetta={t.parete.distanza}
          etichettaTesto={t.parete.distanza}
          aiuto={t.parete.aiutoDistanza}
          unita="m"
          valore={Math.min(Math.max(lampadaParete.distanzaM, limiti.min), limiti.max)}
          min={limiti.min}
          max={limiti.max}
          passo={0.01}
          onCambia={(d) =>
            spostaLampada(posizioneADistanza(stanza.lampada, stanza, ombra.parete, d))
          }
        />
        {risultato?.distanzaParalumeMm && risultato.distanzaPareteMm && ingrandimento && (
          <p className="nota">
            {formatta(t.parete.distanzaParalume, {
              paralume: formattaNumero(risultato.distanzaParalumeMm, 0),
              parete: formattaNumero(risultato.distanzaPareteMm / 1000, 2),
              volte: formattaNumero(ingrandimento, 0),
            })}
          </p>
        )}
      </Richiudibile>

      {/* 3. Soglia, costole, ponti e retino */}
      <Richiudibile livello={4} className="gruppo" titolo={t.regolazioni.titolo} apertoIniziale>
        <Slider
          etichetta={t.regolazioni.soglia}
          etichettaTesto={t.regolazioni.soglia}
          aiuto={t.regolazioni.aiutoSoglia}
          unita="%"
          valore={Math.round(ombra.soglia * 100)}
          min={PARAMETRI_OMBRA.soglia.min * 100}
          max={PARAMETRI_OMBRA.soglia.max * 100}
          passo={PARAMETRI_OMBRA.soglia.passo * 100}
          predefinito={PARAMETRI_OMBRA.soglia.predefinito * 100}
          onCambia={(percento) => cambiaOmbra({ soglia: percento / 100 })}
        />
        <SliderParametro
          definizione={PARAMETRI_OMBRA.costolaMinimaMm}
          valori={{ costolaMinimaMm: ombra.costolaMinimaMm }}
          onCambia={(_, costolaMinimaMm) => cambiaOmbra({ costolaMinimaMm })}
        />
        <Interruttore
          etichetta={t.regolazioni.ponti}
          aiuto={t.regolazioni.aiutoPonti}
          attivo={ombra.ponti}
          onCambia={(ponti) => cambiaOmbra({ ponti })}
        />
        {ombra.ponti && (
          <SliderParametro
            definizione={PARAMETRI_OMBRA.larghezzaPontiMm}
            valori={{ larghezzaPontiMm: ombra.larghezzaPontiMm }}
            onCambia={(_, larghezzaPontiMm) => cambiaOmbra({ larghezzaPontiMm })}
          />
        )}
        <SliderParametri
          definizioni={PARAMETRI_RETINO}
          valori={pattern.parametri}
          onCambia={(chiave, valore) =>
            aggiorna('paralume', {
              pattern: { ...pattern, parametri: { ...pattern.parametri, [chiave]: valore } },
            })
          }
        />
      </Richiudibile>

      {/* 4. Anteprima affiancata */}
      <Richiudibile livello={4} className="gruppo" titolo={t.anteprima.titolo} apertoIniziale>
        <div className="ombra-anteprime">
          <figure>
            {ombra.immagineDataUrl ? (
              <img className="ombra-tela" src={ombra.immagineDataUrl} alt={t.immagine.etichetta} />
            ) : (
              <p className="nota">{t.avvisi.ombra_immagine_mancante.testo}</p>
            )}
            <figcaption>{t.anteprima.bersaglio}</figcaption>
          </figure>
          <figure>
            {risultato && ombra.immagineDataUrl && (
              <Tela
                mappa={risultato.maschera}
                colore={coloreMaschera}
                etichetta={formatta(t.anteprima.altMaschera, { ponti: risultato.numeroPonti })}
              />
            )}
            <figcaption>{t.anteprima.maschera}</figcaption>
          </figure>
          <figure>
            {notte ? (
              <Tela
                mappa={notte}
                colore={coloreLuce}
                etichetta={formatta(t.anteprima.altOmbra, { parete: nomeParete })}
                riquadro={riquadro}
              />
            ) : (
              <p className="nota">
                <TestoConTermini
                  testo={
                    mappa.ok
                      ? t.anteprima.attesa
                      : testi.passoSimulazione.risultati.luce.motivi[mappa.motivo]
                  }
                />
              </p>
            )}
            <figcaption>{t.anteprima.ombra}</figcaption>
          </figure>
        </div>
        <p className="nota">
          <TestoConTermini testo={t.anteprima.legendaMaschera} />
        </p>
        {somiglianza !== null && (
          <p className="ombra-somiglianza" aria-live="polite">
            {formatta(t.anteprima.somiglianza, {
              percentuale: formattaNumero(somiglianza * 100, 0),
            })}
          </p>
        )}
        {somiglianza !== null && <p className="nota">{t.anteprima.notaSomiglianza}</p>}
        {contrasto !== null && Number.isFinite(contrasto) && (
          <p className="nota">
            {formatta(t.anteprima.contrasto, { contrasto: formattaNumero(contrasto, 1) })}
          </p>
        )}
      </Richiudibile>

      {/* 5. Avvisi */}
      <Richiudibile livello={4} className="gruppo" titolo={t.avvisi.titolo} apertoIniziale>
        {avvisi.length === 0 ? (
          <p className="nota">{t.avvisi.nessuno}</p>
        ) : (
          avvisi.map((a) => (
            <Warning key={a.chiave} livello={a.livello} titolo={a.titolo}>
              <TestoConTermini testo={a.testo} />
            </Warning>
          ))
        )}
      </Richiudibile>
    </div>
  );
}
