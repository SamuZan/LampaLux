<img src="immagini/bandiera-gb.svg" alt="" height="12" /> <b>English</b> &nbsp;|&nbsp; <a href="fisica.md"><img src="immagini/bandiera-it.svg" alt="" height="12" /> Italiano</a>

# Physical model of light

How Lampalux calculates how much light leaves the shade, what colour it is and how bright its surface is (specification, "Physical model", points 1–5). The code is in `src/physics`, the tests in `tests/fisica.test.ts`. The gobo for the room is in section 7, the room illuminance (point 6) in section 8, the daytime sun (point 7) in section 11 and the sky in section 12.

Identifiers, file names and warning codes are in Italian, as in the code.

**Accuracy.** These are estimates: roughly ±20–30% without material calibration. The interface must say so.

## Organisation

| File | Content |
| --- | --- |
| `constants.ts` | Physical constants and reference data, each with a `sourceId` |
| `osservatore.ts` | CIE 1931 x̄, ȳ, z̄ functions and V(λ) curve |
| `spettro.ts` | Sampling of the visible range, material bands, black body, LED primaries |
| `colore.ts` | XYZ, chromaticity, CCT, on-screen colour, lumens per band, bulb spectra |
| `parete.ts` | Fresnel and Beer-Lambert with the angle of incidence, for direct and diffuse light |
| `distribuzione.ts` | Bulb light distribution (isotropic, beam, IES/LDT file), point-source illuminance |
| `paralume.ts` | Solid angle, holes, integrating cavity, full balance, colour and luminance at the output |
| `gobo.ts` | Shade transmission cubemap seen from the bulb (gobo of the room light), penumbra of the extended source |
| `raggi.ts` | Rays from the bulb against the triangles of a wall (gobo and diffuser) |
| `sole.ts` | Sun position (suncalc), direction in the room, clear-sky illuminance, direct light through windows and doors |
| `ombraSole.ts` | Coloured shadow of the shade cast by the sun (orthographic transmission map) |
| `illuminamento.ts` | Lux in the room: direct light and interreflections (radiosity), grids, lumens through openings; runs in `illuminamento.worker.ts` (`clienteIlluminamento.ts`) |
| `filamento.ts` | From the HueForge TD and the HEX colour of the filament to α per band |
| `calibrazione.ts` | From lux measured on the step sample to α (material calibration) |
| `termico.ts` | Estimated wall (and diffuser) temperature against the material's Tg |

Rules ([CONTRIBUTING.md](../CONTRIBUTING.md)): pure functions, no React or Three.js; internal units mm for the lamp, lm, cd, lux, K for light; every figure with its source in `src/data/sources.json` (the sources test reads the `sourceId:` written in the files of `src/physics`).

Colour conversion uses `culori` (already a project dependency, MIT): sRGB ↔ XYZ with the D65 white.

## 1. Source

The bulb is a **point source** at the centre of the bulb (`posizioneMm`), with flux Φ in lumens. The flux comes from step 3: declared lumens × intensity × fraction due to colour (`lumenStimati` in `src/store/luce.ts`).

How light is distributed over directions (`Distribuzione`: intensity per lumen, in cd/lm = 1/sr, integrating to 1 over the sphere):

- **isotropic**: I = Φ / 4π, for non-directional bulbs;
- **from the declared beam** (`distribuzioneDaFascio`, 0–360°): lobe I(θ) ∝ ((1 + cos θ)/2)ᵖ around the axis (default: downwards), with p chosen so that at half the beam angle the intensity is half that on the axis: p = ln ½ / ln((1 + cos(beam/2))/2). Normalisation 4π/(p + 1). The same formula covers narrow spotlights, 150–300° bulbs (with some light backwards) and 360° (p = 0, isotropic), without jumps. Earlier cosᵐ θ was used, which sends no light backwards and jumped suddenly to isotropic at 180°;
- **from an IES or LDT file** (`distribuzioneDaFotometria`): the file's intensities divided by its flux. Axes: γ = 0° towards −z (down), plane C0 towards +x, C90 towards +y.

**Illuminance** of a point source (`illuminamentoPuntiformeLux`): E = I · cos θ / d² (lux, with d in metres). Used for the room.

## 2. Spectrum and colour

### Source spectrum

- Samples **from 380 to 780 nm every 5 nm** (81 values), relative: Φ gives the scale.
- **White light**: black body at the CCT (Planck's law), M(λ) ∝ λ⁻⁵ / (e^(c₂/λT) − 1), with exact c₂ = hc/k (`nist-codata-2022-c2`).
- **Colour LEDs**: three Gaussian primaries, with peak and full width at half maximum of the Lumileds LUXEON C colour LEDs (`lumileds-luxeon-c-color-ds144`): red 629 nm / 20 nm, green 530 nm / 30 nm, blue 450 nm / 20 nm. Bulbs don't declare their spectrum: these are "typical primaries", as the specification asks.
- For an sRGB colour chosen with the wheel (`spettroColoreLed`), the weights of the three primaries giving **the same XYZ** as the colour are found (3×3 system). If a negative weight would be needed the colour is outside the LED gamut: the weight goes to zero and `fuoriGamut` is true.
  - Consequence: the lumen fraction of a colour is its relative sRGB luminance (Y), the same estimate already used in step 3 (`frazioneLumenColore`). The spectral model doesn't change the lumens of the bare bulb, but it changes how much passes through a coloured filament: a line spectrum and a black body of the same colour are filtered differently.
- RGBW/RGBCCT (`spettroLampadina`): white and colour are mixed **in proportion to lumens**, as in `frazioneDaColore`. Without a declared CCT the white is the RGB LEDs' (1, 1, 1). The returned spectrum has Y = 1.

### Eye and colour

- CIE 1931 2° observer functions with the analytical "multi-lobe" approximation by Wyman, Sloan and Shirley (`wyman-2013-cmf-analitiche`): a sum of Gaussians with two slopes. **Chosen instead of the CIE tables**: no rows copied by hand (risk of typos) and no licence doubt, because the CIE files don't declare one. The error against the 1 nm tables is below the variability between human observers.
- **V(λ) = ȳ(λ)** by construction of the 1931 observer (`tannous-2013-v-lambda`).
- **Lumens**: Φᵥ = Kcd ∫ S(λ) V(λ) dλ with Kcd = 683 lm/W (`bipm-candela-kcd`). Kcd is defined at 540 THz (≈ 555 nm), where V is about 1: the difference from the "Km" of V(λ) is negligible here. In practice lumens are kept as ratios: `quotaLumenPerBanda` says what share of the bulb's lumens falls in each material band.
- **Colour**: XYZ = ∫ S x̄, ∫ S ȳ, ∫ S z̄ (sum every 5 nm), then chromaticity (x, y).
- **CCT** (`temperaturaColore`): temperature of the nearest black body in the CIE 1960 (u, v) diagram. It starts from McCamy's formula (`mccamy-1992-cct`) and is refined by searching for the nearest point on the black-body locus calculated with the same functions (golden-section search on log T, between 1000 and 25,000 K). So a black body finds exactly its own temperature; McCamy alone, with these approximate functions, is off by about 1%.
  - `duv`: signed distance from the locus (positive towards green). The larger it is, the less the CCT makes sense.
- **On-screen colour** (`coloreSchermo`): XYZ → linear sRGB, strongest channel brought to 1 (the swatch shows the hue, not the amount of light), negative channels to 0 (`fuoriGamut`), then sRGB encoding.

## 3. Shade wall

For each 50 nm band (8 bands: 380–430, …, 730–780) the material has an **attenuation** α (1/mm), a **reflectance R∞** (0–1) and a refractive index n. Today PLA has n = 1.459 (`refractiveindex-pla-bodurov`, Sellmeier formula at 589 nm). The α per band come from the TD in the filament database (see below, "From TD to the absorption coefficient") or from calibration.

**Balance at an angle θ** (`bilancioParete`), with R(θ) the unpolarised Fresnel reflectance (average of the s and p components) and θₜ the refraction angle (Snell's law, sin θₜ = sin θ / n):

- path in the material: d′ = d / cos θₜ;
- **body of the slab** (`corpoKubelkaMunk`, source `kubelka-1948-josa`): PLA doesn't just absorb but **scatters** light, and part of the scattered light comes back. With the Kubelka-Munk two-flux model, x = α·d′ and
  a = (1 + R∞²)/(2R∞), b = (1 − R∞²)/(2R∞) (i.e. K/S = (1 − R∞)²/(2R∞), a = 1 + K/S, b = √(a² − 1)):
  T_KM = b / (a·sinh x + b·cosh x), R_KM = sinh x / (a·sinh x + b·cosh x).
  α is the attenuation of thick layers (α = b·S, the slope of ln T given by TD and calibration); R∞ is the reflectance of a layer so thick that nothing passes. With R∞ = 0 (non-scattering material) T_KM = e^(−x) and R_KM = 0: Beer-Lambert;
- **transmitted** (specification): T = (1 − R)² · T_KM, which without scattering is (1 − R)² · e^(−α·d′);
- **reflected** inwards: ρ = R + (1 − R)² · (R_KM + R · T_KM²) (first face, light sent back by the body, light reflected by the second face coming back);
- **absorbed**: 1 − T − ρ, always ≥ 0. Further reflections (factor R², about 0.1% for PLA) are counted as absorbed: the balance is cautious.

**Why scattering is needed.** Earlier the wall only reflected with Fresnel (about 3.5%) and everything else counted as absorbed. With an α derived from TD, for a light, opaque filament that light is almost all scattered back, not absorbed: an open cylinder of Prusament Pristine White (TD 5.1 mm, 160 × 220 mm, 1.6 mm) lost 43% of the light. Now the light sent back re-enters the cavity and largely leaves.

**Where R∞ comes from** (`riflettanzaPerCalcolo` in src/data/filamenti.ts, source `lampalux-stima-diffusione-hex`, internal estimate): for **opaque** filaments it is the HEX colour, i.e. the light a thick piece sends back, over the 8 bands as in `formaBandeDaHex` (`riflettanzaDaHex`), at most 0.999 (numerical limit: with R∞ = 1 the formula is undefined). For **translucent and transparent** ones R∞ = 0: their HEX isn't the colour of a thick layer seen in reflection, and their scattering is still treated as absorption.

**Diffuse light** (`bilancioPareteDiffusa`), for the internal bounces: average over angles weighted with cos θ sin θ, i.e. ∫ B(θ) sin 2θ dθ over 0–90° (90 steps, normalised so the weights sum exactly to 1).

Light transmitted by PLA is **diffuse (Lambertian)**: it doesn't keep its direction on exit.

### From TD to the absorption coefficient

`alphaDaTd(td, hex, n, riflettanzaInfinita)` in `filamento.ts`. **TD** (HueForge Transmission Distance, in mm, scale 0.1–100) is the only transparency figure manufacturers publish (Prusament, some Polymaker). No source gives a numerical definition: Prusa says it indicates how much light the filament lets through, Polymaker that it is the thickness at which light can still get through.

**Approximation used** (source `lampalux-stima-soglia-td`, type `stima_interna`, low reliability):

1. **Level.** At thickness TD, at normal incidence, the slab transmits 10% of the light (`SOGLIA_TRASMISSIONE_TD`, absorbance 1), Fresnel reflections included. It is the same threshold as Kromacut's transmission model, T = 10^−(t/HD), with exponent 1 (consulted as a reference, AGPL code not copied). With T = (1 − R)² e^(−α·d) (section 3) a neutral material has
   α = ln((1 − R)² / 0.1) / TD ≈ 2.23 / TD for PLA (R = 3.5%).
2. **Ratios between bands.** TD is a single number, but a coloured filament absorbs more where its colour is dark. From the HEX code the linear R, G, B channels are derived (sRGB → light, with `culori`) and the shape s over the 8 bands: B in 380–480 nm, (B + G)/2 in 480–530, G in 530–580, (G + R)/2 in 580–630, R from 630 nm upwards. No channel goes below half a HEX step (0.5/255, about 1.5·10⁻⁴ in linear light), so no band becomes fully opaque.
3. For each band **T_b = 0.1 · s_b / s̄**, with s̄ the average of s weighted with V(λ) on a flat spectrum: the luminous transmission at TD stays 0.1. Then α_b is the attenuation for which (1 − R)² · T_KM(α_b · TD) = T_b, in closed form: with t = T_b / (1 − R)², e^(α_b·TD) = (b/t + √((b/t)² + 1)) / (a + b). Without scattering (R∞ = 0) α_b = ln((1 − R)² / T_b) / TD. If a band would need to pass more than (1 − R)² (very saturated colours, e.g. a bright blue in the blue band), its α is 0 and the luminous transmission at TD stays a little below 0.1.

Properties checked by the tests: a grey gives the same α in all bands; for a neutral material T(TD) = 0.1 exactly, also when it scatters; no colour exceeds 0.1 at TD; α finite and never negative; a red filament absorbs more blue than red.

**Limits.** The 10% threshold is an assumption: with a 5% threshold the α values would grow by about 30%. TD also measures scattering, not just absorption (see "Known limits"), and the HEX code is the colour seen in reflection, not a transmission spectrum. For filaments without a declared TD `tdPerCalcolo` (src/data/filamenti.ts) uses the median TD of the same type and clarity, marked as an estimate; if there is no similar filament (today translucent PLA) calibration is needed. The refractive index n is PLA's also for the other polymers (the only one recorded with a source): with another n only the factor (1 − R)² changes, which for indices between 1.4 and 1.6 varies between 0.95 and 0.90.

### Calibration

`calibra(misure, hex, n, riflettanzaInfinita)` in `calibrazione.ts`. R∞ is that of the filament the sample was printed with (`riflettanzaPerCalcolo`), and it is saved with the personal material. The user prints the step sample (`src/geometry/campioneCalibrazione.ts`: 5 solid plates of 25 × 40 mm, 0.4 / 0.8 / 1.2 / 1.6 / 2.0 mm thick) and measures lux with the phone's light meter: once without the sample (reference E₀), then with each step resting on the sensor (Eᵢ). The step-by-step procedure is in step 4 (`src/steps/CalibrazioneMateriale.tsx`, texts in it.json → `passoMateriale.calibrazione`).

1. **Transmission** of each step: Tᵢ = Eᵢ / E₀. Steps without a reading (lux = 0) are discarded.
2. **Least-squares line** of ln T against thickness: ln T = b − α·d. The slope is α (luminous, 1/mm). The intercept b collects the losses that don't depend on thickness: reflections at the faces and scattered light that doesn't reach the sensor. So α doesn't depend on the distance of the lamp nor on the absolute response of the sensor, only on the ratio between steps. e^b is shown to the user and saved (`trasmissioneSpessoreZero`), but doesn't enter the simulation.
3. **Bands.** The light meter only measures light "as seen by the eye". To get the 8 bands the **equivalent TD** is searched: the TD for which `alphaDaTd(TD, hex)` (previous section), on the same thicknesses, gives a line of ln T with the same slope (bisection on the logarithm of TD, `pendenzaLuminosa`). For a neutral material the result doesn't depend on the 10% threshold: α_b = α in all bands. If no TD between 0.05 mm and 1 m reproduces the measured slope (search limits, not data: below 0.05 mm the calculated transmissions go below the smallest representable number), α is applied equally to all bands (warning `td_non_trovato`).

Errors: missing reference, fewer than two steps of different thickness, transmission growing with thickness. Interface warnings (app thresholds, not technical data): a reading below 10 lux (`LUX_MINIMI_AFFIDABILI`: phone light meters usually show whole numbers, so below 10 lux the error exceeds 10%), a step above the reference, r² < 0.95 (`R2_MINIMO`).

The calibrated material is saved in the project (`materiale.personalizzati`, schema in `src/data/materialePersonale.ts`, [database.en.md](database.en.md)).

**Limits.** The weighting spectrum is flat, as in `alphaDaTd`; the real lamp and the response of the phone sensor are not. The sample is valid for the print settings it was made with (layer height, 100% infill, orientation). A very scattering material on the sensor can give an intercept above 1: the slope stays valid, but it is worth repeating the measurements.

### Thermal check

`controlloTermico(ingresso)` in `termico.ts`; the project data is prepared by `datiTermici` (`src/steps/termicoProgetto.ts`). Sources: `lampalux-stima-termica` (internal estimate, low reliability) and `solidworks-coefficiente-convezione`.

A deliberately **cautious** model: every assumption raises the estimated temperature.
1. All the declared electrical power P becomes heat (light included, which the shade partly absorbs) and leaves from the centre of the bulb, equally in all directions. On the wall at distance r arrives q = P / (4π r²).
2. The wall absorbs everything and gives it to the room air by natural convection.
   - **Without ventilation** the air inside the shade isn't renewed: at steady state the heat leaves only from the outer face, q = h (T − T_amb), so **T = T_amb + q / h**. For a closed sphere this is the exact balance h · ΔT · 4πr² = P.
   - **With ventilation** room air also passes inside and cools both faces: **T = T_amb + q / (2h)**.
   - Radiation from the wall to the room, which would carry away more heat, is ignored.
3. r = bulb radius (`sizeMm.d / 2`, 0 if not declared) + minimum bulb–wall distance from step 2 (`paralume.attacco.distanzaMinimaMm`). Full power (the bulb can be set to 100%).

Constants in `constants.ts`: h = 5 W/(m²·K) without ventilation, 10 with ventilation (low end of the 5–25 range for air in natural convection); T_amb = 25 °C; margin 10 K.

Levels: **problem** if T ≥ Tg; **caution** if T ≥ Tg − 10 K, if the bulb is halogen or incandescent (specification) or if the temperature declared by the manufacturer (`maxTempC`, e.g. the tc point of LEDVANCE data sheets) exceeds Tg; **unknown** if Tg isn't known. Tg: the filament's or, if missing, the median of the same type in the database (`tgPerControllo`, marked as an estimate); personal materials use the Tg of the filament the sample was printed with.

Examples (with ventilation, PLA with Tg 60 °C): 8.5 W LED at 60 mm → about 34 °C; 33 W G9 halogen at 37 mm → about 121 °C, problem. Without ventilation (h = 5 and one face) the same LED → about 63 °C, above Tg: problem.

Flat LED kit: temperature of the disc in contact with the insert and driver in the closed housing, section 17. Diffuser: section 18.

**Limits.** It hasn't been compared with measurements. It ignores the real geometry (the distance is the minimum declared in step 2, not the one calculated on the shape), heat rising and building up at the top of closed shades, and conduction from the holder to the spider. In LEDs the heat concentrates in the neck and the driver, not at the centre of the bulb. For LED strips the declared power is used as if it were at a point.

## 4. Holes

The shade is passed as **triangles seen from the bulb**: a single surface for the wall (for example the inner one) with its thickness, not the closed mesh with inner and outer faces. Each triangle has `aperto` (open), `spessoreMm` and the material index (AMS bands can have different materials).

- **Solid angle** of each triangle: Van Oosterom and Strackee formula, tan(Ω/2) = |a·(b×c)| / (|a||b||c| + (a·b)|c| + (a·c)|b| + (b·c)|a|), exact for any triangle.
- **Open fraction** (`frazioneAperta`): what isn't covered by solid triangles. Two numbers:
  - geometric, 1 − Ω_wall / 4π (`frazioneAngoloSolidoAperta`): informational only;
  - weighted with the bulb distribution: the light that leaves **at once and without attenuation**. A spotlight aimed at the mouth of a cylinder leaves almost entirely, even if the mouth is a small part of the solid angle.
- Directions not covered (the top and bottom mouths, holes without triangles) count as open, like `aperto` triangles.
- From the project's shade the wall already arrives with the pattern holes as `aperto` triangles, the relief thickness per triangle and the holder spider (section 10).
- If the wall overlaps itself as seen from the bulb (folds, deep ribs) the sum of the weights exceeds 1: it is rescaled to 1, because each ray crosses the wall only once (approximation).

## 5. Internal bounces: integrating cavity

For each band (`simulaParalume`):

1. **Direct**: the fraction of flux that sees an opening leaves at once.
2. **First hit**: on each triangle, at the true angle of incidence, a part T goes through, a part ρ comes back inside, the rest is absorbed.
3. **Cavity**: the light that came back inside (r₁) becomes diffuse and uniform, as in an integrating sphere. At each bounce a fraction fₐ finds an opening; the rest hits the wall, where the average diffuse balance over the area applies (T_d, ρ_d).
   - **fₐ is the area share of the openings** on the cavity surface (`frazioneAperturaCavita`), like the port fraction of an integrating sphere (source `goebel-1967-sfera`): fₐ = (A_holes + A_mouths) / (A_holes + A_mouths + A_wall). Bounce light starts from the wall, not from the bulb: that is why the solid angle seen from the bulb isn't used (it was used earlier). In an open cylinder 160 × 220 mm the open solid angle is 0.19, the area share 0.27 and the exact view factor from the wall to the mouths 0.33: the area is much closer.
   - **Mouths** (`areaBocche`): edges used by only one triangle are the free edge of the surface; each loop of edges is a mouth, and its area is the magnitude of the vector area ½ Σ p × q (exact for a flat loop). So triangles must be consistently oriented and share vertices. Holes are the `aperto` triangles.
   Summing the geometric series:

   output from bounces = r₁ · (fₐ + (1 − fₐ)·T_d) / (1 − (1 − fₐ)·ρ_d)

**Energy conservation.** Since T_d + ρ_d ≤ 1, the factor (fₐ + (1 − fₐ)T_d) / (1 − (1 − fₐ)ρ_d) doesn't exceed 1; since T + ρ ≤ 1 on each triangle, the total doesn't exceed the input flux. The test checks it on 200 random shades.

## 6. Results

`simulaParalume(sorgente, triangoli, materiali)` returns:

- `flussoIngressoLm`, `flussoUscitaLm`, `perdita` (input flux, output flux, loss 0–1);
- `ripartizioneLm`: direct, transmitted at first pass, output after bounces, absorbed (the sum is the input flux);
- `frazioneAngoloSolidoAperta`, `frazioneFlussoAperta`, `frazioneAperturaCavita` (fₐ of the cavity);
- `fattorePerBanda`: output / input in each band;
- `cavita`: rescaling of the weights and, per band, diffuse light hitting the wall and light leaving the openings after bounces (fractions of the input), for the gobo (section 7);
- `colore`: XYZ of the filtered spectrum (spectrum × factor of its band), chromaticity, CCT with Δuv, on-screen colour;
- **luminance** of the outer surface (cd/m²), treated as Lambertian: L = transmitted flux / (π · area). Average over the whole wall and maximum on the brightest triangle. The transmitted flux of a triangle is its first pass plus its share (by area) of the bounce light. Holes don't count: there you see the bulb.

Usage example (the meshes come from the geometry worker):

```ts
const spettro = spettroLampadina({ cctK: 2700, coloreRgb: null, bianco: 0 });
const r = simulaParalume(
  { flussoLm: 806, spettro, posizioneMm: [0, 0, 60], distribuzione: distribuzioneIsotropa },
  triangoli, // TriangoloParalume[]
  [
    {
      indiceRifrazione: INDICE_RIFRAZIONE_PLA,
      alphaPerMm: bandeUniformi(0.5),
      riflettanzaInfinita: bandeUniformi(0.8),
    },
  ],
);
```

## 7. Gobo: transmission cubemap

The shadows and colours the shade casts into the room (specification, "Projection of the shade's shadows") come from a **cubemap seen from the centre of the bulb**, used as a gobo for the scene's point light. Code: `mappaTrasmissione` and `filtroRgbMappa` in `src/physics/gobo.ts` (pure functions), shader in `src/render/shaders/gobo.glsl`, connection to the scene in `src/render/{goboParalume.ts, useGoboParalume.ts, MaterialeGobo.tsx}`. Tests in `tests/gobo.test.ts`.

**What a texel contains.** For the texel's direction d and each band, the intensity leaving the shade divided by that of an **isotropic** bulb with the same flux (Φ/4π). It is 1 everywhere for an isotropic bulb without a shade; for a bare bulb with distribution D it is 4π·D(d): the bulb's beam is already inside the map.

**How it is calculated** (same inputs as the results panel, `ingressoLuce` in src/steps/risultatiProgetto.ts):

1. From the centre of the bulb one ray per texel is cast and the nearest solid triangle is found (sign test of the three triple products; to avoid testing every triangle, they are first distributed into a coarse 8 × 8 per face cubemap according to their angular cone).
2. **No triangle** (mouths, `aperto` triangles): G = 4π·D(d), unobstructed direct light.
3. **Wall**: G = 4π·D(d)·T(θ) of the first pass, with T from the wall balance (`bilancioParete`, Fresnel + Kubelka-Munk, section 3) at the true angle of incidence between d and the triangle hit; with the same weight rescaling as `simulaParalume` if the wall overlaps itself.
4. **Bounces** (section 5): the totals per band come from `simulaParalume` (field `cavita`: diffuse light hitting the wall and light leaving the openings after bounces). What leaves through holes and mouths is spread uniformly over the solid angle of the openings; what goes through the wall is spread over the wall directions in proportion to the diffuse transmission T_d of the triangle hit (a darker AMS band glows less). The sums use the exact solid angle of each texel (∫ ds dt / (1 + s² + t²)^(3/2), which over the cubemap gives 4π): the bounce energy comes back exactly.
5. **Conservation.** The average of the map over the sphere, weighted with the solid angle, is the output factor of the shade (`fattorePerBanda`), apart from the discretisation of direct light: the test checks it within 3% on cylinders, a cube and a 120° beam.

**Colour** (`filtroRgbMappa`). The 8 bands become linear RGB (sRGB primaries, D65 white, with `culori` as in `coloreSchermo`): the bulb spectrum filtered texel by texel, divided channel by channel by that of the bare isotropic bulb. The result is a **filter**: the scene light keeps the bulb's colour (step 3) and is multiplied by the filter, which is 1 without a shade. A channel the bulb hardly emits (below 10⁻⁴ of the strongest) takes the ratio of the Y luminances.

**In the scene.** The cubemap (64 × 64 per face, half float, linear filter; faces and texel orientation following WebGL's cubemap convention, also checked on the GPU) is injected into the room's `MeshStandardMaterial`s with `onBeforeCompile`: in three.js's point-light loop the light colour is multiplied by the texel in the bulb → point direction, brought into the shade's frame (the lamp rotation is removed; the scene carries the shade with (x, y, z) → (x, z, −y)). Then three.js applies the point light's shadow map: **furniture**, base and stem cast shadows; the shade doesn't, because its shadow is the gobo.

**When it updates.** Only when the shade wall (from the worker), the material or the bulb and its settings change. Moving or rotating the lamp only changes the shader uniforms. Without a bulb, without a material with TD or with an imported model there is no gobo and the light stays simple.

**Limits.**
- The wall transmits diffusely (section 3), but the gobo sends the light transmitted from each point in the bulb → point direction: shadows come out sharper than in reality. Fine at a distance from the shade (the room), less so close to the lamp.
- Pattern holes, relief and holder spider are in the physical wall (section 10): the gobo shows the hole design.
- A ray crosses the wall only once (the nearest triangle), as in the balance.
- 64 texels per face: about 1.4° per texel at the centre of a face; smaller details are lost (at 2 m about 5 cm per texel).
- The map is calculated in a Web Worker (section 10, "Cubemap in the Web Worker").
- The scene intensities remain a display scale: the real lux are those of section 8.
- Point source also for the flat LED kit, which is as wide as the disc (section 17): its real shadows are much softer. With the diffuser the light coming from it is blurred (section 18).

## 8. Room illuminance

Code: `calcolaIlluminamento` in `src/physics/illuminamento.ts` (pure function), run in the Web Worker `illuminamento.worker.ts` through `clienteIlluminamento()` (`clienteIlluminamento.ts`: one calculation at a time, intermediate requests end `superata`, as for the geometry). Tests in `tests/illuminamento.test.ts`.

**Room.** An empty box in the frame of src/render/stanza.ts (m; origin at the front-left corner of the floor, x to the right, y towards the back, z up). Lambertian surfaces with the project's luminous reflectance (walls, ceiling, floor). **Absolute** (u, v) coordinates of each surface: floor, ceiling and work plane (x, y); front and back walls (x, z); left and right (y, z). These are not step 5's "seen from inside" coordinates: the conversion is done at the boundary.

**Source.** Centre of the bulb in the room, lamp rotation around the vertical (`stanza.lampada.rotazioneDeg`: the room sees the shade rotated by +a, counter-clockwise seen from above), bulb lumens Φ and cubemap G (section 7). Intensity in direction d of the shade: I(d) = Φ/4π · Σ_b q_b G_b(d), with q_b the lumen shares per band (`quotaLumenPerBanda`). The cubemap already contains the bulb distribution (distribuzione.ts) and the shade losses; for a bulb without a shade `mappaDaDistribuzione(D, lato)` gives G = 4π·D. The nearest texel is read.

**Openings.** Open windows and doors are wall rectangles with a `riflettanza`: that part of the arriving light returns to the room, the rest leaves (`lumenUsciti`). A closed door is wall. Which reflectance to give glass, curtains and shutters is decided by whoever prepares the input, with sourced data: while missing, 0, i.e. all arriving light leaves.

**Calculation.**
1. **Cells**: each surface is divided into cells of about `latoCellaM` (default: about 1200 cells in total, minimum 5 cm), with the edges of the openings on cell edges: the opening area is exact.
2. **Direct on the cells**: light is sent along the directions of a fine cubemap (each map texel subdivided to at least 128 per side), each with its exact solid angle, and summed on the cell where the ray leaves the box. The sum over the cells is exactly Φ·Σ q_b·(average of G_b over the sphere), i.e. the light that left the shade.
3. **Interreflections** (simplified radiosity): view factors from the centre of each cell with 32 × 32 rays distributed as cos θ (cells equal in r² and φ, one ray at the centre): the factor towards a cell is the fraction of rays hitting it. Each row sums to 1 (closed room), so reflected light is fully redistributed. Reflected light (ρ·H) is "shot" bounce after bounce until a bounce carries less than 10⁻⁷ of the emitted light (at most 500 bounces).
4. **Grids** (step `passoGrigliaM`, default 0.1 m; points at the centre of equal cells): floor, work plane at `altezzaPianoLavoroM` (facing up and transparent: it doesn't shadow the floor) and the four walls. The `escluso` mask marks points not to use: on the walls those on openings; on floor and work plane those inside the lamp's `ingombri` (vertical cylinders of base and shade prepared by `ingombriLampada` in src/render/ingressoStanza.ts; a plane counts if its height cuts the cylinder, with 5 mm tolerance). Under the lamp body light doesn't arrive and the source is a few centimetres away, where the inverse-square law doesn't hold (with the floor lamp the floor "maximum" used to be 3072 lx at a point inside the base).
   - **direct**: E = I(d)·cos θ / r² (`illuminamentoPuntiformeLux`), zero if the lamp is behind the surface;
   - **indirect**: average, over 16 × 16 hemisphere rays distributed as cos θ, of the exitance M = ρH/A of the cells seen. For a Lambertian surface L = M/π and E = ∫ L cos θ dω, which with rays distributed as cos θ is the average of M.

**Balance** (`bilancio`): emitted = absorbed + left + not distributed, exact by construction (Σ D = Σ (1 − ρ)·H + Σ ρ·last bounce). `superfici` gives the direct and total flux arriving on each surface, useful for summaries.

Time (Node, room 5 × 4 × 2.7 m, step 0.1 m, cubemap 64): about 0.2 s.

**Limits.**
- **Furniture** doesn't cast shadows or reflect; the lamp (shade, base, stem) doesn't block reflected light.
- **Near field**: direct light treats the lamp as a point. It works well at distances of at least about 5 times the shade size; closer (e.g. the floor just outside a floor lamp) lux are only indicative. Points inside the lamp's footprint are excluded.
- View factors from the centre of the cells: approximate near corners; reciprocity A_i F_ij = A_j F_ji isn't enforced (energy conservation is).
- Grey reflection: a single reflectance number per surface, wall colour doesn't tint reflected light.
- Window glass partly reflects light: in the app the openings' `riflettanza` is given by `src/render/ingressoStanza.ts` (section 9); curtains and shutters aren't considered yet.
- The cubemap has finite resolution (nearest texel): with 64 texels per face, on the axis of a 60° beam the error is below 0.2%.

Tests (`tests/illuminamento.test.ts`):

| Case | Expected |
| --- | --- |
| Black room, isotropic source | at every point of floor, work plane and walls Φ/4π · cos θ / d² (inverse-square law), no indirect; under the lamp Φ/(4π h²); all light reaches the surfaces and is absorbed |
| Grid and cells | average lux × floor area = direct flux on the cells within 2% |
| 60° beam | on the axis E = Φ·D(axis)/h² within 0.2%; ceiling almost dark |
| Random cubemap with band shares | emitted light = Φ·Σ q_b·average_b |
| Rotation | +90° moves the light from +x to +y |
| Window in a black room | lumens left = Φ·Ω/4π (exact Ω, Van Oosterom) within 1%; reflectance 1 → nothing leaves; with light walls more light leaves |
| Closed room with uniform ρ | total arriving light Φ/(1 − ρ) (series of bounces); indirect on the floor within 15% of the room average |
| Work plane above the lamp | zero direct, indirect from ceiling and walls |
| **Conservation** | 12 random rooms (dimensions, reflectances, openings, beams, rotations): emitted = absorbed + left + not distributed, total direct = emitted, lux finite and ≥ direct |
| Worker client | only the last pending request, errors reported |

## 9. Glass, lux summary and heatmap

### Glass

Code: `src/physics/vetro.ts`. Data: refractive index of clear soda-lime window glass n = 1.523 at 589 nm (`INDICE_RIFRAZIONE_VETRO`, source `refractiveindex-vetro-sodocalcico-rubin`).

- **One face** (Fresnel, unpolarised light = average of s and p): r = ((n − 1)/(n + 1))² ≈ 4.3% at normal incidence, more at an angle, 100% at grazing incidence.
- **Several faces**: panes are much thicker than the coherence length of light, so multiple reflections add up in intensity. Without absorption, m equal faces reflect R = m·r / (1 + (m − 1)·r) (Stokes), calculated separately for s and p. Single glazing = 2 faces, double = 4, triple = 6.
- **Diffuse light** (the light reaching the window from the walls, from all directions): average over the hemisphere weighted with cos θ, R_d = ∫ R(θ) d(sin² θ). This is what enters the lux calculation as the opening's `riflettanza`.

| Glazing | Panes | R at normal incidence | R for diffuse light |
| --- | --- | --- | --- |
| single | 1 | ≈ 8.2% | ≈ 15% |
| double | 2 | ≈ 15% | ≈ 24% |
| triple | 3 | ≈ 21% | ≈ 29% |

(Values calculated with the formulas above, rounded.) **Limits**: glass absorption neglected (clear glass absorbs little); modern double and triple glazing often has low-emissivity coatings that change reflection and transmission, not considered; curtains and shutters don't have a sourced reflectance yet: light hitting them counts as leaving.

**Lamp reflection** (`src/render/RiflessiVetri.tsx`): at night it is dark outside and glass acts as a weak mirror. The scene draws a mirrored copy of the lit shade behind the plane of each pane (windows with glass and closed doors with glass), with the glow colour × R at normal incidence × a display gain (4: the screen can't show how much brighter the shade is than the room). The reflection is clipped by the eye → glass edges pyramid, so it is seen only through the glass and only from inside; curtains and shutters, which are in front, cover it.

### Input from the project

`src/render/ingressoStanza.ts`: bulb centre = lamp position and height (`posizioneLampada`) + shade height + half its height, like the scene's point light; cubemap and lumens from the gobo (`useMappaParalume`, calculated only once for gobo and lux); openings brought back inside the walls (`limitaApertura`) and converted to absolute coordinates; closed doors excluded. The calculation runs in step 6 (`src/render/useIlluminamentoStanza.ts`) and the result goes into the `useIlluminamento` store.

### Lux summary

Code: `src/physics/riepilogoLux.ts`.

- `statisticheLux(griglie)`: **average** lux (weighted with cell area, so different grids such as the four walls can be merged), **minimum**, **maximum** and **uniformity** U₀ = minimum / average. `escluso` points (openings, under the lamp) don't count; in the heatmap they stay transparent and their values don't enter the interpolation of neighbouring pixels.
- `riepilogoIlluminamento(risultato, tipi)`: statistics of floor, work plane, walls (together and one by one), lumens lost through each opening and in total through windows and doors, with the share of the lumens that left the shade.

### False-colour heatmap

Code: `src/render/scalaLux.ts`, `src/render/HeatmapStanza.tsx`, legend `src/ui/LegendaLux.tsx`. **Fixed** scale with 9 bands and limits 2, 5, 10, 20, 50, 100, 200, 500 lx (1–2–5 series, almost uniform on a log scale). Colours: 9 samples of the **viridis** map (CC0, credited in `credits.manual.json`), with always increasing lightness: readable by people with colour-vision deficiencies and in black and white. Lux are interpolated bilinearly between grid points (4 pixels per cell), then each pixel takes the colour of its band. The ceiling has no grid and no heatmap.

Tests (`tests/notte.test.ts`):

| Case | Expected |
| --- | --- |
| Face at normal incidence | ((n − 1)/(n + 1))²: 4% with n = 1.5, 4.3% with soda-lime glass; n = 1 → 0; grazing → 1 |
| Stack of panes | Stokes formula; more panes reflect more; diffuse light more than normal |
| Hemispherical average of one face, n = 1.5 | 0.0918 (known value) |
| Statistics | weighted average, minimum, maximum, U₀; openings excluded; grids of different area; dark → U₀ zero |
| Summary of a real calculation | lumens lost through windows + doors = left in the balance |
| Scale | contiguous bands, ends #440154 and #fde725, increasing luminance, limits included at the bottom |
| Input | conversion of openings for each wall, closed doors excluded, source inside the room |
| Geometry | heatmap facing inwards, symmetric mirror, reflection clipped only through the glass and only from inside |

## 10. Physical wall: holes, relief and holder

Earlier the wall passed to the physics was the inner surface **before** subtracting the holes: gobo, lux and the results panel saw a solid wall, of uniform thickness and without a spider. Now the geometry worker builds a complete physical wall (`src/geometry/pareteFisica.ts`, called by `pipeline.ts`) and sends it as triangles: `posizioni` (9 numbers per triangle), `spessoriMm` and `aperti` per triangle (`PareteFisica` in src/geometry/tipi.ts). `triangoliParete` (src/steps/risultatiProgetto.ts) converts them into the `TriangoloParalume`s of section 4, with the material of the AMS band from the height of the centroid. The physics (sections 4–7) doesn't change: it just receives more triangles, some `aperto`.

**Pattern holes: exact clipping.** On the surface grid (coordinates s = point index around the turn, t = ring index) each hole is a **convex polygon**: the pattern outline in mm divided by the outer turn at the hole's height and by the height, as `src/geometry/fori.ts` places it on the wall (`foriSullaGriglia`). Each grid quadrilateral is split into the usual two triangles; in each the map to 3D is linear, so hole edges stay straight. Each triangle touched by a hole is clipped with the hole's sides (Sutherland–Hodgman): the piece inside becomes `aperto`, the rest is split into convex pieces, one per side. A triangle that doesn't touch any hole stays whole, so the wall grows only along hole edges.

- **Area**: clipping is exact, so the open area is that of the holes brought onto the inner surface. On the inner surface a hole is narrower than on the outer one in the ratio of the radii (the hole prism follows the normal): for the default cylinder (radius 80 mm, wall 1.6 mm) 2% less.
- **Shared vertices**: mouths (section 5) are recognised by free edges, so points shared by two triangles must have the same coordinates. Each point is calculated with the weights of the four quadrilateral vertices always summed in the same order, and the crossing of a side with a hole edge always from the same end: the two triangles on either side of an edge find the same point. Where a piece has a vertex in the middle of another's side (T-vertex) aligned "free edges" remain, with zero vector area: they don't change the mouths.
- **Seam**: a hole crossing the seam of the turn is also used shifted by ± one turn.
- Holes are placed on the grid of the inner surface with the same s, t coordinates the hole prism uses on the outer one: for round shapes it is the same direction (radial); on very angular sections the offset is a fraction of the thickness.

**Relief.** The thickness of each triangle is that of the wall at its centroid, interpolated from the grid points (the same as the inner surface) and rounded to 0.01 mm (`PASSO_SPESSORE_MM`): diffuse-light balances are calculated once per distinct thickness, and 0.01 mm is well below print accuracy.

**Holder.** The spider (dimensions from `pianoCrociera` in src/geometry/attacco.ts, the same as the solid) is a **flat disc in the plane of the bottom ring** (or top, for pendants) of the inner surface, made of fan triangles from the centre to the ring points, in the opposite direction to the wall triangles on the same edge. Convex shapes are applied in order: with ventilation the disc starts open and arms (rectangles) and hub (64-sided polygon) close it; without ventilation it starts solid; the central hole for the thread or the cable passage reopens it. Thickness: that of the spider. Since the disc uses the ring points, the covered mouth is no longer a free edge: light passes only through the real openings.

- **Limits**: the disc is at the ring's height, not at the height of the spider's top face (usually 4 mm higher). The central hole is open, but in reality it is occupied by the holder and the bulb cap. The LED strip column isn't there: for strips the source is a point on the axis anyway (section 1).

**Cubemap in the Web Worker.** With holes and relief the wall has from thousands to tens of thousands of triangles. `useMappaParalume` (src/render/useGoboParalume.ts) checks at once whether the light can be calculated (`motivoSenzaLuce`) and sends the calculation (`ingressoLuce` + `mappaTrasmissione`) to the worker `src/render/mappaParalume.worker.ts` through `clienteMappaParalume.ts`: one calculation at a time, intermediate requests end `superata`, the map comes back by transferring the buffer. While the worker is busy the previous map stays; the first time the reason is `geometria`. Whoever uses the map (gobo and lux) receives the same `MappaParalume`. The results panel still runs `simulaParalume` on the main thread (without the cubemap).

**Times** (Node, cubemap 64 × 64 per face, including triangle conversion and `simulaParalume`; `tests/parete-fisica.test.ts`):

| Shade (default, preview quality) | Triangles | Cubemap |
| --- | --- | --- |
| Voronoi, 80 holes | 7,223 | 86 ms |
| Voronoi + relief (2 mm step) | 82,408 | 457 ms |

The geometry pipeline with Voronoi takes about 0.54 s in preview, building of the physical wall included (measured in Node).

Tests (`tests/parete-fisica.test.ts`):

| Case | Expected |
| --- | --- |
| Cylinder with a rectangle and a rhombus (sides halfway across cells and oblique) | open area = hole area (6 digits); hole on the seam; open + solid = wall without holes |
| Same cylinder | mouths = the two end rings: the piece vertices match |
| **Cubemap with known holes**, almost black wall | every texel not straddling an edge is open exactly if its ray (calculated by hand on the 48-sided cylinder) passes through a hole or a mouth; over 90% of the texels checked |
| Voronoi, grid, hexagons from the pipeline | open area = Σ hole area × inner radius / outer radius, within 1% |
| Voronoi against a solid shade | more lumens out (over 5%) and more open solid angle |
| Relief with a half-black, half-white image | thicknesses between 1.6 and 3.6 mm, rounded to 0.01 mm, changing around the turn |
| E27 spider with and without ventilation | disc = ring area; only the top mouth remains; thickness 4 mm; without ventilation only the thread hole is open; with the solid disc less light leaves |
| Cubemap in the worker | times above; the client keeps only the last request |

## 11. Sun

Code: `src/physics/sole.ts`, `src/physics/ombraSole.ts`, glass transmission in `src/physics/vetro.ts`; scene in `src/render/{useSole.ts, luceSole.ts, shaders/sole.glsl, clienteOmbraSole.ts, ombraSole.worker.ts}`. Tests in `tests/sole.test.ts`.

### Where the sun is

- **Position**: `suncalc` (MIT, already a dependency) gives altitude (degrees, with atmospheric refraction) and azimuth (degrees clockwise from north) for an instant and a location (`posizioneSole`).
- **Time**: the simulation saves the date and minutes from midnight in local time; `istanteLocale` reads them in the **device's time zone**, because the project doesn't know the location's time zone (no time-zone database). For a room in another time zone the time is the device's.
- **Direction in the room** (`direzioneSoleStanza`): the front wall faces outwards (−y) with azimuth `orientamentoNordDeg`; a larger azimuth is more clockwise seen from above. With a = orientation − azimuth and h the altitude: d = (sin a · cos h, −cos a · cos h, sin h). On the floor it matches `direzioneAzimut` of step 5's compass (test).

**Check** (sourceId `noaa-gml-posizione-sole`): in Rome (41°54′ N, 12°29′ E) the NOAA solar calculator gives 71.54° on 21 June 2026 at 13:11 (summer time; solar noon according to `timeanddate-roma-mezzogiorno-solare`) and 24.69° on 21 December 2026 at 12:08. suncalc gives the same values within 0.1° (azimuth within 0.5°).

### How much light it brings

- **Normal illuminance with a clear sky** (`illuminamentoSoleNormale`): E = E0 · e^(−K0·m), with E0 = 136,700 lx and K0 = 0.2302 (Nurick 2014, `nurick-2014-illuminamento-sereno`) and the Kasten and Young (1989) air mass, m = 1 / (cos z + 0.50572 · (96.07995° − z)^(−1.6364)) (`kasten-young-1989-massa-aria`). At the zenith about 108,000 lx. With an **overcast sky** direct light is zero (the sun isn't visible); sky light is in section 12.
- **Glass** (`trasmissioneVetro`): a clear 4 mm float pane transmits 91% at normal incidence (`glastroesch-eurofloat-dati`); removing the two Fresnel reflections (≈ 8.2%; the source says 8%) leaves an internal absorption τ ≈ 0.991 per pane. For glazing of k panes at angle θ: T(θ) = (1 − R_stack(θ)) · τ^k, with R_stack the Stokes reflection of section 9. At normal incidence: single 91%, double ≈ 83%, triple ≈ 77% (calculated); less at an angle, zero at grazing. Double and triple are identical clear panes: **no insulated-glazing data was read**, low-emissivity coatings not considered.
- **Openings** (`apertureSole` in src/render/ingressoStanza.ts): windows with their glass, open doors (free opening, T = 1), closed doors with glass. Only the part not covered by the shading (`parteLiberaOscurante` in src/render/stanza.ts: the strip between curtain panels, the part below the shutter): **closed curtains and shutters are opaque**, because there is no sourced figure on fabric transmission. Closed doors without glass are wall. `passaggiSole` gives each opening the transmission at the current angle, zero if the sun is on the other side of the wall.
- **Direct light at a point** (`luxSoleDiretto`): from the point the ray towards the sun is followed to the edge of the box; if it leaves through an opening, E = En · T · cos θ (θ between ray and surface normal), otherwise zero (solid wall or ceiling). `lumenSoleEntranti` = Σ En · T · area · cos θ_opening: the test checks that lux integrated over the floor give these lumens within 1%.

### Shade shadow

The sun is a directional light: the shade's shadow doesn't need the cubemap (which looks from the centre of the bulb) but an **orthographic map** (`mappaOmbraSole`). The shade wall is projected onto a plane perpendicular to the rays through the centre of the bulb, in a square with half-side equal to the projected footprint (+1%), with 128 × 128 texels. Each solid triangle is rasterised on the texels it covers (edge rule, so texels on shared sides aren't counted twice) and multiplies the texel by the first-pass transmission T(θ) per band (`bilancioParete`, section 3), with θ the angle between rays and triangle: a ray crossing two walls gets T₁·T₂. Holes and mouths let everything through. The 8 bands become an RGB filter with `filtroRgbMappa` (section 7) and a uniform spectrum (illuminant "E"): the filter only says how the shade tints the light. The map is calculated in the Web Worker `ombraSole.worker.ts` (13 ms with 2,679 triangles, in the browser) whenever the sun direction seen from the shade or the wall changes; it exists even with the lamp off (`pareteLuce` in src/steps/risultatiProgetto.ts doesn't need the bulb).

### In the scene

In step 6, in "day" mode, with latitude and longitude set and the sun above the horizon (`useSoleStanza`):
- a **directional light** from the sun towards the centre of the floor, with display intensity 3 per 100,000 lx and the shadow map for furniture, base and stem; ambient light uses the light palette (`ambienteScena`);
- the **shader** `sole.glsl`, injected into the room materials (`MaterialeGobo`, together with the gobo), multiplies the directional light by the transmission of the opening through which the point → sun ray leaves the room (at most 16 openings) and, for points behind the lamp relative to the sun, by the shade shadow map. Walls and ceiling don't enter the shadow map: what the sun reaches is decided by the shader with the room dimensions.

Checked in the browser (Rome, front facing south, window 1.6 × 1.6 m at 0.6 m from the floor, double glazing): on 21 December at 12:08 the sun patch is as wide as the window and goes from about 1.3 m from the window to the back wall, with the reddish shade shadow towards north; on 21 June at 13:11, with the shutter halfway, it is a strip between about 0.2 and 0.47 m from the window; with the front facing north there is no sun.

**Limits.**
- Direct sunlight is in the grid lux and in the interreflections: see section 12.
- Furniture and lamp don't cast shadows in `luxSoleDiretto` (only in the scene, with the shadow map).
- The sun is a point: no penumbra (the sun's disc is about 0.5° wide).
- Shade shadow: only light remaining in the ray is counted; what the wall scatters after crossing it isn't added. The shade itself, in the scene, is lit by the sun even when it is in the shadow of the walls (its material doesn't receive the sun shader).
- Device time zone, not the location's; Earth–Sun distance (±3.4%) not considered; Nurick's clear atmosphere: in cities the real illuminance can be lower.

Tests (`tests/sole.test.ts`):

| Case | Expected |
| --- | --- |
| Rome, 21 June and 21 December 2026 at solar noon | altitude 71.54° and 24.69° (NOAA) within 0.1°, azimuth within 0.5° |
| Direction | sun in front of the front wall → −y; zenith → +z; on the floor equal to step 5's compass |
| Air mass and illuminance | ≈ 1 at the zenith, ≈ 38 at the horizon; E0·e^(−K0·m); zero at night and with overcast sky |
| Glass | single = 91% at normal incidence; double < single, triple < double; less at an angle, zero at grazing |
| Window in a room | patch only where the ray leaves through the window; wall on the other side from the sun: nothing; integrated lux = lumens entered within 1% |
| Openings from the project | free part + shading = opening; absolute coordinates; doors and shading closed |
| Shadow | cube with the sun overhead: T(0)² inside the footprint, 1 outside; slanted slab: T(40°); holes: no shadow; lamp rotation |
| Shader | injection into the directional-light loop; uniforms only for openings in the sun |

## 12. Sky and daylight factor

Code: `src/physics/cielo.ts` (sky models), daylight in `src/physics/illuminamento.ts` (same lux calculation as section 8), statistics in `src/physics/riepilogoLux.ts`; from the project to the input `ingressoGiorno` and `cieloAdesso` in `src/render/ingressoStanza.ts`. Everything runs in the lux Web Worker (`illuminamento.worker.ts`). Tests in `tests/cielo.test.ts` and `tests/giorno.test.ts`.

### How bright the sky is

CIE luminance distributions as written in the EnergyPlus Engineering Reference (`energyplus-engref-cielo-cie`), with φ the altitude of a sky point above the horizon:

- **Overcast** (Moon and Spencer 1942): L = Lz · (1 + 2 sin φ) / 3. The zenith is three times brighter than the horizon; it doesn't depend on the sun.
- **Clear** (Kittler 1965, CIE 1973): L = Lz · (0.91 + 10 e^(−3γ) + 0.45 cos²γ) · (1 − e^(−0.32 / sin φ)) / [0.27385 · (0.91 + 10 e^(−3(π/2 − φs)) + 0.45 sin²φs)], with γ the angle between the sky point and the sun and φs the sun's altitude. It equals Lz at the zenith; the area around the sun is the brightest.
- **Black ground**: below the horizon L = 0. Light reflected by the ground (and by buildings opposite) doesn't enter.

**Absolute values**: zenith luminance Lz from Radiance gensky (`radiance-gensky-luminanza-zenit`), in kcd/m²: overcast 8.6 · sin γs + 0.123; clear (1.376 · T − 1.81) · tan γs + 0.38 with turbidity T = 2.45. Zero with the sun below the horizon (twilight isn't modelled). The kcd/m² unit is deduced from the code (the file doesn't state it); with the sun at the zenith the overcast sky gives about 21,300 lx on the horizontal plane.

**Outdoor horizontal sky illuminance** E_h = ∫ L · sin φ · cos φ dφ dθ over the hemisphere (`illuminamentoOrizzontaleRelativo` gives E_h/Lz): for overcast exactly 7π/9 (≈ 2.443); for clear it is integrated numerically (90 × 180 midpoints).

**Checks** (independent of the source of the formulas): 7π/9 matches Radiance's factor 0.777778 · π; for clear, the numerical integral matches Radiance's `normsc`/F2 polynomial within 3% between 10° and 75° of sun altitude; the clear-sky denominator matches Radiance's F2.

### Daylight in the room

The openings are the sun's (section 11, `apertureSole`): the part not covered by curtain or shutter, with their glass (`trasmissioneVetro` at the ray's angle). The lux calculation (section 8) has three sources that bounce separately on the same view factors: the lamp, daylight now (chosen sky + sun) and an overcast sky with Lz = 1 for the daylight factor.

- **On the radiosity cells**: each opening is split into pieces (at most 0.1 m per side, at most 16 × 16); from each piece the 1024 hemisphere rays weighted with cos θ leave inwards, each with flux A · π · L(o) · T(θ) / N, where o is the direction opposite to the ray (towards the sky). The sun enters along its rays, 4 × 4 per piece, with flux En · T · cos θ · A (like `lumenSoleEntranti`). Daylight flux is conserved: entered = absorbed + left.
- **At the grid points**: direct from the sky = Σ L(w) · T(θa) · cos θr · A · cos θa / d² over the opening pieces (w from the point to the piece, θa the angle at the opening, θr at the receiving point); a piece closer than 3 sides is split again into 4 × 4. Direct from the sun = `luxSoleDiretto`. Plus reflected light, as for the lamp.
- **Sum**: `lux` = lamp (direct + reflected) + day; `luxGiorno` is the daylight part alone; `luxDiretti` stays the lamp's direct. The balance (`bilancio`, lumens lost through openings) stays the lamp's only; the day's is in `giorno`.
- **Lamp off by day**: the calculation is done anyway, without the lamp (`sorgente: null`).

### Daylight factor

DF = 100 · E / E_h, with E the indoor illuminance and E_h that of an unobstructed outdoor horizontal plane, **always with the CIE overcast sky** (definition): with Lz = 1 it is 100 · E / (7π/9). It doesn't depend on location, date, time or the chosen sky: it exists even without latitude and longitude. It is calculated on floor, work plane and walls (`fattoreLuceDiurna` of each grid, in %).

Check in the browser (room 4 × 4 × 2.7 m, walls and ceiling 0.8, floor 0.35, window 1.6 × 1.6 m at 0.6 m with double glazing): DF on the work plane average 4.9%, minimum 1.3%; Rome on 21 December at 12:08 with an overcast sky outside there are 9,080 lx; with a clear sky 7,460 lx from the sky plus 33,000 lx from the sun on the horizontal plane.

### Times

In the worker daylight takes the calculation from about 0.2 to about 0.5–0.7 s (room 4 × 4 m, one window, 0.1 m grids), because the direct sky contribution is summed over all pieces for each point.

### Limits

- Black ground and no outdoor obstructions (buildings, trees): the daylight factor is the sky component plus the internally reflected one.
- Closed curtains and shutters are opaque; glazing is clear panes (section 11). Frames aren't considered: the opening is all glass.
- Furniture and lamp don't cast shadows or reflect (as in section 8).
- Only two skies (clear and overcast, the "classic" types), no intermediate sky; Radiance's absolute luminances don't say which climate they apply to.
- Device time zone (section 11).

Tests (`tests/cielo.test.ts`, `tests/giorno.test.ts`):

| Case | Expected |
| --- | --- |
| Overcast | zenith 1, horizon 1/3; E_h/Lz = 7π/9 = 0.777778·π (Radiance) |
| Clear | 1 at the zenith for every sun altitude; brighter towards the sun; E_h/Lz within 3% of Radiance's polynomial |
| Zenith luminance | Radiance formulas; zero below the horizon |
| Unobstructed vertical surface, overcast | DF = 2/3·(π/4 + 2/3)/(7π/9) ≈ 39.6% (analytical integral) |
| Small window 0.1 × 0.1 m, black room | DF on the floor = L·T·cos θr·A·cos θa / d² / (7π/9) within 1%, without glass and with double glazing |
| Black room | daylight lux integrated over floor and walls = lumens entered, sky (overcast) and sky + sun (clear), within 3% |
| Interreflections | daylight entered = absorbed + left |
| Linearity | lux with lamp and day = lux of lamp alone + lux of day alone |
| DF | equal with or without `adesso`, with any sky; zero with shading closed |
| From the project | night → no daylight; without location only DF; sunrise and sunset in Rome on 21 December around the 12:08 solar noon; sun on the lamp only with the window towards the sun |

## 13. IES and EULUMDAT export

The lamp's calculated light is written as a photometric file, for use in DIALux evo or Blender. Code in `src/export/fotometria.ts` (shared grid), `ies.ts` (LM-63-2002) and `ldt.ts` (EULUMDAT); tests in `tests/export-ies.test.ts`.

**Where the light comes from.** From the gobo cubemap (section 7, the worker's `MappaParalume`): the intensity in direction d is I(d) = Φ / 4π · Σ share_b · G_b(d), as for the room (section 8). It already contains bulb beam, holes, wall, material and bounces. The cubemap is read with **bilinear interpolation** (like the GPU with the linear filter; past the edge of a face the neighbouring texel is on the adjacent face): with nearest-texel reading a 120° beam would be off by up to 4% per degree. The "original" flux is the sum of the texels weighted with the exact solid angle (`flussoLampadaLm`).

**Grid.** Axes as in the import (section 1): γ = 0° downwards, C0 towards +x, C90 towards +y. γ angles from 0° to 180° every 1°, C planes every 5°. Symmetry is recognised by comparing planes (equal if every intensity differs by at most 1% plus a thousandth of the maximum) and symmetric planes are written as averages:

- all equal → **rotational**, one plane;
- mirrored about C0–C180 and C90–C270 → **quadrants**, planes 0–90°;
- mirrored about C0–C180 → planes 0–180°;
- otherwise **none**: planes 0–360° in the IES file (360° = 0°), 0–355° in the LDT.

Symmetry only about C90–C270 isn't used: three.js's IESLoader reads it wrongly (it extrapolates below 90°), so that lamp is written complete. A cubemap respects mirror symmetries about x and y exactly, but not rotational symmetry: a round shade with sharp edges usually comes out as "quadrants".

**IES (LM-63-2002).** Keywords `[TEST]`, `[TESTLAB]`, `[ISSUEDATE]` (YYYY-MM-DD), `[MANUFAC] Lampalux`, `[LUMCAT]` and `[LUMINAIRE]` (project name), `[LAMP]`, `[OTHER] Simulazione Lampalux, non misurata` (simulated, not measured); `TILT=NONE`. Relative photometry: one lamp with the bulb's lumens, candela multiplier 1, so the intensities are the real candela and the resulting flux is what leaves the shade (the shade efficiency is their ratio). Type C, units metres, width, length and height = shade footprint along x, y and z. ASCII-only text (accents removed, other characters "?"), lines of 10 numbers, each block on its own lines (IESLoader requires it), CRLF line endings.

**EULUMDAT.** Same grid; intensities in cd per 1000 lm of the bulb; Isym from the symmetry (Mc = 1 if rotational); dimensions in mm; DFF (line 22) from the grid up to γ = 90°; LORL (line 23) = flux out / bulb flux; direct ratios for room indices at 0 (Lampalux doesn't calculate them); colour temperature and CRI "-".

**Accuracy (tests).** Read back with `src/import/ies.ts`, `src/import/ldt.ts` and IESLoader (which squares and normalises: the square root times the maximum is compared; it only fills the stored planes). Flux within 1% of the cubemap's; intensity at every grid node within 2% (minimum a thousandth of the maximum). Without a wall the file is the bulb distribution Φ · D(d).

## 14. Realistic rendering

The "Realistic" mode of the room preview uses three-gpu-pathtracer 0.0.27 (`src/render/realistica/PathTracerStanza.tsx`, loaded only when needed). It is an **image**, not a calculation: the numbers remain those of sections 7–12 (lux, DF). Pure functions in `src/render/realistica/scenaRealistica.ts`, tests in `tests/realistica.test.ts`.

**Units.** The path tracer scene is in photometric units, consistent with each other: bulb in candela, sun in lux, sky in cd/m². A Lambertian surface of reflectance ρ lit by E lux has luminance ρE/π, as in the lux calculation.

**Geometry.** The same meshes as the fast preview, copied with their position: shade with the **real holes** (the worker's geometry), support, room with window and door openings, furniture. The fast view's fake lights, the heatmap and other aids (`MeshBasicMaterial` materials) don't enter. Walls stay visible from one side only: from outside you look in as in the fast view, and from inside sky light enters only through the openings.

**Bulb.** A spotlight (`PhysicalSpotLight`) at the centre of the bulb, with a **radius** (extended source, soft shadows: a quarter of the bulb diameter, between 5 and 30 mm) and an **intensity profile** over the whole sphere (`iesMap`, 180 values from 0° to 180° from the axis): `profiloIntensita` derives it from `distribuzioneLampadina` (declared beam or the user's IES/LDT file, averaged over azimuth), intensity = maximum (cd/lm) × estimated lumens. Colour: the hue of `luceScena`, divided by its luminance (so the intensity stays in candela). The bulb glass is an emissive object that **casts no shadow**, with a luminance 20 times the room's typical one: it is there to look white, not to illuminate (the physical luminance would give scattered bright speckles). It is a small extra light that isn't counted.

**Shade.** A rough physical material (`MeshPhysicalMaterial`, `roughness` 1: light passing through is scattered), thin, letting light through with the filament's tint. `materialeParalume` starts from the same physics as the results: wall balance for diffuse light (`bilancioPareteDiffusa`, section 4) for each band, with the wall thickness (in vase mode the line width). From the transmittance per band (white light with a flat spectrum):

- **colour** = linear RGB of the transmitted light, divided channel by channel by that of white and brought to strongest channel = 1;
- path-tracer **transmission** t: a shadow ray crossing the wall passes each face with probability t and, entering, takes the mixed colour 1 − t + t·colour; with two faces the transmittance is t²·(1 − t + t·Y), with Y the colour's luminance. t is chosen (bisection) so that this is the **physical visual transmittance**.

Approximations: the wall reflection (1 − t, with the same tint) isn't calibrated on the physical reflectance; the relief (lithophane) is drawn with its geometric thickness but the material uses the nominal thickness; without TD the shade is opaque (as in the results, where light isn't calculated). With several colour zones colour and transmission are two textures along the height.

**Glass.** Transmission 1, smooth, with the grey colour of glass normal transmission (`trasmissioneVetro`, section 11). Curtains and shutters are opaque.

**Sun and sky (day, step 6).** Sun: directional light with the normal illuminance of section 11 (lux). Sky: 256 × 128 equirectangular environment map with the CIE luminance of section 12 (`luminanzaRelativaCielo` × `luminanzaZenitCdM2`), written in kcd/m² and multiplied by 1000 (the texture is half precision). The ground is black, as in the calculation. At night (or in step 5) no environment light and a dark background.

**Exposure.** Automatic: the typical luminance of the surfaces with the integrating-sphere formula, E = Φ / (A·(1 − ρ̄)), L = ρ̄·E/π, with Φ = bulb lumens plus, by day, the lumens entered through the openings (`risultato.giorno.lumenEntrati` of the lux calculation, if present), A the inner area of the room and ρ̄ the area-weighted average reflectance (limited between 0.05 and 0.95). `toneMappingExposure` = 0.5 / L (visual choice, three.js ACES curve). At night with the lamp off the image is black and the box says so.

**Samples and resolution.** One sample per frame (in tiles, 2 × 2 above 1.5 Mpx and 3 × 3 above 4 Mpx); the calculation stops at the chosen target (100–2000). The image is calculated at the chosen resolution (long side 1920, 2560 or 3840 px with the canvas proportions, 4K only on desktop) and shown scaled down in the canvas.

## 15. Light and circadian rhythm

Code: `src/physics/melanopico.ts`, eye-level grids in `src/physics/illuminamento.ts`, thresholds and heights in `src/data/presets/circadiano.json`, panel `src/steps/PannelloCircadiano.tsx`. It is an indication, not medical advice.

### Quantities (CIE S 026:2018)
- **Melanopic action function** s_mel(λ): official CIE table (`src/physics/data/cie-s026-melanopica.json`, sourceId `cie-s026-alpha-opic-dataset`), rows every 5 nm from the 1 nm file, without interpolation.
- **Melanopic ratio** (melanopic DER): DER = (∫ S s_mel / ∫ S V) / (∫ D65 s_mel / ∫ D65 V), with D65 from the CIE table (`cie-d65.json`, sourceId `cie-d65-dataset`). D65 is 1 by definition; the spectrum scale cancels out. The same analytical V(λ) (section "Eye and colour") is above and below, so its small error compensates and the constants 683 lm/W and K_mel,v^D65 aren't needed.
- **Melanopic EDI** = vertical illuminance at the eye × DER.
- Spectrum used: the one leaving the shade, `RisultatoParalume.spettroUscita` = bulb spectrum × output factor per band (the same as the colour of the output light).

### Where you look
- Eye heights: seated 1.2 m (Brown et al. 2022), standing 1.6 m (upper height of cylindrical illuminance in EN 12464-1:2021, from a Sonel summary: weak source, see sources.json).
- Horizontal grid with a 0.25 m step over the whole room, points inside the lamp footprint excluded. At each point the illuminance on a vertical plane is calculated (same `valuta` function as the grids: direct, reflected, sky, sun) looking horizontally in 5 directions (the 4 sides of the room and the lamp) and the brightest is kept: it is the most stimulating case.
- The panel shows average and maximum of the grid; the judgement uses the seated average.

### Thresholds (Brown et al. 2022, sourceId `brown-2022-raccomandazioni-melanopiche`)
Melanopic EDI at the eye on the vertical plane: evening (from at least 3 hours before sleep) at most 10 lx → "suitable for the evening", above → "stimulating"; daytime at least 250 lx; where you sleep at most 1 lx.

### Check
Black body at 3500 K: DER 0.623 against 0.62 from Esposito and Houser 2022 (sourceId `esposito-houser-2022-cct-melanopica`); 300 lx → 187 lx (source: 186). The black-body DER grows with CCT: 0.46 at 2700 K, 0.99 at 6500 K.

### Limits
- A single spectrum for all the lamp's light: light from the holes (bulb spectrum) and light through the wall (filtered) reach the eye with different spectra depending on direction; the average is used.
- Grey walls, ceiling and floor: reflected light doesn't change colour.
- Daylight counted as D65 (DER 1), also behind glass.
- No people or furniture; gaze direction always horizontal.

## 16. Recreate the shadow

The user chooses an image and where to see it on a wall of the room (wall, centre, width); Lampalux calculates the holes so that the bulb's shadow resembles the image. Code: `src/geometry/ombraInversa.ts` (pure functions), calculation in the geometry worker (job `ombra`, `ClienteGeometria.ricreaOmbra`, channel `ombra`). Tests in `tests/ombra-inversa.test.ts`.

**The result is a mask**, not new geometry: a greyscale image (1 = hole, 0 = solid wall) in the space of the unrolled shade, with the same coordinates as the image of the "image" pattern (column = u around the turn, measured like the ring's point index; row 0 = top edge of the band between the pattern margins). The worker encodes it as PNG and it becomes `pattern.immagineDataUrl`: geometry, printability, gobo (section 7) and lux (section 8) remain the usual ones. The "image" pattern draws it with its honeycomb halftone of teardrop holes: full hole where the mask is 1, no hole where it is 0 (with density 1 and one repetition).

### Method
1. **Mid-surface** (`superficieMedia`, `puntoSuperficie`): the geometry pipeline (profile, section, modifiers, thickness) at print quality; the point is the average of outer and inner surface (`puntoSullaGriglia` from src/geometry/superficie.ts, the same interpolation as the holes). In vase mode the outer surface.
2. **Inverse projection** (`proiettaSullaParete`): for each mask cell (4 pixels per mm on the widest turn, at most 2048 per side) the ray starts from the centre of the bulb (on the axis, at mid-height, like the scene light and `centroLampadaM`), passes through the mid-surface point, rotates with the lamp (counter-clockwise seen from above, as in illuminamento.ts) and meets the wall plane. If the point falls outside the wall the ray leaves through floor, ceiling or another wall (the room is a convex box and the bulb is inside): solid cell. Inside the image rectangle the grey is read (bilinear; the image is seen from inside the room, row 0 at the top); outside, solid cell.
3. **Penumbra**: the bulb isn't a point. A hole edge at distance Lp from the bulb casts on the wall, at distance Lw along the same ray, a blur d · (Lw − Lp) / Lp wide (similar triangles; d = the bulb's `sizeMm.d`). The median over the rays reaching the image is used and the image is blurred by that amount before sampling (three moving averages per direction, with the variance of a ramp as wide as the penumbra; dark outside the image). If, after the threshold, the blur changes more than 10% of the light part (`SOGLIA_DETTAGLI_PERSI`, a design choice) there is a warning (`ombra_penombra`). Without a diameter in the database there is no blur and a warning (`ombra_lampadina_sconosciuta`).
4. **Printability** (dimensions in real mm: around the turn a pixel is perimeter(h)/width, which changes with the profile; the u = 0/1 seam is continuous; above and below are the pattern's solid margins, which act as a "minimum solid wall band"):
   - threshold (`ombra.soglia`): light = hole;
   - ribs thinner than `costolaMinimaMm` (at least 2 lines): the parts of wall that a morphological opening with a disc of that diameter would remove are dilated by half a rib;
   - holes narrower than `FORO_MINIMO_MM` (3 lines) removed with an opening of the holes;
   - **islands** (components of solid wall, 4-connected, not connected to the margins): those smaller than a minimum hole (`AREA_ISOLA_MINIMA_MM2`) become hole; the others are connected with **bridges** `larghezzaPontiMm` wide. Distances in mm from the wall through the holes with Dijkstra (8-connected) starting from all components together; between two components the shortest connection passes through the pair of neighbouring pixels with different labels and minimum sum of distances; a minimum spanning tree (Kruskal) chooses one bridge per island with the smallest total length. Then another opening of the holes removes the scraps. Warning `ombra_ponti` with the number (`numeroPonti`); with `ponti: false` it only counts and warns (`ombra_isole`).
5. **Expected contrast** (`trasmissioneParete`, `contrastoAtteso`): the solid wall lets through T = Σ q_b · T_b of the light, with T_b from the wall balance at normal incidence (`bilancioParete`, section 3, read only) and q_b the lumen shares per band. Hole/wall contrast = 1/T; below `SOGLIA_CONTRASTO` = 3 (design choice: below 3:1 the design on the wall is hard to read, and bounces lower it further) a darker filament or more walls is suggested. After the gobo calculation, `contrastoSimulato` measures the ratio on the simulated shadow, bounces included.
6. **Comparison** (`ombraSimulata`, `confrontaOmbra`): the simulated shadow is the gobo cubemap read in the bulb → point direction of the rectangle (without the lamp rotation), with bands weighted by the lumen shares: intensity relative to the bare bulb, without inverse square and inclination, so only the design counts. Target and shadow are reduced to 32 × 32 (average of 4 × 4 readings per cell) and compared with Pearson correlation (mean 0, variance 1); below zero it is 0. It is an indicative percentage.

**Times** (default shade, mask 2011 × 760): about 0.5 s in the browser worker, PNG of about 44 kB for a circle.

### Limits
- **Halftone**: the "image" pattern puts one hole only at the centre of each cell (step `passoMm`, 6 mm by default): the shadow is made of dots of light, with a resolution of one cell; outlines and bridges finer than the cell aren't visible. The geometry worker reduces the pattern image to 512 px (src/geometry/decodificaImmagine.ts), more than enough for the halftone. For this reason, with the halftone, the mask's islands wouldn't really fall out: bridges serve the mask as a stencil drawing and stay useful if one day the mask is cut continuously.
- **Gobo cubemap at 64 texels per face** (about 1.4°): holes smaller than a texel are sampled at random. In the round-trip test with the circle the similarity is about 0.70 with the 6 mm step and drops to about 0.45 with 3 mm (0.75 with a 128 cubemap).
- **Penumbra with the glass diameter**: for filament bulbs the emitting part is smaller than the glass, so the estimated penumbra is cautious. The real blur of a round source isn't a moving average (slightly different shape, same width).
- **Farther wall**: the penumbra grows with the wall's distance as much as the projected image, so moving the wall away does **not** make the shadow sharper; a smaller bulb (G9, filament), a wider shade (hole edges farther from the bulb) or an image with less detail help.
- The ray starts from the centre of the bulb and crosses the wall once only: for shapes with overhangs or deep recesses part of the shade can hide another, and there the calculated hole doesn't let light through.
- The gobo sends the light transmitted by the wall in the bulb → point direction (section 7): the simulated shadow is sharper than in reality; room reflections (section 8) lighten the shadowed parts and aren't in the comparison.

Tests (`tests/ombra-inversa.test.ts`):

| Case | Expected |
| --- | --- |
| Known point | u = 0.25 at mid-height → (2 m; 1.2 m) on the back wall at 2 m; 10 mm higher → 10 · 2000 / 79.2 mm higher; opposite side on the front wall; ray towards the floor zero; 90° rotation |
| Vertical strip 0.4 m wide | holes only for \|u − 0.25\| ≤ atan(0.1)/2π (plus one pixel) and at the expected height; width at the bulb's height 2 · atan(0.1) of the turn within 2 pixels |
| Black image, no image, rectangle outside the wall | no holes and warnings |
| Noise | the opening with the minimum hole removes nothing; the wall opening with the minimum rib (minus half a pixel) removes less than 0.2% |
| Light ring | 1 island without bridges, 1 bridge and no island after; on the pipeline solid `isoleSospese` = 0 |
| Penumbra | d · (Lw − Lp)/Lp; 5 cm strips with 60 mm → warning; large circle with 3 mm → no warning |
| Contrast | T = 0.96² · e^(−αd) with n = 1.5; light wall → low, dark → no |
| Round trip | circle → mask → pipeline → cubemap at 64 → similarity > 0.6 (measured 0.70), a shifted circle at least 0.3 less, simulated contrast > 5 |
| Schema | migration 5 → 6 with `ombra: null` |
| Beyond the edge | wall at 0.3 m: image 0.6 m centred at 1.8 m → warning; 0.4 m centred at 1.2 m → none |

### Interface
Code: `src/steps/PannelloOmbra.tsx`, `src/steps/VistaParete.tsx`, pure functions in `src/steps/ombraProgetto.ts` (tests in `tests/ombra-progetto.test.ts`), recalculation in `src/app/useRicalcoloOmbra.ts`.

- **Image beyond the edge** (`oltreIlBordo`, warning `ombra_oltre_bordo`): the top and bottom edges of the shade (mid-surface at h = 1 and h = 0, 128 points) are projected on the wall; if within the image width the top edge falls below the top side of the image (or the bottom edge above the bottom side), that part receives the light leaving the opening and no hole draws there. Found during verification: with a table lamp on the floor and the image raised, similarity dropped from 54% to 7% without any warning.
- **Wall too close** (design choice, `ANGOLO_MASSIMO_DEG` = 45°): a corner of the image is seen from the bulb at more than 45° from the perpendicular to the wall. Direct light on a wall falls as cos³ θ (cos θ for the inclination, cos² θ for the distance): at 45° it is about a third of that in front of the lamp, and the design at the edges comes out dark and stretched.
- **Wall too far** (design choice, `FORI_MINIMI_IN_LARGHEZZA` = 12): halftone holes across the image width = width · Lp / Lw / step (median distances from the worker). Below 12 the design becomes a grid of a few dots (similarity is measured on 32 × 32). This isn't the penumbra: that has its own warning.
- **Night view of the wall** (`vistaNotturnaParete`): the whole wall seen from the front, with `ombraSimulata` over the whole wall multiplied by cos θ / d² (direct bulb light, like the scene), normalised to the maximum and with gamma 1/2.2. Without bounces and without other lights: it shows where the design falls, not the lux.
- **Similarity**: `confrontaOmbra(bersaglio, ombraSimulata(…, 64, 64 · height/width))` with the cubemap already calculated for the preview (`useMappaParalume`), as a percentage.
- **Expected contrast**: `contrastoAtteso(trasmissioneParete(main material, thickness, lumen shares))`; below 3:1 a warning with the advice (darker filament or thicker wall).
- **When it recalculates**: at the end of the gesture (`src/app/fineGesto.ts`: 400 ms of stillness and, if a pointer is still pressed, on release). The worker input doesn't contain the mask already written (`ingressoOmbra`), and a fingerprint of the input (in memory only) avoids recalculating the same thing; the mask is written into the project only if it differs, so reopening a project doesn't mark it as modified.

Browser test (light leaf on a black background 400 × 400, cylindrical shade Ø 240 × 200 mm, white PLA 4 mm, G9 halogen, floor lamp 1.2 m from the back wall, image 1 m wide centred at 0.6 m): lens-shaped mask of about 45 × 50 mm, simulated shadow as a group of leaf-shaped light dots (tips up and down), similarity 54%; the dark vein disappears in the 131 mm penumbra (warning, 10% of the light part changed).

## 17. Flat LED kit: flat source

The circular LED kit (holder `MODULO_LED`, schema in [database.en.md](database.en.md)) is a disc that emits from **one face only**; behind are circuit, magnets and driver. Code: `distribuzioneLambertiana` (src/physics/distribuzione.ts), `distribuzioneLampadina` and `sorgentePiatta` (src/steps/risultatiProgetto.ts), `sorgenteModulo` and `quotaSorgenteMm` (src/geometry/attacco.ts), `temperaturaModuloStimata` (src/physics/termico.ts). Tests in `tests/modulo-luce.test.ts`.

**Distribution.** Cosine law around the face normal, I(θ) ∝ cos θ, **cut off** at half the declared beam angle (`beamAngleDeg`, 160° for the LEDVANCE MAG LED RING P: cut at 80°) and zero behind the face. Normalisation: ∫ cos θ dΩ over the cone of half-angle θc = π sin² θc. Without a declared beam, or with 180° and more, the whole front hemisphere. The data-sheet angle is read as the total width of the emitted light (cut-off), not as the width at half intensity: a Lambertian source is already at half intensity at 60°, so a "half intensity" reading would make no sense for a beam beyond 120°. If the user imported an IES/LDT file for the kit, that is used (measured with the face downwards, γ = 0° towards −z), flipped (z → −z) if the face looks up.

**Face direction.** `versoLuce(attacco)` (src/geometry/attaccoModulo.ts): the one chosen for the insert (`attacco.luce`) or, if not chosen, towards the inside of the shade (up with the holder at the bottom and vice versa).

**Position.** Light starts from the **centre of the emitting face**, on the axis, at the height calculated with the same dimensions as the geometry: bottom of the insert (`quotaInserto`: resting against the ring from the inner side) + plate + disc thickness, or, with the light downwards, the upside-down insert (`quotaFacciaDisco`). It is no longer the shade's mid-height: this is used by the shade balance and the gobo cubemap (`ingressoLuce`), the scene light and realistic rendering (`MisureLampada.centroLuce`), the room lux (`preparaLux`, `ProgettoLux.quotaSorgenteMm`), the sun (`useUniformiSole`) and "recreate the shadow" (`scenaOmbra`). With a holder other than `MODULO_LED` (kit mounted in a way Lampalux doesn't draw) the source stays at mid-height, but still emits from one face only.

**Extended source.** The source diameter is that of the disc (`modulo.discoMm.d`), not the glass of a bulb:
- "Recreate the shadow" (section 16): the penumbra d · (Lw − Lp)/Lp uses the disc diameter, so it is wider than with an E27 (125 mm against 60 mm: about double). The disc is counted as if seen face-on from every hole (cautious: seen at an angle it looks narrower).
- **Room gobo (section 7): stays a point source.** The hole shadows cast by the scene are sharper than the real ones, much more than with a bulb. The results panel of step 6 tells the user (entry "Calculation simplifications", `passoSimulazione.risultati.luce.limiti.modulo`).
- Luminance: the physics doesn't use the bulb diameter for luminance (the calculated one is the shade's, section 6), so nothing changes.
- Realistic rendering: the path tracer's spherical light has its radius capped at 3 cm as for large bulbs.

**Thermal check.** The disc touches the insert, printed in the same material as the shade, so its temperature is compared with Tg like the wall (`controlloTermico`, field `modulo`):
- disc temperature = the data sheet's `maxTempC`, or a **cautious estimate** declared as such in the interface: T = T_amb + P / (h · A), with A = emitting face + disc edge (π d²/4 + π d · thickness), h and T_amb from the "Thermal check" section (5 or 10 W/(m²·K) depending on ventilation, 25 °C). The back resting on the insert doesn't dissipate (plastic insulates) and radiation is ignored. Example: 12 W, Ø 125 × 30 mm, with ventilation → about 75 °C; without → about 125 °C. Source: `lampalux-stima-termica` (low reliability);
- `modulo_sopra_tg` (problem) if the temperature reaches Tg, `modulo_vicino_tg` (caution) within the 10 K margin, with the advice to print the insert in PETG or, better, ASA and keep the ventilation. With the database filaments (PLA Tg 54–61 °C, PETG 69–70 °C) the LEDVANCE estimate with ventilation (about 71 °C for the 12 W, 62 °C for the 16 W, 59 °C for the 22 W) exceeds the PLA Tg, except the 22 W with the most resistant PLAs; the 12 W exceeds the PETG one too;
- external driver in the insert's closed housing (`MODULO_LED` holder integrated): always caution, `driver_vano_chiuso`, "check the allowed temperature in the driver's data sheet";
- for kits the `lampadina_sopra_tg` comparison (bulb that must not touch the shade) is replaced by the disc's, which really does touch the shade.

**Scene.** `profiloLampadina` draws a disc (diameter and thickness from the data sheet) with the emitting face (the "glass", bright when on) on the side of the light direction; the scene light is on the face (`ProfiloLampadina.luce`), not at the centre of the disc. With the gobo, emission from one face is already in the cubemap (G = 4π·D); without the gobo (no material) the scene light stays a point in all directions.

**Limits.**
- Point-source gobo (above): room shadows too sharp.
- Inside the shade light starts from a point at the centre of the face: wall parts near the edge of the disc receive light at a slightly different angle from the real one.
- The disc temperature estimate hasn't been compared with measurements; a real kit with a metal heat sink may run cooler.
- The shade wall thermal check ("Thermal check" section) still puts all the power at the centre of the source; the diffuser check uses the disc instead (section 18).

| Case | Expected |
| --- | --- |
| Beams 170°, 120°, 60°, none | integral over the sphere = 1 within 1% |
| Database kits, face up and down | flux = data-sheet lumens within 1%, also as the average of the room cubemap |
| Back hemisphere | flux 0 |
| Cosine and cut-off | ratio cos 45° inside the beam, 0 beyond half the beam |
| Position | disc face = ring + plate + disc (holder at the bottom), symmetric with the holder at the top; scene and "recreate the shadow" at the same height; bulbs at mid-height as before |
| Penumbra | disc diameter, wider than an E27 at equal distances |
| Thermal | estimate ≈ 74.9 °C for 12 W Ø 125 × 30; with PLA problem `modulo_sopra_tg` (declared estimate); Tg 100 no warning, Tg 80 caution; `maxTempC` instead of the estimate; external driver → `driver_vano_chiuso` only with the kit holder |

## 18. Diffuser: two layers

The diffuser (geometry in `src/geometry/diffusore.ts`) is a second layer between the source and the shade. Code: `simulaParalume(sorgente, triangoli, materiali, diffusore)` (paralume.ts), `mappaTrasmissione(…, lato, diffusore)` and `angoloPenombra` (gobo.ts), `frazioneNonDiffusa` (parete.ts), `pareteDiffusore` (src/geometry/diffusore.ts), `materialeDiffusore` and `ingressoLuce` (src/steps/risultatiProgetto.ts), `datiDiffusore` (src/steps/termicoProgetto.ts), field `diffusore` of `controlloTermico`. Tests in `tests/diffusore-luce.test.ts`.

**Diffuser wall.** The geometry worker builds it only if the diffuser is on **and** fits the guide (`pianoCrociera(...).guida`, otherwise the warning `diffusore_senza_guida` and the light goes as before) and passes it in `DatiParalume.pareteDiffusore`. It is the inner surface (the one the bulb sees), 64 sides, with the wall thickness, in the shade's coordinates: tube from the rim in the guide to the closure; open (mouth at the top), disc (inner face at rim + height − thickness) or 45° dome (parallel inner surface, perpendicular thickness: the ray from the centre crosses it obliquely, d′ = d / cos θₜ as for the shade). The bottom mouth, inside the guide, is always open. **Vase mode**: if the diffuser can be printed in spiral mode (`misureDiffusore(d).vaseMode`, which the interface recommends) the physics thickness is one slicer line (`LARGHEZZA_LINEA_MM`), as for the shade in vase mode, not `spessoreMm`. Material: the diffuser's filament (`paralume.diffusore.filamentoId`, also a calibrated material) or, if not chosen, the shade's; α and R∞ from the same database and the same functions as the shade (section 3). Without TD light isn't calculated (`senza_td`), as for the shade.

**First pass.** Each diffuser triangle receives the bulb light at the true angle (Fresnel + Kubelka-Munk, section 3). A shade triangle receives direct light only if the ray from the bulb to its centroid doesn't meet the diffuser first (`dietroAlDiffusore`, rays from `raggi.ts`); if it does, it receives only the **unscattered** part of the light transmitted by the diffuser at that point. Light transmitted by a scattering slab doesn't keep its direction; that from a non-scattering slab does:
- `frazioneNonDiffusa` = e^(−S·d′), with S = α / b = α·2R∞/(1 − R∞²) the Kubelka-Munk scattering coefficient derived from the same α and R∞ (α = b·S, K/S fixed by R∞). With R∞ = 0 (transparent and translucent, treated with Beer-Lambert) it is 1: all transmitted light goes straight on. With an opaque white PLA (α 0.6/mm, R∞ 0.85) at 0.8 mm about 5%.
- **Approximation**: Kubelka-Munk's S describes diffuse fluxes, not a collimated beam; the factor between the two depends on the scattering model (of order 1). No sourced figure fixes it better.
- The unscattered part that passes the diffuser but doesn't meet the shade (leaving through a shade mouth) counts as direct output. The shade never receives more unscattered light than the diffuser lets through: the two sums (over the diffuser triangles and over the shade ones) differ by discretisation and the second is rescaled.

**Bounces: two coupled cavities.** The integrating-cavity model (section 5) extends without forcing it: there are two cavities, each with diffuse, uniform light and with the area shares of its surfaces.
- **Inner** (inside the diffuser): diffuser wall (A_D) and its mouths (A_bD). At each bounce fₐᵢ = A_bD / (A_D + A_bD) leaves through the mouths into the outer cavity; the rest hits the diffuser (T_dD, ρ_dD for diffuse light).
- **Outer** (between diffuser and shade): shade openings, shade wall, outer face of the diffuser and its mouths, with shares fₐ, f_P, f_D, f_bD of the total area A_ap + A_P + A_D + A_bD. Through the diffuser mouths light re-enters the inner cavity; from the diffuser's outer face it comes back (ρ_dD) or crosses it again (T_dD).
- Entering the inner cavity is the light reflected by the diffuser at first pass (r₁D); entering the outer one, the light transmitted and scattered by the diffuser (t₁D − unscattered part) and that reflected by the shade at first pass (r₁P). With X and Y the light launched into the two cavities, summed over all bounces:

  X = r₁D + X·(1 − fₐᵢ)·ρ_dD + Y·(f_D·T_dD + f_bD)
  Y = t₁D,diffuse + r₁P + X·(fₐᵢ + (1 − fₐᵢ)·T_dD) + Y·(f_P·ρ_dP + f_D·ρ_dD)

  A 2 × 2 linear system, solved in closed form. Output is Y·(fₐ + f_P·T_dP); the diffuser absorbs X·(1 − fₐᵢ)·(1 − T_dD − ρ_dD) + Y·f_D·(1 − T_dD − ρ_dD) plus its first pass, the shade Y·f_P·(1 − T_dP − ρ_dP) plus its own. Without a diffuser X = 0 and Y = r₁P / (1 − f_P·ρ_dP): the formula of section 5, identical.
- **Conservation**: each bounce splits the light into fractions summing to 1, so output + absorbed in the shade + absorbed in the diffuser = emitted (test on 30 random cases, three closures).
- **Limits**: the diffuser mouths also carry into the outer cavity the light that from the bottom mouth would go towards the spider and the shade's bottom mouth; light reflected by the spider inside the guide ring goes into the outer cavity; the area share is exact only for the sphere (section "Known limits"). The **guide** (low ring around the diffuser rim, 5–10 mm plus the spider) isn't in the physical wall: light transmitted by that part of the diffuser would cross it or be stopped by it. A diffuser sticking out of the shade is counted as if inside the cavity.

**Results** (`RisultatoParalume`): `ripartizioneLm.assorbitaParalume` and `assorbitaDiffusore` (the "lost in the shade" and "lost in the diffuser" rows; `assorbita` stays the total); shade luminance as in section 6 (first pass of direct or unscattered light plus its share, by area, of the outer cavity's diffuse light hitting the wall); `diffusore.luminanzaMediaCdM2` = light leaving the outer face of the diffuser (transmitted diffuse plus what the outer cavity sends back) / (π · A_D): it is what you see through the holes instead of the bulb, so for **glare** from the holes this counts, not the bulb luminance; `diffusore.quotaNonDiffusa` = part of the light transmitted at first pass that wasn't scattered (close to 1 with a transparent diffuser: you still see the bulb through the holes). The shade's maximum luminance, with a scattering diffuser, approaches the average (more uniform surface).

**Gobo and shadows** (`mappaTrasmissione` with the diffuser). In the cubemap the bulb's direct light passes whole only through the diffuser mouths; through its wall only the unscattered part goes straight on, with the transmission at the true angle on the diffuser triangle crossed. For diffuse light the source is the diffuser surface, so the share of bounce light coming from the diffuser (`cavita.daDiffusorePerBanda` = (t₁D,diffuse + light leaving the inner cavity) / (that plus r₁P)) is **blurred**:
- penumbra width far from the shade: `angoloPenombra(d, Lp)` = 2·atan(p / 2) with p = `larghezzaPenombraMm(d, Lp + 1, Lp)` = d / Lp, i.e. the same similar-triangles rule as "recreate the shadow" (section 16, function moved from src/geometry/ombraInversa.ts to gobo.ts) for each millimetre beyond the hole: far from the shade the penumbra grows with distance as much as the image, so as an angle it doesn't depend on where the wall is. d = horizontal diameter of the diffuser's inner surface; Lp = median bulb–shade distance over the texels hitting the wall (like the median in "recreate the shadow");
- Gaussian blur on the sphere with σ = β/√12, the variance of a ramp β wide (like `sfoca` in "recreate the shadow"). A reduced level of the cubemap is sampled (texels about σ/2 wide, each the weighted average of the four below) on six rings up to 2.5σ (91 samples), then each band is rescaled so the integral over the sphere doesn't change: the map stays conservative (test within 3% as without a diffuser);
- bounce light sent back by the shade itself stays as without a diffuser (not blurred), so a transparent diffuser leaves the gobo almost identical.
With a Ø 60 mm diffuser in a Ø 200 mm shade (cubemap 32, Lp ≈ 112 mm, β ≈ 29°) the 10–90% ramp of a window edge goes from under 1° to about 21°. "Recreate the shadow" (section 16) uses the diffuser diameter as the extended source when the diffuser is on (`scenaOmbra`). Times (100,000 triangles, cubemap 64): balance 0.29 → 0.47 s, cubemap 0.9 → 1.8 s, in the Web Worker.
- **Limits**: a single width for the whole map (the median of Lp); the real blur of a glowing cylinder seen at an angle isn't Gaussian and depends on direction; the cubemap texels (about 1.4°) remain the limit of the sharp part. The shade's shadow in the sun (section 11) ignores the diffuser.

**Thermal check** (`controlloTermico`, field `diffusore`; data from `datiDiffusore`). The diffuser wall is closer to the bulb than the shade's and is compared with the Tg of its filament, with the same cautious model as the "Thermal check" section: T = T_amb + P / (4π r² · faces · h).
- r = bulb radius (0 for the flat LED kit, which emits from its face) + `distanzaLampadinaDiffusore(...).distanzaMm` (minimum distance from the source surface to the mounted diffuser: horizontally, or towards the closure). Without a complete `sizeMm` (diameter and height) the distance isn't known: `DatiDiffusore.distanzaMm = null`, the diffuser check isn't done and the interface must say so. LED kit with an open diffuser: nothing close, no check.
- **Flat LED kit** (`temperaturaPareteDavantiAlDisco`, fixed on 2026-12-22): up close the disc isn't a point, and with the formula above the wall came out hotter than the disc heating it (12 W with a dome: 160 °C against 125 °C). The face emits, in a Lambertian way, the same flux as the disc estimate, M = P / A (section 17); on the axis, the hottest point, q = M · a² / (a² + z²) arrives, with a = disc radius and z = distance from the face. Then T = T_amb + q / (faces · h). At contact q = M: the wall never exceeds the **estimated** disc temperature. Far away it becomes the Lambertian peak, higher than a point source because the disc only heats what is in front of it. Example: 12 W, Ø 125 × 30 mm, at 37.6 mm without ventilation → about 98 °C. Limits: the heat the disc edge sends to the side wall isn't counted; if the data sheet declares `maxTempC`, the disc shows that value but the wall is always computed from the power, so it can come out higher; never compared with measurements.
- Ventilation (h = 10 and two faces) only if the holder has ventilation **and** the diffuser is open at the top: with disc or dome the hot air stays trapped inside (one face, h = 5). No sourced figure on this: it is the same cautious choice as the "Thermal check" section (`lampalux-stima-termica`).
- Reasons: `diffusore_sopra_tg` (problem), `diffusore_vicino_tg` (caution, within 10 K), `tg_diffusore_sconosciuta` (unknown). Example: 10 W LED at 35 mm, without ventilation → about 155 °C, PLA problem; the same at 140 mm open with ventilation → about 27 °C.
- The check is done when the diffuser is on, even if the guide can't be made (in that case the geometry reports it separately).

| Case | Expected |
| --- | --- |
| Diffuser wall | open tube 2 mouths, disc and dome 1 (area of the 64-sided polygon); disc height; holder at the top flipped; vase mode = one line |
| Without diffuser | result identical to before, `diffusore` null, all absorbed in the shade |
| Thin transparent diffuser (PLA, α 0.002/mm, R∞ 0, 0.4 mm) | lumens within 5% (measured −1.4%), average shade luminance within 10%, CCT within 30 K, less than 2% lost in the diffuser; n = 1 and α = 0: nothing lost |
| Thick opaque diffuser (α 3/mm, 3 mm) | output below 10% of that without, over 85% lost in the diffuser; open at the top: more light but under half |
| White diffuser | lower lumens but over 60%; lower maximum / average shade luminance |
| Conservation | 30 random cases: output + absorbed in the shade + in the diffuser = emitted, factors in [0, 1] |
| Unscattered light | R∞ = 0 → 1; white PLA = e^(−S·d); less at an angle; `quotaNonDiffusa` ≈ 1 transparent, < 0.1 white |
| Gobo | penumbra with d = inner diameter and Lp ≈ radius; `angoloPenombra` = "recreate the shadow" rule; window edge ramp 8° wider with the white diffuser, equal (±3°) with the transparent one; window still visible; average over the sphere = balance within 3%; upward light sharp with the open diffuser |
| Thermal | PLA at 35 mm from 10 W → `diffusore_sopra_tg` with the shade far away and no warnings; exact formula; far and open → ok; unknown Tg → `tg_diffusore_sconosciuta`; from the project (database E27 LED bulb in a diffuser 6 mm wider, disc, PLA) → warning; off → no check |
| From the project | the geometry passes the wall only with the diffuser on; material at the end of the list; lower light and absorbed in the diffuser; non-existent filament → `materiale` |

## Known limits

- **White LED bulbs** have a phosphor spectrum (blue peak plus yellow band), not a black body. With a neutral material little changes; with a coloured filament the error on colour and filtered lumens can be a few percentage points.
- **Scattering in PLA**: Kubelka-Munk applies to diffuse light; for the bulb's direct light the same model is used with the oblique path. Internal reflections of diffuse light at the faces (partly total) aren't calculated separately: they are included in the effective parameters (α from TD, R∞ from the colour). R∞ from the HEX colour is an estimate; for translucent and transparent materials scattering is still treated as absorption.
- **Cavity**: the assumption of uniform internal light is good for closed, round shades, less so for long, narrow or very open shapes. The area share fₐ is exact for the sphere; for a cylinder it slightly underestimates the output through the mouths (0.27 instead of 0.33 in the example above). The bulb and the holder don't absorb bounce light.
- **Constant intensity on each triangle** (the one at the centre is used): with large triangles and narrow beams a finer mesh is needed.
- **Approximation of the CIE functions** and sampling every 5 nm: the chromaticity of a black body shifts by about 0.001 compared with the CIE tables.
- The material is described with **8 bands**: very sharp colour transitions within a band aren't visible.

## Tests (`tests/fisica.test.ts`)

| Case | Expected |
| --- | --- |
| Black body | ratio between two λ = Planck's law; peak = Wien's law (constant obtained by solving (x − 5)eˣ + 5 = 0) |
| LED primary | peak at 450 nm, half intensity at ±10 nm |
| V(λ) | maximum ≈ 1 between 550 and 560 nm, ≈ 0 at the edges |
| Monochromatic light at 555 nm | 683 lm/W × V(555); any other light less |
| CCT | finds the black-body temperature (1800–10,000 K) with Δuv ≈ 0 |
| RGB white of the LEDs | D65 chromaticity, 100% of lumens; R, G, B = 0.2126, 0.7152, 0.0722 |
| Fresnel | ((n − 1)/(n + 1))² at normal incidence, 1 at grazing, Rs/2 at Brewster |
| Beer-Lambert | T = (1 − R)²e^(−αd), path d/cos θₜ at an angle; diffuse light with n = 1: 2·E₃(αd) |
| Kubelka-Munk | matches the formulas in K and S; R∞ = 0 → Beer-Lambert; thickness 0 → T = 1; thick layer → R = R∞; white wall: much reflected light, little absorbed |
| Isotropic source 1000 lm at 2 m | E = Φ / (4π d²) ≈ 19.9 lux; half at 60° (cosine) |
| Distributions | integral 1 over the sphere (also 200° and 300°); half intensity at half beam for 40–300°; no jump at 180°, isotropic at 360°; isotropic IES file = 1/4π |
| Solid angle | closed sphere 4π; octant π/2; open cylinder: wall = cos θc |
| Shade without material | 100% of the flux |
| Closed sphere, n = 1 | Φ · e^(−αd) |
| Closed sphere with Fresnel | T₀ + ρ₀·T_d / (1 − ρ_d), also with a scattering material |
| Mouths | closed sphere: none; open cylinder: two polygons, fₐ = area share; cube with one face removed or marked as hole: same result, fₐ = 1/6 |
| Opaque white shade (open cylinder) | loss under 15%, bounces more than 5 times those without scattering |
| Sphere luminance | Φ·T / (π · 4πr²), equal everywhere |
| Filters | grey: colour unchanged; yellow: lower CCT |
| **Conservation** | 2000 random walls and 200 random shades: output ≤ input, every fraction in [0, 1], breakdown = input |

Gobo tests (`tests/gobo.test.ts`):

| Case | Expected |
| --- | --- |
| Cubemap faces | centres = ±X, ±Y, ±Z in WebGL order; direction ↔ texel inverse; texel solid angles = 4π |
| Shade without material (no triangle, or all `aperto`) | fully transparent: 1 in every texel and band |
| Perfectly transparent material (n = 1, α = 0) | 1 everywhere |
| Closed cube, n = 1 | e^(−αd / cos θ) texel by texel |
| Open cylinder with a red filter | ≥ 1 towards the mouths, < 0.5 at the side, redder than blue |
| RGB filter | 1 without a shade; equal channels with a neutral material; red > 3 × blue with a red filter |
| Energy | average over the sphere = `fattorePerBanda` of `simulaParalume` within 3% |
| Shader | three.js's standard shader receives the gobo in the point-light loop; shared uniforms |
| From world to shade | the vertical becomes z, the lamp rotation is removed |
