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

    const html = `<!DOCTYPE html>
<html><body style="margin:0;padding:28px 14px;background:#07100f;font-family:'Segoe UI',system-ui,-apple-system,Roboto,sans-serif;color:#d4f2ee">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#0c1a19;border:1px solid #1a3533;border-top:3px solid #00e5cc;border-radius:14px;overflow:hidden">
    <tr>
      <td style="padding:22px 24px 16px;border-bottom:1px solid #1a3533">
        <table width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td style="vertical-align:middle">
              <a href="https://meetandgreet.events/" style="text-decoration:none">
                <img src="https://meetandgreet.events/logo.png?v=2" alt="Meet & Greet Events" width="44" style="height:36px;width:auto;vertical-align:middle;margin-right:10px" />
                <span style="font-size:17px;font-weight:800;color:#ffffff;vertical-align:middle">Meet &amp; Greet Events</span>
              </a>
            </td>
            <td align="right" style="vertical-align:middle">
              <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(0,229,204,0.14);border:1px solid rgba(0,229,204,0.35);color:#00e5cc;font-size:11px;font-weight:800">NEW DROP</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:22px 24px">
        <h1 style="font-size:21px;font-weight:800;margin:0 0 14px;color:#ffffff">New ${esc(sub.topic)} Appearance Announced!</h1>
        ${newMatches.slice(0, 5).map((ev) => `
          <table width="100%" cellpadding="0" cellspacing="0" style="background:#102220;border:1px solid #1a3533;border-left:4px solid #00e5cc;border-radius:10px;margin:0 0 12px">
            <tr>
              ${ev.img ? `<td width="76" style="padding:14px 0 14px 14px;vertical-align:top"><img src="${esc(ev.img)}" alt="${esc(ev.player)}" width="62" height="62" style="width:62px;height:62px;border-radius:50%;object-fit:cover;border:2px solid #00e5cc;display:block" /></td>` : ''}
              <td style="padding:14px 16px;vertical-align:top">
                <div style="font-size:11px;font-weight:800;letter-spacing:0.05em;color:#00e5cc;text-transform:uppercase">${esc(ev.date)}${ev.price ? ` · ${esc(ev.price)}` : ''}</div>
                <div style="font-size:16px;font-weight:800;color:#ffffff;margin:3px 0">${esc(ev.player)}</div>
                <div style="font-size:13px;color:#7ab0ab;margin-bottom:10px">${esc(ev.venue || '')}${ev.city ? ` · ${esc(ev.city)}` : ''}</div>
                <a href="${esc(eventUrl(ev))}" style="display:inline-block;padding:8px 15px;border-radius:8px;background:linear-gradient(135deg,#00e5cc,#00a896);color:#07100f;font-weight:800;font-size:13px;text-decoration:none">Get Official Tickets &rarr;</a>
              </td>
            </tr>
          </table>
        `).join('')}
        <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px;padding-top:16px;border-top:1px solid #1a3533">
          <tr>
            <td style="font-size:13px;color:#7ab0ab;line-height:1.6">
              Going to this event? <a href="https://meetandgreet.events/wall/" style="color:#00e5cc;font-weight:700;text-decoration:none">Share your photo on our Fan Hall of Fame</a> &nbsp;&bull;&nbsp;
              <a href="https://x.com/meetgreetfinder" style="color:#00e5cc;font-weight:700;text-decoration:none">Follow @meetgreetfinder</a>
            </td>
          </tr>
          <tr>
            <td style="padding-top:10px;font-size:11px;color:#5a9490">
              You received this alert because you subscribed on meetandgreet.events. Reply "unsubscribe" anytime to opt out.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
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
