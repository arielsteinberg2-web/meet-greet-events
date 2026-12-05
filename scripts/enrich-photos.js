#!/usr/bin/env node
/**
 * enrich-photos.js
 * 4-Tier Verified Portrait & Official Event Photo Pipeline (Incremental by default, `--full` for audit):
 *   Tier 1: Wikipedia Batched PageImages + 30-day Pageviews Fame Ranking (supports 2-3 word names,
 *           colon/dash/pipe titles, ALL-CAPS athlete lists, wrestling nicknames & single-word icons).
 *   Tier 2: ESPN Official Free Athlete Headshot API (exact-name match for NFL/NBA/MLB/NHL/Soccer/UFC/Boxing).
 *   Tier 3: Official Event Page `og:image` / `twitter:image` / JSON-LD `image` (unwraps Next.js image proxies,
 *           rejects generic logos/placeholders, bounded concurrency=8).
 *   Tier 4: Preserves official scraper-captured images (SeeTickets, Fane UK, Eventbrite, Epic/Leap, Shopify, TM).
 *
 * Caching: 30-day miss cache in `data/photo-cache.json` keeps scheduled incremental runs < 2 seconds!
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

const WIKI_HEADERS = {
  'User-Agent': 'MeetGreetEventsBot/2.5 (https://meetandgreet.events; hello@meetandgreet.events)',
  Accept: 'application/json',
};

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const SPORT_HINTS = {
  soccer: 'footballer',
  basketball: 'basketball player',
  baseball: 'baseball player',
  football: 'American football player',
  hockey: 'ice hockey player',
  wrestling: 'wrestler',
  celeb: 'actor',
  book: 'author',
  other: '',
};

// Exact Wikipedia title aliases for ring names, mononyms, nicknames & spelling quirks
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
  [/\bundertaker\b/i, 'The Undertaker'],
  [/\bsheamus\b/i, 'Sheamus'],
  [/\blita\b/i, 'Lita (wrestler)'],
  [/\bcarmella\b/i, 'Carmella (wrestler)'],
  [/\bandrade\b/i, 'Andrade El Idolo'],
  [/\bpaige\b/i, 'Saraya (wrestler)'],
  [/\bpenta\b/i, 'Pentagón Jr.'],
  [/\bgrado\b/i, 'Grado (wrestler)'],
  [/\bkofi\b/i, 'Kofi Kingston'],
  [/\bsting\b/i, 'Sting (wrestler)'],
  [/\bbarry smash darsow\b/i, 'Barry Darsow'],
  [/\bbill ax eadie\b/i, 'Bill Eadie'],
  [/\bbrian road dogg james\b/i, 'Road Dogg'],
  [/\bgreg the hammer valentine\b/i, 'Greg Valentine'],
  [/\bnick eugene dinsmore\b/i, 'Eugene (wrestler)'],
  [/\bvictoria\b.*wrestler|^\s*victoria\s*$/i, 'Lisa Marie Varon'],
  [/\bkehlani\b/i, 'Kehlani'],
  [/\bsyd\b.*(?:vip|early|upgrade)|^\s*syd\s*$/i, 'Syd (singer)'],
  [/\bsandra\b.*50 years/i, 'Sandra (singer)'],
  [/\bru\s?paul\b/i, 'RuPaul'],
  [/\belectric callboy\b/i, 'Electric Callboy'],
  [/\bthe sheepdogs\b/i, 'The Sheepdogs'],
  [/\bkim mitchell\b/i, 'Kim Mitchell'],
  [/\bthe irish rovers\b/i, 'The Irish Rovers'],
  [/\bmeat loaf\b/i, 'Meat Loaf'],
  [/\bcarolina ross\b/i, 'Carolina Ross'],
  [/\bblippi\b/i, 'Stevin John'],
  [/\bms\.?\s*lauryn hill\b/i, 'Lauryn Hill'],
];

const NON_PERSON_DESC = /\b(disambiguation|municipality|sovereign state|county|river|mountain|census-designated|unincorporated community)\b/i;

const GENERIC_GROUP_RE = /^(teamup|add-?on|an evening|an audience|film|nba|nfl|mlb|basketball hall|multi-sport|active atp|liverpool legends|manchester united legends|man utd legends|arsenal legends|everton legends|newcastle legends|the hobby|sports card|card show|tcc event|pinstripe|kickz|tampa|mainely|philly|tristar|boston|state fayre|mind versus|odin vip|celebrating meat|abbamania|peggy the dog)/i;

const TRAILING_TEAM_RE = /\s+(?:Chicago\s+Bears|New\s+England\s+Patriots|Milwaukee\s+Brewers|San\s+Francisco\s+49ers|Boston\s+Red\s+Sox|New\s+York\s+(?:Yankees|Mets|Giants|Jets|Knicks|Rangers)|Dallas\s+Cowboys|Philadelphia\s+Eagles|Pittsburgh\s+Steelers|Buffalo\s+Bills|Tampa\s+Bay\s+(?:Lightning|Buccaneers)|Green\s+Bay\s+Packers|Kansas\s+City\s+Chiefs|Detroit\s+(?:Lions|Red\s+Wings|Tigers)|Minnesota\s+(?:Vikings|Wild|Twins)|Los\s+Angeles\s+(?:Lakers|Dodgers|Rams|Chargers)|Professional\s+Wrestler|Professional\s+Boxer)\b.*$/i;

const STOP_WORDS = new Set([
  'an', 'the', 'a', 'with', 'and', 'for', 'from', 'live', 'event', 'evening', 'audience',
  'legends', 'legend', 'liverpool', 'manchester', 'united', 'arsenal', 'everton', 'newcastle',
  'aston', 'villa', 'hotel', 'football', 'club', 'special', 'reunion', 'double', 'winners',
  'premier', 'league', 'cup', 'tour', 'show', 'card', 'sports', 'public', 'autograph',
  'signing', 'meet', 'greet', 'tickets', 'night', 'unmissable', 'exclusive', 'official',
  'saturday', 'sunday', 'friday', 'monday', 'tuesday', 'wednesday', 'thursday', 'hosted',
  'general', 'admission', 'packages', 'photo', 'photos', 'sessions', 'session', 'charity',
  'match', 'foundation', 'hall', 'fame', 'world', 'series', 'super', 'bowl',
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
  'upgrade', 'upgrades', 'early', 'entry', 'vip', 'book', 'author', 'launch', 'conversation',
]);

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

function cleanSingleName(s) {
  return (s || '')
    .replace(/^['"‘’“”\s]+|['"‘’“”\s]+$/g, '')
    .replace(/^(?:Add-?On:\s*|An (?:Exclusive\s+)?(?:Evening|Audience) With\s+|Boxing Legend\s+|Meet\s*&\s*Greet:?\s*(?:with\s+)?|Book\s+Signing:?\s*(?:with\s+)?|Author\s+Signing:?\s*(?:with\s+)?|DEDICACE\s+|THE\s+)/i, '')
    .replace(TRAILING_TEAM_RE, '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+(?:WORLD\s+TOUR.*|Released VIP.*|Book\s+Signing.*|Author\s+Talk.*|VIP.*|Signing.*|Meet.*|Upgrade.*|No Event Ticket.*|Not A Ticket.*|from\s+The\s+Office.*|from\s+Modern\s+Talking.*|Public Signing.*|Autograph.*|SUNDAY|SATURDAY|FRIDAY)$/i, '')
    .replace(/\s+at\s+[A-Z].*$/, '')
    .replace(/[!?:.|]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isLikelyPersonName(cand) {
  if (!cand || cand.length < 3 || cand.length > 38) return false;
  if (GENERIC_GROUP_RE.test(cand)) return false;
  // Allow explicit Wikipedia disambiguated aliases like "Lita (wrestler)" or mononyms from EXACT_NAME_ALIASES
  if (/\((?:wrestler|singer|actor|musician)\)$/i.test(cand)) return true;
  const words = cand.split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 3) return false;
  if (!words.every((w) => /^[A-ZÀ-ÿ][A-Za-zÀ-ÿ'’.-]*$/.test(w))) return false;
  if (words.some((w) => STOP_WORDS.has(w.toLowerCase().replace(/[.'’]/g, '')))) return false;
  return true;
}

function titleCaseCaps(str) {
  return str
    .split(/\s+/)
    .map((w) => (w === 'JR' || w === 'JR.' ? 'Jr.' : w.charAt(0) + w.slice(1).toLowerCase()))
    .join(' ');
}

function extractAllAttendingPeople(ev) {
  const candidates = [];
  const seen = new Set();
  const player = (ev.player || '').trim();
  const notes = (ev.notes || '').trim();
  if (ev.source === 'sportscollectorsdigest.com' || ev.source === 'frontrowcardshow.com') return [];
  if (ev.source === 'cardshopmap.com' && ev.noMG) return [];
  if (/\b(card\s*shows?|sportscards?|collectibles?\s+shows?|collect-a-con|memorabilia\s+show|trading\s+card)\b/i.test(player)) {
    return [];
  }

  const pushExact = (name) => {
    const k = name.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      candidates.push(name);
    }
  };

  const add = (raw) => {
    let name = cleanSingleName(raw);
    for (const [re, alias] of EXACT_NAME_ALIASES) {
      if (re.test(name) || re.test(raw)) { pushExact(alias); return; }
    }
    if (!isLikelyPersonName(name)) return;
    pushExact(name);
  };

  // 1. Direct alias match anywhere in player (handles mononyms like Undertaker, Sting, Kehlani, Sheamus, Lita)
  for (const [re, alias] of EXACT_NAME_ALIASES) {
    if (re.test(player)) pushExact(alias);
  }

  // 2. Split `player` before dash, hyphen, colon, or pipe ("Judi Dench: Is It Too Late...", "Nigel Benn - Norwich")
  const beforeSep = player.replace(/^['"‘’“”]+|['"‘’“”]+$/g, '').split(/\s*(?:[—–|]|:\s+|\s+-\s+|-\s+)/)[0].trim();
  if (!GENERIC_GROUP_RE.test(beforeSep)) {
    // Handle ALL-CAPS multi-person lists like "ZAVION THOMAS, TORY TAYLOR & MONTEZ SWEAT Chicago Bears"
    const strippedTeam = beforeSep.replace(TRAILING_TEAM_RE, '').trim();
    for (const part of strippedTeam.split(/\s*(?:&|\+|,|\band\b|\bvs\.?\b)\s*/i)) {
      const p = part.trim();
      if (/^[A-ZÀ-Ý\s.'-]{5,}$/.test(p)) {
        add(titleCaseCaps(p));
      } else {
        const capsLead = p.match(/^([A-Z]{2,}(?:\s+[A-Z.'-]{2,}){1,2})(?:\s+[A-Z][a-z]|$)/);
        if (capsLead) add(titleCaseCaps(capsLead[1]));
        add(p);
      }
    }
  }

  // Also handle "Author Signing: Lauren Lipp" / "Book Signing: Kimberly C. Benson" (name AFTER colon!)
  if (/^(?:book\s+signing|author\s+signing|meet\s*&\s*greet|add-?on)\s*:/i.test(player)) {
    const afterColon = player.replace(/^[^:]+:\s*/, '').trim();
    for (const part of afterColon.split(/\s*(?:&|\+|,|\band\b)\s*/i)) add(part);
  }

  // 3. Scan `notes` & `title` for explicitly listed guests
  const textToScan = `${ev.title || ''} . ${notes}`;
  const listRe = /(?:legends?|featuring|starring|guests?:|joined by|including|with|lineup:?|hosted by)\s+([A-ZÀ-ÿ][A-Za-zÀ-ÿ'’.,\s&-]{4,140})/gi;
  let m;
  while ((m = listRe.exec(textToScan)) !== null) {
    const seg = m[1].split(/[.!?;|]/)[0];
    for (const chunk of seg.split(/\s*(?:,|&|\+|and)\s*/i)) {
      const nm = chunk.trim().match(/^([A-ZÀ-ÿ][A-Za-zÀ-ÿ'’-]+(?:\s+[A-ZÀ-ÿ][A-Za-zÀ-ÿ'’.-]+){1,2})/);
      if (nm) add(nm[1]);
    }
  }

  // ALL-CAPS name lists in notes
  const capsRe = /\b([A-Z]{2,}(?:\s+[A-Z]{2,}){1,2})\b/g;
  while ((m = capsRe.exec(textToScan)) !== null) {
    add(titleCaseCaps(m[1]));
  }

  return candidates;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJsonWithRetry(url, headers = WIKI_HEADERS, retries = 2) {
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
      if (res.status === 429) {
        await sleep(1500 * (i + 1));
        continue;
      }
      if (!res.ok) return null;
      return await res.json();
    } catch {
      if (i === retries) return null;
      await sleep(500);
    }
  }
  return null;
}

function sumPageviews(pvObj) {
  if (!pvObj || typeof pvObj !== 'object') return 0;
  let total = 0;
  for (const v of Object.values(pvObj)) {
    if (typeof v === 'number') total += v;
  }
  return total;
}

// ── TIER 1: WIKIPEDIA BATCH + SEARCH ─────────────────────────────────────────
async function batchWikiLookup(names) {
  const results = new Map();
  const unique = [...new Set(names)];
  for (let i = 0; i < unique.length; i += 20) {
    const batch = unique.slice(i, i + 20);
    const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(batch.join('|'))}&redirects=1&prop=pageimages|pageviews|description&piprop=thumbnail&pithumbsize=330&pvipdays=30&format=json`;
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
    await sleep(200);
  }
  return results;
}

async function searchWikiPerson(name, sport) {
  const hint = SPORT_HINTS[sport] || '';
  const queries = hint ? [`${name} ${hint}`, name] : [name];
  const nameTokens = name
    .replace(/\([^)]*\)/g, '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  for (const q of queries) {
    const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=4&prop=pageimages|pageviews|description&piprop=thumbnail&pithumbsize=330&pvipdays=30&format=json`;
    const data = await fetchJsonWithRetry(url);
    await sleep(180);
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

// ── TIER 2: ESPN OFFICIAL FREE ATHLETE HEADSHOT API ──────────────────────────
const ESPN_SPORTS = new Set(['baseball', 'football', 'basketball', 'hockey', 'soccer', 'wrestling', 'other']);
async function lookupEspnHeadshot(name) {
  const clean = name.replace(/\([^)]*\)/g, '').trim();
  if (clean.split(/\s+/).length < 2) return null;
  const url = `https://site.web.api.espn.com/apis/common/v3/search?query=${encodeURIComponent(clean)}&limit=3&type=player`;
  const data = await fetchJsonWithRetry(url, { 'User-Agent': BROWSER_UA });
  if (!Array.isArray(data?.items)) return null;
  const normTarget = clean.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  for (const item of data.items) {
    const disp = (item.displayName || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const headshot = item.headshot?.href || item.image;
    if (!headshot || !/^https?:\/\//i.test(headshot)) continue;
    if (disp === normTarget || disp.startsWith(normTarget + ' ')) {
      return headshot;
    }
  }
  return null;
}

// ── TIER 3: OFFICIAL EVENT PAGE OG:IMAGE / TWITTER:IMAGE / JSON-LD IMAGE ────
const BAD_OG_IMG_RE = /(?:no[-_]?image|placeholder|default[-_]?avatar|favicon|loading\.gif|eventim\/svgs|\.svg(?:$|\?)|\/logo[-_.]|site[-_]?logo|apple-touch-icon|social-share-default)/i;

function normalizeEventImageUrl(raw, pageUrl) {
  if (!raw) return null;
  let url = raw.replace(/&amp;/g, '&').trim();
  // Unwrap Next.js / Eventbrite /_next/image?url=... proxy
  if (url.includes('/_next/image?')) {
    const m = url.match(/[?&]url=([^&]+)/);
    if (m) {
      try { url = decodeURIComponent(m[1]); } catch {}
    }
  }
  if (url.startsWith('//')) url = `https:${url}`;
  else if (url.startsWith('/')) {
    try { url = `${new URL(pageUrl).origin}${url}`; } catch { return null; }
  }
  if (!/^https?:\/\//i.test(url)) return null;
  if (url.startsWith('http://')) url = url.replace(/^http:\/\//i, 'https://');
  if (BAD_OG_IMG_RE.test(url)) return null;
  return url;
}

async function fetchEventPageImage(pageUrl) {
  if (!pageUrl || !/^https?:\/\//i.test(pageUrl)) return null;
  if (/instagram\.com|twitter\.com|x\.com|facebook\.com|ticketmaster\.com|seetickets\.com|store\.epic\.leapevent\.tech/i.test(pageUrl)) {
    return null; // JS-shell or WAF 403 — handled at scraper level instead
  }
  try {
    const r = await fetch(pageUrl, {
      headers: { 'User-Agent': BROWSER_UA, Accept: 'text/html,application/xhtml+xml' },
      signal: AbortSignal.timeout(9000),
    });
    if (!r.ok) return null;
    const html = await r.text();
    const candidates = [
      html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1],
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i)?.[1],
      html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i)?.[1],
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i)?.[1],
      html.match(/"image"\s*:\s*"(https?:\/\/[^"]+)"/i)?.[1],
    ];
    for (const c of candidates) {
      const clean = normalizeEventImageUrl(c, pageUrl);
      if (clean) return clean;
    }
  } catch {}
  return null;
}

async function enrichList(events, label, missCache) {
  const targetEvents = FULL_MODE
    ? events
    : events.filter((ev) => !(ev.img && ev.img.startsWith('http')));

  const eventCandidates = targetEvents.map((ev) => ({
    ev,
    people: extractAllAttendingPeople(ev),
  }));

  const uniqueNames = [
    ...new Set(
      eventCandidates
        .flatMap((x) => x.people)
        .filter((name) => FULL_MODE || !missCache[`wiki:${name.toLowerCase()}`])
    ),
  ];

  console.log(
    `[${label}] mode=${FULL_MODE ? 'full' : 'incremental'} | ${targetEvents.length}/${events.length} unchecked | ${uniqueNames.length} uncached participants`
  );

  let updated = 0;
  let espnHits = 0;
  let ogHits = 0;
  let multiPicked = 0;
  let cacheDirty = false;

  // ── TIER 1: WIKIPEDIA ──────────────────────────────────────────────────────
  const wikiMap = uniqueNames.length > 0 ? await batchWikiLookup(uniqueNames) : new Map();
  if (uniqueNames.length > 0) console.log(`  [Tier 1 Wiki] Batch exact hits: ${wikiMap.size}`);

  const toSearch = [];
  const seenSearch = new Set();
  for (const { ev, people } of eventCandidates) {
    for (const p of people.slice(0, 3)) {
      const k = p.toLowerCase();
      if (wikiMap.has(k) || seenSearch.has(k) || (!FULL_MODE && missCache[`wiki:${k}`])) continue;
      seenSearch.add(k);
      toSearch.push({ name: p, sport: ev.sport || 'other' });
    }
  }
  if (toSearch.length > 0) console.log(`  [Tier 1 Wiki] Searching ${toSearch.length} remaining names...`);
  for (const item of toSearch) {
    const hit = await searchWikiPerson(item.name, item.sport);
    if (hit) {
      wikiMap.set(item.name.toLowerCase(), hit);
    } else {
      missCache[`wiki:${item.name.toLowerCase()}`] = TODAY_ISO;
      cacheDirty = true;
    }
  }

  const stillMissing = [];
  for (const { ev, people } of eventCandidates) {
    const matched = people
      .map((name) => ({ name, info: wikiMap.get(name.toLowerCase()) }))
      .filter((x) => Boolean(x.info?.thumb));

    if (matched.length > 0) {
      matched.sort((a, b) => (b.info.views || 0) - (a.info.views || 0));
      const best = matched[0];
      if (matched.length > 1) multiPicked++;
      if (ev.img !== best.info.thumb) {
        ev.img = best.info.thumb;
        updated++;
      }
      continue;
    }

    if (!(ev.img && ev.img.startsWith('http'))) {
      stillMissing.push({ ev, people });
    }
  }

  // ── TIER 2: ESPN OFFICIAL ATHLETE HEADSHOTS ────────────────────────────────
  const espnChecked = new Map();
  for (const item of stillMissing) {
    if (!ESPN_SPORTS.has(item.ev.sport || 'other')) continue;
    for (const person of item.people.slice(0, 2)) {
      const k = person.toLowerCase();
      if (!FULL_MODE && missCache[`espn:${k}`]) continue;
      let headshot = espnChecked.get(k);
      if (headshot === undefined) {
        headshot = await lookupEspnHeadshot(person);
        espnChecked.set(k, headshot);
        if (!headshot) {
          missCache[`espn:${k}`] = TODAY_ISO;
          cacheDirty = true;
        }
        await sleep(100);
      }
      if (headshot) {
        item.ev.img = headshot;
        espnHits++;
        updated++;
        break;
      }
    }
  }
  if (espnHits > 0) console.log(`  [Tier 2 ESPN] Attached ${espnHits} official athlete headshots`);

  // ── TIER 3: OFFICIAL EVENT PAGE OG:IMAGE FALLBACK (Concurrency=8) ──────────
  const needOg = stillMissing
    .map((x) => x.ev)
    .filter((ev) => !(ev.img && ev.img.startsWith('http')) && ev.link && (FULL_MODE || !missCache[`og:${ev.link}`]));

  if (needOg.length > 0) {
    console.log(`  [Tier 3 Page og:image] Checking ${needOg.length} official event pages...`);
    const CONCURRENCY = 8;
    let idx = 0;
    const worker = async () => {
      while (idx < needOg.length) {
        const ev = needOg[idx++];
        const ogImg = await fetchEventPageImage(ev.link);
        if (ogImg) {
          ev.img = ogImg;
          ogHits++;
          updated++;
        } else {
          missCache[`og:${ev.link}`] = TODAY_ISO;
          cacheDirty = true;
        }
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
    console.log(`  [Tier 3 Page og:image] Attached ${ogHits} official organizer images`);
  }

  // ── TIER 3b: PROPAGATE SAME-ORGANIZER SAME-HEADLINER IMAGE (e.g. touring dates where 1 page timed out) ──
  const orgPlayerImg = new Map();
  for (const ev of events) {
    if (ev.img && ev.img.startsWith('http') && ev.source && ev.player) {
      const k = `${ev.source.toLowerCase()}|${ev.player.trim().toLowerCase()}`;
      if (!orgPlayerImg.has(k)) orgPlayerImg.set(k, ev.img);
    }
  }
  let propagated = 0;
  for (const ev of events) {
    if (!(ev.img && ev.img.startsWith('http')) && ev.source && ev.player) {
      const k = `${ev.source.toLowerCase()}|${ev.player.trim().toLowerCase()}`;
      const shared = orgPlayerImg.get(k);
      if (shared) {
        ev.img = shared;
        propagated++;
        updated++;
      }
    }
  }
  if (propagated > 0) console.log(`  [Tier 3b Same-Tour Share] Propagated ${propagated} official organizer images`);

  const withImg = events.filter((e) => e.img && e.img.startsWith('http')).length;
  console.log(
    `[${label}] Updated ${updated} (Wiki+${updated - espnHits - ogHits}, ESPN+${espnHits}, OG+${ogHits}) | Fame-ranked ${multiPicked} -> ${withImg}/${events.length} (${Math.round((withImg / Math.max(1, events.length)) * 100)}%) events have verified photo!`
  );
  return { changed: updated, cacheDirty };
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
