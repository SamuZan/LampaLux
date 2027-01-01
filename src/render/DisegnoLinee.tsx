import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import {
  Color,
  DoubleSide,
  HalfFloatType,
  LinearSRGBColorSpace,
  NearestFilter,
  NoBlending,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type Camera,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Tema } from '../app/tema.ts';
import { telaInPng } from '../export/png.ts';
import { copiaTela, immagineGrande } from './immagineGrande.ts';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { registraCattura } from '../store/realistica.ts';
import { formattaNumero } from '../ui/numeri.ts';
import { calcolaQuote, type Punto } from './quoteDisegno.ts';
import { LIVELLO_VOLUME } from './VolumeLibero.tsx';

/**
 * Disegno a linee della lampada, sulla geometria vera. Due passaggi: la scena scrive normali e
 * profondità in una texture, poi si traccia una linea dove la profondità fa un salto (contorni) o
 * la normale cambia di colpo (spigoli), con sotto un'ombra leggera presa dalla normale: fa vedere
 * texture e forme ondulate anche a lampada spenta. Le linee nascoste spariscono da sole. Le quote stanno in
 * un svg sopra la tela, aggiornato a ogni fotogramma perché segue la camera.
 */

/** Stessi colori di src/app/notteEDisegno.css. */
const INCHIOSTRO: Record<Tema, string> = { light: '#17171a', dark: '#f3f1ed' };
const CARTA = '#ecece9';

const grezzo = (hex: string) => new Color().setStyle(hex, LinearSRGBColorSpace);

const materialeSuperfici = () =>
  new ShaderMaterial({
    side: DoubleSide,
    blending: NoBlending,
    vertexShader: /* glsl */ `
      varying vec3 vNormale;
      varying float vDistanza;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        vNormale = normalMatrix * normal;
        vDistanza = -p.z;
        gl_Position = projectionMatrix * p;
      }`,
    // Inverso della distanza: sulle facce piane varia linearmente sullo schermo, quindi la
    // differenza seconda è zero e non nascono linee false. Lo sfondo vale 0.
    fragmentShader: /* glsl */ `
      varying vec3 vNormale;
      varying float vDistanza;
      void main() {
        vec3 n = normalize(vNormale) * (gl_FrontFacing ? 1.0 : -1.0);
        gl_FragColor = vec4(n, 1.0 / vDistanza);
      }`,
  });

const creaUniformi = () => ({
  mappa: { value: null as Texture | null },
  // Un pixel dello schermo, in coordinate della texture.
  pixel: { value: new Vector2() },
  // Spessore della linea in pixel dello schermo.
  spessore: { value: 1 },
  inchiostro: { value: grezzo(INCHIOSTRO.light) },
  carta: { value: grezzo(CARTA) },
  opaca: { value: 0 },
  // Inchiostro chiaro su fondo scuro: si schiariscono le parti in luce, non quelle in ombra.
  chiaro: { value: 0 },
});

const materialeLinee = (uniforms: ReturnType<typeof creaUniformi>) =>
  new ShaderMaterial({
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D mappa;
      uniform vec2 pixel;
      uniform float spessore;
      uniform vec3 inchiostro;
      uniform vec3 carta;
      uniform float opaca;
      uniform float chiaro;
      varying vec2 vUv;

      // Ombreggiatura a matita: luce radente dall'alto a sinistra, così si leggono le superfici
      // curve e i rilievi bassi, che da soli non fanno né un contorno né uno spigolo.
      const vec3 LUCE = vec3(-0.64, 0.51, 0.57);
      const float FORZA_RILIEVO = 2.5;

      // Quanto la superficie devia da quella che ha intorno (pochi pixel): zero su un cilindro
      // liscio, diverso da zero su una texture. Contano solo i punti della stessa superficie.
      vec3 rilievo(vec2 uv) {
        vec4 c = texture2D(mappa, uv);
        if (c.w <= 0.0) return vec3(0.0);
        vec3 somma = vec3(0.0);
        float quanti = 0.0;
        for (int i = 0; i < 12; i++) {
          float angolo = float(i) * 0.5235988;
          float raggio = (i % 2 == 0 ? 5.0 : 10.0) * spessore;
          vec2 passo = vec2(cos(angolo), sin(angolo)) * raggio * pixel;
          vec4 a = texture2D(mappa, uv + passo);
          vec4 b = texture2D(mappa, uv - passo);
          // A coppie opposte: la curvatura della forma si annulla.
          if (min(a.w, b.w) < c.w * 0.97 || max(a.w, b.w) > c.w * 1.03) continue;
          if (min(dot(a.xyz, c.xyz), dot(b.xyz, c.xyz)) < 0.3) continue;
          somma += a.xyz + b.xyz;
          quanti += 2.0;
        }
        return quanti > 0.0 ? (c.xyz - somma / quanti) * FORZA_RILIEVO : vec3(0.0);
      }

      float ombra(vec2 uv, vec3 scarto) {
        vec4 c = texture2D(mappa, uv);
        if (c.w <= 0.0) return 0.0;
        float luce = clamp(dot(normalize(c.xyz + scarto), LUCE) * 0.5 + 0.5, 0.0, 1.0);
        return 0.42 * mix(pow(1.0 - luce, 1.3), pow(luce, 2.0), chiaro);
      }

      float piega(vec4 c, vec4 v) {
        return v.w > 0.0 ? 1.0 - dot(c.xyz, v.xyz) : 0.0;
      }

      float segno(vec2 uv) {
        vec4 c = texture2D(mappa, uv);
        if (c.w <= 0.0) return 0.0;
        vec2 d = pixel * spessore;
        vec4 e = texture2D(mappa, uv + vec2(d.x, 0.0));
        vec4 o = texture2D(mappa, uv - vec2(d.x, 0.0));
        vec4 s = texture2D(mappa, uv + vec2(0.0, d.y));
        vec4 g = texture2D(mappa, uv - vec2(0.0, d.y));
        float salto = max(2.0 * c.w - e.w - o.w, 2.0 * c.w - s.w - g.w) / c.w;
        float contorno = smoothstep(0.012, 0.024, salto);
        float angolo = max(max(piega(c, e), piega(c, o)), max(piega(c, s), piega(c, g)));
        float spigolo = 0.6 * smoothstep(0.10, 0.24, angolo);
        return max(contorno, spigolo);
      }

      void main() {
        vec2 q = pixel * 0.25;
        float a = 0.25 * (segno(vUv + vec2(q.x, q.y)) + segno(vUv + vec2(-q.x, q.y))
          + segno(vUv + vec2(q.x, -q.y)) + segno(vUv - q));
        vec3 r = rilievo(vUv);
        float o = 0.25 * (ombra(vUv + vec2(q.x, q.y), r) + ombra(vUv + vec2(-q.x, q.y), r)
          + ombra(vUv + vec2(q.x, -q.y), r) + ombra(vUv - q, r));
        a = a + (1.0 - a) * o;
        // Colori già pronti per lo schermo e alfa premoltiplicato, come li vuole la tela.
        vec4 linea = vec4(inchiostro * a, a);
        gl_FragColor = linea + vec4(carta, 1.0) * opaca * (1.0 - a);
      }`,
  });

export interface MisureDisegno {
  raggio: number;
  altezza: number;
  /** Fondo del paralume dal piano d'appoggio (m). */
  quota: number;
  /** Punto più basso della lampada: il piano, o il fondo del paralume se è appesa (m). */
  appoggio: number;
  /** Raggio della base, 0 se non c'è (m). */
  raggioBase: number;
}

interface DisegnoLineeProps {
  tema: Tema;
  /** Misure da quotare e svg in cui scriverle; senza, solo le linee (vetrina della pagina di inizio). */
  quote?: { misure: MisureDisegno; svg: RefObject<SVGSVGElement> };
}

const punto = new Vector3();
const versoDestra = new Vector3();
const versoCamera = new Vector3();
const dimensioni = new Vector2();

/** Texture, materiali e i due passaggi del disegno. */
function creaPennello() {
  const superfici = materialeSuperfici();
  const u = creaUniformi();
  const linee = materialeLinee(u);
  const quadro = new FullScreenQuad(linee);
  const mappa = new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
  });
  u.mappa.value = mappa.texture;
  return {
    disegna(gl: WebGLRenderer, scena: Scene, camera: Camera, tema: Tema, opaca: boolean) {
      const { width, height } = gl.getDrawingBufferSize(dimensioni);
      // Il doppio dei pixel dello schermo per linee morbide; un po' meno dove sono già fitti.
      const densita = gl.getPixelRatio();
      const fattore = densita > 1.25 ? 1.5 : 2;
      mappa.setSize(Math.round(width * fattore), Math.round(height * fattore));
      u.pixel.value.set(1 / width, 1 / height);
      u.spessore.value = Math.max(0.75, densita * 0.7);
      // L'immagine salvata è inchiostro su carta anche col tema scuro: si legge su ogni fondo.
      u.inchiostro.value = grezzo(INCHIOSTRO[opaca ? 'light' : tema]);
      u.opaca.value = opaca ? 1 : 0;
      u.chiaro.value = !opaca && tema === 'dark' ? 1 : 0;

      const materialePrima = scena.overrideMaterial;
      const alfaPrima = gl.getClearAlpha();
      const colorePrima = gl.getClearColor(new Color());
      gl.setClearColor('#000000', 0);
      const livelli = camera.layers.mask;
      camera.layers.disable(LIVELLO_VOLUME);
      scena.overrideMaterial = superfici;
      gl.setRenderTarget(mappa);
      gl.clear();
      gl.render(scena, camera);
      scena.overrideMaterial = materialePrima;
      gl.setRenderTarget(null);
      quadro.render(gl);
      // Il volume da lasciare libero si aggiunge sopra le linee.
      camera.layers.set(LIVELLO_VOLUME);
      const pulisci = gl.autoClear;
      gl.autoClear = false;
      gl.render(scena, camera);
      gl.autoClear = pulisci;
      camera.layers.mask = livelli;
      gl.setClearColor(colorePrima, alfaPrima);
    },
    libera() {
      superfici.dispose();
      linee.dispose();
      quadro.dispose();
      mappa.dispose();
    },
  };
}

function scriviQuote(
  elemento: SVGSVGElement,
  camera: Camera,
  misure: MisureDisegno,
  larghezza: number,
  altezzaPx: number,
) {
  const proietta = (laterale: number, versoNoi: number, y: number): Punto => {
    punto
      .set(0, y, 0)
      .addScaledVector(versoDestra, laterale)
      .addScaledVector(versoCamera, versoNoi)
      .project(camera);
    return [((punto.x + 1) / 2) * larghezza, ((1 - punto.y) / 2) * altezzaPx];
  };
  versoDestra.setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize();
  versoCamera.setFromMatrixColumn(camera.matrixWorld, 2).setY(0).normalize();

  const { raggio, altezza, quota, appoggio, raggioBase } = misure;
  const cima = quota + altezza;
  const largo = Math.max(raggio, raggioBase);
  const quote = calcolaQuote(
    {
      bassoSinistra: proietta(-raggio, 0, quota),
      bassoDestra: proietta(raggio, 0, quota),
      altoSinistra: proietta(-raggio, 0, cima),
      altoDestra: proietta(raggio, 0, cima),
      asseBasso: proietta(0, 0, appoggio),
      asseAlto: proietta(0, 0, cima),
      fondoY: Math.max(proietta(0, largo, appoggio)[1], proietta(0, raggio, quota)[1]),
      sinistraX: Math.min(proietta(-largo, 0, appoggio)[0], proietta(-raggio, 0, cima)[0]),
      totale: quota > appoggio,
    },
    larghezza,
    altezzaPx,
  );

  const parte = (nome: string) => elemento.querySelector<SVGElement>(`[data-quota="${nome}"]`);
  parte('linee')?.setAttribute('d', quote.linee);
  parte('asse')?.setAttribute('d', quote.asse);
  const testo = (nome: string, p: Punto | null) => {
    const e = parte(nome);
    if (!e) return;
    e.style.display = p ? '' : 'none';
    if (!p) return;
    e.setAttribute('x', p[0].toFixed(1));
    e.setAttribute('y', p[1].toFixed(1));
  };
  testo('altezza', quote.altezza);
  testo('diametro', quote.diametro);
  testo('totale', quote.totale);
  const totale = parte('totale');
  if (totale && quote.totale)
    totale.textContent = formatta(testi.anteprima.disegno.totale, {
      mm: formattaNumero(cima * 1000, 0),
    });
}

/** Colori e carattere delle quote nell'immagine salvata: quelli del tema chiaro in app.css. */
const QUOTE_IMMAGINE = { linee: '#55555b', testo: '#17171a', altezzaTestoPx: 15 };

/** Tela con il disegno e, sopra, le quote dell'svg: per l'immagine salvata. */
function conQuote(tela: HTMLCanvasElement, svg: SVGSVGElement): HTMLCanvasElement {
  const copia = copiaTela(tela);
  const c = copia.getContext('2d');
  if (!c || svg.clientWidth === 0) return copia;
  const scala = tela.width / svg.clientWidth;
  c.scale(scala, scala);
  c.strokeStyle = QUOTE_IMMAGINE.linee;
  for (const linea of svg.querySelectorAll('path')) {
    c.setLineDash(linea.dataset.quota === 'asse' ? [14, 4, 2, 4] : []);
    c.stroke(new Path2D(linea.getAttribute('d') ?? ''));
  }
  c.fillStyle = QUOTE_IMMAGINE.testo;
  c.font = `${QUOTE_IMMAGINE.altezzaTestoPx}px ${getComputedStyle(svg).fontFamily}`;
  for (const testo of svg.querySelectorAll('text')) {
    if (testo.style.display === 'none') continue;
    const ancora = testo.getAttribute('text-anchor');
    c.textAlign = ancora === 'end' ? 'right' : ancora === 'middle' ? 'center' : 'left';
    c.textBaseline = testo.getAttribute('dominant-baseline') === 'middle' ? 'middle' : 'alphabetic';
    c.fillText(
      testo.textContent ?? '',
      Number(testo.getAttribute('x')),
      Number(testo.getAttribute('y')),
    );
  }
  return copia;
}

export function DisegnoLinee({ tema, quote }: DisegnoLineeProps) {
  const gl = useThree((s) => s.gl);
  const scena = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const svg = quote?.svg;
  const pennello = useMemo(() => creaPennello(), []);
  useEffect(() => () => pennello.libera(), [pennello]);

  useEffect(() => {
    registraCattura(() => {
      const elemento = svg?.current;
      const tela = immagineGrande(
        gl,
        () => pennello.disegna(gl, scena, camera, tema, true),
        elemento ? (t) => conQuote(t, elemento) : undefined,
      );
      return telaInPng(tela);
    });
    return () => registraCattura(null);
  }, [pennello, gl, scena, camera, tema, svg]);

  // Priorità 1: r3f smette di disegnare la scena da solo e lascia fare a noi.
  useFrame(({ size }) => {
    pennello.disegna(gl, scena, camera, tema, false);
    if (quote?.svg.current)
      scriviQuote(quote.svg.current, camera, quote.misure, size.width, size.height);
  }, 1);

  return null;
}
