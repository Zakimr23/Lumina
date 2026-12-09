// Vercel Serverless Function: Direct Multi-Platform Media Extractor & Proxy Download ke folder Downloads HP
const COBALT_INSTANCES = [
  'https://api.cobalt.tools',
  'https://cobalt-api.kwiatekmiki.com',
  'https://cobalt.api.timelessnesses.me',
  'https://co.wuk.sh'
];

const PIPED_INSTANCES = [
  'https://pipedapi.kavin.rocks',
  'https://pipedapi.adminforge.de',
  'https://api.piped.yt'
];

function sanitizeFilename(name, ext) {
  const clean = String(name || 'lumina-media')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100) || 'lumina-media';
  const cleanExt = String(ext || 'mp4').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'mp4';
  if (clean.toLowerCase().endsWith('.' + cleanExt)) return clean;
  return `${clean}.${cleanExt}`;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.query.proxy === '1') {
    const targetUrl = String(req.query.url || '').trim();
    const filename = sanitizeFilename(req.query.filename || 'lumina-download', req.query.ext || 'mp4');
    if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
      return res.status(400).json({ error: 'URL proxy tidak valid' });
    }
    try {
      const upstream = await fetch(targetUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/127.0.0.0 Safari/537.36',
          'Referer': new URL(targetUrl).origin + '/'
        },
        signal: AbortSignal.timeout(15000)
      });
      if (!upstream.ok) {
        return res.redirect(302, targetUrl);
      }
      const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"; filename*=UTF-8''${encodeURIComponent(filename)}`);
      const arrayBuf = await upstream.arrayBuffer();
      return res.status(200).send(Buffer.from(arrayBuf));
    } catch {
      return res.redirect(302, targetUrl);
    }
  }

  const url = String(req.query.url || req.body?.url || '').trim();
  const format = String(req.query.format || req.body?.format || 'video').toLowerCase();
  if (!url) return res.status(400).json({ error: 'URL wajib diisi' });

  let title = '';
  let thumbnail = '';
  let author = '';

  try {
    let oembedUrl = `https://noembed.com/embed?url=${encodeURIComponent(url)}`;
    if (/tiktok\.com/i.test(url)) oembedUrl = `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`;
    else if (/spotify\.com/i.test(url)) oembedUrl = `https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`;
    const oeRes = await fetch(oembedUrl, { signal: AbortSignal.timeout(4500) });
    if (oeRes.ok) {
      const oe = await oeRes.json();
      if (oe.title) title = oe.title;
      if (oe.author_name) author = oe.author_name;
      if (oe.thumbnail_url) thumbnail = oe.thumbnail_url;
    }
  } catch {}

  if (/tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com/i.test(url)) {
    try {
      const twRes = await fetch(`https://www.tikwm.com/api/?url=${encodeURIComponent(url)}&hd=1`, {
        signal: AbortSignal.timeout(7000)
      });
      if (twRes.ok) {
        const tw = await twRes.json();
        if (tw.code === 0 && tw.data) {
          const d = tw.data;
          const mediaUrl = format === 'audio' ? (d.music || d.music_info?.play) : (d.hdplay || d.play);
          const ext = format === 'audio' ? 'mp3' : 'mp4';
          if (mediaUrl) {
            return res.status(200).json({
              success: true,
              platform: 'tiktok',
              title: d.title || title || 'Video TikTok',
              author: d.author?.nickname || author || 'TikTok',
              thumbnail: d.cover || thumbnail || '',
              downloadUrl: mediaUrl,
              audioUrl: d.music || '',
              videoUrl: d.hdplay || d.play || '',
              ext
            });
          }
        }
      }
    } catch {}
  }

  if (/youtube\.com|youtu\.be/i.test(url)) {
    let videoId = '';
    const m = url.match(/(?:v=|youtu\.be\/|shorts\/)([a-zA-Z0-9_-]{11})/);
    if (m) videoId = m[1];
    if (videoId) {
      thumbnail = thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
      for (const base of PIPED_INSTANCES) {
        try {
          const sRes = await fetch(`${base}/streams/${videoId}`, { signal: AbortSignal.timeout(5000) });
          if (!sRes.ok) continue;
          const sJson = await sRes.json();
          title = sJson.title || title || 'Video YouTube';
          author = sJson.uploader || author || 'YouTube';
          if (format === 'audio') {
            const audios = (sJson.audioStreams || []).sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
            const bestAudio = audios.find(a => a.mimeType?.includes('mp4')) || audios[0];
            if (bestAudio?.url) {
              return res.status(200).json({
                success: true,
                platform: 'youtube',
                title,
                author,
                thumbnail,
                downloadUrl: bestAudio.url,
                ext: 'm4a'
              });
            }
          } else {
            const videos = (sJson.videoStreams || [])
              .filter(v => !v.videoOnly && v.url)
              .sort((a, b) => parseInt(b.quality || 0) - parseInt(a.quality || 0));
            const bestVid = videos[0];
            if (bestVid?.url) {
              return res.status(200).json({
                success: true,
                platform: 'youtube',
                title,
                author,
                thumbnail,
                downloadUrl: bestVid.url,
                ext: 'mp4'
              });
            }
          }
        } catch {}
      }
    }
  }

  for (const instance of COBALT_INSTANCES) {
    try {
      const cRes = await fetch(instance, {
        method: 'POST',
        headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url,
          downloadMode: format === 'audio' ? 'audio' : 'auto',
          audioFormat: 'mp3',
          videoQuality: '1080'
        }),
        signal: AbortSignal.timeout(6000)
      });
      if (!cRes.ok) continue;
      const cData = await cRes.json();
      if (cData.url) {
        return res.status(200).json({
          success: true,
          platform: 'universal',
          title: title || cData.filename || 'Media Download',
          author: author || 'Lumina Downloader',
          thumbnail,
          downloadUrl: cData.url,
          ext: format === 'audio' ? 'mp3' : 'mp4'
        });
      }
      if (Array.isArray(cData.picker) && cData.picker.length > 0) {
        const firstItem = cData.picker[0];
        return res.status(200).json({
          success: true,
          platform: 'universal',
          title: title || 'Media Carousel',
          author: author || 'Lumina Downloader',
          thumbnail: firstItem.thumb || thumbnail,
          downloadUrl: firstItem.url,
          ext: firstItem.type === 'photo' ? 'jpg' : 'mp4'
        });
      }
    } catch {}
  }

  return res.status(200).json({
    success: false,
    title: title || url,
    author: author || 'Sumber Eksternal',
    thumbnail,
    downloadUrl: '',
    ext: format === 'audio' ? 'mp3' : 'mp4'
  });
}
