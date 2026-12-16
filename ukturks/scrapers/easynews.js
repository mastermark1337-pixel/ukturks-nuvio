const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';
const TMDB_KEY = '1865f43a0549ca50d341dd9ab8b29f49';
const BASE_URL = 'https://members.easynews.com';
const SEARCH_PATH = '/2.0/search/solr-search/advanced';
const FILE_EXTENSIONS = 'm4v,3gp,mov,divx,xvid,wmv,avi,mpg,mpeg,mp4,mkv,avc,flv,webm';
const MAX_RESULTS = 15;

function idOf(x) {
  const t = String(x == null ? '' : x).replace(/^tmdb:/i, '').trim();
  if (/^https?:/i.test(t)) { const m = t.match(/\/(?:movie|tv)\/(\d+)/); return m ? m[1] : null; }
  return t || null;
}
function qlab(raw, url) {
  const t = String(raw == null ? '' : raw).trim().toLowerCase();
  const u = String(url || '').toLowerCase();
  if (t.indexOf('4k') >= 0 || t.indexOf('2160') >= 0 || t === 'uhd') return '4K';
  if (t === 'fhd' || t === 'fullhd' || t === 'full hd') return '1080p';
  if (t === 'hd') return '720p';
  if (t === 'sd') return '480p';
  for (const h of [1440, 1080, 720, 480, 360, 240]) if (t.indexOf(String(h)) >= 0) return h + 'p';
  if (t === '' || t === 'auto' || t === 'unknown') {
    if (u.indexOf('2160') >= 0 || u.indexOf('4k') >= 0) return '4K';
    for (const h of [1440, 1080, 720, 480, 360, 240]) if (u.indexOf(h + 'p') >= 0) return h + 'p';
    return 'Auto';
  }
  if (/^\d+$/.test(t)) return t + 'p';
  return t;
}
function styp(url, given) {
  const g = String(given || '').toLowerCase();
  if (g === 'hls' || g === 'm3u8') return 'hls';
  if (g === 'dash' || g === 'mpd') return 'dash';
  const u = String(url || '').toLowerCase();
  if (u.indexOf('.m3u8') >= 0) return 'hls';
  if (u.indexOf('.mpd') >= 0) return 'dash';
  return 'mp4';
}
function stream(url, server, o) {
  o = o || {};
  if (typeof url !== 'string') return null;
  url = url.trim();
  if (!/^https?:\/\//i.test(url)) return null;
  const out = {
    title: o.title || '',
    name: server || 'Server',
    url: url,
    quality: qlab(o.quality, url),
    type: styp(url, o.type),
    headers: o.headers || {},
    subtitles: o.subtitles || []
  };
  if (o.size) out.size = o.size;
  if (o.seeders != null) out.seeders = o.seeders;
  if (o.infoHash) out.infoHash = o.infoHash;
  return out;
}
function uniq(list) {
  const seen = {}; const out = [];
  for (const s of list) { if (!s || !s.url || seen[s.url]) continue; seen[s.url] = 1; out.push(s); }
  return out;
}
function b64(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}
// urllib.parse.quote_plus: spaces become '+', '!*()' are percent-encoded
function quotePlus(text) {
  return encodeURIComponent(text)
    .replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())
    .replace(/%20/g, '+');
}
function pad2(n) { const v = parseInt(n, 10); return (v < 10 ? '0' : '') + v; }

function sanitizeTitle(t) {
  let out = String(t == null ? '' : t).replace(/&/g, 'and');
  out = out.replace(/[.\-_:]+/g, ' ');
  out = out.replace(/[^\w\s\u00C0-\u00FF]/g, '');
  return out.toLowerCase().trim();
}
function matchesQuery(postTitle, query) {
  const sq = sanitizeTitle(query);
  const st = sanitizeTitle(postTitle);
  try {
    return new RegExp('\\b' + sq.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(st);
  } catch (e) {
    return st.indexOf(sq) >= 0;
  }
}
function detectQuality(title, fallback) {
  const m = String(title || '').match(/(4320p|2160p|1080p|1080i|720p|720i|576p|576i|480p|480i|360p)/i);
  if (m) return m[1].toLowerCase();
  if (fallback) return fallback;
  return null;
}
function isBadVideo(f) {
  if (f.passwd || f.virus) return true;
  if (String(f.type || '').toUpperCase() !== 'VIDEO') return true;
  const duration = f['14'] || '';
  if (/^\d+s/.test(duration)) return true;
  if (/^[0-5]m/.test(duration)) return true;
  return false;
}
async function tmdbDetails(id, isTv) {
  const out = { title: '', year: null };
  const r = await fetch(`https://api.themoviedb.org/3/${isTv ? 'tv' : 'movie'}/${id}?api_key=${TMDB_KEY}`, { headers: { 'User-Agent': UA } });
  if (!r.ok) return out;
  const d = JSON.parse(await r.text());
  out.title = d.title || d.name || d.original_title || '';
  const date = d.release_date || d.first_air_date;
  if (date) out.year = String(date).split('-')[0];
  return out;
}

module.exports = {
  onSettings: [
    { type: 'header', label: 'Easynews' },
    { type: 'text', key: 'username', label: 'Easynews username', defaultValue: '' },
    { type: 'text', key: 'password', label: 'Easynews password', defaultValue: '' },
    { type: 'info', label: 'Easynews account credentials. Both fields are required.' }
  ],

  getStreams: async function (tmdbId, mediaType, season, episode) {
    const s = (typeof SCRAPER_SETTINGS === 'object' && SCRAPER_SETTINGS) || {};
    const username = String(s.username || '').trim();
    const password = String(s.password || '');
    if (!username || !password) return [];

    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;

    try {
      const details = await tmdbDetails(id, isTv);
      const title = details.title;
      const year = details.year;
      if (!title) return [];

      const query = isTv
        ? `${title} S${pad2(season)}E${pad2(episode)}`
        : (year ? `${title} ${year}` : title);

      const searchUrl = `${BASE_URL}${SEARCH_PATH}?st=adv&sb=1` +
        `&fex=${FILE_EXTENSIONS}&fty[]=VIDEO` +
        `&spamf=1&u=1&gx=1&pno=1&sS=3` +
        `&s1=dsize&s1d=-&s2=relevance&s2d=-&s3=dtime&s3d=-` +
        `&pby=50&safeO=0&gps=${quotePlus(query)}`;

      const r = await fetch(searchUrl, {
        headers: {
          'User-Agent': UA,
          Authorization: 'Basic ' + b64(username + ':' + password)
        }
      });
      if (!r.ok) return [];
      const resp = JSON.parse(await r.text());

      const downUrl = String(resp.downURL || '').replace(/\/+$/, '');
      const dlFarm = String(resp.dlFarm || '');
      const dlPort = String(resp.dlPort || '');
      const data = resp.data || [];
      if (!downUrl || !dlFarm || !dlPort) return [];

      const out = [];
      for (const f of data) {
        if (!f || isBadVideo(f)) continue;

        const postHash = f['0'] || '';
        const postTitle = f['10'] || '';
        const ext = f['11'] || '';
        const sizeStr = f['4'] || '';
        const fullRes = f.fullres || '';

        if (!postHash || !postTitle) continue;
        if (!matchesQuery(postTitle, query)) continue;

        const quality = detectQuality(postTitle, fullRes);
        const streamUrl = `${downUrl}/${dlFarm}/${dlPort}/${postHash}${ext}/${postTitle}${ext}`;

        const built = stream(streamUrl, quality ? `EasyNews ${quality}` : 'EasyNews', {
          title: title,
          quality: quality,
          type: 'direct',
          size: sizeStr || ''
        });
        if (built) out.push(built);

        if (out.length >= MAX_RESULTS) break;
      }

      return uniq(out);
    } catch (e) { return []; }
  }
};
