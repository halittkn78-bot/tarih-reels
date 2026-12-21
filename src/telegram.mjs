import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, env, log, readJson, writeJson } from './lib.mjs';

const CHAT_FILE = path.join(DATA_DIR, 'telegram-chat.json');
const api = (method) => `https://api.telegram.org/bot${env('TELEGRAM_BOT_TOKEN')}/${method}`;

async function call(method, body) {
  const res = await fetch(api(method), body instanceof FormData
    ? { method: 'POST', body }
    : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });
  const json = await res.json();
  if (!json.ok) throw new Error(`Telegram ${method}: ${json.description}`);
  return json.result;
}

/**
 * Sohbet kimliğini bulur: önce TELEGRAM_CHAT_ID, sonra kayıtlı dosya,
 * yoksa bota son yazılan mesajdan öğrenip kaydeder.
 */
async function chatId() {
  const fromEnv = process.env.TELEGRAM_CHAT_ID;
  if (fromEnv) return fromEnv;
  const saved = readJson(CHAT_FILE, null);
  if (saved?.id) return saved.id;
  const updates = await call('getUpdates', {});
  const msg = updates.reverse().find((u) => u.message?.chat?.type === 'private')?.message;
  if (!msg) throw new Error('Telegram sohbeti bulunamadı: botunuza Telegram\'dan /start yazın, sonra tekrar çalıştırın.');
  writeJson(CHAT_FILE, { id: msg.chat.id });
  log(`Telegram sohbeti kaydedildi: ${msg.chat.first_name ?? ''}`);
  return msg.chat.id;
}

export async function sendText(text) {
  const id = await chatId();
  // Telegram mesaj sınırı 4096 karakter
  for (let i = 0; i < text.length; i += 4000) {
    await call('sendMessage', { chat_id: id, text: text.slice(i, i + 4000), disable_web_page_preview: true });
  }
}

/** Videoyu ve paylaşım bilgilerini Telegram'a gönderir. */
export async function sendJob(meta, videoFile) {
  const id = await chatId();
  const conf = { yuksek: '🟢 yüksek', orta: '🟡 orta', dusuk: '🔴 düşük' }[meta.factCheck?.confidence] ?? '❔';

  const form = new FormData();
  form.append('chat_id', String(id));
  form.append('caption', `🎬 ${meta.title}\n⏱ ${meta.seconds} sn · Doğruluk: ${conf}`.slice(0, 1000));
  form.append('supports_streaming', 'true');
  form.append('video', await fs.openAsBlob(videoFile, { type: 'video/mp4' }), 'video.mp4');
  await call('sendVideo', form);

  // Açıklamayı ayrı mesajda gönder ki uzun basıp kolayca kopyalanabilsin
  await sendText(meta.caption);

  const notes = meta.factCheck?.notes ?? [];
  const extra = [
    notes.length ? `📝 Editör notları (paylaşmadan önce göz atın):\n${notes.map((n) => `• ${n}`).join('\n')}` : '',
    meta.sources?.length ? `📚 Kaynaklar:\n${meta.sources.map((s) => `• ${s}`).join('\n')}` : '',
  ].filter(Boolean).join('\n\n');
  if (extra) await sendText(extra);
}
