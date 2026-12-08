import type { APIRoute } from 'astro';
import { CATEGORIES } from '../lib/categories';
import { formatEventDate, getEventsBundle } from '../lib/events';
import { getStarProfiles } from '../lib/stars';
import { getTeamProfiles } from '../lib/teams';
import { getExpoProfiles } from '../lib/expos';
import { getHubProfiles } from '../lib/hubs';

const SITE = 'https://meetandgreet.events';

export const GET: APIRoute = () => {
  const bundle = getEventsBundle();
  const stars = getStarProfiles();
  const teams = getTeamProfiles();
  const expos = getExpoProfiles();
  const hubs = getHubProfiles();

  const lines: string[] = [
    '# Meet & Greet Events (meetandgreet.events)',
    '',
    `> Independent global directory of ${bundle.events.length} verified upcoming soccer, NBA, NFL, MLB, WWE & celebrity meet & greet events and autograph signings across ${bundle.cities.length} cities (${bundle.yearLabel}). Official X account: https://x.com/meetgreetfinder`,
    '',
    '## Key Pages & Guides',
    `- [All Upcoming Events](${SITE}/)`,
    `- [Meet & Greet Events This Week](${SITE}/this-week/)`,
    `- [Meet & Greet Events This Month](${SITE}/this-month/)`,
    `- [Free Meet & Greets & Charity Signings](${SITE}/free/)`,
    `- [Browse by US State (All 50 States)](${SITE}/states/)`,
    `- [Submit a Public Signing (Free)](${SITE}/submit-event/)`,
    `- [Browse by Team — NBA, NFL, MLB, Soccer & WWE (${teams.length} teams)](${SITE}/teams/)`,
    `- [Major Expos & Conventions (${expos.length} trackers)](${SITE}/expos/)`,
    `- [Athletes & Celebrities A–Z (${stars.length} permanent trackers)](${SITE}/stars/)`,
    `- [Fan Wishlist & Instant Alerts](${SITE}/wishlist/)`,
    `- [Browse by City (${bundle.cities.length} active cities)](${SITE}/cities/)`,
    `- [Free Embeddable Signings Widget](${SITE}/embed/)`,
    `- [How to Meet Athletes & Get Autographs Guide](${SITE}/guides/how-to-meet-athletes/)`,
    `- [How Much Does a Meet & Greet Cost? (Price Guide)](${SITE}/guides/meet-and-greet-prices/)`,
    `- [Trusted Organizers & Promoters](${SITE}/sources/)`,
    `- [Live Events JSON Feed](${SITE}/events-feed.json)`,
    `- [RSS Feed](${SITE}/rss.xml)`,
    `- [XML Sitemap](${SITE}/sitemap.xml)`,
    '',
    '## Regional & Sport Hubs',
    ...hubs.map((h) => `- [${h.headline}](${SITE}/hub/${h.slug}/): ${h.events.length} upcoming events`),
    '',
    '## Major Expos & Conventions',
    ...expos.map((x) => `- [${x.name}](${SITE}/expo/${x.slug}/) (${x.location}): ${x.events.length} confirmed guests`),
    '',
    '## Top Teams',
    ...teams.slice(0, 15).map((t) => `- [${t.name}](${SITE}/team/${t.slug}/) (${t.league}): ${t.events.length} upcoming`),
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
