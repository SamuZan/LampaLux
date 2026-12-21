import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { MARGINE_TG_K, TEMPERATURA_AMBIENTE_C } from '../physics/constants.ts';
import type { LivelloTermico } from '../physics/termico.ts';
import { useApp } from '../store/progetto.ts';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { formattaNumero } from '../ui/numeri.ts';
import { SourceLink } from '../ui/SourceLink.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Warning } from '../ui/Warning.tsx';
import { datiTermici, materialeScelto } from './termicoProgetto.ts';

const t = testi.passoMateriale.termico;

const LIVELLO_AVVISO: Record<Exclude<LivelloTermico, 'ok'>, 'attenzione' | 'problema'> = {
  sconosciuto: 'attenzione',
  attenzione: 'attenzione',
  problema: 'problema',
};

/** Step 4: temperatura stimata della parete contro la Tg del materiale (physics/termico.ts). */
export function ControlloTermico() {
  const lampadina = useApp((s) => s.progetto.lampadina);
  const materiale = useApp((s) => s.progetto.materiale);
  const paralume = useApp((s) => s.progetto.paralume);
  const dati = datiTermici({ lampadina, materiale, paralume });
  const scelto = materialeScelto(materiale);

  if (!dati.ok)
    return (
      <Richiudibile livello={3} className="gruppo-parametri" titolo={t.titolo} apertoIniziale>
        <p className="nota">{t.manca[dati.manca]}</p>
      </Richiudibile>
    );

  const { esito } = dati;
  const fontiTg = scelto?.tipo === 'database' ? scelto.filamento.sourceIds : [];
  const testiMotivi = esito.motivi.map((m) =>
    formatta(t.motivi[m], {
      margine: MARGINE_TG_K,
      temperatura: formattaNumero(dati.lampadina.maxTempC ?? 0, 0),
      modulo: formattaNumero(dati.modulo?.temperaturaC ?? 0, 0),
      stima: dati.modulo?.stimata ? t.stimaModulo : '',
      diffusore: formattaNumero(esito.temperaturaDiffusoreC ?? 0, 0),
    }),
  );

  return (
    <Richiudibile
      livello={3}
      className="gruppo-parametri controllo-termico"
      titolo={t.titolo}
      apertoIniziale
    >
      <dl className="termico-valori">
        <div>
          <dt>{t.temperatura}</dt>
          <dd>{formattaNumero(esito.temperaturaPareteC, 0)} °C</dd>
        </div>
        <div>
          <dt>
            <TestoConTermini testo={t.tg} />
          </dt>
          <dd>
            {dati.tgC === null ? t.tgIgnota : `${formattaNumero(dati.tgC, 0)} °C`}
            {dati.tgStimata && scelto && (
              <span className="nota">
                {' '}
                (
                {formatta(t.tgStimata, {
                  tipo: scelto.tipo === 'database' ? scelto.filamento.type : scelto.materiale.type,
                })}
                )
              </span>
            )}
            {!dati.tgStimata && fontiTg.map((id) => <SourceLink key={id} id={id} />)}
          </dd>
        </div>
      </dl>

      {esito.livello === 'ok' ? (
        <p className="termico-ok">
          <strong>{t.livelli.ok}.</strong> {formatta(t.motivi.ok, { margine: MARGINE_TG_K })}
        </p>
      ) : (
        <Warning livello={LIVELLO_AVVISO[esito.livello]} titolo={t.livelli[esito.livello]}>
          {testiMotivi.map((testo) => (
            <span key={testo} className="termico-motivo">
              <TestoConTermini testo={testo} />
            </span>
          ))}
        </Warning>
      )}

      <p className="nota">
        {formatta(t.ipotesi, {
          potenza: formattaNumero(dati.lampadina.watt, 1),
          distanza: formattaNumero(dati.distanzaMm, 0),
          aerazione: dati.aerazione ? t.aerazioneSi : t.aerazioneNo,
          ambiente: TEMPERATURA_AMBIENTE_C,
        })}{' '}
        {dati.senzaDiametro && t.senzaDiametro} <SourceLink id="lampalux-stima-termica" />{' '}
        <SourceLink id="solidworks-coefficiente-convezione" />
      </p>
      {dati.diffusore?.tocca && (
        <Warning livello="problema">
          <TestoConTermini testo={t.diffusoreTocca} />
        </Warning>
      )}
      {dati.diffusore && !dati.diffusore.tocca && dati.diffusore.distanzaMm === null && (
        <p className="nota">
          <TestoConTermini testo={t.diffusoreSenzaDistanza} />
        </p>
      )}
      <p className="nota">{t.limiti}</p>
    </Richiudibile>
  );
}
