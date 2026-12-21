import { describe, expect, it } from 'vitest';
import { campiManifestBase, indirizzoSito, normalizzaBase } from '../src/app/baseSito.ts';

describe('base del sito (compito 12.1)', () => {
  it('senza variabile la base è /', () => {
    expect(normalizzaBase(undefined)).toBe('/');
    expect(normalizzaBase('')).toBe('/');
    expect(normalizzaBase('  ')).toBe('/');
    expect(normalizzaBase('/')).toBe('/');
  });

  it('/LampaLux/ resta com’è', () => {
    expect(normalizzaBase('/LampaLux/')).toBe('/LampaLux/');
  });

  it('aggiunge le barre mancanti e toglie quelle doppie, senza cambiare le maiuscole', () => {
    expect(normalizzaBase('LampaLux')).toBe('/LampaLux/');
    expect(normalizzaBase('/LampaLux')).toBe('/LampaLux/');
    expect(normalizzaBase('LampaLux/')).toBe('/LampaLux/');
    expect(normalizzaBase(' //LampaLux// ')).toBe('/LampaLux/');
    expect(normalizzaBase('a/b')).toBe('/a/b/');
  });

  it('manifest: con la base predefinita id, start_url e scope restano /', () => {
    expect(campiManifestBase(normalizzaBase(undefined))).toEqual({
      id: '/',
      start_url: '/',
      scope: '/',
    });
  });

  it("indirizzo del sito: assoluto solo con un'origine https", () => {
    expect(indirizzoSito('https://samuzan.github.io', '/LampaLux/')).toBe(
      'https://samuzan.github.io/LampaLux/',
    );
    expect(indirizzoSito('https://samuzan.github.io/', 'LampaLux')).toBe(
      'https://samuzan.github.io/LampaLux/',
    );
    expect(indirizzoSito(undefined, '/')).toBe('/');
    expect(indirizzoSito('', '/LampaLux/')).toBe('/LampaLux/');
    expect(indirizzoSito('http://esempio.it', '/')).toBe('/');
    expect(indirizzoSito('https://esempio.it/cartella', '/')).toBe('/');
  });

  it('manifest: con /LampaLux/ tutti e tre seguono la base', () => {
    expect(campiManifestBase('LampaLux')).toEqual({
      id: '/LampaLux/',
      start_url: '/LampaLux/',
      scope: '/LampaLux/',
    });
  });
});
