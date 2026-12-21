import type { ComponentType } from 'react';
import type { IdStep } from '../store/progetto.ts';
import { Step1Tipo } from '../steps/Step1Tipo.tsx';
import { Step2Forma } from '../steps/Step2Forma.tsx';
import { Step3Lampadina } from '../steps/Step3Lampadina.tsx';
import { Step4Materiale } from '../steps/Step4Materiale.tsx';
import { Step5Stanza } from '../steps/Step5Stanza.tsx';
import { Step6Simulazione } from '../steps/Step6Simulazione.tsx';
import { Step7Export } from '../steps/Step7Export.tsx';

/** Componente di ciascuno step, nello stesso ordine di ID_STEP. */
export const COMPONENTI_STEP: Record<IdStep, ComponentType> = {
  tipo: Step1Tipo,
  forma: Step2Forma,
  lampadina: Step3Lampadina,
  materiale: Step4Materiale,
  stanza: Step5Stanza,
  simulazione: Step6Simulazione,
  export: Step7Export,
};
