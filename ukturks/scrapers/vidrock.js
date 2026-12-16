const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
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

const PASSPHRASE = 'x7k9mPqT2rWvY8zA5bC3nF6hJ2lK4mN9';
function encryptItemId(itemId) {
  const CryptoJS = require('crypto-js');
  const key = CryptoJS.enc.Utf8.parse(PASSPHRASE);
  const iv = CryptoJS.lib.WordArray.create(key.words.slice(0, 4), 16);
  const enc = CryptoJS.AES.encrypt(CryptoJS.enc.Utf8.parse(itemId), key, { iv: iv, mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7 });
  return enc.toString().replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const DOMAIN = 'https://vidrock.net';
    const BLOCKED_DOMAIN = 'binge.vaporeen.workers.dev';
    const HEADERS = { 'User-Agent': UA, Accept: 'application/json, */*', 'Accept-Language': 'en-US,en;q=0.9' };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    async function headOk(url) {
      try {
        const r = await fetch(url, { method: 'HEAD', headers: { Referer: DOMAIN, Origin: DOMAIN, 'User-Agent': UA } });
        return ![403, 404, 410, 429, 500].includes(r.status);
      } catch (e) { return false; }
    }
    async function resolvePlaylist(url) {
      try {
        const r = await fetch(url, { headers: { Referer: DOMAIN, Origin: DOMAIN, 'User-Agent': UA, Accept: 'application/json' } });
        const ct = (r.headers.get('content-type') || '').toLowerCase();
        const content = await r.text();
        if (!content.trim().startsWith('[') || !ct.includes('json')) return null;
        const data = JSON.parse(content);
        if (!Array.isArray(data)) return null;
        let best = null, bestRes = -1;
        for (const entry of data) {
          if (!entry || typeof entry !== 'object') continue;
          const uv = entry.url;
          if (!uv || typeof uv !== 'string') continue;
          const res = parseInt(entry.resolution, 10);
          const ri = isFinite(res) ? res : 0;
          if (ri > bestRes) { bestRes = ri; best = uv; }
        }
        return best;
      } catch (e) { return null; }
    }
    try {
      const itemId = isTv ? `${id}_${season}_${episode}` : id;
      const encrypted = encryptItemId(itemId);
      const typeSeg = isTv ? 'tv' : 'movie';
      const r = await fetch(`${DOMAIN}/api/${typeSeg}/${encrypted}`, { headers: HEADERS });
      if (!r.ok) return [];
      let sources;
      try { sources = await r.json(); } catch (e) { return []; }
      if (!sources || typeof sources !== 'object' || Array.isArray(sources)) return [];
      const out = [];
      for (const serverName of Object.keys(sources)) {
        const serverData = sources[serverName];
        if (!serverData || typeof serverData !== 'object') continue;
        const url = serverData.url;
        if (!url || url === 'null') continue;
        if (!String(url).startsWith('http')) continue;
        if (url.includes(BLOCKED_DOMAIN)) continue;
        if (!(await headOk(url))) continue;
        const resolved = await resolvePlaylist(url);
        const finalUrl = resolved ? resolved : url;
        const combined = `${finalUrl} ${serverName}`.toLowerCase();
        let quality = 'HD';
        if (combined.includes('4k') || combined.includes('2160')) quality = '4K';
        else if (combined.includes('1080') || combined.includes('fhd')) quality = '1080p';
        else if (combined.includes('720')) quality = '720p';
        else if (combined.includes('480') || combined.includes('sd')) quality = '480p';
        else if (combined.includes('360')) quality = '360p';
        const type = finalUrl.toLowerCase().includes('.m3u8') ? 'hls' : (finalUrl.toLowerCase().includes('.mp4') ? 'mp4' : 'hls');
        const headers = { Referer: DOMAIN, Origin: DOMAIN, 'User-Agent': UA };
        const built = stream(finalUrl, serverName, { quality: quality, type: type, headers: headers });
        if (built) out.push(built);
      }
      return out;
    } catch (e) { return []; }
  }
};
