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

const TMDB_KEY = '439c478a771f35c05022f9feabcca01c';
const CASTLE_BASE = 'https://api.hlowb.com';
const PKG = 'com.external.castle';
const CHANNEL = 'IndiaA';
const CLIENT = '1';
const LANG = 'en-US';
const CASTLE_SUFFIX = 'T!BgJB';
const API_HEADERS = {
  'User-Agent': 'okhttp/4.9.3',
  Accept: 'application/json',
  'Accept-Language': 'en-US,en;q=0.9',
  Connection: 'Keep-Alive',
  Referer: CASTLE_BASE
};
const PLAYBACK_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36',
  Accept: 'video/webm,video/ogg,video/*;q=0.9,application/ogg;q=0.7,audio/*;q=0.6,*/*;q=0.5',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept-Encoding': 'identity',
  Connection: 'keep-alive',
  'Sec-Fetch-Dest': 'video',
  'Sec-Fetch-Mode': 'no-cors',
  'Sec-Fetch-Site': 'cross-site',
  DNT: '1'
};

function b64ToBytes(b64) {
  const bin = atob(String(b64 || '').replace(/\s+/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToWords(bytes) {
  const words = [];
  for (let i = 0; i < bytes.length; i += 4) words.push(((bytes[i] << 24) | ((bytes[i + 1] || 0) << 16) | ((bytes[i + 2] || 0) << 8) | (bytes[i + 3] || 0)) >>> 0);
  return words;
}
function decryptCastle(encryptedB64, securityKeyB64) {
  try {
    const CryptoJS = require('crypto-js');
    const securityBytes = b64ToBytes(securityKeyB64);
    const suffixBytes = new TextEncoder().encode(CASTLE_SUFFIX);
    let combined = new Uint8Array(securityBytes.length + suffixBytes.length);
    combined.set(securityBytes, 0);
    combined.set(suffixBytes, securityBytes.length);
    const keyBytes = new Uint8Array(16);
    for (let i = 0; i < 16; i++) keyBytes[i] = i < combined.length ? combined[i] : 0;
    const key = CryptoJS.lib.WordArray.create(bytesToWords(keyBytes), 16);
    const ctBytes = b64ToBytes(encryptedB64);
    const ctWA = CryptoJS.lib.WordArray.create(bytesToWords(ctBytes), ctBytes.length);
    try {
      const dec = CryptoJS.AES.decrypt({ ciphertext: ctWA.clone() }, key, { iv: key.clone(), mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7 });
      const out = dec.toString(CryptoJS.enc.Utf8);
      if (out) return out;
    } catch (e) {}
    const dec = CryptoJS.AES.decrypt({ ciphertext: ctWA.clone() }, key, { iv: key.clone(), mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.NoPadding });
    return dec.toString(CryptoJS.enc.Utf8);
  } catch (e) { return ''; }
}
function cipherFromResponse(text) {
  const stripped = String(text || '').trim();
  try {
    const data = JSON.parse(stripped);
    if (data && typeof data === 'object' && !Array.isArray(data) && data.data) {
      if (typeof data.data === 'string') return data.data.trim();
      return JSON.stringify(data.data);
    }
    return stripped;
  } catch (e) { return stripped; }
}
function dataBlock(obj) {
  if (obj && typeof obj === 'object' && !Array.isArray(obj) && Object.prototype.hasOwnProperty.call(obj, 'data')) return obj.data;
  return obj;
}
function formatSize(sizeValue) {
  if (typeof sizeValue !== 'number' || !isFinite(sizeValue) || sizeValue <= 0) return 'Unknown';
  if (sizeValue > 1e9) return (sizeValue / 1e9).toFixed(2) + ' GB';
  return (sizeValue / 1e6).toFixed(0) + ' MB';
}
async function fetchJsonDecrypted(url, securityKey, opts) {
  const r = await fetch(url, Object.assign({ headers: API_HEADERS }, opts || {}));
  if (r.status >= 400) return null;
  const txt = await r.text();
  const cipher = cipherFromResponse(txt);
  const dec = decryptCastle(cipher, securityKey);
  if (!dec) return null;
  try { return JSON.parse(dec); } catch (e) { return null; }
}

function processVideoResponse(videoData, tmdbInfo, seasonNum, episodeNum, resolution, languageInfo) {
  const streams = [];
  const data = dataBlock(videoData);
  if (!data) return streams;
  const videoUrl = data.videoUrl;
  if (!videoUrl) return streams;
  const mediaTitle = (seasonNum && episodeNum)
    ? `${tmdbInfo.title} S${String(seasonNum).padStart(2, '0')}E${String(episodeNum).padStart(2, '0')}`
    : (tmdbInfo.year ? `${tmdbInfo.title} (${tmdbInfo.year})` : tmdbInfo.title);
  const qualityMap = { 1: '480p', 2: '720p', 3: '1080p' };
  const baseQuality = qualityMap[resolution] || `${resolution}p`;
  if (Array.isArray(data.videos) && data.videos.length) {
    for (const video of data.videos) {
      if (!video) continue;
      let vq = video.resolutionDescription || video.resolution || baseQuality;
      vq = String(vq).replace(/^(SD|HD|FHD)\s+/, '');
      const streamName = languageInfo ? `Castle ${languageInfo} - ${vq}` : `Castle - ${vq}`;
      const finalUrl = video.url || videoUrl;
      const built = stream(finalUrl, streamName, { title: mediaTitle, quality: vq });
      if (built) { built.size = formatSize(video.size); streams.push(built); }
    }
  } else {
    const streamName = languageInfo ? `Castle ${languageInfo} - ${baseQuality}` : `Castle - ${baseQuality}`;
    const built = stream(videoUrl, streamName, { title: mediaTitle, quality: baseQuality });
    if (built) { built.size = formatSize(data.size); streams.push(built); }
  }
  return streams;
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    try {
      const tr = await fetch(`https://api.themoviedb.org/3/${isTv ? 'tv' : 'movie'}/${id}?api_key=${TMDB_KEY}&append_to_response=external_ids`, { headers: { Accept: 'application/json' } });
      if (tr.status !== 200) return [];
      const td = await tr.json();
      const title = isTv ? td.name : td.title;
      const rel = isTv ? td.first_air_date : td.release_date;
      const year = rel ? parseInt(String(rel).split('-')[0], 10) : null;
      if (!title) return [];
      const tmdbInfo = { title: title, year: year };

      // security key
      const skUrl = `${CASTLE_BASE}/v0.1/system/getSecurityKey/1?channel=${CHANNEL}&clientType=${CLIENT}&lang=${LANG}`;
      const skr = await fetch(skUrl, { headers: API_HEADERS });
      if (skr.status >= 400) return [];
      let skData;
      try { skData = await skr.json(); } catch (e) { return []; }
      if (!skData || skData.code !== 200 || !skData.data) return [];
      const securityKey = skData.data;

      // search
      const searchTerm = year ? `${title} ${year}` : title;
      const params = [
        'channel=' + encodeURIComponent(CHANNEL),
        'clientType=' + encodeURIComponent(CLIENT),
        'keyword=' + encodeURIComponent(searchTerm),
        'lang=' + encodeURIComponent(LANG),
        'mode=1',
        'packageName=' + encodeURIComponent(PKG),
        'page=1',
        'size=30'
      ].join('&');
      const searchResult = await fetchJsonDecrypted(`${CASTLE_BASE}/film-api/v1.1.0/movie/searchByKeyword?${params}`, securityKey);
      if (!searchResult) return [];
      const sdata = dataBlock(searchResult);
      const rows = (sdata && sdata.rows) || [];
      if (!rows.length) return [];
      const titleLower = String(title).toLowerCase();
      let movieId = null;
      for (const item of rows) {
        if (!item) continue;
        const itemTitle = String(item.title || item.name || '').toLowerCase();
        if (itemTitle && (itemTitle.includes(titleLower) || titleLower.includes(itemTitle))) {
          const mid = item.id || item.redirectId || item.redirectIdStr;
          if (mid) { movieId = String(mid); break; }
        }
      }
      if (!movieId) {
        const first = rows[0];
        const mid = first && (first.id || first.redirectId || first.redirectIdStr);
        if (mid) movieId = String(mid);
      }
      if (!movieId) return [];

      // details
      let currentMovieId = movieId;
      const detailsUrl = `${CASTLE_BASE}/film-api/v1.9.9/movie?channel=${CHANNEL}&clientType=${CLIENT}&lang=${LANG}&movieId=${movieId}&packageName=${PKG}`;
      let details = await fetchJsonDecrypted(detailsUrl, securityKey);
      if (!details) return [];
      if (isTv && season != null) {
        const ddata = dataBlock(details);
        const seasons = (ddata && ddata.seasons) || [];
        let seasonData = null;
        for (const s of seasons) { if (s && s.number === season) { seasonData = s; break; } }
        if (seasonData && seasonData.movieId && String(seasonData.movieId) !== String(movieId)) {
          const sUrl = `${CASTLE_BASE}/film-api/v1.9.9/movie?channel=${CHANNEL}&clientType=${CLIENT}&lang=${LANG}&movieId=${seasonData.movieId}&packageName=${PKG}`;
          const sd = await fetchJsonDecrypted(sUrl, securityKey);
          if (sd) { details = sd; currentMovieId = String(seasonData.movieId); }
        }
      }
      const detailsData = dataBlock(details);
      const episodes = (detailsData && detailsData.episodes) || [];
      let episodeId = null;
      if (isTv && season != null && episode != null) {
        for (const ep of episodes) { if (ep && ep.number === episode) { episodeId = String(ep.id); break; } }
      } else if (episodes.length) {
        episodeId = String(episodes[0].id);
      }
      if (!episodeId) return [];
      let episodeObj = null;
      for (const ep of episodes) { if (ep && String(ep.id) === episodeId) { episodeObj = ep; break; } }
      if (!episodeObj) return [];
      const tracks = episodeObj.tracks || [];
      const resolution = 2;
      const videoBase = `${CASTLE_BASE}/film-api/v2.0.1/movie/getVideo2?clientType=${CLIENT}&packageName=${PKG}&channel=${CHANNEL}&lang=${LANG}`;
      const allStreams = [];
      for (const track of tracks) {
        if (!track) continue;
        const langName = track.languageName || track.abbreviate || 'Unknown';
        if (track.existIndividualVideo && track.languageId) {
          const body = {
            mode: '1', appMarket: 'GuanWang', clientType: CLIENT, woolUser: 'false',
            apkSignKey: 'ED0955EB04E67A1D9F3305B95454FED485261475', androidVersion: '13',
            movieId: String(currentMovieId), episodeId: String(episodeId), languageId: String(track.languageId),
            isNewUser: 'true', resolution: String(resolution), packageName: PKG
          };
          const vd = await fetchJsonDecrypted(videoBase, securityKey, { method: 'POST', headers: Object.assign({}, API_HEADERS, { 'Content-Type': 'application/json' }), body: JSON.stringify(body) });
          if (vd) {
            const st = processVideoResponse(vd, tmdbInfo, season, episode, resolution, `[${langName}]`);
            if (st.length) allStreams.push.apply(allStreams, st);
          }
        }
      }
      if (!allStreams.length) {
        const body = {
          mode: '1', appMarket: 'GuanWang', clientType: CLIENT, woolUser: 'false',
          apkSignKey: 'ED0955EB04E67A1D9F3305B95454FED485261475', androidVersion: '13',
          movieId: String(currentMovieId), episodeId: String(episodeId),
          isNewUser: 'true', resolution: String(resolution), packageName: PKG
        };
        const vd = await fetchJsonDecrypted(videoBase, securityKey, { method: 'POST', headers: Object.assign({}, API_HEADERS, { 'Content-Type': 'application/json' }), body: JSON.stringify(body) });
        if (vd) allStreams.push.apply(allStreams, processVideoResponse(vd, tmdbInfo, season, episode, resolution, '[Shared]'));
      }
      if (!allStreams.length) return [];
      const qnum = s => { const m = String(s.quality || '').match(/(\d+)/); return m ? parseInt(m[1], 10) : 0; };
      allStreams.sort((a, b) => qnum(b) - qnum(a));
      const out = [];
      const seen = new Set();
      for (const s of allStreams) {
        if (!s || !s.url || seen.has(s.url)) continue;
        seen.add(s.url);
        const low = s.url.toLowerCase();
        const st = low.includes('.m3u8') ? 'hls' : (low.includes('.mpd') ? 'dash' : ((low.includes('.mp4') || low.includes('.mkv')) ? 'mp4' : 'hls'));
        const built = stream(s.url, s.name || 'Castle', { title: s.title || '', quality: s.quality, type: st });
        if (built) { if (s.size) built.size = s.size; out.push(built); }
      }
      return out;
    } catch (e) { return []; }
  }
};
