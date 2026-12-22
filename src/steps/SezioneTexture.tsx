import { memo, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import creditiManuali from '../data/credits.manual.json';
import { CATEGORIE_TEXTURE, TEXTURE, urlTexture } from '../data/texture.ts';
import { consiglioStrato } from '../export/3mf/guida.ts';
import { clienteGeometria } from '../geometry/cliente.ts';
import { BORDO_ZOCCOLO_MM } from '../geometry/supporto/parametri.ts';
import { mappaMotivo } from '../geometry/texture/campiona.ts';
import { RICETTA_NEUTRA } from '../geometry/texture/editor/ricetta.ts';
import { MOTIVI } from '../geometry/texture/index.ts';
import { onde, squame } from '../geometry/texture/motiviPropri.ts';
import { MARGINE_LISCIO_MM } from '../geometry/texture/rilievo.ts';
import type { DefinizioneMotivo } from '../geometry/tipi.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { useEsitoGeometria } from '../store/esitoGeometria.ts';
import { useApp } from '../store/progetto.ts';
import {
  LUNGHEZZA_MASSIMA_NOME_TEXTURE,
  TEXTURE_BASE_PREDEFINITA,
  type SorgenteTexture,
  type TextureBase,
} from '../store/schema.ts';
import {
  eliminaTexturePersonale,
  MASSIMO_TEXTURE_PERSONALI,
  ricaricaTexturePersonali,
  rinominaTexturePersonale,
  salvaTexturePersonale,
  useTexturePersonali,
  type ErroreRaccolta,
  type TexturePersonale,
} from '../store/texturePersonali.ts';
import { disegnaMappa } from '../ui/anteprimaLitofania.ts';
import { CaricaImmagine } from '../ui/CaricaImmagine.tsx';
import { Interruttore } from '../ui/Interruttore.tsx';
import { LinkEsterno } from '../ui/LinkEsterno.tsx';
import { formattaNumero } from '../ui/numeri.ts';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { SceltaOpzioni } from '../ui/SceltaOpzioni.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { MISURE_LAMPADA } from './misure.ts';
import { NotaStampa } from './NotaStampa.tsx';
import { SliderParametri, SliderParametro } from './SliderParametro.tsx';
import './SezioneTexture.css';

const t = testi.passoTipo.texture;
const NOMI: Readonly<Record<string, string | undefined>> = testi.texture.nomi;
const NOMI_MOTIVI: Readonly<Record<string, string | undefined>> = testi.texture.motivi;

/** Sotto questa altezza del fianco si avvisa che il disegno quasi non si vede. */
const ALTEZZA_BASSA_MM = 15;
const LATO_MINIATURA_PX = 96;
const URL_CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/';
const TEXGROVE = creditiManuali.riferimenti.find((r) => r.id === 'texgrove');
const MOTIVI_PROPRI: readonly string[] = [squame.id, onde.id];

const FORMATI_PROPRI = ['image/png', 'image/jpeg', 'image/webp'];

const FILTRI = ['tutte', 'mie', 'geometriche', ...CATEGORIE_TEXTURE] as const;
type Filtro = (typeof FILTRI)[number];
const NOMI_FILTRI: Readonly<Record<Filtro, string>> = {
  tutte: t.filtri.tutte,
  mie: t.filtri.mie,
  geometriche: t.filtri.geometriche,
  ...testi.texture.categorie,
};

type Consigliati = Pick<TextureBase, 'profonditaMm' | 'ripetizioneMm'>;

interface VoceCatalogo {
  /** Valore del radio, diverso per ogni voce. */
  chiave: string;
  sorgente: SorgenteTexture;
  /** null = scegliendola le misure restano come sono (immagini proprie). */
  consigliati: Consigliati | null;
  nome: string;
  filtro: Filtro;
  /** Indirizzo della miniatura; i motivi si disegnano. */
  url: string | null;
}

/** I motivi non hanno misure proprie: valgono quelle predefinite della texture. */
const PREDEFINITI: Consigliati = {
  profonditaMm: TEXTURE_BASE_PREDEFINITA.profonditaMm,
  ripetizioneMm: TEXTURE_BASE_PREDEFINITA.ripetizioneMm,
};

const VOCI: readonly VoceCatalogo[] = [
  ...Object.keys(MOTIVI).map((id): VoceCatalogo => ({
    chiave: `motivo:${id}`,
    consigliati: PREDEFINITI,
    sorgente: { tipo: 'motivo', id, parametri: {} },
    nome: NOMI_MOTIVI[id] ?? id,
    filtro: 'geometriche',
    url: null,
  })),
  ...TEXTURE.map((voce): VoceCatalogo => ({
    chiave: `catalogo:${voce.id}`,
    consigliati: { profonditaMm: voce.profonditaMm, ripetizioneMm: voce.ripetizioneMm },
    sorgente: { tipo: 'catalogo', id: voce.id },
    nome: NOMI[voce.id] ?? voce.id,
    filtro: voce.categoria,
    url: urlTexture(voce),
  })),
];

/** «mattoni» è sia un motivo sia una texture del catalogo: la chiave comprende il tipo. */
const chiave = (s: SorgenteTexture) =>
  s.tipo === 'motivo' || s.tipo === 'catalogo' ? `${s.tipo}:${s.id}` : s.tipo;

function nomeSorgente(s: SorgenteTexture): string {
  if (s.tipo === 'nessuna') return t.nessuna;
  if (s.tipo === 'immagine') return s.nome;
  return VOCI.find((v) => v.chiave === chiave(s))?.nome ?? s.id;
}

const voceMia = ({ id, nome, immagineDataUrl }: TexturePersonale): VoceCatalogo => ({
  chiave: `mia:${id}`,
  sorgente: { tipo: 'immagine', nome, immagineDataUrl },
  consigliati: null,
  nome,
  filtro: 'mie',
  url: immagineDataUrl,
});

const testoErrore = (errore: ErroreRaccolta) =>
  formatta(t.mie.errori[errore], { n: MASSIMO_TEXTURE_PERSONALI });

// Leggono lo stato del momento: servono così alla griglia (sempre le stesse funzioni, non si
// ridisegna mentre si trascina uno slider) e all'immagine, che arriva dopo la lettura del file.
function cambiaBase(altezzaMm: number) {
  const { progetto, aggiornaSezione } = useApp.getState();
  aggiornaSezione('lampada', { base: { ...progetto.lampada.base, altezzaMm } });
}
function cambiaTexture(modifiche: Partial<TextureBase>) {
  const { progetto, aggiornaSezione } = useApp.getState();
  const { base } = progetto.lampada;
  aggiornaSezione('lampada', { base: { ...base, texture: { ...base.texture, ...modifiche } } });
}
function scegliVoce(voce: VoceCatalogo | null) {
  if (!voce) cambiaTexture({ sorgente: { tipo: 'nessuna' } });
  else cambiaTexture({ sorgente: voce.sorgente, ...voce.consigliati });
}

interface Esito {
  ok: boolean;
  testo: string;
}

/**
 * Applica un'immagine al progetto e la mette nella raccolta. Prima passa dal worker, che la porta
 * in grigio, al massimo a 512 px e con il trasparente nero: progetto e raccolta hanno così la stessa
 * identica immagine. Se la raccolta non la accetta, nel progetto resta comunque.
 */
async function applicaESalva(dataUrl: string, nomeScelto: string): Promise<Esito> {
  const letta = await clienteGeometria('texture').elaboraTexture(dataUrl, RICETTA_NEUTRA);
  if (letta.stato !== 'pronto') return { ok: false, testo: t.mie.immagineNonLetta };
  const { immagineDataUrl } = letta.risultato;
  const nome = nomeScelto.trim().slice(0, LUNGHEZZA_MASSIMA_NOME_TEXTURE).trim() || t.mie.senzaNome;
  cambiaTexture({ sorgente: { tipo: 'immagine', nome, immagineDataUrl } });
  const esito = await salvaTexturePersonale(nome, immagineDataUrl);
  return esito.ok
    ? { ok: true, testo: formatta(t.mie.salvata, { nome }) }
    : { ok: false, testo: `${testoErrore(esito.errore)} ${t.mie.restaNelProgetto}` };
}

/** Due ripetizioni per lato: con una sola, righe e coste sembrerebbero una macchia. */
function MiniaturaMotivo({ motivo }: { motivo: DefinizioneMotivo }) {
  const tela = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!tela.current) return;
    const doppio: DefinizioneMotivo = {
      ...motivo,
      altezza: (u, v, valori) => motivo.altezza(2 * u, 2 * v, valori),
    };
    disegnaMappa(tela.current, mappaMotivo(doppio, {}, LATO_MINIATURA_PX));
  }, [motivo]);
  return <canvas ref={tela} className="texture-miniatura" aria-hidden="true" />;
}

function Miniatura({ voce }: { voce: VoceCatalogo }) {
  const motivo = voce.sorgente.tipo === 'motivo' ? MOTIVI[voce.sorgente.id] : undefined;
  if (motivo) return <MiniaturaMotivo motivo={motivo} />;
  return voce.url ? (
    <img
      className="texture-miniatura"
      src={voce.url}
      alt=""
      loading="lazy"
      decoding="async"
      width={LATO_MINIATURA_PX}
      height={LATO_MINIATURA_PX}
    />
  ) : (
    <span className="texture-miniatura" />
  );
}

/** Campo per il nuovo nome di una texture propria. */
function Rinomina({
  voce,
  onFine,
}: {
  voce: TexturePersonale;
  /** Senza nome: annullato. */
  onFine: (nome?: string) => void;
}) {
  const [nome, setNome] = useState(voce.nome);
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => {
    campo.current?.focus();
    campo.current?.select();
  }, []);
  const invia = (evento: FormEvent) => {
    evento.preventDefault();
    if (nome.trim()) onFine(nome.trim());
  };
  return (
    <form
      className="texture-rinomina"
      onSubmit={invia}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onFine();
      }}
    >
      <label>
        {t.mie.nuovoNome}
        <input
          ref={campo}
          type="text"
          value={nome}
          required
          maxLength={LUNGHEZZA_MASSIMA_NOME_TEXTURE}
          onChange={(e) => setNome(e.target.value)}
        />
      </label>
      <button type="submit">{t.mie.conferma}</button>
      <button type="button" onClick={() => onFine()}>
        {t.mie.annulla}
      </button>
    </form>
  );
}

const NESSUNA_MIA: TexturePersonale[] = [];

/** Filtri e griglia: radio nativi, quindi frecce della tastiera e lettori di schermo funzionano. */
const CatalogoTexture = memo(function CatalogoTexture({ scelta }: { scelta: string }) {
  const [filtro, setFiltro] = useState<Filtro>('tutte');
  const mie = useTexturePersonali((s) => s.voci) ?? NESSUNA_MIA;
  const illeggibile = useTexturePersonali((s) => s.illeggibile);
  const [inModifica, setInModifica] = useState<TexturePersonale | null>(null);
  const [esito, setEsito] = useState<Esito | null>(null);
  const avviso = useRef<HTMLParagraphElement>(null);

  // La sezione monta il catalogo solo quando si apre: la raccolta si legge allora.
  useEffect(() => void ricaricaTexturePersonali(), []);
  // Il pulsante premuto è sparito: il focus va al messaggio, che così viene anche letto.
  useEffect(() => {
    if (esito) avviso.current?.focus();
  }, [esito]);

  const visibili = [...mie.map(voceMia), ...VOCI].filter(
    (v) => filtro === 'tutte' || v.filtro === filtro,
  );

  const rinomina = async (voce: TexturePersonale, nome?: string) => {
    setInModifica(null);
    if (nome === undefined || nome === voce.nome) {
      document.getElementById(`rinomina-${voce.id}`)?.focus();
      return;
    }
    const r = await rinominaTexturePersonale(voce.id, nome);
    setEsito({
      ok: r.ok,
      testo: r.ok ? formatta(t.mie.rinominata, { nome }) : testoErrore(r.errore),
    });
  };
  const elimina = async ({ id, nome }: TexturePersonale) => {
    if (!window.confirm(formatta(t.mie.confermaElimina, { nome }))) return;
    if (inModifica?.id === id) setInModifica(null);
    const r = await eliminaTexturePersonale(id);
    setEsito({
      ok: r.ok,
      testo: r.ok ? formatta(t.mie.eliminata, { nome }) : testoErrore(r.errore),
    });
  };

  const casella = (valore: string, voce: VoceCatalogo | null) => (
    <label key={valore} className="scelta-opzione texture-voce">
      <input
        type="radio"
        name="texture-base"
        className="solo-lettori"
        value={valore}
        checked={valore === scelta}
        onChange={() => scegliVoce(voce)}
      />
      {voce ? <Miniatura voce={voce} /> : <span className="texture-miniatura" />}
      <span className="texture-nome">{voce?.nome ?? t.nessuna}</span>
    </label>
  );

  return (
    <>
      <SceltaOpzioni
        aspetto="compatta"
        legenda={t.filtri.legenda}
        valore={filtro}
        onCambia={(f) => {
          setFiltro(f);
          setInModifica(null);
          setEsito(null);
        }}
        opzioni={FILTRI.map((f) => ({ valore: f, etichetta: NOMI_FILTRI[f] }))}
      />
      <p className="nota" role="status">
        {formatta(t.trovate, { n: visibili.length })}
      </p>
      {illeggibile && (
        <p className="texture-errore" role="alert">
          {t.mie.illeggibile}
        </p>
      )}
      {esito && (
        <p ref={avviso} tabIndex={-1} className={esito.ok ? 'nota' : 'texture-errore'}>
          {esito.testo}
        </p>
      )}
      {inModifica && (
        <Rinomina
          key={inModifica.id}
          voce={inModifica}
          onFine={(nome) => void rinomina(inModifica, nome)}
        />
      )}
      <fieldset className="scelta">
        <legend className="scelta-legenda">{t.catalogo}</legend>
        <div className="texture-griglia">
          {casella('nessuna', null)}
          {filtro === 'mie'
            ? mie.map((m) => (
                <div key={m.id} className="texture-mia">
                  {casella(voceMia(m).chiave, voceMia(m))}
                  <button
                    type="button"
                    id={`rinomina-${m.id}`}
                    aria-label={formatta(t.mie.rinominaVoce, { nome: m.nome })}
                    onClick={() => {
                      setEsito(null);
                      setInModifica(m);
                    }}
                  >
                    {t.mie.rinomina}
                  </button>
                  <button
                    type="button"
                    className="pericolo"
                    aria-label={formatta(t.mie.eliminaVoce, { nome: m.nome })}
                    onClick={() => void elimina(m)}
                  >
                    {t.mie.elimina}
                  </button>
                </div>
              ))
            : visibili.map((v) => casella(v.chiave, v))}
        </div>
      </fieldset>
      {filtro === 'mie' && mie.length === 0 && !illeggibile && (
        <p className="nota">{t.mie.vuota}</p>
      )}
    </>
  );
});

function Origine({ sorgente }: { sorgente: SorgenteTexture }) {
  if (sorgente.tipo === 'catalogo') {
    const origine = TEXTURE.find((v) => v.id === sorgente.id)?.origine;
    if (!origine) return null;
    return (
      <p className="nota texture-origine">
        {t.originale} <LinkEsterno href={origine.url}>{origine.nome}</LinkEsterno>.{' '}
        {formatta(t.autore, { autore: origine.autore })}{' '}
        <LinkEsterno href={URL_CC0}>{origine.licenza}</LinkEsterno>
      </p>
    );
  }
  if (sorgente.tipo !== 'motivo' || !Object.hasOwn(MOTIVI, sorgente.id)) return null;
  if (MOTIVI_PROPRI.includes(sorgente.id))
    return <p className="nota texture-origine">{t.propria}</p>;
  if (!TEXGROVE) return null;
  return (
    <p className="nota texture-origine">
      {t.formula} <LinkEsterno href={TEXGROVE.url}>{TEXGROVE.nome}</LinkEsterno>.{' '}
      {formatta(t.autore, { autore: TEXGROVE.autore ?? '' })} {TEXGROVE.licenza ?? ''}
    </p>
  );
}

/**
 * Step 1, texture a rilievo sul fianco della base o dello zoccolo (compito 13.3): catalogo,
 * immagine propria, misure e aiuti. La geometria la applica il worker (src/geometry/texture/);
 * la sezione non si mostra con la sospensione, che non ha base.
 */
export function SezioneTexture() {
  const lampada = useApp((s) => s.progetto.lampada);
  const altezzaStratoMm = useApp((s) => s.progetto.materiale.stampa.altezzaStratoMm);
  const dati = useEsitoGeometria((s) => s.datiSupporto);
  const mie = useTexturePersonali((s) => s.voci);
  const [esito, setEsito] = useState<Esito | null>(null);
  const titoloScelta = useRef<HTMLParagraphElement>(null);

  const { texture } = lampada.base;
  const { sorgente } = texture;
  const zoccolo = lampada.tipo === 'terra';
  // Lo zoccolo può essere più alto del valore scelto, se il cavo non ci passa: vale quello vero.
  const altezzaMm =
    zoccolo && dati ? dati.quotaParalumeMm + BORDO_ZOCCOLO_MM : lampada.base.altezzaMm;
  const consigliati = VOCI.find((v) => v.chiave === chiave(sorgente))?.consigliati ?? PREDEFINITI;
  // Il progetto ha una copia: si riconosce la voce della raccolta dall'immagine, non da un id.
  const immagine = sorgente.tipo === 'immagine' ? sorgente.immagineDataUrl : null;
  const mia = useMemo(
    () => (immagine ? mie?.find((m) => m.immagineDataUrl === immagine) : undefined),
    [immagine, mie],
  );
  const salva = (dataUrl: string, nome: string) => void applicaESalva(dataUrl, nome).then(setEsito);
  const motivo =
    sorgente.tipo === 'motivo' && Object.hasOwn(MOTIVI, sorgente.id)
      ? MOTIVI[sorgente.id]
      : undefined;
  const strato = consiglioStrato(texture.profonditaMm, altezzaStratoMm);
  const altezzaConsigliata = MISURE_LAMPADA.altezzaBase.predefinito;

  return (
    <Richiudibile
      livello={3}
      className="gruppo-parametri"
      titolo={zoccolo ? t.titoloZoccolo : t.titolo}
    >
      <p className="nota">
        <TestoConTermini testo={t.introduzione} />
      </p>
      <CatalogoTexture scelta={mia ? voceMia(mia).chiave : chiave(sorgente)} />
      <CaricaImmagine
        etichetta={t.carica}
        valore={immagine}
        formati={FORMATI_PROPRI}
        onCambia={(dataUrl, nomeFile = '') => {
          setEsito(null);
          if (dataUrl) salva(dataUrl, nomeFile.replace(/\.[^.]*$/, ''));
          else scegliVoce(null);
        }}
      />
      {sorgente.tipo === 'immagine' && immagine && mie && !mia && (
        <button type="button" onClick={() => salva(immagine, sorgente.nome)}>
          {t.mie.salva}
        </button>
      )}
      {esito && (
        <p className={esito.ok ? 'nota' : 'texture-errore'} role={esito.ok ? 'status' : 'alert'}>
          {esito.testo}
        </p>
      )}
      <p className="nota">{t.mie.diritti}</p>
      <p className="nota">
        <TestoConTermini testo={t.aiutoCarica} />
      </p>

      {sorgente.tipo !== 'nessuna' && (
        <>
          <p className="texture-scelta" ref={titoloScelta} tabIndex={-1}>
            {formatta(t.scelta, { nome: mia?.nome ?? nomeSorgente(sorgente) })}
          </p>
          <Origine sorgente={sorgente} />
          {altezzaMm < ALTEZZA_BASSA_MM && (
            <div className="texture-bassa">
              <p>
                {formatta(zoccolo ? t.zoccoloBasso : t.baseBassa, {
                  altezza: formattaNumero(altezzaMm, 0),
                })}
              </p>
              <button
                type="button"
                onClick={() => {
                  cambiaBase(altezzaConsigliata);
                  // La nota sparisce con il pulsante: il focus non deve perdersi.
                  titoloScelta.current?.focus();
                }}
              >
                {formatta(t.alza, { altezza: altezzaConsigliata })}
              </button>
            </div>
          )}
          <SliderParametro
            definizione={{
              ...MISURE_LAMPADA.profonditaTexture,
              predefinito: consigliati.profonditaMm,
            }}
            valori={{ profonditaTextureMm: texture.profonditaMm }}
            onCambia={(_, profonditaMm) => cambiaTexture({ profonditaMm })}
          />
          <SliderParametro
            definizione={{
              ...MISURE_LAMPADA.ripetizioneTexture,
              predefinito: consigliati.ripetizioneMm,
            }}
            valori={{ ripetizioneTextureMm: texture.ripetizioneMm }}
            onCambia={(_, ripetizioneMm) => cambiaTexture({ ripetizioneMm })}
          />
          {dati?.texture && (
            <p className="nota">
              {formatta(t.misura, {
                larghezza: formattaNumero(dati.texture.larghezzaMm, 1),
                altezza: formattaNumero(dati.texture.altezzaMm, 1),
                n: dati.texture.ripetizioni,
              })}{' '}
              {formatta(t.fascia, {
                fascia: formattaNumero(Math.max(0, altezzaMm - 2 * MARGINE_LISCIO_MM), 0),
              })}
            </p>
          )}
          {motivo && sorgente.tipo === 'motivo' && (
            <SliderParametri
              definizioni={motivo.parametri}
              valori={sorgente.parametri}
              onCambia={(nome, valore) =>
                cambiaTexture({
                  sorgente: { ...sorgente, parametri: { ...sorgente.parametri, [nome]: valore } },
                })
              }
            />
          )}
          <Interruttore
            etichetta={t.ruota}
            aiuto={t.aiutoRuota}
            attivo={texture.ruotata}
            onCambia={(ruotata) => cambiaTexture({ ruotata })}
          />
          <Interruttore
            etichetta={t.inverti}
            aiuto={t.aiutoInverti}
            attivo={texture.invertita}
            onCambia={(invertita) => cambiaTexture({ invertita })}
          />
          <p className="nota">{t.strati}</p>
          {strato && <NotaStampa testo={strato} fonti={['prusa-help-altezza-strato']} />}
        </>
      )}
    </Richiudibile>
  );
}
