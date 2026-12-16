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
const QUALITY_ORDER = { '4K': 5, '1440p': 4, '1080p': 3, '720p': 2, '480p': 1, '360p': 0, '240p': -1, 'Auto': -2, 'Unknown': -3 };
function extractQuality(streamData) {
  if (!streamData) return 'Unknown';
  if (typeof streamData === 'object' && !Array.isArray(streamData)) {
    for (const field of ['quality', 'resolution', 'label', 'name']) {
      if (field in streamData && streamData[field]) {
        const val = String(streamData[field]).toLowerCase();
        if (val.includes('2160') || val.includes('4k')) return '4K';
        if (val.includes('1440') || val.includes('2k')) return '1440p';
        if (val.includes('1080') || val.includes('fhd')) return '1080p';
        if (val.includes('720') || val.includes('hd')) return '720p';
        if (val.includes('480') || val.includes('sd')) return '480p';
        if (val.includes('360')) return '360p';
        if (val.includes('240')) return '240p';
        const m = val.match(/(\d{3,4})[pP]?/);
        if (m) {
          const res = parseInt(m[1], 10);
          if (res >= 2160) return '4K';
          if (res >= 1440) return '1440p';
          if (res >= 1080) return '1080p';
          if (res >= 720) return '720p';
          if (res >= 480) return '480p';
          if (res >= 360) return '360p';
          return '240p';
        }
      }
    }
  }
  return 'Unknown';
}
function qualityFromResolution(resolution) {
  if (!resolution) return 'Auto';
  if (resolution.includes('x')) {
    const parts = resolution.split('x');
    const height = parseInt(parts[1], 10);
    if (isFinite(height)) {
      if (height >= 2160) return '4K';
      if (height >= 1440) return '1440p';
      if (height >= 1080) return '1080p';
      if (height >= 720) return '720p';
      if (height >= 480) return '480p';
      if (height >= 360) return '360p';
      return '240p';
    }
  }
  return 'Auto';
}

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const TMDB_KEY = '68e094699525b18a70bab2f86b1fa706';
    const ENC_DEC_API = 'https://enc-dec.app/api';
    const VIDLINK_API = 'https://vidlink.pro/api/b';
    const VH = { 'User-Agent': UA, Connection: 'keep-alive', Referer: 'https://vidlink.pro/', Origin: 'https://vidlink.pro', Accept: 'application/json,*/*', 'Accept-Language': 'en-US,en;q=0.9' };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    try {
      const tr = await fetch(`https://api.themoviedb.org/3/${isTv ? 'tv' : 'movie'}/${id}?api_key=${TMDB_KEY}`, { headers: { Accept: 'application/json' } });
      const td = await tr.json();
      const title = isTv ? td.name : td.title;
      if (!title) return [];
      const rel = isTv ? td.first_air_date : td.release_date;
      const year = rel ? String(rel).slice(0, 4) : null;
      const streamTitle = isTv && season != null && episode != null
        ? `${title} S${String(season).padStart(2, '0')}E${String(episode).padStart(2, '0')}`
        : (year ? `${title} (${year})` : title);
      const er = await fetch(`${ENC_DEC_API}/enc-vidlink?text=${id}`, { headers: VH });
      const ed = await er.json();
      if (!ed || !ed.result) return [];
      const enc = ed.result;
      const apiUrl = isTv ? `${VIDLINK_API}/tv/${enc}/${season}/${episode}` : `${VIDLINK_API}/movie/${enc}`;
      const vr = await fetch(apiUrl, { headers: VH });
      if (vr.status >= 400) return [];
      const data = await vr.json();
      const streams = [];
      const push = (name, url, quality, headers) => streams.push({ name: name, url: url, quality: quality, headers: headers });
      if (data.stream && data.stream.qualities) {
        for (const qKey of Object.keys(data.stream.qualities)) {
          const qd = data.stream.qualities[qKey];
          if (qd && qd.url) push(`Vidlink - ${extractQuality({ quality: qKey })}`, qd.url, extractQuality({ quality: qKey }), VH);
        }
        if (data.stream.playlist) push('__playlist__', data.stream.playlist, 'Auto', VH);
      } else if (data.stream && data.stream.playlist && !data.stream.qualities) {
        push('__playlist__', data.stream.playlist, 'Auto', VH);
      } else if (data.url) {
        const q = extractQuality(data);
        push(`Vidlink - ${q}`, data.url, q, VH);
      } else if (Array.isArray(data.streams)) {
        data.streams.forEach((s, idx) => { if (s && s.url) { const q = extractQuality(s); push(`Vidlink Stream ${idx + 1} - ${q}`, s.url, q, VH); } });
      } else if (Array.isArray(data.links)) {
        data.links.forEach((l, idx) => { if (l && l.url) { const q = extractQuality(l); push(`Vidlink Link ${idx + 1} - ${q}`, l.url, q, VH); } });
      } else {
        (function walk(obj, keyName) {
          if (Array.isArray(obj)) { for (const item of obj) walk(item, keyName); return; }
          if (!obj || typeof obj !== 'object') return;
          for (const key of Object.keys(obj)) {
            const value = obj[key];
            if (typeof value === 'string' && (value.startsWith('http') || value.includes('.m3u8'))) {
              if (['.srt', '.vtt', 'subtitle', 'caption'].some(x => value.toLowerCase().includes(x)) || ['subtitle', 'caption'].some(x => key.toLowerCase().includes(x))) continue;
              const q = extractQuality({ [key]: value });
              push(`Vidlink ${key} - ${q}`, value, q, VH);
            } else if (value && typeof value === 'object' && !['subtitle', 'caption'].some(x => key.toLowerCase().includes(x))) {
              walk(value, key);
            }
          }
        })(data, '');
      }
      if (!streams.length) return [];
      const direct = streams.filter(s => s.name !== '__playlist__');
      const playlists = streams.filter(s => s.name === '__playlist__');
      const all = direct.slice();
      for (const ps of playlists) {
        try {
          const pr = await fetch(ps.url, { headers: VH });
          const content = await pr.text();
          const lines = content.split('\n').map(l => l.trim()).filter(Boolean);
          let current = null;
          const parsed = [];
          for (const line of lines) {
            if (line.startsWith('#EXT-X-STREAM-INF:')) {
              current = { resolution: null, url: null };
              const rm = line.match(/RESOLUTION=(\d+x\d+)/);
              if (rm) current.resolution = rm[1];
            } else if (current && !line.startsWith('#')) {
              current.url = new URL(line, ps.url).toString();
              parsed.push(current);
              current = null;
            }
          }
          if (!parsed.length) {
            all.push({ name: 'Vidlink - Auto', url: ps.url, quality: 'Auto', headers: VH });
          } else {
            for (const p of parsed) {
              const q = qualityFromResolution(p.resolution);
              all.push({ name: `Vidlink - ${q}`, url: p.url, quality: q, headers: VH });
            }
          }
        } catch (e) {
          all.push({ name: 'Vidlink - Auto', url: ps.url, quality: 'Auto', headers: VH });
        }
      }
      all.sort((a, b) => (QUALITY_ORDER[b.quality] != null ? QUALITY_ORDER[b.quality] : -3) - (QUALITY_ORDER[a.quality] != null ? QUALITY_ORDER[a.quality] : -3));
      const out = [];
      for (const s of all) {
        const low = s.url.toLowerCase();
        const type = low.includes('.m3u8') ? 'hls' : (low.includes('.mpd') ? 'dash' : ((low.includes('.mp4') || low.includes('.mkv')) ? 'mp4' : 'hls'));
        const built = stream(s.url, s.name, { title: streamTitle, quality: s.quality, type: type, headers: s.headers });
        if (built) out.push(built);
      }
      return out;
    } catch (e) { return []; }
  }
};
