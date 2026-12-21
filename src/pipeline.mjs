import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OUTPUT_DIR, log, saveMeta, slugify } from './lib.mjs';
import { pickTopic, writeScript, factCheck, rememberTopic } from './writer.mjs';
import { synthesize } from './tts.mjs';
import { findImage, startImageBudget } from './images.mjs';
import { renderVideo } from './render.mjs';
import { FPS } from './constants.mjs';

/** Baştan sona bir video üretir ve onay kuyruğuna ekler. */
export async function produceOne() {
  const idea = await pickTopic();
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const id = `${stamp}-${slugify(idea.title)}`;
  const dir = path.join(OUTPUT_DIR, id);
  fs.mkdirSync(dir, { recursive: true });

  const meta = { id, token: crypto.randomBytes(12).toString('hex'), status: 'producing', createdAt: new Date().toISOString(), idea };
  saveMeta(meta);
  log(`Konu: ${idea.title}`);

  try {
    const draft = await writeScript(idea);
    log('Senaryo yazıldı, doğrulanıyor...');
    const checked = await factCheck(draft);
    const script = checked.script ?? draft;
    meta.factCheck = { confidence: checked.confidence, notes: checked.notes ?? [] };
    rememberTopic(script.title || idea.title);

    const scenes = [];
    startImageBudget(8);
    const credits = [];
    for (const [i, s] of script.scenes.entries()) {
      const scene = { ...s };
      const seconds = await synthesize(s.narration, path.join(dir, `scene-${i}.wav`));
      scene.audio = `scene-${i}.wav`;
      scene.frames = Math.ceil((seconds + 0.3) * FPS);

      if (s.imageQuery) {
        const img = await findImage(s.imageQuery, path.join(dir, `image-${i}`)).catch((e) => {
          log(`Görsel hatası: ${e.message}`);
          return null;
        });
        if (img) {
          scene.image = path.basename(img.file);
          scene.credit = img.credit;
          credits.push(img.credit);
        } else {
          log(`"${s.imageQuery}" için uygun lisanslı görsel bulunamadı, görselsiz devam`);
        }
      }
      scenes.push(scene);
    }

    // Görseli bulunamayan sahnelere, videoda bulunan diğer görselleri sırayla ver
    const found = scenes.filter((s) => s.image);
    if (!found.length) throw new Error('Bu konu için hiç görsel bulunamadı; video boş görüneceği için gönderilmedi.');
    scenes.forEach((s, i) => {
      if (!s.image) {
        const pick = found[i % found.length];
        Object.assign(s, { image: pick.image, credit: pick.credit });
      }
    });

    const handle = (process.env.INSTAGRAM_HANDLE || '').replace(/^@/, '');
    const props = { title: script.title, coverTitle: script.coverTitle, scenes, handle };
    fs.writeFileSync(path.join(dir, 'props.json'), JSON.stringify(props, null, 2));
    log('Video oluşturuluyor...');
    await renderVideo(dir, props);

    const creditText = credits.length ? `\n\nGörseller: ${[...new Set(credits)].join(' | ')}` : '';
    Object.assign(meta, {
      status: 'pending',
      title: script.title,
      caption: `${script.caption}${handle ? `\n\nDaha fazlası için @${handle} takip et 📜` : ''}${creditText}`,
      sources: script.sources ?? [],
      narration: scenes.map((s) => s.narration).join(' '),
      seconds: Math.round(scenes.reduce((a, s) => a + s.frames, 0) / FPS),
    });
    saveMeta(meta);
    log(`Hazır, onay bekliyor: ${id}`);
    return meta;
  } catch (e) {
    Object.assign(meta, { status: 'failed', error: String(e?.stack || e) });
    saveMeta(meta);
    throw e;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  produceOne().catch((e) => { console.error(e); process.exit(1); });
}
