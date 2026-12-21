import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import { ROOT } from './lib.mjs';

/** jobDir içindeki ses ve görselleri kullanarak video.mp4 üretir. */
export async function renderVideo(jobDir, props) {
  const serveUrl = await bundle({
    entryPoint: path.join(ROOT, 'remotion', 'index.jsx'),
    publicDir: jobDir, // staticFile('scene-0.wav') bu klasörden okunur
  });
  const composition = await selectComposition({ serveUrl, id: 'HistoryShort', inputProps: props });
  const outputLocation = path.join(jobDir, 'video.mp4');
  await renderMedia({
    composition,
    serveUrl,
    codec: 'h264',
    audioCodec: 'aac',
    crf: 20,
    outputLocation,
    inputProps: props,
    concurrency: 2,
  });

  // Reels kapak görseli
  const coverProps = {
    title: props.title, coverTitle: props.coverTitle, handle: props.handle, brand: props.brand,
    image: props.scenes.find((s) => s.image)?.image,
  };
  const cover = await selectComposition({ serveUrl, id: 'Cover', inputProps: coverProps });
  await renderStill({
    composition: cover, serveUrl, inputProps: coverProps,
    output: path.join(jobDir, 'kapak.jpg'), imageFormat: 'jpeg', jpegQuality: 92,
  });
  return outputLocation;
}
