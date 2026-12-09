// Proxy pencarian lagu: iTunes & Deezer
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const q = String(req.query.q || '').trim();
  if (!q) return res.status(400).json({ error: 'Query q wajib diisi', tracks: [] });
  try {
    const r = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=15`, { signal: AbortSignal.timeout(5000) });
    if (r.ok) {
      const d = await r.json();
      const tracks = (d.results || []).filter(x => x.trackName).map(x => ({
        id: String(x.trackId), title: x.trackName, artist: x.artistName, album: x.collectionName || 'Single',
        cover: (x.artworkUrl100 || '').replace('100x100bb', '600x600bb'), previewUrl: x.previewUrl || ''
      }));
      if (tracks.length) return res.status(200).json({ tracks, source: 'itunes' });
    }
  } catch {}
  try {
    const r = await fetch(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=15`, { signal: AbortSignal.timeout(5000) });
    if (r.ok) {
      const d = await r.json();
      const tracks = (d.data || []).filter(x => x.title).map(x => ({
        id: 'dz' + x.id, title: x.title, artist: x.artist?.name || '', album: x.album?.title || 'Single',
        cover: x.album?.cover_xl || x.album?.cover_big || '', previewUrl: x.preview || ''
      }));
      if (tracks.length) return res.status(200).json({ tracks, source: 'deezer' });
    }
  } catch {}
  return res.status(404).json({ tracks: [] });
}
