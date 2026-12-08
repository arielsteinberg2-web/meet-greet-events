#!/usr/bin/env node
/**
 * post-to-x.js
 * Automatically posts 1–2 top upcoming verified meet & greet events per day to X (@meetgreetevents)
 * using X API v2 (OAuth 1.0a, zero external dependencies).
 *
 * Required GitHub Secrets (when not in --dry-run):
 *   X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_SECRET
 *
 * Tracks already-posted event IDs in data/posted-x.json to never double-post.
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_FILE = join(__dirname, '../data/live-events.json');
const POSTED_FILE = join(__dirname, '../data/posted-x.json');

const DRY_RUN = process.argv.includes('--dry-run');
const MAX_POSTS = Number(process.env.X_MAX_POSTS || 1);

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

function pctEncode(str) {
  return encodeURIComponent(String(str)).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

function buildOAuthHeader(method, url, creds) {
  const oauth = {
    oauth_consumer_key: creds.apiKey,
    oauth_nonce: crypto.randomBytes(16).toString('hex'),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: String(Math.floor(Date.now() / 1000)),
    oauth_token: creds.accessToken,
    oauth_version: '1.0',
  };
  const paramStr = Object.keys(oauth)
    .sort()
    .map((k) => `${pctEncode(k)}=${pctEncode(oauth[k])}`)
    .join('&');
  const baseStr = `${method.toUpperCase()}&${pctEncode(url)}&${pctEncode(paramStr)}`;
  const signingKey = `${pctEncode(creds.apiSecret)}&${pctEncode(creds.accessSecret)}`;
  oauth.oauth_signature = crypto.createHmac('sha1', signingKey).update(baseStr).digest('base64');

  return (
    'OAuth ' +
    Object.keys(oauth)
      .sort()
      .map((k) => `${pctEncode(k)}="${pctEncode(oauth[k])}"`)
      .join(', ')
  );
}

async function postTweet(text, creds) {
  const url = 'https://api.twitter.com/2/tweets';
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: buildOAuthHeader('POST', url, creds),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(15000),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`X API HTTP ${res.status}: ${body.slice(0, 240)}`);
  return JSON.parse(body);
}

function composeTweet(ev) {
  const meta = SPORT_META[ev.sport] || SPORT_META.other;
  const dateLabel = formatShortDate(ev.date);
  const loc = [ev.venue, ev.city].filter(Boolean).join(', ');
  const slug = makeEventSlug(ev);
  const url = `https://meetandgreet.events/events/${slug}/?utm_source=x&utm_medium=social&utm_campaign=auto_post`;
  const priceLine = ev.price ? ` · ${ev.price}` : '';

  const headline = `${meta.emoji} ${ev.player} — Upcoming Meet & Greet / Signing`;
  const details = `📅 ${dateLabel}${priceLine}\n📍 ${loc.slice(0, 70)}`;
  const footer = `Official tickets & details:\n${url}\n\n${meta.tags}`;

  let text = `${headline}\n${details}\n\n${footer}`;
  // X counts URLs as 23 chars; keep well under 280 chars
  if (text.length > 295) {
    text = `${meta.emoji} ${ev.player}\n📅 ${dateLabel} · 📍 ${(ev.city || ev.venue || '').slice(0, 45)}\n\n${url}\n${meta.tags}`;
  }
  return text;
}

async function main() {
  if (!existsSync(DATA_FILE)) {
    console.log('No data/live-events.json found — skipping.');
    return;
  }

  const raw = JSON.parse(readFileSync(DATA_FILE, 'utf8'));
  const events = Array.isArray(raw.events) ? raw.events : [];
  const posted = existsSync(POSTED_FILE) ? JSON.parse(readFileSync(POSTED_FILE, 'utf8')) : { ids: [] };
  const postedSet = new Set(posted.ids || []);

  const today = new Date().toISOString().slice(0, 10);
  const in60Days = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);

  // Rank best unposted upcoming events (prefer verified photo, US/UK high-demand sports, happening within 60 days)
  const candidates = events
    .filter((ev) => ev.date && ev.date >= today && ev.date <= in60Days)
    .filter((ev) => ev.link && !ev.linkBroken && !postedSet.has(ev.id || ev.link))
    .map((ev) => {
      let score = SPORT_PRIORITY[ev.sport] || 10;
      if (ev.img) score += 15;
      if (ev.price) score += 5;
      if (/USA|NY|CA|IL|TX|FL|AZ|NV|PA|MA|UK|London|Manchester/i.test(ev.city || '')) score += 12;
      if (ev.date <= new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10)) score += 10;
      return { ev, score };
    })
    .sort((a, b) => b.score - a.score || (a.ev.date || '').localeCompare(b.ev.date || ''));

  const picked = candidates.slice(0, MAX_POSTS).map((c) => c.ev);
  if (!picked.length) {
    console.log('No unposted upcoming events available.');
    return;
  }

  const creds = {
    apiKey: process.env.X_API_KEY || '',
    apiSecret: process.env.X_API_SECRET || '',
    accessToken: process.env.X_ACCESS_TOKEN || '',
    accessSecret: process.env.X_ACCESS_SECRET || '',
  };
  const hasCreds = Boolean(creds.apiKey && creds.apiSecret && creds.accessToken && creds.accessSecret);

  if (DRY_RUN || !hasCreds) {
    console.log(DRY_RUN ? '[DRY RUN] Generated X posts:' : '[SKIP] X API secrets not configured yet — previewing post(s):');
    for (const ev of picked) {
      console.log('---');
      console.log(composeTweet(ev));
    }
    return;
  }

  let sent = 0;
  for (const ev of picked) {
    const text = composeTweet(ev);
    const res = await postTweet(text, creds);
    console.log(`Posted to X (id=${res?.data?.id || 'ok'}): ${ev.player}`);
    postedSet.add(ev.id || ev.link);
    sent++;
  }

  if (sent > 0) {
    writeFileSync(
      POSTED_FILE,
      JSON.stringify({ updatedAt: new Date().toISOString(), ids: [...postedSet].slice(-500) }, null, 2) + '\n'
    );
  }
}

main().catch((err) => {
  console.error('post-to-x error:', err.message);
  process.exit(1);
});
