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

ÇEŞİTLİLİK (çok önemli; videolar birbirine benzerse izleyici kaydırıyor ve YouTube seri üretim sanıyor):
- Hikâyedeki ilişkiyi son videolardan FARKLI seç. Dede/nine/anne son videolarda çok kullanıldıysa bu sefer başka biri olsun:
  baba, kardeş, öğretmen, komşu, yabancı biri, arkadaş, eş, evlat, işçi/esnaf, hayvan dostu, hemşire/doktor, şoför vb.
- Başlık kalıbını değiştir: son başlıklar "…neden hep…?" kalıbındaysa bu sefer başka bir kalıp kullan
  (itiraf: "Bunu kimseye anlatmadım", şaşırtıcı cümle: "Babam 20 yıl aynı otobüse bindi", "Son cümleyi bekle", rakam, alıntı vb.).
  Her başlığa 🥺 koyma; emojiyi ya hiç kullanma ya da farklı bir tane kullan.

Bu analizdeki niş için (${analysis.nis}) yeni ve özgün bir dikey video senaryosu yaz.
ÖNEMLİ: İzleyiciler ortalama 8-9 saniyede kaydırıp gidiyor. Video KISA ve SIKI olmalı:
- Toplam anlatım 55-75 kelime (25-32 saniye). Bunu AŞMA; her cümle ya merakı artırsın ya hikâyeyi ilerletsin, süs cümlesi yok.
- İlk cümle (en fazla 9 kelime) OLAYIN ORTASINDAN başlasın: izleyiciyi hemen somut bir sahnenin içine atsın ve bir merak düğümü bıraksın
  (örn. "Cenazesinde masasının çekmecesini açtım.", "Kapıyı açtığımda elinde benim eski mektubum vardı.", "O gün otobüste yanımda ağlayan adam babamdı.").
  "Dedem hep…", "Annem her gün…", "Küçükken…" gibi genel/özet girişler YASAK. "Merhaba", "bugün size" YASAK.
  Referanstaki "${analysis.kanca_teknigi}" tekniğini bu kurala uydurarak kullan.
- İkinci cümleden itibaren hemen olaya gir; arka plan anlatma.
- Vaat edilen cevabı/dönüşü EN SONDA ver (son sahneden hemen önce), ortada ipucu bırakıp merakı canlı tut.
- 5 ile 6 sahne; her sahne 1-2 kısa cümle.
- İLK SAHNE (hook) en önemli kare: heading, izleyicinin cevabını merak edeceği kısa ve çarpıcı bir soru ya da cümle olsun (en fazla 6 kelime).
  İlk sahnenin imageQuery'si mutlaka duygusal bir İNSAN YÜZÜ/portresi olsun (örn. "elderly woman portrait painting", "old man face portrait", "mother and child painting"); manzara, nesne ya da bina OLMASIN.
- Son sahne "outro": tek kısa vurgu cümlesi + tam olarak "Bunu bilmeyen birine gönder, her gün yeni bir hikâye için takip et." Outro heading'i yorum yaptıracak kısa bir soru olsun.

Sahne türleri: "hook" (heading zorunlu), "date" (year zorunlu; sadece konuda gerçekten önemli bir yıl/sayı varsa), "image" (görsel eşliğinde anlatım), "fact" (çarpıcı tek bilgi, heading zorunlu), "quote" (sadece kaynağı kesin alıntı), "outro".
HER sahneye Wikimedia Commons'ta aranacak İngilizce, 3-5 kelimelik bir imageQuery yaz (sahnenin arka planı olacak). Sorgu, O SAHNEDE anlatılanı görsel olarak betimlesin: kim + ne yapıyor/nasıl + gerekirse ortam ve 'painting' ya da 'photograph' (örn. 'boy reading book to old man painting', 'old woman sewing by window painting', 'snowy village house winter photograph'). Soyut kavram (sevgi, fedakârlık) yazma, görünen şeyi yaz.

JSON:
{
  "title": "video başlığı",
  "coverTitle": "kapakta büyük yazılacak, merak uyandıran 3-6 kelime",
  "caption": "Instagram açıklaması: ilk satır merak uyandıran tek cümle; ardından 1-2 cümle; sonra yorumlarda cevaplanacak bir soru; sonra \\"Bunu bilmeyen bir arkadaşına gönder 📩\\"; en sonda konuya özel TAM OLARAK 5 Türkçe hashtag",
  "sabitYorum": "videonun altına kanal sahibinin sabitleyeceği yorum: izleyicinin kendi hikâyesini anlatmaya davet eden kısa, samimi bir soru (1-2 cümle, sonunda bir emoji)",
  "youtubeTitle": "YouTube Shorts başlığı: merak uyandıran, en fazla 70 karakter, sonunda #shorts; yukarıdaki çeşitlilik kuralına uy",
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
