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

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const BASE = 'https://yastream.tamthai.de';
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    try {
      const path = isTv ? `/stream/series/tmdb:${id}:${season}:${episode}.json` : `/stream/movie/tmdb:${id}.json`;
      const r = await fetch(BASE + path);
      const data = await r.json();
      const items = data && typeof data === 'object' ? data.streams : null;
      if (!Array.isArray(items) || !items.length) return [];
      const out = [];
      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        const url = item.url;
        if (typeof url !== 'string' || !url.startsWith('http')) continue;
        let name = item.name;
        name = typeof name === 'string' && name ? name.replace(/\n/g, ' ').trim() : 'Server';
        let headers = {};
        const proxy = ((item.behaviorHints || {}).proxyHeaders) || {};
        if (proxy.request && typeof proxy.request === 'object' && !Array.isArray(proxy.request)) {
          headers = {};
          for (const k of Object.keys(proxy.request)) headers[String(k)] = String(proxy.request[k]);
        }
        const built = stream(url, `YaStream - ${name}`, { headers: headers });
        if (built) out.push(built);
      }
      return out;
    } catch (e) { return []; }
  }
};
