import { execFileSync } from 'node:child_process';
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
  const voice = env('PIPER_VOICE', 'tr_TR-dfki-medium');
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

/**
 * Gemini ile tüm anlatımı tek seferde, enerjik bir belgesel anlatıcısı sesiyle seslendirir.
 * Google AI Studio'nun ücretsiz anahtarıyla çalışır (kart gerekmez). Tek istek, ücretsiz günlük
 * kotayı korur. Döndürür: süre (saniye). Hata olursa çağıran taraf Piper'a döner.
 */

/** Anlatıcının ortalama ses perdesi (Hz). 16 bit mono WAV tamponundan kabaca hesaplanır. */
export function sesPerdesi(buf) {
  const rate = buf.readUInt32LE(24);
  let off = 12;
  while (off < buf.length - 8 && buf.toString('ascii', off, off + 4) !== 'data') off += 8 + buf.readUInt32LE(off + 4);
  const start = off + 8;
  const n = Math.floor((buf.length - start) / 2);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = buf.readInt16LE(start + i * 2);
  const w = Math.round(rate * 0.064), lo = Math.floor(rate / 400), hi = Math.floor(rate / 70);
  const sonuc = [];
  for (let i = 0; i + w < n && sonuc.length < 400; i += w) {
    let ort = 0, guc = 0;
    for (let j = 0; j < w; j++) ort += x[i + j];
    ort /= w;
    for (let j = 0; j < w; j++) guc += (x[i + j] - ort) ** 2;
    if (Math.sqrt(guc / w) < 1500) continue;
    let enIyi = 0, k0 = 0;
    for (let k = lo; k <= hi; k++) {
      let t = 0;
      for (let j = 0; j + k < w; j++) t += (x[i + j] - ort) * (x[i + j + k] - ort);
      if (t > enIyi) { enIyi = t; k0 = k; }
    }
    if (k0 && enIyi > 0.4 * guc) sonuc.push(rate / k0);
  }
  if (!sonuc.length) return 0;
  sonuc.sort((a, b) => a - b);
  return sonuc[Math.floor(sonuc.length / 2)];
}

const sesDenemesi = {};
export async function geminiNarration(text, outFile, deneme = 0) {
  const kelime = text.replace(/\[[^\]]*\]/g, ' ').split(/\s+/).filter(Boolean).length;
  const key = env('GEMINI_API_KEY');
  const voice = env('GEMINI_VOICE', 'Puck');
  const models = env('GEMINI_TTS_MODELS', 'gemini-3.1-flash-tts-preview,gemini-2.5-flash-preview-tts').split(',');
  const stil = env('GEMINI_STYLE', 'belgesel');
  const tarz = stil === 'epik'
    ? 'as a serious documentary narrator with a deep, low, steady voice: plain and flat natural intonation like reading the news, NO sing-song melody, NO rising and falling tune, NO theatrical or dramatic acting, no exaggerated emphasis, calm confident authority, steady even pace (about 2 words per second), short natural pauses between paragraphs only'
    : stil === 'duygusal'
    ? 'like a real human being, completely natural and conversational, never robotic or monotone, as a deeply emotional storyteller remembering someone they loved and lost: warm, soft and intimate voice full of feeling, as if holding back tears; the voice softens and slightly trembles at the reveal near the end and on the last sentence, real heartfelt emotion in every line. Calm, unhurried pace (about 2 words per second), short pauses only (never longer than half a second), no sighs, no crying sounds, never theatrical or exaggerated'
    : 'as an energetic, gripping documentary narrator for a viral short video: fast pace, confident, dramatic emphasis on surprising facts, short pauses between paragraphs, never monotone';
  const notlu = /\[[^\]]+\]/.test(text);
  const prompt = notlu
    ? `Read the following Turkish text aloud in Turkish ${tarz}. Each paragraph starts with a delivery note in English inside square brackets (for example [whispering, secretive]). Do NOT read the notes aloud; perform that paragraph exactly in the emotion and volume the note describes (excited lines excited, whispered lines quietly whispered, sad lines softly and sadly). Only speak the Turkish words.\n\n${text}`
    : `Read the following Turkish text aloud in Turkish ${tarz}. Only read the Turkish text, nothing else.\n\n${text}`;
  let lastErr, inceYedek = null;
  for (const model of [...models, ...models]) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model.trim()}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(`${model}: ${res.status} ${json.error?.message ?? ''}`.slice(0, 300));
      const part = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      if (!part) throw new Error(`${model}: yanıtta ses yok`);
      let buf = Buffer.from(part.inlineData.data, 'base64');
      if (buf.toString('ascii', 0, 4) !== 'RIFF') buf = pcmToWav(buf, rateOf(part.inlineData.mimeType));
      buf = trimLeadingSilence(buf);
      // Gemini bazen istenen erkek sesi yerine farklı (ince/kadın) bir ses üretebiliyor: perdeyi ölç, öyleyse yeniden dene
      const perde = sesPerdesi(buf);
      const ust = Number(env('GEMINI_MAX_HZ', '175'));
      if (perde > ust && (sesDenemesi[outFile] = (sesDenemesi[outFile] || 0) + 1) <= 3) {
        console.log(`Ses beklenenden ince çıktı (${Math.round(perde)} Hz), yeniden üretiliyor...`);
        inceYedek = buf;
        continue;
      }
      fs.writeFileSync(outFile, buf);
      const sure = wavDuration(buf);
      // Anlatım fazla yavaşsa (saniyede 1,6 kelimeden az) bir kez yeniden dene, olmazsa hızlandır
      const epik = env('GEMINI_STYLE', 'belgesel') === 'epik';
      // Epik tarih anlatımı daha ağır ve tok kalsın (saniyede ~1,75 kelime)
      const sinir = epik ? kelime * 0.72 + 2 : kelime * 0.55 + 2; // duygusal: saniyede ~1,8 kelimeden yavaşsa
      if (kelime > 10 && sure > sinir) {
        console.log(`Anlatım fazla yavaş (${sure.toFixed(1)} sn / ${kelime} kelime)`);
        if (deneme === 0) {
          const yedek = outFile.replace(/\.wav$/, '-ilk.wav');
          fs.copyFileSync(outFile, yedek);
          const ikinci = await geminiNarration(text, outFile, 1).catch(() => Infinity);
          if (ikinci <= sure) { fs.unlinkSync(yedek); return ikinci; }
          fs.renameSync(yedek, outFile);
        }
        const hedef = epik ? kelime / 1.6 + 1 : kelime / 2.1 + 1;
        const oran = Math.min(epik ? 1.12 : 1.35, sure / hedef);
        const gecici = outFile.replace(/\.wav$/, '-hizli.wav');
        execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', outFile, '-filter:a', `atempo=${oran.toFixed(3)}`, gecici]);
        fs.renameSync(gecici, outFile);
        const yeni = wavDuration(fs.readFileSync(outFile));
        console.log(`Anlatım ${oran.toFixed(2)}x hızlandırıldı: ${yeni.toFixed(1)} sn`);
        return yeni;
      }
      // Fazla hızlıysa (saniyede ~2,6 kelimeden hızlı) hafifçe yavaşlat: ne koşturmaca ne ağırlık
      const altSinir = epik ? kelime * 0.5 : kelime * 0.38;
      if (kelime > 10 && sure < altSinir) {
        const oran = Math.max(0.88, sure / (kelime / 2.2));
        const gecici = outFile.replace(/\.wav$/, '-yavas.wav');
        execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', outFile, '-filter:a', `atempo=${oran.toFixed(3)}`, gecici]);
        fs.renameSync(gecici, outFile);
        const yeni = wavDuration(fs.readFileSync(outFile));
        console.log(`Anlatım fazla hızlıydı, ${oran.toFixed(2)}x yavaşlatıldı: ${yeni.toFixed(1)} sn`);
        return yeni;
      }
      return sure;
    } catch (e) {
      lastErr = e;
    }
  }
  if (inceYedek) {
    console.log('Uygun perdede ses alınamadı, son üretilen ses kullanılıyor');
    fs.writeFileSync(outFile, inceYedek);
    return wavDuration(inceYedek);
  }
  throw lastErr;
}

function rateOf(mime = '') {
  const m = mime.match(/rate=(\d+)/);
  return m ? Number(m[1]) : 24000;
}

/** Başlıksız 16 bit mono PCM'i WAV dosyasına çevirir. */
function pcmToWav(pcm, rate) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

/**
 * WAV'ın başındaki sessizliği keser (0,05 sn pay bırakır). Shorts'ta ilk yarım saniyelik sessizlik bile
 * kaydırma sebebi olabiliyor. 16 bit mono PCM bekler; başka biçimde dokunmadan döndürür.
 */
export function trimLeadingSilence(buf, threshold = 600) {
  try {
    if (buf.readUInt16LE(22) !== 1 || buf.readUInt16LE(34) !== 16) return buf;
    const rate = buf.readUInt32LE(24);
    let off = 12;
    while (off + 8 <= buf.length && buf.toString('ascii', off, off + 4) !== 'data') off += 8 + buf.readUInt32LE(off + 4);
    const start = off + 8;
    const len = Math.min(buf.readUInt32LE(off + 4), buf.length - start);
    let i = 0;
    while (i + 1 < len && Math.abs(buf.readInt16LE(start + i)) < threshold) i += 2;
    const keep = Math.max(0, i - Math.round(rate * 0.05) * 2);
    if (keep < rate * 0.1 * 2) return buf; // 0,1 sn'den kısaysa uğraşma
    const pcm = buf.subarray(start + keep, start + len);
    return pcmToWav(Buffer.from(pcm), rate);
  } catch {
    return buf;
  }
}
