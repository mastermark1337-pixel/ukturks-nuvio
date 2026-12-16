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
const dig = (v, p, d) => { for (const k of p) { if (v == null) return d; v = v[k]; } return v === undefined ? d : v; };

const C_ARRAY = ['4Z7lUo', 'gwIVSMD', 'PLmz2elE2v', 'Z4OFV0', 'SZ6RZq6Zc', 'zhJEFYxrz8', 'FOm7b0', 'axHS3q4KDq', 'o9zuXQ', '4Aebt', 'wgjjWwKKx', 'rY4VIxqSN', 'kfjbnSo', '2DyrFA1M', 'YUixDM9B', 'JQvgEj0', 'mcuFx6JIek', 'eoTKe26gL', 'qaI9EVO1rB', '0xl33btZL', '1fszuAU', 'a7jnHzst6P', 'wQuJkX', 'cBNhTJlEOf', 'KNcFWhDvgT', 'XipDGjST', 'PCZJlbHoyt', '2AYnMZkqd', 'HIpJh', 'KH0C3iztrG', 'W81hjts92', 'rJhAT', 'NON7LKoMQ', 'NMdY3nsKzI', 't4En5v', 'Qq5cOQ9H', 'Y9nwrp', 'VX5FYVfsf', 'cE5SJG', 'x1vj1', 'HegbLe', 'zJ3nmt4OA', 'gt7rxW57dq', 'clIE9b', 'jyJ9g', 'B5jXjMCSx', 'cOzZBZTV', 'FTXGy', 'Dfh1q1', 'ny9jqZ2POI', 'X2NnMn', 'MBtoyD', 'qz4Ilys7wB', '68lbOMye', '3YUJnmxp', '1fv5Imona', 'PlfvvXD7mA', 'ZarKfHCaPR', 'owORnX', 'dQP1YU', 'dVdkx', 'qgiK0E', 'cx9wQ', '5F9bGa', '7UjkKrp', 'Yvhrj', 'wYXez5Dg3', 'pG4GMU', 'MwMAu', 'rFRD5wlM'];
function shl(a, b) { return (a << (b & 31)) | 0; }
function ushr(a, b) { return (a >>> (b & 31)); }
function hex8(v) { return (v >>> 0).toString(16).padStart(8, '0'); }
function riveInner(text) {
  let t = 0;
  for (let n = 0; n < text.length; n++) {
    const r = text.charCodeAt(n);
    t = (r + shl(t, 6) + shl(t, 16) - t) >>> 0;
    const i = (shl(t, n % 5) | ushr(t, 32 - (n % 5))) >>> 0;
    t = (t ^ ((i ^ ((shl(r, n % 7) | ushr(r, 8 - (n % 7))) >>> 0)) >>> 0)) | 0;
    t = (t + ((ushr(t, 11) ^ shl(t, 3)) | 0)) >>> 0;
  }
  t = (t ^ ushr(t, 15)) | 0;
  t = ((65535 & t) * 49842 + shl((ushr(t, 16) * 49842) & 65535, 16)) >>> 0;
  t = (t ^ ushr(t, 13)) | 0;
  t = ((65535 & t) * 40503 + shl((ushr(t, 16) * 40503) & 65535, 16)) >>> 0;
  t = (t ^ ushr(t, 16)) | 0;
  return hex8(t);
}
function riveOuter(text) {
  let n = (3735928559 ^ text.length) | 0;
  for (let index = 0; index < text.length; index++) {
    const r = text.charCodeAt(index);
    const rXor = (((131 * index + 89) | 0) ^ shl(r, index % 5)) & 255;
    const r2 = r ^ rXor;
    n = ((shl(n, 7) | ushr(n, 25)) >>> 0) ^ r2;
    n = n | 0;
    const idx = (65535 & n) * 60205;
    const o2 = shl(((n >>> 16) * 60205) & 0x7fffffff, 16);
    n = (idx + o2) >>> 0;
    n = (n ^ ushr(n, 11)) | 0;
  }
  n = (n ^ ushr(n, 15)) | 0;
  n = ((65535 & n) * 49842 + shl((ushr(n, 16) * 49842) & 65535, 16)) >>> 0;
  n = (n ^ ushr(n, 13)) | 0;
  n = ((65535 & n) * 40503 + shl((ushr(n, 16) * 40503) & 65535, 16)) >>> 0;
  n = (n ^ ushr(n, 16)) | 0;
  n = ((65535 & n) * 10196 + shl((ushr(n, 16) * 10196) & 65535, 16)) >>> 0;
  n = (n ^ ushr(n, 15)) | 0;
  return hex8(n);
}
function isFloat(text) { return text.trim() !== '' && !isNaN(Number(text)); }
function riveSecretKey(value) {
  if (value == null) return 'rive';
  try {
    const text = String(value);
    let numeric = null;
    const stripped = text.trim();
    if (stripped && /^[+-]?\d+$/.test(stripped)) numeric = parseInt(stripped, 10);
    else if (stripped && isFloat(stripped)) numeric = Math.trunc(parseFloat(stripped));
    let chosen, index;
    if (numeric === null) {
      let total = 0;
      for (let i = 0; i < text.length; i++) total += text.charCodeAt(i);
      chosen = C_ARRAY[total % C_ARRAY.length];
      index = Math.floor((total % text.length) / 2);
    } else {
      chosen = C_ARRAY[((numeric % C_ARRAY.length) + C_ARRAY.length) % C_ARRAY.length];
      index = Math.floor((((numeric % text.length) + text.length) % text.length) / 2);
    }
    const mixed = text.slice(0, index) + chosen + text.slice(index);
    return btoa(riveOuter(riveInner(mixed)));
  } catch (e) { return 'topSecret'; }
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const BASE = 'https://www.rivestream.app';
    const DEFAULTS = ['apex', 'pulse', 'solstice', 'quasar', 'horizon', 'primevids', 'flowcast', 'asiacloud', 'citadel', 'hindicast', 'guru'];
    const PREFERRED = ['pulse', 'primevids', 'citadel', 'apollo', 'lumen', 'prometheus', 'mirage', 'sentinel', 'valiant', 'rift', 'apogee', 'borealis'];
    const MAX_SERVICES = 6;
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    async function service(name, key, referer) {
      try {
        let cb = '';
        if (name === 'primevids' || name === 'citadel') cb = `&cb=${Math.floor(Date.now() / 3000000)}`;
        const params = isTv
          ? `requestID=tvVideoProvider&id=${id}&season=${season}&episode=${episode}&service=${name}${cb}&secretKey=${encodeURIComponent(key)}`
          : `requestID=movieVideoProvider&id=${id}&service=${name}${cb}&secretKey=${encodeURIComponent(key)}`;
        const r = await fetch(`${BASE}/api/backendfetch?${params}`, { headers: { 'User-Agent': UA, Referer: referer, Accept: 'application/json, text/plain, */*' } });
        const payload = await r.json();
        const sources = dig(payload, ['data', 'sources']);
        if (!Array.isArray(sources)) return [];
        const out = [];
        for (const item of sources) {
          if (!item || typeof item !== 'object' || !item.url) continue;
          const url = String(item.url);
          const fmt = String(item.format || '').toLowerCase();
          const isHls = fmt === 'hls' || fmt === 'm3u8' || url.toLowerCase().includes('.m3u8') || url.toLowerCase().includes('.txt');
          let quality = String(item.quality || 'Auto');
          if (['HLS', 'DASH', 'MP4'].includes(quality.toUpperCase())) quality = 'Auto';
          const built = stream(url, `Rive (${item.source || name})`, { quality: quality, type: isHls ? 'hls' : 'mp4', headers: { 'User-Agent': UA, Referer: referer } });
          if (built) out.push(built);
        }
        return out;
      } catch (e) { return []; }
    }
    try {
      const key = riveSecretKey(id);
      const referer = isTv ? `${BASE}/watch?type=tv&id=${id}&season=${season}&episode=${episode}` : `${BASE}/watch?type=movie&id=${id}`;
      let services = DEFAULTS;
      try {
        const r = await fetch(`${BASE}/api/backendfetch?requestID=VideoProviderServices&secretKey=${encodeURIComponent(riveSecretKey(null))}`, { headers: { 'User-Agent': UA, Referer: BASE + '/', Accept: 'application/json, text/plain, */*' } });
        const sp = await r.json();
        const data = dig(sp, ['data']);
        if (Array.isArray(data) && data.length) services = data;
      } catch (e) {}
      const ordered = [];
      for (const name of PREFERRED.concat(services, DEFAULTS)) {
        if (ordered.indexOf(name) < 0) ordered.push(name);
      }
      const picked = ordered.slice(0, MAX_SERVICES);
      const results = await Promise.allSettled(picked.map(n => service(n, key, referer)));
      const out = [];
      for (const rr of results) if (rr.status === 'fulfilled') for (const item of rr.value) out.push(item);
      return out;
    } catch (e) { return []; }
  }
};
