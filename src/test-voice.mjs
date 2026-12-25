import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { geminiNarration } from './tts.mjs';

// Duygusal anlatım için birkaç sesi dener, mp3 olarak output/ses'e yazar
const text = (process.env.TEST_TEXT || '').trim() || 'Öğretmenimin çantasından her sabah fazladan bir simit çıkardı.\n\nYanlışlıkla iki tane aldım derdi, hep aynı bahane.\n\nYıllar sonra simitçiyi buldum. Bana tek bir cümle söyledi.\n\nO simidi her gün senin için alırdı evlat, çünkü evden aç geldiğini biliyordu.';
fs.mkdirSync('output/ses', { recursive: true });
for (const voice of (process.env.TEST_VOICES || 'Sulafat,Achernar,Gacrux,Enceladus,Puck').split(',')) {
  process.env.GEMINI_VOICE = voice;
  const wav = path.join('output/ses', `${voice}.wav`);
  try {
    const sec = await geminiNarration(text, wav);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', wav, '-b:a', '96k', wav.replace('.wav', '.mp3')]);
    fs.unlinkSync(wav);
    console.log(`OK ${voice} ${sec.toFixed(1)} sn`);
  } catch (e) {
    console.log(`HATA ${voice}: ${e.message}`);
  }
}
