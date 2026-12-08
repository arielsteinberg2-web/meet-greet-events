/**
 * Cloudflare Pages Function: /api/submit-photo
 * Moderated Fan Hall of Fame photo submission endpoint.
 * - Saves pending submission to Cloudflare KV (ALERTS_KV) under `photo_sub:`
 * - Notifies site owner via Web3Forms (and Resend if configured) so every photo is reviewed before publishing.
 */

const W3F_KEY = '709e5197-368c-4e11-8de9-efd273a85b18';

function esc(s) {
  return String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const star = String(body.star || '').trim().slice(0, 100);
    const eventName = String(body.eventName || '').trim().slice(0, 140);
    const fanName = String(body.fanName || '').trim().slice(0, 80);
    const handle = String(body.handle || '').trim().slice(0, 60);
    const story = String(body.story || '').trim().slice(0, 320);
    const photoUrl = String(body.photoUrl || '').trim().slice(0, 500);
    const photoDataUrl = String(body.photoDataUrl || '').trim();

    if (!star || star.length < 2) {
      return json({ ok: false, error: 'Please enter the athlete or celebrity name.' }, 400);
    }
    if (!fanName || fanName.length < 2) {
      return json({ ok: false, error: 'Please enter your name or nickname.' }, 400);
    }
    const hasUrl = /^https?:\/\/.+/i.test(photoUrl);
    const hasData = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photoDataUrl) && photoDataUrl.length <= 450000;
    if (!hasUrl && !hasData) {
      return json({ ok: false, error: 'Please attach a photo (under 300KB after resize) or paste a valid image URL.' }, 400);
    }

    const id = `photo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const record = {
      id,
      status: 'pending',
      star,
      eventName,
      fanName,
      handle,
      story,
      photoUrl: hasUrl ? photoUrl : '',
      photoDataUrl: hasData ? photoDataUrl : '',
      createdAt: new Date().toISOString(),
    };

    // 1. Persist in Cloudflare KV for moderation
    if (env.ALERTS_KV) {
      await env.ALERTS_KV.put(`photo_sub:${id}`, JSON.stringify(record));
    }

    // 2. Notify owner via Web3Forms (always lands in Gmail inbox)
    try {
      await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          access_key: W3F_KEY,
          subject: `[meetandgreet.events] 📸 Fan Photo Submission: ${star} (by ${fanName})`,
          from_name: 'Meet & Greet Fan Wall',
          message: [
            `Submission ID: ${id}`,
            `Star / Athlete: ${star}`,
            `Event / City: ${eventName || 'Not specified'}`,
            `Fan Name: ${fanName}`,
            `Social Handle: ${handle || 'None'}`,
            `Story: ${story || 'None'}`,
            `Photo URL: ${hasUrl ? photoUrl : '(Uploaded image saved in ALERTS_KV under photo_sub:' + id + ')'}`,
          ].join('\n'),
        }),
      });
    } catch {}

    // 3. Also send rich HTML preview via Resend if owner email is configured
    if (env.RESEND_API_KEY && env.OWNER_EMAIL) {
      try {
        const imgTag = hasUrl
          ? `<img src="${esc(photoUrl)}" alt="${esc(star)}" style="max-width:480px;border-radius:10px;margin-top:12px" />`
          : `<p style="color:#94a3b8;font-size:13px">Image uploaded and stored in ALERTS_KV key: <code>photo_sub:${esc(id)}</code></p>`;
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: 'Meet & Greet Events <alerts@meetandgreet.events>',
            to: [env.OWNER_EMAIL],
            subject: `📸 New Fan Hall of Fame Photo: ${star} (${fanName})`,
            html: `<div style="font-family:system-ui,sans-serif;background:#071014;color:#f8fafc;padding:20px">
              <h2 style="color:#00e5cc">New Fan Photo Submission</h2>
              <p><strong>Star:</strong> ${esc(star)}<br/>
              <strong>Event:</strong> ${esc(eventName)}<br/>
              <strong>Fan:</strong> ${esc(fanName)} ${handle ? `(${esc(handle)})` : ''}<br/>
              <strong>Story:</strong> ${esc(story)}</p>
              ${imgTag}
            </div>`,
          }),
        });
      } catch {}
    }

    return json({ ok: true, id, message: 'Submitted for review!' });
  } catch (err) {
    return json({ ok: false, error: 'Submission failed. Please try again.' }, 500);
  }
}
