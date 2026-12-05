import type { APIRoute } from 'astro';
import { getEventsBundle } from '../../lib/events';

export const GET: APIRoute = () => {
  const bundle = getEventsBundle();
  return new Response(
    JSON.stringify({
      generatedAt: bundle.generatedAt,
      count: bundle.events.length,
      citiesCount: bundle.cities.length,
      events: bundle.events,
    }),
    {
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    }
  );
};
