#!/usr/bin/env python3
"""
Anlatım sesindeki her kelimenin zamanını bulur (faster-whisper) ve senaryodaki kelimelerle eşleştirir.

Kullanım: python3 src/align.py <ses.wav> <sahneler.json> <çıktı.json>
  sahneler.json: ["1. sahnenin anlatımı", "2. sahnenin anlatımı", ...]
  çıktı.json:   {"sahneler": [{"start": sn, "end": sn, "words": [{"w": "kelime", "start": sn, "end": sn}, ...]}, ...]}

Konuşma tanıma kelimeleri biraz farklı yazabilir; bu yüzden senaryodaki kelimeler esas alınır, tanınan
kelimeler yalnızca zaman için kullanılır. Eşleşmeyen kelimelerin zamanı komşularından doldurulur.
"""
import difflib
import json
import re
import sys

TR = str.maketrans('ÇĞİIÖŞÜçğıöşüÂâÎîÛû', 'cgiiosucgiosuaaiiuu')


def norm(w):
    return re.sub(r'[^a-z0-9]', '', w.translate(TR).lower())


def hizala(script_words, rec):
    """script_words: [str]; rec: [(word, start, end)] -> her senaryo kelimesi için (start, end)."""
    a = [norm(w) for w in script_words]
    b = [norm(w) for w, _, _ in rec]
    times = [None] * len(a)
    sm = difflib.SequenceMatcher(None, a, b, autojunk=False)
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == 'equal':
            for k in range(i2 - i1):
                times[i1 + k] = (rec[j1 + k][1], rec[j1 + k][2])
        elif tag == 'replace' and j2 > j1:
            # Farklı yazılmış kelimeler: tanınan bölümün süresini senaryo kelimelerine paylaştır
            t0, t1 = rec[j1][1], rec[j2 - 1][2]
            n = i2 - i1
            for k in range(n):
                times[i1 + k] = (t0 + (t1 - t0) * k / n, t0 + (t1 - t0) * (k + 1) / n)
    # Boşlukları komşulardan doldur
    son_bitis = 0.0
    for i in range(len(times)):
        if times[i] is None:
            sonraki = next((times[j][0] for j in range(i + 1, len(times)) if times[j]), None)
            bas = son_bitis
            bit = sonraki if sonraki is not None else bas + 0.3
            # aynı boşluktaki ardışık eksikleri eşit böl
            eksik = 1
            while i + eksik < len(times) and times[i + eksik] is None:
                eksik += 1
            adim = max(0.05, (bit - bas) / eksik)
            for k in range(eksik):
                times[i + k] = (bas + adim * k, bas + adim * (k + 1))
        son_bitis = times[i][1]
    return times


def wav_oku(yol):
    import wave
    import numpy as np
    with wave.open(yol, 'rb') as w:
        kanal, gen, hiz, n = w.getnchannels(), w.getsampwidth(), w.getframerate(), w.getnframes()
        veri = w.readframes(n)
    if gen != 2:
        raise SystemExit(f'Beklenmeyen WAV biçimi ({gen * 8} bit)')
    x = np.frombuffer(veri, dtype='<i2').astype(np.float32) / 32768.0
    if kanal > 1:
        x = x.reshape(-1, kanal).mean(axis=1)
    if hiz != 16000:
        hedef = np.arange(0, len(x) / hiz, 1 / 16000)
        x = np.interp(hedef, np.arange(len(x)) / hiz, x).astype(np.float32)
    return x


def main():
    wav, sahne_dosya, cikti = sys.argv[1:4]
    sahneler = json.load(open(sahne_dosya, encoding='utf-8'))
    from faster_whisper import WhisperModel  # yalnızca gerçek çalıştırmada gerekir

    model = WhisperModel('small', device='cpu', compute_type='int8')
    # Sesi kendimiz okuyup 16 kHz'e çeviriyoruz (faster-whisper'ın kendi çözücüsü bazı PyAV sürümleriyle çalışmıyor)
    segments, _ = model.transcribe(wav_oku(wav), language='tr', word_timestamps=True, beam_size=1, vad_filter=False,
                                   initial_prompt=' '.join(sahneler)[:800])
    rec = [(w.word.strip(), w.start, w.end) for s in segments for w in (s.words or []) if w.word.strip()]
    if not rec:
        raise SystemExit('Konuşma tanınamadı')

    words, sahne_no = [], []
    for i, metin in enumerate(sahneler):
        for w in metin.split():
            words.append(w)
            sahne_no.append(i)
    times = hizala(words, rec)

    out = []
    for i in range(len(sahneler)):
        idx = [k for k, s in enumerate(sahne_no) if s == i]
        if not idx:
            out.append({'start': out[-1]['end'] if out else 0, 'end': out[-1]['end'] if out else 0, 'words': []})
            continue
        out.append({
            'start': times[idx[0]][0], 'end': times[idx[-1]][1],
            'words': [{'w': words[k], 'start': round(times[k][0], 3), 'end': round(times[k][1], 3)} for k in idx],
        })
    json.dump({'sahneler': out, 'tanınan': len(rec)}, open(cikti, 'w', encoding='utf-8'), ensure_ascii=False)
    print(f'Hizalandı: {len(words)} kelime, {len(rec)} tanınan')


if __name__ == '__main__':
    main()
