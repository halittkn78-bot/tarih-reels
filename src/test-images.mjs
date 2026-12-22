import fs from 'node:fs';
import { findImage } from './images.mjs';

// Görsel bulma + Gemini ile sahneye uygun görsel seçimini test eder (Claude kotası harcamaz)
fs.mkdirSync('output/test', { recursive: true });
const sahneler = [
  ['boy reading book to old man painting', 'Kekeleyen çocuk her akşam yaşlı komşusuna yüksek sesle kitap okurdu.'],
  ['old woman sewing by window painting', 'Büyükannem pencere kenarında her gün iğneye iplik geçirmemi isterdi.'],
  ['Mehmed the Conqueror portrait', 'Fatih Sultan Mehmet, İstanbul\'u fethettiğinde yirmi bir yaşındaydı.'],
];
for (const [i, [q, ctx]] of sahneler.entries()) {
  const r = await findImage(q, `output/test/img-${i}`, ctx);
  console.log(r ? `OK  ${q} -> ${r.credit}` : `YOK ${q}`);
}
