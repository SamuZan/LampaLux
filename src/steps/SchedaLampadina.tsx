import { useId, type ReactNode } from 'react';
import {
  eDellUtente,
  type Lampadina,
  type ModuloLed,
  type Ricaricabile,
} from '../data/schemaLampadina.ts';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { formattaNumero } from '../ui/numeri.ts';
import { SourceLink } from '../ui/SourceLink.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Warning } from '../ui/Warning.tsx';
import { BadgeLampadina } from './BadgeLampadina.tsx';
import { etichettaAttacco } from './filtriLampadine.ts';
import { LimitiKit } from './LimitiKit.tsx';

const t = testi.passoLampadina;
const c = t.scheda.campi;
const k = t.scheda.kit;
const nomi = t.form.modulo;

/** Numero in formato italiano con unità, o «non dichiarato». */
const valore = (n: number | null, unita: string, decimali = 0) =>
  n === null ? t.scheda.nonDichiarato : `${formattaNumero(n, decimali)}${unita ? ` ${unita}` : ''}`;

function ingombro(l: Lampadina): string {
  if (!l.sizeMm) return t.scheda.nonDichiarato;
  const d = formattaNumero(l.sizeMm.d, 0);
  if (l.base === 'LED_STRIP') return formatta(t.scheda.ingombroStriscia, { d });
  if (l.sizeMm.h === null) return formatta(t.scheda.ingombroSoloD, { d });
  return formatta(t.scheda.ingombro, { d, h: formattaNumero(l.sizeMm.h, 0) });
}

function cct(l: Lampadina): string {
  if (l.cctRangeK) {
    return formatta(t.scheda.intervallo, { min: l.cctRangeK[0], max: l.cctRangeK[1] });
  }
  return valore(l.cctK, 'K');
}

const mmONon = (n: number | null, decimali = 0) => valore(n, 'mm', decimali);
const numeroONon = (n: number | null) => valore(n, '');

function fissaggio(m: ModuloLed): string {
  const f = m.fissaggio;
  if (f.tipo === 'viti') {
    return formatta(k.viti, {
      fori: numeroONon(f.fori),
      interasse: mmONon(f.interasseMm, 1),
      foro: mmONon(f.diametroForoMm, 1),
    });
  }
  if (f.tipo === 'magneti') {
    const piastrina =
      f.piastrinaFornita === null
        ? k.piastrina.nonDichiarata
        : f.piastrinaFornita
          ? k.piastrina.si
          : k.piastrina.no;
    return formatta(k.magneti, {
      numero: numeroONon(f.numero),
      d: mmONon(f.diametroMm, 1),
      piastrina,
    });
  }
  return nomi.fissaggi[f.tipo];
}

function driver(m: ModuloLed): string {
  const d = m.driver;
  if (d.tipo === 'integrato') return nomi.driver.integrato;
  const { l, w, h } = d.dimensioniMm;
  return formatta(k.driverEsterno, {
    l: formattaNumero(l, 0),
    w: formattaNumero(w, 0),
    h: formattaNumero(h, 0),
    cavo: mmONon(d.cavoMm),
  });
}

/** Righe di una luce USB a 5 V (compito 14.4b): i kit LED hanno già la loro riga. */
function righeUsb(l: Lampadina): (readonly [ReactNode, ReactNode])[] {
  if (l.alimentazione?.tipo !== 'usb_5V') return [];
  const { correnteMa, comando } = l.alimentazione;
  const corrente = correnteMa === null ? t.scheda.usbSenzaCorrente : valore(correnteMa, 'mA');
  return [
    [c.alimentazione, <TestoConTermini key="usb" testo={formatta(t.scheda.usb, { corrente })} />],
    [c.comando, comando ? t.comandi[comando] : t.scheda.nonDichiarato],
  ];
}

function alimentazione(m: ModuloLed): string {
  const a = m.alimentazione;
  return a.tipo === 'rete_230V'
    ? nomi.alimentazioni.rete_230V
    : formatta(k.bassaTensione, { volt: formattaNumero(a.volt, 0) });
}

/** Righe del kit LED piatto: disco, fissaggio, driver, alimentazione e marcatura CE con la fonte. */
function righeKit(m: ModuloLed, utente: boolean): (readonly [ReactNode, ReactNode])[] {
  const ce: readonly [ReactNode, ReactNode] = utente
    ? [
        <TestoConTermini key="ce" testo={c.ceUtente} />,
        m.ce.dichiarata ? k.ceUtenteSi : k.ceUtenteNo,
      ]
    : [
        <TestoConTermini key="ce" testo={c.ce} />,
        <>
          {k.ceSi}{' '}
          {m.ce.sourceIds.map((id) => (
            <SourceLink key={id} id={id} />
          ))}
        </>,
      ];
  return [
    [
      <TestoConTermini key="d" testo={c.disco} />,
      formatta(k.disco, {
        d: formattaNumero(m.discoMm.d, 0),
        s: formattaNumero(m.discoMm.spessore, m.discoMm.spessore % 1 ? 1 : 0),
      }),
    ],
    [c.fissaggio, fissaggio(m)],
    [<TestoConTermini key="dr" testo={c.driver} />, driver(m)],
    [c.alimentazione, <TestoConTermini key="al" testo={alimentazione(m)} />],
    ce,
  ];
}

/** Righe della batteria interna (compito 14.4a), con la fonte. */
function righeRicaricabile(r: Ricaricabile): (readonly [ReactNode, ReactNode])[] {
  const siNo = r.telecomando === null ? null : r.telecomando ? t.scheda.si : t.scheda.no;
  return [
    [
      <TestoConTermini key="b" testo={c.ricaricabile} />,
      <>
        {t.scheda.si}{' '}
        {r.sourceIds.map((id) => (
          <SourceLink key={id} id={id} />
        ))}
      </>,
    ],
    [c.lumenABatteria, valore(r.lumenABatteria, 'lm')],
    [c.autonomia, valore(r.autonomiaH, 'h', 1)],
    [c.ricarica, r.ricarica ? t.ricariche[r.ricarica] : t.scheda.nonDichiarato],
    [c.telecomando, siNo ?? t.scheda.nonDichiarato],
    [c.massa, valore(r.massaG, 'g')],
  ];
}

export interface SchedaLampadinaProps {
  lampadina: Lampadina;
  onElimina: () => void;
}

/** Scheda di dettaglio: tutti i campi, le fonti con il link e lo stato di verifica. */
export function SchedaLampadina({ lampadina: l, onElimina }: SchedaLampadinaProps) {
  const utente = eDellUtente(l);
  const idTitolo = useId();
  const righe: (readonly [ReactNode, ReactNode])[] = [
    [c.marca, l.brand],
    [c.modello, l.model],
    [c.codice, l.code ?? t.scheda.nonDichiarato],
    [c.attacco, etichettaAttacco(l.base)],
    [c.tecnologia, t.tecnologie[l.technology]],
    [c.potenza, valore(l.watt, 'W', l.watt % 1 === 0 ? 0 : 1)],
    [<TestoConTermini key="f" testo={c.flusso} />, valore(l.lumen, 'lm')],
    [c.efficienza, valore(l.lumen / l.watt, 'lm/W')],
    [c.controllo, t.controlli[l.control]],
    [c.smart, l.smart ? t.scheda.si : t.scheda.no],
    [<TestoConTermini key="c" testo={c.cct} />, cct(l)],
    [<TestoConTermini key="r" testo={c.cri} />, valore(l.cri, '')],
    [<TestoConTermini key="a" testo={c.fascio} />, valore(l.beamAngleDeg, '°')],
    ...(l.modulo ? righeKit(l.modulo, utente) : ([[c.ingombro, ingombro(l)]] as const)),
    ...righeUsb(l),
    ...(l.ricaricabile ? righeRicaricabile(l.ricaricabile) : []),
    ...(l.lengthM === null ? [] : ([[c.lunghezza, valore(l.lengthM, 'm', 1)]] as const)),
    ...(l.maxTempC === null ? [] : ([[c.temperatura, valore(l.maxTempC, '°C', 1)]] as const)),
    [
      c.distribuzione,
      utente && l.fotometria ? (
        formatta(t.scheda.distribuzioneFile, { nome: l.fotometria.nomeFile })
      ) : (
        <TestoConTermini testo={t.scheda.distribuzioneStimata} />
      ),
    ],
    [utente ? c.inserita : c.controllata, l.checkedOn],
  ];

  return (
    <section className="scheda-lampadina" aria-labelledby={idTitolo}>
      <div className="scheda-lampadina-intestazione">
        <h4 id={idTitolo}>
          {t.scheda.titolo}: {l.model}
        </h4>
        <BadgeLampadina lampadina={l} />
      </div>
      <dl className="scheda-lampadina-campi">
        {righe.map(([etichetta, testo], i) => (
          <div key={i}>
            <dt>{etichetta}</dt>
            <dd>{testo}</dd>
          </div>
        ))}
      </dl>
      {l.modulo && (
        <Warning livello="attenzione" titolo={k.avvisoTitolo}>
          <ul className="scheda-kit-avviso">
            {k.avviso.map((testo) => (
              <li key={testo}>
                <TestoConTermini testo={testo} />
              </li>
            ))}
          </ul>
        </Warning>
      )}
      {l.modulo && <LimitiKit limiti={l.modulo.limiti} luce={null} />}
      {l.note && (
        <p className="nota">
          <strong>{c.note}:</strong> {l.note}
        </p>
      )}
      {utente ? (
        <>
          <p className="nota">{t.scheda.utente}</p>
          <button type="button" className="pericolo" onClick={onElimina}>
            {t.scheda.elimina}
          </button>
        </>
      ) : (
        <p className="scheda-lampadina-fonti">
          <strong>{c.fonti}:</strong>{' '}
          {l.sourceIds.map((id) => (
            <SourceLink key={id} id={id} />
          ))}
        </p>
      )}
    </section>
  );
}
