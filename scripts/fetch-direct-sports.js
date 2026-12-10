#!/usr/bin/env node
/**
 * fetch-direct-sports.js
 * Pulls verified upcoming Soccer (UK/EU), Basketball, Baseball, Football,
 * Wrestling/Boxing, Celebrity, Talks/Books & Sports Card Shows directly from
 * 11 bot-friendly organizer APIs, Shopify stores, sitemaps & JSON-LD feeds:
 *   1. CraveTheAuto (?format=json Squarespace API — US NBA/NFL/MLB/NHL/Boxing)
 *   2. Superstar Speakers FULL Dec 2026–2027 Sitemap (UK/Ireland Soccer & Boxing Legends)
 *   3. Legends 7 (UK Soccer Legends via TicketTailor JSON-LD)
 *   4. Palm Beach Autographs (Shopify JSON — US NBA/NFL/MLB/NHL/Boxing/UFC)
 *   5. Fan HQ (Shopify JSON — Minnesota NFL/NBA/MLB/NHL In-Person Signings)
 *   6. Prime Time Sports & Framing (Shopify JSON — Ohio NBA/NFL/MLB/WWE/Celeb In-Person)
 *   7. Grand Slam Collectibles (Shopify JSON — NY MLB/NHL Public Signings)
 *   8. Epic / Leap Event Technology DIRECT SSR Crawl (2026–2027 WWE, FAN EXPO, Comic-Cons)
 *   9. Eventbrite Multi-Country JSON-LD (UK, Spain, Italy, Germany & USA — strictly filtered)
 *  10. Collect-A-Con 2027 & London Film & Comic Con UK (WordPress API / HTML)
 *  11. Sports Collectors Digest US Show Calendar (250+ dated US sports card & autograph shows)
 *
 * Also repairs any off-by-one Epic/Leap records & audits sport categories across live-events.json.
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_FILE = join(__dirname, '../data/live-events.json');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const todayStr = new Date().toISOString().slice(0, 10);
const MONTHS = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchText(url, timeoutMs = 12000) {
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

function titleCase(str) {
  const KEEP_UPPER = new Set(['II', 'III', 'IV', 'JR', 'JR.', 'NBA', 'NFL', 'MLB', 'NHL', 'UFC', 'MMA', 'WWE', 'FC', 'UK', 'USA', 'AJ', 'DJ', 'TCG']);
  return (str || '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const clean = w.toUpperCase();
      if (KEEP_UPPER.has(clean)) return clean;
      if (/^[A-Z]'[A-Z]/i.test(w)) return w[0].toUpperCase() + "'" + w[2].toUpperCase() + w.slice(3).toLowerCase();
      if (w.includes('-')) return w.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join('-');
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    })
    .join(' ');
}

function parseMonthDayYear(text) {
  if (!text) return null;
  // Numeric MM/DD/YY or MM/DD/YYYY
  const numM = text.match(/\b(\d{1,2})\/(\d{1,2})\/(202[6-9]|2[6-9])\b/);
  if (numM) {
    const yr = numM[3].length === 2 ? `20${numM[3]}` : numM[3];
    const mo = numM[1].padStart(2, '0');
    const day = numM[2].padStart(2, '0');
    if (Number(mo) >= 1 && Number(mo) <= 12 && Number(day) >= 1 && Number(day) <= 31) {
      return `${yr}-${mo}-${day}`;
    }
  }
  // Named month: December 12, 2026 or Jan 16 2027 or Saturday, December 12
  const dm = text.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:[-–]\d{1,2})?,?\s*(202[6-9])?\b/i);
  if (!dm) return null;
  const mo = MONTHS[dm[1].toLowerCase().slice(0, 3)];
  if (!mo) return null;
  const day = dm[2].padStart(2, '0');
  const now = new Date();
  const curMo = now.getMonth() + 1;
  const curYr = now.getFullYear();
  let yr = dm[3];
  if (!yr) {
    yr = Number(mo) < curMo ? String(curYr + 1) : String(curYr);
  }
  return `${yr}-${mo}-${day}`;
}

function classifyByHeadliner(player, rawTitle, meta = '', fallback = null) {
  const head = `${player} ${rawTitle}`;
  // 1. Combat sports: Boxing, UFC, MMA & Pro Wrestling
  if (/\b(wwe|aew|tna|wrestl(?:er|ing)|pro\s+wrestling|boxing|boxer|heavyweight|ufc|mma|mike\s+tyson|floyd\s+mayweather|joe\s+calzaghe|frank\s+bruno|nigel\s+benn|carl\s+froch|carl\s+frampton|leigh\s+wood|gerry\s+cooney|thiago\s+alves|bill\s+goldberg|ted\s+dibiase|jerry\s+lawler|kane\b.*nitro|demolition|victoria\s+professional\s+wrestler)\b/i.test(head)) {
    return 'wrestling';
  }
  // 2. NHL Hockey (check BEFORE soccer so "New York Rangers" never matches Rangers FC)
  if (/\b(nhl|hockey|new\s+york\s+rangers|boston\s+bruins|minnesota\s+wild|detroit\s+red\s+wings|buffalo\s+sabres|tampa\s+bay\s+lightning|washington\s+capitals|new\s+jersey\s+devils|minnesota\s+north\s+stars|stanley\s+cup|henrik\s+lundqvist|andrei\s+vasilevskiy|billy\s+smith|dino\s+ciccarelli|grace\s+zumwinkle|jesper\s+wallstedt|joel\s+eriksson\s+ek|ilya\s+mikheyev|moritz\s+seider|tage\s+thompson|gerry\s+cheevers|terry\s+o'reilly|theo\s+fleury|jeremy\s+roenick|ed\s+belfour|chris\s+chelios|bobby\s+hull)\b/i.test(head)) {
    return 'hockey';
  }
  // 2b. Rugby / Motorsports -> other sports
  if (/\b(rugby|\brfc\b|shane\s+williams|james\s+hook|lee\s+byrne|nascar|richard\s+petty)\b/i.test(head)) {
    return 'other';
  }
  // 3. Soccer / Football (Europe & MLS)
  if (/\b(soccer|mls|nwsl|premier\s+league|fifa|la\s+liga|laliga|elpartidazo|el\s+cl[aá]sico|serie\s+a|bundesliga|champions\s+league|liverpool|manchester\s+united|man\s+utd|arsenal|everton|newcastle|celtic\s+(?:fc|legend)|rangers\s+(?:fc|legend)|glasgow\s+rangers|aston\s+villa|villa\s+legends|leeds\s+united|chelsea\s+legends|tottenham|spurs\s+legends|west\s+ham|sunderland\s+legends|football\s+legend|ni\s+legends|northern\s+ireland.*legends|ryan\s+giggs|bryan\s+robson|tony\s+adams|steven\s+gerrard|david\s+beckham|graeme\s+souness|john\s+hartson|liam\s+brady|alan\s+smith|eric\s+cantona|dwight\s+yorke|andy\s+cole|yorke\s*(?:&|and)\s*cole|henrik\s+larsson|sean\s+dyche|dani\s+carvajal|razor\s+ruddock|neil\s+ruddock|paul\s+gascoigne|paul\s+merson|matt\s+le\s+tissier|robbie\s+fowler|jamie\s+carragher|peter\s+schmeichel|roy\s+keane|gary\s+neville|ian\s+rush|kenny\s+dalglish|john\s+barnes|jan\s+molby|jan\s+mølby|bruce\s+grobbelaar|glenn\s+hoddle|ossie\s+ardiles|steve\s+perryman|chris\s+waddle|ricky\s+villa|steve\s+bruce|gary\s+pallister|david\s+may|clayton\s+blackmore|tony\s+cottee|julian\s+dicks|frank\s+mcavennie|duncan\s+ferguson|rickie\s+lambert|harry\s+redknapp|geoff\s+hurst|gerry\s+armstrong|david\s+healy|steven\s+davis|carles\s+puyol|eden\s+hazard|f[uú]tbol|calcio|fu[sß]ball|autogrammstunde|firma\s+de\s+aut[oó]grafos)\b/i.test(head)) {
    return 'soccer';
  }
  // 4. Celebrities / Actors / Musicians / Comic-Cons
  if (/\b(cuba\s+gooding|brian\s+baumgartner|the\s+office|brian\s+kilmeade|dure\s+fishan|lou\s+gramm|album\s+signing|comic\s*con|fan\s+expo|anime\s+con|charlie\s+brown|peppermint\s+patty|collect-a-con|film\s+&\s+comic)\b/i.test(head)) {
    return 'celeb';
  }
  // 5. Books, Talks, Adventurers & Broadcasters (check BEFORE fallback so UK broadcasters like Ben Fogle never inherit soccer!)
  if (/\b(book\s+signing|reading\s+conversation|author\s+talk|bestselling\s+author|firma\s+de\s+libros|firma\s+copie|lesung|signierstunde|ben\s+fogle|adventurer|broadcaster|explorer|outdoor\s+experience|expedition|historian)\b/i.test(head)) {
    return 'book';
  }
  // 6. Basketball (NBA / WNBA / NCAA)
  if (/\b(nba|wnba|basketball|baloncesto|basket\b|bulls|lakers|celtics|knicks|76ers|sixers|nuggets|pistons|nets|heat|warriors|bucks|spurs|cavaliers|timberwolves|slam\s+dunk|wildcats|terrapins|dennis\s+rodman|dwight\s+howard|muggsy\s+bogues|matas\s+buzelis|michael\s+cooper|randy\s+brown|sophie\s+cunningham|scottie\s+pippen|toni\s+kukoc|horace\s+grant|dominique\s+wilkins|shawn\s+kemp|gary\s+payton|clyde\s+drexler|julius\s+erving|isiah\s+thomas|ben\s+wallace|vince\s+carter|tracy\s+mcgrady|paul\s+pierce|kevin\s+garnett|ray\s+allen|dirk\s+nowitzki|dwyane\s+wade|caitlin\s+clark|angel\s+reese|paige\s+bueckers|allen\s+iverson|kevin\s+mchale|robert\s+parish|will\s+perdue|cedric\s+maxwell|dee\s+brown|kenny\s+anderson|derek\s+anderson|joe\s+smith|trevon\s+brazile|evan\s+mobley|larry\s+bird|austin\s+reaves|ralph\s+sampson|rick\s+barry|rudy\s+tomjanovich|kiki\s+vandeweghe|mike\s+newlin|allen\s+leavell|nate\s+archibald)\b/i.test(head)) {
    return 'basketball';
  }
  // 7. Baseball (MLB)
  if (/\b(mlb|baseball|world\s+series|red\s+sox|white\s+sox|yankees|mets|dodgers|cardinals|orioles|phillies|braves|cubs|twins|marlins|tigers|mariners|brewers|pirates|athletics|indians|guardians|astros|blue\s+jays|sammy\s+sosa|alan\s+ashby|mickey\s+tettleton|tippy\s+martinez|tino\s+martinez|darryl\s+strawberry|dwight\s+gooden|andruw\s+jones|tyler\s+glasnow|jeff\s+conine|keith\s+hernandez|mike\s+devereaux|doug\s+mientkiewicz|willie\s+mcgee|jim\s+edmonds|len\s+barker|julian\s+taverez|payton\s+tolle|roger\s+mcdowell|tim\s+leary|craig\s+monroe|sam\s+antonacci|ron\s+karkovice|terry\s+steinbach|tim\s+mayza|justin\s+morneau|bill\s+madlock|jonny\s+gomes|bob\s+stanley|mariano\s+rivera|carlos\s+baerga|wade\s+boggs|joe\s+mauer|carlos\s+beltran|andre\s+dawson|nelson\s+cruz|george\s+bell|shawon\s+dunston|george\s+foster|steve\s+garvey|denny\s+mclain|ryne\s+sandberg|fergie\s+jenkins|ozzie\s+guillen|frank\s+thomas|paul\s+konerko)\b/i.test(head)) {
    return 'baseball';
  }
  // 8. American Football (NFL / NCAA)
  if (/\b(nfl|super\s+bowl|patriots|pat\s+the\s+patriot|chicago\s+bears|eagles|dolphins|bills|ravens|vikings|broncos|seahawks|49ers|raiders|new\s+york\s+giants|commanders|redskins|packers|cowboys|steelers|chiefs|saints|texans|browns|bengals|ucla\s+bruins\s+football|drew\s+bree+s|santana\s+moss|terry\s+bradshaw|adam\s+vinatieri|donovan\s+mcnabb|kam\s+chancellor|jim\s+kelly|thurman\s+thomas|zach\s+thomas|lamar\s+miller|ronnie\s+brown|chuck\s+foreman|ed\s+mcaffrey|bill\s+romanowski|montez\s+sweat|nnamdi\s+madubuike|trent\s+pearman|adrian\s+peterson|brett\s+favre|dallas\s+turner|will\s+reichard|antoine\s+winfield|clay\s+matthews|braylon\s+edwards|carson\s+schwesinger|chris\s+henry|devin\s+bush|barry\s+sanders|andre\s+johnson|terrell\s+davis|neil\s+smith|michael\s+turner|manti\s+te'o|mike\s+rozier|trinidad\s+chambliss|mike\s+alstott|ronde\s+barber|bobby\s+bell|jim\s+covert|eric\s+dickerson|wayne\s+chrebet|antonio\s+freeman|steve\s+fuller|mike\s+brown|luther\s+burden|greg\s+rousseau|brian\s+urlacher|devin\s+hester|dan\s+hampton|richard\s+dent|jim\s+mcmahon)\b/i.test(head)) {
    return 'football';
  }
  // 9. Generic multi-sport card shows -> cardshows
  if (/\b(card\s*show|sportscards?\s+(?:and|&)?\s*memorabilia|collectibles?\s+show|trading\s+card\s+show|front\s+row\s+card\s+show|boston-dedham\s+show|methuen\s+cardshow|mainely\s+card)\b/i.test(head)) {
    return 'cardshows';
  }
  // 10. Fall back to metadata tags
  if (meta) {
    if (/\b(wrestling|wwe|boxing|ufc|mma)\b/.test(meta)) return 'wrestling';
    if (/\b(soccer|mls|nwsl|premier league|fifa|la liga|serie a)\b/.test(meta)) return 'soccer';
    if (/\b(nba|wnba|basketball)\b/.test(meta)) return 'basketball';
    if (/\b(mlb|baseball)\b/.test(meta)) return 'baseball';
    if (/\b(nfl|football)\b/.test(meta)) return 'football';
    if (/\b(nhl|hockey)\b/.test(meta)) return 'hockey';
    if (/\b(tennis|rugby)\b/.test(meta)) return 'other';
  }
  return fallback;
}

async function mapConcurrent(items, limit, fn) {
  const out = [];
  let idx = 0;
  async function worker() {
    while (idx < items.length) {
      const i = idx++;
      try {
        const res = await fn(items[i], i);
        if (Array.isArray(res)) out.push(...res);
        else if (res) out.push(res);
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
        const names = right
          .split(/,|&|\band\b/i)
          .map((s) => s.replace(/\b(Philadelphia 76ers|Miami Dolphins|Washington Redskins|New Jersey Nets|Detroit Pistons|Chicago Bulls|Boston Celtics|Denver Nuggets|Maryland Terrapins|Kentucky Wildcats|NBA|NFL|MLB|NHL|UFC|MMA|Great|Legend|Hall of Fame|Slam Dunk Champ|Many More TBA|More)\b.*$/gi, '').trim())
          .filter((s) => s.length >= 4 && s.length <= 36 && !/^\d/.test(s) && !/more|tba/i.test(s));
        if (names.length >= 2) player = `${titleCase(names[0])} & ${titleCase(names[1])}`;
        else if (names.length === 1) player = titleCase(names[0]);
        else player = left;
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

// ── 2. SUPERSTAR SPEAKERS FULL SITEMAP (UK & Ireland Soccer & Boxing Legends) ─
async function fetchSuperstarSpeakers() {
  try {
    const xml = await fetchText('https://www.superstarspeakers.co.uk/event-pages-sitemap.xml', 15000);
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
    // Uncapped: fetch ALL upcoming Dec 2026 & 2027 UK/Ireland soccer & boxing legends
    const candidates = locs
      .filter((u) => /2027|december-2026|dec-2026/i.test(u))
      .filter((u) => !/darts|phil-taylor|phil-the-power|snooker|cricket/i.test(u));

    const events = await mapConcurrent(candidates, 5, async (url) => {
      const page = await fetchText(url, 9000);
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
        const strippedSlug = url
          .split('/')
          .pop()
          .replace(/(liverpool|manchester-united|man-utd|newcastle|everton|arsenal|aston-villa|leeds|west-ham|tottenham|chelsea|celtic|rangers)-legends?/gi, '');
        const slugCity = strippedSlug.match(/(?:^|-)(manchester|liverpool|london|chester|belfast|edinburgh|glasgow|cardiff|swansea|bristol|nottingham|northampton|hull|bradford|harrogate|blackpool|huddersfield|mansfield|warrington|wigan|wrexham|colchester|doncaster|chesterfield|bournemouth|brentford|burnley|maidstone|shrewsbury|newcastle|wexford|dublin|limerick|cork|galway|runcorn|st-helens|portsmouth|norwich|crewe|haydock|daventry|birmingham|leeds|sheffield|coventry|leicester|derby|stoke|york|plymouth|exeter|southampton|brighton|reading|oxford|cambridge|ipswich|peterborough|luton|watford|milton-keynes|swindon|gloucester|worcester|preston|bolton|blackburn|sunderland|middlesbrough|carlisle|aberdeen|dundee|inverness)(?:-|$)/i);
        if (slugCity) city = titleCase(slugCity[1].replace(/-/g, ' '));
      }
      if (city && !/(uk|united kingdom|england|scotland|wales|ireland)/i.test(city)) {
        city += /wexford|dublin|limerick|cork|galway/i.test(city) ? ', Ireland' : ', UK';
      }

      const isCombat = /calzaghe|froch|leigh wood|nigel benn|frank bruno|boxing|hatton|benn/i.test(rawName + ' ' + desc);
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

// ── 4. SHOPIFY #1: PALM BEACH AUTOGRAPHS ─────────────────────────────────────
async function fetchPalmBeachAutographs() {
  const events = [];
  try {
    const text = await fetchText('https://www.palmbeachautographs.com/collections/signings/products.json?limit=250', 10000);
    const j = JSON.parse(text);
    for (const p of j.products || []) {
      const title = stripHtml(p.title);
      if (/authentication event|jsa|mail.?in only/i.test(title)) continue;
      const body = stripHtml(p.body_html || '');
      const date = parseMonthDayYear(`${title} ${body}`);
      if (!date || date < todayStr) continue;

      const playerMatch = title.match(/^([A-Z][A-Z.'\-\s]{2,28}?)\s+(?:Buffalo|Tampa|Miami|Florida|Philadelphia|Washington|Commanders|Boxing|UFC|In-Store|In-Person|New|Los|Chicago)/i);
      const player = playerMatch ? titleCase(playerMatch[1].trim()) : titleCase(title.split(' - ')[0].trim());

      const fullText = `${title} ${body}`;
      const sport = classifyByHeadliner(player, fullText, '', 'other');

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

// ── 5. SHOPIFY #2: FAN HQ (Minnesota In-Person Athlete Signings) ─────────────
async function fetchFanHQ() {
  const events = [];
  try {
    const j = JSON.parse(await fetchText('https://fanhqstore.com/collections.json?limit=250', 12000));
    const cols = (j.collections || []).filter((c) => {
      const t = `${c.handle} ${c.title}`;
      if (/private-signing|signed-items|mystery/i.test(t)) return false;
      return /in-person-event|autograph-event|public-signing/i.test(t) && (c.updated_at || '') >= '2026-10-01';
    });

    const results = await mapConcurrent(cols.slice(0, 25), 5, async (col) => {
      const pj = JSON.parse(await fetchText(`https://fanhqstore.com/collections/${col.handle}/products.json?limit=15`, 8000));
      const ticketProd = (pj.products || []).find((p) => /in-person|autograph ticket|photo ticket|vip/i.test(p.title)) || pj.products?.[0];
      if (!ticketProd) return null;
      const body = stripHtml(ticketProd.body_html || col.description || '');
      if (/mail.?in only|private signing/i.test(ticketProd.title)) return null;
      const date = parseMonthDayYear(`${col.title} ${ticketProd.title} ${body}`);
      if (!date || date < todayStr) return null;

      const player = col.title
        .replace(/^FAN HQ EXCLUSIVE\s*/i, '')
        .replace(/\s*(In-Person Event|Autograph Event|Public Signing).*$/i, '')
        .trim();
      if (!player || player.length < 3) return null;

      const sport = classifyByHeadliner(player, `${col.title} ${body}`, '', 'other');
      const priceVal = ticketProd.variants?.[0]?.price ? Number(ticketProd.variants[0].price) : 0;

      return {
        id: 'fhq_' + col.handle.replace(/[^a-z0-9]+/g, '_').slice(0, 54),
        player,
        title: `${player} — Fan HQ In-Person Autograph & Photo Event`,
        sport,
        date,
        venue: 'Fan HQ — Ridgedale Center',
        city: 'Minnetonka, MN',
        price: priceVal > 0 ? `From $${Math.round(priceVal)}` : undefined,
        link: `https://fanhqstore.com/collections/${col.handle}`,
        notes: (body || `${player} in-person autograph signing and posed photo op at Fan HQ, Ridgedale Center, Minnetonka, MN.`).slice(0, 260),
        source: 'fanhqstore.com',
        addedAt: todayStr,
      };
    });
    events.push(...results);
  } catch (e) {
    console.warn('Fan HQ failed:', e.message);
  }
  return events;
}

// ── 6. SHOPIFY #3: PRIME TIME SPORTS & FRAMING (Ohio In-Person Signings) ─────
async function fetchPrimeTime12() {
  const events = [];
  try {
    const seenPlayers = new Set();
    const processProducts = (prods) => {
      for (const p of prods || []) {
        const title = stripHtml(p.title);
        const body = stripHtml(p.body_html || '');
        if (/private signing|mail-?in|you will not meet|inscription|add on|drop off|table selfie|pre sale maxim|signed autographed|coa\b/i.test(`${title} ${body.slice(0, 140)}`)) continue;
        if (!/ticket|pre-?sale|signing|photo op/i.test(title)) continue;
        const date = parseMonthDayYear(`${title} ${body}`);
        if (!date || date < todayStr) continue;

        const player = title
          .replace(/\s*\d{1,2}\/\d{1,2}\/\d{2,4}.*$/i, '')
          .replace(/\s*(Pre-?Sale|Autograph|Signing|Photo Op|Ticket).*$/i, '')
          .trim();
        if (!player || player.length < 3) continue;
        const key = `${player.toLowerCase()}|${date}`;
        if (seenPlayers.has(key)) continue;
        seenPlayers.add(key);

        const sport = classifyByHeadliner(player, `${title} ${body}`, '', 'other');
        const isBelden = /belden village/i.test(`${title} ${body}`);
        const venue = isBelden ? 'Prime Time Sports — Belden Village Mall' : 'Prime Time Sports — Great Northern Mall';
        const city = isBelden ? 'Canton, OH' : 'North Olmsted, OH';
        const priceVal = p.variants?.[0]?.price ? Number(p.variants[0].price) : 0;

        events.push({
          id: 'pt12_' + p.handle.replace(/[^a-z0-9]+/g, '_').slice(0, 52),
          player,
          title: `${player} — Public Autograph Signing & Photo Op`,
          sport,
          date,
          venue,
          city,
          price: priceVal > 0 ? `From $${Math.round(priceVal)}` : undefined,
          link: `https://primetime12.com/products/${p.handle}`,
          notes: body.slice(0, 260),
          source: 'primetime12.com',
          addedAt: todayStr,
        });
      }
    };

    const j = JSON.parse(await fetchText('https://primetime12.com/collections/autograph-signings/products.json?limit=250', 12000));
    processProducts(j.products);

    // Also scan recent individual signing collections updated in late 2026+
    const cj = JSON.parse(await fetchText('https://primetime12.com/collections.json?limit=250', 12000));
    const recentCols = (cj.collections || []).filter(
      (c) => (c.updated_at || '') >= '2026-10-01' && /autograph-photo-op-tickets|autograph-signing-event/i.test(c.handle)
    );
    await mapConcurrent(recentCols.slice(0, 18), 5, async (col) => {
      const pj = JSON.parse(await fetchText(`https://primetime12.com/collections/${col.handle}/products.json?limit=10`, 8000));
      processProducts(pj.products);
    });
  } catch (e) {
    console.warn('PrimeTime12 failed:', e.message);
  }
  return events;
}

// ── 7. SHOPIFY #4: GRAND SLAM COLLECTIBLES (NY Public Signings) ──────────────
async function fetchGrandSlam() {
  const events = [];
  try {
    const j = JSON.parse(await fetchText('https://grandslamcollectibles.com/collections/public-signings/products.json?limit=250', 10000));
    for (const p of j.products || []) {
      const title = stripHtml(p.title);
      if (/mail-?in|send-?in|inscription only/i.test(title)) continue;
      const body = stripHtml(p.body_html || '');
      const date = parseMonthDayYear(`${title} ${body}`);
      if (!date || date < todayStr) continue;

      const player = title.replace(/\s*(Autograph|Public)?\s*Signing.*$/i, '').trim();
      if (!player || player.length < 3) continue;
      const sport = classifyByHeadliner(player, `${title} ${body}`, '', 'baseball');
      const priceVal = p.variants?.[0]?.price ? Number(p.variants[0].price) : 0;

      events.push({
        id: 'gsc_' + p.handle.replace(/[^a-z0-9]+/g, '_').slice(0, 54),
        player,
        title,
        sport,
        date,
        venue: 'Grand Slam Collectibles',
        city: 'New York, NY',
        price: priceVal > 0 ? `From $${Math.round(priceVal)}` : undefined,
        link: `https://grandslamcollectibles.com/products/${p.handle}`,
        notes: (body || `${player} in-person public autograph signing hosted by Grand Slam Collectibles.`).slice(0, 260),
        source: 'grandslamcollectibles.com',
        addedAt: todayStr,
      });
    }
  } catch (e) {
    console.warn('Grand Slam Collectibles failed:', e.message);
  }
  return events;
}

// ── 7b. SHOPIFY #5: POWERS SPORTS MEMORABILIA (NBA/MLB/NFL Authenticated Signings) ──
async function fetchPowersSports() {
  const events = [];
  try {
    const j = JSON.parse(await fetchText('https://www.powerssportsmemorabilia.com/collections/autograph-signings/products.json?limit=250', 12000));
    for (const p of j.products || []) {
      const title = stripHtml(p.title);
      const body = stripHtml(p.body_html || '');
      const dateMatch = body.match(/(?:Signing\s+date|Deadline\s+to\s+Send\s+Items)[^:]*:\s*([A-Za-z]+\s+\d{1,2},?\s*202[6-9])/i);
      const date = parseMonthDayYear(dateMatch ? dateMatch[1] : `${title} ${body.slice(0, 260)}`);
      if (!date || date < todayStr) continue;

      const player = title.replace(/\s*(Autograph|Private|Public)?\s*Signing.*$/i, '').trim();
      if (!player || player.length < 3) continue;
      const sport = classifyByHeadliner(player, `${title} ${body}`, '', 'other');
      const priceVal = p.variants?.[0]?.price ? Number(p.variants[0].price) : 0;

      events.push({
        id: 'psm_' + p.handle.replace(/[^a-z0-9]+/g, '_').slice(0, 54),
        player,
        title: `${player} — Authenticated Autograph Signing (Mail-In / Send-In)`,
        sport,
        date,
        venue: 'Powers Sports Memorabilia (Send-In)',
        city: 'Houston, TX',
        price: priceVal > 0 ? `From $${Math.round(priceVal)}` : undefined,
        link: `https://www.powerssportsmemorabilia.com/products/${p.handle}`,
        notes: `Authenticated mail-in / send-in autograph signing with ${player}. Confirm submission deadline and pricing on Powers Sports Memorabilia.`,
        source: 'powerssportsmemorabilia.com',
        noMG: true,
        addedAt: todayStr,
      });
    }
  } catch (e) {
    console.warn('Powers Sports failed:', e.message);
  }
  return events;
}

// ── 7c. SHOPIFY #6: FRONT ROW CARD SHOW (Major Multi-City US Expos) ──────────
async function fetchFrontRowCardShow() {
  const events = [];
  const CITY_MAP = {
    atlanta: 'Atlanta, GA',
    'las-vegas': 'Las Vegas, NV',
    orlando: 'Orlando, FL',
    pasadena: 'Pasadena, CA',
    phoenix: 'Glendale, AZ',
    portland: 'Portland, OR',
    'san-diego': 'San Diego, CA',
    seattle: 'Tacoma, WA',
  };
  try {
    const j = JSON.parse(await fetchText('https://frontrowcardshow.com/collections.json?limit=50', 10000));
    for (const c of j.collections || []) {
      if (!CITY_MAP[c.handle]) continue;
      const title = stripHtml(c.title);
      const desc = stripHtml(c.description || '');
      const date = parseMonthDayYear(`${title} ${desc}`);
      if (!date || date < todayStr) continue;
      const city = CITY_MAP[c.handle];
      const venueM = desc.match(/^([A-Z0-9\s&'-]{5,55}?)(?:\s+\d{2,4}\s+TABLES|\s+-\s+Home)/);
      const venue = venueM ? titleCase(venueM[1].trim()) : `${city.split(',')[0]} Convention Center`;
      events.push({
        id: 'frcs_' + c.handle.replace(/[^a-z0-9]+/g, '_') + '_' + date.slice(0, 7).replace('-', ''),
        player: `Front Row Card Show — ${city.split(',')[0]}`,
        title: `Front Row Card Show (${title}) — Sports Cards, Autographs & Collectibles`,
        sport: 'other',
        date,
        venue,
        city,
        link: `https://frontrowcardshow.com/collections/${c.handle}`,
        notes: (desc || `Major 400–775 table sports cards, memorabilia & collectibles expo in ${city}.`).slice(0, 240),
        source: 'frontrowcardshow.com',
        noMG: true,
        addedAt: todayStr,
      });
    }
  } catch (e) {
    console.warn('Front Row Card Show failed:', e.message);
  }
  return events;
}

// ── 7d. A1 SPORTING SPEAKERS (UK Soccer Legends Theatre Tours — Sir Geoff Hurst 2027) ──
async function fetchA1SportingSpeakers() {
  const events = [];
  try {
    const posts = JSON.parse(await fetchText('https://www.a1sportingspeakers.com/wp-json/wp/v2/posts?per_page=15&_fields=slug,title,link,content', 10000));
    for (const p of Array.isArray(posts) ? posts : []) {
      const title = stripHtml(p.title?.rendered || '');
      const html = p.content?.rendered || '';
      if (!/2027|2026/.test(title + html)) continue;
      // Parse individual theatre tour dates like "6 January 2027 – Mayflower Studios, Southampton"
      const text = stripHtml(html);
      const lineRe = /\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(202[67])\s*[–-]\s*([^,–\n]{3,50}),\s*([A-Z][A-Za-z\s'-]{2,26})(?=\s+\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)|\s*$|\.)/gi;
      let m;
      const isHurst = /geoff\s+hurst/i.test(title);
      const isRedknapp = /harry\s+redknapp/i.test(title);
      const isHoddle = /glenn\s+hoddle/i.test(title);
      const player = isHurst ? 'Sir Geoff Hurst' : isRedknapp ? 'Harry Redknapp' : isHoddle ? 'Glenn Hoddle & Steve Perryman' : '';
      if (!player) continue;

      while ((m = lineRe.exec(text)) !== null) {
        const [, day, moName, yr, venueRaw, cityRaw] = m;
        const mo = MONTHS[moName.toLowerCase().slice(0, 3)];
        if (!mo) continue;
        const date = `${yr}-${mo}-${day.padStart(2, '0')}`;
        if (date < todayStr) continue;
        const city = `${cityRaw.trim()}, UK`;
        const slugPart = `${player}_${date}_${cityRaw}`.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 56);
        events.push({
          id: 'a1_' + slugPart,
          player,
          title: `${player} — UK Theatre Tour (${cityRaw.trim()})`,
          sport: 'soccer',
          date,
          venue: venueRaw.trim(),
          city,
          link: `${p.link}#${date}-${cityRaw.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          notes: `${title}. Live on-stage stories, Q&A and VIP meet & greet options with ${player}.`.slice(0, 240),
          source: 'a1sportingspeakers.com',
          addedAt: todayStr,
        });
      }
    }
  } catch (e) {
    console.warn('A1 Sporting Speakers failed:', e.message);
  }
  return events;
}

// ── 8. EPIC / LEAP EVENT TECHNOLOGY DIRECT SSR CRAWL ─────────────────────────
async function fetchEpicDirect() {
  const events = [];
  try {
    const convs = JSON.parse(await fetchText('https://store.epic.leapevent.tech/api/conventions', 12000));
    const upcoming = (Array.isArray(convs) ? convs : []).filter((c) => {
      if (c.isPast || !c.name) return false;
      const end = (c.endUtc || c.beginUtc || '').slice(0, 10);
      return end >= todayStr;
    });

    for (const conv of upcoming) {
      const slug = conv.name;
      const year = conv.year || 2027;
      const convUrl = `https://store.epic.leapevent.tech/${slug}/${year}`;
      let html = '';
      try {
        html = await fetchText(convUrl, 12000);
      } catch {
        continue;
      }
      if (!html || /queue-it\.net|virtual waiting room/i.test(html)) continue;

      const convDate = (conv.beginUtc || '').slice(0, 10);
      if (!convDate) continue;
      const loc = conv.location || {};
      const venue = stripHtml(loc.venue || conv.title || 'Convention Center');
      const city = [loc.city, loc.province].filter(Boolean).join(', ');
      const convTitle = stripHtml(conv.title || slug);
      const isWrestling = /wwe|wrestling|aew|ufc|mma|boxing/i.test(convTitle);
      const isSports = /fanatics|nba|nfl|mlb|sport/i.test(convTitle);

      // Extract unique talent hrefs strictly scoped inside <a>...</a>
      const hrefRe = new RegExp(`href="(\\/${slug}\\/${year}\\/([^/"?#]+))"`, 'gi');
      const seen = new Set();
      let m;
      while ((m = hrefRe.exec(html)) !== null) {
        const [, href, talentSlug] = m;
        if (seen.has(talentSlug)) continue;
        seen.add(talentSlug);
        if (/^(cart|checkout|faq|schedule|tickets?|admission|merch|passes|bundle|hot-flips|top-loaders|protective|acrylic|authentication|frame-your|jerseys?|photo-ops?)$/i.test(talentSlug)) continue;

        // Look ahead in the immediate anchor block for ProductTitle
        const snippet = html.slice(m.index, m.index + 2400);
        const endA = snippet.indexOf('</a>');
        const card = endA > 0 ? snippet.slice(0, endA) : snippet.slice(0, 1200);
        const titleM = card.match(/<h2[^>]*ProductTitle[^>]*>([^<]+)<\/h2>/i);
        const cardImgM = card.match(/<img[^>]+src="(https?:\/\/[^"]+)"/i);
        const cardImg = cardImgM && !/logo|icon|placeholder|\.svg/i.test(cardImgM[1]) ? cardImgM[1] : undefined;
        let name = titleM ? stripHtml(titleM[1]) : '';

        // Guard against any off-by-one mismatch
        const slugNorm = talentSlug.toLowerCase().replace(/[^a-z0-9]/g, '');
        const nameNorm = name.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (!name || (slugNorm && !nameNorm.includes(slugNorm.slice(0, Math.min(6, slugNorm.length))))) {
          name = humanizeSlug(talentSlug);
        }
        if (!name || name.length < 3) continue;
        if (/top\s*loader|hot\s*flips|acrylic|authentication\s*sticker|general\s*admission|frame\s*your|autograph\s*\d+-pack|merch|lanyard|tote\s*bag|vip\s*lounge/i.test(name)) continue;

        const sport = isWrestling
          ? 'wrestling'
          : isSports
            ? classifyByHeadliner(name, convTitle, '', 'other')
            : 'celeb';

        events.push({
          id: `epic_${slug}_${talentSlug}`.slice(0, 64),
          player: name,
          title: convTitle,
          sport,
          date: convDate,
          endDate: conv.endUtc ? conv.endUtc.slice(0, 10) : undefined,
          venue,
          city,
          link: `https://store.epic.leapevent.tech${href}`,
          notes: `${convTitle} — official meet & greet, photo op & autograph signing`,
          source: 'store.epic.leapevent.tech',
          addedAt: todayStr,
          ...(cardImg ? { img: cardImg } : {}),
        });
      }
    }
  } catch (e) {
    console.warn('Epic Direct failed:', e.message);
  }
  return events;
}

// ── 9. EVENTBRITE MULTI-COUNTRY JSON-LD (UK, Ireland, Spain, Italy, Germany, France, Canada & USA) ──
const EB_SPAM_RE = /\b(santa\s*paws|mrs\.?\s*claus|breakfast\s+with\s+santa|\bsanta\b|\bgrinch\b|elf\s+on\s+the\s+shelf|bluey|mediumship|wreath|pub\s*crawl|speed\s*dating|singles|mixer|rave|tribute|impersonator|freddie\s+mercury|whitney\s+houston|tina\s+turner|elvis|michael\s+jackson|abba\b|elton\s+john|david\s+bowie|madonna\s+party|karaoke|pilates|yoga|brunch|networking|bible|parent[s']?\s+evening|philosophy\s+evening|bedazzling|nutcracker|holiday\s+classic|cocktail|wine\s+tasting|comedy\s+night|stand\s*up\s+comedy|paint\s*(?:&|and)\s*sip|trivia|drag\s+brunch|silent\s+disco|bingo|church|worship|gospel|sound\s+bath|reiki|tarot|psychic|candlelight|christmas\s+breakfast|christmas\s+party|christmas\s+market|new\s+year|nye\s+party|bar\s+crawl|club\s+night|afterwork|shakeout\s+run|winter\s+village|vintage\s+fair|tardeo|fiesta|discoteca|aperitif|aperitivo|canto\s+di\s+natale|concerto\s+lirico|laboratorio|befana|embodied\s+connection|deep\s+dating|fotografie|photography\s+workshop|40th\s+birthday|ugly\s+sweater|watch\s+party|toy\s+drive|craft\s+fair|flea\s+market|blood\s+drive|career\s+fair|job\s+fair|real\s+estate|admission\s*\/\s*eintrittstickets|duo\s*&\s*groups?\s*shoots?)\b/i;

// Reject generic nameless card shows / regional comic-cons / unnamed tickets that don't name specific people
const NAMELESS_GENERIC_SHOW_RE = /(?:^\s*(?:vip\s+)?meet\s*(?:&|and)\s*greet\s*(?:\(|$)|^\s*book\s+signing\s*$|^\s*autograph\s+signing\s*$|\b(?:sports?\s*card\s*shows?|trading\s+card\s+shows?|collectibles?\s+(?:shows?|expo)|card\s*shows?\b|tcg\s+(?:expo|shows?)|gaming\s+festival|collect-a-con|boston-dedham\s+show|retro\s+show)\b|^(?:[A-Z][a-z]+(?:\s+[A-Z&][a-z]+){0,3}\s+)?(?:comic\s*con|anime\s*con)(?:\s+[-–—\dA-Za-z]+)*$)/i;
const BLOCKED_GENERIC_SOURCES = new Set(['sportscollectorsdigest.com', 'frontrowcardshow.com', 'collectaconusa.com']);

function isNamelessGenericEvent(ev) {
  const src = (ev.source || '').toLowerCase();
  if (BLOCKED_GENERIC_SOURCES.has(src)) return true;
  if (src === 'cardshopmap.com' && ev.noMG) return true;
  const player = (ev.player || '').trim();
  const combined = `${player} ${ev.title || ''}`;
  if (EB_SPAM_RE.test(combined) && !/\b(watch\s+party\s+with\s+[A-Z]|elpartidazo|el\s+cl[aá]sico|nba\s+legends)\b/i.test(combined)) return true;
  if (NAMELESS_GENERIC_SHOW_RE.test(player)) return true;
  return false;
}

const EB_KEEP_RE = /\b(an\s+evening\s+with|a\s+night\s+with|legends?\s+(?:evening|night|dinner|event|live|party)|nba\s+legends|watch\s+party\s+with\s+[A-Z]|elpartidazo|el\s+cl[aá]sico|football\s+legend|soccer\s+legend|rugby\s+legend|boxing\s+legend|autograph\s+(?:signing|session)|autographs?\s*&\s*photo\s*ops?|public\s+signing|meet\s*(?:&|and)\s*greet|book\s+signing|author\s+signing|german\s+film\s+comic\s+con|autogrammstunde|signierstunde|firma\s+de\s+aut[oó]grafos|firma\s+de\s+libros|firma\s+de\s+discos|firma\s+especial|firma\s+con\b|presentaci[oó]n\s+(?:del\s+)?libro|encuentro\s+(?:literario|con\s+(?:el\s+|la\s+)?autor)|firmacopie|firma\s+copie|presentazione\s+(?:del\s+)?(?:nuovo\s+)?libro|incontro\s+con\s+(?:l['’]autore|la\s+voce|[A-Z])|dialogo\s+con\s+[A-Z]|d[eé]dicace|s[eé]ance\s+de\s+d[eé]dicace|rencontre\s*(?:&|et|-)?\s*d[eé]dicace|rencontre\s+(?:exceptionnelle\s+)?avec\s+[A-Z]|wrestling\s+meet|fanfest)\b/i;

const EB_QUERIES = [
  // UK & Ireland Soccer & Sports Legends + Book Signings (generic card shows & regional comic-cons removed)
  { url: 'https://www.eventbrite.co.uk/d/united-kingdom/football-legends/', country: 'UK', defaultSport: 'soccer' },
  { url: 'https://www.eventbrite.co.uk/d/united-kingdom/evening-with-legend/', country: 'UK', defaultSport: 'soccer' },
  { url: 'https://www.eventbrite.co.uk/d/united-kingdom/evening-with-legend/?page=2', country: 'UK', defaultSport: 'soccer' },
  { url: 'https://www.eventbrite.co.uk/d/united-kingdom/liverpool-legends/', country: 'UK', defaultSport: 'soccer' },
  { url: 'https://www.eventbrite.co.uk/d/united-kingdom/manchester-united-legends/', country: 'UK', defaultSport: 'soccer' },
  { url: 'https://www.eventbrite.co.uk/d/united-kingdom/arsenal-legends/', country: 'UK', defaultSport: 'soccer' },
  { url: 'https://www.eventbrite.co.uk/d/united-kingdom/celtic-legends/', country: 'UK', defaultSport: 'soccer' },
  { url: 'https://www.eventbrite.co.uk/d/united-kingdom/rangers-legends/', country: 'UK', defaultSport: 'soccer' },
  { url: 'https://www.eventbrite.co.uk/d/united-kingdom/chelsea-legends/', country: 'UK', defaultSport: 'soccer' },
  { url: 'https://www.eventbrite.co.uk/d/united-kingdom/tottenham-legends/', country: 'UK', defaultSport: 'soccer' },
  { url: 'https://www.eventbrite.co.uk/d/united-kingdom/aston-villa-legends/', country: 'UK', defaultSport: 'soccer' },
  { url: 'https://www.eventbrite.co.uk/d/united-kingdom/leeds-legends/', country: 'UK', defaultSport: 'soccer' },
  { url: 'https://www.eventbrite.co.uk/d/united-kingdom/rugby-legends/', country: 'UK', defaultSport: 'other' },
  { url: 'https://www.eventbrite.co.uk/d/united-kingdom/boxing-legends/', country: 'UK', defaultSport: 'wrestling' },
  { url: 'https://www.eventbrite.co.uk/d/united-kingdom/book-signing/', country: 'UK', defaultSport: 'book' },
  { url: 'https://www.eventbrite.co.uk/d/united-kingdom/book-signing/?page=2', country: 'UK', defaultSport: 'book' },
  { url: 'https://www.eventbrite.ie/d/ireland/football-legends/', country: 'Ireland', defaultSport: 'soccer' },
  { url: 'https://www.eventbrite.ie/d/ireland/book-signing/', country: 'Ireland', defaultSport: 'book' },
  // Germany, Austria & Switzerland (DACH — Comic Con, Autogrammstunde, Signierstunde, Meet & Greet, Bundesliga)
  { url: 'https://www.eventbrite.de/d/germany/comic-con/', country: 'Germany', defaultSport: 'celeb' },
  { url: 'https://www.eventbrite.de/d/germany/comic-con/?page=2', country: 'Germany', defaultSport: 'celeb' },
  { url: 'https://www.eventbrite.de/d/germany/comic-con/?page=3', country: 'Germany', defaultSport: 'celeb' },
  { url: 'https://www.eventbrite.de/d/germany/autogrammstunde/', country: 'Germany', defaultSport: 'celeb' },
  { url: 'https://www.eventbrite.de/d/germany/signierstunde/', country: 'Germany', defaultSport: 'book' },
  { url: 'https://www.eventbrite.de/d/germany/meet-and-greet/', country: 'Germany', defaultSport: 'celeb' },
  { url: 'https://www.eventbrite.de/d/germany/buchsignierung/', country: 'Germany', defaultSport: 'book' },
  { url: 'https://www.eventbrite.de/d/germany/bundesliga/', country: 'Germany', defaultSport: 'soccer' },
  { url: 'https://www.eventbrite.de/d/germany/wrestling/', country: 'Germany', defaultSport: 'wrestling' },
  { url: 'https://www.eventbrite.at/d/austria/autogrammstunde/', country: 'Austria', defaultSport: 'celeb' },
  { url: 'https://www.eventbrite.at/d/austria/meet-and-greet/', country: 'Austria', defaultSport: 'celeb' },
  { url: 'https://www.eventbrite.at/d/austria/signierstunde/', country: 'Austria', defaultSport: 'book' },
  { url: 'https://www.eventbrite.ch/d/switzerland/autogrammstunde/', country: 'Switzerland', defaultSport: 'celeb' },
  { url: 'https://www.eventbrite.ch/d/switzerland/meet-and-greet/', country: 'Switzerland', defaultSport: 'celeb' },
  { url: 'https://www.eventbrite.ch/d/switzerland/signierstunde/', country: 'Switzerland', defaultSport: 'book' },
  // Spain (Sports, Celebrities & Autographs only — gated by Wikipedia Notability)
  { url: 'https://www.eventbrite.es/d/spain/firma-de-autografos/', country: 'Spain', defaultSport: 'celeb' },
  { url: 'https://www.eventbrite.es/d/spain/meet-and-greet/', country: 'Spain', defaultSport: 'celeb' },
  // Italy (Music/Celeb Firmacopie & Meet & Greets — gated by Wikipedia Notability)
  { url: 'https://www.eventbrite.it/d/italy/firmacopie/', country: 'Italy', defaultSport: 'celeb' },
  { url: 'https://www.eventbrite.it/d/italy/meet-and-greet/', country: 'Italy', defaultSport: 'celeb' },
  // France (Major Stars & VIP Dédicaces — gated by Wikipedia Notability)
  { url: 'https://www.eventbrite.fr/d/france/dedicace/', country: 'France', defaultSport: 'celeb' },
  { url: 'https://www.eventbrite.fr/d/france/meet-and-greet/', country: 'France', defaultSport: 'celeb' },
  // Canada
  { url: 'https://www.eventbrite.ca/d/canada/autograph-signing/', country: 'Canada', defaultSport: 'other' },
  // USA Named Autograph Signings, NBA, LaLiga, Wrestling, Celebrity & Major Book Signings (gated by Wikipedia Notability)
  { url: 'https://www.eventbrite.com/d/united-states/nba-legend/', country: 'USA', defaultSport: 'basketball' },
  { url: 'https://www.eventbrite.com/d/united-states/nba-all-star/', country: 'USA', defaultSport: 'basketball' },
  { url: 'https://www.eventbrite.com/d/united-states/laliga/', country: 'USA', defaultSport: 'soccer' },
  { url: 'https://www.eventbrite.es/d/spain/laliga/', country: 'Spain', defaultSport: 'soccer' },
  { url: 'https://www.eventbrite.com/d/united-states/nba-autograph/', country: 'USA', defaultSport: 'basketball' },
  { url: 'https://www.eventbrite.com/d/united-states/basketball-autograph/', country: 'USA', defaultSport: 'basketball' },
  { url: 'https://www.eventbrite.com/d/united-states/autograph-signing/', country: 'USA', defaultSport: 'other' },
  { url: 'https://www.eventbrite.com/d/united-states/autograph-signing/?page=2', country: 'USA', defaultSport: 'other' },
  { url: 'https://www.eventbrite.com/d/united-states/football-autograph/', country: 'USA', defaultSport: 'football' },
  { url: 'https://www.eventbrite.com/d/united-states/wrestling-meet-and-greet/', country: 'USA', defaultSport: 'wrestling' },
  { url: 'https://www.eventbrite.com/d/united-states/book-signing/', country: 'USA', defaultSport: 'book' },
  { url: 'https://www.eventbrite.com/d/united-states/celebrity-meet-and-greet/', country: 'USA', defaultSport: 'celeb' },
];

async function fetchEventbriteDirect(maxQueries = EB_QUERIES.length) {
  const events = [];
  const seenUrl = new Set();
  let consecutive429 = 0;

  // Rotate start offset by half-day slot so fast 24-query slices cover all 72 pages every 1.5 days with zero 429s
  const halfDaySlot = Math.floor(Date.now() / 43200000);
  const startOffset = (halfDaySlot * Math.min(maxQueries, EB_QUERIES.length)) % EB_QUERIES.length;
  const orderedQueries = [
    ...EB_QUERIES.slice(startOffset),
    ...EB_QUERIES.slice(0, startOffset),
  ].slice(0, maxQueries);

  // Sequential polite throttle with circuit-breaker on consecutive 429s
  for (const q of orderedQueries) {
    if (consecutive429 >= 3) break;
    try {
      const html = await fetchText(q.url, 10000);
      consecutive429 = 0;
      const lds = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
      for (const m of lds) {
        let parsed;
        try { parsed = JSON.parse(m[1]); } catch { continue; }
        const list = parsed?.itemListElement;
        if (!Array.isArray(list)) continue;

        for (const entry of list) {
          const it = entry?.item || entry;
          if (!it || !it.name || !it.url || !it.startDate) continue;
          const cleanUrl = it.url.split('?')[0];
          if (seenUrl.has(cleanUrl)) continue;

          const name = stripHtml(it.name);
          const desc = stripHtml(it.description || '');
          const date = String(it.startDate).slice(0, 10);
          if (date < todayStr) continue;

          if (EB_SPAM_RE.test(name) && !/\b(watch\s+party\s+with\s+[A-Z]|elpartidazo|el\s+cl[aá]sico|nba\s+legends)\b/i.test(name)) continue;
          if (!EB_KEEP_RE.test(name)) continue;
          seenUrl.add(cleanUrl);

          const addr = it.location?.address || {};
          const venue = stripHtml(it.location?.name || '');
          const locality = stripHtml(addr.addressLocality || '');
          const region = stripHtml(addr.addressRegion || '');
          let city = '';
          if (q.country === 'USA') {
            city = [locality, region].filter(Boolean).join(', ');
          } else {
            city = locality ? `${locality}, ${q.country}` : q.country;
          }

          // Clean player/headline name
          let player = name
            .replace(/^(?:An\s+Evening\s+With|A\s+Night\s+With|Meet\s*(?:&|and)\s*Greet\s+with|Book\s+Signing\s+with|Autograph\s+Signing\s+with|Dog\s*&\s*Duck\s+Presents\s+A\s+Night\s+with)\s+/i, '')
            .replace(/\s*@\s*German\s+Film\s+Comic\s+Con.*$/i, '')
            .replace(/\s*[@|–-]\s*(?:Loanhead|Edinburgh|London|Manchester|Liverpool|Birmingham|Cardiff|Glasgow|Leeds|Bristol|Belfast|December|January|February|March|April|May|June|July|202\d).*$/i, '')
            .trim();
          if (!player || player.length < 3) player = name;

          const ebFallback = q.defaultSport === 'soccer' && !/\b(football|soccer|fc\b|united|liverpool|arsenal|chelsea|celtic|rangers|villa|leeds|spurs|tottenham|laliga|la\s+liga|elpartidazo|premier\s+league|serie\s+a|bundesliga)\b/i.test(`${name} ${desc}`)
            ? 'book'
            : q.defaultSport;
          const sport = classifyByHeadliner(player, `${name} ${desc}`, '', ebFallback);
          const host = new URL(cleanUrl).hostname.replace(/^www\./, '');
          const idMatch = cleanUrl.match(/(\d{8,})$/);
          const rawImg = typeof it.image === 'string' ? it.image : (Array.isArray(it.image) ? it.image[0] : it.image?.url);
          const img = rawImg && /^https?:\/\//i.test(rawImg) ? rawImg : undefined;

          events.push({
            id: 'eb_' + (idMatch ? idMatch[1] : cleanUrl.replace(/[^a-z0-9]/gi, '').slice(-14)),
            player: player.slice(0, 80),
            title: name.slice(0, 120),
            sport,
            date,
            venue: venue || city || 'Event Venue',
            city,
            link: cleanUrl,
            notes: (desc || name).slice(0, 260),
            source: host,
            addedAt: todayStr,
            ...(img ? { img } : {}),
          });
        }
      }
    } catch (e) {
      if (String(e.message).includes('429')) {
        consecutive429++;
        await sleep(2500);
      }
    }
    await sleep(750);
  }
  return events;
}

// ── 10. LONDON FILM & COMIC CON UK (Individual Named Guests Only — generic Collect-A-Con placeholders removed) ──
async function fetchCollectAConAndLFCC() {
  const events = [];

  // London Film & Comic Con UK (Olympia London — July 2027) across Film/TV, Comic Creators & Trading Cards
  for (const subPath of ['guests-film-tv', 'guests-comic-creators', 'guests-trading-cards']) {
    try {
      const html = await fetchText(`https://londonfilmandcomiccon.com/guests-main/${subPath}/`, 10000);
      const guestLinks = [...new Set([...html.matchAll(/href="(https?:\/\/londonfilmandcomiccon\.com\/guest\/([^/"?#]+)\/?)"/gi)].map((m) => `${m[1]}|${m[2]}`))];
      for (const entry of guestLinks.slice(0, 60)) {
        const [url, slug] = entry.split('|');
        const name = titleCase(slug.replace(/-\d+$/, '').replace(/-/g, ' '));
        if (!name || name.length < 4) continue;
        events.push({
          id: 'lfcc_' + slug.replace(/[^a-z0-9]+/g, '_').slice(0, 50),
          player: name,
          title: 'London Film & Comic Con 2027 — Autographs & Photo Ops',
          sport: 'celeb',
          date: '2027-07-09',
          endDate: '2027-07-11',
          venue: 'Olympia London',
          city: 'London, UK',
          link: url,
          notes: `${name} appearing in person for autographs & photo ops at London Film & Comic Con, Olympia London.`,
          source: 'londonfilmandcomiccon.com',
          addedAt: todayStr,
        });
      }
    } catch {}
  }

  return events;
}

// ── 11. SPORTS COLLECTORS DIGEST US SHOW CALENDAR ────────────────────────────
async function fetchSportsCollectorsDigest() {
  const events = [];
  try {
    const html = await fetchText('https://sportscollectorsdigest.com/show-calendar', 15000);
    const ps = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((m) => stripHtml(m[1]))
      .filter((t) => /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z.]*\s+\d{1,2}/i.test(t));

    const seen = new Set();
    for (const line of ps) {
      // Pattern: "Dec 12-13 CA, San Diego. USA Card Show, San Diego Convention Center, 111 W Harbor Dr..."
      const m = line.match(/^((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z.]*\s+\d{1,2}(?:[-–]\d{1,2})?)\s+([A-Z]{2}),\s*([^.,]+)\.\s*(.+)$/i);
      if (!m) continue;
      const [, rawDate, state, rawCity, rest] = m;
      const date = parseMonthDayYear(rawDate);
      if (!date || date < todayStr) continue;

      const city = `${rawCity.trim()}, ${state.toUpperCase()}`;
      // Extract show title and venue before "SH:" (Show Hours)
      const mainPart = rest.split(/\bSH:|Show Hours:|T:\s*\d/i)[0].trim();
      const parts = mainPart.split(',').map((s) => s.trim()).filter(Boolean);
      const showName = (parts[0] || `${rawCity.trim()} Sports Card Show`).replace(/\.$/, '');
      if (showName.length < 4 || /santa claus/i.test(showName)) continue;

      const venue = (parts[1] && !/^\d+\s+[A-Z]/i.test(parts[1])) ? parts[1].replace(/\.$/, '') : (parts[1] || city);
      const dedupKey = `${date}|${city.toLowerCase()}|${showName.toLowerCase().slice(0, 24)}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);

      // Extract admission price ("A: $5" or "A: Free")
      const admM = rest.match(/\bA:\s*(Free|\$\d+(?:\.\d{2})?)/i);
      const price = admM ? (admM[1].toLowerCase() === 'free' ? 'Free Admission' : `Admission ${admM[1]}`) : undefined;

      // Extract organizer website if mentioned in the listing
      const siteM = rest.match(/\b((?:https?:\/\/)?(?:www\.)?[a-z0-9-]+\.(?:com|org|net|us)(?:\/[^\s,;)]*)?)/i);
      const link = siteM && !/gmail\.com|yahoo\.com|aol\.com|hotmail\.com|outlook\.com|icloud\.com|comcast\.net|verizon\.net/i.test(siteM[1])
        ? (siteM[1].startsWith('http') ? siteM[1] : `https://${siteM[1]}`)
        : `https://sportscollectorsdigest.com/show-calendar#${date}-${state.toLowerCase()}-${rawCity.toLowerCase().replace(/[^a-z0-9]+/g, '')}`;

      const sport = classifyByHeadliner(showName, rest, '', 'other');

      events.push({
        id: 'scd_' + `${date}_${state}_${showName}`.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 56),
        player: showName.slice(0, 80),
        title: `${showName} — Sports Card & Memorabilia Show`,
        sport,
        date,
        venue: venue.slice(0, 80),
        city,
        price,
        link,
        notes: mainPart.slice(0, 240),
        source: 'sportscollectorsdigest.com',
        noMG: true,
        addedAt: todayStr,
      });
    }
  } catch (e) {
    console.warn('Sports Collectors Digest failed:', e.message);
  }
  return events;
}

// ── 12. CARDSHOPMAP US SIGNINGS & SPORTS CARD SHOWS (Structured JSON Payload) ─
async function fetchCardShopMap() {
  const events = [];
  try {
    const html = await fetchText('https://cardshopmap.com/events/', 15000);
    // Extract escaped Next.js flight JSON objects containing id, name, kind, path, date, city, stateCode, venue
    const unescaped = html.replace(/\\"/g, '"');
    const objRe = /\{"id":"([^"]+)","name":"([^"]+)","kind":"([^"]+)","path":"([^"]+)","date":"(\d{4}-\d{2}-\d{2})","endDate":"(\d{4}-\d{2}-\d{2})"[^}]*?"city":"([^"]*)","state":"[^"]*","stateCode":"([A-Z]{2})","venue":"([^"]*)"/g;
    const seen = new Set();
    let m;
    while ((m = objRe.exec(unescaped)) !== null) {
      const [, rawId, nameRaw, kind, pathSlug, date, endDate, cityRaw, stateCode, venueRaw] = m;
      if (date < todayStr) continue;
      // Keep ONLY actual named autograph signings (skip generic nameless card_show listings)
      if (kind !== 'signing') continue;
      const name = stripHtml(nameRaw);
      if (/\b(pok[eé]mon|yu-?gi-?oh|lorcana|one piece|magic the gathering|mtg|tcg only|warhammer|digimon|flesh and blood|star wars unlimited)\b/i.test(name)) continue;
      const link = `https://cardshopmap.com${pathSlug}`;
      if (seen.has(link)) continue;
      seen.add(link);

      const city = cityRaw ? `${cityRaw}, ${stateCode}` : stateCode;
      const venue = stripHtml(venueRaw) || city;
      const isSigning = kind === 'signing';
      const sport = classifyByHeadliner(name, `${name} ${venue}`, '', 'other');

      events.push({
        id: 'csm_' + rawId.replace(/[^a-z0-9]+/gi, '_').slice(0, 52),
        player: name.slice(0, 80),
        title: isSigning ? `${name} — Public Autograph Signing` : `${name} — Sports Card & Memorabilia Show`,
        sport,
        date,
        endDate: endDate && endDate !== date ? endDate : undefined,
        venue: venue.slice(0, 85),
        city,
        link,
        notes: isSigning
          ? `${name} autograph signing event at ${venue} in ${city}.`
          : `${name} sports cards, autographs & memorabilia show at ${venue} in ${city}.`,
        source: 'cardshopmap.com',
        noMG: !isSigning,
        addedAt: todayStr,
      });
    }
  } catch (e) {
    console.warn('CardShopMap failed:', e.message);
  }
  return events;
}

// ── 13. WATERFRONT HALL & ULSTER HALL BELFAST (Henrik Larsson, Yorke & Cole, NI Legends, Frampton, Speakers) ──
async function fetchWaterfrontAndUlsterHall() {
  const events = [];
  const seenUrl = new Set();
  const listUrls = [
    'https://www.waterfront.co.uk/what-s-on/sport/',
    'https://www.waterfront.co.uk/what-s-on/an-audience-with/',
    'https://www.ulsterhall.co.uk/what-s-on/sport/',
    'https://www.ulsterhall.co.uk/what-s-on/an-audience-with/',
  ];
  const candidateUrls = new Set();
  const SKIP_WF_RE = /waterfront-hall-tour|sleeping-beauty|blues-brothers|candlelight|springsteen|snooker|betvictor|30th-anniversary|murderer|medium|paddy-mcdonnell|rachel-tucker|operation-mi6|shameless-night/i;

  for (const listUrl of listUrls) {
    try {
      const html = await fetchText(listUrl, 10000);
      const matches = [...html.matchAll(/href="(https?:\/\/www\.(?:waterfront|ulsterhall)\.co\.uk\/what-s-on\/([a-z0-9-]+)\/)"/gi)];
      for (const m of matches) {
        const [, fullUrl, slug] = m;
        if (/^(music|comedy|family|theatre|sport|dance|an-audience-with|visitor-experience)$/i.test(slug)) continue;
        if (SKIP_WF_RE.test(slug)) continue;
        candidateUrls.add(fullUrl);
      }
    } catch {}
  }

  const parsed = await mapConcurrent([...candidateUrls], 5, async (url) => {
    try {
      const html = await fetchText(url, 9000);
      const lds = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
      let evObj = null;
      for (const m of lds) {
        try {
          const j = JSON.parse(m[1]);
          const arr = Array.isArray(j) ? j : [j];
          const found = arr.find((x) => x && x['@type'] === 'Event');
          if (found) { evObj = found; break; }
        } catch {}
      }
      if (!evObj || !evObj.startDate) return null;
      const date = String(evObj.startDate).slice(0, 10);
      if (date < todayStr) return null;

      const rawName = stripHtml(evObj.name || '');
      const desc = stripHtml(evObj.description || '');
      const dedupKey = `${date}|${rawName.toLowerCase().replace(/[^a-z0-9]+/g, '')}`;
      if (seenUrl.has(dedupKey)) return null;
      seenUrl.add(dedupKey);

      const venue = stripHtml(evObj.location?.name || (url.includes('ulsterhall') ? 'Ulster Hall' : 'Waterfront Hall'));
      const city = 'Belfast, UK';
      const player = rawName
        .replace(/^(?:An\s+(?:Exclusive\s+)?(?:Evening|Audience)\s+with|Live\s+in\s+Conversation:\s*)/i, '')
        .trim();
      const isSportUrl = /larsson|yorke|cole|ni-legends|frampton/i.test(url + ' ' + rawName);
      const sport = classifyByHeadliner(player, `${rawName} ${desc}`, '', isSportUrl ? 'soccer' : 'book');

      return {
        id: 'wf_' + url.split('/').filter(Boolean).pop().replace(/[^a-z0-9]+/g, '_').slice(0, 52),
        player: player || rawName,
        title: rawName,
        sport,
        date,
        endDate: evObj.endDate && evObj.endDate.slice(0, 10) !== date ? evObj.endDate.slice(0, 10) : undefined,
        venue,
        city,
        link: url,
        notes: (desc || `${rawName} live at ${venue}, Belfast.`).slice(0, 260),
        source: url.includes('ulsterhall') ? 'ulsterhall.co.uk' : 'waterfront.co.uk',
        addedAt: todayStr,
        ...(typeof evObj.image === 'string' && /^https?:\/\//i.test(evObj.image) ? { img: evObj.image } : Array.isArray(evObj.image) && /^https?:\/\//i.test(evObj.image[0] || '') ? { img: evObj.image[0] } : {}),
      };
    } catch {
      return null;
    }
  });
  events.push(...parsed);
  return events;
}

// ── 14. FANE UK (Official Promoter of Barack Obama, Sports Legends, Authors & Hollywood Tours) ──
async function fetchFaneUK() {
  const events = [];
  try {
    const html = await fetchText('https://www.fane.co.uk/whats-on', 12000);
    const cardImgBySlug = new Map();
    for (const cm of html.matchAll(/<div class="cardv2--img">\s*<a href="(\/[^"]+)"[^>]*>[\s\S]{0,450}?<img[^>]+src="([^"]+)"/gi)) {
      if (cm[2] && !/no-image|placeholder/i.test(cm[2])) {
        cardImgBySlug.set(cm[1], cm[2].startsWith('http') ? cm[2] : `https://www.fane.co.uk${cm[2]}`);
      }
    }
    const slugs = [...new Set([...html.matchAll(/<div class="cardv2--img">\s*<a href="(\/[^"]+)"/gi)].map((m) => m[1]))];
    const SKIP_FANE = /bayeux-tapestry|candlelight|podcast|quiz/i;

    const results = await mapConcurrent(slugs.filter((s) => !SKIP_FANE.test(s)).slice(0, 40), 5, async (slug) => {
      const url = `https://www.fane.co.uk${slug}`;
      const page = await fetchText(url, 9000);
      const titleM = page.match(/<title>([\s\S]*?)<\/title>/i);
      const rawTitle = stripHtml(titleM ? titleM[1] : slug)
        .replace(/\s*Tickets\s*&\s*Tour\s*Dates\s*[-–|]\s*Fane.*$/i, '')
        .replace(/\s*[-–|]\s*Fane.*$/i, '')
        .trim();
      const dateBlockM = page.match(/<h3>Dates<\/h3>\s*<p>([\s\S]*?)<\/p>/i);
      const dateText = stripHtml(dateBlockM ? dateBlockM[1] : '');
      const dateMatches = [...dateText.matchAll(/\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(202[6-9])\b/gi)];
      if (!dateMatches.length) return null;

      // Pick first upcoming date on or after today
      let startIso = null;
      let endIso = null;
      for (const dm of dateMatches) {
        const mo = MONTHS[dm[2].toLowerCase().slice(0, 3)];
        if (!mo) continue;
        const iso = `${dm[3]}-${mo}-${dm[1].padStart(2, '0')}`;
        if (!startIso || iso >= todayStr) {
          if (!startIso) startIso = iso;
          endIso = iso;
        }
      }
      if (!endIso || endIso < todayStr) return null;
      const date = startIso >= todayStr ? startIso : todayStr;

      const priceM = page.match(/class="tickets_from_price"[^>]*>([\s\S]*?)<\/p>/i);
      const price = priceM ? stripHtml(priceM[1]).replace(/^Tickets\s+/i, '') : undefined;
      const metaDescM = page.match(/<meta\s+name="description"\s+content="([^"]+)"/i);
      const desc = stripHtml(metaDescM ? metaDescM[1] : `${rawTitle} — Live UK Theatre Tour by Fane Productions.`);

      const player = rawTitle
        .replace(/^(?:An\s+(?:Exclusive\s+)?(?:Evening|Audience)\s+with|In\s+Conversation\s+with|Live\s+with)\s+/i, '')
        .replace(/\s*[:–-]\s*(?:Live|UK\s+Tour|Tickets).*$/i, '')
        .trim();

      const sport = classifyByHeadliner(player, `${rawTitle} ${desc}`, '', 'book');

      return {
        id: 'fane_' + slug.replace(/[^a-z0-9]+/g, '_').slice(0, 52),
        player: player.slice(0, 80) || rawTitle.slice(0, 80),
        title: `${rawTitle} — Live UK Tour (Fane)`,
        sport,
        date,
        endDate: endIso !== date ? endIso : undefined,
        venue: 'UK Theatre Tour (Multiple Venues)',
        city: 'London, UK',
        price,
        link: url,
        notes: desc.slice(0, 260),
        source: 'fane.co.uk',
        addedAt: todayStr,
        ...(cardImgBySlug.get(slug) ? { img: cardImgBySlug.get(slug) } : {}),
      };
    });
    events.push(...results);
  } catch (e) {
    console.warn('Fane UK failed:', e.message);
  }
  return events;
}

// ── 15. MONOPOLY EVENTS UK COMIC-CONS (Liverpool, Scotland, Wales, Midlands, Manchester & Wrestling) ──
async function fetchMonopolyEventsUK() {
  const events = [];
  const SHOWS = [
    { name: 'Comic Con Liverpool', domain: 'https://www.comicconventionliverpool.co.uk', city: 'Liverpool, UK', venue: 'Exhibition Centre Liverpool', sport: 'celeb' },
    { name: 'Comic Con Scotland', domain: 'https://www.comicconventionscotland.co.uk', city: 'Edinburgh, UK', venue: 'Royal Highland Centre', sport: 'celeb' },
    { name: 'Comic Con Wales', domain: 'https://www.comicconventionwales.co.uk', city: 'Newport, UK', venue: 'ICC Wales', sport: 'celeb' },
    { name: 'Comic Con Midlands', domain: 'https://www.comicconventionmidlands.co.uk', city: 'Telford, UK', venue: 'Telford International Centre', sport: 'celeb' },
    { name: 'Comic Con Manchester', domain: 'https://www.comicconventionmanchester.co.uk', city: 'Manchester, UK', venue: 'BEC Arena', sport: 'celeb' },
    { name: 'For The Love of Wrestling', domain: 'https://www.fortheloveofwrestling.co.uk', city: 'Manchester, UK', venue: 'BEC Arena', sport: 'wrestling' },
  ];

  await mapConcurrent(SHOWS, 3, async (show) => {
    try {
      const html = await fetchText(`${show.domain}/guests`, 10000);
      const text = stripHtml(html);
      // Match ordinal date ranges like "24th-25th April, 2027" or "10-11 October 2027"
      const dm = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s*[-–&]\s*(\d{1,2})(?:st|nd|rd|th)?\s+(January|February|March|April|May|June|July|August|September|October|November|December),?\s+(202[6-9])\b/i);
      if (!dm) return;
      const mo = MONTHS[dm[3].toLowerCase().slice(0, 3)];
      if (!mo) return;
      const date = `${dm[4]}-${mo}-${dm[1].padStart(2, '0')}`;
      const endDate = `${dm[4]}-${mo}-${dm[2].padStart(2, '0')}`;
      if (date < todayStr) return;

      // Extract individual confirmed guests via Monopoly's "AVAILABLE 8x10 IMAGES" links
      const guestRe = /href="(https?:\/\/[^"]+\/([a-z0-9-]+))"[^>]*aria-label="AVAILABLE 8x10/gi;
      const seen = new Set();
      let m;
      let guestCount = 0;
      while ((m = guestRe.exec(html)) !== null) {
        const [, gUrl, gSlug] = m;
        if (seen.has(gSlug) || /guests|tickets|faqs|app|home|shop/i.test(gSlug)) continue;
        seen.add(gSlug);
        const guestName = titleCase(gSlug.replace(/-/g, ' '));
        if (guestName.length < 4) continue;

        // Extract Auto/Photo pricing just before the button
        const pre = stripHtml(html.slice(Math.max(0, m.index - 450), m.index));
        const priceM = pre.match(/Auto:\s*(£\d+(?:\.\d{2})?)/i);
        const price = priceM ? `Auto ${priceM[1]}` : undefined;

        events.push({
          id: `mon_${show.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${gSlug}`.slice(0, 62),
          player: guestName,
          title: `${show.name} ${dm[4]} — Autographs & Photo Ops`,
          sport: show.sport,
          date,
          endDate,
          venue: show.venue,
          city: show.city,
          price,
          link: gUrl,
          notes: `${guestName} appearing in person for autographs & photo ops at ${show.name} (${show.venue}, ${show.city}).`,
          source: new URL(show.domain).hostname.replace(/^www\./, ''),
          addedAt: todayStr,
        });
        guestCount++;
      }

      // Skip generic fallback show cards when no individual guests are announced yet
    } catch {}
  });

  return events;
}

// ── 16. SEETICKETS UK ("An Evening With" Sports Legends & Live Conversations) + SIXTH & I DC ──
async function fetchSeeTicketsAndSixthAndI() {
  const events = [];

  // 16a. SeeTickets UK targeted searches
  const ST_QUERIES = [
    'https://www.seetickets.com/search?q=evening+with+legends',
    'https://www.seetickets.com/search?q=evening+with+football',
    'https://www.seetickets.com/search?q=an+evening+with',
    'https://www.seetickets.com/search?q=in+conversation+with',
  ];
  const ST_KEEP = /\b(an?\s+evening\s+with|in\s+conversation\s+with|legends|dyche|vaughan|cohen|larsson|cantona|gerrard|robson|gascoigne|redknapp|hoddle|hurst|obama|boxing|football|rugby|cricket)\b/i;
  const ST_SKIP = /\b(tribute|candlelight|band|choir|orchestra|symphony|babyshambles|black\s+flag|rak-su|drag|burlesque|medium|psychic|murder\s+mystery|comedy\s+club|rave|dj\s+set|opera|ballet|pink\s+floyd|fleetwood|queen\s+by|abba)\b/i;
  const seenSt = new Set();

  for (const qUrl of ST_QUERIES) {
    try {
      const html = await fetchText(qUrl, 10000);
      const blocks = html.split('<li class="g-blocklist-item">').slice(1);
      for (const b of blocks) {
        const hrefM = b.match(/href="(\/(?:event|tour)\/[^"?#]+)"/i);
        const titleM = b.match(/<span class="event-title">([\s\S]*?)<\/span>/i);
        const venueM = b.match(/<span class="ev-listing-venue">[\s\S]*?<\/svg>([\s\S]*?)<\/span>/i);
        const dateM = b.match(/datetime="(\d{2})\/(\d{2})\/(\d{4})"/i);
        if (!hrefM || !titleM || !dateM) continue;

        const link = `https://www.seetickets.com${hrefM[1]}`;
        if (seenSt.has(link)) continue;
        const title = stripHtml(titleM[1]);
        if (!ST_KEEP.test(title) || ST_SKIP.test(title)) continue;

        const date = `${dateM[3]}-${dateM[2]}-${dateM[1]}`;
        if (date < todayStr) continue;
        seenSt.add(link);

        const venueFull = stripHtml(venueM ? venueM[1] : '');
        const parts = venueFull.split(',').map((s) => s.trim()).filter(Boolean);
        const venue = parts[0] || 'UK Theatre Venue';
        const city = parts.length > 1 ? `${parts[parts.length - 1]}, UK` : 'United Kingdom';
        const player = title
          .replace(/^[-–\s]*(?:An?\s+(?:Exclusive\s+)?(?:Evening|Audience)\s+With|In\s+Conversation\s+With)\s+/i, '')
          .replace(/[-–\s]+$/, '')
          .trim();
        if (!player || player.length < 4) continue;

        const sport = classifyByHeadliner(player, title, '', /rugby|cricket|ben cohen|michael vaughan/i.test(title) ? 'other' : 'book');
        const stImgM = b.match(/https:\/\/c\.ststat\.net\/content\/entimg\/[^"'\s)]+/i);
        events.push({
          id: 'st_' + hrefM[1].replace(/[^a-z0-9]+/gi, '_').slice(0, 56),
          player,
          title,
          sport,
          date,
          venue,
          city,
          link,
          notes: `${title} live at ${venueFull || venue}. Official tickets via SeeTickets UK.`,
          source: 'seetickets.com',
          addedAt: todayStr,
          ...(stImgM ? { img: stImgM[0] } : {}),
        });
      }
    } catch {}
    await sleep(300);
  }

  // 16b. Sixth & I Washington DC (Authors, Politicians & Public Figures — clean JSON-LD)
  try {
    const html = await fetchText('https://www.sixthandi.org/events/', 10000);
    const lds = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
    for (const m of lds) {
      let arr;
      try { arr = JSON.parse(m[1]); } catch { continue; }
      const list = Array.isArray(arr) ? arr : [arr];
      for (const ev of list) {
        if (!ev || ev['@type'] !== 'Event' || !ev.name || !ev.startDate || !ev.url) continue;
        const name = stripHtml(ev.name);
        const desc = stripHtml(ev.description || '');
        if (!/\b(in conversation|book|author|signing|meet\s*&\s*greet|senator|governor|president|journalist|memoir|talk)\b/i.test(`${name} ${desc}`)) continue;
        if (/\b(shabbat|torah|hebrew|meditation|yoga|passover|hanukkah|purim|seder|minyan|havdalah)\b/i.test(name)) continue;
        const date = String(ev.startDate).slice(0, 10);
        if (date < todayStr) continue;

        events.push({
          id: 's6i_' + ev.url.split('/').filter(Boolean).pop().replace(/[^a-z0-9]+/g, '_').slice(0, 52),
          player: name.slice(0, 80),
          title: `${name} — Live Conversation & Book Event`,
          sport: 'book',
          date,
          venue: 'Sixth & I Historic Synagogue',
          city: 'Washington, DC',
          link: ev.url,
          notes: desc.slice(0, 260),
          source: 'sixthandi.org',
          addedAt: todayStr,
          ...(typeof ev.image === 'string' && /^https?:\/\//i.test(ev.image) ? { img: ev.image } : Array.isArray(ev.image) && /^https?:\/\//i.test(ev.image[0] || '') ? { img: ev.image[0] } : {}),
        });
      }
    }
  } catch {}

  return events;
}

// ── 17. GOOGLE NEWS RSS — EUROPEAN CLUB SIGNINGS (Spain LaLiga, Italy Serie A, Germany Bundesliga) ──
async function fetchEuropeanClubSigningsRSS() {
  const events = [];
  const FEEDS = [
    { url: 'https://news.google.com/rss/search?q=%22firma+de+aut%C3%B3grafos%22+OR+%22sesi%C3%B3n+de+firmas%22+futbol+when:14d&hl=es&gl=ES&ceid=ES:es', country: 'Spain', lang: 'es', defaultSport: 'soccer' },
    { url: 'https://news.google.com/rss/search?q=%22Autogrammstunde%22+Fu%C3%9Fball+OR+Bundesliga+when:14d&hl=de&gl=DE&ceid=DE:de', country: 'Germany', lang: 'de', defaultSport: 'soccer' },
    { url: 'https://news.google.com/rss/search?q=%22Autogrammstunde%22+OR+%22Signierstunde%22+when:14d&hl=de&gl=DE&ceid=DE:de', country: 'Germany', lang: 'de', defaultSport: 'celeb' },
    { url: 'https://news.google.com/rss/search?q=%22Meet+%26+Greet%22+OR+%22Meet+and+Greet%22+Deutschland+OR+Berlin+OR+M%C3%BCnchen+OR+K%C3%B6ln+when:14d&hl=de&gl=DE&ceid=DE:de', country: 'Germany', lang: 'de', defaultSport: 'celeb' },
    { url: 'https://news.google.com/rss/search?q=%22Autogrammstunde%22+OR+%22Meet+%26+Greet%22+when:14d&hl=de&gl=AT&ceid=AT:de', country: 'Austria', lang: 'de', defaultSport: 'celeb' },
    { url: 'https://news.google.com/rss/search?q=%22Autogrammstunde%22+OR+%22Meet+%26+Greet%22+when:14d&hl=de&gl=CH&ceid=CH:de', country: 'Switzerland', lang: 'de', defaultSport: 'celeb' },
    { url: 'https://news.google.com/rss/search?q=%22meet+and+greet%22+OR+%22firma+autografi%22+calcio+OR+calciatore+when:14d&hl=it&gl=IT&ceid=IT:it', country: 'Italy', lang: 'it', defaultSport: 'soccer' },
  ];
  const EU_MONTHS = {
    enero: '01', febrero: '02', marzo: '03', abril: '04', mayo: '05', junio: '06',
    julio: '07', agosto: '08', septiembre: '09', octubre: '10', noviembre: '11', diciembre: '12',
    gennaio: '01', febbraio: '02', aprile: '04', maggio: '05', giugno: '06',
    luglio: '07', settembre: '09', ottobre: '10', novembre: '11', dicembre: '12',
    januar: '01', februar: '02', märz: '03', maerz: '03', april: '04', mai: '05', juni: '06',
    juli: '07', august: '08', september: '09', oktober: '10', november: '11', dezember: '12',
  };

  for (const feed of FEEDS) {
    try {
      const xml = await fetchText(feed.url, 10000);
      const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].map((m) => m[1]);
      for (const raw of items.slice(0, 12)) {
        const titleM = raw.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
        const linkM = raw.match(/<link>([\s\S]*?)<\/link>/i);
        const pubM = raw.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
        if (!titleM || !linkM) continue;
        const title = stripHtml(titleM[1]).replace(/\s*[-–|]\s*[^-–|]{2,40}$/, '').trim();
        const link = linkM[1].trim();
        if (!/autogrammstunde|signierstunde|buchsignierung|firma\s+de\s+aut[oó]grafos|sesi[oó]n\s+de\s+firmas|firma\s+autografi|meet\s*(?:&|and)\s*greet/i.test(title)) continue;
        // Skip clearly past recap articles ("grande successo", "éxito", "video")
        if (/\b(video|galer[ií]a|grande\s+successo|fotos|resumen|war\s+ein\s+erfolg|begeisterte|rückblick)\b/i.test(title)) continue;

        // Parse explicit EU date in title like "12. Dezember" or "15 de diciembre"
        let date = null;
        const dm = title.match(/\b(\d{1,2})\.?\s+(?:de\s+)?(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|gennaio|febbraio|aprile|maggio|giugno|luglio|settembre|ottobre|novembre|dicembre|januar|februar|m[äa]rz|april|mai|juni|juli|august|september|oktober|november|dezember)\b/i);
        if (dm) {
          const mo = EU_MONTHS[dm[2].toLowerCase()];
          if (mo) {
            const curMo = new Date().getMonth() + 1;
            const curYr = new Date().getFullYear();
            const yr = Number(mo) < curMo ? curYr + 1 : curYr;
            date = `${yr}-${mo}-${dm[1].padStart(2, '0')}`;
          }
        }
        // Only add when we have a confirmed upcoming date >= today
        if (!date || date < todayStr) continue;

        events.push({
          id: 'gnews_' + `${feed.lang}_${date}_${title}`.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 54),
          player: title.slice(0, 80),
          title,
          sport: classifyByHeadliner(title, title, '', feed.defaultSport || 'soccer'),
          date,
          venue: `Club / Store Signing (${feed.country})`,
          city: feed.country,
          link,
          notes: title,
          source: 'news.google.com',
          lang: feed.lang,
          addedAt: todayStr,
        });
      }
    } catch {}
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

// ── 18. SPAIN — TODOSTUSLIBROS NATIONAL BOOKSTORE SIGNINGS (Madrid, Barcelona, Valencia, Sevilla...) ──
async function fetchSpainTodosTusLibros() {
  const events = [];
  const ES_MONTHS = {
    ene: '01', feb: '02', mar: '03', abr: '04', may: '05', jun: '06',
    jul: '07', ago: '08', sep: '09', oct: '10', nov: '11', dic: '12',
  };
  const SKIP_ES = /\b(cuentacuentos|infantil|niñ[oa]s|beb[eé]s|club de lectura|taller de escritura|taller creativo|lectura compartida|navidad en familia|bingo|mercadillo|juegos de mesa|manualidades)\b/i;
  const KEEP_ES = /\b(presentaci[oó]n|firma|encuentro|charla|coloquio|conversaci[oó]n|di[aá]logo|autor|autora|con\s+[A-ZÁÉÍÓÚÑ])\b/i;

  try {
    const html = await fetchText('https://www.todostuslibros.com/actividades', 14000);
    const cards = html.split('<div class="col-sm-6 col-md-4 activity">').slice(1);
    const seen = new Set();

    for (const c of cards) {
      if (events.length >= 45) break;
      const hrefM = c.match(/href="(https?:\/\/www\.todostuslibros\.com\/actividad\/\d+)"/i);
      const dayM = c.match(/<span class="day">\s*(\d{1,2})\s*<\/span>/i);
      const monM = c.match(/<span class="month">\s*([a-záéíóú]{3})\s+(202[6-9])\s*<\/span>/i);
      const hourM = c.match(/<span class="hour">[\s\S]*?(\d{1,2}:\d{2})\s*<\/span>/i);
      const venueM = c.match(/<span class="data">\s*<a[^>]*>([\s\S]*?)<\/a>\s*<p>([\s\S]*?)<\/p>/i);
      const titleM = c.match(/<h3>\s*<a[^>]*>([\s\S]*?)<\/a>/i);
      const imgM = c.match(/<img[^>]+src="(https?:\/\/[^"]+)"/i);

      if (!hrefM || !dayM || !monM || !titleM) continue;
      const link = hrefM[1];
      if (seen.has(link)) continue;

      const mo = ES_MONTHS[monM[1].toLowerCase()];
      if (!mo) continue;
      const date = `${monM[2]}-${mo}-${dayM[1].padStart(2, '0')}`;
      if (date < todayStr) continue;

      const rawTitle = stripHtml(titleM[1]);
      if (!rawTitle || rawTitle.length < 8 || SKIP_ES.test(rawTitle) || !KEEP_ES.test(rawTitle)) continue;
      seen.add(link);

      // Extract author/person name when present (e.g. "Presentación literaria: NIEVES CONCOSTRINA, Corona Nostra" or "... con Javier Sierra")
      let player = rawTitle
        .replace(/^(?:Presentaci[oó]n(?:\s+literaria|\s+del\s+libro|\s+y\s+firma|\s+de)?|Firma\s+de\s+libros|Encuentro(?:\s+literario)?|Charla|Coloquio)\s*[:–—-]?\s*/i, '')
        .trim();
      const conMatch = rawTitle.match(/\bcon\s+(?:el\s+autor\s+|la\s+autora\s+)?([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ-]+){1,2})/);
      if (conMatch) {
        player = conMatch[1].trim();
      } else {
        const beforeComma = player.split(/[,|–—(]/)[0].trim();
        if (/^[A-ZÁÉÍÓÚÑ\s.'-]{5,38}$/.test(beforeComma)) {
          player = beforeComma.split(/\s+/).map((w) => w.charAt(0) + w.slice(1).toLowerCase()).join(' ');
        } else if (beforeComma.length >= 4 && beforeComma.length <= 48) {
          player = beforeComma;
        }
      }

      const venue = stripHtml(venueM ? venueM[1] : 'Librería en España');
      const addrText = stripHtml(venueM ? venueM[2] : '');
      const cityPart = addrText.split(',').pop()?.trim() || '';
      const city = cityPart && !/^\d+$/.test(cityPart) ? `${cityPart}, Spain` : 'Madrid, Spain';
      const img = imgM && !/default|placeholder|no-image/i.test(imgM[1]) ? encodeURI(imgM[1]) : undefined;

      const sport = classifyByHeadliner(player, rawTitle, '', 'book');
      events.push({
        id: 'ttl_' + link.split('/').pop(),
        player: player.slice(0, 80),
        title: rawTitle.slice(0, 120),
        sport,
        date,
        time: hourM ? hourM[1] : undefined,
        venue: venue.slice(0, 80),
        city,
        link,
        notes: `${rawTitle} at ${venue} (${addrText || city}). Book signing & author appearance in Spain.`,
        source: 'todostuslibros.com',
        lang: 'es',
        addedAt: todayStr,
        ...(img ? { img } : {}),
      });
    }
  } catch (e) {
    console.warn('Spain TodosTusLibros failed:', e.message);
  }
  return events;
}

// ── 19. ITALY — MONDADORI STORE (Instore Tours & Firmacopie) + LA FELTRINELLI ──
async function fetchItalyMondadoriAndFeltrinelli() {
  const events = [];

  // 19a. Mondadori Store Italy — MAJOR ARTIST/CELEB INSTORE TOURS ONLY (e.g. Il Volo, Pinguini Tattici Nucleari)
  // Generic local bookstore /event/ calendar & laFeltrinelli removed to keep only globally recognizable stars.
  try {
    const tourHtml = await fetchText('https://eventi.mondadoristore.it/it/tour/?type=upcoming', 10000).catch(() => '');
    const eventUrls = new Set();

    // Expand active major artist/celebrity instore tours only
    const tourUrls = [...new Set([...tourHtml.matchAll(/href="(https?:\/\/eventi\.mondadoristore\.it\/it\/tour\/[^"?]+\/\d+\/)"/gi)].map((m) => m[1]))]
      .filter((u) => !/natale-in-libreria|esordi-un-ciclo|bambini|natale/i.test(u));

    await mapConcurrent(tourUrls.slice(0, 10), 4, async (tUrl) => {
      try {
        const th = await fetchText(tUrl, 9000);
        for (const m of th.matchAll(/href="(https?:\/\/eventi\.mondadoristore\.it\/it\/event\/(202[6-9])\/(\d{2})\/(\d{2})\/[^"]+)"/gi)) {
          const iso = `${m[2]}-${m[3]}-${m[4]}`;
          if (iso >= todayStr && !m[1].endsWith('/ical/')) eventUrls.add(m[1]);
        }
      } catch {}
    });

    const parsedMondadori = await mapConcurrent([...eventUrls].slice(0, 35), 5, async (eUrl) => {
      try {
        const html = await fetchText(eUrl, 9000);
        const ldM = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/i);
        if (!ldM) return null;
        const ld = JSON.parse(ldM[1]);
        const name = stripHtml(ld.name || '');
        const desc = stripHtml(ld.description || '');
        if (!name || /babbo natale|secret santa|bambini|laboratorio/i.test(name)) return null;

        const dm = eUrl.match(/\/event\/(202[6-9])\/(\d{2})\/(\d{2})\//);
        const date = dm ? `${dm[1]}-${dm[2]}-${dm[3]}` : String(ld.startDate || '').slice(0, 10);
        if (!date || date < todayStr) return null;

        const timeM = desc.match(/\bore\s+(\d{1,2}:\d{2})\b/i);
        const rawPlayer = name
          .split(/\s+(?:incontra(?:no)?|firma(?:no)?|presenta(?:no)?)\s+/i)[0]
          .replace(/^I\s+(?=Pinguini)/i, '')
          .trim();
        const player = rawPlayer.length >= 3 && rawPlayer.length <= 70 ? rawPlayer : name.slice(0, 70);

        const cityTitleM = html.match(/<title>[^<]*,\s*([A-ZÀ-Ý][A-ZÀ-Ý\s'-]{2,24}),\s*(?:GEN|FEB|MAR|APR|MAG|GIU|LUG|AGO|SET|OTT|NOV|DIC)/i);
        const cityRaw = cityTitleM ? titleCase(cityTitleM[1].trim()) : (ld.location?.address?.addressLocality || '');
        const city = cityRaw ? `${cityRaw}, Italy` : 'Milan, Italy';
        const venue = stripHtml(ld.location?.name || desc.match(/Mondadori[^-–|]{0,50}/i)?.[0] || 'Mondadori Store');
        const img = typeof ld.image === 'string' ? ld.image : (ld.image?.url || ld.image?.[0]);
        const isMusic = ld['@type'] === 'MusicEvent' || /\b(album|disco|cd|vinile|sony music|universal music|warner music|cantante)\b/i.test(`${name} ${desc}`);
        const sport = classifyByHeadliner(player, `${name} ${desc}`, '', isMusic ? 'celeb' : 'book');

        return {
          id: 'mond_' + eUrl.split('/').filter(Boolean).pop(),
          player,
          title: `${name.slice(0, 115)}`,
          sport,
          date,
          time: timeM ? timeM[1] : undefined,
          venue: venue.slice(0, 80),
          city,
          link: eUrl,
          notes: `Official Mondadori Store firmacopie / meet & greet in ${city}. ${desc.slice(0, 180)}`,
          source: 'eventi.mondadoristore.it',
          lang: 'it',
          addedAt: todayStr,
          ...(img && /^https?:\/\//i.test(img) ? { img } : {}),
        };
      } catch {
        return null;
      }
    });
    events.push(...parsedMondadori);
  } catch (e) {
    console.warn('Italy Mondadori failed:', e.message);
  }

  // laFeltrinelli removed — only major globally notable artists/athletes pass the Wikipedia Notability Gate.
  return events;
}

// ── 20. CHICAGO SPORTS SPECTACULAR (100+ Named NBA, WNBA, NFL, MLB, NHL, WWE & Celeb Guests) ──
async function fetchChicagoSportsSpectacular() {
  const events = [];
  try {
    const [homeHtml, guestsHtml] = await Promise.all([
      fetchText('https://www.chicagosportsspectacular.com/', 12000),
      fetchText('https://www.chicagosportsspectacular.com/pages/all-guests', 12000),
    ]);
    const dateM = homeHtml.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})[-–](\d{1,2}),?\s+(202[6-9])\b/i);
    if (!dateM) return events;
    const mo = MONTHS[dateM[1].toLowerCase().slice(0, 3)];
    const date = `${dateM[4]}-${mo}-${dateM[2].padStart(2, '0')}`;
    const endDate = `${dateM[4]}-${mo}-${dateM[3].padStart(2, '0')}`;
    if (date < todayStr) return events;

    const cards = guestsHtml.split('<li\n').length > 5
      ? guestsHtml.split('class="multicolumn-list__item').slice(1)
      : guestsHtml.split('multicolumn-card content-container').slice(1);
    const seen = new Set();

    for (const c of cards) {
      const h3M = c.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
      if (!h3M) continue;
      // Join <p>First</p><p>Last</p> with space
      const rawName = h3M[1].replace(/<\/p>\s*<p[^>]*>/gi, ' ').replace(/<[^>]+>/g, ' ');
      const name = stripHtml(rawName).replace(/\s+/g, ' ').trim();
      if (!name || name.length < 4 || name.length > 42 || /subscribe|country|region|email list/i.test(name)) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const imgM = c.match(/<img[^>]+src="((?:https?:)?\/\/[^"]+)"/i);
      let img;
      if (imgM) {
        img = imgM[1].startsWith('//') ? `https:${imgM[1]}` : imgM[1];
        img = img.replace(/width=\d+/i, 'width=400');
      }

      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const sport = classifyByHeadliner(name, `${name} Chicago Sports Spectacular`, '', 'celeb');
      events.push({
        id: `css_${date}_${slug}`.slice(0, 60),
        player: name,
        title: `Chicago Sports Spectacular — Public Autograph Signing & Photo Op`,
        sport,
        date,
        endDate,
        venue: 'Donald E. Stephens Convention Center',
        city: 'Rosemont, IL',
        link: `https://www.chicagosportsspectacular.com/pages/all-guests#${slug}`,
        notes: `${name} appearing in person for autographs & photo ops at Chicago Sports Spectacular (${dateM[0]}), Rosemont / Chicago, IL.`,
        source: 'chicagosportsspectacular.com',
        addedAt: todayStr,
        ...(img ? { img } : {}),
      });
    }
  } catch (e) {
    console.warn('Chicago Sports Spectacular failed:', e.message);
  }
  return events;
}

// ── 21. NBA EXPERIENCES OFFICIAL VIP MEET & GREET PACKAGES (US, Paris, Manchester, Mexico) ──
async function fetchNBAExperiences() {
  const events = [];
  const CATALOG = [
    { slug: '/nba-cup-2026', title: 'Emirates NBA Cup 2026 — Official NBA Legends VIP Meet & Greet', date: '2026-12-12', endDate: '2026-12-15', venue: 'T-Mobile Arena', city: 'Las Vegas, NV' },
    { slug: '/nba-paris-game-2027', title: 'NBA Paris Game 2027 — Official NBA Legends VIP Meet & Greet', date: '2027-01-21', endDate: '2027-01-23', venue: 'Accor Arena', city: 'Paris, France' },
    { slug: '/nba-manchester-game-2027', title: 'NBA Manchester Game 2027 — Official NBA Legends VIP Meet & Greet', date: '2027-01-14', endDate: '2027-01-16', venue: 'Co-op Live', city: 'Manchester, UK' },
    { slug: '/nba-all-star-2027', title: 'NBA All-Star 2027 — Official NBA Legends VIP Meet & Greet Packages', date: '2027-02-19', endDate: '2027-02-21', venue: 'Footprint Center', city: 'Phoenix, AZ' },
    { slug: '/nba-draft-2027', title: 'NBA Draft 2027 — Official VIP Prospect & Legends Meet & Greet', date: '2027-06-24', endDate: '2027-06-25', venue: 'Barclays Center', city: 'Brooklyn, NY' },
    { slug: '/nba-summer-league-2027', title: 'NBA Summer League 2027 — Official NBA Player & Legend VIP Experience', date: '2027-07-09', endDate: '2027-07-19', venue: 'Thomas & Mack Center', city: 'Las Vegas, NV' },
    { slug: '/nba-mexico-city-game-2027', title: 'NBA Mexico City Game 2027 — Official NBA Legends VIP Meet & Greet', date: '2027-11-06', endDate: '2027-11-06', venue: 'Arena CDMX', city: 'Mexico City, Mexico' },
  ];
  try {
    const home = await fetchText('https://nbaexperiences.com/', 10000);
    for (const item of CATALOG) {
      if (item.date < todayStr) continue;
      if (!home.includes(item.slug)) continue;
      events.push({
        id: 'nbaexp_' + item.slug.replace(/[^a-z0-9]+/g, '_').replace(/^_/, ''),
        player: `NBA Legends — ${item.title.split('—')[0].trim()}`,
        title: item.title,
        sport: 'basketball',
        date: item.date,
        endDate: item.endDate !== item.date ? item.endDate : undefined,
        venue: item.venue,
        city: item.city,
        link: `https://nbaexperiences.com${item.slug}`,
        notes: `Official NBA Experiences VIP package featuring NBA Legend meet & greets, photo opportunities, pre-game hospitality, and courtside access at ${item.venue}.`,
        source: 'nbaexperiences.com',
        addedAt: todayStr,
      });
    }
  } catch (e) {
    console.warn('NBA Experiences failed:', e.message);
  }
  return events;
}

// ── 22. TSE BUFFALO DIRECT SHOPIFY (In-Person Public Autograph Tickets) ──
async function fetchTSEBuffaloDirect() {
  const events = [];
  try {
    const data = JSON.parse(await fetchText('https://tsebuffalo.com/collections/upcoming-buffalo-signings/products.json?limit=50', 10000));
    for (const p of data.products || []) {
      const title = stripHtml(p.title || '');
      if (!/autograph ticket|in person|public signing|photo op/i.test(title) || /mail-?in|send-?in/i.test(title)) continue;
      const body = stripHtml(p.body_html || '');
      const date = parseMonthDayYear(`${title} ${body}`);
      if (!date || date < todayStr) continue;
      const byM = title.match(/\bby\s+([A-Z][a-zA-Z.'-]+(?:\s+[A-Z][a-zA-Z.'-]+){1,2})/);
      const player = byM ? byM[1].trim() : title.replace(/^(?:AUTOGRAPH TICKET:?|PRE-?SALE:?)\s*/i, '').slice(0, 60);
      const price = p.variants?.[0]?.price ? `From $${Math.round(Number(p.variants[0].price))}` : undefined;
      const img = p.images?.[0]?.src;
      const sport = classifyByHeadliner(player, `${title} ${body}`, '', 'football');
      events.push({
        id: `tse_${p.handle}`.slice(0, 60),
        player,
        title: `${player} — Public Autograph Signing (TSE Buffalo)`,
        sport,
        date,
        venue: 'TSE Retail Store / Buffalo Area',
        city: 'Buffalo, NY',
        price,
        link: `https://tsebuffalo.com/products/${p.handle}`,
        notes: body.slice(0, 240) || title,
        source: 'tsebuffalo.com',
        addedAt: todayStr,
        ...(img ? { img } : {}),
      });
    }
  } catch (e) {
    console.warn('TSE Buffalo direct failed:', e.message);
  }
  return events;
}

// ── 23. ENGLISH WIKIPEDIA NOTABILITY GATE (Purges anonymous/unknown locals from open sources) ──
const OPEN_SOURCE_RE = /^(?:eventbrite\.|eventi\.mondadoristore\.it|lafeltrinelli\.it|todostuslibros\.com|please\.co|vipnation\.com)/i;
const BANNED_BOOKSTORE_RE = /^(?:lafeltrinelli\.it|todostuslibros\.com)$/i;
const NOTABLE_BRAND_RE = /\b(nba\s+legends|nba\s+all-?star|arsenal\s+legends|liverpool\s+legends|manchester\s+united\s+legends|chelsea\s+legends|leeds\s+united\s+legends|celtic\s+legends|rangers\s+legends|operazione\s+nostalgia|wwe)\b/i;
const WIKI_PERSON_DESC_RE = /\b(born\s+\d{4}|\d{4}[–-]\d{4}|player|footballer|athlete|boxer|wrestler|actor|actress|singer|songwriter|vocalist|musician|guitarist|drummer|pianist|saxophonist|dj|producer|band|trio|duo|group|rapper|politician|president|prime minister|writer|novelist|author|journalist|broadcaster|presenter|comedian|director|coach|manager|celebrity|personality|entertainer|chef|host|model|driver|fighter|champion|olympian|psychotherapist|therapist|podcaster)\b/i;

function extractCandidateNames(ev) {
  const raw = `${ev.player || ''}`;
  const cleaned = raw
    .replace(/^(?:Dédicace|Rencontre\s*(?:&|et)\s*Dédicace|Dialogo\s+con|Incontro\s+con|Firmacopie(?:\s+natalizio)?\s+con|Firma\s+de|Meet\s*(?:&|and)\s*Greet\s+with|Meet|An\s+Evening\s+with|A\s+Night\s+with|Talk\s+and\s+Book\s+Signing\s+with(?:\s+Bestselling\s+Author)?|Book\s+Signing\s+with(?:\s+Author)?|New\s+Years?\s+Eve\s+with|Leeds\s+United\s+Legends|Arsenal\s+Legends|Liverpool\s+Legends)\s+/i, '')
    .replace(/\s+(?:at|in|@|-|–|—|\|)\s+.*$/i, '')
    .replace(/\s+(?:Book\s+Signing|Author\s+Talk|Arsenal\s+Legends.*|Meet\s*(?:&|and)\s*Greet.*|Autograph.*)$/i, '')
    .trim();

  const parts = cleaned
    .split(/\s*(?:&|\band\b|,|\be\b|\by\b)\s*/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4 && s.length <= 45);

  const out = new Set();
  for (const p of parts) {
    const norm = p === p.toUpperCase() || /\b[A-Z]{4,}\b/.test(p) ? titleCase(p) : p;
    out.add(norm);
  }
  return [...out];
}

async function filterByWikipediaNotability(events) {
  const openEvents = events.filter((ev) => OPEN_SOURCE_RE.test(ev.source || ''));
  if (!openEvents.length) return events;

  const eventCandidates = new Map();
  const allNames = new Set();
  for (const ev of openEvents) {
    if (BANNED_BOOKSTORE_RE.test(ev.source || '')) continue;
    if (NOTABLE_BRAND_RE.test(`${ev.player || ''} ${ev.title || ''}`)) continue;
    const names = extractCandidateNames(ev);
    eventCandidates.set(ev.link, names);
    for (const n of names) allNames.add(n);
  }

  const notableNames = new Set();
  const disambigNames = new Set();
  const nameList = [...allNames];

  async function queryWikiBatch(titles, onMatch, onDisambig) {
    for (let i = 0; i < titles.length; i += 40) {
      const batch = titles.slice(i, i + 40);
      const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(batch.join('|'))}&redirects=1&prop=info|pageprops&format=json`;
      try {
        const res = await fetch(url, {
          headers: { 'User-Agent': 'MeetGreetEvents/1.0 (https://meetandgreet.events)', Accept: 'application/json' },
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) continue;
        const data = await res.json();
        const normMap = new Map();
        for (const n of data.query?.normalized || []) normMap.set(n.from, n.to);
        const redirMap = new Map();
        for (const r of data.query?.redirects || []) redirMap.set(r.from, r.to);

        const pagesByTitle = new Map();
        const disambigTitles = new Set();
        for (const p of Object.values(data.query?.pages || {})) {
          if (!p || p.missing !== undefined) continue;
          if (p.pageprops && 'disambiguation' in p.pageprops) {
            disambigTitles.add(p.title);
            continue;
          }
          if ((p.length || 0) < 6000) continue;
          const shortDesc = p.pageprops?.['wikibase-shortdesc'] || '';
          if (!WIKI_PERSON_DESC_RE.test(shortDesc)) {
            disambigTitles.add(p.title);
            continue;
          }
          pagesByTitle.set(p.title, true);
        }

        for (const orig of batch) {
          let cur = normMap.get(orig) || orig;
          cur = redirMap.get(cur) || cur;
          if (pagesByTitle.has(cur)) onMatch(orig);
          else if (onDisambig && disambigTitles.has(cur)) onDisambig(orig);
        }
      } catch {}
      await sleep(150);
    }
  }

  await queryWikiBatch(
    nameList,
    (orig) => notableNames.add(orig),
    (orig) => disambigNames.add(orig)
  );

  // Fallback for bands/artists whose Wikipedia title is a disambiguation page (e.g. "Creed (band)", "Foreigner (band)", "Mario (singer)")
  if (disambigNames.size > 0) {
    const SUFFIXES = [' (band)', ' (musician)', ' (singer)', ' (DJs)'];
    const variantToOrig = new Map();
    const variants = [];
    for (const orig of disambigNames) {
      if (notableNames.has(orig)) continue;
      for (const sfx of SUFFIXES) {
        const v = `${orig}${sfx}`;
        variantToOrig.set(v, orig);
        variants.push(v);
      }
    }
    await queryWikiBatch(variants, (v) => {
      const orig = variantToOrig.get(v);
      if (orig) notableNames.add(orig);
    });
  }

  let dropped = 0;
  const kept = events.filter((ev) => {
    const src = ev.source || '';
    if (!OPEN_SOURCE_RE.test(src)) return true;
    if (BANNED_BOOKSTORE_RE.test(src)) { dropped++; return false; }
    if (NOTABLE_BRAND_RE.test(`${ev.player || ''} ${ev.title || ''}`)) return true;
    const names = eventCandidates.get(ev.link) || [];
    const ok = names.some((n) => notableNames.has(n));
    if (!ok) dropped++;
    return ok;
  });

  console.log(`  [Notability Gate] Dropped ${dropped} anonymous/non-notable open-source events (kept ${openEvents.length - dropped}/${openEvents.length} verified notable figures)`);
  return kept;
}

// ── 24. TICKETMASTER DISCOVERY API — VIP MEET & GREET PACKAGES & UPGRADES ───
const TM_COUNTRIES = ['US', 'CA', 'GB', 'IE', 'AU', 'DE', 'AT', 'CH', 'FR', 'ES', 'IT', 'NL', 'MX'];
const TM_COUNTRY_NAME = {
  US: 'USA', CA: 'Canada', GB: 'UK', IE: 'Ireland', AU: 'Australia',
  DE: 'Germany', AT: 'Austria', CH: 'Switzerland', FR: 'France', ES: 'Spain', IT: 'Italy', NL: 'Netherlands', MX: 'Mexico',
};
const TM_SKIP_RE = /\b(parking|lounge\s+only|fast\s+lane|skip\s+the\s+line|early\s+entry\s+only|amped.?up|photo.?merch.?upsell|bluey|paw\s+patrol|peppa\s+pig|disney\s+on\s+ice|monster\s+jam|santa\s+claus|bethel\s+music|lottery|raffle|contest|giveaway|sweepstake|q&a\s+upgrade|soundcheck\s+only)\b/i;
const TM_MG_RE = /\b(meet\s*(?:&|and)\s*greet|vip\s*meet|photo\s*op\s*(?:with|package|upgrade))\b/i;

async function fetchTicketmasterVIPMeetAndGreets() {
  const apiKey = process.env.TM_API_KEY || '';
  if (!apiKey) return [];
  const events = [];
  const seenUrl = new Set();
  const keywords = ['meet and greet', 'meet & greet', 'vip meet', 'meet and greet package', 'vip upgrade'];

  for (const cc of TM_COUNTRIES) {
    for (const kw of keywords) {
      try {
        const url = `https://app.ticketmaster.com/discovery/v2/events.json?apikey=${encodeURIComponent(apiKey)}&keyword=${encodeURIComponent(kw)}&countryCode=${cc}&size=50&sort=date,asc`;
        const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
        if (!res.ok) continue;
        const data = await res.json();
        for (const ev of data?._embedded?.events || []) {
          const rawName = stripHtml(ev.name || '');
          const infoText = stripHtml(`${ev.info || ''} ${ev.pleaseNote || ''} ${(ev.products || []).map((p) => p.name || '').join(' ')}`);
          const combined = `${rawName} ${infoText}`;
          if (!TM_MG_RE.test(combined)) continue;
          if (TM_SKIP_RE.test(rawName)) continue;

          const date = ev.dates?.start?.localDate;
          if (!date || date < todayStr) continue;
          const link = (ev.url || '').split('?')[0];
          if (!link || seenUrl.has(link)) continue;
          seenUrl.add(link);

          const attractionName = stripHtml(ev._embedded?.attractions?.[0]?.name || '');
          let player = attractionName || rawName
            .replace(/\s*[-–—|:]?\s*(?:vip\s*)?(?:meet\s*(?:&|and)\s*greet|meet\s*greet)\s*(?:upgrade|experience|package|ticket|add-?on)?.*$/i, '')
            .replace(/\s*\([^)]*(?:vip|meet|upgrade)[^)]*\)/gi, '')
            .trim();
          if (!player || player.length < 3 || /^vip\b/i.test(player)) {
            player = rawName.replace(/\s*[-–—].*$/, '').trim();
          }
          if (!player || player.length < 3 || /^(?:add\s*-?\s*on|vip\s*(?:upgrade|package|add-?on)|live\s*nation)$/i.test(player)) continue;

          const venueObj = ev._embedded?.venues?.[0];
          const venue = stripHtml(venueObj?.name || 'Ticketmaster Venue');
          const locality = stripHtml(venueObj?.city?.name || '');
          const stateCode = venueObj?.state?.stateCode || '';
          const city = cc === 'US'
            ? [locality, stateCode].filter(Boolean).join(', ')
            : [locality, TM_COUNTRY_NAME[cc] || cc].filter(Boolean).join(', ');

          const pr = ev.priceRanges?.[0];
          const sym = pr?.currency === 'GBP' ? '£' : pr?.currency === 'EUR' ? '€' : '$';
          const price = pr && Number.isFinite(pr.min) ? `From ${sym}${Math.round(pr.min)}` : undefined;

          const tmImg = Array.isArray(ev.images)
            ? (ev.images.find((i) => i.url && i.width >= 300 && i.width <= 1400 && !i.fallback)?.url || ev.images[0]?.url)
            : undefined;

          const seg = (ev.classifications?.[0]?.segment?.name || '').toLowerCase();
          const defaultSport = seg === 'sports' ? 'other' : 'celeb';
          const sport = classifyByHeadliner(player, `${rawName} ${infoText}`, '', defaultSport);

          events.push({
            id: `tm_${ev.id}`,
            player: player.slice(0, 80),
            title: rawName.slice(0, 120),
            sport,
            date,
            time: ev.dates?.start?.localTime ? ev.dates.start.localTime.slice(0, 5) : undefined,
            venue: venue.slice(0, 80),
            city,
            ...(price ? { price } : {}),
            link,
            notes: `Official Ticketmaster VIP Meet & Greet package/upgrade for ${player} at ${venue}. ${infoText.slice(0, 150)}`.trim(),
            source: 'ticketmaster.com',
            addedAt: todayStr,
            ...(tmImg ? { img: tmImg } : {}),
          });
        }
      } catch {}
      await sleep(220);
    }
  }
  return events;
}

// ── 25. LIVE NATION / VIP NATION OFFICIAL VIP MEET & GREET CATALOG ───────────
const VIPN_STRICT_MG_RE = /\b(meet\s*(?:&|and)\s*greet|m\s*&\s*g|individual\s*photo|personal\s*photo(?:graph)?|group\s*photo\s*(?:op(?:portunity)?)?\s*with|photo\s*(?:op(?:portunity)?)?\s*with\s+(?:the\s+)?(?!your\s*party|the\s*vip|vip\s*backdrop|backdrop|photo\s*wall|banner|lounge)|mix\s*(?:&|and)\s*mingle|send[- ]?off\s*(?:event|experience)?|special\s+appearance\s+from)\b/i;
const VIPN_NON_ARTIST_BULLET_RE = /backdrop|no artist participation|photo wall|commemorate your evening|with your party|in front of the stage|photobooth/i;

async function fetchVIPNation() {
  const events = [];
  try {
    const pointerUrl = `https://dn9vpp1cp40r1.cloudfront.net/vipnation/2/api-cache/gzip/p_vipnation2.txt?cacheBust=${Date.now()}`;
    const stateUrl = (await fetchText(pointerUrl, 10000)).trim();
    if (!/^https?:\/\//.test(stateUrl)) return events;
    const raw = JSON.parse(await fetchText(stateUrl, 20000));
    const data = raw?.data || {};

    const artists = data.getArtists?.artists || [];
    const tours = data.getTours?.tours || [];
    const tourDates = data.getTourDates?.tourDates || [];
    const venues = data.getVenues?.venues || [];

    const artistById = new Map(artists.map((a) => [String(a.instanceId), a]));
    const tourById = new Map(tours.map((t) => [String(t.instanceId), t]));
    const venueById = new Map(venues.map((v) => [String(v.instanceId), v]));

    const byTour = new Map();
    for (const td of tourDates) {
      if (!td.eventDate || td.eventDate < todayStr || td.isTest || td.isPrivate) continue;
      const tid = String(td.tourInstanceId);
      if (!byTour.has(tid)) byTour.set(tid, []);
      byTour.get(tid).push(td);
    }

    const seenKey = new Set();
    for (const [tid, dates] of byTour.entries()) {
      const tour = tourById.get(tid);
      if (!tour || tour.isTest || tour.isPrivate) continue;
      const tourDesc = stripHtml(tour.description || '');
      if (/vip\s*cancell?ed/i.test(tourDesc)) continue;

      const pkgs = [...(tour.defaultPackages || []), ...(dates[0]?.packages || [])];
      let matchedPkg = null;
      for (const p of pkgs) {
        if (String(p.status) === '0') continue;
        const pName = stripHtml(p.name || '');
        const bullets = (p.details || '').split(/<\/li>|<br\s*\/?>/i).map(stripHtml);
        const artistBullets = bullets.filter((b) => b && !VIPN_NON_ARTIST_BULLET_RE.test(b));
        if (VIPN_STRICT_MG_RE.test(`${pName} | ${artistBullets.join(' ; ')}`)) {
          matchedPkg = { name: pName || 'VIP Meet & Greet Package', salePrice: p.salePrice || p.facePrice || '' };
          break;
        }
      }
      if (!matchedPkg && VIPN_STRICT_MG_RE.test(tourDesc)) {
        matchedPkg = { name: 'VIP Meet & Greet Experience', salePrice: '' };
      }
      if (!matchedPkg) continue;

      const artistObj = artistById.get(String(tour.artistInstanceId));
      const player = stripHtml(tour.artistName || artistObj?.name || '').trim();
      if (!player || player.length < 3) continue;

      const img = tour.squareImage || tour.thumbImage || artistObj?.squareImage || artistObj?.photo || tour.photo || undefined;
      const priceM = String(matchedPkg.salePrice || '').match(/\$(\d[\d,]*)/);
      const price = priceM ? `From $${priceM[1]}` : undefined;
      const sport = classifyByHeadliner(player, `${player} ${tour.name || ''} ${matchedPkg.name}`, '', 'celeb');

      dates.sort((a, b) => (a.eventDate || '').localeCompare(b.eventDate || ''));
      for (const td of dates) {
        const venueObj = venueById.get(String(td.venueInstanceId));
        const venue = stripHtml(venueObj?.name || 'Live Nation Venue').slice(0, 80);
        const cityName = stripHtml(td.city || venueObj?.city || '');
        const stateCode = stripHtml(td.stateId || venueObj?.stateId || '');
        const country = stripHtml(td.countryId || venueObj?.countryId || '');
        const city = country === 'United States' && stateCode
          ? [cityName, stateCode].filter(Boolean).join(', ')
          : [cityName, stateCode && country === 'Canada' ? stateCode : country].filter(Boolean).join(', ');
        if (!city) continue;

        const dedupKey = `${player.toLowerCase()}|${td.eventDate}|${city.toLowerCase()}`;
        if (seenKey.has(dedupKey)) continue;
        seenKey.add(dedupKey);

        const rawLink = (td.packagesLink || '').trim();
        const link = /^https?:\/\//i.test(rawLink)
          ? rawLink.split('?')[0]
          : `https://www.vipnation.com${td.page?.path || tour.page?.path || ''}`;
        if (!link) continue;

        events.push({
          id: `vipn_${td.instanceId || td.id}`,
          player: player.slice(0, 80),
          title: `${player} — ${matchedPkg.name.slice(0, 85)}`,
          sport,
          date: td.eventDate,
          time: td.eventTime ? td.eventTime.slice(0, 5) : undefined,
          venue,
          city,
          ...(price ? { price } : {}),
          link,
          notes: `Official Live Nation / VIP Nation package (${matchedPkg.name}) for ${player} (${tour.name || 'Tour'}) at ${venue}. ${tourDesc.slice(0, 140)}`.trim(),
          source: 'vipnation.com',
          addedAt: todayStr,
          ...(img && /^https?:\/\//i.test(img) ? { img } : {}),
        });
      }
    }
  } catch (e) {
    console.warn('VIP Nation failed:', e.message);
  }
  return events;
}

// ── 26. PLEASE & THANK YOU (please.co) — OFFICIAL MUSIC & WWE VIP MEET & GREETS ──
async function fetchPleaseCoVIP() {
  const events = [];
  const SKIP_RE = /\b(shipping|walk-?up|merch\s+only|poster\s+only|vinyl|t-?shirt|hoodie|hat|beanie|bundle\s+only)\b/i;
  const MG_RE = /\b(meet\s*(?:&|and)\s*greet|m\s*&\s*g|photo\s*op|vip\s*(?:upgrade|experience|package))\b/i;
  const bestByKey = new Map();

  try {
    for (let page = 1; page <= 3; page++) {
      const data = JSON.parse(await fetchText(`https://please.co/products.json?limit=250&page=${page}`, 12000));
      const products = data?.products || [];
      if (!products.length) break;

      for (const p of products) {
        const title = stripHtml(p.title || '');
        const body = stripHtml(p.body_html || '');
        if (!title || SKIP_RE.test(title)) continue;
        if (/no artist participation/i.test(body)) continue;
        if (!MG_RE.test(`${title} ${body}`)) continue;

        const availVariants = (p.variants || []).filter((v) => v.available !== false);
        if (!availVariants.length) continue;

        const dm = title.match(/\((\d{1,2})\/(\d{1,2})\/(\d{2,4})\s*@\s*([^)]+)\)/);
        if (!dm) continue;
        const yr = dm[3].length === 2 ? `20${dm[3]}` : dm[3];
        const date = `${yr}-${dm[1].padStart(2, '0')}-${dm[2].padStart(2, '0')}`;
        if (date < todayStr) continue;
        const city = dm[4].trim();

        const rawTag = Array.isArray(p.tags) && p.tags.length ? stripHtml(p.tags[0]) : '';
        let player = rawTag && rawTag.length >= 3 && rawTag.length <= 50 && !/vip|upgrade|ticket|tour/i.test(rawTag)
          ? rawTag
          : title
              .replace(/\s*\([^)]*\).*$/, '')
              .replace(/\s*(?:VIP\s*(?:Upgrade|Experience|Package|Meet\s*(?:&|and)\s*Greet)|Meet\s*(?:&|and)\s*Greet).*$/i, '')
              .trim();
        if (!player || player.length < 3) continue;

        const minPrice = Math.min(...availVariants.map((v) => Number(v.price)).filter((n) => Number.isFinite(n) && n > 0));
        const priceNum = Number.isFinite(minPrice) ? minPrice : 999999;
        const key = `${player.toLowerCase()}|${date}|${city.toLowerCase()}`;
        const prev = bestByKey.get(key);
        if (prev && prev._priceNum <= priceNum) continue;

        const img = p.images?.[0]?.src;
        const sport = classifyByHeadliner(player, `${title} ${body}`, '', /wwe/i.test(player) ? 'wrestling' : 'celeb');

        bestByKey.set(key, {
          _priceNum: priceNum,
          id: `please_${p.handle}`.slice(0, 60),
          player: player.slice(0, 80),
          title: title.slice(0, 120),
          sport,
          date,
          venue: 'Tour Venue (VIP Upgrade)',
          city,
          ...(Number.isFinite(minPrice) ? { price: `From $${Math.round(minPrice)}` } : {}),
          link: `https://please.co/products/${p.handle}`,
          notes: `Official Please & Thank You VIP Meet & Greet upgrade for ${player} in ${city}. ${body.slice(0, 150)}`.trim(),
          source: 'please.co',
          addedAt: todayStr,
          ...(img ? { img } : {}),
        });
      }
      if (products.length < 250) break;
    }
    for (const ev of bestByKey.values()) {
      delete ev._priceNum;
      events.push(ev);
    }
  } catch (e) {
    console.warn('Please.co VIP failed:', e.message);
  }
  return events;
}

// ── 27. FRONT ROW PROMOTIONS UK (European & UK Football Legends Evenings) ────
async function fetchFrontRowPromotionsUK() {
  const events = [];
  try {
    const xml = await fetchText('https://frontrowpromotions.co.uk/frp_event-sitemap.xml', 12000);
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
      .map((m) => m[1].trim())
      .filter((u) => /\/events\/[^/]+\/?$/i.test(u));

    const parsed = await mapConcurrent(locs.slice(0, 45), 5, async (url) => {
      try {
        const html = await fetchText(url, 9000);
        const rawTitle = stripHtml(
          html.match(/property="og:title"\s+content="([^"]+)"/i)?.[1] ||
          html.match(/<title>([^<]+)<\/title>/i)?.[1] || ''
        ).replace(/\s*[-–|]\s*Front\s+Row\s+Promotions.*$/i, '').trim();
        const desc = stripHtml(html.match(/property="og:description"\s+content="([^"]+)"/i)?.[1] || '');
        const img = html.match(/property="og:image"\s+content="([^"]+)"/i)?.[1] || undefined;

        const clean = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
        const dm = clean.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(202[678])\b/i);
        if (!dm) return null;
        const mo = MONTHS[dm[2].toLowerCase().slice(0, 3)];
        if (!mo) return null;
        const date = `${dm[3]}-${mo}-${dm[1].padStart(2, '0')}`;
        if (date < todayStr) return null;

        const priceNums = [...clean.matchAll(/£(\d+(?:\.\d{2})?)/g)].map((m) => Number(m[1])).filter((n) => n >= 15 && n <= 400);
        const price = priceNums.length ? `From £${Math.round(Math.min(...priceNums))}` : undefined;

        // Parse venue & city from title/slug (e.g. "... at Adams Park, Wycombe" or "... at Kassam Stadium")
        const atM = rawTitle.match(/\bat\s+(?:the\s+)?([^–—|]+)$/i);
        const venue = atM ? atM[1].trim().slice(0, 70) : 'UK Stadium / Theatre';
        const CITY_MAP = [
          [/adams\s+park|wycombe/i, 'High Wycombe, UK'],
          [/kassam|oxford/i, 'Oxford, UK'],
          [/watford/i, 'Watford, UK'],
          [/stadium\s+mk|milton\s+keynes/i, 'Milton Keynes, UK'],
          [/ashton\s+gate|bristol/i, 'Bristol, UK'],
          [/st\.?\s*mary'?s|southampton/i, 'Southampton, UK'],
          [/beck\s+theatre|hayes/i, 'Hayes, London, UK'],
          [/shrewsbury|severn/i, 'Shrewsbury, UK'],
          [/carrow\s+road|norwich/i, 'Norwich, UK'],
          [/northampton/i, 'Northampton, UK'],
          [/maidstone/i, 'Maidstone, UK'],
          [/exeter|sandy\s+park/i, 'Exeter, UK'],
          [/colchester|jobserve/i, 'Colchester, UK'],
          [/reading|select\s+car/i, 'Reading, UK'],
          [/stamford/i, 'Stamford, UK'],
        ];
        let city = 'UK';
        for (const [re, label] of CITY_MAP) {
          if (re.test(`${rawTitle} ${url}`)) { city = label; break; }
        }

        const player = rawTitle
          .replace(/^An\s+Evening\s+with\s+/i, '')
          .replace(/\s+at\s+(?:the\s+)?.*$/i, '')
          .replace(/\s*[-–—]\s*(?:Shrewsbury|Watford|Oxford|Wycombe|Bristol|Southampton).*$/i, '')
          .trim() || rawTitle;

        const isCombat = /frank\s+bruno|boxing|calzaghe|benn|hatton|froch/i.test(`${rawTitle} ${desc}`);
        const sport = isCombat ? 'wrestling' : 'soccer';
        const slug = url.split('/').filter(Boolean).pop();

        return {
          id: `frp_${slug}`.slice(0, 60),
          player: player.slice(0, 80),
          title: rawTitle.slice(0, 120),
          sport,
          date,
          venue,
          city,
          ...(price ? { price } : {}),
          link: url,
          notes: (desc || `${rawTitle}. Live stories, Q&A and VIP photo op packages with football legends.`).slice(0, 240),
          source: 'frontrowpromotions.co.uk',
          addedAt: todayStr,
          ...(img && /^https?:\/\//i.test(img) ? { img } : {}),
        };
      } catch {
        return null;
      }
    });
    events.push(...parsed.filter(Boolean));
  } catch (e) {
    console.warn('Front Row Promotions UK failed:', e.message);
  }
  return events;
}

// ── 28. TRISTAR PRODUCTIONS HOUSTON SHOW (NBA, MLB & NFL Hall of Famers) ───
async function fetchTristarHouston() {
  const events = [];
  try {
    const html = await fetchText('https://www.tristarproductions.com/schedule.html', 12000);
    // Extract show date range (e.g. "Feb 5-7, 2027")
    const dm = html.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\.?\s+(\d{1,2})\s*[-–]\s*(\d{1,2}),?\s+(202[678])\b/i);
    if (!dm) return events;
    const mo = MONTHS[dm[1].toLowerCase().slice(0, 3)];
    const date = `${dm[4]}-${mo}-${dm[2].padStart(2, '0')}`;
    const endDate = `${dm[4]}-${mo}-${dm[3].padStart(2, '0')}`;
    if (date < todayStr) return events;

    const seen = new Set();
    const imgMatches = [...html.matchAll(/<img[^>]+src="(shows\/photos\/[^"]+)"/gi)];
    const nameMatches = [...html.matchAll(/<span class="hou-player-names">([^<]+)<\/span>/gi)];

    // Map photo filenames to URLs for accurate per-player photo pairing
    const photoPool = imgMatches.map((m) => ({
      norm: m[1].toLowerCase().replace(/[^a-z0-9]/g, ''),
      url: `https://www.tristarproductions.com/${m[1]}`,
    }));

    for (const nm of nameMatches) {
      const name = stripHtml(nm[1]).trim();
      if (!name || name.length < 4 || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());

      // Determine sport from section heading preceding this guest + headliner classifier
      const before = html.slice(0, nm.index);
      const lastBball = before.lastIndexOf('BASKETBALL');
      const lastBball2 = before.lastIndexOf('BASEBALL');
      const lastFball = before.lastIndexOf('FOOTBALL');
      const sectionSport = lastBball > Math.max(lastBball2, lastFball)
        ? 'basketball'
        : lastFball > lastBball2
          ? 'football'
          : 'baseball';
      const sport = classifyByHeadliner(name, `${name} TRISTAR Houston`, '', sectionSport);

      const nameNorm = name.toLowerCase().replace(/[^a-z0-9]/g, '');
      const lastWord = name.split(/\s+/).pop().toLowerCase().replace(/[^a-z0-9]/g, '');
      const photo = photoPool.find((p) => p.norm.includes(nameNorm)) || photoPool.find((p) => lastWord.length >= 4 && p.norm.includes(lastWord));

      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      events.push({
        id: `tristar_${date}_${slug}`.slice(0, 60),
        player: name,
        title: `TRISTAR Houston Show — Public Autograph Signing & Photo Op`,
        sport,
        date,
        endDate,
        venue: 'NRG Arena',
        city: 'Houston, TX',
        link: `https://www.tristarproductions.com/schedule.html#${slug}`,
        notes: `${name} appearing in person for public autographs & photo ops at the 41st Annual TRISTAR Houston Collectors Show (${dm[0]}), NRG Arena, Houston, TX.`,
        source: 'tristarproductions.com',
        addedAt: todayStr,
        ...(photo ? { img: photo.url } : {}),
      });
    }
  } catch (e) {
    console.warn('TRISTAR Houston failed:', e.message);
  }
  return events;
}

// ── 29. VIP NATION EUROPE — OFFICIAL EUROPEAN & DACH VIP MEET & GREET TOURS ──
async function fetchVIPNationEU() {
  const events = [];
  const MON = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
  };
  const DACH_COUNTRIES = new Set(['germany', 'austria', 'switzerland', 'deutschland', 'österreich', 'schweiz']);
  try {
    const raw = await fetchText('https://www.vipnation.eu/events/json', 12000);
    const data = JSON.parse(raw);
    const nodes = (data?.nodes || []).map((x) => x.node).filter((n) => n && n.path);

    // Fetch tour pages in polite batches of 5
    for (let i = 0; i < nodes.length; i += 5) {
      const batch = nodes.slice(i, i + 5);
      await Promise.all(batch.map(async (node) => {
        try {
          const baseUrl = node.path.split('#')[0];
          const html = await fetchText(baseUrl, 10000);
          // Strict real-artist M&G / Photo Op / Send-Off check on package bullet items
          const bullets = [...html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)]
            .map((m) => stripHtml(m[1]))
            .filter((b) => b.length >= 12 && b.length <= 260);
          const mgBullets = bullets.filter((b) => VIPN_STRICT_MG_RE.test(b) && !VIPN_NON_ARTIST_BULLET_RE.test(b));
          if (!mgBullets.length) return;

          const rawTitle = stripHtml(node.title || '').trim();
          const artist = rawTitle
            .replace(/\s*[-–—:|\/]\s*(?:the\s+)?(?:202[6-9]|world|europe|eu|uk|farewell|anniversary|unplugged|live|tour).*$/i, '')
            .replace(/\s*\[[^\]]*\]\s*/g, ' ')
            .replace(/\s+202[6-9](?:\s+tour)?$/i, '')
            .replace(/\s+tour$/i, '')
            .trim() || rawTitle;
          if (!artist || artist.length < 2) return;

          const img = node.field_preview_image?.src || node.field_masthead_image?.src || undefined;
          const sport = classifyByHeadliner(artist, `${rawTitle} ${mgBullets[0]}`, '', 'celeb');

          // Parse each concert row
          const rows = html.split(/<div\s+class="mix\s+c-/i).slice(1);
          const seenKey = new Set();
          for (const row of rows) {
            const monM = row.match(/<div\s+class="month">[\s\S]*?<span[^>]*>([A-Za-z]{3})<\/span>/i);
            const dayM = row.match(/<div\s+class="day">[\s\S]*?<span[^>]*>(\d{1,2})<\/span>/i);
            const yrM  = row.match(/<div\s+class="year">[\s\S]*?<span[^>]*>(\d{4})<\/span>/i);
            if (!monM || !dayM || !yrM) continue;
            const mo = MON[monM[1].toLowerCase()];
            if (!mo) continue;
            const date = `${yrM[1]}-${mo}-${dayM[1].padStart(2, '0')}`;
            if (date < todayStr) continue;

            const venueBlock = row.match(/<h3\s+class="venue">([\s\S]*?)<\/h3>/i);
            const cityM = venueBlock ? venueBlock[1].match(/<span\s+class="city">([\s\S]*?)<\/span>/i) : null;
            const cityName = cityM ? stripHtml(cityM[1]).trim() : '';
            const venue = venueBlock
              ? stripHtml(venueBlock[1].replace(/<span\s+class="city">[\s\S]*?<\/span>/i, '')).replace(/,\s*$/, '').trim()
              : 'Live Nation Venue';
            const countryM = row.match(/<h5\s+class="country">[\s\S]*?<div[^>]*>([\s\S]*?)<\/div>/i);
            const country = countryM ? stripHtml(countryM[1]).trim() : 'Europe';
            const city = [cityName, country].filter(Boolean).join(', ');
            if (!city) continue;

            const ticketM = row.match(/<div\s+class="concert-tickets">[\s\S]*?href="(https?:\/\/[^"]+)"/i);
            const link = (ticketM ? ticketM[1] : `${baseUrl}#${date}-${cityName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`);
            const dedupKey = `${artist}|${date}|${city}`.toLowerCase();
            if (seenKey.has(dedupKey)) continue;
            seenKey.add(dedupKey);

            const isDach = DACH_COUNTRIES.has(country.toLowerCase());
            events.push({
              id: `vipneu_${date}_${artist}_${cityName}`.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 62),
              player: artist.slice(0, 80),
              title: `${rawTitle} — VIP Meet & Greet / Photo Op Package`.slice(0, 120),
              sport,
              date,
              venue: (venue || 'Live Nation Venue').slice(0, 80),
              city,
              link,
              notes: `Official VIP Nation Europe package for ${artist} in ${city}: ${mgBullets[0].slice(0, 160)}`,
              source: 'vipnation.eu',
              ...(isDach ? { lang: 'de' } : {}),
              addedAt: todayStr,
              ...(img ? { img } : {}),
            });
          }
        } catch {}
      }));
    }
  } catch (e) {
    console.warn('VIP Nation EU failed:', e.message);
  }
  return events;
}

// ── 30. GERMAN CONVENTIONS — FEDCON (BONN), CCON STUTTGART & GERMAN STRANGER CON ──
async function fetchGermanConventions() {
  const events = [];
  const seen = new Set();

  // 30a. FedCon (Maritim Hotel Bonn, Germany)
  try {
    const [homeHtml, guestHtml] = await Promise.all([
      fetchText('https://www.fedcon.de/en/', 10000),
      fetchText('https://www.fedcon.de/en/highlights/starguests/', 10000),
    ]);
    const homePlain = stripHtml(homeHtml);
    // Match "14.05. - 16.05.2027"
    const dm = homePlain.match(/(\d{1,2})\.(\d{2})\.\s*[-–—]\s*(\d{1,2})\.(\d{2})\.(\d{4})/);
    const date = dm ? `${dm[5]}-${dm[2]}-${dm[1].padStart(2, '0')}` : '2027-05-14';
    const endDate = dm ? `${dm[5]}-${dm[4]}-${dm[3].padStart(2, '0')}` : '2027-05-16';
    if (date >= todayStr) {
      const cards = guestHtml.split(/<div\s+class="post-item\s+/i).slice(1);
      for (const card of cards) {
        const altM = card.match(/alt="[^"|]*\|\s*([^"]+)"/i);
        const hM = card.match(/<h[234][^>]*>([\s\S]*?)<\/h[234]>/i);
        const name = stripHtml((altM && altM[1]) || (hM && hM[1]) || '').trim();
        if (!name || name.length < 4 || /guest|kontakt|info|news|everything/i.test(name)) continue;
        const imgM = card.match(/<img[^>]+src="(https:\/\/www\.fedcon\.de\/wp-content\/uploads\/[^"]+)"/i);
        const linkM = card.match(/<h[234][^>]*>[\s\S]*?href="(https:\/\/www\.fedcon\.de\/[^"]+)"/i)
          || card.match(/href="(https:\/\/www\.fedcon\.de\/en\/[^"]+)"/i);
        const link = linkM ? linkM[1] : `https://www.fedcon.de/en/highlights/starguests/#${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
        const key = `fedcon|${name.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);

        events.push({
          id: `fedcon_${date}_${name}`.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 60),
          player: name,
          title: `FedCon 35 Bonn — Autogrammstunde, Photo-Op & Meet & Greet`,
          sport: 'celeb',
          date,
          endDate,
          venue: 'Maritim Hotel Bonn',
          city: 'Bonn, Germany',
          link,
          notes: `${name} live at FedCon 35 in Bonn, Germany (${date} – ${endDate}) for autographs (Autogrammstunde), photo ops & Meet & Greet.`,
          source: 'fedcon.de',
          lang: 'de',
          addedAt: todayStr,
          ...(imgM ? { img: imgM[1] } : {}),
        });
      }
    }
  } catch (e) {
    console.warn('FedCon Germany failed:', e.message);
  }

  // 30b. German Stranger Con (Oberhausen, Germany)
  try {
    const sm = await fetchText('https://germanstrangercon.com/wp-sitemap-posts-eventalk_speaker-1.xml', 10000);
    const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/gi)]
      .map((m) => m[1].trim())
      .filter((u) => !/coming-soon|prop-shoots|-\d+-\d+\/?$/i.test(u));
    const date = '2027-06-19';
    const endDate = '2027-06-20';
    if (date >= todayStr) {
      for (const u of locs.slice(0, 12)) {
        try {
          const slug = u.replace(/\/$/, '').split('/').pop() || '';
          const fallbackName = slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
          if (!fallbackName || fallbackName.length < 4) continue;
          const html = await fetchText(u, 8000);
          const ogImg = html.match(/property="og:image"\s+content="([^"]+)"/i)?.[1];
          const h1 = stripHtml(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '').trim();
          const name = (h1 && h1.length >= 4 && h1.length <= 45 && !/stranger con/i.test(h1)) ? h1 : fallbackName;
          if (/coming\s+soon|\btba\b|to\s+be\s+announced/i.test(name)) continue;
          const key = `gsc_de|${name.toLowerCase()}`;
          if (seen.has(key)) continue;
          seen.add(key);

          events.push({
            id: `gscde_${date}_${name}`.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 60),
            player: name,
            title: `German Stranger Con — Autogramme, Photo-Op & Meet & Greet`,
            sport: 'celeb',
            date,
            endDate,
            venue: 'Turbinenhalle Oberhausen',
            city: 'Oberhausen, Germany',
            link: u,
            notes: `${name} appearing at German Stranger Con in Oberhausen, Germany for autographs (Autogrammstunde), photo ops & Meet & Greet.`,
            source: 'germanstrangercon.com',
            lang: 'de',
            addedAt: todayStr,
            ...(ogImg ? { img: ogImg } : {}),
          });
        } catch {}
      }
    }
  } catch (e) {
    console.warn('German Stranger Con failed:', e.message);
  }

  return events;
}

async function main() {
  const tierArg = process.argv.find((a) => a.startsWith('--tier='));
  const tier = tierArg ? tierArg.split('=')[1].toLowerCase() : 'all';
  const isFast = tier === 'fast';

  console.log(`Fetching direct sources [tier=${tier}]...`);

  // Fast tier (19 high-churn sources — runs twice daily, including NBA Experiences, TSE Buffalo, Spain & Italy!)
  const fastPromise = Promise.all([
    fetchCraveTheAutoJSON(),
    fetchSuperstarSpeakers(),
    fetchLegends7(),
    fetchPalmBeachAutographs(),
    fetchFanHQ(),
    fetchPrimeTime12(),
    fetchGrandSlam(),
    fetchPowersSports(),
    fetchA1SportingSpeakers(),
    fetchWaterfrontAndUlsterHall(),
    fetchFaneUK(),
    fetchMonopolyEventsUK(),
    fetchSeeTicketsAndSixthAndI(),
    fetchEuropeanClubSigningsRSS(),
    Promise.resolve([]), // TodosTusLibros removed (anonymous local bookstores)
    fetchItalyMondadoriAndFeltrinelli(),
    fetchNBAExperiences(),
    fetchTSEBuffaloDirect(),
    fetchTicketmasterVIPMeetAndGreets(),
    fetchVIPNation(),
    fetchPleaseCoVIP(),
    fetchFrontRowPromotionsUK(),
    fetchTristarHouston(),
    fetchVIPNationEU(),
    fetchGermanConventions(),
  ]);

  // Deep/slow tier (4 named-guest convention/signing sources — runs every 3 days or manual dispatch)
  const deepPromise = isFast
    ? Promise.resolve([[], [], [], []])
    : Promise.all([
        fetchEpicDirect(),
        fetchCollectAConAndLFCC(),
        fetchCardShopMap(),
        fetchChicagoSportsSpectacular(),
      ]);

  // Run Eventbrite in parallel with other domains (its internal loop stays politely throttled sequentially)
  const [
    [cta, ss, l7, pba, fhq, pt12, gsc, psm, a1, wf, fane, mon, stS6i, euNews, esTtl, itMf, nbaExp, tse, tmVip, vipNation, pleaseCo, frontRowUk, tristarHou, vipNationEu, deCons],
    [epic, cacLfcc, csm, css],
    eb,
  ] = await Promise.all([
    fastPromise,
    deepPromise,
    fetchEventbriteDirect(isFast ? 38 : EB_QUERIES.length),
  ]);

  console.log(`  CraveTheAuto JSON:        ${cta.length}`);
  console.log(`  Superstar Speakers (UK):  ${ss.length}`);
  console.log(`  A1 Sporting Speakers (UK):${a1.length}`);
  console.log(`  Front Row Promotions (UK):${frontRowUk.length}`);
  console.log(`  TRISTAR Houston Show:     ${tristarHou.length}`);
  console.log(`  Waterfront & Ulster Hall: ${wf.length}`);
  console.log(`  Fane UK (Live Tours):     ${fane.length}`);
  console.log(`  Monopoly Events (UK CC):  ${mon.length}`);
  console.log(`  SeeTickets & Sixth & I:   ${stS6i.length}`);
  console.log(`  EU Club Signings (GNews): ${euNews.length}`);
  console.log(`  Spain TodosTusLibros:     ${esTtl.length}`);
  console.log(`  Italy Mondadori/Feltr.:   ${itMf.length}`);
  console.log(`  NBA Experiences VIP:      ${nbaExp.length}`);
  console.log(`  TSE Buffalo (Shopify):    ${tse.length}`);
  console.log(`  Ticketmaster VIP M&Gs:    ${tmVip.length}`);
  console.log(`  Live Nation VIP Nation:   ${vipNation.length}`);
  console.log(`  VIP Nation Europe (DACH+):${vipNationEu.length}`);
  console.log(`  German Cons (FedCon+):    ${deCons.length}`);
  console.log(`  Please.co VIP M&Gs:       ${pleaseCo.length}`);
  console.log(`  Legends 7 (UK):           ${l7.length}`);
  console.log(`  Palm Beach Autographs:    ${pba.length}`);
  console.log(`  Powers Sports (Shopify):  ${psm.length}`);
  console.log(`  Fan HQ (Shopify):         ${fhq.length}`);
  console.log(`  PrimeTime12 (Shopify):    ${pt12.length}`);
  console.log(`  Grand Slam (Shopify):     ${gsc.length}`);
  console.log(`  Eventbrite (UK/EU/US):    ${eb.length}`);
  if (!isFast) {
    console.log(`  Epic/Leap Direct SSR:     ${epic.length}`);
    console.log(`  LFCC UK (Named Guests):   ${cacLfcc.length}`);
    console.log(`  CardShopMap (Signings):   ${csm.length}`);
    console.log(`  Chicago Sports Spec.:     ${css.length}`);
  } else {
    console.log('  [Skipped 4 slow/deep sources in --tier=fast mode]');
  }

  let existing = [];
  if (existsSync(DATA_FILE)) {
    const parsed = JSON.parse(readFileSync(DATA_FILE, 'utf8'));
    existing = Array.isArray(parsed.events) ? parsed.events : [];
  }

  const prevSnapshot = JSON.stringify(existing);

  const repaired = repairEpicEvents(existing);
  if (repaired > 0) console.log(`  Repaired ${repaired} shifted Epic/Leap entries`);

  const existingByLink = new Map(existing.map((e) => [e.link, e]));
  const incoming = [...cta, ...ss, ...a1, ...frontRowUk, ...tristarHou, ...wf, ...fane, ...mon, ...stS6i, ...euNews, ...esTtl, ...itMf, ...nbaExp, ...tse, ...tmVip, ...vipNation, ...vipNationEu, ...deCons, ...pleaseCo, ...l7, ...pba, ...psm, ...fhq, ...pt12, ...gsc, ...epic, ...eb, ...cacLfcc, ...csm, ...css];

  const byLink = new Map();
  // Keep valid upcoming existing events first
  for (const e of existing) {
    if (!e.date || e.date < todayStr) continue;
    if (e.link) byLink.set(e.link, e);
  }
  // Upsert fresh direct-source events (dedup by link)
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
      if (!byLink.has(e.link)) added++;
      byLink.set(e.link, e);
    }
  }

  const filteredRaw = [...byLink.values()].filter((ev) => !isNamelessGenericEvent(ev));
  const notableEvents = await filterByWikipediaNotability(filteredRaw);

  const finalEvents = notableEvents
    .map((ev) => {
      const src = ev.source || '';
      const verified = /fortheloveofwrestling\.co\.uk/i.test(src)
        ? 'wrestling'
        : /comicconvention(?:liverpool|scotland|wales|midlands|manchester)\.co\.uk/i.test(src)
          ? 'celeb'
          : classifyByHeadliner(ev.player || '', ev.title || '', '', ev.sport || 'other');
      const cleanNotes = ev.notes ? stripHtml(ev.notes) : ev.notes;
      return { ...ev, sport: verified || ev.sport || 'other', notes: cleanNotes };
    })
    .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.link || '').localeCompare(b.link || ''));

  const nextSnapshot = JSON.stringify(finalEvents);
  if (nextSnapshot === prevSnapshot) {
    console.log(`\nNo event changes (${finalEvents.length} total) — skipping live-events.json write to avoid no-op deploy.`);
    return;
  }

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
