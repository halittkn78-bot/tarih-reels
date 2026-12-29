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
- Yanıtı yalnızca istenen SESLENDİRME DUYGUSU: Her sahneye "ton" alanı yaz (İngilizce, 2-4 kelime). Anlatıcı tok ve ciddi sesini korur ama o sahneyi bu duyguyla okur; cümlenin anlamına göre seç:
merak uyandıran giriş → "intriguing, mysterious"; savaş/çatışma → "tense, intense"; zafer → "proud, powerful"; bir hükümdarın son sözleri ya da ölüm → "grave, quiet"; şaşırtıcı bilgi → "surprised, emphatic"; son cümle → "calm, reflective". Abartma; aynı tonu üst üste tekrar etme.

JSON biçiminde ver.`;

/** Daha önce işlenmemiş yeni bir konu bulur. */
export async function pickTopic() {
  const used = readJson(TOPICS_FILE, []);
  const recent = used.slice(-150).map((t) => `- ${t}`).join('\n') || '(henüz yok)';
  const idea = await askJson({
    model: env('SCRIPT_MODEL', 'sonnet'),
    system: SYSTEM,
    prompt: `Instagram Reels için yeni bir tarih videosu konusu öner.
Her video tarihte NAM SALMIŞ, herkesin adını bildiği ünlü bir kişiyi anlatsın.
ÖNCELİK TÜRK TARİHİ: Videoların büyük çoğunluğu (yaklaşık 10 videodan 9'u) Türk ve Türk-İslam tarihinden olsun.
Türk tarihinden örnek kişiler: Fatih Sultan Mehmet, Kanuni Sultan Süleyman, Yavuz Sultan Selim, Osman Gazi, Orhan Gazi, Murad Hüdavendigar,
Yıldırım Bayezid, Çelebi Mehmed, II. Murad, II. Bayezid, IV. Murad, II. Abdülhamid, Kösem Sultan, Hürrem Sultan, Mimar Sinan,
Barbaros Hayreddin Paşa, Turgut Reis, Piri Reis, Sokullu Mehmed Paşa, Evliya Çelebi, Kâtip Çelebi, Akşemseddin, Ulubatlı Hasan,
Alparslan, Melikşah, Tuğrul Bey, Kılıç Arslan, Sultan Sencer, Mete Han, Bilge Kağan, Kül Tigin, Tonyukuk, Attila, Emir Timur, Babür Şah,
Gazneli Mahmud, Baybars, Ertuğrul Gazi, Nasreddin Hoca, Yunus Emre, Hacı Bektaş-ı Veli, Mevlana ve benzerleri.
Yalnızca ara sıra (10 videoda 1) dünya tarihinden bir isim (Büyük İskender, Napolyon, Sezar vb.) seç.
Son yapılan konulara bak: son birkaç video dünya tarihindense mutlaka Türk tarihinden seç.

Kurallar:
- Kişiyi genel hatlarıyla anlatma; hayatından TEK, somut, az bilinen ve çarpıcı bir olay, alışkanlık, karar ya da hikâye seç
  (örn. "Fatih'in İstanbul'dan önce yaptığı gizli hazırlık", "Timur'un Ankara Savaşı öncesi Bayezid'e mektubu").
- Aynı kişi tekrar gelebilir ama daha önce işlenen açıyı tekrar etme; art arda aynı kişiyi seçme.
- Güncel siyasete ve etnik/dini gerginliğe dokunan açılardan kaçın; kişiyi övme ya da yerme, olayı anlat.

Daha önce yapılan konular (bunları ve çok benzerlerini tekrar etme):
${recent}

JSON: {"title": "kısa çarpıcı başlık (kişinin adı geçsin)", "person": "kişinin adı", "angle": "videonun ana fikri ve kancası, bir iki cümle"}`,
  });
  return idea;
}

export function rememberTopic(title) {
  const used = readJson(TOPICS_FILE, []);
  used.push(title);
  writeJson(TOPICS_FILE, used);
}

/** Konuyu sahnelere bölünmüş senaryoya çevirir. */
export async function writeScript(idea, style = null) {
  return askJson({
    model: env('SCRIPT_MODEL', 'sonnet'),
    system: SYSTEM,
    prompt: `Konu: ${idea.title}
Ana fikir: ${idea.angle}
${style ? `
TARZ ÖRNEĞİ: Beğenilen bir tarih videosunun anlatım tarzı aşağıda. İÇERİĞİNİ ya da cümlelerini KOPYALAMA; yalnızca tonunu, temposunu ve kanca tekniğini örnek al:
${JSON.stringify(style, null, 2)}
` : ''}
5 ile 7 arası sahneden oluşan bir Reels senaryosu yaz. Toplam anlatım 65-80 kelime olsun (ağır ve tok anlatımla yaklaşık 40-50 saniye; 80 kelimeyi ASLA geçme); izleyici sonuna kadar izlesin diye gereksiz cümle olmasın.

KANCA (ilk sahne, en önemli kısım):
- İlk cümle en fazla 10 kelime olsun ve izleyiciyi kaydırmaktan alıkoysun.
- İSİM SONDA (bu hesapta en çok izlenen video böyleydi: "Rehin düşen bir genç…" diye başlayıp sonunda Jül Sezar çıktı):
  Kişinin adını ilk cümlede ve ilk sahnenin heading'inde VERME. Onu tanıtan şaşırtıcı bir olayla/detayla başla
  ("Korsanlara rehin düşen bir genç…", "Babası onu tahttan indirmek istedi…"), adı ancak videonun son üçte birinde açıkla.
  Kapak yazısı (coverTitle) da adı vermeden merak uyandırsın. İlk sahnenin görseli yine o kişinin portresi/heykeli olabilir.
- 7-9. saniye civarına yeni bir merak cümlesi koy ("Ama asıl şaşırtıcı olan sonradan oldu.") ki izleyici ilk saniyelerden sonra kaydırmasın.
- Şu kalıplardan birini kullan: şaşırtıcı bir iddia ("Osmanlı'da bir padişah ... yaptı"), merak boşluğu bırakan bir soru ("... neden hâlâ çözülemedi?"), ya da yanlış bilinen bir şeyi düzelten cümle ("Herkes ... sanır, ama ...").
- "Merhaba", "bugün size", "biliyor muydunuz" gibi yavaş girişler YASAK. Konu adını sıradan bir başlık gibi söyleme.
- Kancanın cevabını hemen verme; cevabı videonun son üçte birinde ver ki izleyici sonuna kadar kalsın.

İÇERİK: Her sahne bir öncekinden merak devralsın. En şaşırtıcı, "bunu arkadaşıma göndermeliyim" dedirtecek bilgiyi sona yakın koy.

KAPANIŞ (son sahne, tür "outro"): Seslendirme YALNIZCA tek bir döngü cümlesi olsun: ilk cümleye geri bağlansın, izleyici başa sardığında anlam tamamlansın (örn. başta "Korsanlara rehin düşen bir genç…", sonda "…ve o rehine, Jül Sezar'dı."). "Gönder", "takip et" gibi çağrıları SESLENDİRME; ekranda zaten yazıyor. Video bu cümleyle bitsin. Outro'nun heading'i izleyicinin yorum yapmak isteyeceği kısa bir soru olsun (en fazla 6 kelime).

Sahne türleri:
- "hook": büyük başlık ekranı (heading zorunlu)
- "date": büyük bir yıl ya da tarih öne çıkar (year zorunlu, örn "1453")
- "image": tarihi bir görsel eşliğinde anlatım (imageQuery zorunlu)
- "fact": çarpıcı tek bir bilgi (heading zorunlu)
- "quote": kısa ve kaynağı belli bir alıntı (heading alıntı, sub kimin söylediği). Kaynağı belli değilse bu türü kullanma.
- "outro": kapanış

En az 3 sahne "image" olsun. HER sahneye (türü ne olursa olsun) bir imageQuery yaz; bu görsel sahnenin arka planı olacak.
imageQuery, Wikimedia Commons'ta arama yapmak için İNGİLİZCE, 3-5 kelimelik, O SAHNEDE anlatılanı görsel olarak betimleyen somut bir ifade olsun (örn. sahne Fatih'i anlatıyorsa "Mehmed the Conqueror portrait", kuşatmayı anlatıyorsa "Siege of Constantinople 1453 painting", gemileri anlatıyorsa "Ottoman ships overland painting"). Telif riski olmasın diye eski gravür, tablo, harita, fotoğraf gibi şeyler ara.

JSON:
{
  "title": "video başlığı",
  "coverTitle": "Reels kapağında büyük yazılacak, merak uyandıran 3-6 kelimelik başlık (soru olabilir)",
  "caption": "Instagram açıklaması: ilk satır merak uyandıran tek cümle; ardından 1-2 cümle; sonra izleyiciye yorumlarda cevaplayacağı bir soru; sonra \"Bunu bilmeyen bir arkadaşına gönder 📩\"; en sonda TAM OLARAK 5 hashtag (Instagram en fazla 5'e izin veriyor): #tarih, #tarihinarkasi, ve videonun konusuna özel 3 Türkçe hashtag (kişi, yer ya da olay adı, örn. #pirireis #osmanlı)",
  "scenes": [
    {"type": "hook|date|image|fact|quote|outro", "narration": "seslendirilecek metin", "ton": "zorunlu, İngilizce 2-4 kelime: bu sahnenin okunuş duygusu", "heading": "ekranda büyük yazı, en fazla 6 kelime", "sub": "isteğe bağlı küçük yazı", "year": "isteğe bağlı", "imageQuery": "zorunlu, İngilizce"}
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
