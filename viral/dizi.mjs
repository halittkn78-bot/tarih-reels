import path from 'node:path';
import { ROOT, askJson, env, log, readJson, writeJson } from '../src/lib.mjs';

// Etkileşimli dizi: özgün bir hikâye bölüm bölüm ilerler, her bölümün sonunda izleyicilere
// A/B seçeneği sorulur; seçilen yol (panelden ya da sohbetten girilir) bir sonraki bölümde devam eder.
export const DIZI_FILE = path.join(ROOT, 'viral', 'data', 'dizi.json');

export function diziDurumu() {
  const d = readJson(DIZI_FILE, null);
  return d && d.aktif ? d : null;
}

async function planYaz(oncekiBasliklar) {
  const plan = await askJson({
    model: env('SCRIPT_MODEL', 'sonnet'),
    system: 'Sen merak uyandıran, absürt fikirli kısa video dizileri yazan bir senaristsin. Sadece geçerli JSON döndürürsün.',
    prompt: `YouTube Shorts için Türkçe, ÖZGÜN, duygusal ve merak uyandıran bir hikâye dizisinin başlangıcını kur.
Dizi 5 bölüm sürecek; her bölümün sonunda izleyicilere iki seçenek sorulacak ve hikâye onların seçimine göre devam edecek.
Birinci ağızdan anlatılsın; herkesin kendini koyabileceği tanıdık bir dünyada geçsin (aile, mahalle, okul, iş, komşuluk).
Güçlü bir ana gizem olsun ki izleyici her bölümde "sonra ne oldu?" desin; final duygusal bir dönüşle bitsin (yön seçimlere göre şekillenecek).
Daha önceki başlıklardan farklı olsun: ${oncekiBasliklar.slice(-30).join(' | ') || '-'}
Sadece JSON:
{"ad": "dizinin kısa adı (2-4 kelime)", "anlatici": "kadin | erkek", "karakterler": "ana karakterlerin kısa tanımı", "baslangic": "hikâyenin çıkış noktası ve ana gizem (3 cümle)", "toplam": 5}`,
  });
  if (!plan?.ad || !plan?.baslangic) throw new Error('Dizi planı yazılamadı');
  plan.toplam = Math.min(Math.max(Number(plan.toplam) || 5, 3), 7);
  return plan;
}

/** Bu çalıştırma bir dizi bölümüyse senaryo yazarına eklenecek talimatı döndürür. */
export async function diziTalimati(oncekiBasliklar) {
  const d = diziDurumu();
  if (!d) return { blok: '', d: null };
  if (!d.plan) {
    d.plan = await planYaz(oncekiBasliklar);
    d.bolum = 0;
    d.gecmis = [];
    writeJson(DIZI_FILE, d);
    log(`Yeni dizi: ${d.plan.ad}`);
  }
  const toplam = d.plan.toplam;
  const n = (d.bolum || 0) + 1;
  const son = n >= toplam;
  const onceki = d.gecmis?.[d.gecmis.length - 1];
  let secimMetni = '';
  if (onceki?.secenekA) {
    const s = String(onceki.secim || '').toUpperCase();
    secimMetni = s === 'A' || s === 'B'
      ? `İZLEYİCİLER ${s} SEÇENEĞİNİ SEÇTİ: "${s === 'A' ? onceki.secenekA : onceki.secenekB}". Bu bölüm bu seçimle başlasın ve seçimin sonucunu göstersin; ikinci cümlede "Siz seçtiniz: …" demeden doğal biçimde o yolu anlat.`
      : `İzleyici seçimi girilmedi: "${onceki.secenekA}" ile "${onceki.secenekB}" arasından hikâyeyi daha duygusal ve merak uyandırıcı yapanı sen seç.`;
  }
  const blok = `BU VİDEO ETKİLEŞİMLİ BİR DİZİNİN BÖLÜMÜ (en önemli talimat; aşağıdaki şablonlar ve kurallarla çelişirse bu geçerli):
Dizi: "${d.plan.ad}" — Bölüm ${n}/${toplam}. Anlatıcı: ${d.plan.anlatici}. Karakterler: ${d.plan.karakterler}
Çıkış noktası: ${d.plan.baslangic}
${d.gecmis?.length ? `Şimdiye kadar: ${d.gecmis.map((g) => `B${g.bolum}: ${g.metin}${g.secim ? ` (izleyici seçimi: ${g.secim})` : ''}`).join(' / ')}` : 'Bu ilk bölüm: karakteri ve ana gizemi tanıt.'}
${secimMetni}
- "title" ve "youtubeTitle" MERAK CÜMLESİYLE başlasın (kişiyle başlayan, somut sayı/absürt ayrıntı içeren, en fazla 7 kelime), SONRA " | ${d.plan.ad} #${n}" gelsin (örn. "Dedemin 48 milyon adımı vardı | ${d.plan.ad} #${n}"). "Bölüm" kelimesini başlığa YAZMA: Shorts akışında "Bölüm 3" gören yeni izleyici kaydırıyor; her bölüm tek başına izlenebilir görünmeli. Altın şablon ve "kazanan formül" bu dizide sadece üslup için örnektir; hikâye özgün olsun.
- UZUNLUK: Bu bölüm toplam 75-85 kelime, 6-7 sahne olsun (yaklaşık 40-45 saniye). Bölüm TEK bir olay anlatsın; her cümle yeni bilgi ya da gerilim eklesin, boş cümle olmasın. Bu sınırı AŞMA: uzun bölümler Shorts'ta izlenme yüzdesini düşürüyor. (Genel kuraldaki kelime sınırı yerine bu geçerli.)
- İlk sahne heading'i kişiyle başlayan, SOMUT bir sayı, nesne ya da risk içeren merak cümlesi/sorusu olsun (örn. "Nenem her cuma 1 altın götürürdü", "Sandıkta 40 yıllık bir sır vardı"); ekranda dizi adı küçük etiket olarak zaten yazıyor, heading'de tekrar etme. Yeni gelen izleyici önceki bölümleri bilmeden de bu cümleyle merak etsin.${n > 1 ? ' İkinci cümle önceki bölümü TEK kısa cümleyle hatırlatsın.' : ''}
${son
  ? `- Bu SON bölüm: ana gizemi çöz, ağır ve duygusal finali ver, döngü cümlesiyle bitir. "secenekA"/"secenekB" YAZMA. "sonraki" alanına yeni, bağımsız bir hikâye başlığı yaz.`
  : `- Bu bölümde gizemi ÇÖZME. Bölüm, anlatıcının iki yol arasında kaldığı gerçek bir ikilemle bitsin.
- JSON'a "secenekA" ve "secenekB" ekle: iki seçenek, her biri 3-6 kelime, ikisi de mantıklı ve merak uyandırıcı olsun (örn. "Sandığı gizlice aç" / "Nenemle yüzleş").
- Son sahnenin seslendirmesi ikilemi anlatan kısa cümle olsun; oy çağrısını YAZMA, sistem ekleyecek.
- "sonraki" alanına "${d.plan.ad} #${n + 1}" yaz.
- "sabitYorum": "Hikâyenin devamını sen belirle: A mı, B mi? Sadece harfi yaz 👇" gibi olsun; outro heading'i "Sen olsan ne yapardın?" olsun.`}
- TÜR: ${d.plan.tur || 'duygusal ve merak uyandırıcı'}. Her bölüm absürt dünyanın yeni ve şaşırtıcı bir kuralını ya da sonucunu göstersin (somut sayılarla); izleyici "bu dünyada ben olsam ne olurdu?" diye düşünsün.
- SES: Merak ve heyecan önde, duygu dozunda olsun. Her bölümde en az iki gerilim/heyecan anı olsun ve bu sahnelerin "ton" alanı buna uysun (örn. "tense, suspenseful", "excited, breathless", "shocked, urgent"); duygulu anlarda "emotional, voice breaking", sırlarda "whispering, secretive". Son ikilem sahnesi "tense, torn, urgent" olsun.
- "anlatici" alanı "${d.plan.anlatici}" olsun.
`;
  return { blok, d, n, toplam };
}

/** Bölüm yazıldıktan sonra dizinin durumunu ilerletir. */
export function diziIlerlet(bilgi, script) {
  if (!bilgi?.d) return;
  const d = bilgi.d;
  d.bolum = bilgi.n;
  d.gecmis = [...(d.gecmis || []), {
    bolum: bilgi.n,
    baslik: script.title,
    metin: (script.scenes || []).map((s) => s.narration).join(' ').slice(0, 600),
    secenekA: script.secenekA || null,
    secenekB: script.secenekB || null,
    secim: null,
  }];
  if (bilgi.n >= bilgi.toplam) { d.aktif = false; d.bitti = new Date().toISOString(); log(`Dizi tamamlandı: ${d.plan.ad}`); }
  writeJson(DIZI_FILE, d);
}
