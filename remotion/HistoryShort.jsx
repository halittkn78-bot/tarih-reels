import React from 'react';
import {
  AbsoluteFill, Audio, Img, Sequence, interpolate, spring, staticFile,
  useCurrentFrame, useVideoConfig, Easing,
} from 'remotion';
import { loadFont as loadSerif } from '@remotion/google-fonts/PlayfairDisplay';
import { loadFont as loadSans } from '@remotion/google-fonts/Inter';

const { fontFamily: SERIF } = loadSerif('normal', { weights: ['700', '900'], subsets: ['latin', 'latin-ext'] });
const { fontFamily: SANS } = loadSans('normal', { weights: ['500', '800'], subsets: ['latin', 'latin-ext'] });

const GOLD = '#E3B45A';
const INK = '#120E0A';
const PAPER = '#F4EBDD';

export const HistoryShort = ({ scenes, title }) => {
  const { durationInFrames } = useVideoConfig();
  const frame = useCurrentFrame();
  let from = 0;
  return (
    <AbsoluteFill style={{ backgroundColor: INK }}>
      {scenes.map((s, i) => {
        const seq = (
          <Sequence key={i} from={from} durationInFrames={s.frames}>
            <Scene scene={s} index={i} total={scenes.length} title={title} />
            {s.audio ? <Audio src={staticFile(s.audio)} /> : null}
          </Sequence>
        );
        from += s.frames;
        return seq;
      })}
      {/* İlerleme çubuğu */}
      <div style={{
        position: 'absolute', top: 0, left: 0, height: 10,
        width: `${(frame / durationInFrames) * 100}%`, background: GOLD,
      }} />
      <Grain />
    </AbsoluteFill>
  );
};

const Scene = ({ scene, index, total, title }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const fadeIn = interpolate(frame, [0, 8], [0, 1], { extrapolateRight: 'clamp' });
  const pop = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });

  return (
    <AbsoluteFill style={{ opacity: fadeIn }}>
      <Background scene={scene} index={index} />
      <AbsoluteFill style={{ padding: '260px 80px 0', alignItems: 'center' }}>
        {scene.type === 'hook' && <Hook scene={scene} pop={pop} />}
        {scene.type === 'date' && <DateBlock scene={scene} pop={pop} />}
        {scene.type === 'fact' && <Fact scene={scene} pop={pop} />}
        {scene.type === 'quote' && <Quote scene={scene} pop={pop} />}
        {scene.type === 'image' && scene.heading && <ImageTitle scene={scene} pop={pop} />}
        {scene.type === 'outro' && <Outro scene={scene} pop={pop} title={title} />}
      </AbsoluteFill>
      <Captions text={scene.narration} frames={durationInFrames} />
      {scene.credit ? (
        <div style={{
          position: 'absolute', top: 30, right: 40, left: 40, textAlign: 'right',
          fontFamily: SANS, fontSize: 22, color: 'rgba(255,255,255,0.55)',
        }}>{scene.credit}</div>
      ) : null}
    </AbsoluteFill>
  );
};

const Background = ({ scene, index }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  if (scene.image) {
    const p = frame / durationInFrames;
    const zoomIn = index % 2 === 0;
    const scale = zoomIn ? 1.05 + p * 0.15 : 1.2 - p * 0.15;
    const x = interpolate(p, [0, 1], index % 3 === 0 ? [-30, 30] : [30, -30]);
    return (
      <AbsoluteFill>
        <Img src={staticFile(scene.image)} style={{
          width: '100%', height: '100%', objectFit: 'cover',
          transform: `scale(${scale}) translateX(${x}px)`,
          filter: 'sepia(0.35) contrast(1.05) brightness(0.85)',
        }} />
        <AbsoluteFill style={{
          background: scene.type === 'image'
            ? 'linear-gradient(180deg, rgba(18,14,10,0.75) 0%, rgba(18,14,10,0.1) 35%, rgba(18,14,10,0.2) 55%, rgba(18,14,10,0.92) 100%)'
            // Yazı ağırlıklı sahnelerde görsel daha koyu kalsın ki yazı okunsun
            : 'linear-gradient(180deg, rgba(18,14,10,0.82) 0%, rgba(18,14,10,0.55) 40%, rgba(18,14,10,0.6) 60%, rgba(18,14,10,0.94) 100%)',
        }} />
      </AbsoluteFill>
    );
  }
  const rot = interpolate(frame, [0, durationInFrames], [0, 8]);
  return (
    <AbsoluteFill style={{
      background: `radial-gradient(circle at 50% ${35 + (index % 3) * 10}%, #3A2A18 0%, ${INK} 70%)`,
    }}>
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', opacity: 0.12 }}>
        <div style={{
          width: 1500, height: 1500, borderRadius: '50%',
          border: `3px solid ${GOLD}`, transform: `rotate(${rot}deg)`,
          outline: `1px solid ${GOLD}`, outlineOffset: 60,
        }} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const heading = (size) => ({
  fontFamily: SERIF, fontWeight: 900, fontSize: size, lineHeight: 1.08,
  color: PAPER, textAlign: 'center', textShadow: '0 6px 30px rgba(0,0,0,0.6)',
});

const Hook = ({ scene, pop }) => (
  <div style={{ marginTop: 200, transform: `scale(${0.85 + pop * 0.15})`, opacity: pop }}>
    <div style={heading(118)}>{scene.heading}</div>
    <div style={{ width: 160 * pop, height: 8, background: GOLD, margin: '40px auto 0' }} />
    {scene.sub ? <div style={{ ...sub, marginTop: 30 }}>{scene.sub}</div> : null}
  </div>
);

const DateBlock = ({ scene, pop }) => {
  const frame = useCurrentFrame();
  const n = parseInt(String(scene.year).replace(/\D/g, ''), 10);
  const counting = Number.isFinite(n) && /^\d{3,4}$/.test(String(scene.year).trim());
  const shown = counting
    ? Math.round(interpolate(frame, [0, 25], [n - 120, n], { extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) }))
    : scene.year;
  return (
    <div style={{ marginTop: 220, textAlign: 'center', opacity: pop }}>
      <div style={{ ...heading(260), color: GOLD, letterSpacing: -4 }}>{shown}</div>
      {scene.heading ? <div style={{ ...heading(72), marginTop: 20 }}>{scene.heading}</div> : null}
      {scene.sub ? <div style={{ ...sub, marginTop: 24 }}>{scene.sub}</div> : null}
    </div>
  );
};

const Fact = ({ scene, pop }) => (
  <div style={{
    marginTop: 200, padding: '60px 56px', borderRadius: 28,
    background: 'rgba(244,235,221,0.08)', border: `2px solid ${GOLD}55`,
    transform: `translateY(${(1 - pop) * 80}px)`, opacity: pop,
  }}>
    <div style={{ fontFamily: SANS, fontWeight: 800, color: GOLD, fontSize: 34, letterSpacing: 6, textAlign: 'center', marginBottom: 24 }}>
      BUNU BİLİYOR MUYDUNUZ?
    </div>
    <div style={heading(84)}>{scene.heading}</div>
  </div>
);

const Quote = ({ scene, pop }) => (
  <div style={{ marginTop: 180, opacity: pop }}>
    <div style={{ ...heading(220), color: GOLD, lineHeight: 0.6 }}>“</div>
    <div style={{ ...heading(70), fontStyle: 'italic', fontWeight: 700 }}>{scene.heading}</div>
    {scene.sub ? <div style={{ ...sub, marginTop: 36 }}>— {scene.sub}</div> : null}
  </div>
);

const ImageTitle = ({ scene, pop }) => (
  <div style={{ opacity: pop, transform: `translateY(${(1 - pop) * -40}px)` }}>
    <div style={heading(78)}>{scene.heading}</div>
  </div>
);

const Outro = ({ scene, pop }) => (
  <div style={{ marginTop: 260, textAlign: 'center', transform: `scale(${0.9 + pop * 0.1})`, opacity: pop }}>
    <div style={heading(90)}>{scene.heading || 'Tarihten bir sayfa daha'}</div>
    <div style={{
      display: 'inline-block', marginTop: 60, padding: '24px 56px', borderRadius: 60,
      background: GOLD, color: INK, fontFamily: SANS, fontWeight: 800, fontSize: 44,
    }}>Takip et, devamı gelsin</div>
  </div>
);

const sub = { fontFamily: SANS, fontWeight: 500, fontSize: 40, color: 'rgba(244,235,221,0.8)', textAlign: 'center' };

/** Anlatımı 3-4 kelimelik parçalar halinde, sesle yaklaşık eş zamanlı gösterir. */
const Captions = ({ text = '', frames }) => {
  const frame = useCurrentFrame();
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const chunks = [];
  for (let i = 0; i < words.length; i += 4) chunks.push(words.slice(i, i + 4).join(' '));
  // Her parçanın süresi uzunluğuyla orantılı
  const total = chunks.reduce((a, c) => a + c.length, 0);
  const usable = frames - 6;
  let acc = 0;
  let idx = chunks.length - 1;
  for (let i = 0; i < chunks.length; i++) {
    acc += (chunks[i].length / total) * usable;
    if (frame < acc) { idx = i; break; }
  }
  return (
    <div style={{
      position: 'absolute', left: 60, right: 60, bottom: 430, textAlign: 'center',
    }}>
      <span style={{
        fontFamily: SANS, fontWeight: 800, fontSize: 62, lineHeight: 1.25, color: '#fff',
        background: 'rgba(0,0,0,0.55)', padding: '10px 22px', borderRadius: 16,
        boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone',
      }}>{chunks[idx]}</span>
    </div>
  );
};

const Grain = () => (
  <AbsoluteFill style={{
    pointerEvents: 'none', opacity: 0.18, mixBlendMode: 'overlay',
    background: 'repeating-linear-gradient(0deg, rgba(255,255,255,0.05) 0 1px, transparent 1px 3px)',
  }} />
);
