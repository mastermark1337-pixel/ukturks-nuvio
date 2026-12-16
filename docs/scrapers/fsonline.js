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
  const out = { titles: [], year: null };
  try {
    const r = await fetch(`https://api.themoviedb.org/3/${isTv ? 'tv' : 'movie'}/${id}?api_key=${TMDB_KEY}&append_to_response=external_ids,alternative_titles`, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    const d = await r.json();
    const title = d.name || d.title || '';
    const orig = d.original_name || d.original_title || '';
    const rel = d.first_air_date || d.release_date || '';
    out.year = /^\d{4}/.test(rel) ? parseInt(rel.slice(0, 4), 10) : null;
    if (title) out.titles.push(title);
    if (orig && !out.titles.includes(orig)) out.titles.push(orig);
    const alts = (d.alternative_titles && (d.alternative_titles.titles || d.alternative_titles.results)) || [];
    for (const a of alts) { const t = a.title || a.name; if (t && !out.titles.includes(t)) out.titles.push(t); }
  } catch (e) {}
  return out;
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const ORIGIN = 'https://www3.fsonline.app';
    const AJAX = ORIGIN + '/wp-admin/admin-ajax.php';
    const HEADERS = { 'User-Agent': UA, Origin: ORIGIN, Referer: ORIGIN + '/' };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    try {
      const meta = await tmdbMeta(id, isTv);
      if (!meta.titles.length) return [];
      const query = meta.titles[0] + (meta.year ? ' ' + meta.year : '');
      const sr = await fetch(`${ORIGIN}/?s=${encodeURIComponent(query)}`, { headers: HEADERS });
      const searchHtml = await sr.text();
      const folder = isTv ? 'seriale' : 'film';
      const linkRe = new RegExp(`href=["'](https?://www3\\.fsonline\\.app/${folder}/([^"'/]+)/)["']`, 'i');
      const link = searchHtml.match(linkRe);
      if (!link) return [];
      const target = isTv
        ? `${ORIGIN}/episoade/${link[2].replace(/-\d{4}$/, '')}-sezonul-${season}-episodul-${episode}/`
        : link[1];
      const pr = await fetch(target, { headers: HEADERS });
      const pageHtml = await pr.text();
      let m = pageHtml.match(/movie-id=['"]([^'"]+)['"]/) || pageHtml.match(/movie-id=([^ >]+)/);
      if (!m) return [];
      const movieId = m[1];
      const ar = await fetch(AJAX, {
        method: 'POST',
        headers: Object.assign({}, HEADERS, { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest', Referer: target }),
        body: `action=lazy_player&movieID=${movieId}`
      });
      const ajaxHtml = await ar.text();
      const out = [];
      let index = 0;
      while (true) {
        index = ajaxHtml.indexOf('data-vs="', index);
        if (index === -1) break;
        const embedStart = index + 9;
        const embedEnd = ajaxHtml.indexOf('"', embedStart);
        if (embedEnd === -1) break;
        const embedUrl = ajaxHtml.slice(embedStart, embedEnd);
        const spanStart = ajaxHtml.indexOf('<span>', embedEnd);
        const spanEnd = ajaxHtml.indexOf('</span>', spanStart);
        if (spanStart < 0 || spanEnd < 0) break;
        const label = ajaxHtml.slice(spanStart + 6, spanEnd).trim().toLowerCase();
        if (label.includes('filesun')) {
          try {
            const er = await fetch(embedUrl, { headers: { Referer: ORIGIN, 'User-Agent': UA } });
            const playerHtml = await er.text();
            const pm = playerHtml.match(/file:\s*["'](https?:\/\/[^"']+\.m3u8[^"']*)["']/) || playerHtml.match(/["']?file["']?:\s*["'](https?:\/\/[^"']+)["']/);
            if (pm) {
              const built = stream(pm[1].replace(/\\\//g, '/'), 'FSOnline - FileSuN', {
                type: 'hls',
                headers: { Referer: embedUrl, Origin: 'https://player.fsonline.app', 'User-Agent': UA }
              });
              if (built) out.push(built);
            }
          } catch (e) {}
        }
        index = spanEnd;
      }
      return out;
    } catch (e) { return []; }
  }
};
