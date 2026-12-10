#!/usr/bin/env node
/**
 * post-to-x.js
 * Automatically posts 1 top upcoming verified meet & greet event per day to X (@meetgreetfinder)
 * using X API v2 (supports OAuth 2.0 with encrypted refresh-token rotation + OAuth 1.0a fallback,
 * zero external npm dependencies).
 *
 * OAuth 2.0 GitHub Secrets (for X apps created Dec 2026+):
 *   X_CLIENT_ID, X_CLIENT_SECRET, X_REFRESH_TOKEN
 *   (Rotated refresh tokens are stored AES-256-GCM encrypted in data/x-oauth-state.enc
 *    using a key derived from X_CLIENT_SECRET — never stored in plaintext.)
 *
 * OAuth 1.0a GitHub Secrets (legacy fallback):
 *   X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_SECRET
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_FILE = join(__dirname, '../data/live-events.json');
const SEEDS_FILE = join(__dirname, '../data/seeds.json');
const FAME_FILE = join(__dirname, '../data/star-fame.json');
const POSTED_FILE = join(__dirname, '../data/posted-x.json');
const OAUTH_STATE_FILE = join(__dirname, '../data/x-oauth-state.enc');

const DRY_RUN = process.argv.includes('--dry-run');
const FORCE_BLOG = process.argv.includes('--blog');
const MAX_POSTS = Number(process.env.X_MAX_POSTS || 1);

// 5 Insider Blog Articles — published one at a time (18:00 UTC on Mon/Wed/Thu/Sat/Sun),
// zero outbound link in the main tweet + full article link in immediate self-reply!
const BLOG_TWEETS = [
  {
    slug: 'how-to-actually-meet-celebrities-and-athletes',
    main: `🎯 Waiting outside stadium tunnels rarely works anymore.\n\nHere are the 5 real ways fans meet NBA, soccer, NFL, WWE & Hollywood stars face-to-face — plus the 2026 DM & fake-site scams to avoid.\n\nFull guide in reply 👇\n\n#MeetAndGreet #Autographs`,
    reply: `📖 Read the full guide + browse 1,200+ verified live appearances:\nhttps://meetandgreet.events/blog/how-to-actually-meet-celebrities-and-athletes/?utm_source=x&utm_medium=social&utm_campaign=blog_promo`,
  },
  {
    slug: 'economics-behind-meet-and-greet-pricing',
    main: `💸 Why does one Hall of Famer charge $65 while another charges $275+ at the exact same show?\n\nWe broke down Meet & Greet pricing: appearance guarantees, hidden checkout fees & where the real bargains sit.\n\nFull breakdown in reply 👇\n\n#Autographs #SportsCards`,
    reply: `📊 Read the full Meet & Greet pricing breakdown + live price guide:\nhttps://meetandgreet.events/blog/economics-behind-meet-and-greet-pricing/?utm_source=x&utm_medium=social&utm_campaign=blog_promo`,
  },
  {
    slug: 'biggest-meet-and-greet-events-every-month',
    main: `📅 Planning your year around signings & fan expos?\n\nFrom TRISTAR Houston & Chicago Sports to WrestleMania World, FedCon Germany, Fanatics Fest & NSCC — our 12-month calendar of the biggest Meet & Greet events.\n\nFull calendar in reply 👇\n\n#ComicCon #NSCC`,
    reply: `🗓️ Bookmark the full 12-month Meet & Greet calendar + this month's live drops:\nhttps://meetandgreet.events/blog/biggest-meet-and-greet-events-every-month/?utm_source=x&utm_medium=social&utm_campaign=blog_promo`,
  },
  {
    slug: 'concert-vip-meet-and-greet-packages-worth-it',
    main: `🎤 Buying a $400–$900 Concert VIP Meet & Greet?\n\nRead this first:\n• 4 "fake VIP" names with ZERO artist contact\n• Club soundcheck ($175) vs. arena photo chute ($600+)\n• Why resale VIP gets denied at check-in\n\nFull guide in reply 👇\n\n#ConcertVIP #LiveMusic`,
    reply: `🎟️ Read the full Concert VIP guide + verified real-artist VIP tours:\nhttps://meetandgreet.events/blog/concert-vip-meet-and-greet-packages-worth-it/?utm_source=x&utm_medium=social&utm_campaign=blog_promo`,
  },
  {
    slug: 'first-autograph-signing-collectors-playbook',
    main: `✍️ First autograph signing or Comic-Con?\n\n4 veteran rules that save hundreds:\n• Blue Bic ballpoint ONLY on leather baseballs\n• Prime paint pens the night before\n• Split 1 Pro Photo Op between 2–4 friends\n• Bring cash for tables\n\nPlaybook in reply 👇\n\n#Autographs`,
    reply: `📘 Read the full Collector's Playbook + pen & prep cheat sheet:\nhttps://meetandgreet.events/blog/first-autograph-signing-collectors-playbook/?utm_source=x&utm_medium=social&utm_campaign=blog_promo`,
  },
];

const SPORT_META = {
  basketball: { emoji: '🏀', tags: '#NBA #Autographs #MeetAndGreet' },
  football:   { emoji: '🏈', tags: '#NFL #Autographs #MeetAndGreet' },
  wrestling:  { emoji: '🤼', tags: '#WWE #Wrestling #MeetAndGreet' },
  soccer:     { emoji: '⚽', tags: '#Soccer #FootballLegends #MeetAndGreet' },
  baseball:   { emoji: '⚾', tags: '#MLB #Autographs #MeetAndGreet' },
  hockey:     { emoji: '🏒', tags: '#NHL #Autographs #MeetAndGreet' },
  celeb:      { emoji: '🎬', tags: '#ComicCon #Celebrity #MeetAndGreet' },
  book:       { emoji: '📚', tags: '#BookSigning #MeetAndGreet' },
  other:      { emoji: '🎟️', tags: '#Sports #MeetAndGreet' },
};

const SPORT_PRIORITY = {
  basketball: 35,
  wrestling: 30,
  football: 28,
  soccer: 24,
  baseball: 22,
  celeb: 20,
  hockey: 18,
  book: 10,
  other: 8,
};

function slugify(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function makeEventSlug(ev) {
  const cityPart = (ev.city || '').split(',')[0].trim();
  return slugify([ev.player, cityPart, ev.date].filter(Boolean).join(' '));
}

function formatShortDate(dateStr) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

// ── AES-256-GCM helpers for rotated OAuth 2.0 refresh token ──────────────────
function deriveKey(secret) {
  return crypto.createHash('sha256').update(`mng-x-oauth2:${secret}`).digest();
}

function encryptToken(plaintext, secret) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveKey(secret), iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return JSON.stringify({
    v: 1,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: enc.toString('base64'),
    updatedAt: new Date().toISOString(),
  }, null, 2) + '\n';
}

function decryptToken(rawJson, secret) {
  const obj = JSON.parse(rawJson);
  const decipher = crypto.createDecipheriv('aes-256-gcm', deriveKey(secret), Buffer.from(obj.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(obj.tag, 'base64'));
  const dec = Buffer.concat([decipher.update(Buffer.from(obj.data, 'base64')), decipher.final()]);
  return dec.toString('utf8');
}

async function getOAuth2BearerToken(clientId, clientSecret, envRefreshToken) {
  let refreshToken = envRefreshToken;
  if (existsSync(OAUTH_STATE_FILE)) {
    try {
      const decrypted = decryptToken(readFileSync(OAUTH_STATE_FILE, 'utf8'), clientSecret);
      if (decrypted && decrypted.length > 10) refreshToken = decrypted;
    } catch {
      // Fallback to env secret if key/file changed
    }
  }

  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const form = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: clientId,
  });

  const res = await fetch('https://api.x.com/2/oauth2/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: form.toString(),
    signal: AbortSignal.timeout(15000),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`X OAuth2 refresh HTTP ${res.status}: ${body.slice(0, 240)}`);
  const parsed = JSON.parse(body);

  if (parsed.refresh_token) {
    writeFileSync(OAUTH_STATE_FILE, encryptToken(parsed.refresh_token, clientSecret));
  }
  return parsed.access_token;
}

async function postTweetBearer(text, bearerToken, replyToId = null) {
  const payload = replyToId ? { text, reply: { in_reply_to_tweet_id: String(replyToId) } } : { text };
  const res = await fetch('https://api.x.com/2/tweets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${bearerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`X API HTTP ${res.status}: ${body.slice(0, 240)}`);
  return JSON.parse(body);
}

// ── Legacy OAuth 1.0a fallback ───────────────────────────────────────────────
function pctEncode(str) {
  return encodeURIComponent(String(str)).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

function buildOAuth1Header(method, url, creds) {
  const oauth = {
    oauth_consumer_key: creds.apiKey,
    oauth_nonce: crypto.randomBytes(16).toString('hex'),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: String(Math.floor(Date.now() / 1000)),
    oauth_token: creds.accessToken,
    oauth_version: '1.0',
  };
  const paramStr = Object.keys(oauth).sort().map((k) => `${pctEncode(k)}=${pctEncode(oauth[k])}`).join('&');
  const baseStr = `${method.toUpperCase()}&${pctEncode(url)}&${pctEncode(paramStr)}`;
  const signingKey = `${pctEncode(creds.apiSecret)}&${pctEncode(creds.accessSecret)}`;
  oauth.oauth_signature = crypto.createHmac('sha1', signingKey).update(baseStr).digest('base64');
  return 'OAuth ' + Object.keys(oauth).sort().map((k) => `${pctEncode(k)}="${pctEncode(oauth[k])}"`).join(', ');
}

async function postTweetOAuth1(text, creds) {
  const url = 'https://api.twitter.com/2/tweets';
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: buildOAuth1Header('POST', url, creds),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(15000),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`X API HTTP ${res.status}: ${body.slice(0, 240)}`);
  return JSON.parse(body);
}

const TEAM_HASHTAGS = [
  [/lakers|lebron|magic johnson|michael cooper|dwight howard/i, '#Lakers'],
  [/bulls|dennis rodman|scottie pippen|matas buzelis|randy brown/i, '#BullsNation'],
  [/celtics|larry bird|jayson tatum|paul pierce|kevin mchale/i, '#Celtics'],
  [/knicks|patrick ewing/i, '#Knicks'],
  [/warriors|stephen curry|rick barry/i, '#DubNation'],
  [/bears|brian urlacher|devin hester|jim covert/i, '#DaBears'],
  [/packers|brett favre|antonio freeman/i, '#GoPackGo'],
  [/steelers|terry bradshaw|troy fautanu/i, '#HereWeGo'],
  [/patriots|tom brady|ty law|adam vinatieri/i, '#Patriots'],
  [/bills|jim kelly|thurman thomas/i, '#BillsMafia'],
  [/yankees|mariano rivera|tino martinez|wade boggs/i, '#Yankees'],
  [/cubs|sammy sosa|andre dawson/i, '#Cubs'],
  [/liverpool|steven gerrard|robbie fowler|rickie lambert/i, '#LFC'],
  [/manchester united|eric cantona|bryan robson|yorke/i, '#MUFC'],
  [/arsenal|liam brady|alan smith|tony adams/i, '#AFC'],
  [/celtic|henrik larsson|john hartson/i, '#CelticFC'],
  [/wwe|undertaker|sting|alexa bliss|sheamus|jerry lawler|tiffany stratton/i, '#WWE'],
];

function extraHashtag(ev) {
  const hay = `${ev.player} ${ev.title} ${ev.notes || ''}`;
  for (const [re, tag] of TEAM_HASHTAGS) {
    if (re.test(hay)) return tag;
  }
  const cityFirst = (ev.city || '').split(',')[0].trim();
  if (/^(Chicago|Rosemont|New York|Brooklyn|Los Angeles|Miami|London|Manchester|Houston|Dallas|Boston|Orlando|Las Vegas|Phoenix)$/i.test(cityFirst)) {
    return '#' + cityFirst.replace(/\s+/g, '');
  }
  return '';
}

function composeWeeklyRoundup(events) {
  const top4 = events.slice(0, 4);
  const lines = top4.map((ev) => {
    const m = SPORT_META[ev.sport] || SPORT_META.other;
    const cityShort = (ev.city || '').split(',')[0].trim();
    return `${m.emoji} ${ev.player.slice(0, 26)} (${cityShort || fmtShort(ev.date)})`;
  });
  const url = 'https://meetandgreet.events/this-week/?utm_source=x&utm_medium=social&utm_campaign=weekly_roundup';
  return `🔥 Top Upcoming Meet & Greets & Signings:\n\n${lines.join('\n')}\n\nFull verified list (1,100+ events):\n${url}\n\n#NBA #NFL #WWE #Autographs`;
}

function composeFlexFriday() {
  const url = 'https://meetandgreet.events/wall/?utm_source=x&utm_medium=social&utm_campaign=flex_friday';
  return {
    main: `📸 #FlexFriday — Show off your best Meet & Greet photo or signed item!\n\nMet a sports legend, singer, WWE superstar, or actor? Drop your photo in the replies 👇\n\nWe repost our favorites & feature them on our Fan Hall of Fame! (Submit link in reply 🧵)\n\n#Autographs #MeetAndGreet #SportsCards`,
    reply: `🏆 Submit your photo directly to our Fan Hall of Fame:\n${url}`,
  };
}

function composeDreamTuesday() {
  const url = 'https://meetandgreet.events/wishlist/?utm_source=x&utm_medium=social&utm_campaign=dream_tuesday';
  return {
    main: `🎯 Collector Roll Call: If you could meet ONE athlete, musician, or WWE legend this year and get 1 item signed — who are you picking and what are they signing? 👇\n\nDrop your dream Meet & Greet below! (Free star alert tracker in reply 🧵)\n\n#NBA #NFL #WWE #Autographs #MeetAndGreet`,
    reply: `🔔 Set a free instant email alert for your dream star here:\n${url}`,
  };
}

function fmtShort(dateStr) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  return isNaN(d.getTime()) ? dateStr : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function composeTweet(ev) {
  const meta = SPORT_META[ev.sport] || SPORT_META.other;
  const dateLabel = formatShortDate(ev.date);
  const cityShort = (ev.city || '').split(',')[0].trim();
  const loc = [ev.venue, ev.city].filter(Boolean).join(', ');
  const slug = makeEventSlug(ev);
  const url = `https://meetandgreet.events/events/${slug}/?utm_source=x&utm_medium=social&utm_campaign=auto_post`;
  const priceLine = ev.price ? ` · ${ev.price}` : '';
  const extraTag = extraHashtag(ev);
  const tags = extraTag && !meta.tags.includes(extraTag) ? `${extraTag} ${meta.tags}` : meta.tags;

  // No external link in the main tweet (avoids X's 70%+ outbound-link reach penalty!); link goes in immediate self-reply!
  const hook = cityShort && cityShort.length <= 16
    ? `🚨 ${cityShort} fans! ${meta.emoji} ${ev.player} — Confirmed Live Meet & Greet / Signing`
    : `🚨 ${meta.emoji} ${ev.player} — Confirmed Live Meet & Greet / Signing`;
  const details = `📅 ${dateLabel}${priceLine}\n📍 ${loc.slice(0, 65)}`;
  const cta = `What item would you get signed? 👇\n(Official tickets link in reply 🧵)\n\n${tags}`;

  let main = `${hook}\n${details}\n\n${cta}`;
  if (main.length > 270) {
    main = `${meta.emoji} ${ev.player} — Live Meet & Greet\n📅 ${dateLabel} · 📍 ${(ev.city || ev.venue || '').slice(0, 42)}\n\nTickets link in reply 👇\n${tags}`;
  }
  const reply = `🎟 Official tickets, venue details & calendar reminder for ${ev.player}:\n${url}`;
  return { main, reply };
}

async function main() {
  if (!existsSync(DATA_FILE)) {
    console.log('No data/live-events.json found — skipping.');
    return;
  }

  const raw = JSON.parse(readFileSync(DATA_FILE, 'utf8'));
  const seedsRaw = existsSync(SEEDS_FILE) ? JSON.parse(readFileSync(SEEDS_FILE, 'utf8')) : { events: [] };
  const fameScores = existsSync(FAME_FILE) ? (JSON.parse(readFileSync(FAME_FILE, 'utf8')).scores || {}) : {};
  const events = [...(Array.isArray(raw.events) ? raw.events : []), ...(Array.isArray(seedsRaw.events) ? seedsRaw.events : [])];
  const posted = existsSync(POSTED_FILE) ? JSON.parse(readFileSync(POSTED_FILE, 'utf8')) : { ids: [], players: [], blogSlugs: [] };
  const postedSet = new Set(posted.ids || []);
  const recentPlayers = new Set((posted.players || []).slice(-35));
  const postedBlogSlugs = Array.isArray(posted.blogSlugs) ? [...posted.blogSlugs] : [];

  const today = new Date().toISOString().slice(0, 10);
  const in120Days = new Date(Date.now() + 120 * 86400000).toISOString().slice(0, 10);

  const candidates = events
    .filter((ev) => ev.date && ev.date >= today && ev.date <= in120Days)
    .filter((ev) => ev.link && !ev.linkBroken && !postedSet.has(ev.id || ev.link))
    .filter((ev) => !recentPlayers.has(slugify(ev.player)))
    .map((ev) => {
      const pSlug = slugify(ev.player);
      const fame = Number(fameScores[pSlug] || 0);
      let score = Math.round(fame / 250) + (SPORT_PRIORITY[ev.sport] || 10);
      if (ev.img) score += 15;
      if (ev.price) score += 5;
      if (/USA|NY|CA|IL|TX|FL|AZ|NV|PA|MA|UK|London|Manchester/i.test(ev.city || '')) score += 12;
      if (ev.date <= new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)) score += 10;
      return { ev, score };
    })
    .sort((a, b) => b.score - a.score || (a.ev.date || '').localeCompare(b.ev.date || ''));

  // Mondays & Fridays morning UTC: Top 4 Roundup
  // Tuesdays afternoon UTC (hour >= 16): Dream Meet & Greet Community Question Thread
  // Fridays afternoon UTC (hour >= 16): #FlexFriday Community Photo Thread
  // Mon/Wed/Thu/Sat/Sun 18:00 UTC slot: 1 Insider Blog Article (rotates one-by-one through all 5!)
  const nowUtc = new Date();
  const utcDay = nowUtc.getUTCDay();
  const utcHour = nowUtc.getUTCHours();
  const isRoundupSlot = (utcDay === 1 || utcDay === 5) && utcHour < 16;
  const isDreamSlot = utcDay === 2 && utcHour >= 16;
  const isFlexSlot = utcDay === 5 && utcHour >= 16;
  const isBlogSlot = FORCE_BLOG || (!isDreamSlot && !isFlexSlot && utcHour >= 17 && utcHour < 21);
  const roundupKey = `roundup_${today}`;
  const dreamKey = `dream_${today}`;
  const flexKey = `flex_${today}`;
  const blogDayKey = `blog_day_${today}`;
  const useRoundup = !FORCE_BLOG && isRoundupSlot && !postedSet.has(roundupKey) && candidates.length >= 4;
  const useDream = !FORCE_BLOG && !useRoundup && isDreamSlot && !postedSet.has(dreamKey);
  const useFlex = !FORCE_BLOG && !useRoundup && !useDream && isFlexSlot && !postedSet.has(flexKey);
  const useBlog = (FORCE_BLOG || (!useRoundup && !useDream && !useFlex && isBlogSlot && !postedSet.has(blogDayKey)));

  // Pick next unposted blog article in rotation (resets cleanly once all 5 have been published)
  let nextBlog = null;
  if (useBlog) {
    const remaining = BLOG_TWEETS.filter((b) => !postedBlogSlugs.includes(b.slug));
    nextBlog = remaining.length > 0 ? remaining[0] : BLOG_TWEETS[0];
  }

  const picked = candidates.slice(0, MAX_POSTS).map((c) => c.ev);
  if (!picked.length) {
    console.log('No unposted upcoming events available.');
    return;
  }

  const clientId = process.env.X_CLIENT_ID || '';
  const clientSecret = process.env.X_CLIENT_SECRET || '';
  const refreshToken = process.env.X_REFRESH_TOKEN || '';
  const hasOAuth2 = Boolean(clientId && clientSecret && (refreshToken || existsSync(OAUTH_STATE_FILE)));

  const oauth1 = {
    apiKey: process.env.X_API_KEY || '',
    apiSecret: process.env.X_API_SECRET || '',
    accessToken: process.env.X_ACCESS_TOKEN || '',
    accessSecret: process.env.X_ACCESS_SECRET || '',
  };
  const hasOAuth1 = Boolean(oauth1.apiKey && oauth1.apiSecret && oauth1.accessToken && oauth1.accessSecret);

  if (DRY_RUN || (!hasOAuth2 && !hasOAuth1)) {
    console.log(DRY_RUN ? '[DRY RUN] Generated X posts:' : '[SKIP] X API secrets not configured yet — previewing post(s):');
    if (useRoundup) {
      console.log('---\n' + composeWeeklyRoundup(candidates.map((c) => c.ev)));
    } else if (useDream) {
      const pair = composeDreamTuesday();
      console.log('---\n[MAIN]\n' + pair.main + '\n[REPLY]\n' + pair.reply);
    } else if (useFlex) {
      const pair = composeFlexFriday();
      console.log('---\n[MAIN]\n' + pair.main + '\n[REPLY]\n' + pair.reply);
    } else if (useBlog && nextBlog) {
      console.log(`---\n[BLOG: ${nextBlog.slug}]\n[MAIN] (${nextBlog.main.length} chars)\n${nextBlog.main}\n[REPLY]\n${nextBlog.reply}`);
    } else {
      for (const ev of picked) {
        const pair = composeTweet(ev);
        console.log('---\n[MAIN]\n' + pair.main + '\n[REPLY]\n' + pair.reply);
      }
    }
    return;
  }

  let bearerToken = '';
  if (hasOAuth2) {
    bearerToken = await getOAuth2BearerToken(clientId, clientSecret, refreshToken);
    console.log('Authenticated with X API v2 OAuth 2.0 (refresh token rotated & encrypted).');
  }

  let sent = 0;
  if (useRoundup) {
    const text = composeWeeklyRoundup(candidates.map((c) => c.ev));
    const res = hasOAuth2 ? await postTweetBearer(text, bearerToken) : await postTweetOAuth1(text, oauth1);
    console.log(`Posted weekly roundup to X (id=${res?.data?.id || 'ok'})`);
    postedSet.add(roundupKey);
    sent++;
  } else if (useDream) {
    const pair = composeDreamTuesday();
    const res = hasOAuth2 ? await postTweetBearer(pair.main, bearerToken) : await postTweetOAuth1(pair.main, oauth1);
    const mainId = res?.data?.id;
    console.log(`Posted Dream Tuesday community prompt to X (id=${mainId || 'ok'})`);
    if (mainId && hasOAuth2) {
      try { await new Promise((r) => setTimeout(r, 1500)); await postTweetBearer(pair.reply, bearerToken, mainId); } catch {}
    }
    postedSet.add(dreamKey);
    sent++;
  } else if (useFlex) {
    const pair = composeFlexFriday();
    const res = hasOAuth2 ? await postTweetBearer(pair.main, bearerToken) : await postTweetOAuth1(pair.main, oauth1);
    const mainId = res?.data?.id;
    console.log(`Posted #FlexFriday community prompt to X (id=${mainId || 'ok'})`);
    if (mainId && hasOAuth2) {
      try { await new Promise((r) => setTimeout(r, 1500)); await postTweetBearer(pair.reply, bearerToken, mainId); } catch {}
    }
    postedSet.add(flexKey);
    sent++;
  } else if (useBlog && nextBlog) {
    const res = hasOAuth2 ? await postTweetBearer(nextBlog.main, bearerToken) : await postTweetOAuth1(nextBlog.main, oauth1);
    const mainId = res?.data?.id;
    console.log(`Posted Insider Blog article to X (id=${mainId || 'ok'}): ${nextBlog.slug}`);
    if (mainId && hasOAuth2) {
      try {
        await new Promise((r) => setTimeout(r, 1500));
        await postTweetBearer(nextBlog.reply, bearerToken, mainId);
        console.log(`Posted blog link reply under tweet ${mainId}`);
      } catch (re) {
        console.warn('Blog reply tweet failed:', re.message);
      }
    }
    postedSet.add(blogDayKey);
    const nextHistory = postedBlogSlugs.includes(nextBlog.slug) ? [nextBlog.slug] : [...postedBlogSlugs, nextBlog.slug];
    postedBlogSlugs.length = 0;
    postedBlogSlugs.push(...nextHistory);
    sent++;
  } else {
    for (const ev of picked) {
      const pair = composeTweet(ev);
      const res = hasOAuth2 ? await postTweetBearer(pair.main, bearerToken) : await postTweetOAuth1(pair.main, oauth1);
      const mainId = res?.data?.id;
      console.log(`Posted to X (id=${mainId || 'ok'}): ${ev.player}`);
      if (mainId && hasOAuth2) {
        try {
          await new Promise((r) => setTimeout(r, 1500));
          await postTweetBearer(pair.reply, bearerToken, mainId);
          console.log(`Posted ticket link reply under tweet ${mainId}`);
        } catch (re) {
          console.warn('Reply tweet failed:', re.message);
        }
      }
      postedSet.add(ev.id || ev.link);
      recentPlayers.add(slugify(ev.player));
      sent++;
    }
  }

  if (sent > 0) {
    writeFileSync(
      POSTED_FILE,
      JSON.stringify({
        updatedAt: new Date().toISOString(),
        ids: [...postedSet].slice(-500),
        players: [...recentPlayers].slice(-100),
        blogSlugs: postedBlogSlugs,
      }, null, 2) + '\n'
    );
  }
}

main().catch((err) => {
  console.error('post-to-x error:', err.message);
  process.exit(1);
});
