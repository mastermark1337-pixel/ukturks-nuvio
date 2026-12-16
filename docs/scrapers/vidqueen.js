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

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const BASE = 'https://api.vidqueen.st';
    const ORIGIN = 'https://vidqueen.st';
    const HEADERS = {
      'User-Agent': UA, Accept: 'application/json', 'Accept-Language': 'en-US,en;q=0.9', Origin: ORIGIN, Referer: ORIGIN + '/',
      'Sec-Fetch-Site': 'same-site', 'Sec-Fetch-Mode': 'cors', 'Sec-Fetch-Dest': 'empty',
      'sec-ch-ua': '"Not-A.Brand";v="99", "Google Chrome";v="157", "Chromium";v="157"', 'sec-ch-ua-mobile': '?0', 'sec-ch-ua-platform': '"Windows"'
    };
    const PLAYBACK = { 'User-Agent': UA, Origin: ORIGIN, Referer: ORIGIN + '/' };
    const SERVERS = [['Bloodstone', 'sources=s1&hevc=1'], ['Garnet', 'sources=s2&hevc=1&vh=1'], ['Ruby', 'sources=s3&hevc=1&vh=1'], ['Obsidian', 'sources=s4&sw=1'], ['Jet', 'sources=s5&hevc=1&vh=1']];
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    try {
      const prefix = isTv ? `tv?id=${id}&season=${season}&episode=${episode}&mode=json` : `movie?id=${id}&mode=json`;
      const out = [];
      const seen = new Set();
      for (const pair of SERVERS) {
        const label = pair[0], suffix = pair[1];
        let data;
        try {
          const r = await fetch(`${BASE}/${prefix}&${suffix}`, { headers: HEADERS });
          if (r.status >= 300) continue;
          data = await r.json();
        } catch (e) { continue; }
        const source = data && data.source;
        if (!source || typeof source !== 'object') continue;
        const sourceLabel = String(source.label || label);
        const manifest = source.manifest;
        if (typeof manifest === 'string' && manifest) {
          const lines = manifest.split(/\r?\n/).map(l => l.trim());
          for (let i = 0; i < lines.length; i++) {
            if (!lines[i].startsWith('#EXT-X-STREAM-INF')) continue;
            const nxt = lines[i + 1] || '';
            if (!nxt.startsWith('http') || seen.has(nxt)) continue;
            seen.add(nxt);
            const m = lines[i].match(/RESOLUTION=\d+x(\d+)/i);
            const built = stream(nxt, `Vidqueen - ${sourceLabel}`, { quality: m ? m[1] + 'p' : '1080p', type: 'hls', headers: PLAYBACK });
            if (built) out.push(built);
          }
        }
        const qualities = source.qualities;
        const hasMp4 = Array.isArray(qualities) && qualities.some(x => dig(x, ['type']) === 'mp4');
        if (hasMp4) {
          for (const item of qualities) {
            const url = dig(item, ['url']);
            if (typeof url !== 'string' || !url || seen.has(url)) continue;
            seen.add(url);
            const built = stream(url, `Vidqueen - ${sourceLabel}`, { quality: String(item.quality || 'Auto'), type: 'mp4', headers: PLAYBACK });
            if (built) out.push(built);
          }
        }
        const surl = source.url;
        if (surl && !hasMp4 && !manifest && !seen.has(String(surl))) {
          seen.add(String(surl));
          let raw = '1080p';
          if (source.h) raw = `${source.h}p`;
          else if (dig(qualities, [0, 'quality']) && dig(qualities, [0, 'quality']) !== 'Auto') raw = String(dig(qualities, [0, 'quality']));
          const built = stream(String(surl), `Vidqueen - ${sourceLabel}`, { quality: raw, headers: PLAYBACK });
          if (built) out.push(built);
        }
      }
      return out;
    } catch (e) { return []; }
  }
};
