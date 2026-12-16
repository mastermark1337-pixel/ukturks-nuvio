const UA = 'Mozilla/5.0';
const TMDB_KEY = '1865f43a0549ca50d341dd9ab8b29f49';
const BASE_URL = 'https://torrentio.strem.fun/sort=seeders/stream';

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
function parseSeeders(title) {
  const m = String(title || '').match(/\u{1F464}\s*(\d+)/u);
  return m ? parseInt(m[1], 10) : 0;
}
function parseQuality(name) {
  const t = String(name || '').toLowerCase();
  if (t.indexOf('2160p') >= 0 || t.indexOf('4k') >= 0) return '2160p';
  if (t.indexOf('1080p') >= 0) return '1080p';
  if (t.indexOf('720p') >= 0) return '720p';
  if (t.indexOf('480p') >= 0) return '480p';
  return 'Unknown';
}
function parseSize(title) {
  const m = String(title || '').match(/\u{1F4BE}\s*([\d.]+\s*[KMGT]B)/iu);
  return m ? m[1] : '';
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
  getStreams: async function (tmdbId, mediaType, season, episode) {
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

      const apiUrl = isTv
        ? `${BASE_URL}/series/${imdbId}:${season}:${episode}.json`
        : `${BASE_URL}/movie/${imdbId}.json`;

      const r = await fetch(apiUrl, { headers: { 'User-Agent': UA } });
      if (!r.ok) return [];
      const data = JSON.parse(await r.text());
      const raw = (data && data.streams) || [];

      const torrents = [];
      for (const item of raw) {
        if (!item || !item.infoHash) continue;
        const stitle = item.title || '';
        const name = item.name || '';

        const seeders = parseSeeders(stitle);
        if (seeders <= 1) continue;

        const quality = parseQuality(name);
        const size = parseSize(stitle);

        torrents.push({
          title: title,
          name: `[DEBRID] Torrentio - ${quality}`,
          url: `magnet:?xt=urn:btih:${item.infoHash}`,
          quality: qlab(quality, ''),
          infoHash: item.infoHash,
          seeders: seeders,
          size: size,
          fileIdx: item.fileIdx != null ? item.fileIdx : 0,
          headers: {},
          subtitles: []
        });
      }

      torrents.sort((a, b) => b.seeders - a.seeders);
      return uniq(torrents.slice(0, 5));
    } catch (e) { return []; }
  }
};
