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

const TMDB_KEY = '439c478a771f35c05022f9feabcca01c';
const DEFAULT_API_BASE = 'https://id-mapping-api-showbox-proxy.hf.space/api/media';
const WORKING_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  Accept: 'application/json',
  'Accept-Language': 'en-US,en;q=0.9',
  'Content-Type': 'application/json'
};
const DES_KEY = '123d6cedf626dy54233aa1w6';
const DES_IV = 'wEiphTn!';

function getQualityFromName(qualityStr) {
  if (!qualityStr) return 'Unknown';
  const upper = String(qualityStr).toUpperCase();
  if (upper === 'ORG' || upper === 'ORIGINAL') return 'Original';
  if (upper === '4K' || upper === '2160P') return '4K';
  if (upper === '1440P' || upper === '2K') return '1440p';
  if (upper === '1080P' || upper === 'FHD') return '1080p';
  if (upper === '720P' || upper === 'HD') return '720p';
  if (upper === '480P' || upper === 'SD') return '480p';
  if (upper === '360P') return '360p';
  if (upper === '240P') return '240p';
  const m = String(qualityStr).match(/(\d{3,4})[pP]?/);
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
  return 'Unknown';
}
function formatFileSize(sizeStr) {
  if (!sizeStr) return 'Unknown';
  if (typeof sizeStr === 'string' && (sizeStr.includes('GB') || sizeStr.includes('MB') || sizeStr.includes('KB'))) return sizeStr;
  if (typeof sizeStr === 'number') {
    const gb = sizeStr / (1024 * 1024 * 1024);
    if (gb >= 1) return gb.toFixed(2) + ' GB';
    const mb = sizeStr / (1024 * 1024);
    return mb.toFixed(2) + ' MB';
  }
  return String(sizeStr);
}
function b64decodeBytes(s) {
  let t = String(s || '').replace(/\s+/g, '');
  const missing = t.length % 4;
  if (missing) t += '='.repeat(4 - missing);
  const bin = atob(t);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function getUiToken(rawToken) {
  if (!rawToken) return '';
  const token = String(rawToken);
  if ((token.match(/\./g) || []).length === 2) {
    const parts = token.split('.');
    if (parts.length === 3) {
      try {
        let payload = parts[1];
        const missing = payload.length % 4;
        if (missing) payload += '='.repeat(4 - missing);
        const decoded = new TextDecoder('utf-8').decode(b64decodeBytes(payload));
        const parsed = JSON.parse(decoded);
        if (parsed && parsed.data && parsed.data.uid) return token;
      } catch (e) {}
    }
  }
  if (token.startsWith('eyJ') && !token.includes('.')) {
    try {
      const bytes = b64decodeBytes(token);
      const decodedStr = new TextDecoder('utf-8').decode(bytes);
      const parsed = JSON.parse(decodedStr);
      if (parsed && parsed.encrypt_data) {
        const CryptoJS = require('crypto-js');
        const key = CryptoJS.enc.Utf8.parse(DES_KEY);
        const iv = CryptoJS.enc.Utf8.parse(DES_IV);
        const encBytes = b64decodeBytes(parsed.encrypt_data);
        const words = [];
        for (let i = 0; i < encBytes.length; i += 4) words.push(((encBytes[i] << 24) | ((encBytes[i + 1] || 0) << 16) | ((encBytes[i + 2] || 0) << 8) | (encBytes[i + 3] || 0)) >>> 0);
        const ctWA = CryptoJS.lib.WordArray.create(words, encBytes.length);
        let decrypted = '';
        try {
          const dec = CryptoJS.TripleDES.decrypt({ ciphertext: ctWA.clone() }, key, { iv: iv.clone(), mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7 });
          decrypted = dec.toString(CryptoJS.enc.Utf8);
        } catch (e) {
          const dec = CryptoJS.TripleDES.decrypt({ ciphertext: ctWA.clone() }, key, { iv: iv.clone(), mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.NoPadding });
          decrypted = dec.toString(CryptoJS.enc.Utf8);
        }
        if (decrypted) {
          const dj = JSON.parse(decrypted);
          if (dj && dj.uid) return String(dj.uid);
        }
      }
    } catch (e) {}
  }
  return token;
}

function processShowboxResponse(data, mediaInfo, isTv, seasonNum, episodeNum) {
  const streams = [];
  if (!data) return streams;
  if (data.success === false) return streams;
  let versions = null;
  if ('versions' in data && Array.isArray(data.versions)) versions = data.versions;
  else if (data.data && typeof data.data === 'object' && !Array.isArray(data.data) && 'versions' in data.data) versions = data.data.versions;
  else if (data.result && typeof data.result === 'object' && !Array.isArray(data.result) && 'versions' in data.result) versions = data.result.versions;
  if (!versions) return streams;
  let streamTitle;
  if (isTv && seasonNum != null && episodeNum != null) {
    streamTitle = `${mediaInfo.title} S${String(seasonNum).padStart(2, '0')}E${String(episodeNum).padStart(2, '0')}`;
    if (mediaInfo.year) streamTitle += ` (${mediaInfo.year})`;
  } else {
    streamTitle = mediaInfo.title || 'Unknown Title';
    if (mediaInfo.year) streamTitle += ` (${mediaInfo.year})`;
  }
  versions.forEach((version, idx) => {
    if (!version) return;
    const vidx = idx + 1;
    const versionSize = version.size != null ? version.size : 'Unknown';
    const links = version.links || [];
    for (const link of links) {
      if (!link) continue;
      const url = link.url;
      if (!url) continue;
      const quality = getQualityFromName(link.quality || 'Unknown');
      const size = link.size || versionSize;
      let streamName = 'ShowBox';
      if (versions.length > 1) streamName += ` V${vidx}`;
      streamName += ` ${quality}`;
      streams.push({ name: streamName, title: streamTitle, url: url, quality: quality, size: formatFileSize(size) });
    }
  });
  return streams;
}

async function extractFebboxShare(showboxId, isTv, seasonNum, episodeNum, uiToken) {
  const streams = [];
  const $ = require('cheerio');
  try {
    const boxType = isTv ? 2 : 1;
    const shareUrl = `https://www.febbox.com/mbp/to_share_page?box_type=${boxType}&mid=${showboxId}&json=1`;
    const sr = await fetch(shareUrl, { headers: WORKING_HEADERS });
    if (sr.status !== 200) return streams;
    let shareData;
    try { shareData = await sr.json(); } catch (e) { return streams; }
    if (shareData.code !== 1 || !shareData.data) return streams;
    const shareLink = shareData.data.share_link || shareData.data.shareLink;
    if (!shareLink) return streams;
    const shareKey = String(shareLink).split('/').pop();
    const uiRaw = uiToken.startsWith('ui=') ? uiToken : `ui=${uiToken}`;
    const headers = Object.assign({}, WORKING_HEADERS, { 'Accept-Language': 'en', Cookie: uiRaw });
    const listUrl = `https://www.febbox.com/file/file_share_list?share_key=${shareKey}`;
    const lr = await fetch(listUrl, { headers: headers });
    if (lr.status !== 200) return streams;
    let listData;
    try { listData = await lr.json(); } catch (e) { return streams; }
    if (listData.code !== 1 || !listData.data || !listData.data.file_list) return streams;
    const fileList = listData.data.file_list;
    let targetFiles = [];
    if (!isTv) {
      targetFiles = fileList;
    } else {
      const seasonName = `season ${seasonNum}`;
      let seasonFolder = null;
      for (const f of fileList) {
        if (f && f.file_name && String(f.file_name).toLowerCase() === seasonName) { seasonFolder = f; break; }
      }
      if (!seasonFolder) return streams;
      const seasonListUrl = `https://www.febbox.com/file/file_share_list?share_key=${shareKey}&parent_id=${seasonFolder.fid}&page=1`;
      const sres = await fetch(seasonListUrl, { headers: headers });
      if (sres.status !== 200) return streams;
      let seasonData;
      try { seasonData = await sres.json(); } catch (e) { return streams; }
      if (seasonData.code !== 1 || !seasonData.data || !seasonData.data.file_list) return streams;
      const episodeFiles = seasonData.data.file_list;
      const sSlug = String(seasonNum).padStart(2, '0');
      const eSlug = String(episodeNum).padStart(2, '0');
      targetFiles = episodeFiles.filter(f => {
        if (!f || !f.file_name) return false;
        const low = String(f.file_name).toLowerCase();
        return low.indexOf(`s${sSlug}e${eSlug}`) !== -1 || low.indexOf(`s${seasonNum}e${episodeNum}`) !== -1;
      });
    }
    if (!targetFiles.length) return streams;
    const videoHeaders = {
      Accept: '*/*',
      'Accept-Language': 'en-US,en;q=0.8',
      Connection: 'keep-alive',
      Range: 'bytes=0-',
      Referer: 'https://www.febbox.com/',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      Cookie: uiRaw
    };
    for (const fileItem of targetFiles) {
      if (!fileItem || !fileItem.fid) continue;
      const fid = fileItem.fid;
      const qualityUrl = `https://www.febbox.com/console/video_quality_list?fid=${fid}&share_key=${shareKey}`;
      let qr;
      try { qr = await fetch(qualityUrl, { headers: videoHeaders }); if (qr.status !== 200) continue; } catch (e) { continue; }
      let qualityJson;
      try { qualityJson = await qr.json(); } catch (e) { continue; }
      if (!qualityJson || qualityJson.code !== 1) continue;
      const htmlContent = qualityJson.html || '';
      if (!htmlContent) continue;
      const $$ = $;
      const root = $$(htmlContent);
      root('div.file_quality').each((i, el) => {
        const div = $$(el);
        const streamUrl = div.attr('data-url');
        const qualityLabel = div.attr('data-quality');
        const sizeSpan = div.find('span.size').first();
        const sizeText = sizeSpan.length ? sizeSpan.text().trim() : (fileItem.file_size != null ? fileItem.file_size : 'Unknown');
        if (!streamUrl) return;
        const quality = getQualityFromName(qualityLabel);
        streams.push({
          name: `ShowBox FebBox [${quality}]`,
          title: fileItem.file_name || 'Unknown',
          url: streamUrl,
          quality: quality,
          size: sizeText,
          headers: {
            Accept: '*/*',
            'Accept-Language': 'en-US,en;q=0.8',
            Connection: 'keep-alive',
            Range: 'bytes=0-',
            Referer: 'https://www.febbox.com/',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
          }
        });
      });
    }
  } catch (e) {}
  return streams;
}

module.exports = {
  onSettings: [
    { type: 'header', label: 'ShowBox / FebBox' },
    { type: 'text', key: 'uiCookie', label: 'FebBox ui cookie', defaultValue: '' },
    { type: 'text', key: 'ossGroup', label: 'OSS group (optional)', defaultValue: '' },
    { type: 'text', key: 'apiBase', label: 'Proxy API base (optional)', defaultValue: DEFAULT_API_BASE },
    { type: 'info', label: 'Provide the FebBox ui cookie/token (ui=... or JWT) to resolve ShowBox streams.' }
  ],
  getStreams: async function (tmdbId, mediaType, season, episode) {
    const settings = (typeof SCRAPER_SETTINGS === 'object' && SCRAPER_SETTINGS) || {};
    const uiCookie = settings.uiCookie || settings['uiCookie'] || '';
    const ossGroup = settings.ossGroup || '';
    const apiBase = settings.apiBase || DEFAULT_API_BASE;
    if (!uiCookie) return [];
    const raw = idOf(tmdbId);
    if (!raw) return [];
    let isTv = mediaType === 'tv' || mediaType === 'series';
    try {
      let tmdbIdStr = raw;
      if (/^https?:/i.test(String(tmdbId))) {
        const se = String(tmdbId).match(/\/tv\/\d+\/(\d+)\/(\d+)/);
        if (String(tmdbId).includes('/tv/')) {
          isTv = true;
          if (se) { season = parseInt(se[1], 10); episode = parseInt(se[2], 10); }
        }
      }
      const uiToken = getUiToken(uiCookie);
      if (!uiToken) return [];
      let mediaInfo;
      try {
        const tr = await fetch(`https://api.themoviedb.org/3/${isTv ? 'tv' : 'movie'}/${tmdbIdStr}?api_key=${TMDB_KEY}`, { headers: { Accept: 'application/json' } });
        if (tr.status === 200) {
          const td = await tr.json();
          const title = isTv ? td.name : td.title;
          const rel = isTv ? td.first_air_date : td.release_date;
          const year = rel ? parseInt(String(rel).split('-')[0], 10) : null;
          mediaInfo = { title: title, year: year };
        } else {
          mediaInfo = { title: `TMDB ID ${tmdbIdStr}`, year: null };
        }
      } catch (e) { mediaInfo = { title: `TMDB ID ${tmdbIdStr}`, year: null }; }
      const allStreams = [];
      let showboxId = null;
      try {
        let proxyUrl;
        if (isTv && season != null && episode != null) {
          if (ossGroup) proxyUrl = `${apiBase}/tv/${tmdbIdStr}/oss=${ossGroup}/${season}/${episode}?cookie=${encodeURIComponent(uiToken)}`;
          else proxyUrl = `${apiBase}/tv/${tmdbIdStr}/${season}/${episode}?cookie=${encodeURIComponent(uiToken)}`;
        } else {
          proxyUrl = `${apiBase}/movie/${tmdbIdStr}?cookie=${encodeURIComponent(uiToken)}`;
        }
        const r = await fetch(proxyUrl, { headers: WORKING_HEADERS });
        if (r.status === 200) {
          let data;
          try { data = await r.json(); } catch (e) { data = null; }
          if (data) {
            const streams = processShowboxResponse(data, mediaInfo, isTv, season, episode);
            if (streams.length) allStreams.push.apply(allStreams, streams);
            showboxId = data.id || data.mid;
            if (!showboxId && data.data) showboxId = data.data.id || data.data.mid;
          }
        }
      } catch (e) {}
      if (showboxId) {
        const feb = await extractFebboxShare(showboxId, isTv, season, episode, uiToken);
        if (feb.length) allStreams.push.apply(allStreams, feb);
      }
      if (!allStreams.length) return [];
      const qualityOrder = { Original: 6, '4K': 5, '1440p': 4, '1080p': 3, '720p': 2, '480p': 1, '360p': 0, '240p': -1, Unknown: -2 };
      allStreams.sort((a, b) => {
        const qa = qualityOrder[a.quality] != null ? qualityOrder[a.quality] : -2;
        const qb = qualityOrder[b.quality] != null ? qualityOrder[b.quality] : -2;
        return qb - qa;
      });
      const out = [];
      const seen = new Set();
      for (const s of allStreams) {
        let url = s.url;
        if (!url || seen.has(url)) continue;
        seen.add(url);
        let st;
        if (url.toLowerCase().includes('.m3u8')) st = 'hls';
        else if (url.toLowerCase().includes('.mpd')) st = 'dash';
        else if (url.toLowerCase().includes('.mp4') || url.toLowerCase().includes('.mkv')) st = 'mp4';
        else st = 'hls';
        let headers = s.headers || {};
        if (!headers || !Object.keys(headers).length) headers = { 'User-Agent': WORKING_HEADERS['User-Agent'], Accept: '*/*', Referer: 'https://www.febbox.com/' };
        const built = stream(url, s.name || 'ShowBox', { title: s.title || '', quality: s.quality, type: st, headers: headers });
        if (built) { if (s.size && s.size !== 'Unknown') built.size = String(s.size); out.push(built); }
      }
      return out;
    } catch (e) { return []; }
  }
};
