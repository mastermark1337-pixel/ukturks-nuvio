const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36';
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
function kindOf(given, url) {
  const text = String(given || '').toLowerCase();
  if (text) {
    if (text === 'hls' || text === 'm3u8') return 'hls';
    if (text === 'dash' || text === 'mpd') return 'dash';
    return text;
  }
  const low = String(url || '').toLowerCase();
  if (low.includes('.m3u8')) return 'hls';
  if (low.includes('.mpd')) return 'dash';
  if (low.includes('.mkv')) return 'mkv';
  return 'mp4';
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const BASE = 'https://willowmovies.com';
    const HEADERS = { 'User-Agent': UA, Referer: BASE + '/', Origin: BASE, Accept: 'application/json, text/plain, */*', 'Accept-Language': 'en-US,en;q=0.9' };
    const PLAYBACK = { 'User-Agent': UA, Referer: BASE + '/', Origin: BASE };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    function extract(data, fallback) {
      const out = [];
      if (!data || typeof data !== 'object') return out;
      const name = dig(data, ['source', 'name']) || dig(data, ['source', 'id']) || fallback || 'Default';
      const qualities = data.qualities;
      if (Array.isArray(qualities)) {
        for (const item of qualities) {
          if (!item || typeof item !== 'object') continue;
          const url = item.url;
          if (typeof url !== 'string' || !url) continue;
          let quality = String(item.quality || 'Auto').trim();
          if (quality === '0p') quality = 'Auto';
          else if (/^\d+$/.test(quality)) quality += 'p';
          const built = stream(url, `Willow - ${name}`, { quality: quality, type: kindOf(item.type, url), headers: PLAYBACK });
          if (built) out.push(built);
        }
      }
      const src = data.src;
      if (typeof src === 'string' && src) {
        const built = stream(src, `Willow - ${name}`, { type: kindOf(data.type, src), headers: PLAYBACK });
        if (built) out.push(built);
      }
      return out;
    }
    try {
      const query = isTv ? `id=${id}&type=tv&s=${season}&e=${episode}` : `id=${id}&type=movie`;
      const r = await fetch(`${BASE}/api/stream?${query}`, { headers: HEADERS });
      if (r.status >= 300) return [];
      let initial;
      try { initial = await r.json(); } catch (e) { return []; }
      const out = [];
      const seen = new Set();
      for (const item of extract(initial)) {
        if (!seen.has(item.url)) { seen.add(item.url); out.push(item); }
      }
      const current = dig(initial, ['source', 'id']);
      const extra = Array.isArray(initial.sources) ? initial.sources : [];
      for (const src of extra) {
        if (!src || typeof src !== 'object' || !src.id || src.id === current) continue;
        try {
          const rr = await fetch(`${BASE}/api/stream?${query}&source=${src.id}`, { headers: HEADERS });
          if (rr.status >= 300) continue;
          const data = await rr.json();
          for (const item of extract(data, src.name || src.id)) {
            if (!seen.has(item.url)) { seen.add(item.url); out.push(item); }
          }
        } catch (e) {}
      }
      return out;
    } catch (e) { return []; }
  }
};
