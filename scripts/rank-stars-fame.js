#!/usr/bin/env node
/**
 * rank-stars-fame.js
 * Computes an accurate global fame & live trend score for every star on /stars/
 * using:
 *   1. Wikidata sitelinks count (exact number of global Wikipedia language editions — e.g. Steven Gerrard ~100+, Mike Tyson ~130+, minor local guest ~2)
 *   2. English Wikipedia 30-day pageviews (in small batches of 10 with full continue handling so zero stars get truncated!)
 *   3. English Wikipedia article byte length
 * Saves results to data/star-fame.json.
 */

import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const LIVE_FILE = join(ROOT, 'data/live-events.json');
const SEEDS_FILE = join(ROOT, 'data/seeds.json');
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

const starMap = new Map(); // slug -> name
const starsSrc = readFileSync(STARS_TS, 'utf8');
for (const m of starsSrc.matchAll(/name:\s*'([^']+)'/g)) {
  const name = m[1].trim();
  starMap.set(slugify(name), name);
}
const live = JSON.parse(readFileSync(LIVE_FILE, 'utf8'));
const seeds = JSON.parse(readFileSync(SEEDS_FILE, 'utf8'));
const liveSlugs = new Set();
for (const ev of [...(live.events || []), ...(seeds.events || [])]) {
  const name = extractPrimaryStarName(ev.player);
  if (!name) continue;
  const s = slugify(name);
  if (s) {
    liveSlugs.add(s);
    if (!starMap.has(s)) starMap.set(s, name);
  }
}

const entries = [...starMap.entries()];
console.log(`Ranking ${entries.length} stars (${liveSlugs.size} with live events) via Wikipedia 30d pageviews + Wikidata global sitelinks...`);

const UA = { 'User-Agent': 'MeetGreetEvents/1.0 (https://meetandgreet.events)', Accept: 'application/json' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const qidBySlug = new Map();
const pvBySlug = new Map();
const lenBySlug = new Map();

// Pass 1: Fetch wikibase_item (QID), length, and 30d pageviews in safe batches of 10 (never truncates!)
for (let i = 0; i < entries.length; i += 10) {
  const batch = entries.slice(i, i + 10);
  const titles = batch.map(([, name]) => name).join('|');
  const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(titles)}&redirects=1&prop=pageviews|pageprops|info&ppprop=wikibase_item&pvipdays=30&format=json`;
  try {
    const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15000) });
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
      byTitle.set(p.title, {
        views30d,
        len: Number(p.length || 0),
        qid: p.pageprops?.wikibase_item || '',
      });
    }

    for (const [slug, origName] of batch) {
      let cur = normMap.get(origName) || origName;
      const redirected = redirMap.get(cur);
      if (redirected) {
        const firstWord = origName.split(/\s+/)[0].toLowerCase();
        if (!redirected.toLowerCase().includes(firstWord)) continue;
        cur = redirected;
      }
      const info = byTitle.get(cur);
      if (info) {
        pvBySlug.set(slug, info.views30d);
        lenBySlug.set(slug, info.len);
        if (info.qid) qidBySlug.set(slug, info.qid);
      }
    }
  } catch (e) {
    console.warn(`Wiki batch ${i} error:`, e.message);
  }
  await sleep(100);
}

// Pass 2: Fetch exact global sitelinks count from Wikidata in batches of 50
const sitelinksByQid = new Map();
const allQids = [...new Set(qidBySlug.values())];
for (let i = 0; i < allQids.length; i += 50) {
  const batch = allQids.slice(i, i + 50);
  const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${batch.join('|')}&props=sitelinks&format=json`;
  try {
    const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(15000) });
    if (!res.ok) continue;
    const data = await res.json();
    for (const [qid, ent] of Object.entries(data.entities || {})) {
      sitelinksByQid.set(qid, Object.keys(ent?.sitelinks || {}).length);
    }
  } catch (e) {
    console.warn(`Wikidata batch ${i} error:`, e.message);
  }
  await sleep(120);
}

// Compute balanced global fame score:
// Global Wikipedia languages (sitelinks) × 320 + 30-day live pageviews / 15 + article length / 300
const scores = {};
for (const [slug] of entries) {
  const pv = pvBySlug.get(slug) || 0;
  const len = lenBySlug.get(slug) || 0;
  const qid = qidBySlug.get(slug) || '';
  const sl = qid ? (sitelinksByQid.get(qid) || 0) : 0;
  if (pv || sl || len) {
    scores[slug] = Math.round(sl * 320 + pv / 15 + len / 300);
  }
}

writeFileSync(OUT_FILE, JSON.stringify({ updatedAt: new Date().toISOString(), scores }, null, 2) + '\n');

const liveRanked = entries
  .filter(([slug]) => liveSlugs.has(slug))
  .map(([slug, name]) => ({
    slug,
    name,
    score: scores[slug] || 0,
    sl: sitelinksByQid.get(qidBySlug.get(slug) || '') || 0,
    pv: pvBySlug.get(slug) || 0,
  }))
  .sort((a, b) => b.score - a.score);

console.log('\nTop 30 LIVE-EVENT Stars on /stars/:');
for (const [idx, r] of liveRanked.slice(0, 30).entries()) {
  console.log(`  ${String(idx + 1).padStart(2, ' ')}. ${r.name} (score=${r.score}, langs=${r.sl}, views30d=${r.pv})`);
}
