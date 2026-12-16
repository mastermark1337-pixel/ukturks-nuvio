const MUA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36';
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

module.exports = {
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const DOMAINS_URL = 'https://raw.githubusercontent.com/phisher98/TVVVV/refs/heads/main/domains.json';
    const TMDB_KEY = '439c478a771f35c05022f9feabcca01c';
    const FETCH_HEADERS = {
      'User-Agent': MUA,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
      'Accept-Language': 'en-US,en;q=0.9',
      'Cache-Control': 'max-age=0',
      Connection: 'keep-alive'
    };
    const id = idOf(tmdbId);
    if (!id) return [];
    const isTv = (mediaType === 'tv' || mediaType === 'series') && season != null && episode != null;
    const $ = require('cheerio');
    const abs = (u, base) => { try { return new URL(u, base).toString(); } catch (e) { return u; } };

    async function fetchText(url, headers, opts) {
      try {
        const o = Object.assign({}, opts || {});
        o.headers = headers || FETCH_HEADERS;
        const r = await fetch(url, o);
        if (r.status >= 400) return { ok: false, status: r.status, text: null };
        return { ok: true, status: r.status, text: await r.text() };
      } catch (e) { return { ok: false, status: 0, text: null, err: String(e) }; }
    }

    async function getMainUrl() {
      try {
        const r = await fetch(DOMAINS_URL, { headers: { 'User-Agent': MUA } });
        if (r.ok) {
          const data = await r.json();
          let domain = data && (data.moviesdrive || data.Moviesdrive);
          if (domain) {
            domain = String(domain);
            if (!/^http/i.test(domain)) domain = 'https://' + domain;
            return domain.replace(/\/+$/, '');
          }
        }
      } catch (e) {}
      return 'https://new3.moviesdrives.my';
    }

    async function extractMdriveLinks(url) {
      const res = await fetchText(url, FETCH_HEADERS);
      if (!res.ok) return [];
      const html = res.text;
      if (url.includes('search-recover.php')) {
        const qm = html.match(/const Q_INITIAL\s*=\s*"([^"]+)"/);
        const tm = html.match(/const FROM_AC_TOKEN\s*=\s*"([^"]+)"/);
        if (qm && tm) {
          const apiBase = url.split('?')[0];
          const apiUrl = `${apiBase}?api=${'search'}&q=${encodeURIComponent(qm[1])}&page=1&from_ac=${encodeURIComponent(tm[1])}`;
          const res2 = await fetchText(apiUrl, Object.assign({}, FETCH_HEADERS, { Accept: 'application/json' }));
          if (res2.ok) {
            try {
              const data = JSON.parse(res2.text);
              if (data && Array.isArray(data.hits) && data.hits.length) {
                return data.hits.map(h => h && h.url).filter(Boolean);
              }
            } catch (e) {}
          }
        }
      }
      const links = [];
      $('a[href]', html).each((i, el) => {
        const href = $(el).attr('href') || '';
        if (/hubcloud|gdflix|gdlink/i.test(href)) links.push(href);
      });
      return links;
    }

    async function hubcloudExtractor(url, referer) {
      try {
        let currentUrl = url.replace(/hubcloud\.ink/g, 'hubcloud.dad');
        let res = await fetchText(currentUrl, Object.assign({}, FETCH_HEADERS, { Referer: referer }));
        if (!res.ok) return [];
        let pageData = res.text;
        const hadPhp = currentUrl.includes('hubcloud.php');
        if (!hadPhp) {
          let nextHref = null;
          const dl = $('#download', pageData);
          if (dl.length && dl.attr('href')) nextHref = dl.attr('href');
          else {
            const m = pageData.match(/var url = '([^']*)'/);
            if (m) nextHref = m[1];
          }
          if (nextHref) {
            if (!/^http/i.test(nextHref)) {
              try { nextHref = new URL(nextHref, currentUrl).toString(); } catch (e) {}
            }
            currentUrl = nextHref;
            const res2 = await fetchText(currentUrl, Object.assign({}, FETCH_HEADERS, { Referer: currentUrl }));
            if (res2.ok) pageData = res2.text;
          }
        }
        let size = '';
        const sizeEl = $('#size', pageData);
        if (sizeEl.length) size = sizeEl.text().trim();
        let quality = 1080;
        const headerEl = $('div.card-header', pageData).first();
        if (headerEl.length) {
          const ht = headerEl.text().trim();
          const qm = ht.match(/(\d{3,4})[pP]/);
          if (qm) quality = parseInt(qm[1], 10);
        }
        const results = [];
        $('a.btn', pageData).each((i, el) => {
          const a = $(el);
          const link = a.attr('href');
          const text = a.text().trim().toLowerCase();
          if (!link) return;
          if (text.includes('download file') || text.includes('fsl server') || text.includes('s3 server') || text.includes('fslv2') || text.includes('mega server') || link.includes('r2.dev')) {
            let label = 'HubCloud';
            if (link.includes('r2.dev')) label = 'Direct R2';
            else if (link.includes('workers.dev')) label = 'ZipDisk Server';
            else if (text.includes('fsl server')) label = 'HubCloud - FSL';
            else if (text.includes('s3 server')) label = 'HubCloud - S3';
            else if (text.includes('fslv2')) label = 'HubCloud - FSLv2';
            else if (text.includes('mega server')) label = 'HubCloud - Mega';
            results.push({ name: label, quality: quality, url: link, size: size });
          }
        });
        return results;
      } catch (e) { return []; }
    }

    async function loadExtractor(url, referer) {
      let host = '';
      try { host = new URL(url).hostname || ''; } catch (e) {}
      if (host.includes('hubcloud')) return await hubcloudExtractor(url, referer);
      if (host.includes('gdflix') || host.includes('gdlink')) return [{ name: 'Google Drive', quality: 1080, url: url, size: null }];
      return [];
    }

    try {
      const mainUrl = await getMainUrl();
      const tr = await fetch(`https://api.themoviedb.org/3/${isTv ? 'tv' : 'movie'}/${id}?api_key=${TMDB_KEY}&append_to_response=external_ids`, { headers: { 'User-Agent': MUA } });
      if (tr.status !== 200) return [];
      const td = await tr.json();
      const imdbId = td && td.external_ids && td.external_ids.imdb_id;
      const title = (td && (td.title || td.name)) || '';
      let year = '';
      const relDate = td && (td.release_date || td.first_air_date);
      if (relDate) year = String(relDate).slice(0, 4);
      if (!imdbId) return [];

      const sr = await fetchText(`${mainUrl}/search.php?q=${imdbId}`, FETCH_HEADERS);
      if (!sr.ok) return [];
      let searchJson;
      try { searchJson = JSON.parse(sr.text); } catch (e) { return []; }
      let hits = (searchJson && searchJson.hits) || [];
      let match = null;
      for (const hit of hits) {
        const doc = hit && hit.document;
        if (!doc) continue;
        const docImdb = doc.imdb_id || doc.imdb;
        if (docImdb === imdbId) { match = doc; break; }
      }
      function yearOfDoc(doc) {
        const pt = doc.post_title || '';
        const pd = doc.post_date || '';
        const ym = pt.match(/\b(19|20)\d{2}\b/);
        if (ym) return ym[0];
        const dm = String(pd).match(/(\d{4})/);
        return dm ? dm[1] : null;
      }
      if (!match && title) {
        for (const hit of hits) {
          const doc = hit && hit.document;
          if (!doc) continue;
          const pt = doc.post_title || '';
          const dy = yearOfDoc(doc);
          if (pt.toLowerCase().includes(title.toLowerCase())) {
            if (year && dy && dy === year) { match = doc; break; }
            else if (!year) { match = doc; break; }
          }
        }
      }
      if (!match && title) {
        const sr2 = await fetchText(`${mainUrl}/search.php?q=${encodeURIComponent(title.replace(/ /g, '+'))}`, FETCH_HEADERS);
        if (sr2.ok) {
          try {
            const j2 = JSON.parse(sr2.text);
            for (const hit of ((j2 && j2.hits) || [])) {
              const doc = hit && hit.document;
              if (!doc) continue;
              const pt = doc.post_title || '';
              const docImdb = doc.imdb_id || doc.imdb;
              if (docImdb === imdbId) { match = doc; break; }
              const dy = yearOfDoc(doc);
              if (pt.toLowerCase().includes(title.toLowerCase())) {
                if (year && dy && dy === year) { match = doc; break; }
                else if (!year) { match = doc; break; }
              }
            }
          } catch (e) {}
        }
      }
      if (!match) return [];
      let permalink = match.permalink;
      if (!permalink) return [];
      if (!/^http/i.test(permalink)) permalink = abs(permalink, mainUrl + '/');
      const pr = await fetchText(permalink, FETCH_HEADERS);
      if (!pr.ok) return [];
      const pageHtml = pr.text;
      const allStreams = [];
      function pushStreams(extracted, referer) {
        for (const s of extracted) {
          const finalUrl = s.url;
          if (!finalUrl) continue;
          const quality = s.quality ? `${s.quality}p` : 'Auto';
          const headers = { 'User-Agent': MUA, Referer: referer };
          const built = stream(finalUrl, s.name || 'MoviesDrive', { quality: quality, headers: headers });
          if (built) { if (s.size) built.size = s.size; allStreams.push(built); }
        }
      }
      if (!isTv) {
        const dlSet = new Set();
        $('h5', pageHtml).each((i, el) => {
          const a = $(el).find('a').first();
          const href = a.attr('href');
          if (href) dlSet.add(href);
        });
        for (const rawD of dlSet) {
          let dlink = rawD;
          if (!/^http/i.test(dlink)) dlink = abs(dlink, mainUrl + '/');
          const serverLinks = await extractMdriveLinks(dlink);
          for (const serverUrl of serverLinks) {
            const ex = await loadExtractor(serverUrl, permalink);
            pushStreams(ex, permalink);
          }
        }
      } else {
        const stag = new RegExp(`Season ${season}`, 'i');
        let sepPattern = new RegExp(`Ep${String(episode).padStart(2, '0')}|Ep${episode}`, 'i');
        const seasonH5s = [];
        $('h5', pageHtml).each((i, el) => {
          const text = $(el).text().trim();
          if (stag.test(text)) seasonH5s.push(el);
        });
        for (const h5 of seasonH5s) {
          const nextSib = $(h5).next();
          if (!nextSib.length) continue;
          const a = nextSib.find('a').first();
          const epHref = a.attr('href');
          if (!epHref) continue;
          let epPageUrl = epHref;
          if (!/^http/i.test(epPageUrl)) epPageUrl = abs(epPageUrl, mainUrl + '/');
          const er = await fetchText(epPageUrl, FETCH_HEADERS);
          if (!er.ok) continue;
          const epHtml = er.text;
          const epH5s = [];
          $('h5', epHtml).each((i, el) => { epH5s.push(el); });
          for (const h5ep of epH5s) {
            const textEp = $(h5ep).text().trim();
            if (!sepPattern.test(textEp)) continue;
            const s2 = $(h5ep).next();
            if (!s2.length) continue;
            const a1 = s2.find('a').first();
            const s3 = s2.next();
            const a2 = s3.length ? s3.find('a').first() : null;
            const epLinks = new Set();
            if (a1.length && a1.attr('href')) epLinks.add(a1.attr('href'));
            if (a2 && a2.length && a2.attr('href')) epLinks.add(a2.attr('href'));
            for (const rawEp of epLinks) {
              let epLink = rawEp;
              if (!/^http/i.test(epLink)) epLink = abs(epLink, mainUrl + '/');
              const serverLinks = await extractMdriveLinks(epLink);
              for (const serverUrl of serverLinks) {
                const ex = await loadExtractor(serverUrl, epPageUrl);
                pushStreams(ex, epPageUrl);
              }
            }
          }
        }
      }
      return allStreams;
    } catch (e) { return []; }
  }
};
