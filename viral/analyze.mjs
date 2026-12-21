import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { env, extractJson, log } from '../src/lib.mjs';

// Gemini'ye satır içi gönderilebilecek en büyük video (istek sınırı ~20 MB, base64 payı bırakıldı)
const MAX_INLINE = 14 * 1024 * 1024;

const MIME = { '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.m4v': 'video/mp4', '.3gp': 'video/3gpp' };

/** Büyük videoyu analiz için küçültür (720p'ye, düşük bit hızına). */
function shrink(file, tmpDir) {
  if (fs.statSync(file).size <= MAX_INLINE) return file;
  const out = path.join(tmpDir, 'analiz-kucuk.mp4');
  log('Referans video büyük, analiz için küçültülüyor...');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', file, '-t', '180',
    '-vf', 'scale=-2:720', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '32',
    '-c:a', 'aac', '-b:a', '64k', out]);
  return out;
}

const PROMPT = `Bu kısa dikey videoyu (Reels/TikTok/Shorts) bir sosyal medya içerik stratejisti gibi incele.
Amacımız bu videoyu KOPYALAMAK DEĞİL; neden ilgi çektiğini anlayıp aynı konu alanında, aynı teknikleri kullanan ÖZGÜN videolar üretmek.

Yalnızca şu JSON'u döndür (tüm değerler Türkçe):
{
  "konu": "videonun ana konusu, tek cümle",
  "nis": "konu alanı / niş, birkaç kelime (örn. 'uzay bilimi', 'futbol tarihi', 'psikoloji bilgileri')",
  "dil": "videonun dili",
  "kanca": "ilk 3 saniyede ne söyleniyor/gösteriliyor ve neden izleyiciyi tutuyor",
  "kanca_teknigi": "kullanılan kanca türü (şaşırtıcı iddia, soru, yanlış bilineni düzeltme, geri sayım, gizem vb.)",
  "yapi": "videonun bölüm bölüm akışı, kısa maddeler halinde tek metin",
  "tempo": "anlatım hızı, kesme sıklığı, video süresi",
  "anlatim_tonu": "ses tonu ve üslup",
  "gorsel_stil": "ekrandaki yazılar, renkler, görsel türleri",
  "neden_viral": "bu videonun paylaşılma/izlenme sebebi, 2-3 cümle",
  "kapanis": "video nasıl bitiyor, hangi çağrı yapılıyor",
  "aciklama_stili": "açıklama/caption tarzı tahmini",
  "konu_onerileri": ["aynı nişte, bu videodan FARKLI, özgün 5 video konusu"]
}`;

/** Referans videoyu Gemini ile izleyip tarzını çıkarır. */
export async function analyzeReference(file, tmpDir) {
  const ext = path.extname(file).toLowerCase();
  const small = shrink(file, tmpDir);
  const mime = small === file ? (MIME[ext] ?? 'video/mp4') : 'video/mp4';
  const data = fs.readFileSync(small).toString('base64');
  const models = env('GEMINI_VISION_MODELS', 'gemini-3.8-flash,gemini-flash-latest,gemini-3.5-flash-lite').split(',');

  let lastErr;
  const tries = models.flatMap((m) => [m, m, m]); // her model 3 kez (yoğunluk hatası geçici olabiliyor)
  for (const [i, model] of tries.entries()) {
    if (i > 0 && tries[i - 1] === model) await new Promise((r) => setTimeout(r, 15000));
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model.trim()}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env('GEMINI_API_KEY') },
        body: JSON.stringify({
          contents: [{ parts: [{ inline_data: { mime_type: mime, data } }, { text: PROMPT }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.4 },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(`${model}: ${res.status} ${json.error?.message ?? ''}`.slice(0, 300));
      const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
      const result = extractJson(text);
      log(`Referans analiz edildi (${model}): ${result.konu}`);
      return result;
    } catch (e) {
      log(`Analiz denemesi olmadı: ${e.message}`);
      lastErr = e;
      // Yoğunluk dışındaki hatalarda (model yok vb.) aynı modeli tekrar deneme
      if (!/\b(503|429|500)\b/.test(e.message)) while (tries[i + 1] === model) tries.splice(i + 1, 1);
    }
  }
  throw lastErr;
}
