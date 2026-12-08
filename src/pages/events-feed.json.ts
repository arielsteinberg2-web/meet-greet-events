import type { APIRoute } from 'astro';
import { getEventsBundle } from '../lib/events';

export const GET: APIRoute = () => {
  const bundle = getEventsBundle();
  const items = bundle.events.slice(0, 200).map((ev) => ({
    player: ev.player,
    title: ev.title,
    sport: ev.sport,
    date: ev.date,
    city: ev.city,
    venue: ev.venue,
    url: `https://meetandgreet.events/events/${ev.slug}/`,
    ...(ev.img ? { img: ev.img } : {}),
  }));

  return new Response(
    JSON.stringify({
      generatedAt: bundle.generatedAt,
      total: bundle.events.length,
      events: items,
    }),
    {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=3600',
      },
    }
  );
};
