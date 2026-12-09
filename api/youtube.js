// Vercel Serverless Function: Pencarian banyak video YouTube lengkap dengan thumbnail, judul & durasi
const PIPED_INSTANCES = [
  'https://pipedapi.kavin.rocks',
  'https://pipedapi.adminforge.de',
  'https://api.piped.yt',
  'https://pipedapi.leptons.xyz'
];

const INVIDIOUS_INSTANCES = [
  'https://inv.nadeko.net',
  'https://invidious.nerdvpn.de',
  'https://invidious.privacyredirect.com'
];

function fmtDur(sec) {
  const s = parseInt(sec || 0, 10);
  if (!s || s <= 0) return '';
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const q = String(req.query.q || '').trim();
  if (!q) return res.status(400).json({ error: 'Query q wajib diisi', items: [] });

  // 1. Scrape langsung YouTube search results (ytInitialData) — paling cepat, lengkap & akurat!
  try {
    const ytRes = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8'
      },
      signal: AbortSignal.timeout(7000)
    });
    if (ytRes.ok) {
      const html = await ytRes.text();
      const match = html.match(/var ytInitialData = ({.+?});<\/script>/);
      if (match) {
        const data = JSON.parse(match[1]);
        const contents = data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
        const items = [];
        for (const sec of contents) {
          const list = sec?.itemSectionRenderer?.contents || [];
          for (const entry of list) {
            const v = entry?.videoRenderer;
            if (!v || !v.videoId) continue;
            const title = (v.title?.runs || []).map(r => r.text).join('') || 'Video YouTube';
            const channel = (v.ownerText?.runs || []).map(r => r.text).join('') || 'YouTube';
            const duration = v.lengthText?.simpleText || '';
            const views = v.shortViewCountText?.simpleText || '';
            const thumb = `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`;
            items.push({
              videoId: v.videoId,
              url: `https://www.youtube.com/watch?v=${v.videoId}`,
              title,
              channel,
              duration,
              views,
              thumbnail: thumb
            });
            if (items.length >= 15) break;
          }
          if (items.length >= 15) break;
        }
        if (items.length > 0) {
          return res.status(200).json({ items, source: 'youtube' });
        }
      }
    }
  } catch {}

  // 2. Fallback Piped API
  for (const base of PIPED_INSTANCES) {
    try {
      const r = await fetch(`${base}/search?q=${encodeURIComponent(q)}&filter=videos`, { signal: AbortSignal.timeout(4000) });
      if (!r.ok) continue;
      const d = await r.json();
      const items = (d.items || []).filter(x => x.url && x.url.includes('/watch?v=')).slice(0, 15).map(x => {
        const videoId = x.url.split('v=')[1]?.split('&')[0] || '';
        return {
          videoId,
          url: `https://www.youtube.com/watch?v=${videoId}`,
          title: x.title || 'Video YouTube',
          channel: x.uploaderName || 'YouTube',
          duration: fmtDur(x.duration),
          views: x.views ? `${x.views}x ditonton` : '',
          thumbnail: x.thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
        };
      });
      if (items.length) return res.status(200).json({ items, source: 'piped' });
    } catch {}
  }

  // 3. Fallback Invidious API
  for (const inv of INVIDIOUS_INSTANCES) {
    try {
      const r = await fetch(`${inv}/api/v1/search?q=${encodeURIComponent(q)}&type=video`, { signal: AbortSignal.timeout(4000) });
      if (!r.ok) continue;
      const d = await r.json();
      const items = (Array.isArray(d) ? d : []).slice(0, 15).map(x => ({
        videoId: x.videoId,
        url: `https://www.youtube.com/watch?v=${x.videoId}`,
        title: x.title || 'Video YouTube',
        channel: x.author || 'YouTube',
        duration: fmtDur(x.lengthSeconds),
        views: x.viewCountText || '',
        thumbnail: `https://i.ytimg.com/vi/${x.videoId}/hqdefault.jpg`
      }));
      if (items.length) return res.status(200).json({ items, source: 'invidious' });
    } catch {}
  }

  return res.status(404).json({ items: [] });
}
