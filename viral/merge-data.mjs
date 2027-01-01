// İki üretim aynı anda kayıt yaparsa veriler kaybolmasın: depodaki güncel dosyalarla birleştirir.
// Kullanım: node viral/merge-data.mjs <yedek klasörü>
import fs from 'node:fs';
import path from 'node:path';
const [backup] = process.argv.slice(2);
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const D = 'viral/data';
const titles = [...new Set([...read(path.join(D, 'basliklar.json'), []), ...read(path.join(backup, 'basliklar.json'), [])])];
fs.writeFileSync(path.join(D, 'basliklar.json'), JSON.stringify(titles, null, 2));
const u = read(path.join(D, 'kullanim.json'), {}), b = read(path.join(backup, 'kullanim.json'), {});
for (const k of Object.keys(b)) u[k] = Math.max(u[k] ?? 0, b[k]);
fs.writeFileSync(path.join(D, 'kullanim.json'), JSON.stringify(u, null, 2));
for (const f of fs.existsSync(path.join(backup, 'analizler')) ? fs.readdirSync(path.join(backup, 'analizler')) : []) {
  const to = path.join(D, 'analizler', f);
  if (!fs.existsSync(to)) { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(backup, 'analizler', f), to); }
}
const gorseller = [...new Set([...read(path.join(D, 'kullanilan-gorseller.json'), []), ...read(path.join(backup, 'kullanilan-gorseller.json'), [])])].slice(-400);
fs.writeFileSync(path.join(D, 'kullanilan-gorseller.json'), JSON.stringify(gorseller, null, 1));
// Sıradaki hikâye duyurusu: bu çalıştırmanın yazdığı en güncel olandır
if (fs.existsSync(path.join(backup, 'siradaki.json'))) fs.copyFileSync(path.join(backup, 'siradaki.json'), path.join(D, 'siradaki.json'));
if (fs.existsSync(path.join(backup, 'dizi.json'))) fs.copyFileSync(path.join(backup, 'dizi.json'), path.join(D, 'dizi.json'));
