import { describe, expect, it } from 'vitest';
import { coordinateDaIndirizzoOsm, indirizzoRicercaOsm } from '../src/steps/coordinateOsm.ts';

describe('coordinate da OpenStreetMap', () => {
  it('ricerca della città con il nome codificato', () => {
    expect(indirizzoRicercaOsm(' Reggio Emilia ')).toBe(
      'https://www.openstreetmap.org/search?query=Reggio%20Emilia',
    );
  });

  it('centro della mappa: #map=zoom/lat/lon', () => {
    expect(
      coordinateDaIndirizzoOsm('https://www.openstreetmap.org/#map=12/41.8933/12.4829'),
    ).toEqual({ lat: 41.8933, lon: 12.4829 });
    expect(
      coordinateDaIndirizzoOsm(
        'https://www.openstreetmap.org/search?query=roma#map=11/41.89/12.48',
      ),
    ).toEqual({ lat: 41.89, lon: 12.48 });
  });

  it('il segnaposto (mlat/mlon) vince sul centro della mappa', () => {
    expect(
      coordinateDaIndirizzoOsm(
        'https://www.openstreetmap.org/?mlat=-33.8688&mlon=151.2093#map=10/-33.5/151.0',
      ),
    ).toEqual({ lat: -33.8688, lon: 151.2093 });
  });

  it('osm.org e i layer dopo le coordinate vanno bene', () => {
    expect(coordinateDaIndirizzoOsm('https://osm.org/#map=8/45.4642/9.1900&layers=C')).toEqual({
      lat: 45.4642,
      lon: 9.19,
    });
  });

  it('indirizzi senza coordinate, di altri siti o fuori dai limiti: null', () => {
    expect(coordinateDaIndirizzoOsm('https://www.openstreetmap.org/node/123')).toBeNull();
    expect(coordinateDaIndirizzoOsm('https://example.com/#map=12/41.9/12.5')).toBeNull();
    expect(coordinateDaIndirizzoOsm('https://www.openstreetmap.org/#map=12/95/12.5')).toBeNull();
    expect(coordinateDaIndirizzoOsm('Roma')).toBeNull();
  });
});
