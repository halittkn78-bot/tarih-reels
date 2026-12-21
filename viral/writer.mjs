import { askJson, env } from '../src/lib.mjs';

const SYSTEM = `Sen viral kısa video (Reels/TikTok/Shorts) senaryoları yazan deneyimli bir Türk içerik üreticisisin.
Sana başarılı bir referans videonun analizi verilecek. Görevin: aynı konu alanında, aynı izleyiciyi hedefleyen,
aynı teknikleri (kanca türü, yapı, tempo, kapanış) kullanan ama İÇERİĞİ TAMAMEN ÖZGÜN bir video yazmak.
Kurallar:
- Referans videonun cümlelerini, sırasını ya da spesifik konusunu kopyalama; farklı bir alt konu seç.
- Yalnızca doğrulanabilir, doğru bilgiler kullan. Emin olmadığın sayı, tarih, alıntı kullanma; tıbbi/finansal tavsiye verme.
- Güncel siyaset, nefret, şiddet ve yetişkin içerikten kaçın.
- Hashtag'ler videoyu doğru anlatsın: video animasyon değil, gerçek görüntü/çizim üzerine anlatım; #animasyon, #animasyonhikaye, #gercekhikaye gibi videoyu yanlış tanıtan etiketler KULLANMA.
- Hikâye uydurmaysa (kurgu) bunu gizleme; "kurgu" alanını true yap.
- Metin seslendirilecek: sade, akıcı Türkçe; kısaltma ve parantez yok, sayıları okunduğu gibi yaz.
- Yanıtı yalnızca istenen JSON biçiminde ver.`;

export async function writeViralScript(analysis, usedTitles) {
  const used = usedTitles.slice(-100).map((t) => `- ${t}`).join('\n') || '(henüz yok)';
  return askJson({
    model: env('SCRIPT_MODEL', 'sonnet'),
    system: SYSTEM,
    prompt: `REFERANS VİDEO ANALİZİ:
${JSON.stringify(analysis, null, 2)}

Daha önce yapılan videolar (bunları ve çok benzerlerini tekrar etme):
${used}

Bu analizdeki niş için (${analysis.nis}) yeni ve özgün bir dikey video senaryosu yaz.
- Kanca: referanstaki "${analysis.kanca_teknigi}" tekniğini kullan; ilk cümle en fazla 10 kelime, kaydırmayı durdursun. "Merhaba", "bugün size" gibi yavaş girişler YASAK.
- Yapı ve tempo referansa benzesin ama toplam anlatım 85-115 kelime olsun (35-45 saniye).
- Kancanın cevabını sona yakın ver; en şaşırtıcı bilgi sona yakın olsun.
- 6 ile 8 sahne. Son sahne "outro": kısa son vurgu + tam olarak "Bunu bilmeyen birine gönder, devamı için takip et." Outro heading'i yorum yaptıracak kısa bir soru olsun.

Sahne türleri: "hook" (heading zorunlu), "date" (year zorunlu; sadece konuda gerçekten önemli bir yıl/sayı varsa), "image" (görsel eşliğinde anlatım), "fact" (çarpıcı tek bilgi, heading zorunlu), "quote" (sadece kaynağı kesin alıntı), "outro".
HER sahneye Wikimedia Commons'ta aranacak İngilizce, 2-4 kelimelik, somut, yaygın bir imageQuery yaz (sahnenin arka planı olacak).

JSON:
{
  "title": "video başlığı",
  "coverTitle": "kapakta büyük yazılacak, merak uyandıran 3-6 kelime",
  "caption": "Instagram açıklaması: ilk satır merak uyandıran tek cümle; ardından 1-2 cümle; sonra yorumlarda cevaplanacak bir soru; sonra \\"Bunu bilmeyen bir arkadaşına gönder 📩\\"; en sonda konuya özel TAM OLARAK 5 Türkçe hashtag",
  "youtubeTitle": "YouTube Shorts başlığı: merak uyandıran, en fazla 70 karakter, sonunda #shorts",
  "youtubeDescription": "YouTube açıklaması: 2-3 cümle özet, sonra bir yorum sorusu, en sonda 3-5 hashtag (#shorts dahil)",
  "scenes": [
    {"type": "hook|date|image|fact|quote|outro", "narration": "seslendirilecek metin", "heading": "ekranda büyük yazı, en fazla 6 kelime", "sub": "isteğe bağlı", "year": "isteğe bağlı", "imageQuery": "zorunlu, İngilizce"}
  ],
  "kurgu": true ya da false (anlatılan hikâye uydurma bir hikâyeyse true, gerçek bilgilere dayanıyorsa false),
  "sources": ["bilgilerin doğrulanabileceği kaynaklar"]
}`,
  });
}

export async function factCheckViral(script) {
  return askJson({
    model: env('FACTCHECK_MODEL', 'sonnet'),
    system: `Sen titiz bir doğrulama editörüsün. Kısa video senaryosundaki her iddiayı kontrol edersin.
Yanlış ya da şüpheli bilgiyi düzeltir veya çıkarırsın, emin olunamayanı yumuşatırsın. Yapıyı ve JSON biçimini korursun. Yalnızca JSON döndürürsün.`,
    prompt: `Senaryo:
${JSON.stringify(script, null, 2)}

Şu JSON'u döndür:
{
  "confidence": "yuksek|orta|dusuk",
  "notes": ["her düzeltme ya da kontrol edilmesi gereken nokta, kısa"],
  "script": { ...düzeltilmiş senaryo, aynı alanlarla... }
}`,
  });
}
