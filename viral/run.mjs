import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { OUTPUT_DIR, ROOT, log, readJson, writeJson, saveMeta, slugify } from '../src/lib.mjs';
import { sendJob, sendError } from '../src/mailer.mjs';
import { analyzeReference } from './analyze.mjs';
import { writeViralScript, factCheckViral } from './writer.mjs';
import { buildFromScript } from './build.mjs';
import { diziTalimati, diziIlerlet } from './dizi.mjs';

/*
 * Viral Üretici: referanslar/ klasöründeki videoların tarzında, aynı konu alanında özgün video üretir.
 * Panelde aşamalar canlı görünsün diye iş adımlara bölündü; her adım ayrı çalıştırılır:
 *   node viral/run.mjs analiz | senaryo | uret | gonder
 * Adımlar arası durum output/viral-state.json dosyasında tutulur.
 */
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REF_DIR = path.join(HERE, 'referanslar');
const DATA = path.join(HERE, 'data');
const ANALIZ_DIR = path.join(DATA, 'analizler');
const USAGE_FILE = path.join(DATA, 'kullanim.json');
const TITLES_FILE = path.join(DATA, 'basliklar.json');
const STATE_FILE = path.join(OUTPUT_DIR, 'viral-state.json');
const PANEL_OUT = path.join(OUTPUT_DIR, 'viral-panel');
const SENDER = 'Viral Üretici';
const VIDEO_EXT = /\.(mp4|mov|webm|m4v|3gp)$/i;

fs.mkdirSync(ANALIZ_DIR, { recursive: true });
const state = () => readJson(STATE_FILE, {});
const save = (s) => writeJson(STATE_FILE, s);
const esc = (s = '') => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

/** Panelden parça parça yüklenen büyük videoları (<ad>.parcalar/001, 002…) tek dosyada birleştirir. */
function parcalariBirlestir() {
  if (!fs.existsSync(REF_DIR)) return;
  for (const d of fs.readdirSync(REF_DIR).filter((n) => n.endsWith('.parcalar'))) {
    const hedef = path.join(REF_DIR, d.replace(/\.parcalar$/, ''));
    if (fs.existsSync(hedef)) continue;
    const parcalar = fs.readdirSync(path.join(REF_DIR, d)).sort().map((p) => fs.readFileSync(path.join(REF_DIR, d, p)));
    fs.writeFileSync(hedef, Buffer.concat(parcalar));
    log(`Parçalı video birleştirildi: ${path.basename(hedef)} (${parcalar.length} parça)`);
  }
}

/** İstenen referans (panelden "bununla üret") ya da en az kullanılmış olan. */
function pickReference() {
  parcalariBirlestir();
  const files = fs.existsSync(REF_DIR) ? fs.readdirSync(REF_DIR).filter((f) => VIDEO_EXT.test(f)) : [];
  if (!files.length) return null;
  const wanted = process.env.VIRAL_REFERANS;
  if (wanted && files.includes(wanted)) return wanted;
  const usage = readJson(USAGE_FILE, {});
  return files.map((f) => ({ f, n: usage[f] ?? 0 })).sort((a, b) => a.n - b.n || a.f.localeCompare(b.f))[0].f;
}

function styleHtml(file, a, fresh) {
  const row = (k, v) => (v ? `<li><b>${k}:</b> ${esc(Array.isArray(v) ? v.join(', ') : v)}</li>` : '');
  return `<p>Referans: <b>${esc(file)}</b>${fresh ? ' (ilk kez analiz edildi)' : ''}</p><ul>
    ${row('Konu', a.konu)}${row('Niş', a.nis)}${row('Kanca', a.kanca)}${row('Kanca tekniği', a.kanca_teknigi)}
    ${row('Neden viral', a.neden_viral)}${row('Tempo', a.tempo)}${row('Ton', a.anlatim_tonu)}
    ${row('Bu nişte başka konu fikirleri', a.konu_onerileri)}</ul>`;
}

const stages = {
  async analiz() {
    const ref = pickReference();
    if (!ref) {
      save({ skip: true });
      await sendError('Referans video yok. Panelden en az bir referans video yükleyin; bir sonraki çalıştırmada o videonun tarzında video üretilecek.', SENDER);
      log('Referans video yok.');
      return;
    }
    log(`Referans: ${ref}`);
    const cache = path.join(ANALIZ_DIR, `${slugify(ref) || 'video'}.json`);
    let analysis = readJson(cache, null);
    const fresh = !analysis;
    if (!analysis) {
      try {
        analysis = await analyzeReference(path.join(REF_DIR, ref), OUTPUT_DIR);
        writeJson(cache, analysis);
      } catch (e) {
        // Gemini yoğunsa üretim durmasın: daha önce analiz edilmiş bir referansla devam et, yenisi sonra denenir
        const hazir = fs.readdirSync(ANALIZ_DIR).filter((f) => f.endsWith('.json'));
        if (!hazir.length) throw e;
        const sec = hazir[Math.floor(Math.random() * hazir.length)];
        analysis = readJson(path.join(ANALIZ_DIR, sec), null);
        const eski = fs.readdirSync(REF_DIR).find((f) => `${slugify(f)}.json` === sec) ?? ref;
        log(`Yeni referans şu an analiz edilemedi (${e.message.slice(0, 80)}); önceki referansla devam: ${eski}`);
        save({ ref: eski, analysis, fresh: false });
        return;
      }
    }
    save({ ref, analysis, fresh });
  },

  async senaryo() {
    const s = state();
    if (s.skip) return;
    const SIRADAKI = path.join(ROOT, 'viral', 'data', 'siradaki.json');
    const dizi = await diziTalimati(readJson(TITLES_FILE, []));
    if (dizi.d) log(`Dizi bölümü: ${dizi.d.plan.ad} ${dizi.n}/${dizi.toplam}`);
    const duyurulan = dizi.d ? '' : readJson(SIRADAKI, {}).baslik || '';
    const draft = await writeViralScript(s.analysis, readJson(TITLES_FILE, []), duyurulan, dizi.blok);
    log(`Senaryo: ${draft.title}`);
    const checked = await factCheckViral(draft);
    const script = checked.script ?? draft;
    if (!script.sonraki && draft.sonraki) script.sonraki = draft.sonraki;
    // Bir sonraki videonun konusu şimdiden belli: bu videonun sonunda duyurulur, sonraki üretim onu yazar
    // Sıradaki hikâye sesli de duyurulsun: son sahnenin sonuna kısa tanıtım cümlesi
    if (!script.sonrakiTanitim && draft.sonrakiTanitim) script.sonrakiTanitim = draft.sonrakiTanitim;
    const sonSahne = script.scenes?.[script.scenes.length - 1];
    if (sonSahne && script.secenekA && script.secenekB) {
      // Etkileşimli dizi: izleyiciye seçim sorulur (yorum toplar)
      sonSahne.narration = `${String(sonSahne.narration).trim()} Sence ne yapmalıyım? A: ${script.secenekA}. B: ${script.secenekB}. Yorumlara yaz, hikâyenin devamını sen belirle.`;
      if (sonSahne.ton) sonSahne.ton = `${sonSahne.ton}, then warm, curious and inviting for the question`;
    } else if (sonSahne && script.sonraki) {
      const tanitim = String(script.sonrakiTanitim || `Sıradaki hikâyede: ${String(script.sonraki).replace(/\s*#\S+/g, '').trim()} Takipte kal.`).trim();
      sonSahne.narration = `${String(sonSahne.narration).trim()} ${tanitim}`;
      if (sonSahne.ton) sonSahne.ton = `${sonSahne.ton}, then warm and inviting for the last sentence`;
    }
    if (dizi.d) script.dizi = { ad: dizi.d.plan.ad, bolum: dizi.n };
    diziIlerlet(dizi, script);
    if (script.sonraki) writeJson(SIRADAKI, { baslik: String(script.sonraki).replace(/\s*#\S+/g, '').trim(), duyuran: script.title, tarih: new Date().toISOString() });
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
    const id = `viral-${stamp}-${slugify(script.title || 'video')}`;
    fs.mkdirSync(path.join(OUTPUT_DIR, id), { recursive: true });
    const meta = {
      id, token: crypto.randomBytes(12).toString('hex'), status: 'producing', createdAt: new Date().toISOString(),
      reference: s.ref, factCheck: { confidence: checked.confidence, notes: checked.notes ?? [] },
      sender: SENDER, subjectPrefix: '🚀 Viral video', styleNote: styleHtml(s.ref, s.analysis, s.fresh),
    };
    saveMeta(meta);
    save({ ...s, script, meta });
  },

  async uret() {
    const s = state();
    if (s.skip) return;
    const meta = await buildFromScript(s.script, path.join(OUTPUT_DIR, s.meta.id), s.meta);
    save({ ...s, meta });
  },

  async gonder() {
    const s = state();
    if (s.skip) return;
    // Kurgu hikâyeyse açıklamalara not ekle; yanlış tanıtan etiketleri temizle
    const temizle = (t = '') => t.replace(/\s*#(animasyon\w*|gercekhikaye|gerçekhikaye)\b/gi, '');
    const kurguNotu = s.script.kurgu ? '\n\nBu video kurgusal bir hikâyedir.' : '';
    s.meta.caption = temizle(s.meta.caption).replace(/(\n\nDaha fazlası için|\n\nGörseller:)/, `${kurguNotu}$1`);
    if (s.script.kurgu && !s.meta.caption.includes('kurgusal')) s.meta.caption += kurguNotu;
    if (s.script.youtubeDescription) s.script.youtubeDescription = temizle(s.script.youtubeDescription) + (/kurgu/i.test(s.script.youtubeDescription) ? '' : kurguNotu)
      + (s.meta.caption.includes('Görseller:') ? `\n\n${s.meta.caption.slice(s.meta.caption.indexOf('Görseller:'))}` : '');
    const dir = path.join(OUTPUT_DIR, s.meta.id);
    // Panel için: video, kapak ve özet bilgiler (iş akışı bunları "ciktilar" dalına kaydeder)
    const out = path.join(PANEL_OUT, s.meta.id);
    fs.mkdirSync(out, { recursive: true });
    fs.copyFileSync(path.join(dir, 'video.mp4'), path.join(out, 'video.mp4'));
    if (fs.existsSync(path.join(dir, 'kapak.jpg'))) fs.copyFileSync(path.join(dir, 'kapak.jpg'), path.join(out, 'kapak.jpg'));
    const m = s.meta;
    writeJson(path.join(out, 'bilgi.json'), {
      id: m.id, title: m.title, coverTitle: s.script.coverTitle, createdAt: m.createdAt, seconds: m.seconds,
      caption: m.caption, sabitYorum: s.script.sabitYorum, youtubeTitle: s.script.youtubeTitle, youtubeDescription: s.script.youtubeDescription, reference: m.reference, confidence: m.factCheck?.confidence, notes: m.factCheck?.notes ?? [],
      sources: m.sources ?? [], analysis: { konu: s.analysis.konu, nis: s.analysis.nis, kanca_teknigi: s.analysis.kanca_teknigi, neden_viral: s.analysis.neden_viral },
    });

    if (s.script.youtubeTitle) m.styleNote = `<h3>▶️ YouTube Shorts</h3>${s.script.sabitYorum ? `<p><b>📌 Sabitlenecek yorum:</b> ${esc(s.script.sabitYorum)}</p>` : ''}<p><b>Başlık:</b> ${esc(s.script.youtubeTitle)}</p><pre style="white-space:pre-wrap;font-family:inherit;background:#f4f1ea;padding:12px;border-radius:8px">${esc(s.script.youtubeDescription || '')}</pre>${m.styleNote || ''}`;
    await sendJob(m, path.join(dir, 'video.mp4')).catch((e) => log(`E-posta gönderilemedi (video panelde): ${e.message}`));

    const titles = readJson(TITLES_FILE, []);
    titles.push(m.title);
    writeJson(TITLES_FILE, titles);
    const usage = readJson(USAGE_FILE, {});
    usage[s.ref] = (usage[s.ref] ?? 0) + 1;
    writeJson(USAGE_FILE, usage);
    log('Tamamlandı.');
  },
};

const name = process.argv[2];
try {
  if (!stages[name]) throw new Error(`Bilinmeyen adım: ${name}`);
  await stages[name]();
} catch (e) {
  console.error(e);
  await sendError(`Viral video üretilemedi (${name} adımı).\n\n${String(e?.message || e).slice(0, 1500)}\n\nPaneldeki ya da GitHub Actions'taki kayda bakabilirsiniz.`, SENDER)
    .catch((err) => console.error('E-posta da gönderilemedi:', err.message));
  process.exit(1);
}
