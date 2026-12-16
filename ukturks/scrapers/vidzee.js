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
function gcmDecrypt(CryptoJS, keyHex, ivBytes, ctBytes, tagBytes) {
  const keyWords = [];
  for (let i = 0; i < 64; i += 8) keyWords.push(parseInt(keyHex.slice(i, i + 8), 16) >>> 0);
  const key = CryptoJS.lib.WordArray.create(keyWords, 32);
  const ctWA = CryptoJS.lib.WordArray.create(bytesToWords(ctBytes), ctBytes.length);
  const ivHex = bytesToWords(ivBytes).map(w => w.toString(16).padStart(8, '0')).join('');
  const ctrIv = CryptoJS.enc.Hex.parse(ivHex + '00000002');
  const dec = CryptoJS.AES.decrypt({ ciphertext: ctWA }, key, { iv: ctrIv, mode: CryptoJS.mode.CTR, padding: CryptoJS.pad.NoPadding });
  const zero = CryptoJS.lib.WordArray.create([0, 0, 0, 0], 16);
  const encZero = CryptoJS.AES.encrypt(zero, key, { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.NoPadding });
  const H = bytesToWords(b64ToBytes(atob(encZero.toString())));
  const j0WA = CryptoJS.enc.Hex.parse(ivHex + '00000001');
  const encJ0 = CryptoJS.AES.encrypt(j0WA, key, { mode: CryptoJS.mode.ECB, padding: CryptoJS.pad.NoPadding });
  const EK = bytesToWords(b64ToBytes(atob(encJ0.toString())));
  let Y = [0, 0, 0, 0];
  for (let off = 0; off + 16 <= ctBytes.length; off += 16) {
    const B = bytesToWords(ctBytes.slice(off, off + 16));
    Y = gfMul([Y[0] ^ B[0], Y[1] ^ B[1], Y[2] ^ B[2], Y[3] ^ B[3]], H);
  }
  if (ctBytes.length % 16) {
    const tail = new Uint8Array(16);
    tail.set(ctBytes.slice(ctBytes.length - (ctBytes.length % 16)));
    const B = bytesToWords(tail);
    Y = gfMul([Y[0] ^ B[0], Y[1] ^ B[1], Y[2] ^ B[2], Y[3] ^ B[3]], H);
  }
  const lenBlock = [0, 0, 0, (ctBytes.length * 8) >>> 0];
  Y = gfMul([Y[0] ^ lenBlock[0], Y[1] ^ lenBlock[1], Y[2] ^ lenBlock[2], Y[3] ^ lenBlock[3]], H);
  const calc = [Y[0] ^ EK[0], Y[1] ^ EK[1], Y[2] ^ EK[2], Y[3] ^ EK[3]];
  const tagWords = bytesToWords(tagBytes);
  if (calc[0] !== tagWords[0] || calc[1] !== tagWords[1] || calc[2] !== tagWords[2] || calc[3] !== tagWords[3]) return null;
  return dec.toString(CryptoJS.enc.Utf8);
}
function decryptApiKey(encryptedBase64) {
  try {
    const CryptoJS = require('crypto-js');
    const raw = b64ToBytes(encryptedBase64.replace(/\s+/g, '').trim());
    if (raw.length <= 28) return '';
    const iv = raw.slice(0, 12), tag = raw.slice(12, 28), ct = raw.slice(28);
    const keyHex = CryptoJS.SHA256('c4a8f1d7e2b9a6c3d0f5e8a1b7c4d9e2').toString(CryptoJS.enc.Hex);
    const out = gcmDecrypt(CryptoJS, keyHex, iv, ct, tag);
    return out || '';
  } catch (e) { return ''; }
}
function decryptVideoLink(encryptedLink, apiKey) {
  try {
    const CryptoJS = require('crypto-js');
    const decoded = new TextDecoder('utf-8').decode(b64ToBytes(encryptedLink));
    const colon = decoded.indexOf(':');
    if (colon === -1) return '';
    const iv = b64ToBytes(decoded.slice(0, colon));
    const ct = b64ToBytes(decoded.slice(colon + 1));
    const keyBytes = new Uint8Array(32);
    const kb = new TextEncoder().encode(apiKey);
    for (let i = 0; i < 32 && i < kb.length; i++) keyBytes[i] = kb[i];
    const key = CryptoJS.lib.WordArray.create(bytesToWords(keyBytes), 32);
    const ivWA = CryptoJS.lib.WordArray.create(bytesToWords(iv), iv.length);
    const ctWA = CryptoJS.lib.WordArray.create(bytesToWords(ct), ct.length);
    try {
      const dec = CryptoJS.AES.decrypt({ ciphertext: ctWA.clone() }, key, { iv: ivWA.clone(), mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7 });
      const out = dec.toString(CryptoJS.enc.Utf8);
      if (out) return out;
    } catch (e) {}
    const dec = CryptoJS.AES.decrypt({ ciphertext: ctWA.clone() }, key, { iv: ivWA.clone(), mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.NoPadding });
    return dec.toString(CryptoJS.enc.Utf8);
  } catch (e) { return ''; }
}

let cachedApiKey = null;

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const API_KEY_URL = 'https://core.vidzee.wtf/api-key';
    const SERVER_BASE = 'https://player.vidzee.wtf/api/server';
    const PLAYER_REFERER = 'https://player.vidzee.wtf/';
    const PLAYER_ORIGIN = 'https://player.vidzee.wtf';
    const ALL_SERVERS = [[0, 'Togi'], [1, 'Duke'], [2, 'Nazi'], [3, 'Achilles'], [4, 'Nflix'], [5, 'Drag'], [6, 'Blaze'], [7, 'Shadow'], [8, 'Storm'], [9, 'Vortex'], [10, 'Phoenix'], [11, 'Falcon'], [12, 'Titan'], [13, 'Zen']];
    const HEADERS = { 'User-Agent': UA, Accept: 'application/json, */*', 'Accept-Language': 'en-US,en;q=0.9' };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    async function headOk(url, headers) {
      try {
        const h = Object.assign({ 'User-Agent': UA, Referer: PLAYER_REFERER, Origin: PLAYER_ORIGIN }, headers || {});
        const r = await fetch(url, { method: 'HEAD', headers: h });
        return ![403, 404, 410, 500].includes(r.status);
      } catch (e) { return false; }
    }
    try {
      let apiKey = cachedApiKey;
      if (!apiKey) {
        const kr = await fetch(API_KEY_URL, { headers: HEADERS });
        const enc = (await kr.text()).trim();
        if (!enc) return [];
        apiKey = decryptApiKey(enc);
        if (!apiKey) return [];
        cachedApiKey = apiKey;
      }
      let baseParams = `id=${id}`;
      if (isTv) baseParams += `&ss=${season}&ep=${episode}`;
      const out = [];
      for (const pair of ALL_SERVERS) {
        const sr = pair[0], name = pair[1];
        let data;
        try {
          const r = await fetch(`${SERVER_BASE}?${baseParams}&sr=${sr}`, { headers: HEADERS });
          if (!r.ok) continue;
          data = await r.json();
        } catch (e) { continue; }
        if (!data || data.error) continue;
        const entries = data.url;
        if (!Array.isArray(entries)) continue;
        for (const entry of entries) {
          const enc = entry && entry.link;
          if (!enc) continue;
          const dec = decryptVideoLink(enc, apiKey);
          if (!dec || !dec.startsWith('http')) continue;
          const headers = Object.assign({}, data.headers || {});
          if (!('Referer' in headers)) headers['Referer'] = PLAYER_REFERER;
          if (!('Origin' in headers)) headers['Origin'] = PLAYER_ORIGIN;
          if (!('User-Agent' in headers)) headers['User-Agent'] = UA;
          if (!(await headOk(dec, headers))) continue;
          let st = entry.type;
          if (!st) st = dec.includes('.m3u8') ? 'hls' : 'mp4';
          const built = stream(dec, name, { quality: 'Auto', type: st, headers: headers });
          if (built) { built.language = entry.lang || 'eng'; out.push(built); }
        }
      }
      return out;
    } catch (e) { return []; }
  }
};
