#!/usr/bin/env node
/**
 * rank-stars-fame.js
 * Computes an objective global fame & live trend score for every star on /stars/
 * using Wikimedia 30-day Pageviews (mirrors Google Trends) + Wikipedia global language count.
 * Saves results to data/star-fame.json.
 */

import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const LIVE_FILE = join(ROOT, 'data/live-events.json');
const STARS_TS = join(ROOT, 'src/lib/stars.ts');
const OUT_FILE = join(ROOT, 'data/star-fame.json');

function slugify(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

const SKIP_STAR_RE = /^(teamup|add-?on|the hobby|sports card|card show|tcc event|pinstripe|kickz|tampa|mainely|philly|tristar|boston|state fayre|film|multi-sport|active atp|nba all-star|basketball hall|nba, nfl|liverpool legends|manchester united legends|man utd legends|arsenal legends|everton legends|newcastle legends|mind versus|odin vip|celebrating meat|abbamania|the irish|peggy the dog)/i;

function extractPrimaryStarName(player) {
  const beforeDash = String(player || '').split(/\s*[—–]\s*/)[0].trim();
  const base = beforeDash.split(/\s*(?:&|\+|,|\band\b|\bfrom\b)\s*/i)[0].trim();
  const cleaned = base
    .replace(/\s*\([^)]*\)\s*/g, '')
    .replace(/\s+(?:VIP|Meet & Greet|Upgrade|Autograph|Public Signing|Book).*$/i, '')
    .trim();
  if (!cleaned || cleaned.length < 4 || cleaned.length > 36) return null;
  if (SKIP_STAR_RE.test(cleaned)) return null;
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 3) return null;
  if (!/^[A-ZÀ-ÿ]/.test(words[0])) return null;
  return cleaned;
}

// 1. Collect all star names from EVERGREEN_ICONS in stars.ts + live-events.json
const starMap = new Map(); // slug -> name
const starsSrc = readFileSync(STARS_TS, 'utf8');
for (const m of starsSrc.matchAll(/name:\s*'([^']+)'/g)) {
  const name = m[1].trim();
  starMap.set(slugify(name), name);
}
const live = JSON.parse(readFileSync(LIVE_FILE, 'utf8'));
for (const ev of live.events || []) {
  const name = extractPrimaryStarName(ev.player);
  if (!name) continue;
  const s = slugify(name);
  if (s && !starMap.has(s)) starMap.set(s, name);
}

const entries = [...starMap.entries()]; // [slug, name]
console.log(`Ranking ${entries.length} stars by Wikipedia 30-day pageviews + global language reach...`);

const scores = {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (let i = 0; i < entries.length; i += 25) {
  const batch = entries.slice(i, i + 25);
  const titles = batch.map(([, name]) => name).join('|');
  const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(titles)}&redirects=1&prop=pageviews|langlinkscount|info&pvipdays=30&format=json`;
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
      if (!p || p.missing !== undefined) continue;
      const pvObj = p.pageviews || {};
      const views30d = Object.values(pvObj).reduce((acc, v) => acc + (typeof v === 'number' ? v : 0), 0);
      const langs = Number(p.langlinkscount || 0);
      const len = Number(p.length || 0);
      // Composite Fame Score: 30-day trending pageviews (log-scaled + linear) + global language editions
      const score = Math.round(views30d / 25 + langs * 180 + len / 250);
      byTitle.set(p.title, { score, views30d, langs });
    }

    for (const [slug, origName] of batch) {
      let cur = normMap.get(origName) || origName;
      const redirected = redirMap.get(cur);
      if (redirected) {
        // Guard against redirects to a different person (e.g. "Brendan Wayne" -> "The Mandalorian")
        const firstWord = origName.split(/\s+/)[0].toLowerCase();
        if (!redirected.toLowerCase().includes(firstWord)) continue;
        cur = redirected;
      }
      const info = byTitle.get(cur);
      if (info) scores[slug] = info.score;
    }
  } catch (e) {
    console.warn(`Batch ${i} error:`, e.message);
  }
  await sleep(180);
}

writeFileSync(OUT_FILE, JSON.stringify({ updatedAt: new Date().toISOString(), scores }, null, 2) + '\n');

const ranked = entries
  .map(([slug, name]) => ({ slug, name, score: scores[slug] || 0 }))
  .sort((a, b) => b.score - a.score);

console.log('\nTop 30 Most Famous Stars:');
for (const [idx, r] of ranked.slice(0, 30).entries()) {
  console.log(`  ${String(idx + 1).padStart(2, ' ')}. ${r.name} (score=${r.score})`);
}
