import fs from 'node:fs';
import { findImage } from './images.mjs';

// Görsel bulmayı Claude kotası harcamadan test eder
fs.mkdirSync('output/test', { recursive: true });
const queries = ['Piri Reis map', 'Christopher Columbus portrait', 'Hagia Sophia engraving', 'Ottoman galley', 'Topkapi Palace'];
for (const [i, q] of queries.entries()) {
  const r = await findImage(q, `output/test/img-${i}`);
  console.log(r ? `OK  ${q} -> ${r.file} (${fs.statSync(r.file).size} bayt) ${r.credit}` : `YOK ${q}`);
}
