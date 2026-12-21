import path from 'node:path';
import { OUTPUT_DIR, log } from './lib.mjs';
import { produceOne } from './pipeline.mjs';
import { sendJob, sendText } from './telegram.mjs';

// Bir video üretir ve Telegram'a gönderir. GitHub Actions bunu günde iki kez çalıştırır.
try {
  const meta = await produceOne();
  await sendJob(meta, path.join(OUTPUT_DIR, meta.id, 'video.mp4'));
  log('Telegram\'a gönderildi.');
} catch (e) {
  console.error(e);
  const msg = String(e?.message || e);
  const hint = /limit/i.test(msg)
    ? 'Claude Pro kullanım limiti dolmuş olabilir; bir sonraki çalıştırmada tekrar denenecek.'
    : 'GitHub\'daki "Actions" sekmesinde ayrıntılı kaydı görebilirsiniz.';
  await sendText(`⚠️ Video üretilemedi.\n${msg.slice(0, 600)}\n\n${hint}`).catch(() => {});
  process.exit(1);
}
