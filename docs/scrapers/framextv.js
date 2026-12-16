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
    const FRAMEX = 'https://api.framextv.cc';
    const FRAMEX_HEADERS = { 'User-Agent': UA, Referer: 'https://framextv.cc/', Origin: 'https://framextv.cc', Accept: 'application/json, text/plain, */*', 'Accept-Language': 'en-US,en;q=0.9' };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    async function framex(url) {
      try {
        const r = await fetch(url, { headers: FRAMEX_HEADERS });
        return r.status < 300 ? await r.json() : null;
      } catch (e) { return null; }
    }
    try {
      const fq = isTv
        ? `type=tv&id=${id}&season=${season}&episode=${episode}&codecs=hevc`
        : `type=movie&id=${id}&codecs=hevc`;
      const urls = [
        `${FRAMEX}/api/stream?${fq}`,
        `${FRAMEX}/api/stream?${fq}&provider=sparky`,
        `${FRAMEX}/api/stream?${fq}&provider=titan`
      ];
      const results = await Promise.allSettled(urls.map(framex));
      const out = [];
      const seen = new Set();
      for (const rr of results) {
        const data = rr.status === 'fulfilled' ? rr.value : null;
        if (!data || !data.success || !Array.isArray(data.sources)) continue;
        for (const src of data.sources) {
          const url = src && src.url;
          if (typeof url !== 'string' || !url || seen.has(url)) continue;
          seen.add(url);
          const built = stream(url, `FrameX - ${src.server || data.provider || 'Direct'}`, {
            quality: String(src.quality || 'Auto'),
            type: src.type,
            headers: { 'User-Agent': UA, Referer: 'https://framextv.cc/', Origin: 'https://framextv.cc' }
          });
          if (built) out.push(built);
        }
      }
      return out;
    } catch (e) { return []; }
  }
};
