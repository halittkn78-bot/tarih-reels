import fs from 'node:fs';

// Ücretsiz Pollinations (Flux) ile Pixar tarzı sahne denemesi: aynı karakter tanımı + aynı seed
fs.mkdirSync('output/anim', { recursive: true });
const stil = 'Pixar style 3D animated film still, warm cinematic lighting, soft depth of field, highly detailed, expressive faces, vertical 9:16 composition, no text';
const nine = 'a kind elderly Turkish grandmother with grey hair in a bun, white headscarf, round glasses, blue cardigan';
const cocuk = 'a 9 year old Turkish boy with short brown hair and a red sweater';
const sahneler = [
  `${nine} stirring an empty tea glass with a small spoon at a wooden kitchen table in the morning, looking thoughtful`,
  `${cocuk} peeking from behind a kitchen door, curious and surprised, watching his grandmother`,
  `${nine} secretly putting her own sugar cubes into the boy's tea glass, gentle smile`,
  `${nine} hugging ${cocuk} in a cozy old Turkish kitchen, emotional, tears of joy`,
];
for (const [i, s] of sahneler.entries()) {
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(`${stil}. ${s}`)}?width=1080&height=1920&seed=4242&model=flux&nologo=true`;
  for (let d = 0; d < 4; d++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(120_000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      fs.writeFileSync(`output/anim/sahne-${i + 1}.jpg`, Buffer.from(await r.arrayBuffer()));
      console.log(`OK sahne ${i + 1}`);
      break;
    } catch (e) { console.log(`Deneme ${d + 1} sahne ${i + 1}: ${e.message}`); await new Promise((r) => setTimeout(r, 20_000)); }
  }
  await new Promise((r) => setTimeout(r, 16_000));
}
