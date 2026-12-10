#!/usr/bin/env node
/**
 * fetch-city-photos.js
 * Fetches official Wikimedia Commons landmark/skyline thumbnails for active cities
 * and caches them in data/city-photos.json for /cities/.
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const LIVE = JSON.parse(readFileSync(join(ROOT, 'data/live-events.json'), 'utf8'));
const SEEDS = JSON.parse(readFileSync(join(ROOT, 'data/seeds.json'), 'utf8'));
const OUT = join(ROOT, 'data/city-photos.json');

const STATE_NAMES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado',
  CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho',
  IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana',
  ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi',
  MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey',
  NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma',
  OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota',
  TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington',
  WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', DC: 'Washington, D.C.',
};

function slugify(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}

const cityMap = new Map(); // slug -> wikiTitle
for (const ev of [...(LIVE.events || []), ...(SEEDS.events || [])]) {
  const raw = String(ev.city || '').trim();
  if (!raw) continue;
  const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
  const cityName = parts[0];
  if (!cityName || cityName.length < 2) continue;
  const slug = slugify(cityName);
  if (!slug || cityMap.has(slug)) continue;
  const second = parts[1] || '';
  const wikiTitle = STATE_NAMES[second]
    ? `${cityName}, ${STATE_NAMES[second]}`
    : cityName === 'New York' ? 'New York City'
    : cityName === 'Washington' ? 'Washington, D.C.'
    : cityName;
  cityMap.set(slug, wikiTitle);
}

const existing = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')).photos || {} : {};
const entries = [...cityMap.entries()].filter(([slug]) => !existing[slug]);
console.log(`Fetching Wikimedia photos for ${entries.length} cities (${Object.keys(existing).length} already cached)...`);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const photos = { ...existing };

for (let i = 0; i < entries.length; i += 30) {
  const batch = entries.slice(i, i + 30);
  const titles = batch.map(([, t]) => t).join('|');
  const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(titles)}&redirects=1&prop=pageimages&pithumbsize=320&format=json`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'MeetGreetEvents/1.0 (https://meetandgreet.events)', Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) continue;
    const data = await res.json();
    const normMap = new Map();
    for (const n of data.query?.normalized || []) normMap.set(n.from, n.to);
    const redirMap = new Map();
    for (const r of data.query?.redirects || []) redirMap.set(r.from, r.to);

    const byTitle = new Map();
    for (const p of Object.values(data.query?.pages || {})) {
      const src = p?.thumbnail?.source;
      if (src && !/\.svg/i.test(src) && !/flag_of|coat_of_arms|map|locator/i.test(src)) {
        // Always use upload.wikimedia.org without utm query params
        const clean = src.split('?')[0].replace(/^https:\/\/thumb\.wikimedia\.org/, 'https://upload.wikimedia.org');
        byTitle.set(p.title, clean);
      }
    }

    for (const [slug, origTitle] of batch) {
      let cur = normMap.get(origTitle) || origTitle;
      cur = redirMap.get(cur) || cur;
      const img = byTitle.get(cur);
      if (img) photos[slug] = img;
    }
  } catch {}
  await sleep(160);
}

writeFileSync(OUT, JSON.stringify({ updatedAt: new Date().toISOString(), count: Object.keys(photos).length, photos }, null, 2) + '\n');
console.log(`Saved ${Object.keys(photos).length}/${cityMap.size} city photos to data/city-photos.json`);
