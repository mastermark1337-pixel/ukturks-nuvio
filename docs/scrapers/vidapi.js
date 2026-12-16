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
    const API_URL = 'https://streamdata.vaplayer.ru/api.php';
    const IFRAME_URL = 'https://brightpathsignals.com';
    const USER_AGENTS = [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:109.0) Gecko/20100101 Firefox/121.0',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:122.0) Gecko/20100101 Firefox/122.0',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    ];
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    try {
      const params = new URLSearchParams();
      params.set('tmdb', id);
      params.set('type', isTv ? 'tv' : 'movie');
      if (isTv) { params.set('season', String(season)); params.set('episode', String(episode)); }
      const userAgent = USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
      const headers = { Referer: IFRAME_URL + '/', Origin: IFRAME_URL, Accept: '*/*', 'User-Agent': userAgent };
      const r = await fetch(`${API_URL}?${params.toString()}`, { headers: headers });
      const data = await r.json();
      if (String(data.status_code) !== '200') return [];
      const apiData = data.data || {};
      const streamUrls = apiData.stream_urls || [];
      if (!Array.isArray(streamUrls) || !streamUrls.length) return [];
      const fileName = apiData.file_name || '';
      let quality = 'Auto';
      if (fileName) {
        const qm = fileName.match(/(\d+)p/);
        quality = qm ? `${qm[1]}p` : fileName;
      }
      const subs = [];
      for (const sub of (data.default_subs || [])) {
        if (!sub || !sub.url) continue;
        const label = sub.lang || 'Unknown';
        subs.push({ url: sub.url, language: label, name: label });
      }
      const out = [];
      for (const url of streamUrls) {
        const low = String(url).toLowerCase();
        const type = low.includes('.m3u8') ? 'hls' : (low.includes('.mpd') ? 'dash' : ((low.includes('.mp4') || low.includes('.mkv')) ? 'mp4' : 'hls'));
        const built = stream(url, 'VidApi', { quality: quality, type: type, headers: headers, subtitles: subs });
        if (built) out.push(built);
      }
      return out;
    } catch (e) { return []; }
  }
};
