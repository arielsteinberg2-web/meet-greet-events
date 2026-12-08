import { getEventsBundle, type EventItem } from './events';

export interface StateProfile {
  code: string;
  name: string;
  slug: string;
  events: EventItem[];
}

export const US_STATES: [string, string][] = [
  ['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['AR', 'Arkansas'],
  ['CA', 'California'], ['CO', 'Colorado'], ['CT', 'Connecticut'], ['DE', 'Delaware'],
  ['FL', 'Florida'], ['GA', 'Georgia'], ['HI', 'Hawaii'], ['ID', 'Idaho'],
  ['IL', 'Illinois'], ['IN', 'Indiana'], ['IA', 'Iowa'], ['KS', 'Kansas'],
  ['KY', 'Kentucky'], ['LA', 'Louisiana'], ['ME', 'Maine'], ['MD', 'Maryland'],
  ['MA', 'Massachusetts'], ['MI', 'Michigan'], ['MN', 'Minnesota'], ['MS', 'Mississippi'],
  ['MO', 'Missouri'], ['MT', 'Montana'], ['NE', 'Nebraska'], ['NV', 'Nevada'],
  ['NH', 'New Hampshire'], ['NJ', 'New Jersey'], ['NM', 'New Mexico'], ['NY', 'New York'],
  ['NC', 'North Carolina'], ['ND', 'North Dakota'], ['OH', 'Ohio'], ['OK', 'Oklahoma'],
  ['OR', 'Oregon'], ['PA', 'Pennsylvania'], ['RI', 'Rhode Island'], ['SC', 'South Carolina'],
  ['SD', 'South Dakota'], ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'],
  ['VT', 'Vermont'], ['VA', 'Virginia'], ['WA', 'Washington'], ['WV', 'West Virginia'],
  ['WI', 'Wisconsin'], ['WY', 'Wyoming'], ['DC', 'Washington DC'],
];

const STATE_BY_CODE = new Map(US_STATES);

function detectStateCode(ev: EventItem): string | null {
  const city = ev.city || '';
  const m = city.match(/,\s*([A-Z]{2})\b/);
  if (m && STATE_BY_CODE.has(m[1])) return m[1];
  const low = `${city} ${ev.venue || ''}`.toLowerCase();
  for (const [code, name] of US_STATES) {
    if (name.length >= 4 && low.includes(name.toLowerCase())) return code;
  }
  return null;
}

let cachedStates: StateProfile[] | null = null;

export function getStateProfiles(): StateProfile[] {
  if (cachedStates) return cachedStates;
  const bundle = getEventsBundle();
  const byCode = new Map<string, EventItem[]>();
  for (const [code] of US_STATES) byCode.set(code, []);

  for (const ev of bundle.events) {
    const code = detectStateCode(ev);
    if (code && byCode.has(code)) {
      byCode.get(code)!.push(ev);
    }
  }

  cachedStates = US_STATES.map(([code, name]) => ({
    code,
    name,
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    events: byCode.get(code) || [],
  })).sort((a, b) => b.events.length - a.events.length || a.name.localeCompare(b.name));

  return cachedStates;
}
