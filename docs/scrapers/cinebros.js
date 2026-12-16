const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36';
const TMDB_KEY = (typeof TMDB_API_KEY !== 'undefined' && TMDB_API_KEY) || 'b3556f3b206e16f82df4d1f6fd4545e6';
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
async function tmdbMeta(id, isTv) {
  const out = { title: '', year: null, runtime: isTv ? 24 : 90 };
  try {
    const r = await fetch(`https://api.themoviedb.org/3/${isTv ? 'tv' : 'movie'}/${id}?api_key=${TMDB_KEY}&append_to_response=external_ids,alternative_titles`, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    const d = await r.json();
    out.title = d.name || d.title || '';
    const rel = d.first_air_date || d.release_date || '';
    out.year = /^\d{4}/.test(rel) ? parseInt(rel.slice(0, 4), 10) : null;
    out.runtime = isTv ? ((d.episode_run_time || [])[0] || 24) : (d.runtime || 90);
  } catch (e) {}
  return out;
}
function parseObjects(text) {
  const items = [];
  let depth = 0, start = -1, inString = false, escape = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (escape) { escape = false; continue; }
    if (ch === '\\') { escape = true; continue; }
    if (ch === '"') { inString = !inString; continue; }
    if (inString) continue;
    if (ch === '{') { if (depth === 0) start = i; depth++; }
    else if (ch === '}') {
      depth--;
      if (depth === 0 && start !== -1) {
        try { items.push(JSON.parse(text.slice(start, i + 1))); } catch (e) {}
        start = -1;
      }
    }
  }
  return items;
}
function score(item) {
  let s = 0;
  const m = String(item.quality || '').match(/\d+/);
  if (m) s += parseInt(m[0], 10);
  const u = String(item.url || '');
  if (u.includes('/stream/')) s += 10000;
  if (u.includes('blob=')) s -= 5000;
  return s;
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const BASE = 'https://cinebros.net';
    const HEADERS = { 'User-Agent': UA, Accept: '*/*', 'Accept-Language': 'en-US,en;q=0.9', Origin: BASE, Referer: BASE + '/' };
    const PLAYBACK = { 'User-Agent': UA, Referer: BASE + '/', Origin: BASE };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    try {
      const meta = await tmdbMeta(id, isTv);
      const params = new URLSearchParams();
      params.set('tmdbId', id);
      params.set('type', isTv ? 'tv' : 'movie');
      params.set('title', meta.title || id);
      if (isTv) { params.set('seasonId', String(season)); params.set('episodeId', String(episode)); }
      if (meta.year != null) params.set('year', String(meta.year));
      params.set('runtime', String(meta.runtime || (isTv ? 24 : 90)));
      const referer = isTv ? `${BASE}/watch/tv/${id}/${season}/${episode}` : `${BASE}/watch/movie/${id}`;
      const r = await fetch(`${BASE}/api/streams?${params.toString()}`, { headers: Object.assign({}, HEADERS, { Referer: referer }) });
      if (r.status >= 300) return [];
      const text = await r.text();
      const out = [];
      const seen = new Set();
      for (const item of parseObjects(text)) {
        if (!item || typeof item !== 'object') continue;
        const su = item.url;
        if (typeof su !== 'string' || !su.startsWith('http') || seen.has(su)) continue;
        seen.add(su);
        let quality = String(item.quality || 'Auto').trim();
        if (/^\d+$/.test(quality)) quality += 'p';
        const label = item.name ? `CineBros - ${item.name}` : `CineBros (${quality})`;
        const built = stream(su, label, {
          quality: quality,
          type: item.type || (su.includes('.m3u8') || su.includes('/stream/') ? 'hls' : (su.includes('.mpd') ? 'dash' : 'mp4')),
          headers: PLAYBACK
        });
        if (built) out.push(built);
      }
      out.sort((a, b) => score({ quality: a.quality, url: a.url }) - score({ quality: b.quality, url: b.url }));
      out.reverse();
      return out;
    } catch (e) { return []; }
  }
};
