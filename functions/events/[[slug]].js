/**
 * Cloudflare Pages Function: /events/[[slug]]
 *
 * Static pages in dist/events/<slug>/index.html are ALWAYS served first by Cloudflare Pages.
 * This function only runs when an event has expired and its static page was removed —
 * preventing dead 404s in Google Search Console by 301-redirecting expired star events
 * (e.g. /events/brett-favre-chicago-2026-12-05/) to their permanent /star/<slug>/ tracker page!
 */

export async function onRequestGet({ request, params, next }) {
  // Always let Cloudflare Pages serve existing static event pages first
  const assetRes = await next();
  if (assetRes && assetRes.status !== 404) {
    return assetRes;
  }

  const parts = Array.isArray(params.slug) ? params.slug : [params.slug].filter(Boolean);
  const rawSlug = (parts[0] || '').toLowerCase().replace(/\/+$/, '');
  if (!rawSlug) {
    return Response.redirect('https://meetandgreet.events/', 301);
  }

  // Strip trailing -YYYY-MM-DD date from expired event slug: e.g. "dennis-rodman-rosemont-2026-12-05"
  const withoutDate = rawSlug.replace(/-\d{4}-\d{2}-\d{2}$/, '');
  const tokens = withoutDate.split('-').filter(Boolean);

  // Try progressively shorter prefixes (most star names are 2-3 words, some 1 or 4)
  // e.g. ["dennis-rodman-rosemont", "dennis-rodman", "dennis"]
  const candidates = [];
  for (let len = Math.min(tokens.length, 4); len >= 1; len--) {
    const cand = tokens.slice(0, len).join('-');
    if (cand.length >= 3) candidates.push(cand);
  }

  const origin = new URL(request.url).origin;
  for (const cand of candidates) {
    try {
      const check = await fetch(`${origin}/star/${cand}/`, { method: 'HEAD', redirect: 'manual' });
      if (check.status === 200) {
        return Response.redirect(`https://meetandgreet.events/star/${cand}/`, 301);
      }
    } catch {}
  }

  // No matching star page -> return the original 404 response cleanly (avoid soft-404s)
  return assetRes;
}
