#!/usr/bin/env node
/**
 * validate-seeds.js
 * Scans data/seeds.json for events with past dates and fails if any exist.
 */

import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const seedsPath = join(__dirname, '../data/seeds.json');

if (!existsSync(seedsPath)) {
  console.log('No data/seeds.json found — skipping.');
  process.exit(0);
}

const data = JSON.parse(readFileSync(seedsPath, 'utf8'));
const events = Array.isArray(data.events) ? data.events : [];

const today = new Date();
today.setHours(0, 0, 0, 0);

const past = events.filter((e) => {
  const d = new Date(`${e.date}T00:00:00`);
  return !isNaN(d.getTime()) && d < today;
});

if (past.length === 0) {
  console.log('All seed events are present or future.');
} else {
  console.warn(`\n${past.length} SEED EVENT(S) WITH PAST DATES DETECTED:\n`);
  for (const e of past) {
    console.warn(`   id:'${e.id}' date:'${e.date}' (${e.player})`);
  }
  console.warn('\n   -> Remove or update these seeds in data/seeds.json\n');
  process.exit(1);
}
