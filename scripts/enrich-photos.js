#!/usr/bin/env node
/**
 * enrich-photos.js
 * STRICT & FAME-RANKED portrait enricher:
 *   1. Extracts ALL actually-attending named participants from player + notes.
 *   2. NEVER attaches a photo of anyone who is NOT explicitly named in the event.
 *   3. Queries Wikipedia's batched PageImages + 30-day Pageviews API
 *      (prop=pageimages|pageviews|description&pvipdays=30) to rank participants
 *      objectively by fame and pick the MOST FAMOUS attending participant's photo!
 *   4. If no individual participant is named, removes `img` so the 3D sport coin displays.
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const LIVE_FILE = join(__dirname, '../data/live-events.json');
const SEEDS_FILE = join(__dirname, '../data/seeds.json');
const CACHE_FILE = join(__dirname, '../data/photo-cache.json');
const FULL_MODE = process.argv.includes('--full');
const CACHE_TTL_DAYS = 30;
const TODAY_ISO = new Date().toISOString().slice(0, 10);

function loadMissCache() {
  if (FULL_MODE || !existsSync(CACHE_FILE)) return {};
  try {
    const raw = JSON.parse(readFileSync(CACHE_FILE, 'utf8'));
    const cutoff = Date.now() - CACHE_TTL_DAYS * 86400000;
    const fresh = {};
    for (const [k, iso] of Object.entries(raw || {})) {
      if (typeof iso === 'string' && new Date(`${iso}T00:00:00Z`).getTime() >= cutoff) {
        fresh[k] = iso;
      }
    }
    return fresh;
  } catch {
    return {};
  }
}

const HEADERS = {
  'User-Agent': 'MeetGreetEventsBot/2.3 (https://meetandgreet.events; hello@meetandgreet.events)',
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

// Pure spelling / Wikipedia-title normalization for exact attending names ONLY
const EXACT_NAME_ALIASES = [
  [/\bcolin odonoghue\b/i, "Colin O'Donoghue"],
  [/\bdure fishan\b/i, 'Dur-e-Fishan Saleem'],
  [/\bthomas anders\b/i, 'Thomas Anders'],
  [/\bbrandi carlile\b/i, 'Brandi Carlile'],
  [/\brob schneider\b/i, 'Rob Schneider'],
  [/\bbella twins\b/i, 'Brie Bella'],
  [/\bkelani jordan\b/i, 'Kelani Jordan'],
  [/\bizzi dame\b/i, 'Izzi Dame'],
  [/\banythony munoz\b/i, 'Anthony Muñoz'],
];

const NON_PERSON_DESC = /\b(disambiguation|municipality|sovereign state|county|river|mountain|census-designated|unincorporated community)\b/i;

const GENERIC_GROUP_RE = /^(teamup|add-?on|an evening|an audience|film|nba|nfl|mlb|basketball hall|multi-sport|active atp|liverpool legends|manchester united legends|man utd legends|arsenal legends|everton legends|newcastle legends|the hobby|sports card|card show|tcc event|pinstripe|kickz|tampa|mainely|philly|tristar|boston|state fayre|mind versus|odin vip|celebrating meat|abbamania|the irish|peggy the dog)/i;

const STOP_WORDS = new Set([
  'an', 'the', 'a', 'with', 'and', 'for', 'from', 'live', 'event', 'evening', 'audience',
  'legends', 'legend', 'liverpool', 'manchester', 'united', 'arsenal', 'everton', 'newcastle',
  'aston', 'villa', 'hotel', 'football', 'club', 'special', 'reunion', 'double', 'winners',
  'premier', 'league', 'cup', 'tour', 'show', 'card', 'sports', 'public', 'autograph',
  'signing', 'meet', 'greet', 'tickets', 'night', 'unmissable', 'exclusive', 'official',
  'saturday', 'sunday', 'friday', 'monday', 'tuesday', 'wednesday', 'thursday', 'hosted',
  'general', 'admission', 'packages', 'photo', 'photos', 'sessions', 'session', 'charity',
  'match', 'charity', 'foundation', 'hall', 'fame', 'world', 'series', 'super', 'bowl',
  'great', 'greats', 'former', 'star', 'stars', 'cast', 'more', 'many', 'tba', 'new', 'york',
  'philadelphia', 'miami', 'boston', 'chicago', 'detroit', 'denver', 'dallas', 'houston',
  'seattle', 'portland', 'orlando', 'vancouver', 'london', 'mansfield', 'chester', 'belfast',
  'blackpool', 'northampton', 'nottingham', 'bradford', 'harrogate', 'hull', 'swansea',
  'cardiff', 'wigan', 'bristol', 'colchester', 'edinburgh', 'january', 'february', 'march',
  'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
  'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec',
  'buffalo', 'bills', 'dolphins', 'eagles', 'redskins', 'celtics', 'bulls', 'pistons',
  'nets', 'nuggets', 'lakers', 'knicks', 'marlins', 'red', 'sox', 'yankees', 'mets',
  'bruins', 'lightning', 'rangers', 'celtic', 'leeds', 'inter', 'fc', 'sc', 'afc', 'town',
]);

function cleanSingleName(s) {
  return (s || '')
    .replace(/^(?:Add-?On:\s*|An (?:Evening|Audience) With\s+|Boxing Legend\s+|Meet\s*&\s*Greet\s+with\s+)/i, '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+(?:Released VIP.*|Book|VIP.*|Signing.*|Meet.*|Upgrade.*|No Event Ticket.*|Not A Ticket.*|from\s+The\s+Office.*|from\s+Modern\s+Talking.*|Public Signing.*|Autograph.*|SUNDAY|SATURDAY|FRIDAY)$/i, '')
    .replace(/\s+at\s+[A-Z].*$/, '')
    .replace(/[!?:.]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isLikelyPersonName(cand) {
  if (!cand || cand.length < 4 || cand.length > 34) return false;
  if (GENERIC_GROUP_RE.test(cand)) return false;
  const words = cand.split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 3) return false;
  if (!words.every((w) => /^[A-ZÀ-ÿ][A-Za-zÀ-ÿ'’.-]*$/.test(w))) return false;
  if (words.some((w) => STOP_WORDS.has(w.toLowerCase().replace(/[.'’]/g, '')))) return false;
  return true;
}

/**
 * Extracts ALL explicitly named attending participants from `player` and `notes`.
 * Never invents or guesses anyone not written in the event.
 */
function extractAllAttendingPeople(ev) {
  const candidates = [];
  const seen = new Set();
  const player = (ev.player || '').trim();
  const notes = (ev.notes || '').trim();
  // Never try to extract random person photos for generic card shows / expos / comic-cons without a named headliner
  if (ev.source === 'sportscollectorsdigest.com' || ev.source === 'frontrowcardshow.com') return [];
  if (ev.source === 'cardshopmap.com' && ev.noMG) return [];
  if (/\b(card\s*show|sportscards?|collectibles?\s+show|collect-a-con|comic\s*con|memorabilia\s+show|trading\s+card|pop-?up)\b/i.test(player)) {
    return [];
  }
  const add = (raw) => {
    let name = cleanSingleName(raw);
    for (const [re, alias] of EXACT_NAME_ALIASES) {
      if (re.test(name)) { name = alias; break; }
    }
    if (!isLikelyPersonName(name)) return;
    const k = name.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      candidates.push(name);
    }
  };

  // 1. Check aliases directly in player
  for (const [re, alias] of EXACT_NAME_ALIASES) {
    if (re.test(player)) add(alias);
  }

  // 2. Split `player` (before dash) on &, +, ,, "and", "vs"
  const beforeDash = player.split(/\s*[—–]\s*/)[0].trim();
  if (!GENERIC_GROUP_RE.test(beforeDash)) {
    // Handle ALL-CAPS player prefix like "MIKE TYSON Professional Boxer"
    const capsLead = beforeDash.match(/^([A-Z]{2,}(?:\s+[A-Z.'-]{2,}){1,2})(?:\s+[A-Z][a-z]|$)/);
    if (capsLead) {
      add(capsLead[1].split(/\s+/).map((w) => w[0] + w.slice(1).toLowerCase()).join(' '));
    }
    for (const part of beforeDash.split(/\s*(?:&|\+|,|\band\b|\bvs\.?\b)\s*/i)) {
      add(part);
    }
  }

  // 3. Scan `notes` & `title` for explicitly listed guests (e.g. "with Liverpool Legends John Barnes, Phil Thompson and Bruce Grobbelaar")
  const textToScan = `${ev.title || ''} . ${notes}`;
  // Match comma/and separated capitalized names after trigger words or standalone sequences
  const listRe = /(?:legends?|featuring|starring|guests?:|joined by|including|with|lineup:?|hosted by)\s+([A-ZÀ-ÿ][A-Za-zÀ-ÿ'’.,\s&-]{4,140})/gi;
  let m;
  while ((m = listRe.exec(textToScan)) !== null) {
    const seg = m[1].split(/[.!?;|]/)[0];
    for (const chunk of seg.split(/\s*(?:,|&|\+|and)\s*/i)) {
      // Grab up to first 2-3 capitalized words in chunk
      const nm = chunk.trim().match(/^([A-ZÀ-ÿ][A-Za-zÀ-ÿ'’-]+(?:\s+[A-ZÀ-ÿ][A-Za-zÀ-ÿ'’.-]+){1,2})/);
      if (nm) add(nm[1]);
    }
  }

  // Also extract ALL-CAPS name lists like "MIKE TYSON, FLOYD MAYWEATHER, REGGIE JACKSON, CAL RIPKEN JR"
  const capsRe = /\b([A-Z]{2,}(?:\s+[A-Z]{2,}){1,2})\b/g;
  while ((m = capsRe.exec(textToScan)) !== null) {
    const tc = m[1]
      .split(/\s+/)
      .map((w) => (w === 'JR' ? 'Jr.' : w[0] + w.slice(1).toLowerCase()))
      .join(' ');
    add(tc);
  }

  return candidates;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJsonWithRetry(url, retries = 2) {
  for (let i = 0; i <= retries; i++) {
    const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(12000) });
    if (res.status === 429) {
      await sleep(1500 * (i + 1));
      continue;
    }
    if (!res.ok) return null;
    return res.json();
  }
  return null;
}

function sumPageviews(pvObj) {
  if (!pvObj || typeof pvObj !== 'object') return 0;
  return Object.values(pvObj).reduce((acc, v) => acc + (typeof v === 'number' ? v : 0), 0);
}

/**
 * Batch lookup exact Wikipedia titles with BOTH portrait thumbnail AND 30-day pageviews!
 */
async function batchWikiLookup(names) {
  const results = new Map(); // lowerName -> { thumb, views, title }
  const chunkSize = 30;
  for (let i = 0; i < names.length; i += chunkSize) {
    const chunk = names.slice(i, i + chunkSize);
    const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(chunk.join('|'))}&redirects=1&prop=pageimages|pageviews|description&piprop=thumbnail&pithumbsize=330&pvipdays=30&format=json`;
    const data = await fetchJsonWithRetry(url);
    if (!data?.query) continue;

    const normMap = new Map();
    for (const n of data.query.normalized || []) normMap.set(n.to, n.from);
    const redirMap = new Map();
    for (const r of data.query.redirects || []) redirMap.set(r.to, r.from);

    for (const page of Object.values(data.query.pages || {})) {
      if (!page || page.missing !== undefined || !page.thumbnail?.source) continue;
      if (NON_PERSON_DESC.test(page.description || '')) continue;
      const entry = {
        thumb: page.thumbnail.source,
        views: sumPageviews(page.pageviews),
        title: page.title,
      };
      const t = page.title;
      results.set(t.toLowerCase(), entry);
      if (redirMap.has(t)) {
        const orig = redirMap.get(t);
        results.set(orig.toLowerCase(), entry);
        if (normMap.has(orig)) results.set(normMap.get(orig).toLowerCase(), entry);
      }
      if (normMap.has(t)) results.set(normMap.get(t).toLowerCase(), entry);
    }
    await sleep(250);
  }
  return results;
}

async function searchWikiPerson(name, sport) {
  const hint = SPORT_HINTS[sport] || '';
  const queries = hint ? [`${name} ${hint}`, name] : [name];
  const nameTokens = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  for (const q of queries) {
    const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=4&prop=pageimages|pageviews|description&piprop=thumbnail&pithumbsize=330&pvipdays=30&format=json`;
    const data = await fetchJsonWithRetry(url);
    await sleep(220);
    if (!data?.query?.pages) continue;
    const pages = Object.values(data.query.pages).sort((a, b) => (a.index || 99) - (b.index || 99));
    for (const p of pages) {
      if (!p.thumbnail?.source) continue;
      if (NON_PERSON_DESC.test(p.description || '')) continue;
      const pTitle = (p.title || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const matchCount = nameTokens.filter((t) => pTitle.includes(t)).length;
      if (matchCount >= Math.min(2, nameTokens.length)) {
        return {
          thumb: p.thumbnail.source,
          views: sumPageviews(p.pageviews),
          title: p.title,
        };
      }
    }
  }
  return null;
}

async function enrichList(events, label, missCache) {
  // In incremental mode (default), skip events that ALREADY have a verified Wikimedia/HTTP portrait!
  // Use `--full` for a periodic full fame-rank audit.
  const targetEvents = FULL_MODE
    ? events
    : events.filter((ev) => !(ev.img && ev.img.startsWith('http')));

  const eventCandidates = targetEvents.map((ev) => ({
    ev,
    people: extractAllAttendingPeople(ev),
  }));

  // Gather unique attending names (excluding recent 30-day cache misses in incremental mode)
  const uniqueNames = [
    ...new Set(
      eventCandidates
        .flatMap((x) => x.people)
        .filter((name) => FULL_MODE || !missCache[name.toLowerCase()])
    ),
  ];

  console.log(
    `[${label}] mode=${FULL_MODE ? 'full' : 'incremental'} | ${targetEvents.length}/${events.length} unchecked | ${uniqueNames.length} uncached participants`
  );

  if (uniqueNames.length === 0) {
    return { changed: 0, cacheDirty: false };
  }

  // Step 1: Fast batch lookup (thumbnail + 30-day Wikipedia pageviews)
  const wikiMap = await batchWikiLookup(uniqueNames);
  console.log(`  Batch exact hits (with pageviews): ${wikiMap.size}`);

  // Step 2: Search for unmatched names
  const toSearch = [];
  const seenSearch = new Set();
  for (const { ev, people } of eventCandidates) {
    for (const p of people.slice(0, 3)) {
      const k = p.toLowerCase();
      if (wikiMap.has(k) || seenSearch.has(k) || (!FULL_MODE && missCache[k])) continue;
      seenSearch.add(k);
      toSearch.push({ name: p, sport: ev.sport || 'other' });
    }
  }
  console.log(`  Searching ${toSearch.length} remaining names...`);
  let cacheDirty = false;
  for (const item of toSearch) {
    const hit = await searchWikiPerson(item.name, item.sport);
    if (hit) {
      wikiMap.set(item.name.toLowerCase(), hit);
    } else {
      missCache[item.name.toLowerCase()] = TODAY_ISO;
      cacheDirty = true;
    }
  }

  // Step 3: Assign the MOST FAMOUS attending participant's photo to EVERY target event
  let updated = 0;
  let cleared = 0;
  let multiPicked = 0;

  for (const { ev, people } of eventCandidates) {
    if (people.length === 0) {
      if (FULL_MODE && ev.img) { delete ev.img; cleared++; }
      continue;
    }

    const matched = people
      .map((name) => ({ name, info: wikiMap.get(name.toLowerCase()) }))
      .filter((x) => Boolean(x.info?.thumb));

    if (matched.length === 0) {
      if (FULL_MODE && ev.img) {
        const imgLower = decodeURIComponent(ev.img).toLowerCase();
        const matchesAnyAttending = people.some((p) => {
          const last = p.toLowerCase().split(/\s+/).pop();
          return last && last.length >= 3 && imgLower.includes(last);
        });
        if (!matchesAnyAttending) {
          delete ev.img;
          cleared++;
        }
      }
      continue;
    }

    matched.sort((a, b) => (b.info.views || 0) - (a.info.views || 0));
    const best = matched[0];
    if (matched.length > 1) multiPicked++;

    if (ev.img !== best.info.thumb) {
      ev.img = best.info.thumb;
      updated++;
    }
  }

  const withImg = events.filter((e) => e.img && e.img.startsWith('http')).length;
  console.log(
    `[${label}] Updated ${updated} | Cleared ${cleared} | Fame-ranked ${multiPicked} multi-guest -> ${withImg}/${events.length} events have verified photo`
  );
  return { changed: updated + cleared, cacheDirty };
}

async function main() {
  const missCache = loadMissCache();
  let cacheDirty = false;

  if (existsSync(LIVE_FILE)) {
    const live = JSON.parse(readFileSync(LIVE_FILE, 'utf8'));
    const res = await enrichList(live.events || [], 'live-events.json', missCache);
    if (res.cacheDirty) cacheDirty = true;
    if (res.changed > 0) writeFileSync(LIVE_FILE, JSON.stringify(live, null, 2) + '\n');
  }
  if (existsSync(SEEDS_FILE)) {
    const seeds = JSON.parse(readFileSync(SEEDS_FILE, 'utf8'));
    const res = await enrichList(seeds.events || [], 'seeds.json', missCache);
    if (res.cacheDirty) cacheDirty = true;
    if (res.changed > 0) writeFileSync(SEEDS_FILE, JSON.stringify(seeds, null, 2) + '\n');
  }
  if (cacheDirty) {
    const sortedCache = Object.fromEntries(Object.entries(missCache).sort(([a], [b]) => a.localeCompare(b)));
    writeFileSync(CACHE_FILE, JSON.stringify(sortedCache, null, 2) + '\n');
    console.log(`[photo-cache.json] Saved ${Object.keys(sortedCache).length} 30-day cached misses.`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
