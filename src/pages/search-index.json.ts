import type { APIRoute } from 'astro';
import { getEventsBundle } from '../lib/events';
import { getStarProfiles } from '../lib/stars';
import { getTeamProfiles } from '../lib/teams';
import { CATEGORIES } from '../lib/categories';

export const GET: APIRoute = () => {
  const bundle = getEventsBundle();
  const stars = getStarProfiles();
  const teams = getTeamProfiles();

  const seen = new Set<string>();
  const items: { label: string; sub: string; type: 'star' | 'team' | 'city' | 'cat' }[] = [];

  function push(label: string, sub: string, type: 'star' | 'team' | 'city' | 'cat') {
    const key = label.trim().toLowerCase();
    if (!key || key.length < 2 || seen.has(key)) return;
    seen.add(key);
    items.push({ label: label.trim(), sub, type });
  }

  // 1. All stars (already sorted by global fame — includes live + evergreen icons)
  for (const s of stars) {
    const sub = s.events.length > 0
      ? `${s.categoryLabel} · ${s.events.length} live`
      : `${s.categoryLabel} · Star`;
    push(s.name, sub, 'star');
  }

  // 2. Teams & Clubs
  for (const t of teams) {
    const sub = t.events.length > 0 ? `Team · ${t.events.length} live` : 'Team';
    push(t.name, sub, 'team');
  }

  // 3. Top Cities
  for (const c of bundle.cities.slice(0, 160)) {
    push(c.name, `City · ${c.events.length} live`, 'city');
  }

  // 4. Categories & special filters
  for (const cat of CATEGORIES) {
    const cnt = bundle.byCategory[cat.key]?.length || 0;
    if (cnt > 0) push(cat.label, `Category · ${cnt} live`, 'cat');
  }
  push('Free Events', 'Category · Free', 'cat');

  return new Response(JSON.stringify(items), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
