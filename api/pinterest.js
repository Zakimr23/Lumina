// Vercel Serverless Function: Pencarian Pin Pinterest akurat (50 gambar penuh per halaman + variasi acak saat refresh)
export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const q = String(req.query.q || '').trim();
  const page = Math.max(0, parseInt(req.query.page || '0', 10) || 0);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit || '50', 10) || 50));
  const seed = parseInt(req.query.seed || '0', 10) || 0;
  if (!q) return res.status(400).json({ error: 'Query q wajib diisi' });

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36';
  const results = [];
  const seen = new Set();

  const addImg = (thumb, url, title) => {
    const cleanThumb = (thumb || '').replace(/\u002f/g, '/').trim();
    const cleanUrl = (url || cleanThumb).replace(/\u002f/g, '/').trim();
    if (!cleanThumb || !/^https?:\/\//i.test(cleanThumb)) return;
    if (/\.svg(\?|$)/i.test(cleanThumb) || /\.svg(\?|$)/i.test(cleanUrl)) return;
    if (/bing\.com\/th\?id=OIP\..*pid=1\.7/i.test(cleanUrl)) return;
    if (/gstatic\.com\/images|wikimedia\.org\/static|favicon/i.test(cleanUrl)) return;
    const normKey = cleanUrl.split('?')[0].toLowerCase();
    if (seen.has(normKey)) return;
    seen.add(normKey);
    results.push({
      title: (title || q).slice(0, 120),
      thumb: cleanThumb,
      url: cleanUrl
    });
  };

  const parseBingHtml = (html) => {
    const itemRegex = /class="iusc"[^>]*m="([^"]+)"/g;
    let match;
    while ((match = itemRegex.exec(html)) !== null && results.length < limit) {
      try {
        const decoded = match[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&');
        const meta = JSON.parse(decoded);
        if (meta.murl) {
          addImg(meta.turl || meta.murl, meta.murl, meta.t || q);
        }
      } catch {}
    }
    if (results.length < limit) {
      const mRegex = /murl&quot;:&quot;(https?:\/\/[^&"]+)&quot;/g;
      let m;
      while ((m = mRegex.exec(html)) !== null && results.length < limit) {
        addImg(m[1], m[1], q);
      }
    }
  };

  const seedShift = seed > 0 ? ((seed % 7) + 1) * 35 : 0;
  const baseFirst = page * 65 + seedShift + 1;

  const queries = [
    { query: `${q} site:pinterest.com`, first: baseFirst },
    { query: `${q} site:pinimg.com`, first: baseFirst + 35 },
    { query: `${q} wallpaper aesthetic hd`, first: baseFirst },
    { query: `${q}`, first: baseFirst + 70 },
    { query: `${q} foto gambar`, first: baseFirst + 105 }
  ];

  for (const item of queries) {
    if (results.length >= limit) break;
    try {
      const bingUrl = `https://www.bing.com/images/async?q=${encodeURIComponent(item.query)}&first=${item.first}&count=80&adlt=moderate`;
      const r = await fetch(bingUrl, {
        headers: {
          'User-Agent': UA,
          'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8'
        },
        signal: AbortSignal.timeout(5500)
      });
      if (r.ok) {
        const html = await r.text();
        parseBingHtml(html);
      }
    } catch {}
  }

  return res.status(200).json({
    images: results.slice(0, limit),
    page,
    totalReturned: Math.min(results.length, limit),
    hasMore: results.length >= 25,
    query: q
  });
}
