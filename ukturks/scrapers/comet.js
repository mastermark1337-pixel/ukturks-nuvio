const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';
const TMDB_KEY = '1865f43a0549ca50d341dd9ab8b29f49';
const BASE_URL = 'https://comet.elfhosted.com';

function idOf(x) {
  const t = String(x == null ? '' : x).replace(/^tmdb:/i, '').trim();
  if (/^https?:/i.test(t)) { const m = t.match(/\/(?:movie|tv)\/(\d+)/); return m ? m[1] : null; }
  return t || null;
}
function qlab(raw, url) {
  const t = String(raw == null ? '' : raw).trim().toLowerCase();
  const u = String(url || '').toLowerCase();
  if (t.indexOf('4k') >= 0 || t.indexOf('2160') >= 0 || t === 'uhd') return '4K';
  if (t === 'fhd' || t === 'fullhd' || t === 'full hd') return '1080p';
  if (t === 'hd') return '720p';
  if (t === 'sd') return '480p';
  for (const h of [1440, 1080, 720, 480, 360, 240]) if (t.indexOf(String(h)) >= 0) return h + 'p';
  if (t === '' || t === 'auto' || t === 'unknown') {
    if (u.indexOf('2160') >= 0 || u.indexOf('4k') >= 0) return '4K';
    for (const h of [1440, 1080, 720, 480, 360, 240]) if (u.indexOf(h + 'p') >= 0) return h + 'p';
    return 'Auto';
  }
  if (/^\d+$/.test(t)) return t + 'p';
  return t;
}
function styp(url, given) {
  const g = String(given || '').toLowerCase();
  if (g === 'hls' || g === 'm3u8') return 'hls';
  if (g === 'dash' || g === 'mpd') return 'dash';
  const u = String(url || '').toLowerCase();
  if (u.indexOf('.m3u8') >= 0) return 'hls';
  if (u.indexOf('.mpd') >= 0) return 'dash';
  return 'mp4';
}
function stream(url, server, o) {
  o = o || {};
  if (typeof url !== 'string') return null;
  url = url.trim();
  if (!/^https?:\/\//i.test(url)) return null;
  const out = {
    title: o.title || '',
    name: server || 'Server',
    url: url,
    quality: qlab(o.quality, url),
    type: styp(url, o.type),
    headers: o.headers || {},
    subtitles: o.subtitles || []
  };
  if (o.seeders != null) out.seeders = o.seeders;
  if (o.peers != null) out.peers = o.peers;
  if (o.infoHash) out.infoHash = o.infoHash;
  return out;
}
function uniq(list) {
  const seen = {}; const out = [];
  for (const s of list) { if (!s || !s.url || seen[s.url]) continue; seen[s.url] = 1; out.push(s); }
  return out;
}
// json.dumps default separators (', ', ': ') — the Comet config path is a literal b64 of that JSON
function pyJson(v) {
  if (v === null) return 'null';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(pyJson).join(', ') + ']';
  const keys = Object.keys(v);
  return '{' + keys.map(k => JSON.stringify(k) + ': ' + pyJson(v[k])).join(', ') + '}';
}
function b64url(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_');
}
async function tmdbLookup(id, isTv) {
  const out = { imdb: null, title: '' };
  try {
    const r = await fetch(`https://api.themoviedb.org/3/${isTv ? 'tv' : 'movie'}/${id}?api_key=${TMDB_KEY}&append_to_response=external_ids`, { headers: { 'User-Agent': UA } });
    if (!r.ok) return out;
    const d = JSON.parse(await r.text());
    out.title = d.name || d.title || d.original_title || '';
    out.imdb = d.imdb_id || (d.external_ids && d.external_ids.imdb_id) || null;
  } catch (e) {}
  return out;
}

module.exports = {
  onSettings: [
    { type: 'header', label: 'Comet (debrid required)' },
    { type: 'text', key: 'realdebrid', label: 'Real-Debrid API key', defaultValue: '' },
    { type: 'text', key: 'torbox', label: 'TorBox API key', defaultValue: '' },
    { type: 'text', key: 'premiumize', label: 'Premiumize API key', defaultValue: '' },
    { type: 'text', key: 'alldebrid', label: 'AllDebrid API key', defaultValue: '' },
    { type: 'info', label: 'Comet returns cached debrid streams only. Fill in at least one API key.' }
  ],

  getStreams: async function (tmdbId, mediaType, season, episode) {
    const s = (typeof SCRAPER_SETTINGS === 'object' && SCRAPER_SETTINGS) || {};
    const realdebrid = String(s.realdebrid || '').trim();
    const torbox = String(s.torbox || '').trim();
    const premiumize = String(s.premiumize || '').trim();
    const alldebrid = String(s.alldebrid || '').trim();
    if (!realdebrid && !torbox && !premiumize && !alldebrid) return [];

    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;

    try {
      let imdbId = null;
      let title = '';
      if (/^tt\d+$/.test(id)) {
        imdbId = id;
      } else {
        const m = await tmdbLookup(id, isTv);
        imdbId = m.imdb;
        title = m.title;
      }
      if (!imdbId) return [];

      const debridServices = [];
      if (realdebrid) debridServices.push({ service: 'realdebrid', apiKey: realdebrid });
      if (torbox) debridServices.push({ service: 'torbox', apiKey: torbox });
      if (premiumize) debridServices.push({ service: 'premiumize', apiKey: premiumize });
      if (alldebrid) debridServices.push({ service: 'alldebrid', apiKey: alldebrid });

      const config = {
        maxResultsPerResolution: 0,
        maxSize: 0,
        cachedOnly: true,
        sortCachedUncachedTogether: false,
        removeTrash: true,
        resultFormat: ['all'],
        debridServices: debridServices,
        enableTorrent: false,
        deduplicateStreams: false,
        scrapeDebridAccountTorrents: false,
        debridStreamProxyPassword: '',
        languages: { required: [], allowed: [], exclude: [], preferred: [] },
        resolutions: { unknown: false },
        options: {
          remove_ranks_under: -10000000000,
          allow_english_in_languages: false,
          remove_unknown_languages: false
        }
      };
      const configB64 = b64url(pyJson(config));

      const path = isTv
        ? `stream/series/${imdbId}:${season}:${episode}.json`
        : `stream/movie/${imdbId}.json`;

      const r = await fetch(`${BASE_URL}/${configB64}/${path}`, { headers: { 'User-Agent': UA } });
      if (!r.ok) return [];
      const data = JSON.parse(await r.text());
      const raw = (data && data.streams) || [];

      const out = [];
      for (const item of raw) {
        if (!item || typeof item.url !== 'string' || !item.url) continue;
        const name = item.name || 'Comet';
        const desc = String(item.description || '');
        const sm = desc.match(/\u{1F464}\s*(\d+)/u);
        const seeders = sm ? parseInt(sm[1], 10) : 0;
        const built = stream(item.url, name, {
          title: title,
          quality: name,
          type: item.url.indexOf('.m3u8') >= 0 ? 'hls' : 'mp4',
          seeders: seeders
        });
        if (built) out.push(built);
      }
      out.sort((a, b) => (b.seeders || 0) - (a.seeders || 0));
      return uniq(out.slice(0, 15));
    } catch (e) { return []; }
  }
};
