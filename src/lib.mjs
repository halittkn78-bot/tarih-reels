import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const OUTPUT_DIR = path.join(ROOT, 'output');
export const DATA_DIR = path.join(ROOT, 'data');
fs.mkdirSync(OUTPUT_DIR, { recursive: true });
fs.mkdirSync(DATA_DIR, { recursive: true });

export function env(name, fallback) {
  const v = process.env[name];
  if (v === undefined || v === '') {
    if (fallback !== undefined) return fallback;
    throw new Error(`.env dosyasında ${name} eksik`);
  }
  return v;
}

/**
 * Claude Code komut satırını (claude -p) çalıştırır. Pro aboneliğinizle giriş yapılmış
 * Claude Code kullanılır; ayrı API ücreti yoktur, kullanım Pro limitlerinizden düşer.
 */
function runClaude(model, text) {
  return new Promise((resolve, reject) => {
    const childEnv = { ...process.env };
    // API anahtarı varsa Claude Code aboneliği değil API'yi (ücretli) kullanır; bu yüzden kaldırıyoruz
    delete childEnv.ANTHROPIC_API_KEY;
    delete childEnv.ANTHROPIC_AUTH_TOKEN;
    const child = spawn(env('CLAUDE_CMD', 'claude'), ['-p', '--model', model, '--output-format', 'text'], {
      env: childEnv, shell: process.platform === 'win32',
    });
    let out = '';
    let err = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error('Claude 10 dakikada yanıt vermedi')); }, 600_000);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => { clearTimeout(timer); reject(new Error(`Claude Code çalıştırılamadı (kurulu mu?): ${e.message}`)); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) return reject(new Error(`Claude Code hata verdi (${code}): ${(err || out).slice(0, 500)}`));
      if (/usage limit|limit reached|rate limit/i.test(out) && !out.includes('{')) {
        return reject(new Error(`Pro kullanım limiti doldu: ${out.slice(0, 200)}`));
      }
      resolve(out);
    });
    child.stdin.end(text);
  });
}

/** Claude'a sorar, yanıttaki ilk JSON nesnesini döndürür. */
export async function askJson({ model, system, prompt }) {
  const text = `${system}\n\n---\n\n${prompt}\n\nYalnızca JSON yaz. Hiçbir araç kullanma, dosya oluşturma.`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const out = await runClaude(model, text);
    try {
      return extractJson(out);
    } catch (e) {
      log(`JSON okunamadı (deneme ${attempt}): ${e.message}`);
      if (attempt === 3) throw e;
    }
  }
}

export function extractJson(text) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('Yanıtta JSON yok');
  return JSON.parse(body.slice(start, end + 1));
}

export function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
export function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

export function log(...args) {
  console.log(new Date().toISOString().replace('T', ' ').slice(0, 19), ...args);
}

export function slugify(s) {
  const map = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'c', Ğ: 'g', İ: 'i', Ö: 'o', Ş: 's', Ü: 'u' };
  return s.replace(/[çğıöşüÇĞİÖŞÜ]/g, (c) => map[c]).toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
}

/** Tüm video kayıtlarını (output/<id>/meta.json) listeler, en yeni önce. */
export function listJobs() {
  return fs.readdirSync(OUTPUT_DIR)
    .map((id) => readJson(path.join(OUTPUT_DIR, id, 'meta.json'), null))
    .filter(Boolean)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
export function saveMeta(meta) {
  writeJson(path.join(OUTPUT_DIR, meta.id, 'meta.json'), meta);
}
