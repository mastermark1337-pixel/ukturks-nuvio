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
function slugify(text) {
  if (!text) return '';
  const normalized = text.toLowerCase()
    .replace(/[àáâãäå]/g, 'a').replace(/ç/g, 'c').replace(/[èéêë]/g, 'e').replace(/[ìíîï]/g, 'i')
    .replace(/ñ/g, 'n').replace(/[òóôõö]/g, 'o').replace(/[ùúûü]/g, 'u').replace(/[ýÿ]/g, 'y');
  return normalized.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
async function tmdbTitle(id, isTv) {
  try {
    const r = await fetch(`https://api.themoviedb.org/3/${isTv ? 'tv' : 'movie'}/${id}?api_key=${TMDB_KEY}`, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    const d = await r.json();
    return d.name || d.title || '';
  } catch (e) { return ''; }
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const BASE = 'https://3eyedraven.watch';
    const API = BASE + '/api';
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    try {
      const title = await tmdbTitle(id, isTv);
      if (!title) return [];
      const identifier = `${slugify(title)}-${id}`;
      const url = isTv ? `${API}/stream/${identifier}?season=${season}&episode=${episode}` : `${API}/stream/${identifier}`;
      const headers = { 'User-Agent': UA, Accept: 'application/json', Referer: BASE + '/', Origin: BASE };
      const r = await fetch(url, { headers: headers });
      if (r.status >= 300) return [];
      const payload = await r.json();
      const so = payload && payload.stream;
      const rawUrl = so && so.url;
      if (typeof rawUrl !== 'string' || !rawUrl) return [];
      const streamUrl = /^https?:\/\//.test(rawUrl) ? rawUrl : `${BASE}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
      if (!/^https?:\/\//.test(streamUrl)) return [];
      const built = stream(streamUrl, '3eyedraven', { quality: '1080p', type: so.format === 'hls' ? 'hls' : 'mp4', headers: headers });
      return built ? [built] : [];
    } catch (e) { return []; }
  }
};
