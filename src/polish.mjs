import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ROOT, log } from './lib.mjs';
import { FPS } from './constants.mjs';

const run = promisify(execFile);
const PY = process.env.PYTHON_CMD || 'python3';

/**
 * Tek parça anlatım sesinden kelime zamanlarını çıkarır ve sahne sürelerini buna göre ayarlar.
 * Başarılı olursa her sahneye `frames` ve sahne başına göre `words` ([{w, start, end}] sn) yazar, true döner.
 * Olmazsa sahnelere dokunmaz, false döner (metin uzunluğuna göre tahmini zamanlama kullanılır).
 */
export async function hizala(dir, scenes, audioFile, audioSeconds) {
  const sahneFile = path.join(dir, 'sahneler.json');
  const cikti = path.join(dir, 'hiza.json');
  fs.writeFileSync(sahneFile, JSON.stringify(scenes.map((s) => s.narration)));
  try {
    const { stdout } = await run(PY, [path.join(ROOT, 'src', 'align.py'), path.join(dir, audioFile), sahneFile, cikti], { timeout: 6 * 60_000 });
    log(stdout.trim());
  } catch (e) {
    log(`Kelime hizalama yapılamadı, tahmini zamanlama kullanılıyor: ${String(e.stderr || e.message).slice(-200)}`);
    return false;
  }
  const { sahneler } = JSON.parse(fs.readFileSync(cikti, 'utf8'));
  if (!sahneler || sahneler.length !== scenes.length) return false;
  const toplam = Math.ceil((audioSeconds + 0.6) * FPS);
  let kullanilan = 0;
  scenes.forEach((s, i) => {
    const bas = i === 0 ? 0 : sahneler[i].start;
    const son = i === scenes.length - 1 ? null : sahneler[i + 1].start;
    s.frames = son === null ? Math.max(30, toplam - kullanilan) : Math.max(15, Math.round(son * FPS) - kullanilan);
    kullanilan += s.frames;
    s.words = sahneler[i].words.map((w) => ({ w: w.w, start: Math.max(0, w.start - bas), end: Math.max(0, w.end - bas) }));
  });
  return true;
}

/** Videonun süresine göre telifsiz fon müziği besteler. Olmazsa null (müziksiz devam). */
export async function muzik(dir, seconds, mod) {
  const file = 'muzik.wav';
  try {
    const { stdout } = await run(PY, [path.join(ROOT, 'src', 'music.py'), path.join(dir, file), String(seconds + 1), mod, String(Date.now() % 100000)], { timeout: 60_000 });
    log(stdout.trim());
    return file;
  } catch (e) {
    log(`Fon müziği üretilemedi, müziksiz devam: ${String(e.stderr || e.message).slice(-200)}`);
    return null;
  }
}
