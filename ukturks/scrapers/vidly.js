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
  const nm = server || 'Server';
  return { title: o.title || '', name: o.audio ? `${nm} [${o.audio}]` : nm, url: url, quality: qlab(o.quality || 'Auto', url), type: styp(url, o.type), headers: o.headers || {}, subtitles: o.subtitles || [] };
}
const dig = (v, p, d) => { for (const k of p) { if (v == null) return d; v = v[k]; } return v === undefined ? d : v; };
function qualityRank(v) {
  const t = String(v || '').toLowerCase();
  if (t.includes('4k') || t.includes('2160')) return 2160;
  const m = t.match(/\d+/);
  return m ? parseInt(m[0], 10) : 0;
}
function audioOf(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (['', 'null', 'unknown', 'default', 'auto', 'shared', 'multi'].includes(text.toLowerCase())) return null;
  return text;
}
async function hlsVariants(masterUrl, headers, bandwidth, skip) {
  try {
    const r = await fetch(masterUrl, { headers: headers || {} });
    if (!r.ok) return null;
    const text = await r.text();
    if (!text.includes('#EXTM3U') || !text.includes('#EXT-X-STREAM-INF')) return null;
    const lines = text.split(/\r?\n/).map(l => l.trim());
    const out = [];
    let best = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line.startsWith('#EXT-X-STREAM-INF:')) continue;
      let quality = 'Auto';
      let m = line.match(/RESOLUTION=\d+x(\d+)/i);
      if (m) {
        const h = parseInt(m[1], 10);
        quality = h + 'p';
        if (h > best) best = h;
      } else if (bandwidth) {
        m = line.match(/BANDWIDTH=(\d+)/i);
        if (m) {
          const bw = parseInt(m[1], 10);
          if (bw > 3000000) quality = '1080p';
          else if (bw > 1800000) quality = '960p';
          else if (bw > 1200000) quality = '720p';
          else if (bw > 800000) quality = '640p';
          else quality = '480p';
        }
      }
      const nxt = lines[i + 1] || '';
      if (nxt && !nxt.startsWith('#')) {
        if (skip && skip(nxt)) continue;
        out.push({ url: new URL(nxt, masterUrl).toString(), quality: quality });
      }
    }
    if (!out.length) return null;
    if (/#EXT-X-MEDIA:[^\n]*TYPE=AUDIO[^\n]*URI=/.test(text)) return [{ url: masterUrl, quality: best ? best + 'p' : 'Auto' }];
    return out;
  } catch (e) { return null; }
}

const SECRET = 'vY7#qL2!mZ9@wK4$';
function fmix(n, ch) { return Math.imul(n ^ ch, 0x1000193) >>> 0; }
function vidlyDecrypt(sealed) {
  if (!sealed.startsWith('v1.')) return null;
  try {
    let b64 = sealed.slice(3).replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const raw = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
    if (raw.length < 13) return null;
    const salt = raw.slice(0, 12);
    const payload = raw.slice(12);
    const keys = [];
    for (let stage = 0; stage < 4; stage++) {
      let n = (0x811C9DC5 ^ Math.imul(0x9E3779B9, stage)) >>> 0;
      for (let i = 0; i < SECRET.length; i++) n = fmix(n, SECRET.charCodeAt(i));
      for (let i = 0; i < salt.length; i++) n = fmix(n, salt[i]);
      keys.push(n);
    }
    let sKey = keys[0] | 0, nKey = keys[1] | 0, lKey = keys[2] | 0, aKey = keys[3] | 0;
    let r = 0;
    for (let index = 0; index < payload.length; index++) {
      if ((3 & index) === 0) {
        sKey = sKey | 0; nKey = nKey | 0; lKey = lKey | 0; aKey = aKey | 0;
        let e = (sKey + nKey) | 0;
        sKey = (nKey ^ (nKey >> 9)) | 0;
        nKey = (lKey + (lKey << 3)) | 0;
        aKey = (aKey + 1) | 0;
        e = (e + aKey) | 0;
        lKey = (((lKey << 21) | (lKey >> 11)) + e) | 0;
        r = e >>> 0;
      }
      payload[index] ^= (r >>> ((3 & index) * 8)) & 255;
    }
    return JSON.parse(new TextDecoder('utf-8').decode(payload));
  } catch (e) { return null; }
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const BASE = 'https://vidly.pro';
    const HEADERS = { 'User-Agent': UA, Referer: BASE + '/', Origin: BASE, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9' };
    const PLAYBACK = { 'User-Agent': UA, Referer: BASE + '/', Origin: BASE };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    const invalid = u => !u || /tiles|thumbs?|sprite/i.test(u);
    try {
      const target = isTv ? `${BASE}/tv/${id}/${season}/${episode}?preview=1` : `${BASE}/movie/${id}?preview=1`;
      const pr = await fetch(target, { headers: HEADERS });
      const page = await pr.text();
      const out = [];
      const seen = new Set();
      const sm = page.match(/v1\.[a-zA-Z0-9_-]{100,}/);
      if (sm) {
        const data = vidlyDecrypt(sm[0]);
        const streams = dig(data, ['streams']);
        if (Array.isArray(streams)) {
          const label = String(dig(data, ['provider', 'label']) || 'Vidly');
          for (const item of streams) {
            if (!item || typeof item !== 'object') continue;
            const url = item.url;
            if (typeof url !== 'string' || !url.startsWith('http') || invalid(url)) continue;
            if (url.includes('.m3u8')) {
              const variants = await hlsVariants(url, PLAYBACK, true, invalid);
              if (variants) {
                for (const v of variants) {
                  if (invalid(v.url) || seen.has(v.url)) continue;
                  seen.add(v.url);
                  const built = stream(v.url, `Vidly - ${label} (${v.quality})`, { quality: v.quality, type: 'hls', headers: PLAYBACK, audio: audioOf(item.language) });
                  if (built) out.push(built);
                }
                continue;
              }
            }
            if (seen.has(url)) continue;
            seen.add(url);
            let quality = String(item.quality || 'Auto').trim();
            if (/^\d+$/.test(quality)) quality += 'p';
            const built = stream(url, `Vidly - ${label}` + (item.language ? ` (${item.language})` : ''), { quality: quality, type: item.type, headers: PLAYBACK, audio: audioOf(item.language) });
            if (built) out.push(built);
          }
        }
      }
      if (!out.length) {
        const mm = page.match(/https?:\/\/[^"'\\<>\s]+\/media\/([a-zA-Z0-9_-]+)\/thumbs/i);
        if (mm) {
          const master = mm[0].split('/media/')[0] + `/media/${mm[1]}/index.m3u8`;
          const variants = await hlsVariants(master, PLAYBACK, true, invalid);
          if (variants) {
            for (const v of variants) {
              if (invalid(v.url) || seen.has(v.url)) continue;
              seen.add(v.url);
              const built = stream(v.url, `Vidly - Direct (${v.quality})`, { quality: v.quality, type: 'hls', headers: PLAYBACK });
              if (built) out.push(built);
            }
          } else if (!invalid(master) && !seen.has(master)) {
            seen.add(master);
            const built = stream(master, 'Vidly - Direct', { type: 'hls', headers: PLAYBACK });
            if (built) out.push(built);
          }
        }
      }
      out.sort((a, b) => qualityRank(b.quality) - qualityRank(a.quality));
      return out;
    } catch (e) { return []; }
  }
};
