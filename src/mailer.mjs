import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import nodemailer from 'nodemailer';
import { env, log } from './lib.mjs';

// Gmail eki sınırı 25 MB; base64 kodlama boyutu ~%35 büyüttüğü için video en fazla ~17 MB olmalı
const MAX_BYTES = 17 * 1024 * 1024;

function transport() {
  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user: env('GMAIL_ADDRESS'), pass: env('GMAIL_APP_PASSWORD').replace(/\s/g, '') },
  });
}

/** Video eke sığmıyorsa ffmpeg ile küçültür. */
function fitForEmail(videoFile, seconds) {
  if (fs.statSync(videoFile).size <= MAX_BYTES) return videoFile;
  const out = path.join(path.dirname(videoFile), 'video-eposta.mp4');
  const kbps = Math.floor((MAX_BYTES * 8 * 0.92) / 1000 / Math.max(seconds, 1)) - 128;
  log(`Video büyük, e-posta için ${kbps} kbps'e küçültülüyor...`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', videoFile,
    '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', `${kbps}k`, '-maxrate', `${kbps}k`, '-bufsize', `${kbps * 2}k`,
    '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out]);
  return out;
}

const esc = (s = '') => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

/** Hazır videoyu, açıklamayı ve editör notlarını kendinize e-postayla gönderir. */
export async function sendJob(meta, videoFile) {
  const file = fitForEmail(videoFile, meta.seconds);
  const coverFile = path.join(path.dirname(videoFile), 'kapak.jpg');
  const conf = { yuksek: '🟢 yüksek', orta: '🟡 orta', dusuk: '🔴 düşük' }[meta.factCheck?.confidence] ?? '❔';
  const notes = meta.factCheck?.notes ?? [];
  const html = `
    <h2>🎬 ${esc(meta.title)}</h2>
    <p>⏱ ${meta.seconds} sn · Doğruluk: ${conf}</p>
    <p>Video ve kapak görseli ekte. Reels yüklerken <b>Kapağı düzenle → Film rulosundan ekle</b> ile kapak görselini seçin.</p>
    <h3>Açıklama (kopyalayın)</h3>
    <pre style="white-space:pre-wrap;font-family:inherit;background:#f4f1ea;padding:12px;border-radius:8px">${esc(meta.caption)}</pre>
    ${notes.length ? `<h3>📝 Editör notları (paylaşmadan önce göz atın)</h3><ul>${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
    ${meta.styleNote ? `<h3>🎯 Referans videonun tarzı</h3>${meta.styleNote}` : ''}
    ${meta.sources?.length ? `<h3>📚 Kaynaklar</h3><ul>${meta.sources.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}`;

  await transport().sendMail({
    from: `${meta.sender ?? 'Tarih Reels'} <${env('GMAIL_ADDRESS')}>`,
    to: env('GMAIL_TO', env('GMAIL_ADDRESS')),
    subject: `${meta.subjectPrefix ?? '🎬 Yeni video'}: ${meta.title}`,
    html,
    text: `${meta.title}\n\n${meta.caption}\n\nEditör notları:\n${notes.map((n) => `- ${n}`).join('\n')}`,
    attachments: [
      { filename: `${meta.id}.mp4`, path: file, contentType: 'video/mp4' },
      ...(fs.existsSync(coverFile) ? [{ filename: `${meta.id}-kapak.jpg`, path: coverFile, contentType: 'image/jpeg' }] : []),
    ],
  });
}

export async function sendError(message, sender = 'Tarih Reels') {
  await transport().sendMail({
    from: `${sender} <${env('GMAIL_ADDRESS')}>`,
    to: env('GMAIL_TO', env('GMAIL_ADDRESS')),
    subject: `⚠️ ${sender}: video üretilemedi`,
    text: message,
  });
}
