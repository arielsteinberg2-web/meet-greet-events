import type { APIRoute } from 'astro';
import { formatEventDate, getEventsBundle } from '../lib/events';

const SITE = 'https://meetandgreet.events';

function xmlEsc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export const GET: APIRoute = () => {
  const bundle = getEventsBundle();

  // Order newest additions first, then soonest event date
  const feedEvents = [...bundle.events]
    .sort((a, b) => b.addedAt.localeCompare(a.addedAt) || a.date.localeCompare(b.date))
    .slice(0, 60);

  const items = feedEvents
    .map((e) => {
      const canonical = `${SITE}/events/${e.slug}/`;
      const link = `${canonical}?utm_source=rss&utm_medium=feed&utm_campaign=rss_new_events`;
      const pubDate = new Date(`${e.addedAt || e.date}T12:00:00Z`).toUTCString();
      const desc = `${e.player} — ${e.title} on ${formatEventDate(e.date, e.time)} at ${e.venue}${e.city ? `, ${e.city}` : ''}. ${e.notes}`;
      return `    <item>
      <title>${xmlEsc(`${e.player} — ${e.title}${e.city ? ` (${e.city})` : ''}`)}</title>
      <link>${xmlEsc(link)}</link>
      <guid isPermaLink="true">${xmlEsc(canonical)}</guid>
      <pubDate>${pubDate}</pubDate>
      <category>${xmlEsc(e.categoryLabel)}</category>
      <description>${xmlEsc(desc)}</description>
    </item>`;
    })
    .join('\n');

  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Meet &amp; Greet Events — Sports, WWE &amp; Celebrity Autograph Signings</title>
    <link>${SITE}/</link>
    <atom:link href="${SITE}/rss.xml" rel="self" type="application/rss+xml" />
    <description>Verified upcoming athlete autograph signings, WWE photo ops, celebrity conventions, and live book talks worldwide.</description>
    <language>en-us</language>
    <lastBuildDate>${new Date(bundle.generatedAt).toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>
`;

  return new Response(rss, {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
};
