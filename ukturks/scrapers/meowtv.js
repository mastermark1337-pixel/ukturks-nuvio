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

function extract(result) {
  const out = [];
  const kind = (given, url) => given ? String(given) : (String(url).includes('.m3u8') ? 'hls' : 'mp4');
  if (typeof result === 'string' && result.startsWith('http')) out.push(['Auto', result, kind(null, result)]);
  else if (result && typeof result === 'object' && typeof result.url === 'string') out.push([String(result.quality || 'Auto'), result.url, kind(result.type, result.url)]);
  else if (result && typeof result === 'object' && Array.isArray(result.sources)) {
    for (const s of result.sources) {
      if (s && typeof s === 'object' && typeof s.url === 'string' && s.url) out.push([String(s.quality || 'Auto'), s.url, kind(s.type, s.url)]);
    }
  } else if (result && typeof result === 'object' && result.stream) {
    const value = result.stream;
    const url = typeof value === 'string' ? value : dig(value, ['url']);
    if (typeof url === 'string' && url) {
      const quality = (value && typeof value === 'object' && value.quality) || 'Auto';
      out.push([String(quality), url, kind(null, url)]);
    }
  }
  return out;
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const BASE = 'https://api.meowtv.ru';
    const DEC_API = 'https://enc-dec.app/api';
    const HEADERS = { 'User-Agent': UA, Origin: 'https://meowtv.ru', Referer: 'https://meowtv.ru/', Accept: 'application/json, text/plain, */*', 'Accept-Language': 'en-US,en;q=0.9' };
    const SERVERS = [['acme', 'Acme', false], ['dcloud', 'Dcloud', false], ['tik', 'TCloud', false], ['ipcloud', 'IPcloud', false], ['turkce', 'Türkçe', true], ['hindi', 'Hindi', false], ['english', 'English', false]];
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    try {
      const tr = await fetch(`${BASE}/streams/ticket`, { method: 'POST', headers: HEADERS });
      if (tr.status >= 300) return [];
      const ticket = dig(await tr.json(), ['ticket']);
      if (!ticket) return [];
      const headers = Object.assign({}, HEADERS, { 'X-Stream-Ticket': String(ticket) });
      async function one(serverId, label, movieOnly) {
        if (isTv && movieOnly) return [];
        try {
          const url = isTv ? `${BASE}/streams/tv/${id}/${season}/${episode}?s=${serverId}` : `${BASE}/streams/movie/${id}?s=${serverId}`;
          const r = await fetch(url, { headers: headers });
          if (r.status >= 300) return [];
          const data = await r.json();
          const dr = await fetch(`${DEC_API}/dec-meowtv`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': UA }, body: JSON.stringify({ data: data }) });
          if (dr.status >= 300) return [];
          const payload = await dr.json();
          if (dig(payload, ['status']) !== 200) return [];
          const out = [];
          for (const row of extract(payload.result)) {
            const built = stream(row[1], `MeowTV - ${label}`, { quality: row[0], type: row[2], headers: { Referer: 'https://meowtv.ru/', Origin: 'https://meowtv.ru', 'User-Agent': UA } });
            if (built) out.push(built);
          }
          return out;
        } catch (e) { return []; }
      }
      const results = await Promise.allSettled(SERVERS.map(s => one(s[0], s[1], s[2])));
      const seen = new Set(), out = [];
      for (const rr of results) {
        if (rr.status !== 'fulfilled') continue;
        for (const item of rr.value) {
          if (!seen.has(item.url)) { seen.add(item.url); out.push(item); }
        }
      }
      return out;
    } catch (e) { return []; }
  }
};
