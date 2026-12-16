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

// AES-256-GCM (iv||ct||tag, 96-bit iv) via crypto-js AES-CTR keystream + manual GHASH tag check.
function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToWords(bytes) {
  const words = [];
  for (let i = 0; i < bytes.length; i += 4) words.push(((bytes[i] << 24) | ((bytes[i + 1] || 0) << 16) | ((bytes[i + 2] || 0) << 8) | (bytes[i + 3] || 0)) >>> 0);
  return words;
}
function gfMul(X, Y) {
  const Z = [0, 0, 0, 0];
  const V = Y.slice();
  for (let i = 0; i < 128; i++) {
    if ((X[i >> 5] >>> (31 - (i & 31))) & 1) { Z[0] ^= V[0]; Z[1] ^= V[1]; Z[2] ^= V[2]; Z[3] ^= V[3]; }
    const lsb = V[3] & 1;
    V[3] = (V[3] >>> 1) | ((V[2] & 1) << 31);
    V[2] = (V[2] >>> 1) | ((V[1] & 1) << 31);
    V[1] = (V[1] >>> 1) | ((V[0] & 1) << 31);
    V[0] = V[0] >>> 1;
    if (lsb) V[0] ^= 0xE1000000;
  }
  return Z;
}
function aesGcmDecrypt(CryptoJS, keyWords, raw) {
  const iv = raw.slice(0, 12);
  const ct = raw.slice(12, raw.length - 16);
  const tag = raw.slice(raw.length - 16);
  const key = CryptoJS.lib.WordArray.create(keyWords.concat([]), 32);
  const ctWords = bytesToWords(ct);
  const ctWA = CryptoJS.lib.WordArray.create(ctWords, ct.length);
  const ivHex = bytesToWords(iv).map(w => w.toString(16).padStart(8, '0')).join('');
  const ctrIv = CryptoJS.enc.Hex.parse(ivHex + '00000002');
  const dec = CryptoJS.AES.decrypt({ ciphertext: ctWA }, key, { iv: ctrIv, mode: CryptoJS.mode.CTR, padding: CryptoJS.pad.NoPadding });
  const plain = dec.toString(CryptoJS.enc.Utf8);
  // GHASH
  const zero = CryptoJS.lib.WordArray.create([0, 0, 0, 0], 16);
  const Hw = CryptoJS.AES.encrypt(zero, key, { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.NoPadding });
  const H = bytesToWords(b64ToBytes(Hw.toString() ? '' : ''));
  return { plain: plain, ct: ct, tag: tag, iv: iv, keyWords: keyWords };
}
function decryptVidlux(payload) {
  try {
    const CryptoJS = require('crypto-js');
    const keyWords = [];
    const kh = CryptoJS.SHA256('vidlux-stream-encryption-2026-secure-key').toString(CryptoJS.enc.Hex);
    for (let i = 0; i < 64; i += 8) keyWords.push(parseInt(kh.slice(i, i + 8), 16) >>> 0);
    const raw = b64ToBytes(payload.trim());
    if (raw.length < 28) return null;
    const iv = raw.slice(0, 12);
    const ct = raw.slice(12, raw.length - 16);
    const tag = raw.slice(raw.length - 16);
    const key = CryptoJS.lib.WordArray.create(keyWords, 32);
    const ctWA = CryptoJS.lib.WordArray.create(bytesToWords(ct), ct.length);
    const ivHex = bytesToWords(iv).map(w => w.toString(16).padStart(8, '0')).join('');
    const ctrIv = CryptoJS.enc.Hex.parse(ivHex + '00000002');
    const dec = CryptoJS.AES.decrypt({ ciphertext: ctWA }, key, { iv: ctrIv, mode: CryptoJS.mode.CTR, padding: CryptoJS.pad.NoPadding });
    const plain = dec.toString(CryptoJS.enc.Utf8);
    // tag verification: GHASH(H, {}, ct) ^ AES_K(J0)
    const zero = CryptoJS.lib.WordArray.create([0, 0, 0, 0], 16);
    const encZero = CryptoJS.AES.encrypt(zero, key, { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.NoPadding });
    const H = bytesToWords(b64ToBytes(atob(encZero.toString())));
    const j0WA = CryptoJS.enc.Hex.parse(ivHex + '00000001');
    const encJ0 = CryptoJS.AES.encrypt(j0WA, key, { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.NoPadding });
    const EK = bytesToWords(b64ToBytes(atob(encJ0.toString())));
    let Y = [0, 0, 0, 0];
    for (let off = 0; off + 16 <= ct.length; off += 16) {
      const B = bytesToWords(ct.slice(off, off + 16));
      const X = [Y[0] ^ B[0], Y[1] ^ B[1], Y[2] ^ B[2], Y[3] ^ B[3]];
      Y = gfMul(X, H);
    }
    if (ct.length % 16) {
      const tail = new Uint8Array(16);
      tail.set(ct.slice(ct.length - (ct.length % 16)));
      const B = bytesToWords(tail);
      const X = [Y[0] ^ B[0], Y[1] ^ B[1], Y[2] ^ B[2], Y[3] ^ B[3]];
      Y = gfMul(X, H);
    }
    const lenBlock = [0, 0, 0, (ct.length * 8) >>> 0];
    Y = gfMul([Y[0] ^ lenBlock[0], Y[1] ^ lenBlock[1], Y[2] ^ lenBlock[2], Y[3] ^ lenBlock[3]], H);
    const calc = [Y[0] ^ EK[0], Y[1] ^ EK[1], Y[2] ^ EK[2], Y[3] ^ EK[3]];
    const tagWords = bytesToWords(tag);
    if (calc[0] !== tagWords[0] || calc[1] !== tagWords[1] || calc[2] !== tagWords[2] || calc[3] !== tagWords[3]) return null;
    return JSON.parse(plain);
  } catch (e) { return null; }
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const BASE = 'https://vidlux.xyz';
    const PLAYBACK = { 'User-Agent': UA, Referer: BASE + '/', Origin: BASE };
    const SERVERS = [['robot', 'Robot'], ['titan', 'Titan'], ['spider', 'Spider'], ['dragon', 'Dragon'], ['quasar', 'Quasar'], ['vidfast', 'Flux'], ['rocket', 'Aether'], ['star', 'Star'], ['bolt', 'Bolt'], ['quilox', 'Quilox'], ['vidrock', 'Nova'], ['dubai', 'Dubai'], ['magic', 'Magic'], ['vixsrc', 'Aura'], ['astra', 'Astra']];
    const MAX_SERVERS = 6;
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    try {
      const embedUrl = isTv ? `${BASE}/embed/tv/${id}/${season}/${episode}` : `${BASE}/embed/movie/${id}`;
      let html;
      try {
        const hr = await fetch(embedUrl, { headers: { 'User-Agent': UA, Referer: BASE + '/' } });
        html = await hr.text();
      } catch (e) { return []; }
      let token = null;
      let m = html.match(/(\d{13}\.[a-f0-9]{8}\.[a-f0-9]{64})/i);
      if (m) token = m[1];
      else {
        m = html.match(/requestToken["\\'\s:]+([a-zA-Z0-9._-]+)/i);
        if (m) token = m[1];
      }
      if (!token) return [];
      const q = new URLSearchParams();
      q.set('id', id);
      q.set('type', isTv ? 'tv' : 'movie');
      q.set('_t', token);
      if (isTv) { q.set('season', String(season)); q.set('episode', String(episode)); }
      const qs = q.toString();
      const out = [];
      const seen = new Set();
      for (const pair of SERVERS.slice(0, MAX_SERVERS)) {
        const serverId = pair[0], label = pair[1];
        let data;
        try {
          const r = await fetch(`${BASE}/api/extract/${serverId}?${qs}`, { headers: { Accept: '*/*', 'Accept-Language': 'en-US,en;q=0.9', 'User-Agent': UA, Referer: embedUrl, Origin: BASE } });
          if (r.status === 429) break;
          if (r.status >= 300) continue;
          data = await r.json();
        } catch (e) { continue; }
        if (data && data.encrypted && data.data) data = decryptVidlux(String(data.data));
        if (!data || typeof data !== 'object') continue;
        const items = Array.isArray(data.streams) ? data.streams : (Array.isArray(data.sources) ? data.sources : []);
        for (const item of items) {
          if (!item || typeof item !== 'object') continue;
          let streamUrl = item.file || item.url;
          if (typeof streamUrl !== 'string') continue;
          if (streamUrl.startsWith('/')) streamUrl = BASE + streamUrl;
          if (!streamUrl.startsWith('http') || seen.has(streamUrl)) continue;
          seen.add(streamUrl);
          let quality = String(item.quality || 'Auto');
          if (/^\d+$/.test(quality.trim())) quality = quality.trim() + 'p';
          const built = stream(streamUrl, `VidLux - ${label}`, { quality: quality, type: item.type, headers: PLAYBACK });
          if (built) out.push(built);
        }
        if (out.length) break;
      }
      return out;
    } catch (e) { return []; }
  }
};
