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

const VIDNEST_ALPHABET = 'RB0fpH8ZEyVLkv7c2i6MAJ5u3IKFDxlS1NTsnGaqmXYdUrtzjwObCgQP94hoeW+/=';
const BACKENDS = ['MoviesAPI', 'HollyMovieHD', 'AllMovies', 'VidLink', 'KlikXXI', 'Movies4F', 'MovieBox', 'Videasy', 'Movies5F'];
const BACKEND_PATHS = { MoviesAPI: 'moviesapi', HollyMovieHD: 'hollymoviehd', AllMovies: 'allmovies', VidLink: 'vidlink', KlikXXI: 'klikxxi', Movies4F: 'movies4f', MovieBox: 'moviebox', Videasy: 'videasy', Movies5F: 'movies5f' };
function decryptVidnest(data) {
  if (!data) return null;
  try {
    const lookup = {};
    for (let i = 0; i < VIDNEST_ALPHABET.length; i++) lookup[VIDNEST_ALPHABET[i]] = i;
    const result = [];
    let i = 0;
    while (i < data.length) {
      let chunk = data.slice(i, i + 4);
      while (chunk.length < 4) chunk += '=';
      const vals = [];
      for (let k = 0; k < chunk.length; k++) vals.push(chunk[k] in lookup ? lookup[chunk[k]] : 64);
      if (vals.length >= 4) {
        result.push(((vals[0] << 2) | (vals[1] >> 4)) & 255);
        if (vals[2] !== 64) result.push((((vals[1] & 15) << 4) | (vals[2] >> 2)) & 255);
        if (vals[3] !== 64) result.push((((vals[2] & 3) << 6) | vals[3]) & 255);
      }
      i += 4;
    }
    const decoded = new TextDecoder('utf-8').decode(new Uint8Array(result));
    try { return JSON.parse(decoded); } catch (e) {
      const m = decoded.match(/\{[\s\S]*\}/);
      if (m) { try { return JSON.parse(m[0]); } catch (e2) {} }
      return decoded;
    }
  } catch (e) { return null; }
}
function validUrl(url) {
  if (!url) return false;
  const low = url.toLowerCase();
  if (['.m3u8', '.mp4', '.mkv', '.ts', '.webm'].some(e => low.includes(e))) return true;
  if (['video', 'stream', 'cdn'].some(d => low.includes(d))) return true;
  return low.startsWith('http://') || low.startsWith('https://');
}
function parseStreamData(data) {
  if (typeof data === 'string') {
    try { data = JSON.parse(data); } catch (e) {
      const m = data.match(/\{[\s\S]*\}/);
      if (m) { try { data = JSON.parse(m[0]); } catch (e2) { return null; } }
      else return null;
    }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const abs = u => u.startsWith('//') ? 'https:' + u : u;
  for (const key of ['sources', 'streams']) {
    if (data[key] && Array.isArray(data[key])) {
      for (const source of data[key]) {
        if (source && typeof source === 'object' && source.url) {
          const u = abs(source.url);
          if (validUrl(u)) return u;
        }
      }
    }
  }
  if (data.data && typeof data.data === 'object' && Array.isArray(data.data.downloads)) {
    let best = null, bestRes = 0;
    for (const dl of data.data.downloads) {
      if (dl && typeof dl === 'object' && dl.url) {
        const res = dl.resolution || 0;
        if (res > bestRes) { bestRes = res; best = dl; }
      }
    }
    if (best && best.url) { const u = abs(best.url); if (validUrl(u)) return u; }
  }
  if (data.url) { const u = abs(data.url); if (validUrl(u)) return u; }
  for (const key of Object.keys(data)) {
    const value = data[key];
    if (typeof value === 'string' && (value.startsWith('http') || value.startsWith('//'))) {
      if (['.m3u8', '.mp4', '.mkv', '.ts', '.webm'].some(ext => value.toLowerCase().includes(ext))) return abs(value);
    }
  }
  return null;
}
function headersFor(url) {
  const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36', Referer: 'https://vidnest.fun/', Origin: 'https://vidnest.fun' };
  if (url.includes('tripplestream') || url.includes('hakunaymatata') || url.includes('halcyoncreative')) headers.Accept = '*/*';
  return headers;
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    const s = isTv ? season : 1;
    const e = isTv ? episode : 1;
    async function backend(name) {
      try {
        const apiUrl = isTv ? `https://new.vidnest.fun/${BACKEND_PATHS[name]}/tv/${id}/${s}/${e}` : `https://new.vidnest.fun/${BACKEND_PATHS[name]}/movie/${id}`;
        const headers = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64; rv:109.0) Gecko/20100101 Firefox/121.0', Accept: 'application/json, */*', Origin: 'https://vidnest.fun', Referer: 'https://vidnest.fun/' };
        const r = await fetch(apiUrl, { headers: headers });
        if (!r.ok) return null;
        const responseData = await r.json();
        if (responseData.encrypted) {
          const dec = decryptVidnest(responseData.data || '');
          const u = parseStreamData(dec);
          return u ? [name, u] : null;
        }
        const u = parseStreamData(responseData);
        return u ? [name, u] : null;
      } catch (err) { return null; }
    }
    try {
      const results = await Promise.allSettled(BACKENDS.map(backend));
      const out = [];
      for (const rr of results) {
        if (rr.status !== 'fulfilled' || !rr.value) continue;
        const name = rr.value[0], url = rr.value[1];
        const built = stream(url, name, { headers: headersFor(url) });
        if (built) out.push(built);
      }
      out.sort((a, b) => {
        const pr = s => s.url.toLowerCase().includes('.mp4') ? 3 : (s.url.toLowerCase().includes('.m3u8') ? 2 : 1);
        return pr(b) - pr(a);
      });
      return out;
    } catch (e) { return []; }
  }
};
