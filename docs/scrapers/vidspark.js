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
function qualityRank(v) {
  const t = String(v || '').toLowerCase();
  if (t.includes('4k') || t.includes('2160')) return 2160;
  const m = t.match(/\d+/);
  return m ? parseInt(m[0], 10) : 0;
}
async function hlsVariants(masterUrl, headers) {
  try {
    const r = await fetch(masterUrl, { headers: headers || {} });
    const text = await r.text();
    if (!text.includes('#EXTM3U') || !text.includes('#EXT-X-STREAM-INF')) return null;
    const lines = text.split(/\r?\n/).map(l => l.trim());
    const out = [];
    let best = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line.startsWith('#EXT-X-STREAM-INF:')) continue;
      let quality = 'Auto';
      const m = line.match(/RESOLUTION=\d+x(\d+)/i);
      if (m) { const h = parseInt(m[1], 10); quality = h + 'p'; if (h > best) best = h; }
      const nxt = lines[i + 1] || '';
      if (nxt && !nxt.startsWith('#')) out.push({ url: new URL(nxt, masterUrl).toString(), quality: quality });
    }
    if (!out.length) return null;
    if (/#EXT-X-MEDIA:[^\n]*TYPE=AUDIO[^\n]*URI=/.test(text)) return [{ url: masterUrl, quality: best ? best + 'p' : 'Auto' }];
    return out;
  } catch (e) { return null; }
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const BASE = 'https://vidspark.to';
    const PLAYER_KEY = '3a67e8866ae1d2bb9e81fe7f73315a56eb3bdf5e3e755c7554c8be6910aa6b13';
    const PLAYBACK = { 'User-Agent': UA, Referer: BASE + '/', Origin: BASE };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    try {
      const target = isTv ? `${BASE}/api/vidora/v1/tv/${id}/${season}/${episode}` : `${BASE}/api/vidora/v1/movie/${id}`;
      const referer = isTv ? `${BASE}/tv/${id}/${season}/${episode}` : `${BASE}/movie/${id}`;
      const headers = { 'User-Agent': UA, Accept: 'application/json, text/plain, */*', 'Accept-Language': 'en-US,en;q=0.9', Referer: referer, Origin: BASE, 'x-player-key': PLAYER_KEY };
      const r = await fetch(target, { headers: headers });
      const data = await r.json();
      if (!data || !data.result) return [];
      const sources = data.sources;
      if (!Array.isArray(sources) || !sources.length) return [];
      const out = [];
      const seen = new Set();
      for (const item of sources) {
        if (!item || typeof item !== 'object') continue;
        const url = item.url;
        if (typeof url !== 'string' || !url.startsWith('http')) continue;
        const source = item.source;
        const label = typeof source === 'string' && source ? source.charAt(0).toUpperCase() + source.slice(1) : 'Direct';
        if (url.includes('.m3u8')) {
          const variants = (await hlsVariants(url, PLAYBACK)) || [];
          for (const v of variants) {
            if (seen.has(v.url)) continue;
            seen.add(v.url);
            const built = stream(v.url, `VidSpark - ${label} (${v.quality})`, { quality: v.quality, type: 'hls', headers: PLAYBACK });
            if (built) out.push(built);
          }
        }
        if (!seen.has(url)) {
          seen.add(url);
          const built = stream(url, `VidSpark - ${label}`, { headers: PLAYBACK });
          if (built) out.push(built);
        }
      }
      out.sort((a, b) => qualityRank(b.quality) - qualityRank(a.quality));
      return out;
    } catch (e) { return []; }
  }
};
