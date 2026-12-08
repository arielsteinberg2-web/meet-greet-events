import fs from 'node:fs';
import path from 'node:path';
import { CATEGORY_BY_KEY, normalizeSport, type SportKey } from './categories';

export interface RawEvent {
  id: string;
  player: string;
  title?: string;
  sport?: string;
  date: string;
  endDate?: string;
  time?: string;
  venue?: string;
  city?: string;
  price?: string;
  link?: string;
  notes?: string;
  source?: string;
  addedAt?: string;
  img?: string;
  lang?: string;
  linkBroken?: boolean;
  noMG?: boolean;
}

export interface EventItem {
  id: string;
  slug: string;
  player: string;
  title: string;
  sport: SportKey;
  categorySlug: string;
  categoryLabel: string;
  date: string;
  endDate?: string;
  time?: string;
  venue: string;
  city: string;
  citySlug: string;
  country: string;
  region: string;
  price?: string;
  link: string;
  notes: string;
  source: string;
  addedAt: string;
  img?: string;
  lang?: string;
  linkBroken: boolean;
  noMG: boolean;
  mgConfirmed: boolean;
  isNew: boolean;
  isVerified: boolean;
}

export interface CityGroup {
  name: string;
  slug: string;
  country: string;
  region: string;
  events: EventItem[];
}

export interface EventsBundle {
  generatedAt: string;
  yearLabel: string;
  currentYear: number;
  events: EventItem[];
  cities: CityGroup[];
  byCategory: Record<SportKey, EventItem[]>;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  hellip: '…',
};

export function decodeEntities(input?: string): string {
  if (!input) return '';
  return input
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-z]+);/gi, (match, name) => NAMED_ENTITIES[name.toLowerCase()] ?? match)
    .replace(/\s+/g, ' ')
    .trim();
}

export function slugify(str: string): string {
  return decodeEntities(str)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

function normAlphaNum(str: string): string {
  return str
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function humanizeSlug(slug: string): string {
  const UPPER_WORDS = new Set(['wwe', 'nba', 'nfl', 'mlb', 'nhl', 'ufc', 'mma', 'vip', 'nyc', 'la', 'uk', 'us', 'aj', 'cm', 'jey', 'dj', 'mc', 'imp']);
  return slug
    .replace(/^teamup-/i, 'TeamUp — ')
    .split('-')
    .filter(Boolean)
    .map((w) => {
      const lw = w.toLowerCase();
      if (UPPER_WORDS.has(lw)) return lw.toUpperCase();
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(' ');
}

const JUNK_EVENT_RE = /\b(ugly sweater|40th birthday|birthday party|happy hour|speed dating|singles mixer|trivia night|karaoke|puppy yoga|paint and sip|networking mixer|bar crawl|brunch party|hot flips|top loaders|protective sleeve|acrylic case|authentication sticker|freddie mercury|whitney houston|tribute band|impersonator|santa paws|mrs\.?\s*claus|\bsanta\b|\bgrinch\b|bluey|admission\s*\/\s*eintrittstickets|duo\s*&\s*groups?\s*shoots?)\b/i;

const NAMELESS_SHOW_PLAYER_RE = /(?:^\s*(?:vip\s+)?meet\s*(?:&|and)\s*greet\s*(?:\(|$)|^\s*book\s+signing\s*$|^\s*autograph\s+signing\s*$|\b(?:sports?\s*card\s*shows?|trading\s+card\s+shows?|collectibles?\s+(?:shows?|expo)|card\s*shows?\b|tcg\s+(?:expo|shows?)|gaming\s+festival|collect-a-con|boston-dedham\s+show|retro\s+show)\b|^(?:[A-Z][a-z]+(?:\s+[A-Z&][a-z]+){0,3}\s+)?(?:comic\s*con|anime\s*con)(?:\s+[-–—\dA-Za-z]+)*$)/i;

const BLOCKED_NAMELESS_SOURCES = new Set(['sportscollectorsdigest.com', 'frontrowcardshow.com', 'collectaconusa.com']);

function isJunkEvent(raw: RawEvent): boolean {
  const src = (raw.source || '').toLowerCase();
  if (BLOCKED_NAMELESS_SOURCES.has(src)) return true;
  if (src === 'cardshopmap.com' && raw.noMG) return true;
  const player = (raw.player || '').trim();
  if (!player || player.length < 2) return true;
  if (NAMELESS_SHOW_PLAYER_RE.test(player)) return true;
  const combined = `${player} ${raw.title || ''} ${raw.notes || ''}`;
  if (JUNK_EVENT_RE.test(combined)) return true;
  return false;
}

const US_STATES = new Set([
  'AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD',
  'MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC',
  'SD','TN','TX','UT','VT','VA','WA','WV','WI','WY','DC',
]);

const CA_PROVINCES = new Set(['AB','BC','MB','NB','NL','NS','NT','NU','ON','PE','QC','SK','YT']);

const CITY_COUNTRY_HINTS: Record<string, { country: string; region: string }> = {
  'new york': { country: 'USA', region: 'North America' },
  'boston': { country: 'USA', region: 'North America' },
  'dallas': { country: 'USA', region: 'North America' },
  'san francisco': { country: 'USA', region: 'North America' },
  'west hollywood': { country: 'USA', region: 'North America' },
  'fort wayne': { country: 'USA', region: 'North America' },
  'mount dora': { country: 'USA', region: 'North America' },
  'cranberry twp': { country: 'USA', region: 'North America' },
  'westminster': { country: 'USA', region: 'North America' },
  'columbia': { country: 'USA', region: 'North America' },
  'easton': { country: 'USA', region: 'North America' },
  'brookfield': { country: 'USA', region: 'North America' },
  'sevierville': { country: 'USA', region: 'North America' },
  'greenville': { country: 'USA', region: 'North America' },
  'chicago': { country: 'USA', region: 'North America' },
  'las vegas': { country: 'USA', region: 'North America' },
  'los angeles': { country: 'USA', region: 'North America' },
  'miami': { country: 'USA', region: 'North America' },
  'philadelphia': { country: 'USA', region: 'North America' },
  'london': { country: 'United Kingdom', region: 'UK & Ireland' },
  'manchester': { country: 'United Kingdom', region: 'UK & Ireland' },
  'liverpool': { country: 'United Kingdom', region: 'UK & Ireland' },
  'birmingham': { country: 'United Kingdom', region: 'UK & Ireland' },
  'belfast': { country: 'United Kingdom', region: 'UK & Ireland' },
  'dublin': { country: 'Ireland', region: 'UK & Ireland' },
  'paris': { country: 'France', region: 'Europe' },
  'rome': { country: 'Italy', region: 'Europe' },
  'milan': { country: 'Italy', region: 'Europe' },
  'turin': { country: 'Italy', region: 'Europe' },
  'madrid': { country: 'Spain', region: 'Europe' },
  'barcelona': { country: 'Spain', region: 'Europe' },
  'dortmund': { country: 'Germany', region: 'Europe' },
  'berlin': { country: 'Germany', region: 'Europe' },
  'munich': { country: 'Germany', region: 'Europe' },
  'amsterdam': { country: 'Netherlands', region: 'Europe' },
  'vienna': { country: 'Austria', region: 'Europe' },
  'sydney': { country: 'Australia', region: 'Australia & NZ' },
  'melbourne': { country: 'Australia', region: 'Australia & NZ' },
  'brisbane': { country: 'Australia', region: 'Australia & NZ' },
  'toronto': { country: 'Canada', region: 'North America' },
  'vancouver': { country: 'Canada', region: 'North America' },
  'calgary': { country: 'Canada', region: 'North America' },
  'montreal': { country: 'Canada', region: 'North America' },
};

function stripFlags(str: string): string {
  return str.replace(/[\u{1F1E6}-\u{1F1FF}]/gu, '').replace(/\s+/g, ' ').trim();
}

function extractCity(rawCity: string, title: string, notes: string): string {
  const cleaned = stripFlags(decodeEntities(rawCity));
  if (cleaned) return cleaned;

  const haystack = `${title} ${notes}`;
  // Match patterns like "– League City, TX" or "– League City TX"
  const m = haystack.match(/[–—-]\s*([A-Z][a-zA-Z.]+(?:\s+[A-Z][a-zA-Z.]+){0,2})[,\s]+([A-Z]{2})\b/);
  if (m && (US_STATES.has(m[2]) || CA_PROVINCES.has(m[2]))) {
    return `${m[1].trim()}, ${m[2]}`;
  }
  return '';
}

function inferCountryAndRegion(city: string): { country: string; region: string } {
  if (!city) return { country: 'International', region: 'Global' };
  const c = city.trim();
  const stateMatch = c.match(/,\s*([A-Z]{2})$/);
  if (stateMatch) {
    if (US_STATES.has(stateMatch[1])) return { country: 'USA', region: 'North America' };
    if (CA_PROVINCES.has(stateMatch[1])) return { country: 'Canada', region: 'North America' };
  }
  const lower = c.toLowerCase();
  if (/\b(uk|united kingdom|england|scotland|wales|northern ireland)\b/.test(lower)) {
    return { country: 'United Kingdom', region: 'UK & Ireland' };
  }
  if (/\b(germany|deutschland)\b/.test(lower)) return { country: 'Germany', region: 'Europe' };
  if (/\b(italy|italia)\b/.test(lower)) return { country: 'Italy', region: 'Europe' };
  if (/\b(france)\b/.test(lower)) return { country: 'France', region: 'Europe' };
  if (/\b(spain|españa)\b/.test(lower)) return { country: 'Spain', region: 'Europe' };
  if (/\b(canada)\b/.test(lower)) return { country: 'Canada', region: 'North America' };
  if (/\b(australia)\b/.test(lower)) return { country: 'Australia', region: 'Australia & NZ' };
  if (/\b(mexico|brazil|argentina|chile|colombia|peru)\b/.test(lower)) {
    return { country: 'Latin America', region: 'Latin America' };
  }
  if (/\b(usa|united states)\b/.test(lower)) return { country: 'USA', region: 'North America' };

  const cityBase = lower.split(',')[0].trim();
  if (CITY_COUNTRY_HINTS[cityBase]) return CITY_COUNTRY_HINTS[cityBase];
  return { country: 'USA', region: 'North America' };
}

/**
 * Repairs the off-by-one scraper bug on store.epic.leapevent.tech events
 * where card N's URL was paired with card N+1's <h2> name.
 */
function repairEpicOffByOne(rawEvents: RawEvent[]): RawEvent[] {
  const epicRe = /^https?:\/\/store\.epic\.leapevent\.tech\/([^/]+)\/(\d{4})\/([^/?#]+)/i;

  // Group Epic events by convention key (slug/year)
  const convGroups = new Map<string, { idx: number; talentSlug: string; ev: RawEvent }[]>();
  rawEvents.forEach((ev, idx) => {
    const m = (ev.link || '').match(epicRe);
    if (!m) return;
    const convKey = `${m[1].toLowerCase()}/${m[2]}`;
    const talentSlug = m[3].toLowerCase();
    const arr = convGroups.get(convKey) || [];
    arr.push({ idx, talentSlug, ev });
    convGroups.set(convKey, arr);
  });

  const cloned = rawEvents.map((e) => ({ ...e }));

  for (const [, items] of convGroups) {
    // Build a lookup from normalized player name -> { player, img } within this convention
    const namePool = new Map<string, { player: string; img?: string }>();
    for (const { ev } of items) {
      const cleanName = decodeEntities(ev.player);
      const norm = normAlphaNum(cleanName);
      if (norm) namePool.set(norm, { player: cleanName, img: ev.img });
    }

    for (const { idx, talentSlug, ev } of items) {
      const slugNorm = normAlphaNum(talentSlug);
      const playerNorm = normAlphaNum(decodeEntities(ev.player));
      if (playerNorm === slugNorm) {
        continue; // Exact alignment!
      }

      // Mismatched (off-by-one shift): recover exact player + img from pool or humanize slug
      const exact = namePool.get(slugNorm);
      if (exact) {
        cloned[idx].player = exact.player;
        cloned[idx].img = exact.img;
      } else {
        cloned[idx].player = humanizeSlug(talentSlug);
        delete cloned[idx].img;
      }
    }
  }

  return cloned;
}

/**
 * Cleans awkward Eventbrite / scraped player & title splits.
 */
function cleanPlayerAndTitle(raw: RawEvent): { player: string; title: string; notes: string } {
  let player = decodeEntities(raw.player);
  let title = decodeEntities(raw.title);
  const notes = decodeEntities(raw.notes);

  // Case: player is generic ("Talk and", etc.) while title has "... with Author Name"
  if (/^(talk and|meet & greet|book signing|autograph)$/i.test(player) && title) {
    const withMatch = title.match(/\bwith\s+(?:bestselling author\s+)?(.+)$/i);
    if (withMatch) {
      player = withMatch[1].trim();
      title = title.replace(/\s+with\s+.+$/i, '').trim() || 'Book Signing & Talk';
    }
  }

  // Case: player has trailing "Released VIP Album Signing and" / "Book" / "at Venue"
  const atMatch = player.match(/^(.+?)\s+at\s+([A-Z].+)$/);
  if (atMatch && /^book signing with$/i.test(title)) {
    player = atMatch[1].trim();
    title = `Book Signing at ${atMatch[2].trim()}`;
  }
  const releasedMatch = player.match(/^(.+?)\s+(Released VIP Album Signing and|VIP Album Signing and)$/i);
  if (releasedMatch) {
    player = releasedMatch[1].trim();
    title = 'VIP Album Signing & Meet & Greet';
  }
  if (/\s+Book$/i.test(player) && /^Signing Event$/i.test(title)) {
    player = player.replace(/\s+Book$/i, '').trim();
    title = 'Book Signing Event';
  }

  // Case: title ends with dangling "with" or "with !"
  if (/^(meet\s*&\s*greet|reading and book signing|book signing)\s+with\s*!*$/i.test(title)) {
    title = title.replace(/\s+with\s*!*$/i, '').trim();
  }

  // Fallback title if empty
  if (!title) {
    title = 'Meet & Greet / Autograph Signing';
  }

  return { player, title, notes };
}

export function getDynamicYearLabel(now = new Date()): string {
  const y = now.getFullYear();
  return now.getMonth() >= 9 ? `${y}–${y + 1}` : `${y}`;
}

let cachedBundle: EventsBundle | null = null;

function verifyEventSport(rawSport: SportKey, player: string, title: string, notes = '', source = ''): SportKey {
  const head = `${player} ${title}`;
  if (/fortheloveofwrestling\.co\.uk/i.test(source)) return 'wrestling';
  if (/comicconvention(?:liverpool|scotland|wales|midlands|manchester)\.co\.uk/i.test(source)) return 'celeb';
  if (/\b(wwe|aew|tna|wrestl(?:er|ing)|boxing|boxer|ufc|mma|mike\s+tyson|floyd\s+mayweather|joe\s+calzaghe|frank\s+bruno|nigel\s+benn|carl\s+froch|carl\s+frampton|leigh\s+wood|gerry\s+cooney|thiago\s+alves|bill\s+goldberg|ted\s+dibiase|kane\b.*nitro|demolition)\b/i.test(head)) {
    return 'wrestling';
  }
  if (/\b(henrik\s+larsson|paddy\s+kenny|carlton\s+palmer|sean\s+dyche|dwight\s+yorke|andy\s+cole|ni\s+football\s+legends)\b/i.test(head)) {
    return 'soccer';
  }
  if (/\b(nhl|hockey|new\s+york\s+rangers|boston\s+bruins|minnesota\s+wild|detroit\s+red\s+wings|buffalo\s+sabres|tampa\s+bay\s+lightning|washington\s+capitals|new\s+jersey\s+devils|minnesota\s+north\s+stars|stanley\s+cup|henrik\s+lundqvist|andrei\s+vasilevskiy|billy\s+smith|dino\s+ciccarelli|grace\s+zumwinkle|jesper\s+wallstedt|joel\s+eriksson\s+ek|ilya\s+mikheyev|moritz\s+seider|tage\s+thompson|gerry\s+cheevers|terry\s+o'reilly|alex\s+tuch|will\s+cuylle|noah\s+laba|dylan\s+garand|tye\s+kartye|braden\s+schneider|mark\s+johnson|nick\s+fotiu|john\s+wensink|michael\s+mccarron|yakov\s+trenin)\b/i.test(head)) {
    return 'hockey';
  }
  if (/\b(rugby|\brfc\b|shane\s+williams|james\s+hook|lee\s+byrne|nascar|richard\s+petty|formula\s*1|\bf1\b)\b/i.test(head)) {
    return 'other';
  }
  if (/\b(cuba\s+gooding|brian\s+baumgartner|the\s+office|brian\s+kilmeade|dure\s+fishan|lou\s+gramm|album\s+signing|melanie\s+kohn|jeremy\s+miller|mama\s+ruby|odin\s+vip|tam\s+cowan|coleen\s+nolan|miriam's\s+full\s+english|miriam\s+margolyes)\b/i.test(head)) {
    return 'celeb';
  }
  if (/\b(book\s+signing|reading\s+conversation|author\s+talk)\b/i.test(head)) {
    return 'book';
  }
  if (/\b(sammy\s+sosa|alan\s+ashby|mickey\s+tettleton|tippy\s+martinez|tino\s+martinez|darryl\s+strawberry|dwight\s+gooden|andruw\s+jones|tyler\s+glasnow|jeff\s+conine|keith\s+hernandez)\b/i.test(head)) {
    return 'baseball';
  }
  if (/\b(drew\s+bree+s|santana\s+moss|pat\s+the\s+patriot|terry\s+bradshaw|adam\s+vinatieri|donovan\s+mcnabb|kam\s+chancellor|jim\s+kelly|thurman\s+thomas|zach\s+thomas|troy\s+fautanu)\b/i.test(head)) {
    return 'football';
  }
  if (
    source === 'sportscollectorsdigest.com' ||
    source === 'frontrowcardshow.com' ||
    (source === 'cardshopmap.com' && rawSport === 'other') ||
    (rawSport === 'other' && /\b(card\s*show|sportscards?|collectibles?\s+show|memorabilia\s+show|trading\s+card|boston-dedham\s+show|methuen\s+cardshow|mainely\s+card|tcg\s+show|hobby\s+show|card\s+expo|card\s+fest)\b/i.test(`${head} ${notes}`))
  ) {
    return 'cardshows';
  }
  return rawSport;
}

export function getEventsBundle(): EventsBundle {
  if (cachedBundle) return cachedBundle;

  const root = process.cwd();
  const livePath = path.join(root, 'data', 'live-events.json');
  const seedsPath = path.join(root, 'data', 'seeds.json');

  let generatedAt = new Date().toISOString();
  let liveRaw: RawEvent[] = [];
  let seedRaw: RawEvent[] = [];

  if (fs.existsSync(livePath)) {
    const parsed = JSON.parse(fs.readFileSync(livePath, 'utf8'));
    generatedAt = parsed.generatedAt || generatedAt;
    liveRaw = Array.isArray(parsed.events) ? parsed.events : [];
  }
  if (fs.existsSync(seedsPath)) {
    const parsed = JSON.parse(fs.readFileSync(seedsPath, 'utf8'));
    seedRaw = Array.isArray(parsed.events) ? parsed.events : [];
  }

  // Repair Epic off-by-one alignment on live events
  const repairedLive = repairEpicOffByOne(liveRaw);

  // Merge seeds + live (dedup by link or id)
  const combinedRaw = [...seedRaw, ...repairedLive];

  // Cutoff: allow 1 day buffer for global timezones
  const cutoff = new Date();
  cutoff.setUTCHours(0, 0, 0, 0);
  cutoff.setUTCDate(cutoff.getUTCDate() - 1);

  const nowMs = Date.now();
  const seenLinks = new Set<string>();
  const seenSlugs = new Set<string>();
  const items: EventItem[] = [];

  for (const raw of combinedRaw) {
    if (!raw || !raw.date || isJunkEvent(raw)) continue;
    const d = new Date(`${raw.date}T12:00:00Z`);
    if (isNaN(d.getTime()) || d < cutoff) continue;

    const link = (raw.link || '').trim();
    if (link && seenLinks.has(link)) continue;
    if (link) seenLinks.add(link);

    const { player, title, notes: rawNotes } = cleanPlayerAndTitle(raw);
    const notes = rawNotes
      .replace(/#block-[a-z0-9_-]+\s*\{[^}]*\}/gi, ' ')
      .replace(/Follow us on Social Media!\s*/gi, '')
      .replace(/(?:A\s+)?CRAVETHEAUTO\.COM\s+(?:A\s+CRAVETHEAUTO\.COM\s+)?(?:PREMIER\s+LISTING!?\s*|BONUS\s+LISTING\s*)?(?:Event\s+Verification\s+Link\s*)?/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    const sport = verifyEventSport(normalizeSport(raw.sport), player, title, notes, raw.source || '');
    const cat = CATEGORY_BY_KEY[sport];
    const city = extractCity(raw.city || '', title, notes);
    const venue = decodeEntities(raw.venue) || city || 'Venue TBA';
    const { country, region } = inferCountryAndRegion(city);

    // Build clean, descriptive, unique slug
    const cityShort = city ? city.split(',')[0].trim() : '';
    const baseSlug = slugify(`${player} ${cityShort} ${raw.date}`) || slugify(raw.id);
    let slug = baseSlug;
    let counter = 2;
    while (seenSlugs.has(slug)) {
      slug = `${baseSlug}-${counter++}`;
    }
    seenSlugs.add(slug);

    const citySlug = city ? slugify(city.split(',')[0].trim()) : '';
    const addedAt = raw.addedAt || generatedAt.slice(0, 10);
    const isNew = nowMs - new Date(`${addedAt}T00:00:00Z`).getTime() < 5 * 86400000;
    const isVerified = Boolean(raw.id && !raw.id.startsWith('live_') && !raw.id.startsWith('evt_'));
    const mgText = `${player} ${title} ${notes}`;
    const isMailInOnly = /\b(mail-?in|send-?in|private\s+signing|you\s+will\s+not\s+meet)\b/i.test(mgText);
    const mgConfirmed =
      !raw.noMG &&
      !isMailInOnly &&
      /\b(meet\s*(?:&|and|\+|\/)\s*greet|m&g|autographs?|photo\s*ops?|photo\s+opportunit(?:y|ies)|posed\s+photo|table\s+selfie|public\s+signing|in-person\s+signing|book\s+signing|author\s+signing|autogrammstunde|signierstunde|firma\s+de\s+aut[oó]grafos|firma\s+de\s+libros|firma\s+de\s+discos|firma\s+especial|firmacopie|firma\s+copie|firma\s+le\s+copie|firmano\s+le\s+copie|d[eé]dicace|rencontre\s+avec)\b/i.test(mgText);

    items.push({
      id: raw.id,
      slug,
      player,
      title,
      sport,
      categorySlug: cat.slug,
      categoryLabel: cat.label,
      date: raw.date,
      endDate: raw.endDate,
      time: raw.time,
      venue,
      city,
      citySlug,
      country,
      region,
      price: raw.price ? decodeEntities(raw.price) : undefined,
      link,
      notes: notes || `${player} — ${title}`,
      source: decodeEntities(raw.source) || (link ? safeHost(link) : 'Verified Organizer'),
      addedAt,
      img: raw.img,
      lang: raw.lang,
      linkBroken: Boolean(raw.linkBroken),
      noMG: !mgConfirmed,
      mgConfirmed,
      isNew,
      isVerified,
    });
  }

  // Sort chronologically by date asc, then player asc
  items.sort((a, b) => a.date.localeCompare(b.date) || a.player.localeCompare(b.player));

  // Group by category
  const byCategory: Record<SportKey, EventItem[]> = {
    soccer: [],
    basketball: [],
    baseball: [],
    football: [],
    hockey: [],
    wrestling: [],
    celeb: [],
    book: [],
    cardshows: [],
    other: [],
  };
  for (const e of items) {
    byCategory[e.sport].push(e);
  }

  // Group by city (only valid cities)
  const cityMap = new Map<string, CityGroup>();
  for (const e of items) {
    if (!e.city || !e.citySlug) continue;
    const existing = cityMap.get(e.citySlug);
    if (existing) {
      existing.events.push(e);
    } else {
      cityMap.set(e.citySlug, {
        name: e.city,
        slug: e.citySlug,
        country: e.country,
        region: e.region,
        events: [e],
      });
    }
  }
  const cities = [...cityMap.values()].sort(
    (a, b) => b.events.length - a.events.length || a.name.localeCompare(b.name)
  );

  cachedBundle = {
    generatedAt,
    yearLabel: getDynamicYearLabel(),
    currentYear: new Date().getFullYear(),
    events: items,
    cities,
    byCategory,
  };

  return cachedBundle;
}

function safeHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'Verified Source';
  }
}

export function formatEventDate(dateStr: string, timeStr?: string): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  if (isNaN(d.getTime())) return dateStr;
  const formatted = d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  if (!timeStr) return formatted;
  const [h, m] = timeStr.split(':').map(Number);
  if (Number.isFinite(h) && Number.isFinite(m)) {
    const period = h >= 12 ? 'PM' : 'AM';
    const hr12 = h % 12 || 12;
    return `${formatted} · ${hr12}:${String(m).padStart(2, '0')} ${period}`;
  }
  return formatted;
}

export function formatMonthHeading(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  if (isNaN(d.getTime())) return 'Upcoming';
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function addUTM(url: string, player?: string, campaign = 'event_listing'): string {
  if (!url || !url.startsWith('http')) return url;
  if (/(instagram\.com|twitter\.com|x\.com|facebook\.com|tiktok\.com)/i.test(url)) return url;
  try {
    const u = new URL(url);
    u.searchParams.set('utm_source', 'meetandgreet.events');
    u.searchParams.set('utm_medium', 'referral');
    u.searchParams.set('utm_campaign', campaign);
    if (player) u.searchParams.set('utm_content', slugify(player).slice(0, 60) || player.slice(0, 60));
    u.searchParams.set('ref', 'meetandgreet.events');
    const tagged = u.toString();

    // Optional zero-friction Affiliate Link Router (activated by setting env vars in Cloudflare Pages)
    const host = u.hostname.toLowerCase();
    const tmBase = import.meta.env.PUBLIC_IMPACT_TM_BASE || '';
    const fanBase = import.meta.env.PUBLIC_IMPACT_FANATICS_BASE || '';
    const ebCamp = import.meta.env.PUBLIC_EBAY_CAMPID || '';
    const amzTag = import.meta.env.PUBLIC_AMAZON_TAG || '';

    if (tmBase && /ticketmaster\.|livenation\./.test(host)) {
      return `${tmBase}${encodeURIComponent(tagged)}`;
    }
    if (fanBase && /fanatics\./.test(host)) {
      return `${fanBase}${encodeURIComponent(tagged)}`;
    }
    if (ebCamp && /ebay\./.test(host)) {
      u.searchParams.set('mkcid', '1');
      u.searchParams.set('mkrid', '711-53200-19255-0');
      u.searchParams.set('campid', ebCamp);
      return u.toString();
    }
    if (amzTag && /amazon\./.test(host)) {
      u.searchParams.set('tag', amzTag);
      return u.toString();
    }
    return tagged;
  } catch {
    return url;
  }
}

export function getSigningGearLinks(player: string, sport: SportKey): { label: string; url: string }[] {
  const cleanName = player.split(/\s*[—–&+,]\s*/)[0].trim();
  if (!cleanName || cleanName.length < 4) return [];
  const itemBySport: Partial<Record<SportKey, string>> = {
    basketball: 'basketball jersey',
    football: 'mini helmet jersey',
    baseball: 'baseball jersey',
    hockey: 'hockey puck jersey',
    soccer: 'soccer jersey',
    wrestling: 'action figure replica belt',
  };
  const gearTerm = itemBySport[sport];
  if (!gearTerm) return [];
  const q = encodeURIComponent(`${cleanName} ${gearTerm}`);
  const qName = encodeURIComponent(cleanName);
  return [
    {
      label: `🏀 Shop ${cleanName} Jerseys & Gear (Fanatics)`,
      url: addUTM(`https://www.fanatics.com/?query=${qName}`, cleanName, 'signing_gear_fanatics'),
    },
    {
      label: `✍️ Unsigned Items & Cards to Sign (eBay)`,
      url: addUTM(`https://www.ebay.com/sch/i.html?_nkw=${q}`, cleanName, 'signing_gear_ebay'),
    },
    {
      label: `🖊️ Autograph Paint Pens & Display Cases (Amazon)`,
      url: addUTM(`https://www.amazon.com/s?k=${encodeURIComponent('autograph paint pen display case ' + gearTerm.split(' ')[0])}`, cleanName, 'signing_gear_amazon'),
    },
  ];
}

export function toIsoCountry(country: string): string {
  const map: Record<string, string> = {
    'USA': 'US',
    'United Kingdom': 'GB',
    'Ireland': 'IE',
    'Canada': 'CA',
    'Germany': 'DE',
    'Spain': 'ES',
    'Italy': 'IT',
    'France': 'FR',
    'Netherlands': 'NL',
    'Austria': 'AT',
    'Australia': 'AU',
    'Mexico': 'MX',
    'Poland': 'PL',
    'Portugal': 'PT',
    'Brazil': 'BR',
    'Argentina': 'AR',
  };
  return map[country] || country || 'US';
}

export function parseOfferPrice(priceStr?: string, country?: string): { price: string; priceCurrency: string } | null {
  if (!priceStr) return null;
  const currencyByCountry: Record<string, string> = {
    'United Kingdom': 'GBP',
    'Ireland': 'EUR',
    'Germany': 'EUR',
    'Spain': 'EUR',
    'Italy': 'EUR',
    'France': 'EUR',
    'Netherlands': 'EUR',
    'Austria': 'EUR',
    'Canada': 'CAD',
    'Australia': 'AUD',
    'USA': 'USD',
  };
  const fallbackCurr = currencyByCountry[country || ''] || 'USD';
  if (/\bfree\b/i.test(priceStr) && !/[£$€]\s*\d/.test(priceStr)) {
    return { price: '0', priceCurrency: fallbackCurr };
  }
  const m = priceStr.match(/([£$€])\s*(\d+(?:\.\d{1,2})?)/);
  if (!m) return null;
  const symMap: Record<string, string> = { '£': 'GBP', '$': fallbackCurr === 'CAD' || fallbackCurr === 'AUD' ? fallbackCurr : 'USD', '€': 'EUR' };
  return { price: m[2], priceCurrency: symMap[m[1]] || fallbackCurr };
}

export function getInitials(name: string): string {
  const parts = name
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'MG';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
