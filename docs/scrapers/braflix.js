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

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const BASE = 'https://braflix.dev';
    const HEADERS = { Origin: BASE, Referer: BASE + '/', 'User-Agent': UA, Accept: 'application/json, text/plain, */*' };
    const PLAYBACK = { Origin: BASE, Referer: BASE + '/' };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    try {
      const path = isTv ? `/api/play/tv/${id}/${season}/${episode}` : `/api/play/movie/${id}`;
      const r = await fetch(BASE + path, { headers: HEADERS });
      if (r.status >= 300) return [];
      const data = await r.json();
      let raw = data && data.result && data.result.file && data.result.file.stream;
      if (data.status !== 'ready' || typeof raw !== 'string' || !raw) return [];
      const full = raw.startsWith('http') ? raw : BASE + raw;
      const rawQ = (data.result.source && data.result.source.quality) || '1080,720,480';
      const parts = String(rawQ).split(',').map(s => s.trim()).filter(Boolean);
      const heights = [];
      for (const p of parts) { const d = p.replace(/\D+/g, ''); if (d) heights.push(parseInt(d, 10)); }
      const maxH = heights.length ? Math.max.apply(null, heights) : 0;
      const summary = parts.length ? parts.map(p => p + 'p').join('/') : 'DASH';
      const built = stream(full, `Braflix - DASH (${summary})`, { quality: maxH ? maxH + 'p' : 'Auto', type: 'dash', headers: PLAYBACK });
      return built ? [built] : [];
    } catch (e) { return []; }
  }
};
