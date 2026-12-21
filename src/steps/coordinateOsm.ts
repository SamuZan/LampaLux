/**
 * Coordinate da OpenStreetMap senza usare servizi automatici: l'utente apre openstreetmap.org
 * (ricerca della città in una nuova scheda) e incolla in Lampalux l'indirizzo della pagina della
 * mappa. Funzioni pure, testate in tests/coordinate-osm.test.ts.
 */

/** Pagina di ricerca di openstreetmap.org per una città. */
export function indirizzoRicercaOsm(citta: string): string {
  return `https://www.openstreetmap.org/search?query=${encodeURIComponent(citta.trim())}`;
}

const numero = (testo: string | null | undefined): number | null => {
  if (testo === null || testo === undefined || testo.trim() === '') return null;
  const n = Number(testo);
  return Number.isFinite(n) ? n : null;
};

const valide = (lat: number | null, lon: number | null) =>
  lat !== null && lon !== null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

/**
 * Latitudine e longitudine da un indirizzo di openstreetmap.org, o null se non ci sono.
 * Si guarda prima il segnaposto (`?mlat=…&mlon=…`, il punto preciso), poi il centro della mappa
 * (`#map=zoom/lat/lon`). Si accettano solo indirizzi di openstreetmap.org (o osm.org).
 */
export function coordinateDaIndirizzoOsm(testo: string): { lat: number; lon: number } | null {
  let url: URL;
  try {
    url = new URL(testo.trim());
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\./, '');
  if (host !== 'openstreetmap.org' && host !== 'osm.org') return null;

  const mlat = numero(url.searchParams.get('mlat'));
  const mlon = numero(url.searchParams.get('mlon'));
  if (valide(mlat, mlon)) return { lat: mlat as number, lon: mlon as number };

  const mappa = /(?:^|&)map=[\d.]+\/(-?[\d.]+)\/(-?[\d.]+)/.exec(url.hash.replace(/^#/, ''));
  const lat = numero(mappa?.[1]);
  const lon = numero(mappa?.[2]);
  return valide(lat, lon) ? { lat: lat as number, lon: lon as number } : null;
}
