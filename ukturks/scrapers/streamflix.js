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
function similarity(str1, str2) {
  const w1 = String(str1).toLowerCase().split(/\s+/).filter(Boolean);
  const w2 = String(str2).toLowerCase().split(/\s+/).filter(Boolean);
  if (!w1.length || !w2.length) return 0.0;
  let matches = 0;
  for (const a of w1) {
    if (a.length > 2) {
      for (const b of w2) { if (b.includes(a) || a.includes(b)) { matches++; break; } }
    }
  }
  return matches / Math.max(w1.length, w2.length);
}

function wsEpisodes(movieKey, totalSeasons) {
  return new Promise(resolve => {
    if (typeof WebSocket === 'undefined') { resolve({}); return; }
    let ws;
    try { ws = new WebSocket('wss://chilflix-410be-default-rtdb.asia-southeast1.firebasedatabase.app/.ws?ns=chilflix-410be-default-rtdb&v=5'); } catch (e) { resolve({}); return; }
    const seasonsData = {};
    let currentSeason = 1, completed = 0;
    let done = false;
    const finish = () => { if (done) return; done = true; try { ws.close(); } catch (e) {} resolve(seasonsData); };
    const timer = typeof setTimeout === 'function' ? setTimeout(finish, 15000) : null;
    function sendSeason(s) {
      const payload = { t: 'd', d: { a: 'q', r: s, b: { p: `Data/${movieKey}/seasons/${s}/episodes`, h: '' } } };
      try { ws.send(JSON.stringify(payload)); } catch (e) {}
    }
    ws.onopen = () => sendSeason(1);
    ws.onmessage = ev => {
      let raw = ev && ev.data != null ? String(ev.data) : '';
      if (!raw) return;
      if (/^\d+$/.test(raw.trim())) return;
      let data;
      try { data = JSON.parse(raw); } catch (e) { return; }
      if (!data || data.t !== 'd') return;
      const dd = data.d || {}, bd = dd.b || {};
      if (dd.r === currentSeason && bd.s === 'ok') {
        completed++;
        if (completed < totalSeasons) { currentSeason++; sendSeason(currentSeason); }
        else { if (timer && typeof clearTimeout === 'function') clearTimeout(timer); finish(); }
        return;
      }
      if (bd.d && typeof bd.d === 'object') {
        const seasonEpisodes = seasonsData[currentSeason] || {};
        for (const epKey of Object.keys(bd.d)) {
          const ep = bd.d[epKey];
          if (ep && typeof ep === 'object') seasonEpisodes[parseInt(epKey, 10)] = { key: ep.key, link: ep.link, name: ep.name, runtime: ep.runtime };
        }
        seasonsData[currentSeason] = seasonEpisodes;
      }
    };
    ws.onerror = () => { if (timer && typeof clearTimeout === 'function') clearTimeout(timer); finish(); };
    ws.onclose = () => { if (!done) { done = true; resolve(seasonsData); } };
  });
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const TMDB_KEY = '439c478a771f35c05022f9feabcca01c';
    const API_BASE = 'https://api.streamflix.app';
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series');
    const SUA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36';
    const SHEADERS = { 'User-Agent': SUA, Accept: 'application/json, text/plain, */*', 'Accept-Language': 'en-US,en;q=0.5' };
    try {
      const tr = await fetch(`https://api.themoviedb.org/3/${isTv ? 'tv' : 'movie'}/${id}?api_key=${TMDB_KEY}`, { headers: { Accept: 'application/json' } });
      const td = await tr.json();
      const title = isTv ? td.name : td.title;
      if (!title) return [];
      const dr = await fetch(`${API_BASE}/data.json`, { headers: SHEADERS });
      const data = await dr.json();
      if (!data || !Array.isArray(data.data)) return [];
      const titleWords = title.toLowerCase().split(/\s+/);
      const results = [];
      for (const item of data.data) {
        const itemTitle = item && item.moviename;
        if (!itemTitle) continue;
        const low = itemTitle.toLowerCase();
        if (titleWords.every(w => low.includes(w))) results.push(item);
      }
      if (!results.length) return [];
      let selected = null, bestScore = 0.0;
      for (const item of results) {
        const sc = similarity(title.toLowerCase(), item.moviename || '');
        if (sc > bestScore) { bestScore = sc; selected = item; }
      }
      if (!selected) return [];
      const cr = await fetch(`${API_BASE}/config/config-streamflixapp.json`, { headers: SHEADERS });
      const config = await cr.json();
      const streams = [];
      const baseHeaders = { Referer: API_BASE, 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' };
      const join = (base, link) => base.replace(/\/+$/, '') + '/' + String(link).replace(/^\/+/, '');
      if (!isTv) {
        const movielink = selected.movielink;
        if (!movielink) return [];
        for (const u of (config.premium || [])) {
          streams.push({ url: join(u, movielink), quality: '1080p', title: `${selected.moviename || 'Movie'} - Premium`, headers: baseHeaders });
        }
        for (const u of (config.movies || [])) {
          streams.push({ url: join(u, movielink), quality: '720p', title: `${selected.moviename || 'Movie'} - Standard`, headers: baseHeaders });
        }
      } else {
        if (season == null || episode == null) return [];
        const movieKey = selected.moviekey;
        if (!movieKey) return [];
        const duration = selected.movieduration || '';
        const sm = String(duration).match(/(\d+)\s+Season/);
        const totalSeasons = sm ? parseInt(sm[1], 10) : 1;
        const epData = await wsEpisodes(movieKey, totalSeasons);
        const seasonEpisodes = epData[season];
        const ep = seasonEpisodes ? seasonEpisodes[episode] : null;
        const epName = `${selected.moviename || 'TV Show'} S${String(season).padStart(2, '0')}E${String(episode).padStart(2, '0')}`;
        if (ep && ep.link) {
          for (const u of (config.premium || [])) {
            streams.push({ url: join(u, ep.link), quality: '1080p', title: `${epName} - ${ep.name || 'Episode'}`, headers: baseHeaders });
          }
        }
        if (!streams.length) {
          for (const u of (config.premium || [])) {
            streams.push({ url: `${u.replace(/\/+$/, '')}/tv/${movieKey}/s${season}/episode${episode}.mkv`, quality: '720p', title: epName, headers: baseHeaders });
          }
        }
      }
      const out = [];
      for (const s of streams) {
        const low = s.url.toLowerCase();
        const type = low.includes('.m3u8') ? 'hls' : (low.includes('.mpd') ? 'dash' : ((low.includes('.mp4') || low.includes('.mkv')) ? 'mp4' : 'mp4'));
        const built = stream(s.url, isTv && streams.length && streams[0].title.indexOf('S') > 0 && s.title.indexOf('Fallback') >= 0 ? 'StreamFlix (Fallback)' : 'StreamFlix', { quality: s.quality, type: type, headers: s.headers });
        if (built) { built.title = s.title; out.push(built); }
      }
      return out;
    } catch (e) { return []; }
  }
};
