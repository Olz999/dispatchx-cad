'use strict';
// Which map tile server is used. One place decides, so changing it in Settings changes every map in the game.
const SOURCES = require('../src/shared/tile-sources.json');
const OSM = SOURCES.osm.url;

/** The tile address template for the player's choice. Falls back to the standard OpenStreetMap server when a key or address is missing. */
function resolve(settings) {
  const t = (settings && settings.tileSource) || {};
  const id = SOURCES[t.provider] ? t.provider : 'osm';
  let url = id === 'custom' ? String(t.url || '').trim() : SOURCES[id].url;
  const key = String(t.key || '').trim();
  if (SOURCES[id].key) { if (!key) return { id: 'osm', url: OSM, fellBack: true }; url = url.replace('{key}', encodeURIComponent(key)); }
  if (!/^https:\/\/.+\{z\}.*\{x\}.*\{y\}|^https:\/\/.+\{z\}.*\{y\}.*\{x\}/.test(url)) return { id: 'osm', url: OSM, fellBack: true };
  return { id, url, fellBack: false };
}
const tileUrl = (src, z, x, y) => src.url.replace('{z}', z).replace('{x}', x).replace('{y}', y);
module.exports = { resolve, tileUrl, SOURCES };
