import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { OUTPUT_DIR, log, readJson, writeJson, saveMeta, slugify } from '../src/lib.mjs';
import { sendJob, sendError } from '../src/mailer.mjs';
import { analyzeReference } from './analyze.mjs';
import { writeViralScript, factCheckViral } from './writer.mjs';
import { buildFromScript } from './build.mjs';

// Viral Üretici: referanslar/ klasörüne yüklediğiniz videoların tarzında, aynı konu alanında özgün video üretir.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REF_DIR = path.join(HERE, 'referanslar');
const DATA = path.join(HERE, 'data');
const ANALIZ_DIR = path.join(DATA, 'analizler');
const USAGE_FILE = path.join(DATA, 'kullanim.json');
const TITLES_FILE = path.join(DATA, 'basliklar.json');
const SENDER = 'Viral Üretici';
const VIDEO_EXT = /\.(mp4|mov|webm|m4v|3gp)$/i;

fs.mkdirSync(ANALIZ_DIR, { recursive: true });

/** En az kullanılmış referansı seçer (eşitse en son yükleneni). */
function pickReference() {
  const files = fs.existsSync(REF_DIR) ? fs.readdirSync(REF_DIR).filter((f) => VIDEO_EXT.test(f)) : [];
  if (!files.length) return null;
  const usage = readJson(USAGE_FILE, {});
  return files
    .map((f) => ({ f, n: usage[f] ?? 0, t: fs.statSync(path.join(REF_DIR, f)).mtimeMs }))
    .sort((a, b) => a.n - b.n || b.t - a.t)[0].f;
}

async function getAnalysis(file) {
  const cache = path.join(ANALIZ_DIR, `${slugify(file) || 'video'}.json`);
  const cached = readJson(cache, null);
  if (cached) return { analysis: cached, fresh: false };
  const analysis = await analyzeReference(path.join(REF_DIR, file), OUTPUT_DIR);
  writeJson(cache, analysis);
  return { analysis, fresh: true };
}

const esc = (s = '') => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

function styleHtml(file, a, fresh) {
  const row = (k, v) => (v ? `<li><b>${k}:</b> ${esc(Array.isArray(v) ? v.join(', ') : v)}</li>` : '');
  return `<p>Referans: <b>${esc(file)}</b>${fresh ? ' (ilk kez analiz edildi)' : ''}</p><ul>
    ${row('Konu', a.konu)}${row('Niş', a.nis)}${row('Kanca', a.kanca)}${row('Kanca tekniği', a.kanca_teknigi)}
    ${row('Neden viral', a.neden_viral)}${row('Tempo', a.tempo)}${row('Ton', a.anlatim_tonu)}
    ${row('Bu nişte başka konu fikirleri', a.konu_onerileri)}</ul>`;
}

async function main() {
  const ref = pickReference();
  if (!ref) {
    await sendError('Referans video yok. GitHub deponuzda viral/referanslar klasörüne en az bir video yükleyin (Add file → Upload files). Bir sonraki çalıştırmada o videonun tarzında video üretilecek.', SENDER);
    log('Referans video yok, çıkılıyor.');
    return;
  }
  log(`Referans: ${ref}`);
  const { analysis, fresh } = await getAnalysis(ref);

  const titles = readJson(TITLES_FILE, []);
  const draft = await writeViralScript(analysis, titles);
  log(`Senaryo: ${draft.title}`);
  const checked = await factCheckViral(draft);
  const script = checked.script ?? draft;

  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const id = `viral-${stamp}-${slugify(script.title || 'video')}`;
  const dir = path.join(OUTPUT_DIR, id);
  fs.mkdirSync(dir, { recursive: true });
  const meta = {
    id, token: crypto.randomBytes(12).toString('hex'), status: 'producing', createdAt: new Date().toISOString(),
    reference: ref, factCheck: { confidence: checked.confidence, notes: checked.notes ?? [] },
    sender: SENDER, subjectPrefix: '🚀 Viral video', styleNote: styleHtml(ref, analysis, fresh),
  };
  saveMeta(meta);

  await buildFromScript(script, dir, meta);
  await sendJob(meta, path.join(dir, 'video.mp4'));

  titles.push(script.title);
  writeJson(TITLES_FILE, titles);
  const usage = readJson(USAGE_FILE, {});
  usage[ref] = (usage[ref] ?? 0) + 1;
  writeJson(USAGE_FILE, usage);
  log('E-posta gönderildi.');
}

try {
  await main();
} catch (e) {
  console.error(e);
  const msg = String(e?.message || e);
  await sendError(`Viral video üretilemedi.\n\n${msg.slice(0, 1500)}\n\nGitHub'daki "Actions" sekmesinde ayrıntılı kaydı görebilirsiniz.`, SENDER)
    .catch((err) => console.error('E-posta da gönderilemedi:', err.message));
  process.exit(1);
}
