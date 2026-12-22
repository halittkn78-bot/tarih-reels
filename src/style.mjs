import fs from 'node:fs';
import path from 'node:path';
import { ROOT, DATA_DIR, OUTPUT_DIR, log, readJson, writeJson, slugify } from './lib.mjs';
import { analyzeReference } from '../viral/analyze.mjs';

// Tarih videoları için tarz referansları: tarih-referans/ klasöründeki videoların anlatım tarzı (içeriği değil) örnek alınır.
const REF_DIR = path.join(ROOT, 'tarih-referans');
const CACHE = path.join(DATA_DIR, 'tarih-analizler');

/** Rastgele bir referansın tarz analizini döndürür (önbellekli). Referans yoksa ya da analiz olmazsa null. */
export async function pickStyle() {
  if (!process.env.GEMINI_API_KEY || !fs.existsSync(REF_DIR)) return null;
  const files = fs.readdirSync(REF_DIR).filter((f) => /\.(mp4|mov|webm|m4v)$/i.test(f));
  if (!files.length) return null;
  const file = files[Math.floor(Math.random() * files.length)];
  fs.mkdirSync(CACHE, { recursive: true });
  const cache = path.join(CACHE, `${slugify(file)}.json`);
  let a = readJson(cache, null);
  if (!a) {
    try {
      a = await analyzeReference(path.join(REF_DIR, file), OUTPUT_DIR);
      writeJson(cache, a);
    } catch (e) {
      log(`Tarz referansı analiz edilemedi, tarzsız devam: ${e.message}`);
      return null;
    }
  }
  log(`Tarz referansı: ${file}`);
  return { file, kanca_teknigi: a.kanca_teknigi, tempo: a.tempo, anlatim_tonu: a.anlatim_tonu, gorsel_stil: a.gorsel_stil, neden_viral: a.neden_viral, kapanis: a.kapanis };
}
