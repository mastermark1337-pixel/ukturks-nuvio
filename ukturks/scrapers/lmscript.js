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
async function tmdbTitles(id) {
  const out = [];
  try {
    const r = await fetch(`https://api.themoviedb.org/3/movie/${id}?api_key=${TMDB_KEY}&append_to_response=external_ids,alternative_titles`, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    const d = await r.json();
    if (d.title) out.push(d.title);
    if (d.original_title && !out.includes(d.original_title)) out.push(d.original_title);
    const alts = (d.alternative_titles && (d.alternative_titles.titles || d.alternative_titles.results)) || [];
    for (const a of alts) { const t = a.title || a.name; if (t && !out.includes(t)) out.push(t); }
  } catch (e) {}
  return out;
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const BASE = 'https://lmscript.xyz';
    const REFERER = 'https://lookmovie2.to/';
    const ORDER = ['1080p', '720p', '480p', '360p'];
    const id = idOf(tmdbId);
    if (!id) return [];
    if ((mediaType === 'tv' || mediaType === 'series') && season != null && episode != null) return [];
    try {
      const titles = await tmdbTitles(id);
      if (!titles.length) return [];
      let movie = null;
      for (const title of titles) {
        const r = await fetch(`${BASE}/v1/movies?filters[q]=${encodeURIComponent(title)}&expand=streams`);
        if (!r.ok) continue;
        let data;
        try { data = await r.json(); } catch (e) { continue; }
        const items = data && data.items;
        if (!Array.isArray(items)) continue;
        for (const item of items) {
          if (!item || typeof item !== 'object') continue;
          if (String(item.tmdb_prefix) === id || String(item.tmdb_id) === id || (typeof item.title === 'string' && item.title.toLowerCase() === title.toLowerCase())) {
            movie = item;
            break;
          }
        }
        if (movie) break;
      }
      if (!movie) return [];
      const streams = movie.streams && typeof movie.streams === 'object' && !Array.isArray(movie.streams) ? movie.streams : {};
      const keys = Object.keys(streams).sort((a, b) => {
        const ia = ORDER.indexOf(a), ib = ORDER.indexOf(b);
        return (ia < 0 ? ORDER.length : ia) - (ib < 0 ? ORDER.length : ib);
      });
      const out = [];
      for (const quality of keys) {
        const built = stream(String(streams[quality]), `LookMovie - ${quality}`, { quality: quality, headers: { Referer: REFERER, 'User-Agent': UA } });
        if (built) out.push(built);
      }
      return out;
    } catch (e) { return []; }
  }
};
