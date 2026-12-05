#!/usr/bin/env node
/**
 * clean-seeds.js
 * Auto-removes past-dated manual seed events from data/seeds.json.
 * Runs in GitHub Actions before validate-seeds.js so stale seeds never block the workflow.
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const seedsPath = join(__dirname, '../data/seeds.json');

if (!existsSync(seedsPath)) {
  console.log('No data/seeds.json found — nothing to clean.');
  process.exit(0);
}

const data = JSON.parse(readFileSync(seedsPath, 'utf8'));
const events = Array.isArray(data.events) ? data.events : [];

const today = new Date();
today.setHours(0, 0, 0, 0);

const kept = [];
let removed = 0;

for (const e of events) {
  const d = new Date(`${e.date}T00:00:00`);
  if (!isNaN(d.getTime()) && d < today) {
    console.log(`  Removed past seed: id='${e.id}' date='${e.date}' (${e.player})`);
    removed++;
  } else {
    kept.push(e);
  }
}

if (removed === 0) {
  console.log('No past seeds to remove.');
} else {
  writeFileSync(seedsPath, JSON.stringify({ events: kept }, null, 2) + '\n', 'utf8');
  console.log(`Removed ${removed} past seed(s) from data/seeds.json.`);
}
