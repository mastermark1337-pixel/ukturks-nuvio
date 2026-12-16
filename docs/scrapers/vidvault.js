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
const dig = (v, p, d) => { for (const k of p) { if (v == null) return d; v = v[k]; } return v === undefined ? d : v; };
function qualityRank(v) {
  const t = String(v || '').toLowerCase();
  if (t.includes('4k') || t.includes('2160')) return 2160;
  const m = t.match(/\d+/);
  return m ? parseInt(m[0], 10) : 0;
}
const sleep = ms => new Promise(res => { try { if (typeof setTimeout === 'function') setTimeout(res, ms); else res(); } catch (e) { res(); } });

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const BASE = 'https://vidvault.to';
    const HEADERS = { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9', Referer: BASE + '/' };
    const PLAYBACK = { 'User-Agent': UA, Referer: BASE + '/' };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    const pathOf = (kind, quality) => isTv ? `${BASE}/${kind}/tv/${id}/${season}/${episode}/${quality}` : `${BASE}/${kind}/movie/${id}/${quality}`;
    async function download(quality) {
      try {
        const r = await fetch(pathOf('download-link', quality), { headers: Object.assign({}, HEADERS, { Accept: 'application/json' }) });
        if (r.status >= 300) return null;
        const url = dig(await r.json(), ['url']);
        if (!url) return null;
        let clean = String(url).split('?')[0].split('#')[0];
        if (!clean.endsWith('.mkv') && !clean.endsWith('.mp4')) clean += '.mkv';
        return clean;
      } catch (e) { return null; }
    }
    async function poll(jobId) {
      const started = Date.now();
      while (Date.now() - started < 12000) {
        try {
          const r = await fetch(`${BASE}/job/${jobId}?t=${Date.now()}`, { headers: HEADERS });
          if (r.status < 300) {
            const status = dig(await r.json(), ['status']);
            if (status === 'done') return true;
            if (status === 'error') return false;
          }
        } catch (e) {}
        await sleep(600);
      }
      return false;
    }
    async function prepare(quality) {
      const url = await download(quality);
      if (url) return url;
      try {
        const r = await fetch(pathOf('start-conversion', quality), { method: 'POST', headers: HEADERS });
        if (r.status < 300) {
          const job = dig(await r.json(), ['jobId']);
          if (job === 'existing') return await download(quality);
          if (job && await poll(String(job))) return await download(quality);
        }
      } catch (e) {}
      return null;
    }
    try {
      const pageUrl = isTv ? `${BASE}/tv/${id}/${season}/${episode}` : `${BASE}/movie/${id}`;
      const pr = await fetch(pageUrl, { headers: HEADERS });
      if (pr.status >= 300) return [];
      const page = await pr.text();
      const out = [];
      const seen = new Set();
      const divRe = /<div[^>]*class=["'][^"']*quality-item[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi;
      let m;
      while ((m = divRe.exec(page)) !== null) {
        const block = m[1];
        const jump = block.match(/window\.location\.href\s*=\s*['"]([^'"]+)['"]/i);
        if (!jump) continue;
        const url = jump[1].trim();
        if (seen.has(url)) continue;
        seen.add(url);
        const qm = block.match(/Download\s*([0-9a-zA-Z]+)/i);
        const quality = qm ? qm[1].trim() : 'Auto';
        const sm = block.match(/<small>\(([^)]+)\)<\/small>/i);
        const size = sm ? sm[1].trim() : '';
        const label = `VidVault - ${quality.toUpperCase()}` + (size ? ` (${size})` : '');
        const built = stream(url, label, { quality: quality, type: 'mkv', headers: PLAYBACK });
        if (built) out.push(built);
      }
      if (out.length) { out.sort((a, b) => qualityRank(b.quality) - qualityRank(a.quality)); return out; }
      let qualities = [];
      const qre = /id=["']item-([0-9a-zA-Z]+)["']/gi;
      while ((m = qre.exec(page)) !== null) qualities.push(m[1]);
      if (!qualities.length) qualities = ['1080p', '720p', '360p'];
      const prepared = [];
      for (let i = 0; i < qualities.length; i += 3) {
        const batch = qualities.slice(i, i + 3);
        const res = await Promise.allSettled(batch.map(q => prepare(q)));
        for (let j = 0; j < batch.length; j++) prepared.push([batch[j], res[j].status === 'fulfilled' ? res[j].value : null]);
      }
      for (const row of prepared) {
        const quality = row[0], url = row[1];
        if (!url || seen.has(url)) continue;
        seen.add(url);
        const built = stream(url, `VidVault - ${quality.toUpperCase()}`, { quality: quality, type: 'mkv', headers: PLAYBACK });
        if (built) out.push(built);
      }
      out.sort((a, b) => qualityRank(b.quality) - qualityRank(a.quality));
      return out;
    } catch (e) { return []; }
  }
};
