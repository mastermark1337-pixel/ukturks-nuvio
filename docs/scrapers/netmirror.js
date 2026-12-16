const UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 5 Build/TQ3A.230901.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/144.0.7559.132 Safari/537.36 /OS.Gatu v3.0';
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

const PLATFORM_MAP = {
  netflix: { ott: 'nf', img: 'poster/v', epImg: 'epimg/150' },
  primevideo: { ott: 'pv', img: 'pv/v', epImg: 'pvepimg' },
  hotstar: { ott: 'hs', img: 'hs/v', epImg: 'hsepimg' },
  disney: { ott: 'hs', img: 'hs/v', epImg: 'hsepimg' }
};
const NEW_TV_DOMAINS = [
  'aHR0cHM6Ly9tb2JpbGVkZXRlY3RzLmNvbQ==', 'aHR0cHM6Ly9tb2JpbGVkZXRlY3QuYXBw', 'aHR0cHM6Ly9tb2JpZGV0ZWN0LmFydA==',
  'aHR0cHM6Ly9tb2JpZGV0ZWN0LmNj', 'aHR0cHM6Ly9tb2JpZGV0ZWN0LmNsaWNr', 'aHR0cHM6Ly9tb2JpZGV0ZWN0Lmluaw==',
  'aHR0cHM6Ly9tb2JpZGV0ZWN0LmxpdmU=', 'aHR0cHM6Ly9tb2JpZGV0ZWN0LnBybw==', 'aHR0cHM6Ly9tb2JpZGV0ZWN0LnNob3A=',
  'aHR0cHM6Ly9tb2JpZGV0ZWN0LnNpdGU=', 'aHR0cHM6Ly9tb2JpZGV0ZWN0LnNwYWNl', 'aHR0cHM6Ly9tb2JpZGV0ZWN0LnN0b3Jl',
  'aHR0cHM6Ly9tb2JpZGV0ZWN0LnZpcA==', 'aHR0cHM6Ly9tb2JpZGV0ZWN0Lndpa2k=', 'aHR0cHM6Ly9tb2JpZGV0ZWN0Lnh5eg==',
  'aHR0cHM6Ly9tb2JpZGV0ZWN0cy5hcnQ=', 'aHR0cHM6Ly9tb2JpZGV0ZWN0cy5jYw==', 'aHR0cHM6Ly9tb2JpZGV0ZWN0cy5pbmZv',
  'aHR0cHM6Ly9tb2JpZGV0ZWN0cy5pbms=', 'aHR0cHM6Ly9tb2JpZGV0ZWN0cy5saXZl', 'aHR0cHM6Ly9tb2JpZGV0ZWN0cy5wcm8=',
  'aHR0cHM6Ly9tb2JpZGV0ZWN0cy5zdG9yZQ==', 'aHR0cHM6Ly9tb2JpZGV0ZWN0cy50b3A=', 'aHR0cHM6Ly9tb2JpZGV0ZWN0cy54eXo='
];
const NEW_TV_BASE_HEADERS = {
  'Cache-Control': 'no-cache, no-store, must-revalidate', Pragma: 'no-cache', Expires: '0',
  'X-Requested-With': 'NetmirrorNewTV v1.0',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:136.0) Gecko/20100101 Firefox/136.0 /OS.GatuNewTV v1.0',
  Accept: 'application/json, text/plain, */*'
};

let resolvedApiUrl = null;
function safeB64(encoded) {
  try {
    let s = encoded;
    const missing = s.length % 4;
    if (missing) s += '='.repeat(4 - missing);
    return new TextDecoder('utf-8').decode(Uint8Array.from(atob(s), c => c.charCodeAt(0)));
  } catch (e) { return null; }
}
async function resolveApiUrl() {
  if (resolvedApiUrl) return resolvedApiUrl;
  for (const encoded of NEW_TV_DOMAINS) {
    const base = safeB64(encoded);
    if (!base) continue;
    const checkUrl = base.replace(/\/+$/, '') + '/checknewtv.php';
    try {
      const r = await fetch(checkUrl, { headers: Object.assign({}, NEW_TV_BASE_HEADERS, { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }) });
      if (r.status !== 200) continue;
      const data = await r.json();
      const th = data && data.token_hash;
      if (th) {
        const decoded = safeB64(th);
        if (decoded) { resolvedApiUrl = decoded.replace(/\/+$/, ''); return resolvedApiUrl; }
      }
    } catch (e) { continue; }
  }
  return null;
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const TMDB_KEY = '439c478a771f35c05022f9feabcca01c';
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    const buildHeaders = (ott, extra) => {
      const h = Object.assign({}, NEW_TV_BASE_HEADERS, { Ott: ott });
      if (extra) Object.assign(h, extra);
      return h;
    };
    const fetchJson = async (url, headers) => {
      try {
        const r = await fetch(url, { headers: headers || NEW_TV_BASE_HEADERS });
        if (r.status !== 200) return null;
        return await r.json();
      } catch (e) { return null; }
    };
    async function episodesPage(apiBase, seasonId, page, seasonNumber, ott) {
      const data = await fetchJson(`${apiBase}/newtv/episodes.php?id=${seasonId}&page=${page}`, buildHeaders(ott));
      const eps = [];
      if (!data) return [eps, false];
      for (const ep of (data.episodes || [])) {
        if (!ep) continue;
        let epNum = ep.ep;
        if (epNum == null) {
          const s = ep.epNum;
          if (s && String(s).startsWith('E')) epNum = parseInt(String(s).slice(1), 10);
          else epNum = null;
        }
        if (epNum == null) continue;
        let sNum = seasonNumber;
        if (sNum == null) {
          const ss = ep.sNum;
          if (ss && String(ss).startsWith('S')) sNum = parseInt(String(ss).slice(1), 10);
        }
        eps.push({ id: ep.id, s: sNum, ep: epNum });
      }
      return [eps, data.nextPageShow === 1];
    }
    async function allEpisodes(postData, platform, apiBase) {
      const episodes = [];
      const seasons = postData.season || [];
      let selectedIdx = -1;
      for (let i = 0; i < seasons.length; i++) if (seasons[i] && seasons[i].selected === true) { selectedIdx = i; break; }
      let selectedSeasonId = null, selectedSeasonNumber = null;
      if (selectedIdx >= 0) { selectedSeasonId = seasons[selectedIdx].id; selectedSeasonNumber = selectedIdx + 1; }
      else { selectedSeasonId = postData.nextPageSeason; selectedSeasonNumber = null; }
      if (postData.episodes) {
        for (const ep of postData.episodes) {
          if (!ep) continue;
          let epNum = ep.ep;
          if (epNum == null) {
            const s = ep.epNum;
            if (s && String(s).startsWith('E')) epNum = parseInt(String(s).slice(1), 10);
            else continue;
          }
          let sNum = selectedSeasonNumber;
          if (sNum == null) {
            const ss = ep.sNum;
            if (ss && String(ss).startsWith('S')) sNum = parseInt(String(ss).slice(1), 10);
          }
          episodes.push({ id: ep.id, s: sNum, ep: epNum });
        }
      }
      if (postData.nextPageShow === 1 && selectedSeasonId) {
        let page = 2;
        while (true) {
          const res = await episodesPage(apiBase, selectedSeasonId, page, selectedSeasonNumber, platform.ott);
          episodes.push.apply(episodes, res[0]);
          if (!res[1]) break;
          page++;
          if (page > 200) break;
        }
      }
      for (let idx = 0; idx < seasons.length; idx++) {
        const season = seasons[idx];
        const seasonId = season && season.id;
        if (seasonId && seasonId !== selectedSeasonId) {
          let page = 1;
          while (true) {
            const res = await episodesPage(apiBase, seasonId, page, idx + 1, platform.ott);
            episodes.push.apply(episodes, res[0]);
            if (!res[1]) break;
            page++;
            if (page > 200) break;
          }
        }
      }
      return episodes;
    }
    try {
      const tr = await fetch(`https://api.themoviedb.org/3/${isTv ? 'tv' : 'movie'}/${id}?api_key=${TMDB_KEY}`, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36', Accept: 'application/json' } });
      const td = await tr.json();
      const title = isTv ? td.name : td.title;
      if (!title) return [];
      const apiBase = await resolveApiUrl();
      if (!apiBase) return [];
      for (const platformKey of ['netflix', 'primevideo', 'hotstar', 'disney']) {
        const platform = PLATFORM_MAP[platformKey];
        const ott = platform.ott;
        const searchData = await fetchJson(`${apiBase}/newtv/search.php?s=${encodeURIComponent(title)}`, buildHeaders(ott));
        const results = searchData && searchData.searchResult;
        if (!results || !results.length) continue;
        const contentId = results[0].id;
        if (!contentId) continue;
        const postData = await fetchJson(`${apiBase}/newtv/post.php?id=${contentId}`, buildHeaders(ott, { Lastep: '', Usertoken: '' }));
        if (!postData) continue;
        let targetId = contentId;
        if (isTv) {
          const eps = await allEpisodes(postData, platform, apiBase);
          const target = eps.find(e => Number(e.s) === Number(season) && Number(e.ep) === Number(episode));
          if (!target) continue;
          targetId = target.id;
        } else {
          let isSeries = postData.type === 't';
          if (!isSeries && postData.episodes) {
            if (postData.episodes.some(e => e != null)) isSeries = true;
          }
          if (isSeries) continue;
          targetId = postData.main_id || contentId;
        }
        const playerData = await fetchJson(`${apiBase}/newtv/player.php?id=${targetId}`, buildHeaders(ott, { Usertoken: '' }));
        if (!playerData || (playerData.status !== 'ok' && playerData.status !== 'otp')) continue;
        const videoLink = playerData.video_link;
        if (!videoLink) continue;
        const platformName = platformKey.charAt(0).toUpperCase() + platformKey.slice(1);
        const low = videoLink.toLowerCase();
        const type = low.includes('.m3u8') ? 'hls' : (low.includes('.mpd') ? 'dash' : ((low.includes('.mp4') || low.includes('.mkv')) ? 'mp4' : 'hls'));
        const built = stream(videoLink, `NetMirror (${platformName})`, { quality: 'Auto', type: type, headers: { Referer: playerData.referer || apiBase, 'User-Agent': UA } });
        if (built) { built.title = title; return [built]; }
      }
      return [];
    } catch (e) { return []; }
  }
};
