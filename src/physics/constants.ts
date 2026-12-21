/**
 * Costanti fisiche e dati di riferimento della simulazione. Ogni valore cita la sua fonte con
 * `sourceId` (registro in src/data/sources.json, controllato da tests/fonti.test.ts).
 * Spiegazione: docs/fisica.md.
 */

/** Seconda costante di radiazione c₂ = hc/k (m·K), esatta. sourceId: nist-codata-2022-c2 */
export const C2_M_K = 1.438776877e-2;

/**
 * Efficacia luminosa della radiazione monocromatica a 540 THz (≈ 555 nm), Kcd = 683 lm/W,
 * esatta per definizione del SI. sourceId: bipm-candela-kcd
 */
export const KCD_LM_W = 683;

/**
 * Indice di rifrazione del PLA nel visibile: 1,459 a 589 nm, calcolato con la formula di
 * Sellmeier misurata da Bodurov et al. (2016) su un film di PDLA:
 * n² − 1 = 0,9809 λ² / (λ² − 0,2123719²), λ in µm. sourceId: refractiveindex-pla-bodurov
 * Nel visibile varia da circa 1,47 (405 nm) a 1,457 (635 nm): per la riflessione di Fresnel la
 * differenza è trascurabile e si usa un valore unico.
 */
export const INDICE_RIFRAZIONE_PLA = 1.459;

/**
 * Indice di rifrazione del vetro da finestra sodocalcico chiaro a 589 nm: 1,523, dalla formula
 * n = 1,5130 − 0,003169 λ² + 0,003962 λ⁻² (λ in µm) di Rubin (1985).
 * sourceId: refractiveindex-vetro-sodocalcico-rubin
 * Dà circa il 4,3% di riflessione per faccia a incidenza normale (src/physics/vetro.ts).
 */
export const INDICE_RIFRAZIONE_VETRO = 1.523;

/**
 * Trasmissione luminosa totale (Fresnel compreso) di una lastra spessa quanto il TD di HueForge.
 * Il TD non ha una soglia numerica pubblicata: 10% (assorbanza 1) è una stima interna, spiegata
 * in docs/fisica.md, «Dal TD al coefficiente di assorbimento». sourceId: lampalux-stima-soglia-td
 */
export const SOGLIA_TRASMISSIONE_TD = 0.1;

/** Primaria di un LED colorato: lunghezza d'onda di picco e larghezza a metà altezza (nm). */
export interface PrimariaLed {
  piccoNm: number;
  larghezzaMetaAltezzaNm: number;
}

/**
 * Primarie «tipiche» dei LED RGB delle lampadine a colori. I produttori di lampadine non
 * dichiarano lo spettro: si usano i LED di potenza Lumileds LUXEON C Color Line
 * (sourceId: lumileds-luxeon-c-color-ds144), centro dell'intervallo di selezione (tabella 1a) e
 * larghezza a metà altezza tipica (tabella 2a). Rosso e verde sono selezionati per lunghezza
 * d'onda dominante (624–634 e 520–540 nm), il blu reale («Royal Blue») per picco (440–460 nm):
 * per rosso e verde si usa la dominante come picco, un'approssimazione di pochi nanometri.
 */
export const PRIMARIE_LED: Readonly<Record<'rosso' | 'verde' | 'blu', PrimariaLed>> = {
  rosso: { piccoNm: 629, larghezzaMetaAltezzaNm: 20 },
  verde: { piccoNm: 530, larghezzaMetaAltezzaNm: 30 },
  blu: { piccoNm: 450, larghezzaMetaAltezzaNm: 20 },
};

/**
 * Coefficiente di scambio termico per convezione naturale in aria (W/(m²·K)) usato dal controllo
 * termico. La documentazione SolidWorks dà 5–25 W/(m²·K) per l'aria in convezione naturale
 * (sourceId: solidworks-coefficiente-convezione). Si usano valori bassi, cioè prudenti (parete più
 * calda): il minimo dell'intervallo per un paralume senza aerazione, 10 con l'aerazione.
 * La scelta è una stima interna (sourceId: lampalux-stima-termica).
 */
export const CONVEZIONE_NATURALE_W_M2K: Readonly<Record<'chiuso' | 'aerato', number>> = {
  chiuso: 5,
  aerato: 10,
};

/**
 * Temperatura dell'aria della stanza per il controllo termico (°C): 25 °C, la temperatura ambiente
 * per cui di solito sono progettati gli apparecchi da interno. Stima interna, prudente per una
 * casa. sourceId: lampalux-stima-termica
 */
export const TEMPERATURA_AMBIENTE_C = 25;

/**
 * Margine sotto la temperatura di transizione vetrosa (K): sopra Tg − margine il controllo termico
 * avvisa, sopra Tg segnala un problema. Stima interna. sourceId: lampalux-stima-termica
 */
export const MARGINE_TG_K = 10;

/**
 * Trasmissione e riflessione luminosa di una lastra di vetro float chiaro da 4 mm a incidenza
 * normale: 91% e 8% (EUROFLOAT). Il resto (1%) è l'assorbimento della lastra, usato per i vetri
 * delle finestre al sole (src/physics/vetro.ts). sourceId: glastroesch-eurofloat-dati
 */
export const TRASMISSIONE_VETRO_FLOAT_4MM = 0.91;

/**
 * Costante di illuminamento terrestre (lx): illuminamento del sole sopra l'atmosfera, 136 700 lm/m²,
 * come la usa Nurick (2014) citando Johnson (1954). sourceId: nurick-2014-illuminamento-sereno
 */
export const ILLUMINAMENTO_SOLARE_COSTANTE_LX = 136700;

/**
 * Coefficiente di estinzione dell'illuminamento diretto con cielo sereno, per massa d'aria
 * unitaria: K0 = 0,2302 (a 555 nm, dove l'occhio è più sensibile). Illuminamento normale
 * E = E0 · e^(−K0·m). sourceId: nurick-2014-illuminamento-sereno
 */
export const ESTINZIONE_SOLE_SERENO = 0.2302;

/**
 * Formula della massa d'aria relativa di Kasten e Young (1989):
 * m = 1 / (cos z + a · (b − z)^(−c)), z = angolo zenitale in gradi, con a = 0,50572,
 * b = 96,07995° (= 6,07995° + 90°), c = 1,6364. sourceId: kasten-young-1989-massa-aria
 */
export const MASSA_ARIA_KASTEN_YOUNG = { a: 0.50572, bDeg: 96.07995, c: 1.6364 } as const;

/**
 * Cielo sereno CIE (Kittler 1965, CIE 1973), come lo scrive l'EnergyPlus Engineering Reference:
 * L/Lz = (a + b·e^(c·γ) + d·cos²γ)·(1 − e^(e/sin φ)) / [n·(a + b·e^(c·(π/2 − φs)) + d·sin²φs)],
 * con a = 0,91, b = 10, c = −3, d = 0,45, e = −0,32, n = 0,27385 (= 1 − e^(−0,32)).
 * sourceId: energyplus-engref-cielo-cie
 */
export const CIELO_SERENO_CIE = {
  a: 0.91,
  b: 10,
  c: -3,
  d: 0.45,
  e: -0.32,
  n: 0.27385,
} as const;

/**
 * Luminanza allo zenit (kcd/m²) in funzione dell'altezza del sole γs, come in Radiance gensky:
 * cielo coperto 8,6·sin γs + 0,123; cielo sereno (1,376·T − 1,81)·tan γs + 0,38 con T = 2,45.
 * sourceId: radiance-gensky-luminanza-zenit
 */
export const LUMINANZA_ZENIT_RADIANCE = {
  coperto: { pendenzaKcd: 8.6, costanteKcd: 0.123 },
  sereno: { torbidita: 2.45, a: 1.376, b: 1.81, costanteKcd: 0.38 },
} as const;
