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
    ? `<p style="font-size:15px;color:#d4f2ee;margin:14px 0;line-height:1.55">Great news — we already found <strong style="color:#00e5cc">${matches.length} verified upcoming appearance${matches.length === 1 ? '' : 's'}</strong> matching <strong style="color:#ffffff">${esc(topic)}</strong>:</p>
       ${matches.slice(0, 5).map((ev) => `
         <table width="100%" cellpadding="0" cellspacing="0" style="background:#102220;border:1px solid #1a3533;border-left:4px solid #00e5cc;border-radius:10px;margin:0 0 10px">
           <tr>
             <td style="padding:14px 16px">
               <div style="font-size:11px;font-weight:800;letter-spacing:0.05em;color:#00e5cc;text-transform:uppercase">${esc(ev.date)}${ev.price ? ` · ${esc(ev.price)}` : ''}</div>
               <div style="font-size:16px;font-weight:800;color:#ffffff;margin:3px 0">${esc(ev.player)}</div>
               <div style="font-size:13px;color:#7ab0ab;margin-bottom:10px">${esc(ev.venue || '')}${ev.city ? ` · ${esc(ev.city)}` : ''}</div>
               <a href="${esc(ev.url)}?utm_source=alert_confirm&utm_medium=email&utm_campaign=instant_match" style="display:inline-block;padding:8px 15px;border-radius:8px;background:linear-gradient(135deg,#00e5cc,#00a896);color:#07100f;font-size:13px;font-weight:800;text-decoration:none">Get Official Tickets &rarr;</a>
             </td>
           </tr>
         </table>
       `).join('')}`
    : `<div style="padding:16px;border-radius:10px;background:#102220;border:1px solid #1a3533;border-left:4px solid #00e5cc;margin:14px 0">
         <p style="font-size:14px;color:#d4f2ee;margin:0;line-height:1.6">You're on the instant alert list for <strong style="color:#00e5cc">${esc(topic)}</strong>. We scan 24+ official autograph promoters, Live Nation / VIP Nation, Ticketmaster, and Comic-Cons twice daily — the moment a new appearance drops, you'll be first to get the official ticket link.</p>
       </div>`;

  return `<!DOCTYPE html>
<html><body style="margin:0;padding:28px 14px;background:#07100f;font-family:'Segoe UI',system-ui,-apple-system,Roboto,sans-serif;color:#d4f2ee">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#0c1a19;border:1px solid #1a3533;border-top:3px solid #00e5cc;border-radius:14px;overflow:hidden">
    <tr>
      <td style="padding:22px 24px 16px;border-bottom:1px solid #1a3533">
        <table width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td style="vertical-align:middle">
              <a href="https://meetandgreet.events/" style="text-decoration:none;display:inline-flex;align-items:center">
                <img src="https://meetandgreet.events/logo.png?v=2" alt="Meet & Greet Events" width="44" style="height:36px;width:auto;vertical-align:middle;margin-right:10px" />
                <span style="font-size:17px;font-weight:800;color:#ffffff;vertical-align:middle">Meet &amp; Greet Events</span>
              </a>
            </td>
            <td align="right" style="vertical-align:middle">
              <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(0,229,204,0.14);border:1px solid rgba(0,229,204,0.35);color:#00e5cc;font-size:11px;font-weight:800">VERIFIED ALERT</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:22px 24px">
        <h1 style="font-size:21px;font-weight:800;margin:0 0 8px;color:#ffffff">Alert Active: ${esc(topic)}</h1>
        ${matchBlock}
        <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:20px;padding-top:16px;border-top:1px solid #1a3533">
          <tr>
            <td style="font-size:13px;color:#7ab0ab;line-height:1.6">
              <a href="https://meetandgreet.events/top-10-meet-and-greets/" style="color:#00e5cc;font-weight:700;text-decoration:none">Top 10 Meet &amp; Greets</a> &nbsp;&bull;&nbsp;
              <a href="https://x.com/meetgreetfinder" style="color:#00e5cc;font-weight:700;text-decoration:none">Follow @meetgreetfinder on X</a> &nbsp;&bull;&nbsp;
              <a href="https://meetandgreet.events/wall/" style="color:#00e5cc;font-weight:700;text-decoration:none">Fan Hall of Fame</a>
            </td>
          </tr>
          <tr>
            <td style="padding-top:10px;font-size:11px;color:#5a9490">
              You received this email because you subscribed to free event alerts on meetandgreet.events. Reply "unsubscribe" anytime to opt out.
            </td>
          </tr>
        </table>
      </td>
    </tr>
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
