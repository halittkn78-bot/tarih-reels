import React from 'react';
import { Composition, Still, registerRoot } from 'remotion';
import { HistoryShort, Cover } from './HistoryShort.jsx';

export const FPS = 30;

// Remotion Studio'da (npm run onizle) ses ve görsel olmadan önizleme için örnek
const demo = {
  title: 'İstanbul\'un fethi',
  scenes: [
    { type: 'hook', heading: 'Gemiler karadan nasıl yürüdü?', narration: 'Bir ordu, gemilerini bir gecede karadan yürüttü.', frames: 90 },
    { type: 'date', year: '1453', heading: 'İstanbul kuşatması', narration: 'Yıl bin dört yüz elli üç.', frames: 75 },
    { type: 'fact', heading: 'Haliç zincirle kapatılmıştı', narration: 'Bizans, Haliç\'in girişini dev bir zincirle kapatmıştı.', frames: 105 },
    { type: 'outro', heading: 'Sence bu plan kimin fikriydi?', narration: 'Devamı için takip et.', frames: 75 },
  ],
};

const Root = () => (
  <>
  <Still
    id="Cover"
    component={Cover}
    width={1080}
    height={1920}
    defaultProps={{ title: demo.title, coverTitle: 'Gemiler karadan nasıl yürüdü?', handle: 'tarihinarkasii' }}
  />
  <Composition
    id="HistoryShort"
    component={HistoryShort}
    width={1080}
    height={1920}
    fps={FPS}
    durationInFrames={300}
    defaultProps={demo}
    calculateMetadata={({ props }) => ({
      durationInFrames: Math.max(1, props.scenes.reduce((a, s) => a + s.frames, 0)),
    })}
  />
  </>
);

registerRoot(Root);
