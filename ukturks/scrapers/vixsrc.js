// VixSrc (vixsrc.to) - token-signed HLS master, Referer-gated.
module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const BASE = 'https://vixsrc.to';
    const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36';
    const isTv = mediaType === 'tv' || mediaType === 'series';
    const id = String(tmdbId || '').replace(/^tt/, '').replace(/\D.*$/, '');
    const out = [];
    if (!id) return out;

    try {
      const apiUrl = isTv
        ? `${BASE}/api/tv/${id}/${season || 1}/${episode || 1}`
        : `${BASE}/api/movie/${id}`;
      const headers = { 'User-Agent': UA, 'Accept': 'application/json, text/javascript, */*; q=0.01', 'Accept-Language': 'en-US,en;q=0.9', 'Referer': BASE + '/' };

      const apiRes = await fetch(apiUrl, { headers });
      if (!apiRes.ok) return out;
      const api = await apiRes.json();
      const src = api && api.src;
      if (!src) return out;

      const embedUrl = /^https?:\/\//.test(src) ? src : new URL(src, BASE).toString();
      const embedRes = await fetch(embedUrl, { headers: Object.assign({}, headers, { Accept: 'text/html,application/xhtml+xml,*/*' }) });
      if (!embedRes.ok) return out;
      const html = await embedRes.text();

      const token = (html.match(/token["']\s*:\s*["']([^"']+)/) || [])[1];
      const expires = (html.match(/expires["']\s*:\s*["']([^"']+)/) || [])[1];
      const playlist = (html.match(/url\s*:\s*["']([^"']+)/) || [])[1];
      if (!token || !expires || !playlist) return out;
      if (parseInt(expires, 10) * 1000 - 60000 < Date.now()) return out;

      const masterUrl = `${playlist}${playlist.indexOf('?') >= 0 ? '&' : '?'}cf=1&token=${encodeURIComponent(token)}&expires=${encodeURIComponent(expires)}`;
      const playHeaders = { 'User-Agent': UA, 'Referer': apiUrl };
      const playRes = await fetch(masterUrl, { headers: playHeaders });
      if (!playRes.ok) return out;
      const master = await playRes.text();

      let bestRes = 0;
      let bestUrl = null;
      const lines = master.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].indexOf('#EXT-X-STREAM-INF:') !== 0) continue;
        const m = lines[i].match(/RESOLUTION=\d+x(\d+)/);
        const next = (lines[i + 1] || '').trim();
        if (!m || !next || next.charAt(0) === '#') continue;
        const h = parseInt(m[1], 10);
        if (h > bestRes) { bestRes = h; bestUrl = next; }
      }
      if (!bestUrl && master.indexOf('#EXT-X-STREAM-INF') < 0) bestUrl = masterUrl;
      if (!bestUrl) return out;
      if (!/^https?:\/\//.test(bestUrl)) bestUrl = new URL(bestUrl, masterUrl).toString();

      const hasSeparateAudio = /#EXT-X-MEDIA:[^\n]*TYPE=AUDIO[^\n]*URI=/.test(master);
      out.push({
        title: '',
        name: 'VixSrc' + (bestRes ? ' - ' + bestRes + 'p' : ''),
        url: hasSeparateAudio ? masterUrl : bestUrl,
        quality: bestRes ? bestRes + 'p' : 'Auto',
        type: 'hls',
        headers: playHeaders,
        subtitles: []
      });
    } catch (e) {}
    return out;
  }
};
