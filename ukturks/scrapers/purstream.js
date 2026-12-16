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
async function tmdbMeta(id, isTv) {
  const out = { titles: [], year: null };
  try {
    const r = await fetch(`https://api.themoviedb.org/3/${isTv ? 'tv' : 'movie'}/${id}?api_key=${TMDB_KEY}&append_to_response=external_ids,alternative_titles`, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    const d = await r.json();
    const title = d.name || d.title || '';
    const orig = d.original_name || d.original_title || '';
    const rel = d.first_air_date || d.release_date || '';
    out.year = /^\d{4}/.test(rel) ? parseInt(rel.slice(0, 4), 10) : null;
    if (title) out.titles.push(title);
    if (orig && !out.titles.includes(orig)) out.titles.push(orig);
    const alts = (d.alternative_titles && (d.alternative_titles.titles || d.alternative_titles.results)) || [];
    for (const a of alts) { const t = a.title || a.name; if (t && !out.titles.includes(t)) out.titles.push(t); }
  } catch (e) {}
  return out;
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const DOMAIN = 'https://purstream.ad';
    const API = 'https://api.purstream.ad/api/v1';
    const HEADERS = { 'User-Agent': UA, Accept: 'application/json, text/plain, */*', Referer: DOMAIN + '/', Origin: DOMAIN, 'X-Requested-With': 'XMLHttpRequest', 'Sec-Fetch-Dest': 'empty', 'Sec-Fetch-Mode': 'cors', 'Sec-Fetch-Site': 'same-site' };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    try {
      const meta = await tmdbMeta(id, isTv);
      if (!meta.titles.length) return [];
      const title = meta.titles[0];
      const sr = await fetch(`${API}/search-bar/search/${encodeURIComponent(title)}`, { headers: HEADERS });
      const search = await sr.json();
      const items = dig(search, ['data', 'items', 'movies', 'items']) || [];
      if (!Array.isArray(items)) return [];
      const wantedType = isTv ? 'tv' : 'movie';
      const lower = title.toLowerCase();
      let match = null;
      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        const itemTitle = dig(item, ['title']);
        const release = dig(item, ['release_date']);
        if (dig(item, ['type']) === wantedType && typeof itemTitle === 'string' && itemTitle.toLowerCase() === lower &&
            (meta.year == null || (typeof release === 'string' && release.startsWith(String(meta.year))))) {
          match = item;
          break;
        }
      }
      if (match == null) {
        for (const item of items) {
          if (item && typeof item === 'object' && dig(item, ['type']) === wantedType) { match = item; break; }
        }
      }
      if (!match || !match.id) return [];
      const url = isTv ? `${API}/stream/${match.id}/episode?season=${season}&episode=${episode}` : `${API}/stream/${match.id}`;
      const pr = await fetch(url, { headers: HEADERS });
      const payload = await pr.json();
      const sources = dig(payload, ['data', 'items', 'sources']);
      if (dig(payload, ['type']) !== 'success' || !Array.isArray(sources) || !sources.length) return [];
      const chosen = sources.find(s => s && typeof s === 'object' && dig(s, ['stream_url']));
      if (!chosen) return [];
      const built = stream(chosen.stream_url, 'purstream', { quality: String(chosen.source_name || 'Auto'), type: chosen.format || 'hls', headers: { 'User-Agent': UA, Referer: DOMAIN + '/' } });
      return built ? [built] : [];
    } catch (e) { return []; }
  }
};
