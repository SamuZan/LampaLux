import { useState } from 'react';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { useApp } from '../store/progetto.ts';
import { tornaAlConfronto, useModificaB } from './azioniConfronto.ts';

const t = testi.confronto.vista;

/**
 * «Modifica B» del confronto A/B: sopra il wizard, finché il progetto aperto è B, ricorda che si
 * sta modificando B e riporta al confronto (A torna aperto e B si ricalcola).
 */
export function AvvisoModificaB() {
  const idB = useModificaB((s) => s.idB);
  const progetto = useApp((s) => s.progetto.meta);
  const [errore, setErrore] = useState(false);
  if (idB === null || idB !== progetto.id) return null;
  const torna = () => {
    setErrore(false);
    tornaAlConfronto().catch((e: unknown) => {
      console.error(e);
      setErrore(true);
    });
  };
  return (
    <p className="avviso-modifica-b" role="status">
      <span>{formatta(t.modificaB.testo, { nome: progetto.nome })}</span>
      <button type="button" className="primario" onClick={torna}>
        {t.modificaB.torna}
      </button>
      {errore && <span className="errore">{t.errori.operazione}</span>}
    </p>
  );
}
