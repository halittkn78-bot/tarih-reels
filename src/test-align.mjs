import fs from 'node:fs';
import { geminiNarration } from './tts.mjs';
import { hizala, muzik } from './polish.mjs';

// Seslendirme + kelime hizalama + müzik testi (Claude kotası harcamaz)
const dir = 'output/hiza-test';
fs.mkdirSync(dir, { recursive: true });
const scenes = [
  { narration: 'Cenazesinde masasının çekmecesini açtım.' },
  { narration: 'İçinde, yıllar önce ona yazdığım mektup vardı.' },
  { narration: 'Zarfın üstünde tek bir cümle yazıyordu.' },
  { narration: 'Bunu bilmeyen birine gönder, her gün yeni bir hikâye için takip et.' },
];
const sn = await geminiNarration(scenes.map((s) => s.narration).join('\n\n'), `${dir}/anlatim.wav`);
console.log('Ses:', sn.toFixed(2), 'sn');
const ok = await hizala(dir, scenes, 'anlatim.wav', sn);
console.log('Hizalama:', ok);
for (const s of scenes) console.log(s.frames, 'kare |', (s.words || []).map((w) => `${w.w}@${w.start.toFixed(2)}`).join(' '));
console.log('Müzik:', await muzik(dir, sn, 'duygusal'));
