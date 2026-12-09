// Vercel Serverless Function: Mengambil lirik penuh dari LRCLIB & Lyrics.ovh
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const title = String(req.query.title || '').trim();
  const artist = String(req.query.artist || '').trim();
  if (!title) return res.status(400).json({ error: 'title wajib diisi' });

  try {
    const r = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent((artist ? artist + ' ' : '') + title)}`, {
      signal: AbortSignal.timeout(6000)
    });
    if (r.ok) {
      const arr = await r.json();
      if (Array.isArray(arr) && arr.length) {
        const sorted = [...arr].sort((a, b) => (b.plainLyrics || b.syncedLyrics || '').length - (a.plainLyrics || a.syncedLyrics || '').length);
        const hit = sorted.find(x => x.plainLyrics || x.syncedLyrics);
        if (hit) {
          return res.status(200).json({
            plainLyrics: hit.plainLyrics || '',
            syncedLyrics: hit.syncedLyrics || ''
          });
        }
      }
    }
  } catch {}

  if (artist) {
    try {
      const r2 = await fetch(`https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`, {
        signal: AbortSignal.timeout(6000)
      });
      if (r2.ok) {
        const d2 = await r2.json();
        if (d2.lyrics) {
          return res.status(200).json({ plainLyrics: d2.lyrics, syncedLyrics: '' });
        }
      }
    } catch {}
  }

  return res.status(404).json({ error: 'Lirik tidak ditemukan' });
}
