#!/usr/bin/env node
/**
 * fetch-direct-sports.js
 * Pulls verified upcoming Soccer, Basketball, Football, Baseball & Boxing/Other
 * autograph signings and legends events directly from bot-friendly organizer APIs:
 *   1. CraveTheAuto (?format=json Squarespace API — NBA, NFL, MLB, Hockey, Boxing)
 *   2. Superstar Speakers (event-pages-sitemap.xml + JSON-LD — UK Soccer & Boxing Legends)
 *   3. Legends 7 (legends7.co.uk -> TicketTailor JSON-LD — UK Soccer Legends)
 *   4. Palm Beach Autographs (Shopify JSON API — NFL, NBA, MLB, NHL, Boxing)
 *
 * Also repairs any off-by-one Epic/Leap records in data/live-events.json.
 * Merges cleanly into data/live-events.json.
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_FILE = join(__dirname, '../data/live-events.json');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const todayStr = new Date().toISOString().slice(0, 10);

async function fetchText(url, timeoutMs = 10000) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'text/html,application/json,application/xml,*/*;q=0.8' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

function stripHtml(s) {
  return (s || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/#block-[a-z0-9_-]+\s*\{[^}]*\}/gi, ' ')
    .replace(/Follow us on Social Media!\s*/gi, '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/gi, '&')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&rsquo;/gi, '’')
    .replace(/&lsquo;/gi, '‘')
    .replace(/&rdquo;/gi, '”')
    .replace(/&ldquo;/gi, '“')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyByHeadliner(player, rawTitle, meta = '', fallback = null) {
  const head = `${player} ${rawTitle}`;
  // 1. Combat sports: Boxing, UFC, MMA & Pro Wrestling (checked FIRST so Tyson/Mayweather never get tagged basketball)
  if (/\b(wwe|aew|tna|wrestl(?:er|ing)|pro\s+wrestling|boxing|boxer|heavyweight|ufc|mma|mike\s+tyson|floyd\s+mayweather|joe\s+calzaghe|frank\s+bruno|nigel\s+benn|carl\s+froch|leigh\s+wood|gerry\s+cooney|thiago\s+alves|kane\b.*nitro|demolition|victoria\s+professional\s+wrestler)\b/i.test(head)) {
    return 'wrestling';
  }
  // 2. NHL Hockey (check BEFORE soccer/baseball so "New York Rangers" never matches Rangers FC)
  if (/\b(nhl|hockey|new\s+york\s+rangers|boston\s+bruins|minnesota\s+wild|detroit\s+red\s+wings|buffalo\s+sabres|tampa\s+bay\s+lightning|washington\s+capitals|new\s+jersey\s+devils|minnesota\s+north\s+stars|stanley\s+cup|henrik\s+lundqvist|andrei\s+vasilevskiy)\b/i.test(head)) {
    return 'other';
  }
  // 3. Soccer
  if (/\b(soccer|mls|nwsl|premier\s+league|fifa|la\s+liga|serie\s+a|liverpool|manchester\s+united|man\s+utd|arsenal|everton|newcastle|celtic\s+fc|rangers\s+fc|glasgow\s+rangers|aston\s+villa|ryan\s+giggs|bryan\s+robson|tony\s+adams|steven\s+gerrard|david\s+beckham|graeme\s+souness|john\s+hartson)\b/i.test(head)) {
    return 'soccer';
  }
  // 3. Celebrities / Actors / Musicians
  if (/\b(cuba\s+gooding|brian\s+baumgartner|the\s+office|brian\s+kilmeade|dure\s+fishan|lou\s+gramm|album\s+signing|comic\s+con|fan\s+expo)\b/i.test(head)) {
    return 'celeb';
  }
  // 4. Books & Author Readings
  if (/\b(book\s+signing|reading\s+conversation|author\s+talk|bestselling\s+author)\b/i.test(head)) {
    return 'book';
  }
  // 5. Basketball (check explicit basketball/NBA headliners & teams)
  if (/\b(nba|wnba|basketball|bulls|lakers|celtics|knicks|76ers|sixers|nuggets|pistons|nets|heat|warriors|bucks|spurs|slam\s+dunk|wildcats|terrapins|dennis\s+rodman|allen\s+iverson|kevin\s+mchale|robert\s+parish|will\s+perdue|cedric\s+maxwell|dee\s+brown|kenny\s+anderson|derek\s+anderson|joe\s+smith|trevon\s+brazile)\b/i.test(head)) {
    return 'basketball';
  }
  // 6. Baseball (check explicit MLB headliners & teams)
  if (/\b(mlb|baseball|world\s+series|red\s+sox|white\s+sox|yankees|mets|dodgers|cardinals|orioles|phillies|braves|cubs|twins|marlins|tigers|mariners|brewers|pirates|athletics|indians|guardians|astros|blue\s+jays|sammy\s+sosa|alan\s+ashby|mickey\s+tettleton|tippy\s+martinez|tino\s+martinez|darryl\s+strawberry|dwight\s+gooden|andruw\s+jones|tyler\s+glasnow|jeff\s+conine|keith\s+hernandez|mike\s+devereaux|doug\s+mientkiewicz|willie\s+mcgee|jim\s+edmonds|len\s+barker|julian\s+taverez|payton\s+tolle|roger\s+mcdowell|tim\s+leary|craig\s+monroe|sam\s+antonacci|ron\s+karkovice|terry\s+steinbach|tim\s+mayza|justin\s+morneau|bill\s+madlock|jonny\s+gomes|bob\s+stanley)\b/i.test(head)) {
    return 'baseball';
  }
  // 7. American Football (NFL / NCAA)
  if (/\b(nfl|football|super\s+bowl|patriots|pat\s+the\s+patriot|bears|eagles|dolphins|bills|ravens|vikings|broncos|seahawks|49ers|raiders|giants|commanders|redskins|packers|cowboys|steelers|chiefs|saints|texans|ucla\s+bruins\s+football|drew\s+bree+s|santana\s+moss|terry\s+bradshaw|adam\s+vinatieri|donovan\s+mcnabb|kam\s+chancellor|jim\s+kelly|thurman\s+thomas|zach\s+thomas|lamar\s+miller|ronnie\s+brown|chuck\s+foreman|ed\s+mcaffrey|bill\s+romanowski|montez\s+sweat|nnamdi\s+madubuike|trent\s+pearman)\b/i.test(head)) {
    return 'football';
  }
  // 8. Hockey / NHL -> other sports
  if (/\b(nhl|hockey|bruins|rangers|wild|red\s+wings|sabres|lightning|capitals|devils|north\s+stars|stanley\s+cup)\b/i.test(head)) {
    return 'other';
  }
  // 9. Generic multi-sport card shows without a specific single-sport headliner -> other
  if (/^(fort smith arkansas card show|the boston-dedham show|methuen cardshow|mainely card shows)$/i.test(player.trim())) {
    return 'other';
  }
  // 10. Fall back to metadata tags only when headliner didn't match
  if (meta) {
    if (/\b(wrestling|wwe|boxing|ufc|mma)\b/.test(meta)) return 'wrestling';
    if (/\b(soccer|mls|nwsl|premier league|fifa|la liga|serie a)\b/.test(meta)) return 'soccer';
    if (/\b(nba|wnba|basketball)\b/.test(meta)) return 'basketball';
    if (/\b(mlb|baseball)\b/.test(meta)) return 'baseball';
    if (/\b(nfl|football)\b/.test(meta)) return 'football';
    if (/\b(nhl|hockey|tennis)\b/.test(meta)) return 'other';
  }
  return fallback;
}

function titleCase(str) {
  const KEEP_UPPER = new Set(['II', 'III', 'IV', 'JR', 'JR.', 'NBA', 'NFL', 'MLB', 'NHL', 'UFC', 'MMA', 'WWE', 'FC', 'UK', 'USA', 'AJ', 'DJ']);
  return str
    .split(/\s+/)
    .map((w) => {
      const clean = w.toUpperCase();
      if (KEEP_UPPER.has(clean)) return clean;
      if (/^[A-Z]'[A-Z]/i.test(w)) return w[0].toUpperCase() + "'" + w[2].toUpperCase() + w.slice(3).toLowerCase();
      if (w.includes('-')) return w.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join('-');
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    })
    .join(' ');
}

async function mapConcurrent(items, limit, fn) {
  const out = [];
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const i = idx++;
      try {
        const res = await fn(items[i], i);
        if (res) out.push(res);
      } catch {}
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

// ── 1. CRAVE THE AUTO (Squarespace JSON API) ──────────────────────────────────
async function fetchCraveTheAutoJSON() {
  const events = [];
  try {
    const text = await fetchText('https://www.cravetheauto.com/autograph-appearances?format=json', 15000);
    const j = JSON.parse(text);
    const list = j.upcoming || [];

    for (const item of list) {
      if (!item.startDate || !item.fullUrl) continue;
      const date = new Date(item.startDate).toISOString().slice(0, 10);
      if (date < todayStr) continue;

      const tags = (item.tags || []).map((t) => t.toLowerCase());
      const cats = (item.categories || []).map((c) => c.toLowerCase());
      const meta = [...tags, ...cats].join(' ');
      const rawTitle = stripHtml(item.title).replace(/\bDrew Breees\b/gi, 'Drew Brees');
      const bodyText = stripHtml(item.body || item.excerpt || '');
      const loc = item.location || {};

      let player = rawTitle;
      let evTitle = 'Public Autograph Signing';
      if (rawTitle.includes('|')) {
        const [left, right] = rawTitle.split('|').map((s) => s.trim());
        evTitle = left;
        // Take first 1–2 headline names nicely formatted
        const names = right
          .split(/,|&|\band\b/i)
          .map((s) => s.replace(/\b(Philadelphia 76ers|Miami Dolphins|Washington Redskins|New Jersey Nets|Detroit Pistons|Chicago Bulls|Boston Celtics|Denver Nuggets|Maryland Terrapins|Kentucky Wildcats|NBA|NFL|MLB|NHL|UFC|MMA|Great|Legend|Hall of Fame|Slam Dunk Champ|Many More TBA|More)\b.*$/gi, '').trim())
          .filter((s) => s.length >= 4 && s.length <= 36 && !/^\d/.test(s) && !/more|tba/i.test(s));
        if (names.length >= 2) {
          player = `${titleCase(names[0])} & ${titleCase(names[1])}`;
        } else if (names.length === 1) {
          player = titleCase(names[0]);
        } else {
          player = left;
        }
      } else {
        const m = rawTitle.match(/^([A-Z0-9.'\-\s]{4,34}?)\s+(?:Chicago|Detroit|Denver|Maryland|Kentucky|Boston|New York|Los Angeles|Philadelphia|Miami|Texas|Houston|Dallas|Minnesota|Seattle|Atlanta|Cleveland|Pittsburgh|San Francisco|Buffalo|Tampa|Florida|Green Bay|NBA|NFL|MLB|NHL|MLS|Soccer|Hall of Fame|Former|Great|Legend|Super Bowl|World Series|All-Star)/);
        if (m) {
          player = titleCase(m[1].trim());
          evTitle = rawTitle.slice(m[1].length).trim() + ' — Public Autograph Signing';
        } else if (rawTitle === rawTitle.toUpperCase()) {
          player = titleCase(rawTitle);
        }
      }

      const sport = classifyByHeadliner(player, rawTitle, meta, null);
      if (!sport) continue;

      // Extract city
      let city = '';
      if (loc.addressLine2) {
        const cm = loc.addressLine2.match(/([A-Za-z.\s]+,\s*[A-Z]{2})/);
        if (cm) city = cm[1].trim();
      }
      if (!city && loc.city) city = [loc.city, loc.state].filter(Boolean).join(', ');
      if (!city) {
        const em = bodyText.match(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?),\s*([A-Z]{2})\b/);
        if (em) city = `${em[1]}, ${em[2]}`;
      }
      const venue = stripHtml(loc.addressTitle || loc.addressLine1 || '') || city || 'Public Signing Venue';

      events.push({
        id: 'cta_' + (item.urlId || `${date}_${player.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`).slice(0, 58),
        player,
        title: evTitle,
        sport,
        date,
        venue,
        city,
        link: `https://www.cravetheauto.com${item.fullUrl}`,
        notes: (bodyText || rawTitle).slice(0, 260),
        source: 'cravetheauto.com',
        addedAt: todayStr,
      });
    }
  } catch (e) {
    console.warn('CraveTheAuto JSON failed:', e.message);
  }
  return events;
}

// ── 2. SUPERSTAR SPEAKERS (UK Soccer & Boxing Legends via XML Sitemap) ───────
async function fetchSuperstarSpeakers() {
  try {
    const xml = await fetchText('https://www.superstarspeakers.co.uk/event-pages-sitemap.xml', 12000);
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
    // Filter for 2027 or Dec 2026 events, prioritizing soccer legends
    const candidates = locs
      .filter((u) => /2027|december-2026|dec-2026/i.test(u))
      .filter((u) => !/darts|phil-taylor|phil-the-power|snooker|cricket/i.test(u))
      .slice(0, 40);

    const events = await mapConcurrent(candidates, 8, async (url) => {
      const page = await fetchText(url, 8000);
      const ldMatches = [...page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
      let evObj = null;
      for (const m of ldMatches) {
        try {
          const parsed = JSON.parse(m[1]);
          const arr = Array.isArray(parsed) ? parsed : [parsed];
          const found = arr.find((x) => x && x['@type'] === 'Event');
          if (found) { evObj = found; break; }
        } catch {}
      }
      if (!evObj || !evObj.startDate) return null;
      const date = evObj.startDate.slice(0, 10);
      if (date < todayStr) return null;

      const rawName = stripHtml(evObj.name || '');
      const desc = stripHtml(evObj.description || '');
      const venue = stripHtml(evObj.location?.name || 'UK Event Venue');
      let city = stripHtml(evObj.location?.address?.addressLocality || '');
      if (!city) {
        const addr = stripHtml(evObj.location?.address?.streetAddress || '');
        const parts = addr.split(',').map((s) => s.trim()).filter(Boolean);
        city = parts[parts.length - 2] || parts[0] || '';
      }
      if (!city) {
        // Strip team names (e.g. "liverpool-legends", "manchester-united-legends") so we extract the actual host city
        const strippedSlug = url
          .split('/')
          .pop()
          .replace(/(liverpool|manchester-united|man-utd|newcastle|everton|arsenal|aston-villa|leeds)-legends?/gi, '');
        const slugCity = strippedSlug.match(/(?:^|-)(manchester|liverpool|london|chester|belfast|edinburgh|cardiff|swansea|bristol|nottingham|northampton|hull|bradford|harrogate|blackpool|huddersfield|mansfield|warrington|wigan|wrexham|colchester|doncaster|chesterfield|bournemouth|brentford|burnley|maidstone|shrewsbury|newcastle|wexford|dublin|limerick|runcorn|st-helens|portsmouth|norwich|crewe|haydock|daventry)(?:-|$)/i);
        if (slugCity) city = titleCase(slugCity[1].replace(/-/g, ' '));
      }
      if (city && !/(uk|united kingdom|england|scotland|wales|ireland)/i.test(city)) {
        city += /wexford|dublin|limerick/i.test(city) ? ', Ireland' : ', UK';
      }

      const isCombat = /calzaghe|froch|leigh wood|nigel benn|frank bruno|boxing/i.test(rawName + ' ' + desc);
      const isOtherSport = /offiah|rugby/i.test(rawName + ' ' + desc);
      const sport = isCombat ? 'wrestling' : isOtherSport ? 'other' : 'soccer';

      const player = rawName
        .replace(/^An (?:Evening|Audience) With\s+/i, '')
        .replace(/^Boxing Legend\s+/i, '')
        .replace(/\s*[-–|,]\s*(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|\d{1,2}(?:st|nd|rd|th)?).*$/i, '')
        .trim();

      const slug = url.split('/').pop();
      return {
        id: 'ss_' + slug.replace(/[^a-z0-9]+/g, '_').slice(0, 56),
        player: player || rawName,
        title: rawName,
        sport,
        date,
        time: evObj.startDate.includes('T') ? evObj.startDate.slice(11, 16) : '18:00',
        venue,
        city: city || 'United Kingdom',
        link: url,
        notes: (desc || `${rawName} — Live on-stage interview, Q&A, professional photo opportunity & autograph signing.`).slice(0, 260),
        source: 'superstarspeakers.co.uk',
        addedAt: todayStr,
      };
    });

    return events;
  } catch (e) {
    console.warn('Superstar Speakers failed:', e.message);
    return [];
  }
}

// ── 3. LEGENDS 7 (UK Soccer Legends via TicketTailor) ────────────────────────
async function fetchLegends7() {
  try {
    const html = await fetchText('https://legends7.co.uk/events/', 10000);
    const ttUrls = [...new Set([...html.matchAll(/https?:\/\/(?:www\.)?tickettailor\.com\/events\/legends72\/\d+/gi)].map((m) => m[0]))];
    return await mapConcurrent(ttUrls, 6, async (url) => {
      const page = await fetchText(url, 8000);
      const ldMatches = [...page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
      let evObj = null;
      for (const m of ldMatches) {
        try {
          const parsed = JSON.parse(m[1]);
          if (parsed && parsed['@type'] === 'Event') { evObj = parsed; break; }
        } catch {}
      }
      if (!evObj || !evObj.startDate) return null;
      const date = evObj.startDate.slice(0, 10);
      if (date < todayStr) return null;
      const rawName = stripHtml(evObj.name || '');
      const desc = stripHtml(evObj.description || '');
      const venue = stripHtml(evObj.location?.name || 'UK Venue');
      const cityRaw = stripHtml(evObj.location?.address?.addressLocality || evObj.location?.address?.addressRegion || 'United Kingdom');
      const city = /uk|united kingdom/i.test(cityRaw) ? cityRaw : `${cityRaw}, UK`;
      const player = rawName.replace(/^An (?:Evening|Audience) With\s+/i, '').trim();
      return {
        id: 'l7_' + url.split('/').pop(),
        player,
        title: rawName,
        sport: 'soccer',
        date,
        time: evObj.startDate.includes('T') ? evObj.startDate.slice(11, 16) : '18:15',
        venue,
        city,
        link: url,
        notes: (desc || `${rawName} — Sporting dinner with meet & greet, photos and autographs.`).slice(0, 260),
        source: 'legends7.co.uk',
        addedAt: todayStr,
      };
    });
  } catch (e) {
    console.warn('Legends 7 failed:', e.message);
    return [];
  }
}

// ── 4. PALM BEACH AUTOGRAPHS (Shopify JSON API) ──────────────────────────────
async function fetchPalmBeachAutographs() {
  const events = [];
  const months = { jan:'01',feb:'02',mar:'03',apr:'04',may:'05',jun:'06',jul:'07',aug:'08',sep:'09',oct:'10',nov:'11',dec:'12' };
  try {
    const text = await fetchText('https://www.palmbeachautographs.com/collections/signings/products.json?limit=250', 10000);
    const j = JSON.parse(text);
    for (const p of j.products || []) {
      const title = stripHtml(p.title);
      if (/authentication event|jsa|mail.?in only/i.test(title)) continue;
      const body = stripHtml(p.body_html || '');
      const dm = (title + ' ' + body).match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(202\d)?\b/i);
      if (!dm) continue;
      const mo = months[dm[1].toLowerCase().slice(0, 3)];
      const day = dm[2].padStart(2, '0');
      const curMo = new Date().getMonth() + 1;
      const curYr = new Date().getFullYear();
      const yr = dm[3] || (Number(mo) < curMo ? String(curYr + 1) : String(curYr));
      const date = `${yr}-${mo}-${day}`;
      if (date < todayStr) continue;

      const playerMatch = title.match(/^([A-Z][A-Z.'\-\s]{2,28}?)\s+(?:Buffalo|Tampa|Miami|Florida|Philadelphia|Washington|Commanders|Boxing|UFC|In-Store|In-Person|New|Los|Chicago)/i);
      const player = playerMatch ? titleCase(playerMatch[1].trim()) : titleCase(title.split(' - ')[0].trim());

      const fullText = `${title} ${body}`;
      let sport = 'other';
      if (/boxing|ufc|mma|mike\s+tyson|gerry\s+cooney|thiago\s+alves/i.test(fullText)) sport = 'wrestling';
      else if (/76ers|nba|basketball/i.test(fullText)) sport = 'basketball';
      else if (/bills|dolphins|commanders|redskins|nfl|football/i.test(fullText)) sport = 'football';
      else if (/marlins|mlb|baseball|world series/i.test(fullText)) sport = 'baseball';
      else if (/soccer|mls/i.test(fullText)) sport = 'soccer';

      let city = 'Wellington, FL';
      if (/tampa|brandon/i.test(fullText)) city = 'Tampa, FL';
      else if (/nashville|green hills/i.test(fullText)) city = 'Nashville, TN';
      else if (/hobby card show|miami|fort lauderdale/i.test(fullText)) city = 'Miami, FL';

      let venue = 'Palm Beach Autographs';
      if (/international plaza/i.test(fullText)) venue = 'International Plaza';
      else if (/brandon exchange/i.test(fullText)) venue = 'Brandon Exchange';
      else if (/hobby card show/i.test(fullText)) venue = 'The Hobby Card Show';
      else if (/green hills/i.test(fullText)) venue = 'The Mall at Green Hills';

      const price = p.variants?.[0]?.price ? `From $${Math.round(Number(p.variants[0].price))}` : undefined;

      events.push({
        id: 'pba_' + p.handle.replace(/[^a-z0-9]+/g, '_').slice(0, 55),
        player,
        title: title.slice(0, 95),
        sport,
        date,
        venue,
        city,
        price,
        link: `https://www.palmbeachautographs.com/products/${p.handle}`,
        notes: body.slice(0, 260),
        source: 'palmbeachautographs.com',
        addedAt: todayStr,
      });
    }
  } catch (e) {
    console.warn('Palm Beach Autographs failed:', e.message);
  }
  return events;
}

// ── REPAIR EPIC/LEAP OFF-BY-ONE IN EXISTING DATA ─────────────────────────────
function normAlphaNum(s) {
  return (s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}
function humanizeSlug(slug) {
  return slug
    .replace(/^teamup-/i, 'TeamUp - ')
    .split('-')
    .filter(Boolean)
    .map((w) => (/^(wwe|nba|nfl|mlb|vip|aj|cm|imp)$/i.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}
function repairEpicEvents(events) {
  const epicRe = /^https?:\/\/store\.epic\.leapevent\.tech\/([^/]+)\/(\d{4})\/([^/?#]+)/i;
  const groups = new Map();
  events.forEach((ev, idx) => {
    const m = (ev.link || '').match(epicRe);
    if (!m) return;
    const key = `${m[1].toLowerCase()}/${m[2]}`;
    const arr = groups.get(key) || [];
    arr.push({ idx, talentSlug: m[3].toLowerCase(), ev });
    groups.set(key, arr);
  });

  let fixed = 0;
  for (const [, items] of groups) {
    const pool = new Map();
    for (const { ev } of items) {
      const clean = stripHtml(ev.player);
      const n = normAlphaNum(clean);
      if (n) pool.set(n, { player: clean, img: ev.img });
    }
    for (const { idx, talentSlug, ev } of items) {
      const sNorm = normAlphaNum(talentSlug);
      const pNorm = normAlphaNum(stripHtml(ev.player));
      if (pNorm === sNorm) continue;
      const match = pool.get(sNorm);
      if (match) {
        events[idx].player = match.player;
        if (match.img) events[idx].img = match.img;
        else delete events[idx].img;
      } else {
        events[idx].player = humanizeSlug(talentSlug);
        delete events[idx].img;
      }
      fixed++;
    }
  }
  return fixed;
}

async function main() {
  console.log('Fetching direct sports signing sources...');
  const [cta, ss, l7, pba] = await Promise.all([
    fetchCraveTheAutoJSON(),
    fetchSuperstarSpeakers(),
    fetchLegends7(),
    fetchPalmBeachAutographs(),
  ]);

  console.log(`  CraveTheAuto JSON: ${cta.length}`);
  console.log(`  Superstar Speakers: ${ss.length}`);
  console.log(`  Legends 7: ${l7.length}`);
  console.log(`  Palm Beach Autographs: ${pba.length}`);

  let existing = [];
  if (existsSync(DATA_FILE)) {
    const parsed = JSON.parse(readFileSync(DATA_FILE, 'utf8'));
    existing = Array.isArray(parsed.events) ? parsed.events : [];
  }

  // Repair Epic off-by-one directly in live-events.json
  const repaired = repairEpicEvents(existing);
  if (repaired > 0) console.log(`  Repaired ${repaired} shifted Epic/Leap entries in live-events.json`);

  // Merge: preserve existing img & addedAt when link matches
  const existingByLink = new Map(existing.map((e) => [e.link, e]));
  const incoming = [...cta, ...ss, ...l7, ...pba];

  const byLink = new Map();
  // Keep valid upcoming existing events first
  for (const e of existing) {
    if (!e.date || e.date < todayStr) continue;
    if (e.link) byLink.set(e.link, e);
  }
  // Upsert fresh direct-source events
  let added = 0;
  for (const e of incoming) {
    if (!e.link || !e.date || e.date < todayStr) continue;
    const prev = existingByLink.get(e.link);
    if (prev) {
      byLink.set(e.link, {
        ...prev,
        ...e,
        addedAt: prev.addedAt || e.addedAt,
        img: prev.img || e.img,
      });
    } else {
      byLink.set(e.link, e);
      added++;
    }
  }

  const finalEvents = [...byLink.values()].map((ev) => {
    // Re-verify category on every record so Eventbrite/SerpAPI/direct sources never misclassify
    const verified = classifyByHeadliner(ev.player || '', ev.title || '', '', ev.sport || 'other');
    const cleanNotes = ev.notes ? stripHtml(ev.notes) : ev.notes;
    return { ...ev, sport: verified || ev.sport || 'other', notes: cleanNotes };
  });
  const bySport = {};
  for (const e of finalEvents) bySport[e.sport] = (bySport[e.sport] || 0) + 1;

  writeFileSync(
    DATA_FILE,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        count: finalEvents.length,
        events: finalEvents,
      },
      null,
      2
    ) + '\n'
  );

  console.log(`\nMerged live-events.json: ${finalEvents.length} total (+${added} new)`);
  console.log('Breakdown by sport:', bySport);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
