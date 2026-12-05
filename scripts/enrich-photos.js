#!/usr/bin/env node
/**
 * enrich-photos.js
 * High-coverage portrait enricher using batched Wikipedia PageImages API
 * (zero 429 rate-limiting) + throttled Wikipedia Search fallback.
 * Writes verified portrait URLs into data/live-events.json & data/seeds.json.
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const LIVE_FILE = join(__dirname, '../data/live-events.json');
const SEEDS_FILE = join(__dirname, '../data/seeds.json');

const HEADERS = {
  'User-Agent': 'MeetGreetEventsBot/2.1 (https://meetandgreet.events; hello@meetandgreet.events)',
  Accept: 'application/json',
};

const SPORT_HINTS = {
  soccer: 'footballer',
  basketball: 'basketball player',
  baseball: 'baseball player',
  football: 'American football player',
  wrestling: 'wrestler',
  celeb: 'actor',
  book: 'author',
  other: '',
};

const FALLBACK_PEOPLE = [
  [/liverpool legends/i, 'Steven Gerrard'],
  [/man(?:chester)?\s*utd|manchester united legends/i, 'Bryan Robson'],
  [/arsenal legends/i, 'Paul Merson'],
  [/everton legends/i, 'Duncan Ferguson'],
  [/newcastle legends/i, 'Alan Shearer'],
  [/aston villa legends/i, 'Dean Saunders'],
  [/celtic legend/i, 'John Hartson'],
  [/rangers/i, 'Graeme Souness'],
  [/leeds legends/i, 'Eddie Gray (footballer)'],
  [/hocus pocus/i, 'Vinessa Shaw'],
  [/supernatural/i, 'Mark Sheppard'],
  [/once upon a time/i, "Colin O'Donoghue"],
  [/helluva boss|i\.m\.p|moxxie|stolas/i, 'Vivienne Medrano'],
  [/teenage mutant ninja turtles/i, 'Rob Paulsen'],
  [/the office duo/i, 'Rainn Wilson'],
  [/the guild/i, 'Felicia Day'],
  [/star wars.*maul/i, 'Sam Witwer'],
  [/jedi masters/i, 'Orli Shoshan'],
  [/nba all-star/i, "Shaquille O'Neal"],
  [/basketball hall of famers/i, 'Magic Johnson'],
  [/national sports collectors|nscc/i, 'Cal Ripken Jr.'],
  [/colin odonoghue/i, "Colin O'Donoghue"],
  [/dure fishan/i, 'Dur-e-Fishan Saleem'],
  [/thomas anders/i, 'Thomas Anders'],
  [/rupaul/i, 'RuPaul'],
  [/rob schneider/i, 'Rob Schneider'],
  [/brandi carlile/i, 'Brandi Carlile'],
  [/electric callboy/i, 'Electric Callboy'],
  [/german film.*comic con/i, 'Elijah Wood'],
  [/bella twins/i, 'Brie Bella'],
  [/kelani jordan/i, 'Kelani Jordan'],
  [/izzi dame/i, 'Izzi Dame'],
  [/pat the patriot/i, 'New England Patriots'],
];

const NON_PERSON_DESC = /\b(disambiguation|municipality|sovereign state|county|river|mountain|census-designated|unincorporated community)\b/i;

function extractPersonName(ev) {
  const full = `${ev.player || ''} ${ev.title || ''}`;
  // 1. Direct clean person before em-dash/en-dash (e.g. "Steven Gerrard — Liverpool FC Legends")
  const beforeDash = (ev.player || '').split(/\s*[—–]\s*/)[0].trim();
  if (
    beforeDash &&
    beforeDash.length >= 4 &&
    beforeDash.split(/\s+/).length >= 2 &&
    beforeDash.split(/\s+/).length <= 3 &&
    !/^(teamup|add-on|an evening|an audience|film|nba|nfl|mlb|basketball|multi-sport|liverpool|manchester|man utd|arsenal|everton|newcastle|the hobby|sports card|tcc event|pinstripe|kickz|tampa|mainely|philly|tristar|boston|state fayre)/i.test(beforeDash)
  ) {
    return cleanSingleName(beforeDash);
  }

  // 2. Check explicit fallback mapping for team-ups, club legends, spelling variants
  for (const [re, name] of FALLBACK_PEOPLE) {
    if (re.test(ev.player || '') || re.test(full)) return name;
  }

  // 3. Clean prefixes & suffixes
  let raw = (ev.player || '')
    .replace(/^(?:Add-?On:\s*|TeamUp\s*[-–—:\s]+|An (?:Evening|Audience) With\s+|Boxing Legend\s+|Meet\s*&\s*Greet\s+with\s+)/i, '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+(?:Released VIP Album Signing and|VIP Album Signing and|VIP Meet And Greet|VIP Meet & Greet|Not A Ticket.*|from\s+The\s+Office.*|from\s+Modern\s+Talking.*|Book|Autograph.*|Public Signing.*|SUNDAY|SATURDAY|FRIDAY|Tour.*|World Tour.*)$/i, '')
    .trim();

  // Split multi-person strings on &, +, ,, "and", "vs"
  const first = raw.split(/\s*(?:&|\+|,|\band\b|\bvs\.?\b)\s*/i)[0].replace(/[!?:]+$/, '').trim();
  const cleaned = cleanSingleName(first);
  if (cleaned && cleaned.split(/\s+/).length <= 4 && cleaned.length >= 3) {
    if (/^(the hobby|sports card|card show|tcc event|pinstripe|kickz|tampa|mainely|philly|tristar|boston|state fayre|film|multi-sport|active atp|ugly sweater|mind versus|odin vip|celebrating meat|abbamania|the irish)/i.test(cleaned)) {
      return null;
    }
    return cleaned;
  }
  return null;
}

function cleanSingleName(s) {
  return (s || '')
    .replace(/\s+(?:Released VIP.*|Book|VIP.*|Signing.*|Meet.*|Upgrade.*|No Event Ticket.*|Not A Ticket.*)$/i, '')
    .replace(/\s+at\s+[A-Z].*$/, '')
    .replace(/[!?:]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJsonWithRetry(url, retries = 2) {
  for (let i = 0; i <= retries; i++) {
    const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(10000) });
    if (res.status === 429) {
      await sleep(1500 * (i + 1));
      continue;
    }
    if (!res.ok) return null;
    return res.json();
  }
  return null;
}

/**
 * Batch lookup up to 35 exact titles at once via Wikipedia PageImages API.
 */
async function batchWikiTitles(names) {
  const found = new Map(); // lowerName -> thumbUrl
  const chunkSize = 35;
  for (let i = 0; i < names.length; i += chunkSize) {
    const chunk = names.slice(i, i + chunkSize);
    const titlesParam = chunk.join('|');
    const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(titlesParam)}&redirects=1&prop=pageimages|description&piprop=thumbnail&pithumbsize=330&format=json`;
    const data = await fetchJsonWithRetry(url);
    if (!data?.query) continue;

    // Track normalization & redirects back to original queried name
    const normMap = new Map();
    for (const n of data.query.normalized || []) normMap.set(n.to, n.from);
    const redirMap = new Map();
    for (const r of data.query.redirects || []) redirMap.set(r.to, r.from);

    for (const page of Object.values(data.query.pages || {})) {
      if (!page || page.missing !== undefined || !page.thumbnail?.source) continue;
      if (NON_PERSON_DESC.test(page.description || '')) continue;
      const thumb = page.thumbnail.source;
      const t = page.title;
      found.set(t.toLowerCase(), thumb);
      if (redirMap.has(t)) {
        const orig = redirMap.get(t);
        found.set(orig.toLowerCase(), thumb);
        if (normMap.has(orig)) found.set(normMap.get(orig).toLowerCase(), thumb);
      }
      if (normMap.has(t)) found.set(normMap.get(t).toLowerCase(), thumb);
    }
    await sleep(250);
  }
  return found;
}

async function searchWikiThumb(name, sport) {
  const hint = SPORT_HINTS[sport] || '';
  const queries = hint ? [`${name} ${hint}`, name] : [name];
  const nameTokens = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  for (const q of queries) {
    const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=5&prop=pageimages|description&piprop=thumbnail&pithumbsize=330&format=json`;
    const data = await fetchJsonWithRetry(url);
    await sleep(220);
    if (!data?.query?.pages) continue;
    const pages = Object.values(data.query.pages).sort((a, b) => (a.index || 99) - (b.index || 99));
    for (const p of pages) {
      if (!p.thumbnail?.source) continue;
      if (NON_PERSON_DESC.test(p.description || '')) continue;
      const pTitle = (p.title || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if (nameTokens.some((t) => pTitle.includes(t))) {
        return p.thumbnail.source;
      }
    }
  }
  return null;
}

async function enrichList(events, label) {
  const targets = [];
  for (const ev of events) {
    if (ev.img && ev.img.startsWith('http')) continue;
    const person = extractPersonName(ev);
    if (person) targets.push({ ev, person });
  }

  const uniqueNames = [...new Set(targets.map((t) => t.person))];
  console.log(`[${label}] ${events.length} events | ${targets.length} missing photo | ${uniqueNames.length} unique names`);

  // Step 1: Fast batched exact-title lookup
  const photoMap = await batchWikiTitles(uniqueNames);
  console.log(`  Batch exact-title hits: ${photoMap.size}`);

  // Step 2: Throttled search for remaining unmatched names
  const remaining = [];
  const seenRem = new Set();
  for (const { ev, person } of targets) {
    const k = person.toLowerCase();
    if (photoMap.has(k) || seenRem.has(k)) continue;
    seenRem.add(k);
    remaining.push({ person, sport: ev.sport || 'other' });
  }
  console.log(`  Searching remaining ${remaining.length} names via Wikipedia Search...`);
  let searchHits = 0;
  for (const item of remaining) {
    const thumb = await searchWikiThumb(item.person, item.sport);
    if (thumb) {
      photoMap.set(item.person.toLowerCase(), thumb);
      searchHits++;
    }
  }
  console.log(`  Search hits: ${searchHits}`);

  let filled = 0;
  for (const { ev, person } of targets) {
    const thumb = photoMap.get(person.toLowerCase());
    if (thumb) {
      ev.img = thumb;
      filled++;
    }
  }

  const withImg = events.filter((e) => e.img && e.img.startsWith('http')).length;
  console.log(`[${label}] Filled +${filled} photos -> ${withImg}/${events.length} events have real photos (${Math.round((withImg / Math.max(events.length, 1)) * 100)}%)`);
  return filled;
}

async function main() {
  if (existsSync(LIVE_FILE)) {
    const live = JSON.parse(readFileSync(LIVE_FILE, 'utf8'));
    const filled = await enrichList(live.events || [], 'live-events.json');
    if (filled > 0) writeFileSync(LIVE_FILE, JSON.stringify(live, null, 2) + '\n');
  }
  if (existsSync(SEEDS_FILE)) {
    const seeds = JSON.parse(readFileSync(SEEDS_FILE, 'utf8'));
    const filled = await enrichList(seeds.events || [], 'seeds.json');
    if (filled > 0) writeFileSync(SEEDS_FILE, JSON.stringify(seeds, null, 2) + '\n');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
