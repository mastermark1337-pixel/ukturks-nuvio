const FUA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36 Edg/148.0.0.0';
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
    const BASE_URL = 'https://fsharetv.cc';
    const TRAILER = 'Png81APqcxU';
    const TMDB_API_KEY = '439c478a771f35c05022f9feabcca01c';
    const HEADERS = { 'User-Agent': FUA, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9', Referer: BASE_URL };
    const API_HEADERS = Object.assign({}, HEADERS, { Accept: 'application/json, */*; q=0.01', 'X-Requested-With': 'XMLHttpRequest' });
    const raw = idOf(tmdbId);
    if (!raw) return [];
    const isTv = mediaType === 'tv' || mediaType === 'series';
    try {
      let imdbId = null;
      if (/^tt\d+$/.test(raw)) imdbId = raw;
      else if (/^\d+$/.test(raw)) {
        const er = await fetch(`https://api.themoviedb.org/3/${isTv ? 'tv' : 'movie'}/${raw}/external_ids?api_key=${TMDB_API_KEY}`, { headers: { 'User-Agent': FUA } });
        const ed = await er.json();
        imdbId = ed && ed.imdb_id ? ed.imdb_id : null;
      }
      if (!imdbId) return [];
      const mr = await fetch(`${BASE_URL}/movie/${imdbId}`, { headers: HEADERS });
      if (!mr.ok) return [];
      const html = await mr.text();
      const wm = html.match(/href="(\/w\/[^"]+)"/);
      if (!wm) return [];
      const watchUrl = new URL(wm[1], BASE_URL).toString();
      const wr = await fetch(watchUrl, { headers: HEADERS });
      if (!wr.ok) return [];
      const watchHtml = await wr.text();
      const patterns = [
        /Movie\.setSource\("([^"]+)"/,
        /setSource\("([^"]+)"/,
        /setSource\('([^']+)'/,
        /"source_id"\s*:\s*"([^"]+)"/,
        /source_id\s*=\s*"([^"]+)"/,
        /file_id\s*=\s*"([^"]+)"/,
        /"file_id"\s*:\s*"([^"]+)"/
      ];
      let sourceId = null;
      for (const p of patterns) { const m = watchHtml.match(p); if (m) { sourceId = m[1]; break; } }
      if (!sourceId) return [];
      const ar = await fetch(`${BASE_URL}/api/file/${sourceId}/source?trailer=${TRAILER}&type=watch`, { headers: Object.assign({}, API_HEADERS, { Referer: BASE_URL + '/' }) });
      let apiData;
      try { apiData = await ar.json(); } catch (e) { return []; }
      if (apiData.status !== 'ok') return [];
      const fileData = (apiData.data || {}).file || {};
      const list = [];
      for (const s of (fileData.sources || [])) list.push(s);
      for (const s of (fileData.backups || [])) list.push(s);
      const alternatives = fileData.alternatives || [];
      for (const group of alternatives) if (Array.isArray(group)) for (const s of group) list.push(s);
      const seen = new Set();
      const unique = [];
      for (const s of list) {
        if (!s || typeof s !== 'object') continue;
        const src = s.src;
        if (src && !seen.has(src)) { seen.add(src); unique.push(s); }
      }
      if (!unique.length) return [];
      unique.sort((a, b) => (parseInt(b.quality || 0, 10) || 0) - (parseInt(a.quality || 0, 10) || 0));
      const out = [];
      for (const srcData of unique) {
        let srcUrl = srcData.src;
        if (!srcUrl) continue;
        if (!srcUrl.startsWith('http')) srcUrl = new URL(srcUrl, BASE_URL).toString();
        let mt = String(srcData.type || '').replace('video/', '');
        if (!mt) mt = srcUrl.includes('.m3u8') ? 'hls' : (srcUrl.includes('.mpd') ? 'dash' : 'mp4');
        let quality = 'Auto';
        const ql = srcData.label;
        if (ql) {
          const qm = String(ql).match(/(\d+)p/);
          quality = qm ? qm[1] + 'p' : String(ql);
        }
        const built = stream(srcUrl, 'FshareTV', { quality: quality, type: mt, headers: { 'User-Agent': FUA, Referer: BASE_URL } });
        if (built) out.push(built);
      }
      return out;
    } catch (e) { return []; }
  }
};
