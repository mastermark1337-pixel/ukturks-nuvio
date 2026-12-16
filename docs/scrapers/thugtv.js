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

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const BASE = 'https://thugtv.online';
    const API = 'https://api.thugtv.online/api';
    const HEADERS = { Accept: 'application/json', Referer: BASE + '/', Origin: BASE, 'User-Agent': UA };
    const PLAY = { Referer: BASE + '/', Origin: BASE };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    try {
      const path = isTv ? `/stream/tv/${id}/${season}/${episode}` : `/stream/movie/${id}`;
      const r = await fetch(API + path, { headers: HEADERS });
      if (!r.ok) return [];
      const payload = await r.json();
      const sources = dig(payload, ['sources']);
      if (!Array.isArray(sources) || !sources.length) return [];
      const out = [];
      for (const src of sources) {
        if (!src || typeof src !== 'object' || src.type === 'embed') continue;
        const url = src.url;
        if (typeof url === 'string' && url.startsWith('http')) {
          const server = `ThugTV - ${src.name || src.label || 'Direct'} (${src.quality || 'Auto'})`;
          const built = stream(url, server, { quality: String(src.quality || 'Auto'), headers: PLAY });
          if (built) out.push(built);
          continue;
        }
        const resolvePath = src.resolvePath;
        if (typeof resolvePath === 'string' && resolvePath) {
          const clean = resolvePath.startsWith('/') ? resolvePath : '/' + resolvePath;
          try {
            const rr = await fetch(`${BASE}/api${clean}`, { headers: HEADERS });
            if (!rr.ok) continue;
            const resolved = await rr.json();
            const direct = dig(resolved, ['source', 'url']);
            if (typeof direct === 'string' && direct.startsWith('http')) {
              const source = resolved.source || {};
              const built = stream(direct, `ThugTV - ${source.name || source.label || src.name || 'Direct'}`, { quality: String(source.quality || src.quality || 'Auto'), headers: PLAY });
              if (built) out.push(built);
            }
          } catch (e) {}
        }
      }
      return out;
    } catch (e) { return []; }
  }
};
