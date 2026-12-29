import { useMemo, type ReactNode } from 'react';
import { voceMassa } from '../data/masseComponenti.ts';
import { SOGLIA_ATTENZIONE_GRADI, SOGLIA_PROBLEMA_GRADI } from '../geometry/stabilita.ts';
import { baseConDiametro, conCavo } from '../geometry/supporto/regoleBase.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { useEsitoGeometria } from '../store/esitoGeometria.ts';
import { useApp } from '../store/progetto.ts';
import { RIEMPIMENTO_BASE_PREDEFINITO, type Progetto } from '../store/schema.ts';
import { formattaNumero } from '../ui/numeri.ts';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { Slider } from '../ui/Slider.tsx';
import { SourceLink } from '../ui/SourceLink.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Warning } from '../ui/Warning.tsx';
import { MISURE_LAMPADA } from './misure.ts';
import { calcolaStabilita, massaLampadinaPredefinita } from './stabilitaProgetto.ts';
import './PannelloStabilita.css';

const t = testi.passoTipo.stabilita;
type Stabilita = Progetto['lampada']['stabilita'];

const grammi = (v: number) => formatta(t.valoreG, { valore: formattaNumero(v, 0) });
const fonte = (id: 'portalampada' | 'cavo' | 'sabbia') =>
  voceMassa(id).sourceIds.map((s) => <SourceLink key={s} id={s} />);

function Riga({ etichetta, children }: { etichetta: string; children: ReactNode }) {
  return (
    <div className="stabilita-riga">
      <dt>
        <TestoConTermini testo={etichetta} />
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Controllo di stabilità dello step 1 (SPECIFICA, step 1; compito 7.0c). */
export function PannelloStabilita() {
  const lampada = useApp((s) => s.progetto.lampada);
  const lampadina = useApp((s) => s.progetto.lampadina);
  const materiale = useApp((s) => s.progetto.materiale);
  const paralume = useApp((s) => s.progetto.paralume);
  const aggiorna = useApp((s) => s.aggiornaSezione);
  const datiParalume = useEsitoGeometria((s) => s.datiParalume);
  const datiSupporto = useEsitoGeometria((s) => s.datiSupporto);

  const r = useMemo(
    () => calcolaStabilita({ lampada, lampadina, materiale, paralume }, datiParalume, datiSupporto),
    [lampada, lampadina, materiale, paralume, datiParalume, datiSupporto],
  );
  if (r.stato === 'non_serve') return null;

  const cambia = (modifiche: Partial<Stabilita>) =>
    aggiorna('lampada', { stabilita: { ...lampada.stabilita, ...modifiche } });
  const massaLampadina = massaLampadinaPredefinita(lampadina);
  const lampadinaG = massaLampadina.grammi;
  const portalampadaG = voceMassa('portalampada').valore;
  // Uguale al predefinito → null: il valore resta quello della fonte.
  const massa = (v: number, predefinito: number) => (v === predefinito ? null : v);

  const conBase = lampada.tipo === 'tavolo' || lampada.tipo === 'piantana';
  const conDiametro = baseConDiametro(lampada);
  const soglia = (livello: 'stabile' | 'attenzione' | 'problema') =>
    formatta(t.livelli[livello], {
      soglia: formattaNumero(
        livello === 'problema' ? SOGLIA_PROBLEMA_GRADI : SOGLIA_ATTENZIONE_GRADI,
        0,
      ),
    });

  const suggerimenti: string[] = [];
  if (r.stato === 'calcolato' && r.livello !== 'stabile') {
    const s = t.suggerimenti;
    if (r.sabbia) {
      suggerimenti.push(
        r.sabbia.necessariaG === null
          ? formatta(s.sabbiaNonBasta, { capacita: formattaNumero(r.sabbia.capacitaG, 0) })
          : formatta(s.sabbia, {
              grammi: formattaNumero(r.sabbia.necessariaG, 0),
              capacita: formattaNumero(r.sabbia.capacitaG, 0),
            }),
      );
    }
    if (conDiametro && r.diametroMinimoMm !== undefined) {
      suggerimenti.push(
        r.diametroMinimoMm === null
          ? formatta(s.diametroNonBasta, {
              diametro: formattaNumero(MISURE_LAMPADA.diametroBase.max, 0),
            })
          : formatta(s.diametro, { diametro: formattaNumero(r.diametroMinimoMm, 0) }),
      );
    }
    if (conBase && lampada.base.zavorra === 'nessuna') suggerimenti.push(s.zavorra);
    if (lampada.tipo === 'terra' && !conDiametro) suggerimenti.push(s.terra);
  }

  return (
    <Richiudibile livello={3} className="gruppo-parametri" titolo={t.titolo} apertoIniziale>
      <p className="nota">
        <TestoConTermini testo={t.introduzione} />
      </p>

      {r.stato === 'mancano_dati' && <p className="nota">{t.mancano[r.motivo]}</p>}

      {r.stato === 'calcolato' && (
        <>
          {r.livello === 'stabile' ? (
            <p className="stabilita-esito">{soglia('stabile')}</p>
          ) : (
            <Warning livello={r.livello} titolo={t.titoloAvviso}>
              <p>{soglia(r.livello)}</p>
              {suggerimenti.length > 0 && (
                <ul>
                  {suggerimenti.map((testo) => (
                    <li key={testo}>{testo}</li>
                  ))}
                </ul>
              )}
            </Warning>
          )}
          <dl className="stabilita-elenco">
            <Riga etichetta={t.angoloEtichetta}>
              {formatta(t.valoreGradi, { valore: formattaNumero(Math.max(r.angoloGradi, 0), 1) })}
            </Riga>
            <Riga etichetta={t.peso}>{grammi(r.massaTotaleG)}</Riga>
            <Riga etichetta={t.altezzaBaricentro}>
              {formatta(t.valoreMm, { valore: formattaNumero(r.baricentroMm[2], 0) })}
            </Riga>
          </dl>
          {r.sabbia && (
            <p className="nota">
              {formatta(t.sabbiaPiena, { capacita: formattaNumero(r.sabbia.capacitaG, 0) })}{' '}
              {fonte('sabbia')}
            </p>
          )}
        </>
      )}

      <Richiudibile className="gruppo" titolo={t.masse}>
        <Slider
          etichetta={
            <>
              {t.massaLampadina}{' '}
              {massaLampadina.sourceIds.map((s) => (
                <SourceLink key={s} id={s} />
              ))}
            </>
          }
          etichettaTesto={t.massaLampadina}
          valore={lampada.stabilita.massaLampadinaG ?? lampadinaG}
          min={5}
          max={500}
          passo={1}
          unita="g"
          predefinito={lampadinaG}
          aiuto={massaLampadina.daScheda ? t.massaLampadinaScheda : t.massaLampadinaAiuto}
          onCambia={(v) => cambia({ massaLampadinaG: massa(v, lampadinaG) })}
        />
        {massaLampadina.ignota && lampada.stabilita.massaLampadinaG === null && (
          <p className="nota">{t.massaRicaricabile}</p>
        )}
        <Slider
          etichetta={
            <>
              {t.massaPortalampada} {fonte('portalampada')}
            </>
          }
          etichettaTesto={t.massaPortalampada}
          valore={lampada.stabilita.massaPortalampadaG ?? portalampadaG}
          min={5}
          max={300}
          passo={1}
          unita="g"
          predefinito={portalampadaG}
          aiuto={t.massaPortalampadaAiuto}
          onCambia={(v) => cambia({ massaPortalampadaG: massa(v, portalampadaG) })}
        />
        <Slider
          etichetta={<TestoConTermini testo={t.riempimento} />}
          etichettaTesto={t.riempimento}
          valore={lampada.stabilita.riempimentoBasePercento}
          min={5}
          max={100}
          passo={5}
          unita="%"
          predefinito={RIEMPIMENTO_BASE_PREDEFINITO}
          aiuto={formatta(t.riempimentoAiuto, {
            pieni: r.stato === 'calcolato' ? formattaNumero(r.basePienaG, 0) : '…',
          })}
          onCambia={(riempimentoBasePercento) => cambia({ riempimentoBasePercento })}
        />
        {conCavo(lampada) && (
          <p className="nota">
            {t.fonteCavo} {fonte('cavo')}
          </p>
        )}
      </Richiudibile>
      <p className="nota">{t.nota}</p>
    </Richiudibile>
  );
}
