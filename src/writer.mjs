import path from 'node:path';
import { askJson, env, readJson, writeJson, DATA_DIR, log } from './lib.mjs';

const TOPICS_FILE = path.join(DATA_DIR, 'topics.json');

const SYSTEM = `Sen Türkçe tarih içerikleri üreten deneyimli bir senaristsin.
Instagram Reels için 35-55 saniyelik, dikey, hızlı akan, merak uyandıran videolar yazıyorsun.
Kurallar:
- Yalnızca tarihçilerin genel kabul ettiği, kaynakla doğrulanabilir bilgiler kullan. Emin olmadığın sayı, tarih veya alıntıyı kullanma.
- Efsane ya da tartışmalı bir anlatıysa bunu açıkça "rivayete göre" gibi ifadelerle belirt.
- Güncel siyasete, etnik ya da dini gruplar arası gerilime dokunan konulardan kaçın.
- Dil sade, akıcı ve doğal Türkçe olsun; seslendirileceği için kısaltma ve parantez kullanma, sayıları okunduğu gibi yaz (örneğin "bin dört yüz elli üç").
- Yanıtı yalnızca istenen JSON biçiminde ver.`;

/** Daha önce işlenmemiş yeni bir konu bulur. */
export async function pickTopic() {
  const used = readJson(TOPICS_FILE, []);
  const recent = used.slice(-150).map((t) => `- ${t}`).join('\n') || '(henüz yok)';
  const idea = await askJson({
    model: env('SCRIPT_MODEL', 'sonnet'),
    system: SYSTEM,
    prompt: `Instagram Reels için yeni bir tarih videosu konusu öner.
Türkiye'den bir izleyicinin ilgisini çekecek; dünya tarihi, Osmanlı, Anadolu, antik çağ, bilim ve keşif tarihi, ilginç olaylar arasından çeşitlendir.
Konu dar ve somut olsun (tek olay, tek kişi, tek nesne ya da tek bir "neden" sorusu).

Daha önce yapılan konular (bunları ve çok benzerlerini tekrar etme):
${recent}

JSON: {"title": "kısa çarpıcı başlık", "angle": "videonun ana fikri ve kancası, bir iki cümle"}`,
  });
  return idea;
}

export function rememberTopic(title) {
  const used = readJson(TOPICS_FILE, []);
  used.push(title);
  writeJson(TOPICS_FILE, used);
}

/** Konuyu sahnelere bölünmüş senaryoya çevirir. */
export async function writeScript(idea) {
  return askJson({
    model: env('SCRIPT_MODEL', 'sonnet'),
    system: SYSTEM,
    prompt: `Konu: ${idea.title}
Ana fikir: ${idea.angle}

6 ile 9 arası sahneden oluşan bir Reels senaryosu yaz. Toplam anlatım 90-140 kelime olsun.
İlk sahne ilk 2 saniyede izleyiciyi yakalayan bir kanca olsun. Son sahne merak bırakan kısa bir kapanış ve "takip et" çağrısı olsun.

Sahne türleri:
- "hook": büyük başlık ekranı (heading zorunlu)
- "date": büyük bir yıl ya da tarih öne çıkar (year zorunlu, örn "1453")
- "image": tarihi bir görsel eşliğinde anlatım (imageQuery zorunlu)
- "fact": çarpıcı tek bir bilgi (heading zorunlu)
- "quote": kısa ve kaynağı belli bir alıntı (heading alıntı, sub kimin söylediği). Kaynağı belli değilse bu türü kullanma.
- "outro": kapanış

En az 3 sahne "image" olsun. HER sahneye (türü ne olursa olsun) bir imageQuery yaz; bu görsel sahnenin arka planı olacak.
imageQuery, Wikimedia Commons'ta arama yapmak için İNGİLİZCE, 2-4 kelimelik, somut ve yaygın bir ifade olsun (örn. "Hagia Sophia engraving", "Suleiman the Magnificent portrait"). Telif riski olmasın diye eski gravür, tablo, harita, fotoğraf gibi şeyler ara.

JSON:
{
  "title": "video başlığı",
  "caption": "Instagram açıklaması: 2-3 cümle, sonunda 5-8 Türkçe hashtag",
  "scenes": [
    {"type": "hook|date|image|fact|quote|outro", "narration": "seslendirilecek metin", "heading": "ekranda büyük yazı, en fazla 6 kelime", "sub": "isteğe bağlı küçük yazı", "year": "isteğe bağlı", "imageQuery": "zorunlu, İngilizce"}
  ],
  "sources": ["bilginin doğrulanabileceği kaynaklar: ansiklopedi maddeleri, kitaplar"]
}`,
  });
}

/** İkinci bir model senaryoyu doğrular, düzeltir ve notlar ekler. */
export async function factCheck(script) {
  const result = await askJson({
    model: env('FACTCHECK_MODEL', 'opus'),
    system: `Sen titiz bir tarih editörüsün. Sana verilen Reels senaryosundaki her iddiayı kontrol edersin.
Yanlış ya da şüpheli bilgiyi düzeltir veya çıkarırsın, tartışmalı olanı "rivayete göre" gibi yumuşatırsın.
Senaryonun yapısını ve JSON biçimini korursun. Yanıtı yalnızca JSON olarak verirsin.`,
    prompt: `Senaryo:
${JSON.stringify(script, null, 2)}

Şu JSON'u döndür:
{
  "confidence": "yuksek|orta|dusuk",
  "notes": ["yaptığın her düzeltme ya da insan editörün kontrol etmesi gereken her nokta, kısa"],
  "script": { ...düzeltilmiş senaryo, aynı alanlarla... }
}`,
  });
  return result;
}
