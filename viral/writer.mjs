import fs from 'node:fs';
import path from 'node:path';
import { askJson, env, ROOT } from '../src/lib.mjs';

// Kanalın gerçek sonuçları: hangi videolar tuttu, hangileri tutmadı (günlük rapordan)
function performans() {
  try {
    const son = JSON.parse(fs.readFileSync(path.join(ROOT, 'stats', 'data', 'son.json'), 'utf8'));
    const kanal = son.kanallar.find((k) => k.handle === env('VIRAL_INSTAGRAM_HANDLE', 'birdakikalikhikayel')) || son.kanallar[0];
    const yas = (v) => (Date.parse(son.tarih) - Date.parse(v.publishedAt)) / 3600e3;
    const olgun = kanal.videos.filter((v) => yas(v) >= 6).sort((a, b) => b.views - a.views);
    if (olgun.length < 2) return '';
    const en = olgun[0].views;
    const tuttu = olgun.filter((v) => v.views >= en * 0.5).slice(0, 5);
    const tutmadi = olgun.filter((v) => v.views < en * 0.2).slice(0, 5);
    const satir = (v) => `- "${v.title.replace(/\s*#shorts/i, '')}" — ${v.views} izlenme`;
    return `KANALIN GERÇEK SONUÇLARI (en önemli bölüm; buna göre yaz):
TUTANLAR:
${tuttu.map(satir).join('\n')}
${tutmadi.length ? `TUTMAYANLAR:\n${tutmadi.map(satir).join('\n')}\n` : ''}Tutanların ortak formülünü (konu türü, başlık kalıbı, duygusal dönüş) koru; tutmayanlara benzeyen konu ve tondan uzak dur.
Ama aynı kişi + aynı nesneyi tekrar etme: formül aynı, hikâye yeni olsun.
`;
  } catch {
    return '';
  }
}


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

export async function writeViralScript(analysis, usedTitles, siradaki = '', ekBlok = '') {
  const used = usedTitles.slice(-100).map((t) => `- ${t}`).join('\n') || '(henüz yok)';
  const sonBaslar = [...new Set(usedTitles.slice(-4).map((t) => t.split(/\s+/)[0]))].join(', ');
  return askJson({
    model: env('SCRIPT_MODEL', 'sonnet'),
    system: SYSTEM,
    prompt: `REFERANS VİDEO ANALİZİ:
${JSON.stringify(analysis, null, 2)}

Daha önce yapılan videolar (bunları ve çok benzerlerini tekrar etme):
${used}

${ekBlok}
${siradaki ? `ÖNCEDEN DUYURULDU: Bir önceki videonun sonunda izleyicilere "Sıradaki hikâye: ${siradaki}" diye söz verildi. Bu videonun konusu MUTLAKA bu olsun ve başlık bu soruyla (aynı ya da çok yakın kelimelerle) başlasın.\n` : ''}
${performans()}
SESLENDİRME DUYGUSU: Her sahneye "ton" alanı yaz (İngilizce, 2-4 kelime). Anlatıcı o sahneyi bu duyguyla okur; cümlenin anlamına göre seç:
merak → "curious, intrigued"; garip detay → "puzzled, slightly suspicious"; yakalama anı → "tense, excited"; fısıltı/sır → "whispering, secretive"; gerçeğin ortaya çıkışı → "emotional, voice breaking"; son cümle → "soft, quiet, tearful". Aynı tonu üst üste tekrar etme.

KONU SEÇİMİ (çok önemli): Konu HERKESİN hayatında olan, popüler ve tanıdık bir nesne ya da alışkanlık etrafında olsun: ekmek, çay, gazete, telefon, ayakkabı, mont, harçlık, okul çantası, yemek tabağı, otobüs bileti, bayram harçlığı, düğün, doğum günü, karne günü gibi.
Az bilinen, uzak ya da özel durumlar (koltuk değneği, kantin kavanozu, nadir meslek aletleri) SEÇME. Başlıktaki soru ilk okumada anlaşılsın; izleyici kaydırmadan önce "bu benim de başıma geldi / bunu biliyorum" demeli.
Kişi de tanıdık olsun: anne, baba, dede, nine, abla, abi, öğretmen, komşu, bakkal, fırıncı, otobüs şoförü gibi.

ALTIN ŞABLON (kanalın en iyi tutan videosu "Fırıncı", izleyicilerin ortalama %72'si izledi). Her senaryoyu bu vuruş sırasıyla kur, ama konu/kişi/nesne tamamen yeni olsun:
1) SORU (≈3 sn): Gündelik, somut ve fiziksel olarak tuhaf bir detay soru olarak. → "Fırıncı neden bana hep yamuk ekmek verirdi?"
2) TUHAFLAŞTIRMA (≈3 sn): Durumu daha da garipleştiren ikinci bir davranış (çoğunlukla bir ret/inat). → "'Bu satılmaz' der, para da almazdı."
3) SUÇÜSTÜ (≈4 sn): "Ama bir gün…" ile anlatıcı onu bunu BİLEREK yaparken yakalar. → "Ama bir sabah onu, hamuru bilerek yamulturken gördüm."
4) SIR / TEK CÜMLE DİYALOG (≈5 sn): Yakalanan kişi kısa, fısıltılı bir cümle söyler; bir sır ya da yasak içerir. → "Şaşkınca baktım. Fırıncı kızardı ve fısıldadı: 'Sakın annene söyleme.'"
5) ÇÖZÜM (≈8 sn): "Yıllar sonra öğrendim:" + iyiliğin ASIL nedeni; mümkünse birinin onurunu/gururunu korumak gibi ikinci bir katman. → "Paramız yoktu, annem de sadaka kabul etmezdi. Yamuk ekmek, onu utandırmadan bizi doyurmanın yoluymuş."
6) DÖNGÜ (≈3 sn): Başlıktaki tuhaf detayı cevapla tekrar eden tek cümle. → "İşte bu yüzden ekmeğimiz hep yamuktu."
Toplam 60-72 kelime, 6 sahne. Görseller: 1) yüz yakın plan, 2-3) eller/nesne detay çekimi (ör. hamur yoğuran eller), 4) şaşırmış ya da duygulu bir yüz, 5) duygusal bir anne/aile fotoğrafı.

KAZANAN FORMÜL (kanalda 1000+ izlenme alan videoların ortak noktası):
- Sevilen birinin (dede, nine, anne, baba, abla, öğretmen, komşu, esnaf, yabancı biri…) her gün tekrarladığı küçük, tuhaf bir alışkanlığı ya da gizemi
  → sonunda bunun aslında anlatıcı için yapılmış gizli bir fedakârlık olduğu ortaya çıkar.
- Başlık bu gizemi soru olarak sorar: "X neden hep …?" / "X her gün neden …?" kalıbı çalışıyor; kullanmaktan çekinme.
- Gerilim/korku/polisiye tonu (örn. kapıları kilitleyen şoför) bu kanalda TUTMADI; kullanma.
ÇEŞİTLİLİK: Başlık, son videoların başladığı kelimeyle (${sonBaslar || '-'}) BAŞLAMASIN; kişi de son videolardakiyle aynı olmasın (art arda iki "Babam…" olmaz). YouTube birbirine çok benzeyen art arda videoları dağıtmayabiliyor.
Formül sabit kalsın ama kişi ve gizemli nesne/alışkanlık son videolardan FARKLI olsun (omuz, iğne, ayakkabı kullanıldı; yenisini bul).
Emojiyi her başlığa koyma; bazen hiç koyma.

Bu analizdeki niş için (${analysis.nis}) yeni ve özgün bir dikey video senaryosu yaz.
ÖNEMLİ: İzleyiciler ortalama 8-9 saniyede kaydırıp gidiyor. Video KISA ve SIKI olmalı:
- Toplam anlatım 55-75 kelime (25-32 saniye). Bunu AŞMA; her cümle ya merakı artırsın ya hikâyeyi ilerletsin, süs cümlesi yok.
- İlk cümle (en fazla 9 kelime) OLAYIN ORTASINDAN başlasın: izleyiciyi hemen somut bir sahnenin içine atsın ve bir merak düğümü bıraksın
  (örn. "Cenazesinde masasının çekmecesini açtım.", "Kapıyı açtığımda elinde benim eski mektubum vardı.", "O gün otobüste yanımda ağlayan adam babamdı.").
  "Dedem hep…", "Annem her gün…", "Küçükken…" gibi genel/özet girişler YASAK. "Merhaba", "bugün size" YASAK.
  Referanstaki "${analysis.kanca_teknigi}" tekniğini bu kurala uydurarak kullan.
- İLK SAHNE en fazla 2,5 saniye sürsün (tek cümle). İkinci sahneden itibaren hemen olaya gir; arka plan anlatma.
- İKİNCİ SAHNE (3-8. saniye) kritik: Kanalın verisine göre izleyicilerin %40'ı tam burada, ilk soru bittiğinde kaydırıyor.
  İkinci cümle gerilimi HEMEN artırsın: soruyu daha da tuhaflaştıran yeni, somut ve şaşırtıcı bir detay versin, cevabı ASLA vermesin.
  Arka plan, tanıtım, "o yıllarda…" gibi yavaş girişler YASAK. Örn. "Öğretmenim her gün fazladan simit alırdı." → "Ama o simidi hiç yemezdi, çantasında saklardı."
  İkinci sahne en fazla 2-3 saniye (tek kısa cümle) sürsün.
- İzleyicilerin %40'ı ilk 8-10 saniyede kaydırıyor: 7-9. saniye civarına (2. ya da 3. sahne) yeni bir merak kancası koy
  (örn. "Ama bir gün çekmecede başka bir şey buldum.", "Asıl sebebini yıllar sonra öğrendim."). Cevabı hâlâ verme.
- DÖNGÜ: Son vurgu cümlesi, videonun ilk cümlesine/başlıktaki soruya geri bağlansın; izleyici başa sardığında anlam tamamlansın (tekrar izlenme kazandırır).
- Vaat edilen cevabı/dönüşü EN SONDA ver (son sahneden hemen önce), ortada ipucu bırakıp merakı canlı tut.
- 5 ile 6 sahne; her sahne 1-2 kısa cümle.
- İLK SAHNE (hook) en önemli kare: heading, KİŞİYLE BAŞLAYAN merak sorusu olsun (en fazla 7 kelime) ve başlıktaki soruyla aynı olsun.
  Kişiyi ASLA atma: "Dayım gazeteyi neden ters tutardı?", "Fırıncı neden hep yamuk ekmek verirdi?" DOĞRU; "Biletimi neden hiç yırtmazdı?", "Değneğimi neden her ay alırdı?" YANLIŞ (kim olduğu belli değil, izleyici kaydırıyor — kanal verisi: kişili sorular %40+, kişisiz sorular %21-26 tuttu).
  İlk sahnenin görseli de o kişiyi göstersin (örn. otobüs şoförü sorusunda bir otobüs şoförünün yüzü).
- İLK SAHNENİN SESLENDİRMESİ, heading ile AYNI cümle olsun (kelimesi kelimesine). Ekranda yazan soruyu anlatıcı da ilk saniyede söyler; göz ve kulak aynı merakı yakalar. Örn. heading "Komşu teyze tuzu neden bana sorardı?" → narration "Komşu teyze tuzu neden hep bana sorardı?" (en fazla 1-2 kelime fark olabilir). Başına "Hiç düşündünüz mü", "Size bir hikâye anlatayım" gibi dolgu koyma.
  İlk sahnenin imageQuery'si mutlaka duygusal bir İNSAN YÜZÜ yakın plan FOTOĞRAFI olsun (örn. "elderly woman face close up photograph", "old man smiling portrait photograph", "mother hugging child photograph"); manzara, nesne ya da bina OLMASIN.
- Son sahne "outro": seslendirmesi YALNIZCA döngü cümlesi olsun (ilk cümleye/başlıktaki soruya bağlanan kısa vurgu cümlesi); "takip et", "gönder" gibi çağrıları SESLENDİRME, ekranda zaten yazıyor. Video bu cümleyle bitsin ki başa sarınca kesintisiz devam etsin. Outro heading'i YORUM YAPTIRAN, 1-2 kelimeyle cevaplanabilen kişisel bir soru olsun (örn. "Senin fırıncın kimdi?", "Sana kim böyle baktı?"); ekranda altına "Cevabını yorumlara yaz" yazılır.
  Outro sahnesine "paylas" alanı ekle: hikâyeye göre kime gönderileceğini söyleyen 3-5 kelime (örn. "Bunu annene gönder", "Bunu ablana gönder", "Bunu en iyi arkadaşına gönder").

Sahne türleri: "hook" (heading zorunlu), "date" (year zorunlu; sadece konuda gerçekten önemli bir yıl/sayı varsa), "image" (görsel eşliğinde anlatım), "fact" (çarpıcı tek bilgi, heading zorunlu), "quote" (sadece kaynağı kesin alıntı), "outro".
HER sahneye Wikimedia Commons'ta aranacak İngilizce, 3-5 kelimelik bir imageQuery yaz (sahnenin arka planı olacak). Sorgu, O SAHNEDE anlatılanı görsel olarak betimlesin: kim + ne yapıyor/nasıl + gerekirse ortam + SONUNDA HER ZAMAN 'photograph' (örn. 'boy reading book to grandfather photograph', 'old woman sewing by window photograph', 'snowy village house winter photograph'). Tablo, gravür, ünlü kişi portresi ARAMA ('painting', 'portrait of' + ünlü isim YOK); gündelik hayattan gerçek fotoğraflar olsun. Soyut kavram (sevgi, fedakârlık) yazma, görünen şeyi yaz.

ANLATICI SESİ: Hikâye birinci ağızdan anlatılıyor. Anlatan kişinin cinsiyetini hikâyeye göre belirle ve "anlatici" alanına yaz:
"kadin" (anlatan bir kız/kadınsa, örn. "kızım", "ablam bana…" diyen kız kardeş, gelin, anne olan anlatıcı) ya da "erkek".
Video bu seçime göre kadın ya da erkek sesiyle seslendirilir; metindeki hitaplar ve ifadeler bu cinsiyete uygun olsun ("kızım" denen biri erkek sesle anlatılmasın).

JSON:
{
  "title": "video başlığı",
  "anlatici": "kadin | erkek",
  "sonrakiTanitim": "videonun en sonunda seslendirilecek TEK kısa cümle (en fazla 12 kelime): sıradaki hikâyeyi cevabını vermeden merak uyandırarak tanıtsın ve \"Takipte kal.\" ile bitsin. Örn: \"Sıradaki hikâyede, nenemin harçlığımı neden ütülediğini anlatıyorum. Takipte kal.\"",
  "sonraki": "BİR SONRAKİ videonun başlığı: aynı formülde ama bambaşka kişi ve nesneyle merak uyandıran tek bir soru (en fazla 7 kelime, emoji yok); bu videonun sonunda 'Sıradaki hikâye' olarak duyurulur",
  "coverTitle": "kapakta büyük yazılacak, merak uyandıran 3-6 kelime",
  "caption": "Instagram açıklaması: ilk satır merak uyandıran tek cümle; ardından 1-2 cümle; sonra yorumlarda cevaplanacak bir soru; sonra \\"Bunu bilmeyen bir arkadaşına gönder 📩\\"; en sonda konuya özel TAM OLARAK 5 Türkçe hashtag",
  "sabitYorum": "videonun altına kanal sahibinin sabitleyeceği yorum: cevaplaması ÇOK KOLAY, tek kelime/isimle cevaplanabilen kişisel bir soru + basit bir talimat (örn. \"Senin hayatında böyle bir fırıncı var mıydı? Sadece adını yaz, birlikte analım 🤍\"). Uzun hikâye isteme; insanlar kısa cevap yazar.",
  "youtubeTitle": "YouTube Shorts başlığı: merak uyandıran, en fazla 70 karakter, sonunda #shorts; yukarıdaki çeşitlilik kuralına uy",
  "youtubeDescription": "YouTube açıklaması: 2-3 cümle özet, sonra bir yorum sorusu, en sonda 3-5 hashtag (#shorts dahil)",
  "scenes": [
    {"type": "hook|date|image|fact|quote|outro", "narration": "seslendirilecek metin", "heading": "ekranda büyük yazı, en fazla 6 kelime", "sub": "isteğe bağlı", "year": "isteğe bağlı", "paylas": "sadece outro için", "ton": "zorunlu, İngilizce 2-4 kelime: bu sahnenin okunuş duygusu", "imageQuery2": "uzun sahneler için aynı anın FARKLI açıdan ikinci görsel araması (İngilizce, sonu photograph)", "imageQuery": "zorunlu, İngilizce"}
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
