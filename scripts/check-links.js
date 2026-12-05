#!/usr/bin/env node
/**
 * check-links.js
 * Scans every link AND photo URL in data/live-events.json with HEAD requests.
 * Sets linkBroken:true on dead event links, clears it when they recover.
 * Clears img field when photo URL returns 404 (so Wikipedia auto-fetch retries).
 * Run weekly via GitHub Actions (.github/workflows/check-links.yml).
 */

import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import https from 'https';
import http from 'http';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_FILE  = join(__dirname, '../data/live-events.json');

// URLs that are never real event pages — skip them
const SKIP_RE = /instagram\.com|twitter\.com|x\.com|facebook\.com|tiktok\.com|web search|nsccshow\.com$/i;

const sleep = ms => new Promise(r => setTimeout(r, ms));

/**
 * HEAD-request a URL, following up to 3 redirects.
 * Returns { ok: bool, status: number }.
 */
async function checkLink(url, hops = 0) {
  if (hops > 3) return { ok: false, status: 0 };
  return new Promise((resolve) => {
    let urlObj;
    try { urlObj = new URL(url); } catch { return resolve({ ok: false, status: 0 }); }

    const lib = urlObj.protocol === 'https:' ? https : http;
    const req = lib.request(
      {
        hostname: urlObj.hostname,
        path: urlObj.pathname + urlObj.search,
        method: 'HEAD',
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MeetGreetLinkChecker/1.0)' },
        timeout: 12000,
      },
      (res) => {
        const { statusCode, headers } = res;
        res.resume(); // drain
        if (statusCode >= 301 && statusCode <= 308 && headers.location) {
          // Resolve relative redirects
          const next = headers.location.startsWith('http')
            ? headers.location
            : `${urlObj.origin}${headers.location}`;
          checkLink(next, hops + 1).then(resolve);
        } else {
          resolve({ ok: statusCode < 400, status: statusCode });
        }
      }
    );
    req.on('error', () => resolve({ ok: false, status: 0 }));
    req.on('timeout', () => { req.destroy(); resolve({ ok: false, status: 0 }); });
    req.end();
  });
}

// Treat only true dead HTTP statuses (404/410) as broken; 403/405/429 are WAF/HEAD-method blocks on live sites
const isDeadStatus = (status) => status === 404 || status === 410;

async function main() {
  const data = JSON.parse(readFileSync(DATA_FILE, 'utf8'));
  const events = data.events || [];

  let checked = 0, broken = 0, recovered = 0, skipped = 0, photoBroken = 0;
  let dirty = false;

  // Deduplicate identical URLs (e.g. shared convention/calendar links & thumbnails)
  const linkCache = new Map();
  const checkCached = async (url) => {
    if (linkCache.has(url)) return linkCache.get(url);
    const res = await checkLink(url);
    linkCache.set(url, res);
    return res;
  };

  // Run with bounded concurrency=10 (21 min -> ~25s)
  const CONCURRENCY = 10;
  let idx = 0;
  const worker = async () => {
    while (idx < events.length) {
      const ev = events[idx++];
      if (ev.link && ev.link.startsWith('http') && !SKIP_RE.test(ev.link)) {
        const { ok, status } = await checkCached(ev.link);
        checked++;
        if (isDeadStatus(status)) {
          console.log(`BROKEN LINK [${status}] ${ev.player} — ${ev.link}`);
          if (!ev.linkBroken) { ev.linkBroken = true; dirty = true; }
          broken++;
        } else if (ok && ev.linkBroken) {
          console.log(`RECOVERED LINK [${status}] ${ev.player} — ${ev.link}`);
          delete ev.linkBroken;
          dirty = true;
          recovered++;
        }
      } else {
        skipped++;
      }

      if (ev.img && ev.img.startsWith('http')) {
        const { status } = await checkCached(ev.img);
        if (isDeadStatus(status)) {
          console.log(`BROKEN PHOTO [${status}] ${ev.player} — ${ev.img}`);
          delete ev.img;
          dirty = true;
          photoBroken++;
        }
      }
    }
  };

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  if (!dirty) {
    console.log(`\nLink check done: ${checked} checked (${linkCache.size} unique URLs), 0 changes — skipping write.`);
    return;
  }

  data.linkCheckedAt = new Date().toISOString();
  writeFileSync(DATA_FILE, JSON.stringify(data, null, 2) + '\n');

  console.log(`\nLink check done: ${checked} links checked (${linkCache.size} unique), ${broken} broken, ${recovered} recovered, ${skipped} skipped`);
  console.log(`Photo check done: ${photoBroken} broken photos cleared`);
}

main().catch(e => { console.error(e); process.exit(1); });
