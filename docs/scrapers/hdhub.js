const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const TMDB_KEY = '439c478a771f35c05022f9feabcca01c';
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
  const s = { title: o.title || '', name: server || 'Server', url: url, quality: qlab(o.quality || 'Auto', url), type: styp(url, o.type), headers: o.headers || {}, subtitles: o.subtitles || [] };
  return s;
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const API_BASE = 'https://hdhub.thevolecitor.qzz.io/eyJ0b3Jib3giOiJ1bnNldCIsInF1YWxpdGllcyI6IjIxNjBwLDEwODBwLDcyMHAiLCJzb3J0IjoiZGVzYyJ9';
    const HEADERS = { 'User-Agent': UA, Accept: 'application/json, */*', 'Accept-Language': 'en-US,en;q=0.9' };
    const raw = idOf(tmdbId);
    if (!raw) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    async function checkUrl(url) {
      try {
        const r = await fetch(url, { method: 'HEAD', headers: { 'User-Agent': UA, Referer: 'https://hdhub.thevolecitor.qzz.io/' } });
        return r.status === 200;
      } catch (e) { return false; }
    }
    try {
      let imdbId = null;
      if (/^tt\d+/.test(raw)) imdbId = raw.match(/tt\d+/)[0];
      else if (/^\d+$/.test(raw)) {
        const er = await fetch(`https://api.themoviedb.org/3/${isTv ? 'tv' : 'movie'}/${raw}/external_ids?api_key=${TMDB_KEY}`, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
        const ed = await er.json();
        imdbId = ed && ed.imdb_id ? ed.imdb_id : null;
      }
      if (!imdbId) return [];
      const apiUrl = isTv ? `${API_BASE}/stream/series/${imdbId}:${season}:${episode}.json` : `${API_BASE}/stream/movie/${imdbId}.json`;
      const r = await fetch(apiUrl, { headers: HEADERS });
      if (!r.ok) return [];
      let data;
      try { data = await r.json(); } catch (e) { return []; }
      const streams = data.streams || [];
      const out = [];
      for (const item of streams) {
        const url = item && item.url;
        if (!url) continue;
        if (!(await checkUrl(url))) continue;
        const name = item.name || 'HdHub';
        const description = item.description || '';
        const combined = `${name} ${description}`;
        let quality = 'HD';
        if (/2160p|4K/i.test(combined)) quality = '4K';
        else if (/1080p/i.test(combined)) quality = '1080p';
        else if (/720p/i.test(combined)) quality = '720p';
        else if (/480p/i.test(combined)) quality = '480p';
        const low = url.toLowerCase();
        let type;
        if (low.includes('.m3u8')) type = 'hls';
        else if (low.includes('.mpd')) type = 'dash';
        else if (low.includes('.mp4') || low.includes('.mkv')) type = 'mp4';
        else type = 'hls';
        const headers = {};
        const proxy = ((item.behaviorHints || {}).proxyHeaders) || {};
        const reqHeaders = proxy.request;
        if (reqHeaders && typeof reqHeaders === 'object' && !Array.isArray(reqHeaders)) {
          for (const k of Object.keys(reqHeaders)) headers[k] = reqHeaders[k];
        }
        if (!('User-Agent' in headers)) headers['User-Agent'] = UA;
        if (!('Referer' in headers)) headers['Referer'] = 'https://hdhub.thevolecitor.qzz.io/';
        const built = stream(url, 'HdHub', { quality: quality, type: type, headers: headers });
        if (built) out.push(built);
      }
      return out;
    } catch (e) { return []; }
  }
};
