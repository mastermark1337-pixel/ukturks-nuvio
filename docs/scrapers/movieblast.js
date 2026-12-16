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
function normalizeTitle(title) {
  if (!title) return '';
  let t = String(title).toLowerCase();
  t = t.replace(/\b(the|a|an)\b/g, '').replace(/[:_\-]/g, ' ').replace(/[^\w\s]/g, '').replace(/\s+/g, ' ').trim();
  return t;
}
function similarity(t1, t2) {
  const n1 = normalizeTitle(t1), n2 = normalizeTitle(t2);
  if (n1 === n2) return 1.0;
  const w1 = n1.split(' ').filter(Boolean), w2 = n2.split(' ').filter(Boolean);
  if (!w1.length || !w2.length) return 0.0;
  const s1 = new Set(w1), s2 = new Set(w2);
  let inter = 0;
  for (const w of s1) if (s2.has(w)) inter++;
  const union = s1.size + s2.size - inter;
  return union ? inter / union : 0.0;
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const BASE_URL = 'https://app.cloud-mb.xyz';
    const TOKEN = 'jdvhhjv255vghhghdhvfch2565656jhdcghfdf';
    const APP_ID = 'com.movieblast';
    const SIGN_SECRET = 'GJ8reydarI7Jqat9rvbAJKNQ9gY4DoEQF2H5nfuI1gi';
    const TMDB_KEY = '439c478a771f35c05022f9feabcca01c';
    const HEADERS = { 'user-agent': 'okhttp/5.0.0-alpha.6', 'x-request-x': APP_ID };
    const SEARCH_HEADERS = { 'user-agent': 'okhttp/5.0.0-alpha.6', 'x-request-x': APP_ID, hash256: '86dc03244adddb3cbedbf0ae36074a736ee293a64774b18e82a6244eafd0df30', packagename: APP_ID };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    function signed(rawUrl) {
      try {
        const path = new URL(rawUrl).pathname;
        const ts = String(Math.floor(Date.now() / 1000));
        const CryptoJS = require('crypto-js');
        const sig = CryptoJS.HmacSHA256(path + ts, SIGN_SECRET);
        const enc = encodeURIComponent(CryptoJS.enc.Base64.stringify(sig));
        return `${rawUrl}?verify=${ts}-${enc}`;
      } catch (e) { return rawUrl; }
    }
    function matchQuality(server) {
      if (!server) return 'Unknown';
      const v = String(server).toLowerCase();
      if (v.includes('2160') || v.includes('4k')) return '4K';
      if (v.includes('1440')) return '2K';
      if (v.includes('1080')) return '1080p';
      if (v.includes('720')) return '720p';
      if (v.includes('480')) return '480p';
      if (v.includes('360')) return '360p';
      return 'Unknown';
    }
    async function getJson(url, headers) {
      try {
        const r = await fetch(url, { headers: headers || HEADERS });
        if (r.status >= 400) return null;
        return await r.json();
      } catch (e) { return null; }
    }
    try {
      const t = await getJson(`https://api.themoviedb.org/3/${isTv ? 'tv' : 'movie'}/${id}?api_key=${TMDB_KEY}`, { Accept: 'application/json' });
      if (!t) return [];
      const title = isTv ? t.name : t.title;
      const rel = isTv ? t.first_air_date : t.release_date;
      const year = rel ? parseInt(rel.split('-')[0], 10) : null;
      if (!title) return [];
      const searchData = await getJson(`${BASE_URL}/api/search/${encodeURIComponent(title)}/${TOKEN}`, SEARCH_HEADERS);
      if (!searchData) return [];
      const results = searchData.search || [];
      let bestMatch = null, bestScore = 0.0;
      for (const r of results) {
        let score = similarity(title, r.name || '');
        if (year && r.release_date) {
          const ry = String(r.release_date).split('-')[0];
          if (/^\d+$/.test(ry) && parseInt(ry, 10) === year) score += 0.2;
        }
        if (score > bestScore && score > 0.4) { bestScore = score; bestMatch = r; }
      }
      if (!bestMatch) return [];
      const internalId = bestMatch.id;
      const isSeries = String(bestMatch.type || '').toLowerCase().includes('serie') || isTv;
      const detailPath = isSeries ? 'series/show' : 'media/detail';
      const detail = await getJson(`${BASE_URL}/api/${detailPath}/${internalId}/${TOKEN}`);
      if (!detail) return [];
      let targetVideos = [];
      if (isSeries) {
        if (season == null || episode == null) return [];
        const ts = (detail.seasons || []).find(s => s.season_number === season);
        if (!ts) return [];
        const te = (ts.episodes || []).find(e => e.episode_number === episode);
        if (!te) return [];
        targetVideos = te.videos || [];
      } else {
        targetVideos = detail.videos || [];
      }
      const out = [];
      for (const vid of targetVideos) {
        let rawUrl = vid && vid.link;
        if (!rawUrl) continue;
        if (!rawUrl.startsWith('http')) rawUrl = 'https://' + rawUrl;
        const su = signed(rawUrl);
        const quality = matchQuality(vid.server || '');
        const headers = { 'Accept-Encoding': 'identity', Connection: 'Keep-Alive', 'Icy-MetaData': '1', Referer: 'MovieBlast', 'User-Agent': 'MovieBlast', 'x-request-x': APP_ID };
        const low = su.toLowerCase();
        const type = low.includes('.m3u8') ? 'hls' : (low.includes('.mpd') ? 'dash' : ((low.includes('.mp4') || low.includes('.mkv')) ? 'mp4' : 'hls'));
        const server = vid.server || 'MovieBlast';
        const built = stream(su, server, { quality: quality, type: type, headers: headers });
        if (built) { built.language = vid.lang || 'EN'; out.push(built); }
      }
      return out;
    } catch (e) { return []; }
  }
};
