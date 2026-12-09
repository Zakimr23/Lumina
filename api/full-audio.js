// Vercel Serverless Function: Cari & stream audio full-length (durasi penuh)
// Multi-instance Piped + Invidious + race paralel + fallback query

const PIPED_INSTANCES = [
  'https://api.piped.private.coffee',
  'https://pipedapi.kavin.rocks',
  'https://pipedapi.adminforge.de',
  'https://api.piped.yt',
  'https://pipedapi.leptons.xyz',
  'https://pipedapi.nosebs.ru',
  'https://pipedapi.drgns.space',
  'https://pipedapi.owo.si',
  'https://pipedapi.ducks.party',
  'https://piped-api.privacy.com.de',
  'https://pipedapi.reallyaweso.me',
  'https://piped-api.codespace.cz'
];

const INVIDIOUS_INSTANCES = [
  'https://invidious.nerdvpn.de',
  'https://yewtu.be',
  'https://invidious.protokolla.fi',
  'https://inv.nadeko.net',
  'https://invidious.privacyredirect.com',
  'https://yt.artemislena.eu',
  'https://invidious.jing.rocks'
];

function pickBestAudio(streams) {
  if (!Array.isArray(streams) || !streams.length) return null;
  const list = streams
    .filter(a => a && a.url)
    .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
  return (
    list.find(a => (a.mimeType || a.type || '').includes('mp4')) ||
    list.find(a => (a.mimeType || a.type || '').includes('webm')) ||
    list[0] ||
    null
  );
}

async function findYouTubeVideoIds(query) {
  const ids = [];
  try {
    const ytRes = await fetch(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36',
          'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8'
        },
        signal: AbortSignal.timeout(5500)
      }
    );
    if (ytRes.ok) {
      const html = await ytRes.text();
      const regex = /"videoId":"([a-zA-Z0-9_-]{11})"/g;
      let m;
      while ((m = regex.exec(html)) !== null && ids.length < 6) {
        if (!ids.includes(m[1])) ids.push(m[1]);
      }
    }
  } catch {}
  return ids;
}

async function streamFromPiped(base, videoId) {
  const streamRes = await fetch(`${base}/streams/${videoId}`, {
    signal: AbortSignal.timeout(5000)
  });
  if (!streamRes.ok) throw new Error('piped status');
  const streamJson = await streamRes.json();
  if (streamJson.error) throw new Error(String(streamJson.error).slice(0, 80));
  const preferred = pickBestAudio(streamJson.audioStreams || []);
  if (!preferred?.url) throw new Error('no audio');
  return {
    audioUrl: preferred.url,
    duration: streamJson.duration || 0,
    title: streamJson.title || '',
    videoId,
    source: 'piped',
    bitrate: preferred.bitrate || 0
  };
}

async function streamFromInvidious(base, videoId) {
  const vRes = await fetch(`${base}/api/v1/videos/${videoId}`, {
    signal: AbortSignal.timeout(5000)
  });
  if (!vRes.ok) throw new Error('inv status');
  const vJson = await vRes.json();
  if (vJson.error) throw new Error(String(vJson.error).slice(0, 80));
  const audios = (vJson.adaptiveFormats || []).filter(
    f => f.type && f.type.startsWith('audio/') && f.url
  );
  const preferred = pickBestAudio(
    audios.map(a => ({
      url: a.url,
      bitrate: a.bitrate || 0,
      mimeType: a.type
    }))
  );
  if (!preferred?.url) throw new Error('no audio');
  return {
    audioUrl: preferred.url,
    duration: vJson.lengthSeconds || 0,
    title: vJson.title || '',
    videoId,
    source: 'invidious',
    bitrate: preferred.bitrate || 0
  };
}

async function raceFirst(promises, timeoutMs = 9000) {
  return new Promise(resolve => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    promises.forEach(p => {
      Promise.resolve(p)
        .then(val => {
          if (!settled && val?.audioUrl) {
            settled = true;
            clearTimeout(timer);
            resolve(val);
          }
        })
        .catch(() => {});
    });
  });
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const q = String(req.query.q || '').trim();
  if (!q) return res.status(400).json({ error: 'Query q wajib diisi' });

  const searchQueries = [
    `${q} official audio`,
    `${q} lyrics`,
    `${q} audio`,
    q
  ];

  // 1) Ambil beberapa videoId dari YouTube search
  let ytIds = [];
  for (const sq of searchQueries) {
    const found = await findYouTubeVideoIds(sq);
    for (const id of found) {
      if (!ytIds.includes(id)) ytIds.push(id);
    }
    if (ytIds.length >= 4) break;
  }

  // 2) Race Piped + Invidious streams
  if (ytIds.length) {
    const tasks = [];
    for (const vid of ytIds.slice(0, 4)) {
      for (const base of PIPED_INSTANCES.slice(0, 8)) {
        tasks.push(streamFromPiped(base, vid));
      }
      for (const base of INVIDIOUS_INSTANCES.slice(0, 4)) {
        tasks.push(streamFromInvidious(base, vid));
      }
    }
    const hit = await raceFirst(tasks, 10000);
    if (hit?.audioUrl) {
      return res.status(200).json({
        ...hit,
        query: q
      });
    }
  }

  // 3) Fallback: search langsung di Piped (music_songs)
  const searchTasks = [];
  for (const base of PIPED_INSTANCES.slice(0, 6)) {
    searchTasks.push(
      (async () => {
        const searchRes = await fetch(
          `${base}/search?q=${encodeURIComponent(q + ' audio')}&filter=music_songs`,
          { signal: AbortSignal.timeout(4000) }
        );
        if (!searchRes.ok) throw new Error('search');
        const searchJson = await searchRes.json();
        const first = (searchJson.items || []).find(
          x => x.url && x.url.includes('/watch?v=')
        );
        const videoId = first?.url?.split('v=')[1]?.split('&')[0];
        if (!videoId) throw new Error('no vid');
        return streamFromPiped(base, videoId);
      })()
    );
  }
  const searchHit = await raceFirst(searchTasks, 8000);
  if (searchHit?.audioUrl) {
    return res.status(200).json({
      ...searchHit,
      query: q
    });
  }

  // 4) Fallback Invidious search
  for (const inv of INVIDIOUS_INSTANCES.slice(0, 4)) {
    try {
      const sRes = await fetch(
        `${inv}/api/v1/search?q=${encodeURIComponent(q + ' audio')}&type=video`,
        { signal: AbortSignal.timeout(4000) }
      );
      if (!sRes.ok) continue;
      const list = await sRes.json();
      const vid =
        Array.isArray(list) && list[0]?.videoId ? list[0].videoId : '';
      if (!vid) continue;
      const hit = await streamFromInvidious(inv, vid);
      if (hit?.audioUrl) {
        return res.status(200).json({
          ...hit,
          query: q
        });
      }
    } catch {}
  }

  return res.status(404).json({
    error: 'Stream audio full tidak ditemukan saat ini. Coba lagi atau unduh MP3 / unggah file lokal.',
    query: q,
    triedIds: ytIds
  });
}
