import type { APIRoute } from 'astro';
import { CATEGORIES } from '../lib/categories';
import { formatEventDate, getEventsBundle } from '../lib/events';

const SITE = 'https://meetandgreet.events';

export const GET: APIRoute = () => {
  const bundle = getEventsBundle();

  const lines: string[] = [
    '# Meet & Greet Events (meetandgreet.events)',
    '',
    `> Independent global directory of ${bundle.events.length} verified upcoming athlete autograph signings, WWE photo ops, celebrity comic-con appearances, and book talks (${bundle.yearLabel}). Updated automatically from official organizers.`,
    '',
    '## Key Pages',
    `- [All Upcoming Events](${SITE}/)`,
    `- [Browse by City (${bundle.cities.length} active cities)](${SITE}/cities/)`,
    `- [Trusted Organizers & Promoters](${SITE}/sources/)`,
    `- [RSS Feed](${SITE}/rss.xml)`,
    `- [XML Sitemap](${SITE}/sitemap.xml)`,
    `- [About & Verification](${SITE}/about/)`,
    `- [Advertise / Media Kit](${SITE}/advertise/)`,
    '',
    '## Categories',
    ...CATEGORIES.map(
      (c) => `- [${c.headline}](${SITE}/category/${c.slug}/): ${bundle.byCategory[c.key].length} upcoming events`
    ),
    '',
    '## Top Cities',
    ...bundle.cities.slice(0, 15).map(
      (c) => `- [${c.name}](${SITE}/city/${c.slug}/): ${c.events.length} upcoming events (${c.country})`
    ),
    '',
    '## Upcoming Highlights',
    ...bundle.events.slice(0, 25).map(
      (e) =>
        `- [${e.player} — ${e.title}](${SITE}/events/${e.slug}/): ${formatEventDate(e.date, e.time)} at ${e.venue}${e.city ? `, ${e.city}` : ''}`
    ),
    '',
  ];

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
