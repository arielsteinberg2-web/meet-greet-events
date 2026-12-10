import type { APIRoute } from 'astro';
import { CATEGORIES } from '../lib/categories';
import { getEventsBundle } from '../lib/events';
import { getStarProfiles } from '../lib/stars';
import { getTeamProfiles } from '../lib/teams';
import { getExpoProfiles } from '../lib/expos';
import { getHubProfiles } from '../lib/hubs';
import { getStateProfiles } from '../lib/states';
import { getAllBlogPosts } from '../lib/blog';

const SITE = 'https://meetandgreet.events';

function xmlEsc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export const GET: APIRoute = () => {
  const bundle = getEventsBundle();
  const stars = getStarProfiles();
  const teams = getTeamProfiles();
  const expos = getExpoProfiles();
  const hubs = getHubProfiles();
  const states = getStateProfiles();
  const lastMod = bundle.generatedAt.slice(0, 10);

  const entries: { loc: string; lastmod: string; changefreq: string; priority: string }[] = [
    { loc: `${SITE}/`, lastmod: lastMod, changefreq: 'daily', priority: '1.0' },
    { loc: `${SITE}/top-10-meet-and-greets/`, lastmod: lastMod, changefreq: 'daily', priority: '0.95' },
    { loc: `${SITE}/top/sports-meet-and-greets/`, lastmod: lastMod, changefreq: 'daily', priority: '0.9' },
    { loc: `${SITE}/top/nba-meet-and-greets/`, lastmod: lastMod, changefreq: 'daily', priority: '0.9' },
    { loc: `${SITE}/top/soccer-legends-meet-and-greets/`, lastmod: lastMod, changefreq: 'daily', priority: '0.9' },
    { loc: `${SITE}/top/wwe-wrestling-meet-and-greets/`, lastmod: lastMod, changefreq: 'daily', priority: '0.9' },
    { loc: `${SITE}/top/music-celebrity-vip-meet-and-greets/`, lastmod: lastMod, changefreq: 'daily', priority: '0.9' },
    { loc: `${SITE}/this-week/`, lastmod: lastMod, changefreq: 'daily', priority: '0.9' },
    { loc: `${SITE}/this-month/`, lastmod: lastMod, changefreq: 'daily', priority: '0.9' },
    { loc: `${SITE}/free/`, lastmod: lastMod, changefreq: 'daily', priority: '0.85' },
    { loc: `${SITE}/states/`, lastmod: lastMod, changefreq: 'daily', priority: '0.85' },
    { loc: `${SITE}/stars/`, lastmod: lastMod, changefreq: 'daily', priority: '0.85' },
    { loc: `${SITE}/teams/`, lastmod: lastMod, changefreq: 'daily', priority: '0.85' },
    { loc: `${SITE}/expos/`, lastmod: lastMod, changefreq: 'daily', priority: '0.85' },
    { loc: `${SITE}/wishlist/`, lastmod: lastMod, changefreq: 'weekly', priority: '0.8' },
    { loc: `${SITE}/wall/`, lastmod: lastMod, changefreq: 'weekly', priority: '0.75' },
    { loc: `${SITE}/cities/`, lastmod: lastMod, changefreq: 'daily', priority: '0.8' },
    { loc: `${SITE}/submit-event/`, lastmod: lastMod, changefreq: 'monthly', priority: '0.7' },
    { loc: `${SITE}/embed/`, lastmod: lastMod, changefreq: 'monthly', priority: '0.65' },
    { loc: `${SITE}/guides/how-to-meet-athletes/`, lastmod: lastMod, changefreq: 'monthly', priority: '0.8' },
    { loc: `${SITE}/guides/meet-and-greet-prices/`, lastmod: lastMod, changefreq: 'monthly', priority: '0.8' },
    { loc: `${SITE}/blog/`, lastmod: lastMod, changefreq: 'weekly', priority: '0.85' },
    ...getAllBlogPosts().map((p) => ({
      loc: `${SITE}/blog/${p.slug}/`,
      lastmod: p.updatedAt,
      changefreq: 'monthly',
      priority: '0.82',
    })),
    { loc: `${SITE}/sources/`, lastmod: lastMod, changefreq: 'weekly', priority: '0.6' },
    { loc: `${SITE}/advertise/`, lastmod: lastMod, changefreq: 'monthly', priority: '0.5' },
    { loc: `${SITE}/about/`, lastmod: lastMod, changefreq: 'monthly', priority: '0.5' },
  ];

  for (const cat of CATEGORIES) {
    if (bundle.byCategory[cat.key].length === 0) continue;
    entries.push({
      loc: `${SITE}/category/${cat.slug}/`,
      lastmod: lastMod,
      changefreq: 'daily',
      priority: '0.85',
    });
  }

  for (const star of stars) {
    entries.push({
      loc: `${SITE}/star/${star.slug}/`,
      lastmod: lastMod,
      changefreq: 'weekly',
      priority: star.events.length > 0 || star.isEvergreenIcon ? '0.8' : '0.7',
    });
  }

  for (const team of teams) {
    entries.push({
      loc: `${SITE}/team/${team.slug}/`,
      lastmod: lastMod,
      changefreq: 'daily',
      priority: team.events.length > 0 ? '0.85' : '0.75',
    });
  }

  for (const expo of expos) {
    entries.push({
      loc: `${SITE}/expo/${expo.slug}/`,
      lastmod: lastMod,
      changefreq: 'daily',
      priority: expo.events.length > 0 ? '0.85' : '0.75',
    });
  }

  for (const hub of hubs) {
    entries.push({
      loc: `${SITE}/hub/${hub.slug}/`,
      lastmod: lastMod,
      changefreq: 'daily',
      priority: hub.events.length > 0 ? '0.85' : '0.75',
    });
  }

  for (const st of states) {
    // Only submit states with at least 1 active upcoming event to avoid thin-page crawl waste
    if (st.events.length === 0) continue;
    entries.push({
      loc: `${SITE}/state/${st.slug}/`,
      lastmod: lastMod,
      changefreq: 'daily',
      priority: '0.85',
    });
  }

  for (const city of bundle.cities) {
    // Focus Google crawl budget on active city hubs (2+ events); 1-event towns remain live for users
    if (city.events.length < 2) continue;
    entries.push({
      loc: `${SITE}/city/${city.slug}/`,
      lastmod: lastMod,
      changefreq: 'daily',
      priority: city.events.length >= 5 ? '0.85' : '0.75',
    });
  }

  for (const ev of bundle.events) {
    entries.push({
      loc: `${SITE}/events/${ev.slug}/`,
      lastmod: ev.addedAt || lastMod,
      changefreq: 'weekly',
      priority: '0.75',
    });
  }

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries
  .map(
    (u) => `  <url>
    <loc>${xmlEsc(u.loc)}</loc>
    <lastmod>${xmlEsc(u.lastmod)}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`;

  return new Response(body, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
