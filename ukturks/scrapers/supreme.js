const UA = 'Mozilla/5.0';
const TMDB_KEY = '1865f43a0549ca50d341dd9ab8b29f49';
const BASE_URL = 'https://sup-nyp1.onrender.com';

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
function uniq(list) {
  const seen = {}; const out = [];
  for (const s of list) { if (!s || !s.url || seen[s.url]) continue; seen[s.url] = 1; out.push(s); }
  return out;
}
// json.dumps default separators (', ', ': ') — the Supreme config path is a literal b64 of that JSON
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
function fmtSize(value) {
  const n = Number(value);
  if (!isFinite(n) || n <= 0) return '';
  const gb = n / 1073741824;
  if (gb >= 1) return gb.toFixed(2) + ' GB';
  return Math.round(n / 1048576) + ' MB';
}
function parseQuality(resolution) {
  const r = String(resolution == null ? '' : resolution).toLowerCase();
  if (r.indexOf('2160') >= 0 || r === '4k') return '2160p';
  if (r.indexOf('1080') >= 0) return '1080p';
  if (r.indexOf('720') >= 0) return '720p';
  if (r.indexOf('480') >= 0) return '480p';
  return 'Unknown';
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
    { type: 'header', label: 'SUPREME (debrid required)' },
    { type: 'text', key: 'alldebrid', label: 'AllDebrid API key', defaultValue: '' },
    { type: 'text', key: 'premiumize', label: 'Premiumize API key', defaultValue: '' },
    { type: 'text', key: 'torbox', label: 'TorBox API key', defaultValue: '' },
    { type: 'text', key: 'realdebrid', label: 'Real-Debrid API key', defaultValue: '' },
    { type: 'info', label: 'SUPREME resolves torrents through the debrid account. Fill in at least one API key.' }
  ],

  getStreams: async function (tmdbId, mediaType, season, episode) {
    const s = (typeof SCRAPER_SETTINGS === 'object' && SCRAPER_SETTINGS) || {};
    const alldebrid = String(s.alldebrid || '').trim();
    const premiumize = String(s.premiumize || '').trim();
    const torbox = String(s.torbox || '').trim();
    const realdebrid = String(s.realdebrid || '').trim();
    if (!alldebrid && !premiumize && !torbox && !realdebrid) return [];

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

      const debrids = [];
      if (alldebrid) debrids.push({ id: 'alldebrid', key: alldebrid });
      if (premiumize) debrids.push({ id: 'premiumize', key: premiumize });
      if (torbox) debrids.push({ id: 'torbox', key: torbox });
      if (realdebrid) debrids.push({ id: 'realdebrid', key: realdebrid });

      const config = {
        providers: [
          'yts', 'eztv', 'tpb', 'tgx', '1337x', 'nyaa', 'solidtorrents',
          'rutor', 'kickass', 'magnetdl', 'torrentio', 'knaben', 'therarbg',
          'limetorrents', 'bitsearch', 'bt4g', 'torlock', 'torrentdownloads',
          'idope', 'zooqle', 'torrentz2', 'torrentfunk', 'btdig',
          'torrentsdb', 'rutracker', 'animetosho', 'subsplease', 'torrentscsv'
        ],
        maxQuality: '4k',
        sizeFilter: true,
        maxSizeBytes: 0,
        minSizeBytes: 536870912,
        minSeeders: 0,
        sortOrder: 'quality',
        prioritize: 'size_asc',
        dedupe: true,
        excludeCam: true,
        audioLanguage: 'all',
        maxResults: 50,
        codecs: [],
        debrids: debrids
      };
      const configB64 = b64url(pyJson(config));

      const path = isTv
        ? `stream/series/${imdbId}:${season}:${episode}.json`
        : `stream/movie/${imdbId}.json`;

      const r = await fetch(`${BASE_URL}/${configB64}/${path}`, { headers: { 'User-Agent': UA } });
      if (!r.ok) return [];
      const data = JSON.parse(await r.text());
      const raw = (data && data.streams) || [];

      const rows = [];
      for (const item of raw) {
        if (!item || !item.infoHash) continue;
        const qd = (item.quality && typeof item.quality === 'object') ? item.quality : {};
        const quality = parseQuality(qd.resolution);
        rows.push({
          q: quality,
          seeders: Number(item.seeders) || 0,
          stream: {
            title: title,
            name: `SUPREME - ${quality}`,
            url: `magnet:?xt=urn:btih:${item.infoHash}`,
            quality: qlab(quality, ''),
            infoHash: item.infoHash,
            seeders: Number(item.seeders) || 0,
            size: fmtSize(item.sizeBytes),
            fileIdx: item.fileIdx != null ? item.fileIdx : 0,
            headers: {},
            subtitles: []
          }
        });
      }

      rows.sort((a, b) => {
        if (a.seeders !== b.seeders) return b.seeders - a.seeders;
        if (a.q === b.q) return 0;
        return a.q < b.q ? 1 : -1;
      });
      return uniq(rows.slice(0, 30).map(r => r.stream));
    } catch (e) { return []; }
  }
};
