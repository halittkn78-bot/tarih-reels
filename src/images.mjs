import fs from 'node:fs';
import path from 'node:path';
import { log, ROOT } from './lib.mjs';

// Wikimedia, iletişim adresi içermeyen tarayıcı kimliklerini engelliyor
const UA = 'TarihReelsBot/1.0 (https://github.com/halittkn78-bot/tarih-reels; kisisel egitim projesi)';
// Ticari kullanıma ve değiştirmeye izin veren lisanslar
const OK_LICENSE = /^(public domain|pd|cc0|cc by(-sa)? [0-9.]+|cc by(-sa)?)/i;

function strip(html = '') {
  return html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Wikimedia Commons'ta görsel arar, uygun lisanslı ilk dikey/yeterince büyük görseli indirir.
 * Döndürür: { file, credit } ya da bulunamazsa null
 */
// Bir videonun tüm görsel aramaları için toplam süre sınırı (Wikimedia meşgulken saatlerce beklemesin)
let deadline = Infinity;
export function startImageBudget(minutes) { deadline = Date.now() + minutes * 60_000; }

async function search(query) {
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  Object.entries({
    action: 'query', format: 'json', generator: 'search', gsrnamespace: '6',
    gsrsearch: `${query} filetype:bitmap`, gsrlimit: '15',
    prop: 'imageinfo', iiprop: 'url|size|extmetadata|mime', iiurlwidth: '1280', maxlag: '5',
  }).forEach(([k, v]) => url.searchParams.set(k, v));
  for (let attempt = 1; attempt <= 5; attempt++) {
    if (Date.now() > deadline) return [];
    const res = await fetch(url, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA } });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* HTML hata sayfası */ }
    if (res.ok && json && !json.error) {
      return Object.values(json.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    }
    log(`Wikimedia yanıtı (${res.status}, deneme ${attempt}): ${(json?.error?.info ?? text).slice(0, 150)}`);
    await new Promise((r) => setTimeout(r, 3000 * attempt)); // meşgulse giderek daha uzun bekle
  }
  return [];
}

/**
 * Wikimedia Commons'ta görsel arar, uygun lisanslı ilk yeterince büyük görseli indirir.
 * Bulamazsa sorguyu kısaltarak tekrar dener.
 * Döndürür: { file, credit } ya da bulunamazsa null
 */
export async function findImage(query, outBase, context = '', { yuz = false, yedekler = [], foto = false } = {}) {
  const words = query.split(/\s+/);
  const tries = [...new Set([query, words.slice(0, 3).join(' '), words.slice(0, 2).join(' '), ...yedekler])];
  for (const q of tries) {
    if (Date.now() > deadline + (yuz ? 120_000 : 0)) { log(`Görsel süresi doldu, "${query}" atlandı`); return null; }
    const r = await tryQuery(q, outBase, context, yuz, foto);
    if (r) return r;
    await new Promise((res) => setTimeout(res, 800));
  }
  return null;
}

// Son videolarda kullanılan görseller tekrar seçilmesin (viral/data/kullanilan-gorseller.json)
const KULLANILAN = path.join(ROOT, 'viral', 'data', 'kullanilan-gorseller.json');
let kullanilan = null;
function kullanilanlar() {
  if (!kullanilan) { try { kullanilan = new Set(JSON.parse(fs.readFileSync(KULLANILAN, 'utf8'))); } catch { kullanilan = new Set(); } }
  return kullanilan;
}
export function gorselleriKaydet(basliklar) {
  const liste = [...kullanilanlar(), ...basliklar.filter(Boolean)];
  const son = [...new Set(liste)].slice(-400);
  fs.mkdirSync(path.dirname(KULLANILAN), { recursive: true });
  fs.writeFileSync(KULLANILAN, JSON.stringify(son, null, 1));
}

async function tryQuery(query, outBase, context, yuz = false, foto = false) {
  const pages = await search(query);
  const skipped = [];
  const adaylar = [];
  for (const p of pages) {
    const info = p.imageinfo?.[0];
    if (!info || !/jpeg|png/.test(info.mime) || info.width < 700) continue;
    if (kullanilanlar().has(p.title)) continue;
    const meta = info.extmetadata ?? {};
    const license = strip(meta.LicenseShortName?.value);
    if (!OK_LICENSE.test(license)) { skipped.push(`${p.title} [${license || 'lisans yok'}]`); continue; }
    adaylar.push({ p, info, license, artist: strip(meta.Artist?.value) || 'Bilinmiyor' });
    if (adaylar.length >= 6) break;
  }
  if (!adaylar.length) {
    log(`"${query}": ${pages.length} sonuç, uygun olmayan lisanslar: ${skipped.slice(0, 4).join(', ') || '-'}`);
    return null;
  }

  // Adayları indir (küçük boyda değerlendirmek için tam boy yeterli; 1280 px)
  const indirilen = [];
  for (const a of adaylar) {
    const img = await fetch(a.info.thumburl ?? a.info.url, { headers: { 'User-Agent': UA } });
    if (!img.ok) { log(`Görsel indirilemedi (${img.status}): ${a.p.title}`); continue; }
    indirilen.push({ ...a, buf: Buffer.from(await img.arrayBuffer()), mime: a.info.mime.includes('png') ? 'image/png' : 'image/jpeg' });
  }
  if (!indirilen.length) return null;

  // Gemini adaylara bakıp sahneye en uygununu seçer; hiçbiri uymuyorsa null döner (başka sorgu denenir)
  let secilen = indirilen[0];
  if (context && process.env.GEMINI_API_KEY && indirilen.length) {
    const karar = await gorselSec(indirilen, context, yuz, foto).catch((e) => { log(`Görsel seçimi yapılamadı, ilk aday kullanılıyor: ${e.message.slice(0, 80)}`); return -1; });
    if (karar === 0) { log(`"${query}": adayların hiçbiri sahneye uymadı`); return null; }
    if (karar > 0 && indirilen[karar - 1]) secilen = indirilen[karar - 1];
  }
  const file = `${outBase}.${secilen.mime === 'image/png' ? 'png' : 'jpg'}`;
  fs.writeFileSync(file, secilen.buf);
  return { file, title: secilen.p.title, credit: `${secilen.artist} · ${secilen.license} · Wikimedia Commons` };
}

/** Gemini'ye aday görselleri gösterip sahne metnine en uygun olanın numarasını sorar (0 = hiçbiri). */
/** Videoda bulunan görseller arasından ilk kare için en iyi yakın plan yüzü seçer (dosya adı ya da null). */
export async function yuzSec(dir, dosyalar, context) {
  if (!dosyalar.length) return null;
  const adaylar = dosyalar.map((f) => ({ f, buf: fs.readFileSync(path.join(dir, f)), mime: f.endsWith('.png') ? 'image/png' : 'image/jpeg' }));
  const n = await gorselSec(adaylar, context, true).catch(() => 0);
  return n >= 1 && n <= adaylar.length ? adaylar[n - 1].f : null;
}

async function gorselSec(adaylar, context, yuz = false, foto = false) {
  const models = (process.env.GEMINI_SELECT_MODELS || 'gemini-3.5-flash-lite,gemini-flash-latest').split(',');
  const parts = [{ text: `Bir kısa video sahnesi için arka plan görseli seçiyoruz. Sahnede anlatılan:\n"${context}"\n\nAşağıda ${adaylar.length} aday görsel var (sırayla 1, 2, 3...). Sahnenin anlattığı kişiyi, nesneyi, duyguyu ya da ortamı EN İYİ yansıtan görseli seç. Bariz alakasız olanları (harita, belge, logo, alakasız bina/manzara, metin dolu sayfa) seçme. Hiçbiri sahneyle ilgili değilse 0 ver.${foto ? ' YALNIZCA gerçek FOTOĞRAF seç: tablo, gravür, çizim, illüstrasyon, heykel ve ünlü/tarihî kişi portreleri UYMAZ (bu bir tarih videosu değil, gündelik bir hikâye). Sıradan insanların doğal fotoğrafı olsun; böyle bir aday yoksa 0 ver.' : ''} Kişinin/konunun kareyi DOLDURDUĞU yakın ya da orta plan görselleri tercih et; altın çerçevesi, müze duvarı ya da paspartusu görünen tablo fotoğraflarını ve figürlerin küçük kaldığı uzak sahneleri seçme. Çıplaklık, derin dekolte, açık omuz/göğüs, şiddet ya da kan içeren görselleri ASLA seçme (YouTube dağıtımı kısıtlayabilir); böyle görseller uygun değildir.${yuz ? '\nBU VİDEONUN İLK KARESİ: İzleyiciyi ilk saniyede durduracak görsel lazım. YALNIZCA bir insan yüzünün YAKIN PLAN, net ve duygusu okunur göründüğü görseli seç (portre, yüz ifadesi belli). Kalabalık sahne, uzak çekim, sokak, manzara, yüzü küçük ya da belirsiz görseller UYMAZ; böyleyse 0 ver.' : ''}\nYalnızca JSON: {"secim": numara}` }];
  adaylar.forEach((a, i) => { parts.push({ text: `Görsel ${i + 1}:` }); parts.push({ inline_data: { mime_type: a.mime, data: a.buf.toString('base64') } }); });
  let son;
  for (const model of models) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model.trim()}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(`${model}: ${res.status} ${json.error?.message ?? ''}`);
      const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
      const n = Number(JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)).secim);
      if (Number.isFinite(n)) return n;
      throw new Error('yanıt okunamadı');
    } catch (e) { son = e; }
  }
  throw son;
}
