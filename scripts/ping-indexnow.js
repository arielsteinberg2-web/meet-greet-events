#!/usr/bin/env node
/**
 * ping-indexnow.js
 * Reads all URLs from dist/sitemap.xml (built by Astro) and submits them in bulk
 * to IndexNow (Bing, Yandex, DuckDuckGo, Seznam, Naver) via POST JSON.
 */

import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SITEMAP_PATH = join(ROOT, 'dist', 'sitemap.xml');

const HOST = 'meetandgreet.events';
const KEY = '0933d461e362695c1ee02c77b16a950a';
const KEY_LOCATION = `https://${HOST}/${KEY}.txt`;

async function main() {
  let urls = [`https://${HOST}/`];

  if (existsSync(SITEMAP_PATH)) {
    const xml = readFileSync(SITEMAP_PATH, 'utf8');
    const matches = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
    if (matches.length > 0) urls = matches;
  } else {
    console.warn('dist/sitemap.xml not found — run `npm run build` first. Submitting homepage only.');
  }

  // IndexNow allows up to 10,000 URLs per batch
  const payload = {
    host: HOST,
    key: KEY,
    keyLocation: KEY_LOCATION,
    urlList: urls.slice(0, 10000),
  };

  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
  });

  if (res.ok || res.status === 202) {
    console.log(`IndexNow accepted ${payload.urlList.length} URL(s) (HTTP ${res.status}).`);
  } else {
    const txt = await res.text().catch(() => '');
    console.warn(`IndexNow returned HTTP ${res.status}: ${txt}`);
  }
}

main().catch((err) => {
  console.warn('IndexNow ping failed (non-fatal):', err.message);
});
