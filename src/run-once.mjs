import path from 'node:path';
import { OUTPUT_DIR, log } from './lib.mjs';
import { produceOne } from './pipeline.mjs';
import { sendJob, sendError } from './mailer.mjs';

// Bir video üretir ve e-postayla gönderir. GitHub Actions bunu günde iki kez çalıştırır.
try {
  const meta = await produceOne();
  await sendJob(meta, path.join(OUTPUT_DIR, meta.id, 'video.mp4'));
  log('E-posta gönderildi.');
} catch (e) {
  console.error(e);
  const msg = String(e?.message || e);
  const hint = /limit/i.test(msg)
    ? 'Claude Pro kullanım limiti dolmuş olabilir; bir sonraki çalıştırmada tekrar denenecek.'
    : 'GitHub\'daki "Actions" sekmesinde ayrıntılı kaydı görebilirsiniz.';
  await sendError(`Video üretilemedi.\n\n${msg.slice(0, 1500)}\n\n${hint}`).catch((err) => console.error('E-posta da gönderilemedi:', err.message));
  process.exit(1);
}
