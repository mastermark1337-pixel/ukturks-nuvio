const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36';
const TMDB_KEY = (typeof TMDB_API_KEY !== 'undefined' && TMDB_API_KEY) || 'b3556f3b206e16f82df4d1f6fd4545e6';
function idOf(x) { const t = String(x || ''); if (/^https?:/i.test(t)) { const m = t.match(/\/(?:movie|tv)\/(\d+)/); return m ? m[1] : null; } return t; }
function qlab(raw, url) {
  let t = String(raw == null ? '' : raw).trim().toLowerCase();
  const u = String(url || '').toLowerCase();
  if (t.includes('4k') || t.includes('2160') || t === 'uhd') return '4K';
  if (t === 'fhd' || t === 'fullhd' || t === 'full hd') return '1080p';
  if (t === 'hd') return '720p';
  if (t === 'sd') return '480p';
  for (const h of [1440, 1080, 720, 480, 360, 240]) if (t.includes(String(h))) return h + 'p';
  if (['auto', 'hd', 'sd', 'unknown', ''].includes(t)) {
    if (u.includes('2160') || u.includes('4k')) return '4K';
    for (const h of [1440, 1080, 720, 480, 360, 240]) if (u.includes(h + 'p')) return h + 'p';
    return 'Auto';
  }
  if (/^\d+$/.test(t)) return t + 'p';
  return t || 'Auto';
}
function styp(url, given) {
  const g = String(given || '').toLowerCase();
  if (g === 'hls' || g === 'm3u8') return 'hls';
  if (g === 'dash' || g === 'mpd') return 'dash';
  const u = String(url || '').toLowerCase();
  if (u.includes('.m3u8')) return 'hls';
  if (u.includes('.mpd')) return 'dash';
  return 'mp4';
}
function stream(url, server, o) {
  o = o || {};
  if (typeof url !== 'string') return null;
  url = url.trim();
  if (!/^https?:\/\//i.test(url)) return null;
  return { title: o.title || '', name: server || 'Server', url: url, quality: qlab(o.quality || 'Auto', url), type: styp(url, o.type), headers: o.headers || {}, subtitles: o.subtitles || [] };
}
const dig = (v, p, d) => { for (const k of p) { if (v == null) return d; v = v[k]; } return v === undefined ? d : v; };
const STORAGE_RE = /window\[['"](?:movie|show)_storage['"]\]\s*=\s*\{([^}]+)\}/;
const ID_MOVIE_RE = /['"]?(?:id_movie|movieId)['"]?\s*[:=]\s*['"]?(\d+)['"]?/i;
const SEASONS_RE = /seasons\s*:\s*(\[[\s\S]+?\])\s*[,}]/;
const EP_ID_RE = /id_episode['"]?\s*[:=]\s*['"]?(\d+)['"]?/ig;

function episodeId(page, season, episode) {
  const storage = page.match(STORAGE_RE);
  if (storage) {
    const sm = storage[1].match(SEASONS_RE);
    if (sm) {
      try {
        const seasons = JSON.parse(sm[1]);
        const target = seasons.find(item => {
          const s = dig(item, ['season']);
          return String(s != null ? s : dig(item, ['meta', 'season'])) === String(season);
        });
        if (target) {
          const eps = target.episodes;
          let found = null;
          if (Array.isArray(eps)) found = eps.find(e => String(dig(e, ['episode'])) === String(episode));
          else if (eps && typeof eps === 'object') found = eps[String(episode)] || Object.keys(eps).map(k => eps[k]).find(e => String(dig(e, ['episode'])) === String(episode));
          if (found) return String(found.id_episode || found.id);
        }
      } catch (e) {}
    }
  }
  const matches = [];
  EP_ID_RE.lastIndex = 0;
  let m;
  while ((m = EP_ID_RE.exec(page)) !== null) matches.push({ idx: m.index, end: m.index + m[0].length, id: m[1] });
  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const before = page.slice(i === 0 ? 0 : matches[i - 1].end, cur.idx);
    const after = page.slice(cur.end, i + 1 < matches.length ? matches[i + 1].idx : page.length);
    const context = (before.length > 300 ? before.slice(-300) : before) + (after.length > 300 ? after.slice(0, 300) : after);
    if (new RegExp(`['"]?episode['"]?\\s*[:=]\\s*['"]?${episode}['"]?`, 'i').test(context) &&
        new RegExp(`['"]?season['"]?\\s*[:=]\\s*['"]?${season}['"]?`, 'i').test(context)) return cur.id;
  }
  let mm = page.match(new RegExp(`data-season=["']${season}["'][^>]*?data-episode=["']${episode}["'][^>]*?data-id=["'](\\d+)["']`, 'i')) ||
           page.match(new RegExp(`data-episode=["']${episode}["'][^>]*?data-season=["']${season}["'][^>]*?data-id=["'](\\d+)["']`, 'i'));
  return mm ? mm[1] : null;
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const DOMAINS = ['https://www.lookmovie2.to', 'https://lookmovie2.to', 'https://lookmovie.foundation'];
    const BASE_HEADERS = { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    try {
      let meta;
      try {
        const mr = await fetch(`https://api.themoviedb.org/3/${isTv ? 'tv' : 'movie'}/${id}?api_key=${TMDB_KEY}`, { headers: { 'User-Agent': UA } });
        meta = await mr.json();
      } catch (e) { return []; }
      const title = (meta.title || meta.name) || '';
      const date = String(meta.first_air_date || meta.release_date || '');
      const year = date.slice(0, 4);
      if (!title) return [];
      let match = null, base = null;
      const typeSegment = isTv ? 'shows' : 'movies';
      for (const domain of DOMAINS) {
        try {
          const headers = Object.assign({}, BASE_HEADERS, { Accept: 'application/json', Referer: domain + '/', 'X-Requested-With': 'XMLHttpRequest' });
          const r = await fetch(`${domain}/api/v1/${typeSegment}/do-search/?q=${encodeURIComponent(title)}`, { headers: headers });
          if (!r.ok) continue;
          const data = await r.json();
          const results = dig(data, ['result']);
          if (Array.isArray(results) && results.length) {
            match = results.find(x => String(dig(x, ['year'])) === year) ||
                    results.find(x => typeof dig(x, ['title']) === 'string' && dig(x, ['title']).toLowerCase() === title.toLowerCase()) ||
                    results[0];
            if (match) { base = domain; break; }
          }
        } catch (e) { continue; }
      }
      if (!match || !base || !match.slug) return [];
      const pageHeaders = Object.assign({}, BASE_HEADERS, { Accept: 'text/html', Referer: base + '/' });
      const pr = await fetch(`${base}/${typeSegment}/play/${match.slug}`, { headers: pageHeaders });
      const page = await pr.text();
      const storage = page.match(STORAGE_RE);
      if (!storage) return [];
      const hashM = storage[1].match(/hash\s*:\s*['"]([^'"]+)['"]/);
      const expM = storage[1].match(/expires\s*:\s*(\d+)/);
      if (!hashM || !expM) return [];
      let streamId = isTv ? episodeId(page, season, episode) : (match.id_movie || match.id);
      if (typeof streamId === 'string' && !/^\d+$/.test(streamId)) {
        const im = page.match(ID_MOVIE_RE);
        streamId = im ? im[1] : null;
      }
      if (streamId == null) return [];
      const accessHeaders = Object.assign({}, BASE_HEADERS, { Accept: 'application/json', Referer: base + '/', 'X-Requested-With': 'XMLHttpRequest' });
      const kind = isTv ? 'episode' : 'movie';
      const ar = await fetch(`${base}/api/v1/security/${kind}-access?id_${kind}=${streamId}&hash=${hashM[1]}&expires=${expM[1]}`, { headers: accessHeaders });
      if (!ar.ok) return [];
      const data = await ar.json();
      const streams = dig(data, ['streams']) || dig(data, ['result', 'streams']) || dig(data, ['data', 'streams']) || data;
      if (!streams || typeof streams !== 'object' || Array.isArray(streams)) return [];
      const out = [];
      for (const key of Object.keys(streams)) {
        const value = streams[key];
        if (typeof value === 'string' && value.includes('.m3u8')) {
          const built = stream(value, `LookMovie - ${key}`, { quality: String(key), type: 'hls', headers: accessHeaders });
          if (built) out.push(built);
        }
      }
      return out;
    } catch (e) { return []; }
  }
};
