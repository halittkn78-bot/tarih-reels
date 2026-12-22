import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';

/*
 * YouTube kanal raporu: herkese açık rakamları (görüntüleme, beğeni, yorum, abone) çeker,
 * dünkü kayıtla karşılaştırır, stats/data/ altına kaydeder ve Gmail'e günlük rapor gönderir.
 * Yalnızca herkese açık veriyi okur; kanalda hiçbir şey değiştirmez.
 */
const KEY = process.env.YOUTUBE_API_KEY;
const HANDLES = (process.env.YOUTUBE_HANDLES || 'birdakikalikhikayel').split(',').map((h) => h.trim().replace(/^@/, '')).filter(Boolean);
const DIR = path.join('stats', 'data');
fs.mkdirSync(DIR, { recursive: true });
const API = 'https://www.googleapis.com/youtube/v3';

async function yt(endpoint, params) {
  const url = new URL(`${API}/${endpoint}`);
  Object.entries({ ...params, key: KEY }).forEach(([k, v]) => url.searchParams.set(k, v));
  const res = await fetch(url);
  const json = await res.json();
  if (!res.ok) throw new Error(`YouTube ${endpoint}: ${res.status} ${json.error?.message ?? ''}`);
  return json;
}

const sure = (iso = '') => {
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/) || [];
  return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
};

/** Anahtarsız yol: kanal sayfasından kimliği bulur, herkese açık RSS listesinden görüntülemeleri okur. */
async function kanalRss(handle) {
  const UA = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36', 'Accept-Language': 'en-US,en;q=0.8' };
  const sayfa = await (await fetch(`https://www.youtube.com/@${handle}`, { headers: UA })).text();
  const id = sayfa.match(/"channelId":"(UC[\w-]{22})"/)?.[1] || sayfa.match(/channel_id=(UC[\w-]{22})/)?.[1];
  if (!id) throw new Error(`Kanal kimliği bulunamadı: @${handle}`);
  const title = (sayfa.match(/<meta property="og:title" content="([^"]*)"/)?.[1] || handle).replace(/&amp;/g, '&');
  const abone = sayfa.match(/"subscriberCountText":\{[^}]*?"(?:simpleText|content)":"([\d.,]+)\s*([KMB]?)/);
  let subscribers = null;
  if (abone) {
    const n = parseFloat(abone[1].replace(/,/g, '.')) * ({ K: 1e3, M: 1e6, B: 1e9 }[abone[2]] || 1);
    subscribers = Math.round(n);
  }
  const xml = await (await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, { headers: UA })).text();
  const al = (blok, re) => blok.match(re)?.[1] ?? '';
  const ent = (t) => t.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const videos = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({
    id: al(e, /<yt:videoId>([^<]+)/), title: ent(al(e, /<title>([^<]*)/)), publishedAt: al(e, /<published>([^<]+)/), seconds: 0,
    views: +al(e, /<media:statistics views="(\d+)"/) || 0, likes: +al(e, /<media:starRating count="(\d+)"/) || 0, comments: 0,
  }));
  return {
    handle, title, subscribers, views: videos.reduce((a, v) => a + v.views, 0), videoCount: videos.length,
    videos: videos.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)),
  };
}

async function kanal(handle) {
  if (!KEY) return kanalRss(handle);
  const ch = (await yt('channels', { part: 'snippet,statistics,contentDetails', forHandle: handle })).items?.[0];
  if (!ch) throw new Error(`Kanal bulunamadı: @${handle}`);
  const uploads = ch.contentDetails.relatedPlaylists.uploads;
  const ids = [];
  let pageToken = '';
  do {
    const p = await yt('playlistItems', { part: 'contentDetails', playlistId: uploads, maxResults: 50, ...(pageToken ? { pageToken } : {}) });
    p.items.forEach((i) => ids.push(i.contentDetails.videoId));
    pageToken = p.nextPageToken;
  } while (pageToken && ids.length < 200);
  const videos = [];
  for (let i = 0; i < ids.length; i += 50) {
    const v = await yt('videos', { part: 'snippet,statistics,contentDetails', id: ids.slice(i, i + 50).join(',') });
    v.items.forEach((x) => videos.push({
      id: x.id, title: x.snippet.title, publishedAt: x.snippet.publishedAt, seconds: sure(x.contentDetails.duration),
      views: +x.statistics.viewCount || 0, likes: +x.statistics.likeCount || 0, comments: +x.statistics.commentCount || 0,
    }));
  }
  return {
    handle, title: ch.snippet.title,
    subscribers: +ch.statistics.subscriberCount || 0, views: +ch.statistics.viewCount || 0, videoCount: +ch.statistics.videoCount || 0,
    videos: videos.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)),
  };
}

const sayi = (n) => n.toLocaleString('tr-TR');
const fark = (n) => (n > 0 ? `+${sayi(n)}` : n < 0 ? sayi(n) : '—');
const esc = (s = '') => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

function rapor(k, onceki) {
  const eski = new Map((onceki?.videos ?? []).map((v) => [v.id, v]));
  const satirlar = k.videos.map((v) => {
    const d = v.views - (eski.get(v.id)?.views ?? 0);
    const begeniOrani = v.views ? ((v.likes / v.views) * 100).toFixed(1) : '0';
    return { ...v, d, begeniOrani };
  });
  const enIyi = [...satirlar].sort((a, b) => b.d - a.d)[0];
  const html = `
    <h2>📊 ${esc(k.title)} (@${esc(k.handle)})</h2>
    <p>${k.subscribers == null ? '' : `<b>${sayi(k.subscribers)}</b> abone (${fark(k.subscribers - (onceki?.subscribers ?? k.subscribers))}) · `}
       <b>${sayi(k.views)}</b> toplam görüntüleme (${fark(k.views - (onceki?.views ?? k.views))}) · ${k.videoCount} video</p>
    ${enIyi && enIyi.d > 0 ? `<p>🔥 Dünden bu yana en çok büyüyen: <b>${esc(enIyi.title)}</b> (${fark(enIyi.d)})</p>` : ''}
    <table cellpadding="6" style="border-collapse:collapse;font-size:14px">
      <tr style="background:#f1efe8"><th align="left">Video</th><th>Görüntüleme</th><th>Dünden beri</th><th>Beğeni</th><th>Beğeni %</th><th>Yorum</th></tr>
      ${satirlar.map((v) => `<tr style="border-top:1px solid #ddd"><td>${esc(v.title)}</td>
        <td align="right"><b>${sayi(v.views)}</b></td><td align="right">${fark(v.d)}</td><td align="right">${sayi(v.likes)}</td>
        <td align="right">%${v.begeniOrani}</td><td align="right">${KEY ? sayi(v.comments) : '—'}</td></tr>`).join('')}
    </table>
    <p style="color:#666;font-size:13px">Ortalama izlenme süresini YouTube herkese açık vermiyor; onu YouTube Studio → video → Analytics'ten görebilirsiniz.</p>`;
  return { html, satirlar };
}

const bugun = new Date().toISOString().slice(0, 10);
const sonFile = path.join(DIR, 'son.json');
// Artışlar dünkü son kayda göre hesaplanır (yoksa en son kayda göre)
const dun = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
const dunFile = path.join(DIR, `${dun}.json`);
const kaynak = fs.existsSync(dunFile) ? dunFile : sonFile;
const onceki = JSON.parse(fs.existsSync(kaynak) ? fs.readFileSync(kaynak, 'utf8') : '{"kanallar":[]}');

const kanallar = [];
const htmls = [];
for (const h of HANDLES) {
  const k = await kanal(h);
  const o = onceki.kanallar.find((x) => x.handle === h);
  const { html, satirlar } = rapor(k, o);
  htmls.push(html);
  kanallar.push({ ...k, videos: satirlar.map(({ d, begeniOrani, ...v }) => ({ ...v, artis: d })) });
  console.log(`@${h}: ${k.subscribers} abone, ${k.views} görüntüleme, ${k.videoCount} video`);
}
const kayit = { tarih: new Date().toISOString(), kanallar };
fs.writeFileSync(sonFile, JSON.stringify(kayit, null, 2));
fs.writeFileSync(path.join(DIR, `${bugun}.json`), JSON.stringify(kayit));

if (process.env.RAPOR_EPOSTA !== '0' && process.env.GMAIL_ADDRESS) {
  await nodemailer.createTransport({
    host: 'smtp.gmail.com', port: 465, secure: true,
    auth: { user: process.env.GMAIL_ADDRESS, pass: (process.env.GMAIL_APP_PASSWORD || '').replace(/\s/g, '') },
  }).sendMail({
    from: `Kanal Raporu <${process.env.GMAIL_ADDRESS}>`, to: process.env.GMAIL_ADDRESS,
    subject: `📊 Günlük YouTube raporu · ${new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}`,
    html: htmls.join('<hr>'),
  });
  console.log('Rapor e-postası gönderildi.');
}
