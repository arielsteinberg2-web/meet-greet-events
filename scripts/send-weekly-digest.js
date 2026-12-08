#!/usr/bin/env node
/**
 * send-weekly-digest.js
 * Generates a responsive HTML Weekly Digest newsletter of the top upcoming NBA, NFL, MLB,
 * Soccer, WWE & Celebrity meet & greet events, saves it to data/latest-digest.html, and
 * optionally sends it via Resend API (free tier: 3,000 emails/month).
 *
 * Optional GitHub Secrets to enable live sending:
 *   RESEND_API_KEY      - Your Resend API key (re_...)
 *   DIGEST_FROM         - Verified sender, e.g. "Meet & Greet Events <alerts@meetandgreet.events>"
 *   DIGEST_RECIPIENTS   - Comma-separated emails (or RESEND_AUDIENCE_ID for Resend Broadcasts)
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_FILE = join(__dirname, '../data/live-events.json');
const OUT_HTML = join(__dirname, '../data/latest-digest.html');
const DRY_RUN = process.argv.includes('--dry-run');

function esc(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function slugify(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function eventUrl(ev) {
  const cityPart = (ev.city || '').split(',')[0].trim();
  const slug = slugify([ev.player, cityPart, ev.date].filter(Boolean).join(' '));
  return `https://meetandgreet.events/events/${slug}/?utm_source=newsletter&utm_medium=email&utm_campaign=weekly_digest`;
}

function fmtDate(dateStr) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function renderRow(ev) {
  const badge = (ev.sport || 'event').toUpperCase();
  return `
    <tr>
      <td style="padding:14px 16px;border-bottom:1px solid #1e293b">
        <div style="font-size:11px;font-weight:700;color:#00e5cc;letter-spacing:0.06em;margin-bottom:4px">${esc(badge)} · ${esc(fmtDate(ev.date))}</div>
        <a href="${esc(eventUrl(ev))}" style="font-size:16px;font-weight:700;color:#f8fafc;text-decoration:none">${esc(ev.player)}</a>
        <div style="font-size:13px;color:#94a3b8;margin-top:3px">${esc(ev.venue || '')}${ev.city ? ` · ${esc(ev.city)}` : ''}${ev.price ? ` · ${esc(ev.price)}` : ''}</div>
      </td>
      <td style="padding:14px 16px;border-bottom:1px solid #1e293b;text-align:right;white-space:nowrap">
        <a href="${esc(eventUrl(ev))}" style="display:inline-block;padding:8px 14px;border-radius:8px;background:#00e5cc;color:#041517;font-size:13px;font-weight:700;text-decoration:none">Tickets ↗</a>
      </td>
    </tr>`;
}

function buildDigestHtml(thisWeek, nbaHighlights, newlyAdded, totalCount) {
  const section = (title, items) =>
    items.length
      ? `<h2 style="font-size:16px;color:#00e5cc;margin:24px 0 10px;text-transform:uppercase;letter-spacing:0.04em">${esc(title)}</h2>
         <table width="100%" cellpadding="0" cellspacing="0" style="background:#0f1d22;border:1px solid #1e293b;border-radius:12px;overflow:hidden">${items.map(renderRow).join('')}</table>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#071014;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#f8fafc">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;margin:0 auto;padding:24px 16px">
    <tr><td>
      <div style="text-align:center;padding-bottom:16px;border-bottom:1px solid #1e293b">
        <a href="https://meetandgreet.events/?utm_source=newsletter&utm_medium=email&utm_campaign=weekly_digest" style="font-size:20px;font-weight:800;color:#ffffff;text-decoration:none">Meet &amp; Greet Events</a>
        <div style="font-size:13px;color:#94a3b8;margin-top:4px">Weekly Verified Autograph &amp; Fan Appearance Digest · ${totalCount} Live Events</div>
      </div>

      ${section('Happening This Week', thisWeek)}
      ${section('Top Upcoming NBA & Basketball Signings', nbaHighlights)}
      ${section('Newly Announced Appearances', newlyAdded)}

      <div style="text-align:center;margin:28px 0">
        <a href="https://meetandgreet.events/this-week/?utm_source=newsletter&utm_medium=email&utm_campaign=weekly_digest" style="display:inline-block;padding:12px 24px;border-radius:10px;background:#00e5cc;color:#041517;font-weight:700;text-decoration:none;font-size:14px">Browse All ${totalCount} Verified Events →</a>
      </div>

      <div style="font-size:12px;color:#64748b;text-align:center;border-top:1px solid #1e293b;padding-top:16px">
        Sent automatically by <a href="https://meetandgreet.events/" style="color:#00e5cc;text-decoration:none">meetandgreet.events</a> · Explore by <a href="https://meetandgreet.events/teams/" style="color:#94a3b8">Team</a> or <a href="https://meetandgreet.events/expos/" style="color:#94a3b8">Major Expo</a>.
      </div>
    </td></tr>
  </table>
</body>
</html>`;
}

async function main() {
  if (!existsSync(DATA_FILE)) {
    console.log('No data/live-events.json found — skipping.');
    return;
  }

  const raw = JSON.parse(readFileSync(DATA_FILE, 'utf8'));
  const events = (Array.isArray(raw.events) ? raw.events : []).filter((e) => e.link && !e.linkBroken);

  const today = new Date().toISOString().slice(0, 10);
  const in7Days = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const ago7Days = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);

  const upcoming = events.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const thisWeek = upcoming.filter((e) => e.date <= in7Days).slice(0, 6);
  const nbaHighlights = upcoming.filter((e) => e.sport === 'basketball').slice(0, 5);
  const newlyAdded = upcoming
    .filter((e) => (e.addedAt || '') >= ago7Days && !thisWeek.some((w) => w.link === e.link))
    .slice(0, 5);

  const subject = `Weekly Meet & Greet Digest: ${thisWeek[0]?.player || 'Top NBA, WWE & Celebrity Signings'} + ${upcoming.length} Verified Events`;
  const html = buildDigestHtml(thisWeek, nbaHighlights, newlyAdded, upcoming.length);

  writeFileSync(OUT_HTML, html);
  console.log(`Generated weekly digest HTML (${html.length} bytes) -> data/latest-digest.html`);
  console.log(`Subject: ${subject}`);
  console.log(`Sections: ThisWeek=${thisWeek.length}, NBA=${nbaHighlights.length}, New=${newlyAdded.length}`);

  const apiKey = process.env.RESEND_API_KEY || '';
  const from = process.env.DIGEST_FROM || 'Meet & Greet Events <alerts@meetandgreet.events>';
  const recipients = (process.env.DIGEST_RECIPIENTS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (DRY_RUN || !apiKey || !recipients.length) {
    console.log(DRY_RUN ? '[DRY RUN] Skipping email send.' : '[SKIP] RESEND_API_KEY or DIGEST_RECIPIENTS not configured — HTML digest saved only.');
    return;
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to: recipients, subject, html }),
    signal: AbortSignal.timeout(15000),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`Resend HTTP ${res.status}: ${body.slice(0, 240)}`);
  console.log(`Sent weekly digest via Resend to ${recipients.length} recipient(s): ${body}`);
}

main().catch((err) => {
  console.error('send-weekly-digest error:', err.message);
  process.exit(1);
});
