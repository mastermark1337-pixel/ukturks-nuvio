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
    const BASE = 'https://cno.to';
    const HEADERS = { Accept: 'application/json, text/plain, */*', Referer: BASE + '/', Origin: BASE, 'User-Agent': UA };
    const PLAY = { Referer: BASE + '/', Origin: BASE };
    const SERVER_COUNT = 50;
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;

    async function one(number) {
      const url = isTv ? `${BASE}/api/s/${number}/tv/${id}/${season}/${episode}` : `${BASE}/api/s/${number}/movie/${id}?v=3`;
      try {
        const r = await fetch(url, { headers: HEADERS });
        const raw = await r.text();
        if (!raw || raw.includes('"error":')) return null;
        if (raw.includes('#EXTM3U')) {
          const lines = raw.split(/\r?\n/).map(l => l.trim());
          let streamUrl = null, quality = 'Auto';
          for (let i = 0; i < lines.length; i++) {
            if (!lines[i].startsWith('#EXT-X-STREAM-INF:')) continue;
            const m = lines[i].match(/RESOLUTION=(\d+x\d+)/);
            if (m) quality = m[1];
            const nxt = lines[i + 1] || '';
            if (nxt && !nxt.startsWith('#')) { streamUrl = nxt; break; }
          }
          if (streamUrl == null) for (const l of lines) { if (l && !l.startsWith('#')) { streamUrl = l; break; } }
          if (streamUrl) {
            if (streamUrl.startsWith('/')) streamUrl = BASE + streamUrl;
            return stream(streamUrl, `Cno - Server ${number} (${qlab(quality)})`, { quality: quality, type: 'hls', headers: PLAY });
          }
        }
        let data;
        try { data = JSON.parse(raw); } catch (e) { return null; }
        const uv = data ? (data.url || data.file || data.stream) : null;
        if (typeof uv === 'string' && uv.startsWith('http')) {
          const qv = String(data.quality || 'Auto');
          return stream(uv, `Cno - Server ${number} (${qv})`, { quality: qv, headers: PLAY });
        }
      } catch (e) { return null; }
      return null;
    }

    try {
      const out = [];
      for (let start = 1; start <= SERVER_COUNT; start += 10) {
        const nums = [];
        for (let n = start; n < start + 10 && n <= SERVER_COUNT; n++) nums.push(n);
        const results = await Promise.allSettled(nums.map(one));
        for (const r of results) if (r.status === 'fulfilled' && r.value) out.push(r.value);
      }
      return out;
    } catch (e) { return []; }
  }
};
