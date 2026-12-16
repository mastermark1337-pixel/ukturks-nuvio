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
    const API = 'https://raw.githubusercontent.com/Watchout2025/api/refs/heads/main/hls/';
    const HEADERS = { Origin: 'https://vidout.pages.dev', Referer: 'https://vidout.pages.dev' };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    try {
      let streamUrl;
      if (!isTv) {
        const r = await fetch(`${API}movie/${id}`);
        const text = (await r.text()).trim();
        if (!text.includes('://')) return [];
        streamUrl = text;
      } else {
        let data = null;
        for (const name of [`S${season}.json`, `s${season}.json`]) {
          try {
            const r = await fetch(`${API}tv/${id}/${name}`);
            if (!r.ok) continue;
            data = await r.json();
            break;
          } catch (e) { continue; }
        }
        const value = data && typeof data === 'object' ? data[String(episode)] : null;
        if (!value) return [];
        streamUrl = String(value);
      }
      const low = streamUrl.toLowerCase();
      const isHls = low.includes('.m3u8') || streamUrl.endsWith('.txt') || low.includes('master') || !low.includes('.mp4');
      const built = stream(streamUrl, 'Watchout - Direct', { type: isHls ? 'hls' : 'mp4', headers: HEADERS });
      return built ? [built] : [];
    } catch (e) { return []; }
  }
};
