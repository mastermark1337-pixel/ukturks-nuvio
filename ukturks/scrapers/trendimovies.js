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
function unwrap(value) {
  if (Array.isArray(value)) {
    if (value.length === 2 && (value[0] === 0 || value[0] === 1)) return unwrap(value[1]);
    return value.map(unwrap);
  }
  if (value && typeof value === 'object') {
    const out = {};
    for (const k of Object.keys(value)) out[k] = unwrap(value[k]);
    return out;
  }
  return value;
}
function htmlUnescape(s) {
  return s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}
function islands(page) {
  const out = [];
  const re = /<astro-island[^>]*props="([^"]+)"/g;
  let m;
  while ((m = re.exec(page)) !== null) {
    try { out.push(unwrap(JSON.parse(htmlUnescape(m[1])))); } catch (e) {}
  }
  return out;
}
function fileType(url, item) {
  const ext = item.format || item.extension || item.ext || item.type;
  if (ext != null) return String(ext).toLowerCase().replace(/^\./, '');
  const low = url.toLowerCase();
  if (low.includes('.m3u8')) return 'hls';
  if (low.includes('.mpd')) return 'dash';
  if (low.includes('.mp4')) return 'mp4';
  if (low.includes('.avi')) return 'avi';
  return 'mkv';
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const BASE = 'https://trendimovies.com';
    const HEADERS = { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9', Referer: BASE + '/' };
    const PLAYBACK = { 'User-Agent': UA, Referer: BASE + '/' };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    function links(raw) {
      if (!Array.isArray(raw)) return [];
      const seen = new Set();
      const out = [];
      for (const item of raw) {
        if (!item || typeof item !== 'object') continue;
        const url = item.url || item.file_url || item.link;
        if (typeof url !== 'string' || !url.startsWith('http') || seen.has(url)) continue;
        seen.add(url);
        let quality = String(item.quality || item.resolution || 'Auto');
        if (/^\d+$/.test(quality.trim())) quality = quality + 'p';
        const size = item.file_size || item.size;
        const language = item.language;
        let label = `TrendiMovies - ${quality}`;
        if (language) label += ` (${language})`;
        if (size) label += ` [${size}]`;
        const built = stream(url, label, { quality: quality, type: fileType(url, item) || 'mkv', headers: PLAYBACK, audio: language });
        if (built) out.push(built);
      }
      return out;
    }
    try {
      let allLinks = [];
      if (!isTv) {
        const r = await fetch(`${BASE}/movie/${id}`, { headers: HEADERS });
        const page = await r.text();
        for (const island of islands(page)) {
          const raw = dig(island, ['links']) || dig(island, ['movie', 'downloads']) || dig(island, ['downloads']) || dig(island, ['movie', 'links']);
          const found = links(raw);
          if (found.length) { allLinks = found; break; }
        }
      } else {
        let page = null;
        for (const path of [`/tv/${id}`, `/show/${id}`]) {
          try {
            const r = await fetch(BASE + path, { headers: HEADERS });
            page = await r.text();
            break;
          } catch (e) { continue; }
        }
        if (page) {
          let bySeason = null, byEpisode = null;
          for (const island of islands(page)) {
            bySeason = dig(island, ['episodesBySeason']) || dig(island, ['show', 'episodes']) || dig(island, ['episodes']) || bySeason;
            byEpisode = dig(island, ['downloadsByEpisode']) || dig(island, ['downloads']) || byEpisode;
            if (bySeason != null && byEpisode != null) break;
          }
          const episodes = bySeason && typeof bySeason === 'object' ? bySeason[String(season)] : null;
          if (Array.isArray(episodes) && byEpisode != null) {
            const target = episodes.find(ep => ep && typeof ep === 'object' && String(dig(ep, ['episode_number'])) === String(episode));
            if (target && target.id != null) allLinks = links(dig(byEpisode, [String(target.id)]));
          }
        }
      }
      allLinks.sort((a, b) => qualityRank(b.quality) - qualityRank(a.quality));
      return allLinks;
    } catch (e) { return []; }
  }
};
