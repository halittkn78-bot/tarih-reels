#!/usr/bin/env python3
"""
Telifsiz fon müziği besteler (her video için farklı ton ve akor dizisi).

Kullanım: python3 src/music.py <çıktı.wav> <süre_sn> <duygusal|epik> [tohum]

- duygusal: yumuşak piyano benzeri arpejler + sıcak pad, minör tonda, yavaş
- epik:     derin drone + geniş yaylı benzeri pad + uzak davul vuruşları, tarih videoları için
Ses anlatımın altında kalacak şekilde sessizce karıştırılır (Remotion'da ayrıca kısılır).
"""
import sys
import wave

import numpy as np

SR = 44100


def nota(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def zarf(n, atak, birakma):
    e = np.ones(n)
    a = min(n, int(atak * SR))
    r = min(n - a, int(birakma * SR))
    if a:
        e[:a] = np.linspace(0, 1, a)
    if r:
        e[n - r:] = np.linspace(1, 0, r)
    return e


def pad(freqs, sure, ses=0.12):
    n = int(sure * SR)
    t = np.arange(n) / SR
    s = np.zeros(n)
    for f in freqs:
        for detune in (-0.12, 0.0, 0.12):  # hafif koro etkisi
            ff = f * 2 ** (detune / 12)
            s += np.sin(2 * np.pi * ff * t) + 0.25 * np.sin(2 * np.pi * 2 * ff * t)
    s *= zarf(n, sure * 0.35, sure * 0.35)
    return s / (len(freqs) * 3) * ses


def piyano(f, sure, ses=0.22):
    n = int(sure * SR)
    t = np.arange(n) / SR
    tini = sum(np.sin(2 * np.pi * f * k * t) * (0.6 ** (k - 1)) * np.exp(-t * (2.2 + k * 0.9)) for k in range(1, 6))
    return tini * zarf(n, 0.005, 0.2) * ses


def davul(sure=1.6, ses=0.35):
    n = int(sure * SR)
    t = np.arange(n) / SR
    f = 55 * np.exp(-t * 3)  # aşağı kayan perde
    faz = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(faz) * np.exp(-t * 3.2) * ses


def ekle(hedef, parca, baslangic):
    i = int(baslangic * SR)
    j = min(len(hedef), i + len(parca))
    if i < len(hedef):
        hedef[i:j] += parca[: j - i]


def yankı(s, gecikme=0.29, geri=0.35, adet=4):
    out = s.copy()
    d = int(gecikme * SR)
    for k in range(1, adet + 1):
        out[d * k:] += s[: len(s) - d * k] * (geri ** k)
    return out


def bestele(sure, mod, tohum):
    rng = np.random.default_rng(tohum)
    kok = int(rng.choice([57, 59, 60, 62, 64]))  # A, B, C, D, E minör civarı
    # Minör tonda sık kullanılan duygusal akor dizileri (derece, minör/majör)
    diziler = [[0, 8, 3, 10], [0, 5, 8, 7], [0, 3, 8, 10], [0, 8, 5, 7]]
    dizi = diziler[int(rng.integers(len(diziler)))]
    akor_sure = 4.0 if mod == 'duygusal' else 5.0
    n = int((sure + 2) * SR)
    s = np.zeros(n)
    zaman, i = 0.0, 0
    while zaman < sure + 1:
        d = dizi[i % len(dizi)]
        minor = d in (0, 5)
        k = kok + d - 12
        akor = [k, k + (3 if minor else 4), k + 7]
        ekle(s, pad([nota(m) for m in akor], akor_sure + 1.5, 0.10 if mod == 'duygusal' else 0.13), zaman)
        if mod == 'duygusal':
            arp = [akor[0] + 12, akor[1] + 12, akor[2] + 12, akor[1] + 24]
            adim = akor_sure / 8
            for b in range(8):
                ekle(s, piyano(nota(arp[(b * 3 + i) % 4]), 2.2), zaman + b * adim)
        else:
            ekle(s, pad([nota(k - 12)], akor_sure + 1.5, 0.16), zaman)  # derin drone
            ekle(s, davul(), zaman)
            if i % 2:
                ekle(s, davul(ses=0.2), zaman + akor_sure * 0.75)
        zaman += akor_sure
        i += 1
    s = yankı(s)
    s = s[: int(sure * SR)]
    s *= zarf(len(s), 1.0, 2.5)
    tepe = np.max(np.abs(s)) or 1
    s = s / tepe * 0.8
    # Açılış vuruşu: ilk saniyede dikkat çeken derin bir "bum" (videoda ilk saniye sesi yükseltilir)
    n = int(1.2 * SR)
    t = np.arange(n) / SR
    faz = 2 * np.pi * np.cumsum(np.linspace(62, 38, n)) / SR
    bum = np.sin(faz) * np.exp(-t * 3.5)
    rng = np.random.default_rng(tohum)
    tiz = rng.standard_normal(n) * np.exp(-t * 18) * 0.15
    vurus = (bum + tiz) * np.minimum(1, t / 0.004)
    vurus = vurus / (np.max(np.abs(vurus)) or 1)
    s[:n] = np.clip(s[:n] * 0.3 + vurus, -1, 1)
    return s.astype(np.float32)


def main():
    cikti, sure, mod = sys.argv[1], float(sys.argv[2]), sys.argv[3]
    tohum = int(sys.argv[4]) if len(sys.argv) > 4 else None
    s = bestele(sure, mod, tohum)
    pcm = (s * 32767).astype('<i2').tobytes()
    with wave.open(cikti, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm)
    print(f'Müzik: {mod}, {sure:.1f} sn')


if __name__ == '__main__':
    main()
