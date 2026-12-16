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
const dig = (v, p, d) => { for (const k of p) { if (v == null) return d; v = v[k]; } return v === undefined ? d : v; };
async function tmdbTitle(id, isTv) {
  try {
    const r = await fetch(`https://api.themoviedb.org/3/${isTv ? 'tv' : 'movie'}/${id}?api_key=${TMDB_KEY}`, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    const d = await r.json();
    return d.name || d.title || '';
  } catch (e) { return ''; }
}

const KEY_STR = 'fJATm*kgfJT!BgJB';
const KEY_B64 = 'ZkpBVG0qa2dmSlQhQmdKQg==';
function aesDecrypt(ciphertext) {
  const CryptoJS = require('crypto-js');
  const key = CryptoJS.enc.Utf8.parse(KEY_STR);
  const dec = CryptoJS.AES.decrypt(ciphertext.trim(), key, { iv: key, mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7 });
  return dec.toString(CryptoJS.enc.Utf8).trim();
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const API = 'https://api.hwnou.com';
    const OKHTTP = 'okhttp/3.2.0';
    const APK_SIGN_KEY = 'ED0955EB04E67A1D9F3305B95454FED485261475';
    const STREAM_HEADERS = { 'User-Agent': UA, Referer: 'https://thugtv.online/', Origin: 'https://thugtv.online' };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    const episodeNumber = (isTv ? (episode || 1) : 1);
    async function hwnou(url, method, body) {
      try {
        const headers = { Accept: '*/*', 'Accept-Language': 'en-US,en;q=0.9', 'User-Agent': OKHTTP };
        if (body != null) headers['Content-Type'] = 'application/json;charset=utf-8';
        const r = await fetch(url, { method: method || 'GET', headers: headers, body: body });
        const text = await r.text();
        if (r.status >= 300 || !text) return null;
        return JSON.parse(aesDecrypt(text));
      } catch (e) { return null; }
    }
    try {
      const title = await tmdbTitle(id, isTv);
      if (!title) return [];
      const keyword = encodeURIComponent(title.toLowerCase().replace(/ /g, '+'));
      const search = await hwnou(`${API}/film-api/v2.1.2/movie/searchByKeyword?keyword=${keyword}&page=1&size=20&mode=1&secure=0&channel=IndiaA&appMarket=GuanWang&packageName=com.external.castle&clientType=1`);
      const rows = search ? dig(search, ['data', 'rows']) : [];
      if (!Array.isArray(rows)) return [];
      const candidates = rows.filter(r => r && typeof r === 'object' && (dig(r, ['movieType']) === 2) === (!isTv));
      if (!candidates.length) return [];
      const match = candidates.find(r => String(dig(r, ['title']) || '').toLowerCase() === title.toLowerCase()) || candidates[0];
      const movieId = match.id;
      if (movieId == null) return [];
      const details = await hwnou(`${API}/film-api/v2.1.2/movie?movieId=${movieId}&packageName=com.external.castle&clientType=1`);
      const episodes = details ? dig(details, ['data', 'episodes']) : [];
      if (!Array.isArray(episodes) || !episodes.length) return [];
      let targetEp;
      if (isTv) targetEp = episodes.find(e => String(dig(e, ['number'])) === String(episodeNumber)) || episodes[0];
      else targetEp = episodes[0];
      const videos = dig(targetEp, ['videos']) || [];
      const free = videos.filter(v => v && typeof v === 'object' && v.premiumProPermission === false);
      free.sort((a, b) => (b.resolution || 0) - (a.resolution || 0));
      const video = free.length ? free[0] : (videos.length ? videos[0] : null);
      if (!video || typeof video !== 'object') return [];
      const tracks = dig(targetEp, ['tracks']) || [];
      const preferred = tracks.find(t => dig(t, ['languageId']) === 1003) || (tracks.length ? tracks[0] : null);
      const languageId = dig(preferred, ['languageId']);
      const body = JSON.stringify({
        appMarket: 'GuanWang', woolUser: 'false', isp: 'Android', useVipCdn: 'false', movieId: movieId,
        episodeId: targetEp.id, isNewUser: 'true', resolution: video.resolution, mode: '1', clientType: '1',
        apkSignKey: APK_SIGN_KEY, androidVersion: '11', networkType: 'NETWORK_WIFI', packageName: 'com.external.castle', languageId: languageId
      });
      const streamData = await hwnou(`${API}/film-api/v2.0.7/movie/getVideo2?clientType=1&packageName=PKG&channel=CHANNEL&lang=en-US`, 'POST', body);
      const videoUrl = streamData ? dig(streamData, ['data', 'videoUrl']) : null;
      if (typeof videoUrl !== 'string' || !videoUrl) return [];
      const quality = String(video.resolutionDescription || (video.resolution ? `${video.resolution}p` : 'Auto'));
      const built = stream(videoUrl, `NetPlayz - ${quality}`, { quality: quality, type: videoUrl.includes('.m3u8') ? 'hls' : (videoUrl.includes('.mpd') ? 'dash' : 'mp4'), headers: STREAM_HEADERS });
      return built ? [built] : [];
    } catch (e) { return []; }
  }
};
