import type { APIRoute } from 'astro';
import { CATEGORIES } from '../lib/categories';
import { formatEventDate, getEventsBundle } from '../lib/events';
import { getStarProfiles } from '../lib/stars';

const SITE = 'https://meetandgreet.events';

export const GET: APIRoute = () => {
  const bundle = getEventsBundle();
  const stars = getStarProfiles();

  const lines: string[] = [
    '# Meet & Greet Events (meetandgreet.events)',
    '',
    `> Independent global directory of ${bundle.events.length} verified upcoming soccer, NBA, NFL, MLB, WWE & celebrity meet & greet events and autograph signings across ${bundle.cities.length} cities (${bundle.yearLabel}).`,
    '',
    '## Key Pages & Guides',
    `- [All Upcoming Events](${SITE}/)`,
    `- [Meet & Greet Events This Week](${SITE}/this-week/)`,
    `- [Meet & Greet Events This Month](${SITE}/this-month/)`,
    `- [Athletes & Celebrities A–Z (${stars.length} permanent trackers)](${SITE}/stars/)`,
    `- [Browse by City (${bundle.cities.length} active cities)](${SITE}/cities/)`,
    `- [How to Meet Athletes & Get Autographs Guide](${SITE}/guides/how-to-meet-athletes/)`,
    `- [How Much Does a Meet & Greet Cost? (Price Guide)](${SITE}/guides/meet-and-greet-prices/)`,
    `- [Trusted Organizers & Promoters](${SITE}/sources/)`,
    `- [Live Events JSON Feed](${SITE}/data/events.json)`,
    `- [RSS Feed](${SITE}/rss.xml)`,
    `- [XML Sitemap](${SITE}/sitemap.xml)`,
    '',
    '## Categories',
    ...CATEGORIES.filter((c) => bundle.byCategory[c.key].length > 0).map(
      (c) => `- [${c.headline}](${SITE}/category/${c.slug}/): ${bundle.byCategory[c.key].length} upcoming events`
    ),
    '',
    '## Featured Star Trackers',
    ...stars.slice(0, 25).map(
      (s) => `- [${s.name}](${SITE}/star/${s.slug}/) (${s.categoryLabel}): ${s.events.length} upcoming`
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
