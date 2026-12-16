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
function formatSize(value) {
  const n = Number(value);
  if (!isFinite(n) || n <= 0) return '';
  const gb = n / 1073741824;
  if (gb >= 1) return gb.toFixed(2) + ' GB';
  return Math.round(n / 1048576) + ' MB';
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const BASE = 'https://net79.cc';
    const HEADERS = { Accept: 'application/json', Referer: BASE + '/', Origin: BASE, 'User-Agent': UA };
    const PLAYBACK = { Referer: 'https://mzfi.me/' };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    try {
      const url = isTv ? `${BASE}/api/embed-tmdb/${id}?type=tv&se=${season}&ep=${episode}` : `${BASE}/api/embed-tmdb/${id}?type=movie`;
      const r = await fetch(url, { headers: HEADERS });
      const payload = await r.json();
      if (!payload || !payload.ok || payload.noSource) return [];
      let items = [];
      if (Array.isArray(payload.streams) && payload.streams.length) items = payload.streams;
      else if (payload.mp4) items = [{ url: payload.mp4, resolution: payload.resolution || 720 }];
      const out = [];
      const seen = new Set();
      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        const su = item.url;
        if (typeof su !== 'string' || !su.startsWith('http') || seen.has(su)) continue;
        seen.add(su);
        const resolution = item.resolution ? `${item.resolution}p` : '720p';
        const size = item.size ? formatSize(item.size) : '';
        const built = stream(su, `MovieBox ${resolution}${size ? ' [' + size + ']' : ''}`, { quality: resolution, headers: PLAYBACK });
        if (built) out.push(built);
      }
      return out;
    } catch (e) { return []; }
  }
};
