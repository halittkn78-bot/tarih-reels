import path from 'node:path';
import { ROOT, askJson, env, log, readJson, writeJson } from '../src/lib.mjs';

// Bölüm bölüm devam eden hikâye (dizi) modu. Durum: viral/data/dizi.json
export const DIZI_FILE = path.join(ROOT, 'viral', 'data', 'dizi.json');

export function diziDurumu() {
  const d = readJson(DIZI_FILE, null);
  return d && d.aktif ? d : null;
}

async function planYaz(oncekiBasliklar) {
  const plan = await askJson({ model: env('SCRIPT_MODEL', 'sonnet'), system: 'Sen duygusal kısa video dizileri planlayan bir senaristsin. Sadece geçerli JSON döndürürsün.', prompt: `Bir YouTube Shorts kanalı için Türkçe, duygusal, BÖLÜM BÖLÜM ilerleyen bir hikâye dizisi planla.
Kanalın tutan formülü: sevilen birinin (dede, nine, anne, baba, abla, komşu, esnaf, öğretmen…) her gün tekrarladığı küçük, tuhaf bir alışkanlığı/gizemi → sonunda anlatıcı için yapılmış gizli, ağır bir fedakârlık ortaya çıkar.
Dizi bu formülü 5 bölüme yaysın: her bölüm yeni bir ipucu ve daha büyük bir gizem eklesin, her bölüm sonunda güçlü bir merak (cliffhanger) kalsın, asıl dönüş ve duygusal final SADECE 5. bölümde olsun.
Konu herkesin hayatında olan tanıdık bir şey etrafında olsun (ev, mutfak, bayram, okul, mahalle, aile). Birinci ağızdan anlatılsın.
Daha önce kullanılan başlıklardan farklı olsun: ${oncekiBasliklar.slice(-30).join(' | ') || '-'}
Sadece JSON döndür:
{"ad": "dizinin kısa adı (2-4 kelime, örn. 'Nenemin Sandığı')", "anlatici": "kadin | erkek", "karakterler": "ana karakterlerin kısa tanımı", "bolumler": [{"bolum": 1, "ozet": "bu bölümde ne olur (2 cümle)", "cliffhanger": "bölüm hangi merakla biter"}, ... 5 bölüm]}` });
  if (!plan?.ad || !Array.isArray(plan.bolumler) || plan.bolumler.length < 3) throw new Error('Dizi planı yazılamadı');
  return plan;
}

/** Bu çalıştırma bir dizi bölümü ise senaryo yazarına eklenecek talimatı döndürür (yoksa ''). */
export async function diziTalimati(oncekiBasliklar) {
  const d = diziDurumu();
  if (!d) return { blok: '', d: null };
  if (!d.plan) {
    d.plan = await planYaz(oncekiBasliklar);
    d.bolum = 0;
    d.gecmis = [];
    writeJson(DIZI_FILE, d);
    log(`Yeni dizi planlandı: ${d.plan.ad} (${d.plan.bolumler.length} bölüm)`);
  }
  const toplam = d.plan.bolumler.length;
  const n = (d.bolum || 0) + 1;
  const bu = d.plan.bolumler[n - 1];
  const son = n === toplam;
  const blok = `BU VİDEO BİR DİZİNİN BÖLÜMÜ (en önemli talimat, aşağıdaki şablonlarla çelişirse bu geçerli):
Dizi: "${d.plan.ad}" — Bölüm ${n}/${toplam}. Anlatıcı: ${d.plan.anlatici}. Karakterler: ${d.plan.karakterler}
Tüm plan: ${d.plan.bolumler.map((b) => `B${b.bolum}: ${b.ozet}`).join(' / ')}
${d.gecmis?.length ? `Önceki bölümlerde anlatılanlar: ${d.gecmis.map((g) => `B${g.bolum}: ${g.metin}`).join(' / ')}` : ''}
Bu bölümde anlatılacak: ${bu.ozet}
- "title" ve "youtubeTitle" "${d.plan.ad} | Bölüm ${n}" ile BAŞLASIN, ardından kişiyle başlayan kısa merak sorusu gelsin.
- İlk sahne heading'i kişiyle başlayan merak sorusu olsun.${n > 1 ? ' İkinci cümle önceki bölümü TEK kısa cümleyle hatırlatsın.' : ''}
- ${son ? 'Bu SON bölüm: asıl dönüşü ve ağır, duygusal finali burada ver; döngü cümlesiyle bitir. "sonraki" alanına yeni ve bağımsız bir hikâye başlığı yaz.' : `Bu bölümde çözümü VERME. Altın şablonun "çözüm" adımı yerine bölümü şu merakla bitir: ${bu.cliffhanger}. Son cümle izleyiciyi "devamı ne olacak?" diye bıraksın. "sonraki" alanına "${d.plan.ad} | Bölüm ${n + 1}" yaz; "sonrakiTanitim" "Bölüm ${n + 1}'de …" diye başlasın ve "Takipte kal." ile bitsin.`}
- "anlatici" alanı "${d.plan.anlatici}" olsun.
`;
  return { blok, d, n, toplam };
}

/** Bölüm yazıldıktan sonra dizinin durumunu ilerletir. */
export function diziIlerlet(bilgi, script) {
  if (!bilgi?.d) return;
  const d = bilgi.d;
  d.bolum = bilgi.n;
  d.gecmis = [...(d.gecmis || []), { bolum: bilgi.n, metin: (script.scenes || []).map((s) => s.narration).join(' ').slice(0, 600) }];
  if (bilgi.n >= bilgi.toplam) { d.aktif = false; d.bitti = new Date().toISOString(); log(`Dizi tamamlandı: ${d.plan.ad}`); }
  writeJson(DIZI_FILE, d);
}
