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
function b64url(s) {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function imdbOf(id, isTv) {
  if (String(id).startsWith('tt')) return String(id);
  try {
    const r = await fetch(`https://api.themoviedb.org/3/${isTv ? 'tv' : 'movie'}/${id}?api_key=${TMDB_KEY}&append_to_response=external_ids`, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    const d = await r.json();
    return d.imdb_id || (d.external_ids && d.external_ids.imdb_id) || 'tt' + id;
  } catch (e) { return 'tt' + id; }
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const ORIGIN = 'https://st.111477.xyz';
    const CONFIG = 'https://a.111477.xyz/::sort=file-desc::limit=3';
    const HEADERS = { 'User-Agent': UA, Accept: 'application/json, text/plain, */*' };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    try {
      const imdb = await imdbOf(id, isTv);
      const targets = [];
      if (imdb.startsWith('tt')) targets.push(imdb);
      targets.push(`tmdb:${id}`);
      const addonBase = `${ORIGIN}/config/${b64url(CONFIG)}`;
      const out = [];
      const seen = new Set();
      for (const target of targets) {
        const endpoint = isTv ? `${addonBase}/stream/series/${target}:${season}:${episode}.json` : `${addonBase}/stream/movie/${target}.json`;
        let payload;
        try {
          const r = await fetch(endpoint, { headers: HEADERS });
          if (r.status >= 300) continue;
          payload = await r.json();
        } catch (e) { continue; }
        const items = dig(payload, ['streams']);
        if (!Array.isArray(items) || !items.length) continue;
        for (const item of items) {
          if (!item || typeof item !== 'object') continue;
          const url = String(item.url || '').trim();
          if (!url.startsWith('http') || seen.has(url)) continue;
          seen.add(url);
          const label = String(item.title || '').trim() || String(item.name || '111477').trim();
          const built = stream(url, label, { headers: HEADERS });
          if (built) out.push(built);
        }
        if (out.length) break;
      }
      return out;
    } catch (e) { return []; }
  }
};
