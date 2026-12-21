import fs from 'node:fs';
import { log } from './lib.mjs';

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
export async function findImage(query, outBase) {
  const words = query.split(/\s+/);
  const tries = [...new Set([query, words.slice(0, 3).join(' '), words.slice(0, 2).join(' ')])];
  for (const q of tries) {
    if (Date.now() > deadline) { log(`Görsel süresi doldu, "${query}" atlandı`); return null; }
    const r = await tryQuery(q, outBase);
    if (r) return r;
    await new Promise((res) => setTimeout(res, 800));
  }
  return null;
}

async function tryQuery(query, outBase) {
  const pages = await search(query);
  const skipped = [];
  for (const p of pages) {
    const info = p.imageinfo?.[0];
    if (!info || !/jpeg|png/.test(info.mime) || info.width < 700) continue;
    const meta = info.extmetadata ?? {};
    const license = strip(meta.LicenseShortName?.value);
    if (!OK_LICENSE.test(license)) { skipped.push(`${p.title} [${license || 'lisans yok'}]`); continue; }

    const img = await fetch(info.thumburl ?? info.url, { headers: { 'User-Agent': UA } });
    if (!img.ok) { log(`Görsel indirilemedi (${img.status}): ${p.title}`); continue; }
    const ext = info.mime.includes('png') ? 'png' : 'jpg';
    const file = `${outBase}.${ext}`;
    fs.writeFileSync(file, Buffer.from(await img.arrayBuffer()));
    const artist = strip(meta.Artist?.value) || 'Bilinmiyor';
    return { file, credit: `${artist} · ${license} · Wikimedia Commons` };
  }
  log(`"${query}": ${pages.length} sonuç, uygun olmayan lisanslar: ${skipped.slice(0, 4).join(', ') || '-'}`);
  return null;
}
