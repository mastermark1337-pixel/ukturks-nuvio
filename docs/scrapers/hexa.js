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
function tokenHex() {
  try {
    const CryptoJS = require('crypto-js');
    return CryptoJS.lib.WordArray.random(32).toString(CryptoJS.enc.Hex);
  } catch (e) {
    const c = '0123456789abcdef';
    let s = '';
    for (let i = 0; i < 64; i++) s += c[Math.floor(Math.random() * 16)];
    return s;
  }
}

let cachedCapToken = null;
let tokenUseCount = 0;

async function postJson(url, headers, payload) {
  const r = await fetch(url, { method: 'POST', headers: headers, body: typeof payload === 'string' ? payload : JSON.stringify(payload) });
  const t = await r.text();
  try { return JSON.parse(t); } catch (e) { return null; }
}

async function capToken() {
  const CAP_URL = 'https://cap.hexa.su/15d2cf0395';
  const DEC_API = 'https://enc-dec.app/api';
  const CHALLENGE_HEADERS = {
    'Content-Type': 'application/json', Accept: 'application/json',
    'Accept-Language': 'en-US,en;q=0.9,ru;q=0.8,fr;q=0.7,bg;q=0.6,pl;q=0.5,id;q=0.4,zh-CN;q=0.3,zh;q=0.2,ja;q=0.1,es;q=0.1',
    Origin: 'https://hexa.su', Referer: 'https://hexa.su/',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36 OPR/129.0.0.0 (Edition std-2)'
  };
  if (cachedCapToken !== null && tokenUseCount < 18) { tokenUseCount++; return cachedCapToken; }
  try {
    const challenge = await postJson(`${CAP_URL}/challenge`, CHALLENGE_HEADERS, {});
    const encoded = await postJson(`${DEC_API}/enc-hexa`, { 'Content-Type': 'application/json', 'User-Agent': UA }, { challenge_data: challenge });
    if (dig(encoded, ['status']) !== 200 || !dig(encoded, ['result'])) return null;
    const redeemed = await postJson(`${CAP_URL}/redeem`, CHALLENGE_HEADERS, encoded.result);
    const token = dig(redeemed, ['token']);
    if (typeof token === 'string' && token) { cachedCapToken = token; tokenUseCount = 1; return token; }
  } catch (e) { cachedCapToken = null; }
  return null;
}

function extract(result) {
  if (result == null) return [];
  let data = result;
  if (typeof data === 'string' && (data.startsWith('{') || data.startsWith('['))) {
    try { data = JSON.parse(data); } catch (e) {}
  }
  if (typeof data === 'string' && data.startsWith('http')) return [[data, 'Hexa - Direct', 'Auto', null]];
  let rawSources = [];
  if (Array.isArray(data)) rawSources = data;
  else if (data && typeof data === 'object') {
    if (Array.isArray(data.sources)) rawSources = data.sources;
    else if (Array.isArray(data.streams)) rawSources = data.streams;
  }
  const out = [];
  for (const item of rawSources) {
    let url, quality, name, st;
    if (item && typeof item === 'object') {
      url = item.url || item.file || item.src;
      quality = item.quality || item.label || 'Auto';
      name = item.server || item.name || 'Direct';
      st = item.type;
    } else if (typeof item === 'string') {
      url = item; quality = 'Auto'; name = 'Direct'; st = null;
    } else continue;
    if (typeof url !== 'string' || !url.startsWith('http')) continue;
    if (/^\d+$/.test(String(quality))) quality = quality + 'p';
    out.push([url, `Hexa - ${name}`, String(quality), st]);
  }
  if (data && typeof data === 'object' && typeof data.url === 'string' && data.url.startsWith('http')) {
    let quality = String(data.quality || 'Auto');
    if (/^\d+$/.test(quality)) quality += 'p';
    out.push([data.url, `Hexa - ${data.server || 'Direct'}`, quality, data.type]);
  }
  return out;
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const BASE = 'https://theemoviedb.hexa.su';
    const DEC_API = 'https://enc-dec.app/api';
    const PLAYBACK = { 'User-Agent': UA, Referer: 'https://hexa.su/', Origin: 'https://hexa.su' };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    try {
      const path = isTv ? `/api/tmdb/tv/${id}/season/${season}/episode/${episode}/images` : `/api/tmdb/movie/${id}/images`;
      const token = await capToken();
      if (!token) return [];
      const key = tokenHex();
      const headers = {
        'User-Agent': UA, Referer: 'https://hexa.su/', Origin: 'https://hexa.su', Accept: 'text/plain',
        'X-Fingerprint-Lite': 'e9136c41504646444', 'X-Cap-Token': token, 'X-Api-Key': key
      };
      const r = await fetch(BASE + path, { headers: headers });
      if (r.status >= 300) { cachedCapToken = null; return []; }
      const encrypted = (await r.text()).trim();
      if (!encrypted) return [];
      const decrypted = await postJson(`${DEC_API}/dec-hexa`, { 'Content-Type': 'application/json', 'User-Agent': UA }, { text: encrypted, key: key });
      if (dig(decrypted, ['status']) !== 200 || !dig(decrypted, ['result'])) return [];
      const out = [];
      const seen = new Set();
      for (const row of extract(decrypted.result)) {
        if (seen.has(row[0])) continue;
        seen.add(row[0]);
        const built = stream(row[0], row[1], { quality: row[2], type: row[3] || undefined, headers: PLAYBACK });
        if (built) out.push(built);
      }
      return out;
    } catch (e) { return []; }
  }
};
