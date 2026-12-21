import fs from 'node:fs';
import { log } from './lib.mjs';

const UA = 'TarihReelsBot/1.0 (kisisel egitim projesi)';
// Ticari kullanıma ve değiştirmeye izin veren lisanslar
const OK_LICENSE = /^(public domain|pd|cc0|cc by(-sa)? [0-9.]+|cc by(-sa)?)/i;

function strip(html = '') {
  return html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Wikimedia Commons'ta görsel arar, uygun lisanslı ilk dikey/yeterince büyük görseli indirir.
 * Döndürür: { file, credit } ya da bulunamazsa null
 */
export async function findImage(query, outBase) {
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  Object.entries({
    action: 'query', format: 'json', generator: 'search', gsrnamespace: '6',
    gsrsearch: `${query} filetype:bitmap`, gsrlimit: '15',
    prop: 'imageinfo', iiprop: 'url|size|extmetadata|mime', iiurlwidth: '1400',
  }).forEach(([k, v]) => url.searchParams.set(k, v));

  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) { log(`Wikimedia arama hatası ${res.status}`); return null; }
  const pages = Object.values((await res.json()).query?.pages ?? {})
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0));

  for (const p of pages) {
    const info = p.imageinfo?.[0];
    if (!info || !/jpeg|png/.test(info.mime) || info.width < 700) continue;
    const meta = info.extmetadata ?? {};
    const license = strip(meta.LicenseShortName?.value);
    if (!OK_LICENSE.test(license)) continue;

    const img = await fetch(info.thumburl ?? info.url, { headers: { 'User-Agent': UA } });
    if (!img.ok) continue;
    const ext = info.mime.includes('png') ? 'png' : 'jpg';
    const file = `${outBase}.${ext}`;
    fs.writeFileSync(file, Buffer.from(await img.arrayBuffer()));
    const artist = strip(meta.Artist?.value) || 'Bilinmiyor';
    return { file, credit: `${artist} · ${license} · Wikimedia Commons` };
  }
  return null;
}
