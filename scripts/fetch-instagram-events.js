#!/usr/bin/env node
/**
 * fetch-instagram-events.js
 * Dedicated Twice-Daily Instagram & Pop-Up Meet & Greet Discovery Scanner.
 *
 * Why a dedicated script?
 *   - Instagram pop-ups & store signings (e.g. Ms. Lauryn Hill & Wyclef Jean Miami Art Week,
 *     Dani Carvajal at Getafe, NBA/NFL brand pop-ups, Comic Con guest drops) are often posted
 *     1–7 days before the event and rarely include the year ("2026") in the caption.
 *   - Runs twice daily (08:00 & 20:00 UTC) with Google's past-7-days recency filter (`tbs=qdr:w`),
 *     using ~10 queries/run across Serper / SearchApi / SerpAPI (~600/mo total across 7 keys)
 *     PLUS a zero-quota Google News RSS layer for breaking pop-up & store signings.
 *   - Strict Wikipedia public-figure verification prevents spam/local-cafe false positives.
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const LIVE_FILE = join(__dirname, '../data/live-events.json');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const WIKI_HEADERS = {
  'User-Agent': 'MeetGreetEventsBot/2.4 (https://meetandgreet.events; hello@meetandgreet.events)',
  Accept: 'application/json',
};

const TODAY = new Date();
const TODAY_ISO = TODAY.toISOString().slice(0, 10);
const CUR_YEAR = TODAY.getUTCFullYear();
const NEXT_YEAR = CUR_YEAR + 1;
const DAY_OF_YEAR = Math.floor((TODAY - new Date(Date.UTC(CUR_YEAR, 0, 0))) / 86400000);

// ── SEARCH API KEYS (same GitHub Secrets used by update-events.js) ───────────
const PROVIDERS = [
  { kind: 'serper',    label: 'serper1',   key: process.env.SERPER_KEY },
  { kind: 'serper',    label: 'serper2',   key: process.env.SERPER_KEY_2 },
  { kind: 'searchapi', label: 'searchapi', key: process.env.SEARCHAPI_KEY },
  { kind: 'serpapi',   label: 'serpapi4',  key: process.env.SERPAPI_KEY_4 },
  { kind: 'serpapi',   label: 'serpapi3',  key: process.env.SERPAPI_KEY_3 },
  { kind: 'serpapi',   label: 'serpapi2',  key: process.env.SERPAPI_KEY_2 },
  { kind: 'serpapi',   label: 'serpapi1',  key: process.env.SERPAPI_KEY_1 },
].filter((p) => Boolean(p.key));

const deadProviders = new Set();

// ── 6 CONSOLIDATED DAILY PAST-7-DAYS (`qdr:w`) INSTAGRAM POST & REEL QUERIES ─
const IG_DAILY_QUERIES = [
  {
    q: 'site:instagram.com/p/ ("meet & greet" OR "meet and greet") ("pop-up" OR "pop up" OR "merch" OR "in-store" OR "free entry")',
    hintSport: 'celeb',
  },
  {
    q: 'site:instagram.com/p/ ("meet & greet" OR "autograph signing" OR "in-store" OR "photo op") (NBA OR WNBA OR Lakers OR Celtics OR Knicks OR Bulls OR Warriors OR Heat OR "NBA Store")',
    hintSport: 'basketball',
  },
  {
    q: 'site:instagram.com/p/ ("meet & greet" OR "autograph signing" OR "photo op") (NFL OR MLB OR NHL OR WWE OR UFC OR boxing)',
    hintSport: null,
  },
  {
    q: 'site:instagram.com/p/ ("meet & greet" OR "meet and greet" OR "autograph signing") (Miami OR "New York" OR NYC OR "Los Angeles" OR Chicago OR London OR Toronto)',
    hintSport: null,
  },
  {
    q: 'site:instagram.com/p/ ("firma de autógrafos" OR "firma de discos" OR "firma de libros" OR "sesión de firmas" OR "meet & greet") (Madrid OR Barcelona OR Valencia OR Sevilla OR LaLiga OR España)',
    hintSport: null,
  },
  {
    q: 'site:instagram.com/p/ ("firmacopie" OR "firma autografi" OR "instore" OR "séance de dédicaces" OR "dédicace" OR "Autogrammstunde") (Milano OR Roma OR Napoli OR Torino OR Paris OR Lyon OR Bundesliga OR "Serie A")',
    hintSport: null,
  },
  {
    q: 'site:instagram.com/p/ ("book signing" OR "signing tour" OR "comic con" OR "fan expo" OR "guest announcement") ("photo op" OR "autograph" OR tickets OR RSVP)',
    hintSport: 'celeb',
  },
  {
    q: 'site:instagram.com/p/ ("meet & greet" OR "meet and greet" OR "album signing" OR "vinyl signing" OR "listening party") (tickets OR RSVP OR "in-store" OR "pop-up")',
    hintSport: 'celeb',
  },
  {
    q: 'site:instagram.com/reel/ ("meet & greet" OR "meet and greet" OR "autograph signing" OR "pop-up") (tickets OR RSVP OR "this Saturday" OR "this Sunday" OR "free entry")',
    hintSport: null,
  },
];

// High-signal promoter, venue & club Instagram handles (2 rotated per run with qdr:m)
const HIGH_SIGNAL_IG_HANDLES = [
  { handle: 'faneproductions',     sport: 'book' },
  { handle: 'monopolyevents',      sport: 'celeb' },
  { handle: 'comicconliverpool',   sport: 'celeb' },
  { handle: 'waterfronthallbelfast', sport: 'soccer' },
  { handle: 'getafecf',            sport: 'soccer' },
  { handle: 'realmadrid',          sport: 'soccer' },
  { handle: 'fcbarcelona',         sport: 'soccer' },
  { handle: 'atleticodemadrid',    sport: 'soccer' },
  { handle: 'bvb09',               sport: 'soccer' },
  { handle: 'fcbayern',            sport: 'soccer' },
  { handle: 'acmilan',             sport: 'soccer' },
  { handle: 'juventus',            sport: 'soccer' },
  { handle: 'complex',             sport: 'celeb' },
  { handle: 'complexcon',          sport: 'celeb' },
  { handle: 'vipnation',           sport: 'celeb' },
  { handle: 'nbastore',            sport: 'basketball' },
  { handle: 'nbaexperiences',      sport: 'basketball' },
  { handle: 'wnba',                sport: 'basketball' },
  { handle: 'lakers',              sport: 'basketball' },
  { handle: 'chicagobulls',        sport: 'basketball' },
  { handle: 'celtics',             sport: 'basketball' },
  { handle: 'nyknicks',            sport: 'basketball' },
  { handle: 'wwe',                 sport: 'wrestling' },
  { handle: 'aew',                 sport: 'wrestling' },
  { handle: 'ufc',                 sport: 'wrestling' },
  { handle: 'fanexpohq',           sport: 'celeb' },
  { handle: 'cardvaultbytombrady', sport: 'football' },
  { handle: 'fitermansports',      sport: null },
  { handle: 'tristarproductions',  sport: null },
  { handle: 'chicagosportsspectacular', sport: 'basketball' },
  { handle: 'fanaticsfest',        sport: null },
  { handle: 'cravetheauto',        sport: null },
  { handle: 'mondadoristore',      sport: 'celeb' },
  { handle: 'fnac_esp',            sport: 'celeb' },
  { handle: 'fnac_officiel',       sport: 'celeb' },
  { handle: 'parismanga',          sport: 'celeb' },
  { handle: 'saloncomicvalencia',  sport: 'celeb' },
  { handle: 'comiconnapoli',       sport: 'celeb' },
  { handle: 'psg',                 sport: 'soccer' },
  { handle: 'olympiquedemarseille', sport: 'soccer' },
  { handle: 'inter',               sport: 'soccer' },
  { handle: 'officialsscnapoli',   sport: 'soccer' },
  { handle: 'officialasroma',      sport: 'soccer' },
  { handle: 'sevillafc',           sport: 'soccer' },
  { handle: 'valenciacf',          sport: 'soccer' },
  { handle: 'superstarspeakers_ltd', sport: 'soccer' },
  { handle: 'waterstones',         sport: 'book' },
  // High-signal autograph promoters, card shows & flagship venues from user's curated Instagram network
  { handle: 'gtsm_shows',          sport: 'football' },
  { handle: 'legends_7events',     sport: 'soccer' },
  { handle: 'a_and_d_autographs',  sport: null },
  { handle: 'ct_autographs2',      sport: null },
  { handle: 'mlautographs',        sport: null },
  { handle: 'jackson_autographs',  sport: null },
  { handle: 'mkgraphs_',           sport: null },
  { handle: 'trifecta_sports',     sport: null },
  { handle: 'billyscollectibles',  sport: null },
  { handle: 'shopsignables',       sport: null },
  { handle: 'icons_memorabilia',   sport: 'soccer' },
  { handle: 'iconsvipclub',        sport: 'soccer' },
  { handle: 'fenwaycardshow',      sport: 'baseball' },
  { handle: 'i95cardfest',         sport: null },
  { handle: 'collectit.cardshow',  sport: null },
  { handle: 'cardfest.it',         sport: 'soccer' },
  { handle: 'luckycardshows',      sport: null },
  { handle: 'fanfavoritesports',   sport: null },
  { handle: 'thecollectorscorner_ig', sport: null },
  { handle: 'coleccionistas_autografos_', sport: 'soccer' },
  { handle: 'bookendsnj',          sport: 'book' },
  { handle: 'bnfifthavenue',       sport: 'book' },
  { handle: 'bnunionsqnyc',        sport: 'book' },
  { handle: '92ndstreety',         sport: 'book' },
  { handle: 'politicsprose',       sport: 'book' },
  { handle: 'roughtradenyc',       sport: 'celeb' },
  { handle: 'looneytunescds',      sport: 'celeb' },
  { handle: 'classicfootballshirtsnyc', sport: 'soccer' },
  { handle: 'soccerpostnyc',       sport: 'soccer' },
  { handle: 'barcalegends',        sport: 'soccer' },
  { handle: 'clasico_legends',     sport: 'soccer' },
  { handle: 'flexworkmgt',         sport: 'football' },
  { handle: 'monumental_sports',   sport: 'basketball' },
  // Official IG handles of our core website organizers + newly discovered IG-exclusive promoters
  { handle: 'palmbeachautographs', sport: null },
  { handle: 'tsebuffalo',          sport: 'football' },
  { handle: 'bighornautographs',   sport: 'basketball' },
  { handle: 'operazionenostalgia', sport: 'soccer' },
  { handle: 'mcmcomiccon',         sport: 'celeb' },
  { handle: 'supanovaexpo',        sport: 'celeb' },
  { handle: 'signingshotline',     sport: null },
  { handle: 'a1sportingspeakers',  sport: 'soccer' },
  { handle: 'powerssportsmemorabilia', sport: null },
  { handle: 'fanhqstore',          sport: null },
  { handle: 'fortheloveofwrestling', sport: 'wrestling' },
  { handle: 'londonfilmandcomiccon', sport: 'celeb' },
  { handle: 'golden.autographs',   sport: null },
  { handle: 'thehobbycardshow',    sport: null },
  { handle: 'hobbyboxny',          sport: 'basketball' },
  { handle: 'eliteiconsframing',   sport: 'basketball' },
  { handle: 'inkfamousautographs', sport: null },
  { handle: 'tsunamisyndicate',    sport: 'celeb' },
  { handle: 'vimoh.access',        sport: 'soccer' },
  { handle: 'firmastella',         sport: 'soccer' },
];

// Zero-quota Google News RSS queries for pop-up & IG-announced M&Gs (past 7 days)
const NEWS_RSS_QUERIES = [
  {
    url: 'https://news.google.com/rss/search?q=(%22meet+and+greet%22+OR+%22meet+%26+greet%22)+(%22pop-up%22+OR+%22merch+pop-up%22+OR+%22album+signing%22+OR+%22in-store%22)+when:7d&hl=en-US&gl=US&ceid=US:en',
    hintSport: 'celeb',
  },
  {
    url: 'https://news.google.com/rss/search?q=(%22autograph+signing%22+OR+%22meet+and+greet%22)+(NBA+OR+NFL+OR+MLB+OR+NHL+OR+WWE+OR+UFC+OR+soccer)+when:7d&hl=en-US&gl=US&ceid=US:en',
    hintSport: null,
  },
];

// ── HELPERS ──────────────────────────────────────────────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function decodeEntities(str) {
  return (str || '')
    .replace(/<!\[CDATA\[|\]\]>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function normalizeIgLink(rawUrl) {
  if (!rawUrl) return '';
  const m = rawUrl.match(/https?:\/\/(?:www\.)?instagram\.com\/(?:[^/]+\/)?(p|reel)\/([A-Za-z0-9_-]+)/i);
  if (m) return `https://www.instagram.com/${m[1].toLowerCase()}/${m[2]}/`;
  return rawUrl.trim();
}

function isFutureIso(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const maxIso = `${NEXT_YEAR + 1}-12-31`;
  return iso >= TODAY_ISO && iso <= maxIso;
}

// ── DATE EXTRACTION (supports EN / ES / DE / IT / FR without requiring year!) ─
const MONTHS_ALL = {
  jan: 1, january: 1, ene: 1, enero: 1, jän: 1, januar: 1, gen: 1, gennaio: 1, janv: 1, janvier: 1,
  feb: 2, february: 2, febrero: 2, februar: 2, febbr: 2, febbraio: 2, févr: 2, février: 2,
  mar: 3, march: 3, marzo: 3, märz: 3, maerz: 3, mars: 3,
  apr: 4, april: 4, abr: 4, abril: 4, aprile: 4, avr: 4, avril: 4,
  may: 5, mayo: 5, mai: 5, maggio: 5,
  jun: 6, june: 6, junio: 6, juni: 6, giugno: 6, juin: 6,
  jul: 7, july: 7, julio: 7, juli: 7, luglio: 7, juil: 7, juillet: 7,
  aug: 8, august: 8, ago: 8, agosto: 8, août: 8, aout: 8,
  sep: 9, sept: 9, september: 9, septiembre: 9, settembre: 9, septembre: 9,
  oct: 10, october: 10, octubre: 10, oktober: 10, ott: 10, ottobre: 10, octobre: 10,
  nov: 11, november: 11, noviembre: 11, novembre: 11,
  dec: 12, december: 12, dic: 12, diciembre: 12, dez: 12, dezember: 12, dicembre: 12, déc: 12, décembre: 12,
};

function resolveUpcomingYear(month, day) {
  const isoCur = `${CUR_YEAR}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const dCur = new Date(`${isoCur}T12:00:00Z`);
  if (isNaN(dCur.getTime())) return null;
  const diffDays = (dCur - TODAY) / 86400000;
  // If within 2 days ago or up to 330 days ahead, keep CUR_YEAR; if > 15 days in the past, roll to NEXT_YEAR
  if (diffDays >= -1) return isoCur;
  if (diffDays < -15) {
    const isoNext = `${NEXT_YEAR}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dNext = new Date(`${isoNext}T12:00:00Z`);
    if (!isNaN(dNext.getTime()) && (dNext - TODAY) / 86400000 <= 365) return isoNext;
  }
  return null;
}

function extractUpcomingDate(text) {
  if (!text) return null;
  const monthPat = Object.keys(MONTHS_ALL).sort((a, b) => b.length - a.length).join('|');

  // 1. ISO YYYY-MM-DD
  const isoM = text.match(/\b(202[6-8])-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/);
  if (isoM && isFutureIso(isoM[0])) return isoM[0];

  // 2. "December 5, 2026" / "Dec. 5th" / "Dec 5"
  const mdyRe = new RegExp(`\\b(${monthPat})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(202[6-8]))?\\b`, 'gi');
  for (const m of text.matchAll(mdyRe)) {
    const mo = MONTHS_ALL[m[1].toLowerCase()];
    const day = parseInt(m[2], 10);
    if (!mo || day < 1 || day > 31) continue;
    const iso = m[3]
      ? `${m[3]}-${String(mo).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      : resolveUpcomingYear(mo, day);
    if (isFutureIso(iso)) return iso;
  }

  // 3. "5 December 2026" / "5 de diciembre" / "5. Dezember" / "5 dicembre"
  const dmyRe = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th|\\.)?\\s+(?:de\\s+)?(${monthPat})\\.?(?:\\s+(?:de\\s+)?(202[6-8]))?\\b`, 'gi');
  for (const m of text.matchAll(dmyRe)) {
    const day = parseInt(m[1], 10);
    const mo = MONTHS_ALL[m[2].toLowerCase()];
    if (!mo || day < 1 || day > 31) continue;
    const iso = m[3]
      ? `${m[3]}-${String(mo).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      : resolveUpcomingYear(mo, day);
    if (isFutureIso(iso)) return iso;
  }

  // 4. US slash date MM/DD/YYYY, MM/DD/YY, or MM/DD (e.g. "Sat 12/5", "12/05/2026")
  const slashFull = text.match(/\b(0?[1-9]|1[0-2])\/(0?[1-9]|[12]\d|3[01])\/(202[6-8]|2[6-8])\b/);
  if (slashFull) {
    const yr = slashFull[3].length === 2 ? `20${slashFull[3]}` : slashFull[3];
    const iso = `${yr}-${String(slashFull[1]).padStart(2, '0')}-${String(slashFull[2]).padStart(2, '0')}`;
    if (isFutureIso(iso)) return iso;
  }
  const slashShort = text.match(/(?:sat(?:urday)?|sun(?:day)?|fri(?:day)?|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|on|date:?)\s*,?\s*(0?[1-9]|1[0-2])\/(0?[1-9]|[12]\d|3[01])\b(?!\/)/i);
  if (slashShort) {
    const iso = resolveUpcomingYear(parseInt(slashShort[1], 10), parseInt(slashShort[2], 10));
    if (isFutureIso(iso)) return iso;
  }

  return null;
}

// ── CITY & SPORT INFERENCE ───────────────────────────────────────────────────
const KNOWN_CITIES = [
  ['Miami, FL', /\bmiami\b|\bwynwood\b|\blittle river\b/i],
  ['New York, NY', /\bnew york\b|\bnyc\b|\bmanhattan\b|\bbrooklyn\b|\bsoho\b|\btimes square\b/i],
  ['Los Angeles, CA', /\blos angeles\b|\bhollywood\b|\bbeverly hills\b|\bsanta monica\b|\bmelrose\b/i],
  ['Chicago, IL', /\bchicago\b/i],
  ['Las Vegas, NV', /\blas vegas\b/i],
  ['Atlanta, GA', /\batlanta\b/i],
  ['Houston, TX', /\bhouston\b/i],
  ['Dallas, TX', /\bdallas\b/i],
  ['Austin, TX', /\baustin\b/i],
  ['Philadelphia, PA', /\bphiladelphia\b|\bphilly\b/i],
  ['Boston, MA', /\bboston\b/i],
  ['Washington, DC', /\bwashington,?\s*d\.?c\.?\b/i],
  ['San Francisco, CA', /\bsan francisco\b/i],
  ['Seattle, WA', /\bseattle\b/i],
  ['Orlando, FL', /\borlando\b/i],
  ['Toronto, ON', /\btoronto\b/i],
  ['Montreal, QC', /\bmontr[eé]al\b/i],
  ['Vancouver, BC', /\bvancouver\b/i],
  ['London, UK', /\blondon\b/i],
  ['Manchester, UK', /\bmanchester\b/i],
  ['Liverpool, UK', /\bliverpool\b/i],
  ['Birmingham, UK', /\bbirmingham\b/i],
  ['Glasgow, UK', /\bglasgow\b/i],
  ['Edinburgh, UK', /\bedinburgh\b/i],
  ['Belfast, UK', /\bbelfast\b/i],
  ['Dublin, Ireland', /\bdublin\b/i],
  ['Madrid, Spain', /\bmadrid\b|\bgetafe\b|\bbernabeu\b|\bbernab[eé]u\b/i],
  ['Barcelona, Spain', /\bbarcelona\b/i],
  ['Valencia, Spain', /\bvalencia\b/i],
  ['Seville, Spain', /\bsevilla\b|\bseville\b/i],
  ['Munich, Germany', /\bmunich\b|\bm[üu]nchen\b/i],
  ['Berlin, Germany', /\bberlin\b/i],
  ['Dortmund, Germany', /\bdortmund\b/i],
  ['Hamburg, Germany', /\bhamburg\b/i],
  ['Frankfurt, Germany', /\bfrankfurt\b/i],
  ['Milan, Italy', /\bmilan\b|\bmilano\b/i],
  ['Rome, Italy', /\brome\b|\broma\b/i],
  ['Turin, Italy', /\bturin\b|\btorino\b/i],
  ['Paris, France', /\bparis\b/i],
  ['Mexico City, Mexico', /\bmexico city\b|\bcdmx\b|\bciudad de m[eé]xico\b/i],
  ['Sydney, Australia', /\bsydney\b/i],
  ['Melbourne, Australia', /\bmelbourne\b/i],
];

function inferCity(text) {
  for (const [label, re] of KNOWN_CITIES) {
    if (re.test(text)) return label;
  }
  const usM = text.match(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?),\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\b/);
  if (usM) return `${usM[1]}, ${usM[2]}`;
  return '';
}

function inferSport(text, wikiDesc, hintSport) {
  const t = `${text} ${wikiDesc || ''}`.toLowerCase();
  if (/\b(book signing|book tour|author signing|meet the author|memoir|autobiography|waterstones|barnes & noble)\b/.test(t)) return 'book';
  if (/\b(wwe|aew|tna|wrestler|wrestling|boxer|boxing|ufc|mma|mixed martial artist)\b/.test(t)) return 'wrestling';
  if (/\b(nhl|ice hockey|hockey player|stanley cup)\b/.test(t)) return 'hockey';
  if (/\b(mlb|baseball player|major league baseball)\b/.test(t)) return 'baseball';
  if (/\b(nba|wnba|basketball player)\b/.test(t)) return 'basketball';
  if (/\b(nfl|american football|quarterback|wide receiver|running back|linebacker|super bowl)\b/.test(t)) return 'football';
  if (/\b(footballer|soccer|laliga|premier league|bundesliga|serie a|champions league|futbolista|calciatore|firma de aut[oó]grafos|autogrammstunde|firma autografi)\b/.test(t)) return 'soccer';
  if (/\b(singer|rapper|musician|actor|actress|comedian|comic con|fan expo|album|merch|pop-?up|artist)\b/.test(t)) return 'celeb';
  return hintSport || 'celeb';
}

// ── NOISE & SPAM FILTERS ─────────────────────────────────────────────────────
const SPAM_RE = /\b(giveaway|raffle|sweepstake|win a |contest|enter to win|santa claus|santa paws|mrs\.?\s*claus|grinch|easter bunny|disneyland|disney world|avengers campus|bluey|bingo|paw patrol|adoption|puppy|kitten|doggy|fire chief|police chief|city council|school board|superintendent|networking mixer|singles mixer|speed dating|mail-?in only|private signing|send-?in only)\b/i;

const MG_SIGNAL_RE = /\b(meet\s*(?:&|and|\+|\/)\s*greet|m&g|autograph\s+signing|public\s+signing|in-store\s+signing|instore|book\s+signing|photo\s*op|pop-?up|firma\s+de\s+aut[oó]grafos|firma\s+de\s+discos|firma\s+de\s+libros|sesi[oó]n\s+de\s+firmas|autogrammstunde|signierstunde|firmacopie|firma\s+autografi|s[eé]ance\s+de\s+d[eé]dicaces|d[eé]dicace)\b/i;

// ── WIKIPEDIA PUBLIC FIGURE VERIFIER ─────────────────────────────────────────
const WIKI_CACHE = new Map();
const NOTABLE_DESC_RE = /\b(athlete|player|footballer|soccer|basketball|baseball|hockey|wrestler|boxer|fighter|actor|actress|singer|rapper|musician|songwriter|band|hip hop|author|writer|politician|president|comedian|chef|director|model|celebrity|coach|manager|hall of fame|olympian|golfer|tennis|driver)\b/i;

async function verifyWikipediaPerson(name) {
  const key = name.toLowerCase();
  if (WIKI_CACHE.has(key)) return WIKI_CACHE.get(key);
  try {
    const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(name)}&redirects=1&prop=pageimages|description|extracts&exintro=1&explaintext=1&exsentences=2&piprop=thumbnail&pithumbsize=330&format=json`;
    const r = await fetch(url, { headers: WIKI_HEADERS, signal: AbortSignal.timeout(8000) });
    if (!r.ok) { WIKI_CACHE.set(key, null); return null; }
    const data = await r.json();
    const page = Object.values(data?.query?.pages || {})[0];
    if (!page || page.missing !== undefined) { WIKI_CACHE.set(key, null); return null; }
    const desc = `${page.description || ''} ${page.extract || ''}`;
    if (/\b(disambiguation|municipality|city in|town in|county in|film|album|song|television series|shopping mall|stadium|arena)\b/i.test(page.description || '')) {
      WIKI_CACHE.set(key, null);
      return null;
    }
    if (!NOTABLE_DESC_RE.test(desc)) { WIKI_CACHE.set(key, null); return null; }
    const res = {
      canonical: page.title,
      desc: page.description || '',
      img: page.thumbnail?.source || undefined,
    };
    WIKI_CACHE.set(key, res);
    return res;
  } catch {
    WIKI_CACHE.set(key, null);
    return null;
  }
}

const SKIP_NAME_WORDS = new Set([
  'instagram', 'photos', 'videos', 'post', 'reel', 'meet', 'greet', 'pop', 'merch',
  'signing', 'autograph', 'photo', 'event', 'tickets', 'free', 'entry', 'miami',
  'art', 'week', 'new', 'york', 'los', 'angeles', 'las', 'vegas', 'london', 'madrid',
  'barcelona', 'chicago', 'toronto', 'paris', 'milan', 'comic', 'con', 'fan', 'expo',
  'official', 'store', 'shop', 'mall', 'garden', 'club', 'record', 'live', 'tour',
  'saturday', 'sunday', 'friday', 'monday', 'tuesday', 'wednesday', 'thursday',
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august',
  'september', 'october', 'november', 'december', 'public', 'special', 'guest',
  'exclusive', 'anniversary', 'limited', 'edition', 'minimum', 'purchase', 'starts',
  'opens', 'presents', 'featuring', 'this', 'come', 'join', 'link', 'bio', 'real',
  'premier', 'league', 'super', 'bowl', 'world', 'series', 'hall', 'fame',
]);

function extractCandidatePeople(title, snippet) {
  const cleaned = `${title} ${snippet}`
    .replace(/^[^:]+on Instagram:\s*["“]?/i, '')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[#@][A-Za-z0-9._-]+/g, ' ')
    .replace(/\b(?:Ms\.|Mrs\.|Mr\.|Dr\.|Sir|Dame|President|Former President|Senator|Coach|DJ)\s+/gi, '');

  const out = [];
  const seen = new Set();
  const re = /\b([A-ZÀ-Ý][a-zà-ÿ'’.-]+(?:\s+(?:de|la|del|van|von|el|St\.?)?\s*[A-ZÀ-Ý][a-zà-ÿ'’.-]+){1,2})\b/g;
  for (const m of cleaned.matchAll(re)) {
    const raw = m[1].replace(/\s+/g, ' ').trim();
    const words = raw.split(' ');
    if (words.length < 2 || words.length > 3) continue;
    if (words.some((w) => SKIP_NAME_WORDS.has(w.toLowerCase().replace(/[.'’]/g, '')))) continue;
    const k = raw.toLowerCase();
    if (!seen.has(k)) { seen.add(k); out.push(raw); }
    if (words.length === 3) {
      const two = words.slice(0, 2).join(' ');
      if (!seen.has(two.toLowerCase())) { seen.add(two.toLowerCase()); out.push(two); }
    }
  }
  return out.slice(0, 8);
}

// ── SEARCH PROVIDERS (with `tbs=qdr:w` past-7-days freshness!) ───────────────
async function searchGoogle(q, tbs = 'qdr:w') {
  for (const p of PROVIDERS) {
    if (deadProviders.has(p.label)) continue;
    try {
      if (p.kind === 'serper') {
        const r = await fetch('https://google.serper.dev/search', {
          method: 'POST',
          headers: { 'X-API-KEY': p.key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ q, num: 10, tbs }),
          signal: AbortSignal.timeout(15000),
        });
        if (r.status === 400 || r.status === 401 || r.status === 403 || r.status === 429) {
          deadProviders.add(p.label);
          continue;
        }
        if (!r.ok) continue;
        const data = await r.json();
        return {
          provider: p.label,
          items: (data.organic || []).map((x) => ({
            title: x.title || '',
            link: x.link || '',
            snippet: x.snippet || '',
            dateHint: x.date || '',
          })),
        };
      }
      if (p.kind === 'searchapi') {
        const url = `https://www.searchapi.io/api/v1/search?engine=google&q=${encodeURIComponent(q)}&num=10&time_period=last_week&api_key=${p.key}`;
        const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
        if (r.status === 401 || r.status === 403 || r.status === 429) { deadProviders.add(p.label); continue; }
        if (!r.ok) continue;
        const data = await r.json();
        return {
          provider: p.label,
          items: (data.organic_results || []).map((x) => ({
            title: x.title || '',
            link: x.link || '',
            snippet: x.snippet || '',
            dateHint: x.date || '',
          })),
        };
      }
      if (p.kind === 'serpapi') {
        const url = `https://serpapi.com/search.json?q=${encodeURIComponent(q)}&num=10&tbs=${tbs}&api_key=${p.key}`;
        const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
        if (r.status === 401 || r.status === 403 || r.status === 429) { deadProviders.add(p.label); continue; }
        if (!r.ok) continue;
        const data = await r.json();
        if (data.error) { deadProviders.add(p.label); continue; }
        return {
          provider: p.label,
          items: (data.organic_results || []).map((x) => ({
            title: x.title || '',
            link: x.link || '',
            snippet: x.snippet || '',
            dateHint: x.date || '',
          })),
        };
      }
    } catch {
      continue;
    }
  }
  return { provider: 'none', items: [] };
}

async function processSearchItem(item, hintSport, isInstagramOnly, existingLinks = null) {
  const rawLink = item.link || '';
  if (!rawLink) return null;
  if (isInstagramOnly && !/instagram\.com\/(?:[^/]+\/)?(p|reel)\//i.test(rawLink)) return null;

  const link = isInstagramOnly ? normalizeIgLink(rawLink) : rawLink;
  if (existingLinks && existingLinks.has(link)) return null; // Skip already-stored URLs before calling Wikipedia!

  const title = decodeEntities(item.title);
  const snippet = decodeEntities(item.snippet);
  const combined = `${title} ${snippet}`;

  if (SPAM_RE.test(combined)) return null;
  if (!MG_SIGNAL_RE.test(combined)) return null;

  const date = extractUpcomingDate(combined);
  if (!date) return null;

  const candidates = extractCandidatePeople(title, snippet);
  let verified = null;
  for (const cand of candidates) {
    const hit = await verifyWikipediaPerson(cand);
    await sleep(120);
    if (hit) { verified = hit; break; }
  }
  if (!verified) return null;

  const city = inferCity(combined);
  const sport = inferSport(combined, verified.desc, hintSport);
  const priceM = combined.match(/(?:free entry|free admission|(?:£|\$|€)\s*\d+(?:\.\d{2})?)/i);

  const igHandleM = title.match(/^(.+?)\s+(?:\(@([A-Za-z0-9._]+)\)\s+)?on Instagram/i);
  const cleanTitle = snippet.length > 18
    ? snippet.replace(/^["“]|["”]$/g, '').slice(0, 95).replace(/\s+\S*$/, '')
    : `${verified.canonical} — Meet & Greet / Pop-Up`;

  return {
    id: `ig_${Buffer.from(link).toString('base64url').slice(0, 14)}`,
    player: verified.canonical,
    title: cleanTitle,
    sport,
    date,
    venue: igHandleM ? `Announced by ${igHandleM[1].trim()}` : undefined,
    city,
    price: priceM ? priceM[0] : undefined,
    link,
    notes: `${snippet || title}`.slice(0, 260),
    source: isInstagramOnly ? 'instagram.com' : 'news.google.com',
    addedAt: TODAY_ISO,
    ...(verified.img ? { img: verified.img } : {}),
  };
}

// ── ZERO-QUOTA GOOGLE NEWS RSS POP-UP & SIGNING LAYER ────────────────────────
async function fetchNewsPopupRss(existingLinks) {
  const found = [];
  for (const feed of NEWS_RSS_QUERIES) {
    try {
      const r = await fetch(feed.url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) });
      if (!r.ok) continue;
      const xml = await r.text();
      const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)].slice(0, 15);
      for (const m of items) {
        const title = decodeEntities(m[1].match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '');
        const link = decodeEntities(m[1].match(/<link>([\s\S]*?)<\/link>/i)?.[1] || '');
        const desc = decodeEntities(m[1].match(/<description>([\s\S]*?)<\/description>/i)?.[1] || '');
        const ev = await processSearchItem({ title, link, snippet: desc }, feed.hintSport, false, existingLinks);
        if (ev) found.push(ev);
      }
    } catch {}
  }
  return found;
}

async function main() {
  console.log(`=== fetch-instagram-events.js (${TODAY_ISO}) ===`);
  const discovered = [];

  // Pre-load existing links so repeated qdr:w search hits short-circuit BEFORE Wikipedia API calls
  let live = null;
  let existing = [];
  const seenLinks = new Set();
  if (existsSync(LIVE_FILE)) {
    live = JSON.parse(readFileSync(LIVE_FILE, 'utf8'));
    existing = Array.isArray(live.events) ? live.events : [];
    for (const e of existing) {
      const k = normalizeIgLink(e.link || '');
      if (k) seenLinks.add(k);
    }
  }

  if (PROVIDERS.length === 0) {
    console.log('No search API keys in env (local run) — skipping Search API Instagram queries, running free RSS layer only.');
  } else {
    // 1. Run the 6 consolidated past-7-days Instagram post & reel queries
    for (const qObj of IG_DAILY_QUERIES) {
      const { provider, items } = await searchGoogle(qObj.q, 'qdr:w');
      let added = 0;
      for (const item of items) {
        const ev = await processSearchItem(item, qObj.hintSport, true, seenLinks);
        if (ev) { discovered.push(ev); seenLinks.add(ev.link); added++; }
      }
      console.log(`  [IG ${provider}] ${items.length} hits -> ${added} new verified | ${qObj.q.slice(0, 58)}`);
      await sleep(500);
    }

    // 2. Rotate 1 high-signal organizer/club Instagram handle per run (2/day = full cycle every 10 days)
    const runSlot = TODAY.getUTCHours() < 14 ? 0 : 1;
    const acc = HIGH_SIGNAL_IG_HANDLES[(DAY_OF_YEAR * 2 + runSlot) % HIGH_SIGNAL_IG_HANDLES.length];
    const q = `site:instagram.com/${acc.handle}/ ("meet" OR "greet" OR "signing" OR "autograph" OR "photo op" OR "firma" OR "Autogrammstunde" OR "tickets")`;
    const { provider, items } = await searchGoogle(q, 'qdr:m');
    let added = 0;
    for (const item of items) {
      const ev = await processSearchItem(item, acc.sport, true, seenLinks);
      if (ev) { discovered.push(ev); seenLinks.add(ev.link); added++; }
    }
    console.log(`  [IG @${acc.handle} ${provider}] ${items.length} hits -> ${added} new verified`);
  }

  // 3. Always run zero-quota Google News RSS pop-up/signing feed
  const rssEvents = await fetchNewsPopupRss(seenLinks);
  console.log(`  [Pop-Up/M&G News RSS] ${rssEvents.length} new verified`);
  discovered.push(...rssEvents);

  if (discovered.length === 0 || !live) {
    console.log('No new Instagram/pop-up events discovered this run — skipping write.');
    return;
  }

  for (const ev of discovered) {
    existing.push(ev);
    console.log(`  + NEW: [${ev.sport}] ${ev.player} (${ev.date}) ${ev.city} -> ${ev.link}`);
  }
  existing.sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.link || '').localeCompare(b.link || ''));

  live.generatedAt = new Date().toISOString();
  live.count = existing.length;
  live.events = existing;
  writeFileSync(LIVE_FILE, JSON.stringify(live, null, 2) + '\n');
  console.log(`Merged ${discovered.length} new Instagram/pop-up events into live-events.json (total: ${existing.length})`);
}

main().catch((err) => {
  console.error('fetch-instagram-events error:', err);
  process.exit(0); // Never fail the whole GitHub Actions pipeline if Instagram search has a transient blip
});
