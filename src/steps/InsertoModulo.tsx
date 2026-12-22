import type { Lampadina, ModuloLed } from '../data/schemaLampadina.ts';
import { parametriAttacco } from '../geometry/attacco.ts';
import { versoLuce } from '../geometry/attaccoModulo.ts';
import type { CodiceAvviso } from '../geometry/tipi.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { MARGINE_TG_K } from '../physics/constants.ts';
import type { MotivoTermico } from '../physics/termico.ts';
import { useApp } from '../store/progetto.ts';
import type { Progetto } from '../store/schema.ts';
import { formattaNumero } from '../ui/numeri.ts';
import { SceltaOpzioni } from '../ui/SceltaOpzioni.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Warning } from '../ui/Warning.tsx';
import { AvvisiGeometria } from './AvvisiGeometria.tsx';
import { LimitiKit } from './LimitiKit.tsx';
import { SliderParametri } from './SliderParametro.tsx';
import { datiTermici } from './termicoProgetto.ts';

type Attacco = Progetto['paralume']['attacco'];
type SceltaLuce = 'interno' | 'basso' | 'alto';

/** Avvisi della geometria che riguardano l'inserto e il coperchio (parti del supporto). */
const AVVISI_INSERTO: readonly CodiceAvviso[] = ['vano_driver_non_entra', 'coperchio_sporge'];
/** Motivi del controllo termico che riguardano il disco (il driver ha la sua nota fissa). */
const MOTIVI_DISCO: readonly MotivoTermico[] = ['modulo_sopra_tg', 'modulo_vicino_tg'];

const t = testi.passoForma.attacco.kit;
const tt = testi.passoMateriale.termico;

interface InsertoModuloProps {
  attacco: Attacco;
  lampadina: Lampadina;
  modulo: ModuloLed;
  onCambiaAttacco: (modifiche: Partial<Attacco>) => void;
}

/**
 * Step 2, attacco «Kit LED piatto» con un kit scelto (compito 9.1d): verso della luce, gioco,
 * piastrina dei magneti, coperchio del driver e gli avvisi dell'inserto (geometria e temperatura).
 */
export function InsertoModulo({ attacco, lampadina, modulo, onCambiaAttacco }: InsertoModuloProps) {
  const statoLampadina = useApp((s) => s.progetto.lampadina);
  const materiale = useApp((s) => s.progetto.materiale);
  const paralume = useApp((s) => s.progetto.paralume);
  const definizioni = parametriAttacco('MODULO_LED', modulo);
  const def = (chiavi: readonly string[]) => definizioni.filter((d) => chiavi.includes(d.chiave));
  const cambiaParametro = (chiave: string, valore: number) =>
    onCambiaAttacco({ parametri: { ...attacco.parametri, [chiave]: valore } });

  const f = modulo.fissaggio;
  const esterno = modulo.driver.tipo === 'esterno';
  const termico = datiTermici({ lampadina: statoLampadina, materiale, paralume });
  const motiviDisco = termico.ok
    ? termico.esito.motivi.filter((m) => MOTIVI_DISCO.includes(m))
    : [];
  const livelloDisco = motiviDisco.includes('modulo_sopra_tg') ? 'problema' : 'attenzione';

  return (
    <div className="gruppo inserto-modulo">
      <h4>{t.titolo}</h4>
      <p className="nota">
        <TestoConTermini
          testo={formatta(t.introduzione, { nome: `${lampadina.brand} ${lampadina.model}` })}
        />
      </p>
      <LimitiKit limiti={modulo.limiti} luce={versoLuce(attacco)} />

      <SceltaOpzioni<SceltaLuce>
        aspetto="compatta"
        legenda={t.luce}
        valore={attacco.luce ?? 'interno'}
        onCambia={(v) => onCambiaAttacco({ luce: v === 'interno' ? null : v })}
        opzioni={(['interno', 'basso', 'alto'] as const).map((v) => ({
          valore: v,
          etichetta: t.luci[v],
        }))}
      />
      <p className="nota">{t.aiutoLuce}</p>

      <SliderParametri
        definizioni={def(['giocoMm'])}
        valori={attacco.parametri}
        onCambia={cambiaParametro}
      />

      {f.tipo === 'magneti' && (
        <>
          <h5>{t.piastrina}</h5>
          <p className="nota">
            {f.piastrinaFornita === true ? t.piastrinaNelKit : t.piastrinaDaComprare}
          </p>
          <SliderParametri
            definizioni={def(['diametroPiastrinaMm', 'spessorePiastrinaMm'])}
            valori={attacco.parametri}
            onCambia={cambiaParametro}
          />
        </>
      )}

      <h5>{t.coperchio}</h5>
      {esterno ? (
        <SliderParametri
          definizioni={def(['pareteVanoMm'])}
          valori={attacco.parametri}
          onCambia={cambiaParametro}
        />
      ) : (
        <p className="nota">
          <TestoConTermini testo={t.driverIntegrato} />
        </p>
      )}

      <AvvisiGeometria parti={['supporto']} solo={AVVISI_INSERTO} />
      {esterno && (
        <Warning livello="attenzione">
          <TestoConTermini testo={tt.motivi.driver_vano_chiuso} />
        </Warning>
      )}
      {!termico.ok ? (
        <p className="nota">{t.senzaMateriale}</p>
      ) : motiviDisco.length > 0 ? (
        <Warning livello={livelloDisco} titolo={t.titoloTemperatura}>
          {motiviDisco.map((m) => (
            <span key={m} className="termico-motivo">
              <TestoConTermini
                testo={formatta(tt.motivi[m], {
                  margine: MARGINE_TG_K,
                  modulo: formattaNumero(termico.modulo?.temperaturaC ?? 0, 0),
                  stima: termico.modulo?.stimata ? tt.stimaModulo : '',
                })}
              />
            </span>
          ))}
        </Warning>
      ) : (
        <p className="nota">{t.temperaturaOk}</p>
      )}
    </div>
  );
}
