import {
  lazy,
  memo,
  Suspense,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type Ref,
} from 'react';
import creditiManuali from '../data/credits.manual.json';
import { TEXTURE } from '../data/texture.ts';
import { mappaMotivo } from '../geometry/texture/campiona.ts';
import { MOTIVI } from '../geometry/texture/index.ts';
import { carbonio, foglie, onde, squame } from '../geometry/texture/motiviPropri.ts';
import type { DefinizioneMotivo } from '../geometry/tipi.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import {
  LUNGHEZZA_MASSIMA_NOME_TEXTURE,
  type SorgenteTexture,
  type TextureBase,
} from '../store/schema.ts';
import {
  eliminaTexturePersonale,
  ricaricaTexturePersonali,
  rinominaTexturePersonale,
  useTexturePersonali,
  type TexturePersonale,
} from '../store/texturePersonali.ts';
import { disegnaMappa } from '../ui/anteprimaLitofania.ts';
import { CaricaImmagine } from '../ui/CaricaImmagine.tsx';
import { Interruttore } from '../ui/Interruttore.tsx';
import { LinkEsterno } from '../ui/LinkEsterno.tsx';
import { nomeTexture } from '../ui/nomiTexture.ts';
import { SceltaOpzioni } from '../ui/SceltaOpzioni.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import type { ImmagineDaElaborare } from './EditorTexture.tsx';
import { MISURE_LAMPADA } from './misure.ts';
import { SliderParametri, SliderParametro } from './SliderParametro.tsx';
import { applicaESalva, testoErrore, type ApplicaTexture, type Esito } from './textureProgetto.ts';
import {
  chiave,
  FILTRI,
  voceMia,
  VOCI,
  misureConsigliate,
  type Filtro,
  type VoceCatalogo,
} from './vociTexture.ts';
import './SceltaTexture.css';

// Si carica solo aprendola: chi non carica immagini non la scarica.
const EditorTexture = lazy(() => import('./EditorTexture.tsx'));

const t = testi.passoTipo.texture;

const LATO_MINIATURA_PX = 96;
const URL_CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/';
const TEXGROVE = creditiManuali.riferimenti.find((r) => r.id === 'texgrove');
const MOTIVI_PROPRI: readonly string[] = [squame, onde, foglie, carbonio].map((m) => m.id);

const FORMATI_PROPRI = ['image/png', 'image/jpeg', 'image/webp'];
/** Le foto dei telefoni passano spesso i 4 MB; l'immagine si riduce comunque subito. */
const MASSIMO_MB_FOTO = 25;

const NOMI_FILTRI: Readonly<Record<Filtro, string>> = {
  tutte: t.filtri.tutte,
  mie: t.filtri.mie,
  geometriche: t.filtri.geometriche,
  ...testi.texture.categorie,
};

function scegliVoce(applica: ApplicaTexture, voce: VoceCatalogo | null) {
  if (!voce) applica({ sorgente: { tipo: 'nessuna' } });
  else applica({ sorgente: voce.sorgente, ...voce.consigliati });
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
const CatalogoTexture = memo(function CatalogoTexture({
  scelta,
  applica,
  onModifica,
}: {
  scelta: string;
  applica: ApplicaTexture;
  onModifica: (immagine: ImmagineDaElaborare) => void;
}) {
  const gruppo = useId();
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
        name={gruppo}
        className="solo-lettori"
        value={valore}
        checked={valore === scelta}
        onChange={() => scegliVoce(applica, voce)}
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
                    aria-label={formatta(t.mie.modificaVoce, { nome: m.nome })}
                    onClick={() => {
                      setEsito(null);
                      setInModifica(null);
                      onModifica({ dataUrl: m.immagineDataUrl, nome: m.nome, id: m.id });
                    }}
                  >
                    {t.mie.modifica}
                  </button>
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

export interface SceltaTextureProps {
  /** Texture nel progetto. La profondità serve solo all'anteprima dell'editor. */
  texture: TextureBase;
  /** Deve restare la stessa funzione tra un disegno e l'altro: la griglia non si ridisegna. */
  applica: ApplicaTexture;
  /** Contenuti di chi la usa, tra il nome della texture scelta e la ripetizione. */
  children?: ReactNode;
  /** Misure vere sul pezzo, sotto la ripetizione. */
  misura?: ReactNode;
  /** Il nome della texture scelta: può ricevere il focus. */
  rifTitolo?: Ref<HTMLParagraphElement>;
}

/**
 * Catalogo, «Le mie», «Carica la tua» e regolazioni di una texture a rilievo: comune alla base
 * (step 1, SezioneTexture) e ai livelli del paralume (step 2, PannelloTextureParalume).
 */
export function SceltaTexture({
  texture,
  applica,
  children,
  misura,
  rifTitolo,
}: SceltaTextureProps) {
  const mie = useTexturePersonali((s) => s.voci);
  const [esito, setEsito] = useState<Esito | null>(null);
  const [inEditor, setInEditor] = useState<ImmagineDaElaborare | null>(null);

  const { sorgente } = texture;
  // Il progetto ha una copia: si riconosce la voce della raccolta dall'immagine, non da un id.
  const immagine = sorgente.tipo === 'immagine' ? sorgente.immagineDataUrl : null;
  const mia = useMemo(
    () => (immagine ? mie?.find((m) => m.immagineDataUrl === immagine) : undefined),
    [immagine, mie],
  );
  const motivo =
    sorgente.tipo === 'motivo' && Object.hasOwn(MOTIVI, sorgente.id)
      ? MOTIVI[sorgente.id]
      : undefined;

  return (
    <>
      <CatalogoTexture
        scelta={mia ? voceMia(mia).chiave : chiave(sorgente)}
        applica={applica}
        onModifica={setInEditor}
      />
      <CaricaImmagine
        etichetta={t.carica}
        valore={immagine}
        formati={FORMATI_PROPRI}
        massimoMb={MASSIMO_MB_FOTO}
        onCambia={(dataUrl, nomeFile = '') => {
          setEsito(null);
          if (dataUrl) setInEditor({ dataUrl, nome: nomeFile.replace(/\.[^.]*$/, '') });
          else scegliVoce(applica, null);
        }}
      />
      {sorgente.tipo === 'immagine' && immagine && mie && !mia && (
        <button
          type="button"
          onClick={() => void applicaESalva(applica, immagine, sorgente.nome).then(setEsito)}
        >
          {t.mie.salva}
        </button>
      )}
      {esito && (
        <p className={esito.ok ? 'nota' : 'texture-errore'} role={esito.ok ? 'status' : 'alert'}>
          {esito.testo}
        </p>
      )}
      {inEditor && (
        <Suspense fallback={<p role="status">{testi.app.caricamento}</p>}>
          <EditorTexture
            immagine={inEditor}
            misure={texture}
            applica={applica}
            onChiudi={(nuovo) => {
              setInEditor(null);
              setEsito(nuovo ?? null);
            }}
          />
        </Suspense>
      )}
      <p className="nota">{t.mie.diritti}</p>
      <p className="nota">
        <TestoConTermini testo={t.aiutoCarica} />
      </p>

      {sorgente.tipo !== 'nessuna' && (
        <>
          <p className="texture-scelta" ref={rifTitolo} tabIndex={-1}>
            {formatta(t.scelta, { nome: mia?.nome ?? nomeTexture(sorgente) })}
          </p>
          <Origine sorgente={sorgente} />
          {children}
          <SliderParametro
            definizione={{
              ...MISURE_LAMPADA.ripetizioneTexture,
              predefinito: misureConsigliate(sorgente).ripetizioneMm,
            }}
            valori={{ ripetizioneTextureMm: texture.ripetizioneMm }}
            onCambia={(_, ripetizioneMm) => applica({ ripetizioneMm })}
          />
          {misura}
          {motivo && sorgente.tipo === 'motivo' && (
            <SliderParametri
              definizioni={motivo.parametri}
              valori={sorgente.parametri}
              onCambia={(nome, valore) =>
                applica({
                  sorgente: { ...sorgente, parametri: { ...sorgente.parametri, [nome]: valore } },
                })
              }
            />
          )}
          <Interruttore
            etichetta={t.ruota}
            aiuto={t.aiutoRuota}
            attivo={texture.ruotata}
            onCambia={(ruotata) => applica({ ruotata })}
          />
          <Interruttore
            etichetta={t.inverti}
            aiuto={t.aiutoInverti}
            attivo={texture.invertita}
            onCambia={(invertita) => applica({ invertita })}
          />
        </>
      )}
    </>
  );
}
