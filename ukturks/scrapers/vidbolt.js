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
  const nm = server || 'Server';
  return { title: o.title || '', name: o.audio ? `${nm} [${o.audio}]` : nm, url: url, quality: qlab(o.quality || 'Auto', url), type: styp(url, o.type), headers: o.headers || {}, subtitles: o.subtitles || [] };
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const BASE = 'https://vidbolt.xyz';
    const API_HEADERS = { 'User-Agent': UA, Referer: BASE + '/', Origin: BASE, Accept: 'application/json, text/plain, */*', 'Accept-Language': 'en-US,en;q=0.9' };
    const PLAYBACK_HEADERS = { 'User-Agent': UA, Referer: BASE + '/', Origin: BASE };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    try {
      const target = isTv ? `${BASE}/api/resolve?type=tv&id=${id}&season=${season}&episode=${episode}` : `${BASE}/api/resolve?type=movie&id=${id}`;
      const r = await fetch(target, { headers: API_HEADERS });
      if (r.status >= 300) return [];
      let data;
      try { data = await r.json(); } catch (e) { return []; }
      const so = data && data.stream;
      if (!so || typeof so !== 'object') return [];
      const server = so.server;
      const name = typeof server === 'string' && server ? server.charAt(0).toUpperCase() + server.slice(1) : 'Direct';
      const out = [];
      const seen = new Set();
      for (const item of (so.sources || [])) {
        if (!item || typeof item !== 'object') continue;
        const url = item.url;
        if (typeof url !== 'string' || !url || seen.has(url)) continue;
        seen.add(url);
        let quality = String(item.quality || 'Auto').trim();
        if (/^\d+$/.test(quality)) quality += 'p';
        const built = stream(url, `VidBolt - ${name}`, { quality: quality, type: item.kind, headers: PLAYBACK_HEADERS, audio: item.language });
        if (built) out.push(built);
      }
      const url = so.url;
      if (typeof url === 'string' && url && !seen.has(url)) {
        const quality = String(so.quality || 'Auto');
        const built = stream(url, `VidBolt - ${name}`, { quality: quality, type: so.kind, headers: PLAYBACK_HEADERS, audio: so.language });
        if (built) out.push(built);
      }
      return out;
    } catch (e) { return []; }
  }
};
