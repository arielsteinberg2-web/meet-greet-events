#!/usr/bin/env node
/**
 * send-alerts.js
 * Pulls subscribers from https://meetandgreet.events/api/subscribe?key=$ALERTS_ADMIN_KEY,
 * matches them against live upcoming events in data/live-events.json + data/seeds.json,
 * and sends targeted alert emails via Resend (never sending the same event twice to the same user).
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const LIVE_FILE = join(__dirname, '../data/live-events.json');
const SEEDS_FILE = join(__dirname, '../data/seeds.json');
const SENT_FILE = join(__dirname, '../data/sent-alerts.json');

function esc(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function slugify(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}

function eventUrl(ev) {
  const cityPart = (ev.city || '').split(',')[0].trim();
  const slug = slugify([ev.player, cityPart, ev.date].filter(Boolean).join(' '));
  return `https://meetandgreet.events/events/${slug}/?utm_source=star_alert&utm_medium=email&utm_campaign=auto_alert`;
}

async function main() {
  const adminKey = process.env.ALERTS_ADMIN_KEY || '';
  const resendKey = process.env.RESEND_API_KEY || '';
  const from = process.env.DIGEST_FROM || 'Meet & Greet Events <alerts@meetandgreet.events>';

  if (!adminKey || !resendKey) {
    console.log('[send-alerts] ALERTS_ADMIN_KEY or RESEND_API_KEY not configured — skipping.');
    return;
  }

  const subRes = await fetch(`https://meetandgreet.events/api/subscribe?key=${encodeURIComponent(adminKey)}`, {
    signal: AbortSignal.timeout(15000),
  });
  if (!subRes.ok) {
    console.log(`[send-alerts] Could not fetch subscribers (HTTP ${subRes.status}) — skipping.`);
    return;
  }
  const { subscribers = [] } = await subRes.json();
  if (!subscribers.length) {
    console.log('[send-alerts] 0 subscribers stored yet.');
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const live = existsSync(LIVE_FILE) ? (JSON.parse(readFileSync(LIVE_FILE, 'utf8')).events || []) : [];
  const seeds = existsSync(SEEDS_FILE) ? (JSON.parse(readFileSync(SEEDS_FILE, 'utf8')).events || []) : [];
  const events = [...live, ...seeds].filter((e) => e.date >= today && e.link && !e.linkBroken);

  const sentObj = existsSync(SENT_FILE) ? JSON.parse(readFileSync(SENT_FILE, 'utf8')) : { keys: [] };
  const sentSet = new Set(sentObj.keys || []);

  let sentCount = 0;
  for (const sub of subscribers) {
    const tokens = String(sub.topic || '')
      .toLowerCase()
      .replace(/meet\s*(?:&|and)\s*greet|player|signings?|alerts?/gi, '')
      .trim()
      .split(/\s+/)
      .filter((t) => t.length >= 3);
    if (!tokens.length) continue;

    const newMatches = events.filter((ev) => {
      const hay = `${ev.player} ${ev.title} ${ev.city} ${ev.venue}`.toLowerCase();
      if (!tokens.every((t) => hay.includes(t))) return false;
      const dedupKey = `${sub.email}|${ev.id || ev.link}`;
      return !sentSet.has(dedupKey);
    });

    if (!newMatches.length) continue;

    const html = `<!DOCTYPE html><html><body style="margin:0;padding:24px 16px;background:#071014;font-family:system-ui,sans-serif;color:#f8fafc">
      <div style="max-width:580px;margin:0 auto">
        <div style="font-size:18px;font-weight:800;color:#00e5cc;margin-bottom:8px">Meet &amp; Greet Events Alert</div>
        <h1 style="font-size:20px;margin:0 0 12px">New ${esc(sub.topic)} Appearance Announced!</h1>
        ${newMatches.slice(0, 5).map((ev) => `
          <div style="padding:14px;margin-bottom:10px;border-radius:10px;background:#0f1d22;border:1px solid #1e293b">
            <div style="font-size:12px;color:#00e5cc;font-weight:700">${esc(ev.date)}</div>
            <div style="font-size:16px;font-weight:700;margin:2px 0">${esc(ev.player)}</div>
            <div style="font-size:13px;color:#94a3b8;margin-bottom:10px">${esc(ev.venue || '')}${ev.city ? ` · ${esc(ev.city)}` : ''}${ev.price ? ` · ${esc(ev.price)}` : ''}</div>
            <a href="${esc(eventUrl(ev))}" style="display:inline-block;padding:8px 14px;border-radius:8px;background:#00e5cc;color:#041517;font-weight:700;font-size:13px;text-decoration:none">View Official Tickets ↗</a>
          </div>
        `).join('')}
      </div>
    </body></html>`;

    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: [sub.email],
        subject: `🔔 New ${sub.topic} Meet & Greet Announced (${newMatches[0].date})`,
        html,
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (r.ok) {
      for (const ev of newMatches) sentSet.add(`${sub.email}|${ev.id || ev.link}`);
      sentCount++;
      console.log(`Sent alert to ${sub.email} for ${sub.topic} (${newMatches.length} event(s))`);
    }
  }

  if (sentCount > 0) {
    writeFileSync(SENT_FILE, JSON.stringify({ updatedAt: new Date().toISOString(), keys: [...sentSet].slice(-2000) }, null, 2) + '\n');
  }
  console.log(`[send-alerts] Done — sent ${sentCount} alert email(s).`);
}

main().catch((err) => {
  console.error('send-alerts error:', err.message);
  process.exit(1);
});
