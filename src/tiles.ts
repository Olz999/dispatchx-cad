import SOURCES from './shared/tile-sources.json';
export const TILE_SOURCES: Record<string, any> = SOURCES;
/** A short code that changes whenever the chosen tile server changes, so the map reloads its pictures. */
export const tileSig = (settings: any) => { const t = settings?.tileSource || {}; return [t.provider || 'osm', (t.key || '').length, (t.url || '').length].join('-') + ':' + (t.key || '').slice(-4) + (t.url || '').slice(-6); };
export const tileCredit = (settings: any) => (TILE_SOURCES[settings?.tileSource?.provider || 'osm'] || TILE_SOURCES.osm).credit;
