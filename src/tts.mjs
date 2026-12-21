import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { env } from './lib.mjs';

const SAMPLE_RATE = 24000;

/** Metni seslendirip WAV kaydeder, süresini (saniye) döndürür. */
export async function synthesize(text, outFile) {
  const provider = env('TTS_PROVIDER', 'piper');
  if (provider === 'piper') return piper(text, outFile);
  if (provider === 'google') return google(text, outFile);
  throw new Error(`Bilinmeyen TTS_PROVIDER: ${provider}`);
}

/** Piper: bilgisayarınızda çalışan, tamamen ücretsiz ve çevrimdışı ses motoru. */
function piper(text, outFile) {
  const voice = env('PIPER_VOICE', 'tr_TR-fahrettin-medium');
  const python = env('PYTHON_CMD', process.platform === 'win32' ? 'python' : 'python3');
  const rate = Number(env('TTS_SPEAKING_RATE', '1.08'));
  const args = ['-m', 'piper', '-m', voice, '--data-dir', env('PIPER_DATA_DIR', 'voices'),
    '--length-scale', String((1 / rate).toFixed(3)), '-f', outFile];
  return new Promise((resolve, reject) => {
    const child = spawn(python, args, { shell: process.platform === 'win32' });
    let err = '';
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => reject(new Error(`Piper çalıştırılamadı: ${e.message}`)));
    child.on('close', (code) => {
      if (code !== 0 || !fs.existsSync(outFile)) return reject(new Error(`Piper hatası: ${err.slice(-400)}`));
      resolve(wavDuration(fs.readFileSync(outFile)));
    });
    child.stdin.end(text);
  });
}

/** Google Cloud TTS: daha doğal ses; aylık ücretsiz kotası var ama kart tanımlamak gerekir. */
async function google(text, outFile) {
  const res = await fetch(
    `https://texttospeech.googleapis.com/v1/text:synthesize?key=${env('GOOGLE_TTS_API_KEY')}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: { text },
        voice: { languageCode: 'tr-TR', name: env('TTS_VOICE', 'tr-TR-Wavenet-B') },
        audioConfig: {
          audioEncoding: 'LINEAR16',
          sampleRateHertz: SAMPLE_RATE,
          speakingRate: Number(env('TTS_SPEAKING_RATE', '1.08')),
        },
      }),
    },
  );
  if (!res.ok) throw new Error(`Google TTS hatası ${res.status}: ${await res.text()}`);
  const { audioContent } = await res.json();
  const buf = Buffer.from(audioContent, 'base64');
  fs.writeFileSync(outFile, buf);
  return wavDuration(buf);
}

/** WAV başlığından süreyi hesaplar (ek paket gerektirmez). */
export function wavDuration(buf) {
  const byteRate = buf.readUInt32LE(28);
  let offset = 12;
  while (offset + 8 <= buf.length) {
    const id = buf.toString('ascii', offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    if (id === 'data') return Math.min(size, buf.length - offset - 8) / byteRate;
    offset += 8 + size + (size % 2);
  }
  throw new Error('WAV verisi okunamadı');
}
