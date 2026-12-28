// Text of Toly's two posts from X's public oEmbed, for visitors whose browser blocks X's own embed.
const IDS = new Set(['1921938656924737602', '1921939273831387145']);
export default async function handler(req, res) {
  const id = String(req.query.id || '');
  if (!IDS.has(id)) return res.status(400).json({ error: 'Unknown post' });
  try {
    const r = await fetch(`https://publish.twitter.com/oembed?url=https://twitter.com/toly/status/${id}&omit_script=1&dnt=true`, { signal: AbortSignal.timeout(8000) });
    const h = (await r.json()).html;
    const text = h.match(/<p[^>]*>([\s\S]*?)<\/p>/)[1].replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();
    const date = h.match(/>([^<]+)<\/a><\/blockquote>/)?.[1] || '';
    res.setHeader('cache-control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    res.status(200).json({ text, date });
  } catch { res.status(502).json({ error: 'Could not read the post' }); }
}
