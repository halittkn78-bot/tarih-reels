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

export const HistoryShort = ({ scenes, title, handle, audio, music }) => {
  const { durationInFrames } = useVideoConfig();
  const frame = useCurrentFrame();
  let from = 0;
  return (
    <AbsoluteFill style={{ backgroundColor: INK }}>
      {scenes.map((s, i) => {
        const seq = (
          <Sequence key={i} from={from} durationInFrames={s.frames}>
            <Scene scene={s} index={i} total={scenes.length} title={title} handle={handle} />
            {s.audio ? <Audio src={staticFile(s.audio)} /> : null}
          </Sequence>
        );
        from += s.frames;
        return seq;
      })}
      {audio ? <Audio src={staticFile(audio)} /> : null}
      {/* Fon müziği anlatımın altında kısık çalar */}
      {music ? <Audio src={staticFile(music)} volume={(f) => interpolate(f, [0, 18, 40], [0.32, 0.32, 0.06], { extrapolateRight: 'clamp' })} /> : null}
      {/* Filigran: video başka hesaplarda paylaşılırsa kaynağı belli olsun. Platform düğmelerinin çakışmadığı sol üstte */}
      {handle ? (
        <div style={{
          position: 'absolute', top: 200, left: 48, fontFamily: SANS, fontWeight: 800, fontSize: 30,
          color: 'rgba(255,255,255,0.6)', textShadow: '0 2px 6px rgba(0,0,0,0.8)', letterSpacing: 0.5,
        }}>@{handle}</div>
      ) : null}
      {/* İlerleme çubuğu */}
      <div style={{
        position: 'absolute', top: 0, left: 0, height: 10,
        width: `${(frame / durationInFrames) * 100}%`, background: GOLD,
      }} />
      <Grain />
    </AbsoluteFill>
  );
};

const Scene = ({ scene, index, total, title, handle }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  // İlk sahne kararmadan başlasın: platformlar ilk kareyi kapak yapınca siyah görünmesin
  const fadeIn = index === 0 ? 1 : interpolate(frame, [0, 8], [0, 1], { extrapolateRight: 'clamp' });
  // İlk sahne ilk kareden itibaren tam görünür: kaydırma kararı ilk yarım saniyede veriliyor
  const pop = index === 0 ? 1 : spring({ frame, fps, config: { damping: 14, stiffness: 120 } });

  return (
    <AbsoluteFill style={{ opacity: fadeIn }}>
      <Background scene={scene} index={index} />
      <AbsoluteFill style={{ padding: '260px 80px 0', alignItems: 'center' }}>
        {scene.type === 'hook' && <Hook scene={scene} pop={pop} />}
        {scene.type === 'date' && <DateBlock scene={scene} pop={pop} />}
        {scene.type === 'fact' && <Fact scene={scene} pop={pop} />}
        {scene.type === 'quote' && <Quote scene={scene} pop={pop} />}
        {scene.type === 'image' && scene.heading && <ImageTitle scene={scene} pop={pop} />}
        {scene.type === 'outro' && <Outro scene={scene} pop={pop} title={title} handle={handle} />}
      </AbsoluteFill>
      {/* İlk sahnede soru zaten büyük yazıyla ekranda; aynı cümleyi altyazıda tekrar gösterip yüzü kapatma */}
      {!(scene.type === 'hook' && benzer(scene.heading, scene.narration)) && (
        <Captions text={scene.narration} frames={durationInFrames} words={scene.words} />
      )}
      {/* Görsel kaynakları videoda gösterilmez; lisans gereği açıklamada ("Görseller:" satırı) yer alır */}
    </AbsoluteFill>
  );
};

const Background = ({ scene, index }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  if (scene.image) {
    const p = frame / durationInFrames;
    const zoomIn = index % 2 === 0;
    const ilk = index === 0;
    // İlk sahne: ilk karede yakın plan ve hızlı bir hareket (izleyici kaydırmadan önce gözü yakalasın)
    const scale = ilk
      ? interpolate(frame, [0, 18], [1.45, 1.18], { extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) }) + p * 0.06
      : zoomIn ? 1.05 + p * 0.15 : 1.2 - p * 0.15;
    const x = ilk ? 0 : interpolate(p, [0, 1], index % 3 === 0 ? [-30, 30] : [30, -30]);
    return (
      <AbsoluteFill>
        <Img src={staticFile(scene.image)} style={{
          width: '100%', height: '100%', objectFit: 'cover',
          transform: `scale(${scale}) translateX(${x}px)`,
          filter: ilk ? 'sepia(0.15) contrast(1.2) brightness(1.0) saturate(1.1)' : 'sepia(0.2) contrast(1.12) brightness(1.0)',
        }} />
        {scene.image2 ? (() => {
          // İkinci görsel sahnenin ortasında yumuşak geçişle gelir ve ters yönde hareket eder
          const yari = Math.floor(durationInFrames / 2);
          const op = interpolate(frame, [yari - 6, yari + 6], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
          const p2 = Math.max(0, (frame - yari) / Math.max(1, durationInFrames - yari));
          const s2 = zoomIn ? 1.2 - p2 * 0.12 : 1.05 + p2 * 0.12;
          return <Img src={staticFile(scene.image2)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: op, transform: `scale(${s2})`, filter: 'sepia(0.2) contrast(1.12) brightness(1.0)' }} />;
        })() : null}
        <AbsoluteFill style={{
          background: ilk
            ? 'linear-gradient(180deg, rgba(18,14,10,0.7) 0%, rgba(18,14,10,0.35) 30%, rgba(18,14,10,0.05) 50%, rgba(18,14,10,0.85) 100%)'
            : scene.type === 'image'
            ? 'linear-gradient(180deg, rgba(18,14,10,0.55) 0%, rgba(18,14,10,0) 30%, rgba(18,14,10,0.05) 55%, rgba(18,14,10,0.85) 100%)'
            // Yazı ağırlıklı sahnelerde görsel daha koyu kalsın ki yazı okunsun
            : 'linear-gradient(180deg, rgba(18,14,10,0.7) 0%, rgba(18,14,10,0.35) 40%, rgba(18,14,10,0.4) 60%, rgba(18,14,10,0.9) 100%)',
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
  color: PAPER, textAlign: 'center', textShadow: '0 4px 10px rgba(0,0,0,0.85), 0 0 40px rgba(0,0,0,0.6)',
});

const sade = (t) => String(t || '').toLocaleLowerCase('tr').replace(/[^a-zçğıöşü0-9 ]/g, '').split(/\s+/).filter(Boolean);
const benzer = (a, b) => {
  const x = sade(a), y = new Set(sade(b));
  return x.length > 0 && x.filter((w) => y.has(w)).length / x.length >= 0.6;
};

const Hook = ({ scene, pop }) => {
  const buyuk = scene.dizi && !scene.dizi.kucuk;
  return (
  <div style={{ marginTop: buyuk ? -120 : -20, transform: `scale(${0.85 + pop * 0.15})`, opacity: pop }}>
    {/* Eski dizi kapağı: kocaman dizi adı + BÖLÜM rozeti */}
    {buyuk ? (
      <div style={{ textAlign: 'center', marginBottom: 26 }}>
        <div style={{ fontFamily: SERIF, fontWeight: 900, fontSize: 112, lineHeight: 1.0, color: GOLD, textTransform: 'uppercase', letterSpacing: 2,
          WebkitTextStroke: '3px #1a120a', textShadow: '0 8px 0 #1a120a, 0 0 40px rgba(0,0,0,0.9)' }}>{scene.dizi.ad}</div>
        <div style={{ display: 'inline-block', marginTop: 22, padding: '10px 34px', borderRadius: 999, background: GOLD, color: '#1a120a',
          fontFamily: SANS, fontWeight: 900, fontSize: 46, letterSpacing: 3, boxShadow: '0 6px 20px rgba(0,0,0,0.7)' }}>{scene.dizi.bolum}. BÖLÜM</div>
      </div>
    ) : null}
    {/* Yeni dizi etiketi: küçük, merak cümlesi ön planda (yeni izleyici kaydırmasın) */}
    {scene.dizi?.kucuk ? (
      <div style={{ textAlign: 'center', marginBottom: 22 }}>
        <div style={{ display: 'inline-block', padding: '8px 26px', borderRadius: 999, background: 'rgba(0,0,0,0.6)', border: `3px solid ${GOLD}`, color: GOLD,
          fontFamily: SANS, fontWeight: 900, fontSize: 38, letterSpacing: 2 }}>{scene.dizi.ad} #{scene.dizi.bolum}</div>
      </div>
    ) : null}
    {/* Soru üst kısımda: yüz ekranın ortasında açıkça görünsün */}
    <div style={{ ...heading(buyuk ? 78 : 108), lineHeight: 1.08, textShadow: '0 6px 14px rgba(0,0,0,0.95), 0 0 60px rgba(0,0,0,0.8)' }}>{scene.heading}</div>
    <div style={{ width: 160 * pop, height: 8, background: GOLD, margin: '30px auto 0' }} />
    {scene.sub ? <div style={{ ...sub, marginTop: 30 }}>{scene.sub}</div> : null}
  </div>
  );
};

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
  <div style={{ marginTop: 200, transform: `translateY(${(1 - pop) * 80}px)`, opacity: pop }}>
    {(scene.label ?? 'BUNU BİLİYOR MUYDUNUZ?') ? (
      <div style={{ fontFamily: SANS, fontWeight: 800, color: GOLD, fontSize: 34, letterSpacing: 6, textAlign: 'center', marginBottom: 24, textShadow: SHADOW }}>
        {scene.label ?? 'BUNU BİLİYOR MUYDUNUZ?'}
      </div>
    ) : null}
    <div style={{ ...heading(84), textShadow: SHADOW }}>{scene.heading}</div>
    <div style={{ width: 120 * pop, height: 6, background: GOLD, margin: '36px auto 0' }} />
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

const Outro = ({ scene, pop, handle }) => (
  <div style={{ marginTop: 260, textAlign: 'center', transform: `scale(${0.9 + pop * 0.1})`, opacity: pop }}>
    <div style={heading(90)}>{scene.heading || 'Tarihten bir sayfa daha'}</div>
    {/* Etkileşim çağrıları: sadece ekranda (seslendirilmez) */}
    {/* Dizi oylamasında bu satırlar yerine aşağıdaki A/B kutusu var (altyazıyla çakışmasın diye kısa tutulur) */}
    {scene.secenekA ? null : (<>
      <div style={{ ...sub, marginTop: 36, color: GOLD, fontWeight: 800, fontSize: 48 }}>Cevabını yorumlara yaz</div>
      <div style={{ ...sub, marginTop: 22, color: PAPER, fontWeight: 800, fontSize: 44 }}>{scene.paylas || 'Bunu bilmeyen birine gönder'}</div>
    </>)}
    <div style={{
      display: 'inline-block', marginTop: 40, padding: '24px 56px', borderRadius: 60,
      background: GOLD, color: INK, fontFamily: SANS, fontWeight: 800, fontSize: 44,
    }}>Beğen ve takip et</div>
    {handle ? <div style={{ ...sub, marginTop: 28, color: PAPER, fontWeight: 800 }}>@{handle}</div> : null}
    {scene.secenekA ? (
      <div style={{ marginTop: 30, padding: '18px 30px', border: `3px solid ${GOLD}`, borderRadius: 18, maxWidth: 880, marginLeft: 'auto', marginRight: 'auto' }}>
        <div style={{ ...sub, color: GOLD, fontWeight: 800, fontSize: 36, letterSpacing: 2 }}>SEN KARAR VER</div>
        <div style={{ ...sub, color: PAPER, fontWeight: 700, fontSize: 42, marginTop: 14 }}>A: {scene.secenekA}</div>
        <div style={{ ...sub, color: PAPER, fontWeight: 700, fontSize: 42, marginTop: 8 }}>B: {scene.secenekB}</div>
        <div style={{ ...sub, color: GOLD, fontWeight: 800, fontSize: 34, marginTop: 14 }}>Yorumlara A ya da B yaz</div>
      </div>
    ) : scene.siradaki ? (
      <div style={{ marginTop: 56, padding: '22px 36px', borderTop: `3px solid ${GOLD}`, display: 'inline-block', maxWidth: 860 }}>
        <div style={{ ...sub, color: GOLD, fontWeight: 800, fontSize: 34, letterSpacing: 2 }}>SIRADAKİ HİKÂYE</div>
        <div style={{ ...sub, color: PAPER, fontWeight: 700, fontSize: 42, marginTop: 10 }}>{scene.siradaki}</div>
      </div>
    ) : null}
  </div>
);

const sub = { fontFamily: SANS, fontWeight: 500, fontSize: 40, color: 'rgba(244,235,221,0.9)', textAlign: 'center', textShadow: '0 2px 8px rgba(0,0,0,0.9)' };

// Kutusuz, okunaklı yazı için yumuşak gölge ve ince dış hat
const SHADOW = '0 3px 6px rgba(0,0,0,0.9), 0 0 24px rgba(0,0,0,0.75), 0 0 2px rgba(0,0,0,1)';

/** Anlatımı 3-4 kelimelik parçalar halinde, sesle yaklaşık eş zamanlı gösterir; okunan kelime altın renginde. */
const Captions = ({ text = '', frames, words: zamanli }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // Konuşma tanımadan gelen gerçek kelime zamanları varsa onları kullan (kelimesi kelimesine senkron)
  if (zamanli?.length) {
    const t = frame / fps;
    let current = 0;
    for (let i = 0; i < zamanli.length; i++) if (zamanli[i].start <= t + 0.05) current = i;
    const start = Math.floor(current / 4) * 4;
    const chunk = zamanli.slice(start, start + 4);
    return (
      <div style={{
        position: 'absolute', left: 70, right: 70, bottom: 420, textAlign: 'center',
        fontFamily: SANS, fontWeight: 800, fontSize: 66, lineHeight: 1.2,
        color: '#fff', textShadow: SHADOW, WebkitTextStroke: '1.5px rgba(0,0,0,0.6)', paintOrder: 'stroke fill',
      }}>
        {chunk.map((w, i) => (
          <span key={start + i} style={{ color: start + i === current && t >= w.start - 0.05 ? GOLD : '#fff' }}>{w.w}{' '}</span>
        ))}
      </div>
    );
  }
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  // Her kelimenin süresi uzunluğuyla orantılı
  const total = words.reduce((a, w) => a + w.length + 1, 0);
  const usable = frames - 6;
  let acc = 0;
  let current = words.length - 1;
  for (let i = 0; i < words.length; i++) {
    acc += ((words[i].length + 1) / total) * usable;
    if (frame < acc) { current = i; break; }
  }
  const start = Math.floor(current / 4) * 4;
  const chunk = words.slice(start, start + 4);
  return (
    <div style={{
      position: 'absolute', left: 70, right: 70, bottom: 420, textAlign: 'center',
      fontFamily: SANS, fontWeight: 800, fontSize: 66, lineHeight: 1.2,
      color: '#fff', textShadow: SHADOW, WebkitTextStroke: '1.5px rgba(0,0,0,0.6)',
      paintOrder: 'stroke fill',
    }}>
      {chunk.map((w, i) => (
        <span key={start + i} style={{ color: start + i === current ? GOLD : '#fff' }}>{w}{' '}</span>
      ))}
    </div>
  );
};

const Grain = () => (
  <AbsoluteFill style={{
    pointerEvents: 'none', opacity: 0.18, mixBlendMode: 'overlay',
    background: 'repeating-linear-gradient(0deg, rgba(255,255,255,0.05) 0 1px, transparent 1px 3px)',
  }} />
);

/**
 * Reels kapak görseli (1080x1920). Profil ızgarası ortadaki 1080x1440 alanı gösterdiği için
 * tüm yazılar o alanın içinde tutulur.
 */
export const Cover = ({ coverTitle, title, image, handle, brand }) => {
  const text = coverTitle || title;
  const label = brand === undefined ? 'TARİHİN ARKASI' : brand;
  return (
    <AbsoluteFill style={{ backgroundColor: INK }}>
      {image ? (
        <Img src={staticFile(image)} style={{
          width: '100%', height: '100%', objectFit: 'cover',
          filter: 'sepia(0.35) contrast(1.08) brightness(0.8)',
        }} />
      ) : null}
      <AbsoluteFill style={{
        background: 'linear-gradient(180deg, rgba(18,14,10,0.35) 0%, rgba(18,14,10,0.15) 30%, rgba(18,14,10,0.75) 60%, rgba(18,14,10,0.95) 100%)',
      }} />
      <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', padding: '0 80px 330px' }}>
        {label ? <div style={{
          fontFamily: SANS, fontWeight: 800, fontSize: 34, letterSpacing: 8, color: GOLD,
          textShadow: SHADOW, marginBottom: 24, paddingLeft: 8,
        }}>{label}</div> : null}
        <div style={{ ...heading(118), textShadow: SHADOW }}>{text}</div>
        <div style={{ width: 160, height: 8, background: GOLD, marginTop: 40 }} />
        {handle ? <div style={{ ...sub, marginTop: 28, fontWeight: 800 }}>@{handle}</div> : null}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
