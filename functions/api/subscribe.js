/**
 * Cloudflare Pages Function: /api/subscribe
 *
 * - POST { email, topic }:
 *     1. Persists subscriber in Cloudflare KV (binding: ALERTS_KV) if bound.
 *     2. Checks live events-feed.json for immediate matches (e.g. Brett Favre -> Chicago Sports Spectacular)
 *        and sends an instant branded confirmation/match email via Resend (RESEND_API_KEY).
 *     3. Forwards a copy to Web3Forms so the site owner still sees new signups in Gmail.
 *
 * - GET ?key=<ALERTS_ADMIN_KEY>:
 *     Returns all stored subscribers from ALERTS_KV so GitHub Actions (scripts/send-alerts.js)
 *     can email subscribers automatically whenever a newly scraped event matches their topic.
 */

const W3F_KEY = '709e5197-368c-4e11-8de9-efd273a85b18';

function esc(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function slug(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

function buildConfirmationHtml(topic, matches) {
  const matchBlock = matches.length
    ? `<p style="font-size:15px;color:#e2e8f0;margin:14px 0">Good news — we already found <strong>${matches.length} verified upcoming appearance${matches.length === 1 ? '' : 's'}</strong> matching <strong>${esc(topic)}</strong>:</p>
       <table width="100%" cellpadding="0" cellspacing="0" style="background:#0f1d22;border:1px solid #1e293b;border-radius:10px;overflow:hidden;margin:12px 0">
         ${matches.slice(0, 5).map((ev) => `
           <tr>
             <td style="padding:12px 14px;border-bottom:1px solid #1e293b">
               <div style="font-size:11px;font-weight:700;color:#00e5cc">${esc(ev.date)}</div>
               <div style="font-size:15px;font-weight:700;color:#ffffff">${esc(ev.player)}</div>
               <div style="font-size:12px;color:#94a3b8">${esc(ev.venue || '')}${ev.city ? ` · ${esc(ev.city)}` : ''}</div>
             </td>
             <td style="padding:12px 14px;border-bottom:1px solid #1e293b;text-align:right">
               <a href="${esc(ev.url)}?utm_source=alert_confirm&utm_medium=email&utm_campaign=instant_match" style="display:inline-block;padding:7px 12px;border-radius:7px;background:#00e5cc;color:#041517;font-size:12px;font-weight:700;text-decoration:none">Tickets ↗</a>
             </td>
           </tr>
         `).join('')}
       </table>`
    : `<p style="font-size:15px;color:#e2e8f0;margin:14px 0">You're on the instant alert list for <strong>${esc(topic)}</strong>. We monitor 20+ official autograph promoters, Comic-Cons, and Instagram twice daily and will email you the moment a new appearance drops.</p>`;

  return `<!DOCTYPE html>
<html><body style="margin:0;padding:24px 16px;background:#071014;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#f8fafc">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;margin:0 auto">
    <tr><td>
      <div style="font-size:19px;font-weight:800;color:#00e5cc;margin-bottom:8px">Meet &amp; Greet Events Finder</div>
      <h1 style="font-size:21px;margin:0 0 10px;color:#ffffff">Alert Active: ${esc(topic)}</h1>
      ${matchBlock}
      <p style="font-size:13px;color:#94a3b8;margin-top:18px">
        Want live twice-daily signing drops? Follow <a href="https://x.com/meetgreetfinder" style="color:#00e5cc;text-decoration:none">@meetgreetfinder on X</a> or browse all live events at <a href="https://meetandgreet.events/" style="color:#00e5cc;text-decoration:none">meetandgreet.events</a>.
      </p>
    </td></tr>
  </table>
</body></html>`;
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const key = url.searchParams.get('key') || '';
  if (!env.ALERTS_ADMIN_KEY || key !== env.ALERTS_ADMIN_KEY) {
    return json({ error: 'Unauthorized' }, 401);
  }
  if (!env.ALERTS_KV) {
    return json({ subscribers: [], note: 'ALERTS_KV binding not configured yet' });
  }
  const list = await env.ALERTS_KV.list({ prefix: 'sub:' });
  const subscribers = [];
  for (const k of list.keys) {
    const val = await env.ALERTS_KV.get(k.name, 'json');
    if (val && val.email && val.topic) subscribers.push(val);
  }
  return json({ count: subscribers.length, subscribers });
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const email = String(body.email || '').trim().toLowerCase();
    const topic = String(body.topic || '').trim().slice(0, 120);

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ ok: false, error: 'Invalid email' }, 400);
    }
    if (!topic) {
      return json({ ok: false, error: 'Topic required' }, 400);
    }

    const record = {
      email,
      topic,
      createdAt: new Date().toISOString(),
    };

    // 1. Store in Cloudflare KV if bound
    if (env.ALERTS_KV) {
      const kvKey = `sub:${email}:${slug(topic) || 'all'}`;
      await env.ALERTS_KV.put(kvKey, JSON.stringify(record));
    }

    // 2. Check live events feed for instant matches
    let matches = [];
    try {
      const feedRes = await fetch('https://meetandgreet.events/events-feed.json');
      if (feedRes.ok) {
        const feed = await feedRes.json();
        const tokens = topic.toLowerCase().replace(/meet\s*(?:&|and)\s*greet|player|signings?|alerts?/gi, '').trim().split(/\s+/).filter((t) => t.length >= 3);
        if (tokens.length) {
          matches = (feed.events || []).filter((ev) => {
            const hay = `${ev.player} ${ev.title} ${ev.city} ${ev.venue}`.toLowerCase();
            return tokens.every((t) => hay.includes(t));
          });
        }
      }
    } catch {}

    // 3. Send instant confirmation / match email to subscriber via Resend (if configured)
    let emailSent = false;
    if (env.RESEND_API_KEY) {
      try {
        const from = env.DIGEST_FROM || 'Meet & Greet Events <alerts@meetandgreet.events>';
        const subject = matches.length
          ? `🎉 ${matches.length} Upcoming ${topic} Event${matches.length === 1 ? '' : 's'} Found!`
          : `🔔 Alert Active: We'll notify you about ${topic}`;
        const r = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from,
            to: [email],
            subject,
            html: buildConfirmationHtml(topic, matches),
          }),
        });
        emailSent = r.ok;
      } catch {}
    }

    // 4. Mirror notification to owner via Web3Forms
    try {
      await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          access_key: W3F_KEY,
          subject: `[meetandgreet.events] Notify Me: ${topic}`,
          message: `Topic: ${topic}\nEmail: ${email}\nSaved in KV: ${Boolean(env.ALERTS_KV)}\nInstant matches found: ${matches.length}\nAuto-email sent: ${emailSent}`,
        }),
      });
    } catch {}

    return json({ ok: true, matchesCount: matches.length, emailSent });
  } catch (err) {
    return json({ ok: false, error: 'Server error' }, 500);
  }
}
