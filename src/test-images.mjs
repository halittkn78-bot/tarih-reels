import fs from 'node:fs';
import { findImage, startImageBudget } from './images.mjs';

// Görsel bulma + Gemini ile sahneye uygun görsel seçimini test eder (Claude kotası harcamaz)
fs.mkdirSync('output/test', { recursive: true });
startImageBudget(8);
const sahneler = [
  ['elderly woman face close up photograph', 'Annem her sabah bana çay koyardı ama kendi bardağı hep boştu.', { yuz: true, foto: true }],
  ['baker hands kneading dough photograph', 'Fırıncı her sabah hamuru bilerek yamulturdu.', { foto: true }],
  ['father reading newspaper photograph', 'Dayım gazeteyi neden hep ters tutardı?', { foto: true }],
  ['Mehmed the Conqueror portrait', 'Fatih Sultan Mehmet, İstanbul\'u fethettiğinde yirmi bir yaşındaydı.', {}],
];
for (const [i, [q, ctx, opt]] of sahneler.entries()) {
  const r = await findImage(q, `output/test/img-${i}`, ctx, opt);
  console.log(r ? `OK  ${q} -> ${r.credit}` : `YOK ${q}`);
}
