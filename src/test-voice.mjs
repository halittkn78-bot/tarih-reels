import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { env } from './lib.mjs';
import { geminiNarration } from './tts.mjs';

// İki farklı Gemini sesiyle kısa bir örnek üretip e-postayla gönderir
const text = 'Bir ordu, yetmiş gemiyi tek bir gecede karadan yürüttü.\n\nPeki bu nasıl mümkün oldu? Cevap, kimsenin aklına gelmeyecek kadar basitti.\n\nBunu bilmeyen birine gönder, devamı için takip et.';
fs.mkdirSync('output/ses', { recursive: true });
const attachments = [];
for (const voice of (process.env.TEST_VOICES || 'Fenrir,Puck').split(',')) {
  process.env.GEMINI_VOICE = voice;
  const file = path.join('output/ses', `${voice}.wav`);
  try {
    const sec = await geminiNarration(text, file);
    console.log(`OK ${voice} ${sec.toFixed(1)} sn`);
    attachments.push({ filename: `ses-${voice}.wav`, path: file });
  } catch (e) {
    console.log(`HATA ${voice}: ${e.message}`);
  }
}
if (attachments.length) {
  await nodemailer.createTransport({
    host: 'smtp.gmail.com', port: 465, secure: true,
    auth: { user: env('GMAIL_ADDRESS'), pass: env('GMAIL_APP_PASSWORD').replace(/\s/g, '') },
  }).sendMail({
    from: `Tarih Reels <${env('GMAIL_ADDRESS')}>`, to: env('GMAIL_ADDRESS'),
    subject: '🎙️ Ses denemesi', text: 'Ekteki seslerden hangisini beğendiğinizi Claude\'a söyleyin.', attachments,
  });
  console.log('E-posta gönderildi');
}
