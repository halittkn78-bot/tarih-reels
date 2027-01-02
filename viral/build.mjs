import fs from 'node:fs';
import path from 'node:path';
import { env, log, saveMeta } from '../src/lib.mjs';
import { synthesize, geminiNarration } from '../src/tts.mjs';
import { gorselleriKaydet, yuzSec, findImage, startImageBudget } from '../src/images.mjs';
import { renderVideo } from '../src/render.mjs';
import { hizala, muzik } from '../src/polish.mjs';
import { FPS } from '../src/constants.mjs';

/** Hazır senaryodan ses, görsel ve video üretir (tarih sistemindeki adımların aynısı). */
export async function buildFromScript(script, dir, meta) {
  // Önce Gemini ile tek parça, enerjik anlatım dene; olmazsa sahne sahne Piper
  let fullAudio = null;
  if (process.env.GEMINI_API_KEY) {
    try {
      // Anlatıcı kadınsa kadın sesi, erkekse erkek sesi (ses perdesi kontrolü de buna göre)
      const kadin = String(script.anlatici || '').toLowerCase().startsWith('kad');
      process.env.GEMINI_VOICE = kadin ? env('VIRAL_VOICE_KADIN', 'Achernar') : env('VIRAL_VOICE_ERKEK', 'Puck');
      process.env.GEMINI_MAX_HZ = kadin ? '1000' : '175';
      log(`Anlatıcı: ${kadin ? 'kadın' : 'erkek'} (${process.env.GEMINI_VOICE})`);
      // Her sahne kendi duygusuyla okunsun: [ton] notu Gemini'ye yön verir, seslendirilmez
      const metin = script.scenes.map((s) => (s.ton ? `[${String(s.ton).replace(/[\[\]]/g, '')}] ` : '') + s.narration).join('\n\n');
      const seconds = await geminiNarration(metin, path.join(dir, 'anlatim.wav'));
      fullAudio = { file: 'anlatim.wav', seconds };
      log(`Gemini seslendirmesi hazır (${seconds.toFixed(1)} sn)`);
    } catch (e) {
      log(`Gemini seslendirmesi olmadı, Piper kullanılıyor: ${e.message}`);
    }
  }

  const scenes = [];
  startImageBudget(12);
  const credits = [];
  const secilenler = [];
  for (const [i, s] of script.scenes.entries()) {
    // Viral videolarda tarihe özel "Bunu biliyor muydunuz?" etiketi çıkmasın (senaryo kendi etiketini verebilir)
    const scene = { label: '', ...s };
    if (!fullAudio) {
      const seconds = await synthesize(s.narration, path.join(dir, `scene-${i}.wav`));
      scene.audio = `scene-${i}.wav`;
      scene.frames = Math.ceil((seconds + 0.3) * FPS);
    }

    if (s.imageQuery) {
      const img = await findImage(s.imageQuery, path.join(dir, `image-${i}`), `${s.heading ? s.heading + ' — ' : ''}${s.narration}`, i === 0 ? { yuz: true, foto: true, yedekler: ['elderly woman face close up photograph', 'old man face close up photograph', 'sad woman portrait photograph', 'child face close up photograph', 'pensive man portrait photograph'] } : { foto: true }).catch((e) => {
        log(`Görsel hatası: ${e.message}`);
        return null;
      });
      if (img) {
        scene.image = path.basename(img.file);
        // Uzun sahnelerde (≈3,5 sn üstü) ikinci bir görsel: ekran 2-3 saniyede bir yenilensin
        const kelime = String(s.narration || '').split(/\s+/).filter(Boolean).length;
        if (i > 0 && kelime >= 8 && scene.type !== 'outro') {
          const img2 = await findImage(s.imageQuery2 || s.imageQuery, path.join(dir, `image-${i}b`), s.narration, { foto: true }).catch(() => null);
          if (img2) { scene.image2 = path.basename(img2.file); secilenler.push(img2.title); credits.push(img2.credit); }
        }
        scene.credit = img.credit;
        credits.push(img.credit);
        secilenler.push(img.title);
      } else {
        log(`"${s.imageQuery}" için uygun lisanslı görsel bulunamadı, görselsiz devam`);
      }
    }
    scenes.push(scene);
  }

  // Tek parça seste sahne sürelerini metin uzunluğuna göre paylaştır
  if (fullAudio) {
    const total = scenes.reduce((a, s) => a + s.narration.length, 0);
    const totalFrames = Math.ceil((fullAudio.seconds + 0.6) * FPS);
    let used = 0;
    scenes.forEach((s, i) => {
      s.frames = i === scenes.length - 1
        ? totalFrames - used
        : Math.max(30, Math.round((s.narration.length / total) * totalFrames));
      used += s.frames;
    });
  }

  // İlk kare için yüz bulunamadıysa: Wikimedia meşgul olabilir, bir kez daha dene; olmazsa bulunanlar arasından en iyi yüzü seç
  const ilkSahne = script.scenes[0];
  if (!scenes[0].image) {
    startImageBudget(3);
    const tekrar = await findImage(ilkSahne.imageQuery || 'elderly woman face close up photograph', path.join(dir, 'image-0b'), ilkSahne.narration,
      { yuz: true, foto: true, yedekler: ['elderly woman face close up photograph', 'old man face close up photograph', 'sad woman portrait photograph', 'child face close up photograph', 'pensive man portrait photograph'] }).catch(() => null);
    if (tekrar) {
      Object.assign(scenes[0], { image: path.basename(tekrar.file), credit: tekrar.credit });
      credits.push(tekrar.credit);
      secilenler.push(tekrar.title);
    } else {
      const secilen = await yuzSec(dir, [...new Set(scenes.filter((s) => s.image).map((s) => s.image))], ilkSahne.narration);
      if (secilen) {
        const kaynak = scenes.find((s) => s.image === secilen);
        Object.assign(scenes[0], { image: secilen, credit: kaynak.credit });
        log('İlk kare için videodaki görsellerden yakın plan yüz seçildi');
      } else log('UYARI: İlk kare için yüz bulunamadı');
    }
  }

  gorselleriKaydet(secilenler);

  // Görseli bulunamayan sahnelere, videoda bulunan diğer görselleri sırayla ver
  const found = scenes.filter((s) => s.image);
  if (!found.length) throw new Error('Bu konu için hiç görsel bulunamadı; video boş görüneceği için gönderilmedi.');
  scenes.forEach((s, i) => {
    if (!s.image) {
      const pick = found[i % found.length];
      Object.assign(s, { image: pick.image, credit: pick.credit });
    }
  });

  // Kelime kelime senkron altyazı ve sahne geçişleri (konuşma tanıma ile)
  if (fullAudio) await hizala(dir, scenes, fullAudio.file, fullAudio.seconds);
  // Telifsiz fon müziği
  const music = process.env.FON_MUZIGI === '0' ? null : await muzik(dir, scenes.reduce((a, s) => a + s.frames, 0) / FPS, 'duygusal');
  const handle = (process.env.VIRAL_INSTAGRAM_HANDLE || '').replace(/^@/, '');
  // Dizi bölümü: ilk karede dizi adı ve bölüm rozeti
  const dz = String(script.title || '').match(/^(.+?)\s*\|\s*Bölüm\s*(\d+)/i);
  if (script.dizi?.ad && scenes[0]) scenes[0].dizi = { ad: script.dizi.ad, bolum: script.dizi.bolum, kucuk: true };
  else if (dz && scenes[0]) scenes[0].dizi = { ad: dz[1].trim(), bolum: Number(dz[2]) };
  // Son sahnede 'Sıradaki hikâye' duyurusu
  const son = scenes[scenes.length - 1];
  if (son && script.secenekA && script.secenekB) { son.secenekA = script.secenekA; son.secenekB = script.secenekB; }
  if (son && son.type === 'outro' && script.sonraki) son.siradaki = String(script.sonraki).replace(/\s*#\S+/g, '').trim();
  const props = { title: script.title, coverTitle: script.coverTitle, scenes, handle, audio: fullAudio?.file, music, brand: process.env.VIRAL_BRAND || '' };
  fs.writeFileSync(path.join(dir, 'props.json'), JSON.stringify(props, null, 2));
  log('Video oluşturuluyor...');
  await renderVideo(dir, props);

  const creditText = credits.length ? `\n\nGörseller: ${[...new Set(credits)].join(' | ')}` : '';
  Object.assign(meta, {
    status: 'pending',
    title: script.title,
    caption: `${script.caption}${handle ? `\n\nDaha fazlası için @${handle} takip et` : ''}${creditText}`,
    sources: script.sources ?? [],
    narration: scenes.map((s) => s.narration).join(' '),
    seconds: Math.round(scenes.reduce((a, s) => a + s.frames, 0) / FPS),
  });
  saveMeta(meta);
  return meta;
}
