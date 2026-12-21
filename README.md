# Tarih Reels

Her gün iki kez (09:17 ve 18:17) kendiliğinden tarih konulu bir Reels videosu üretir ve **Telegram'ınıza** gönderir.
Beğendiğiniz videoyu Instagram'da kendiniz paylaşırsınız.

**Bilgisayar ve ek ücret gerekmez:** GitHub'ın ücretsiz sunucularında ve Claude Pro aboneliğinizle çalışır.

```
Konu seç ─► Senaryo ─► Doğrulama ─► Seslendirme ─► Görseller ─► Video ─► Telegram
     (Claude Pro)                     (Piper)     (Wikimedia) (Remotion)
```

| Parça | Maliyet |
|---|---|
| Sunucu (GitHub Actions) | Ücretsiz. Özel depolarda aylık 2.000 dakika; günde 2 video yaklaşık 600-900 dakika eder |
| Claude | Pro aboneliğinize dahil, kullanım Pro limitlerinizden düşer |
| Seslendirme (Piper) | Ücretsiz |
| Görseller (Wikimedia Commons) | Ücretsiz, yalnızca serbest lisanslı |
| Video (Remotion) | Bireyler için ücretsiz |
| Telegram botu | Ücretsiz |

---

## Kurulum (hepsi telefondan yapılabilir)

GitHub'ın bazı ayarları telefonda görünmezse tarayıcı menüsünden **"Masaüstü sitesi"** seçeneğini açın.

### 1. Telegram botu

1. Telegram'da **@BotFather**'ı açın, `/newbot` yazın, bota bir ad ve kullanıcı adı verin.
2. Verdiği **token**'ı bir yere kopyalayın (`123456:ABC...` gibi).
3. Kendi botunuzu açıp **/start** yazın. Sistem sizi buradan tanıyacak.

### 2. Claude erişim anahtarı

Bu adım için bir kereliğine GitHub'ın tarayıcıda çalışan ücretsiz bilgisayarını (Codespaces) kullanacağız:

1. GitHub'da `tarih-reels` deposunu açın → yeşil **Code** düğmesi → **Codespaces** → **Create codespace**.
2. Açılan sayfanın altındaki terminale yazın:
   ```bash
   npx -y @anthropic-ai/claude-code setup-token
   ```
3. Verdiği bağlantıyı açıp **Claude Pro hesabınızla** onaylayın.
4. Terminalde çıkan uzun anahtarı (`sk-ant-oat...`) kopyalayın.
5. İşiniz bitince codespace'i silin: github.com/codespaces → `...` → Delete.

Bu anahtar Pro hesabınıza erişim verir. Kimseyle paylaşmayın, sadece bir sonraki adımda GitHub'a girin.

### 3. Anahtarları GitHub'a girin

Depo → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**:

| Name | Value |
|---|---|
| `CLAUDE_CODE_OAUTH_TOKEN` | 2. adımdaki anahtar |
| `TELEGRAM_BOT_TOKEN` | 1. adımdaki token |

### 4. İlk video

Depo → **Actions** → solda **Tarih videosu üret** → **Run workflow**.
Yaklaşık 10-15 dakika sonra video Telegram'a gelir. Bundan sonra her gün kendiliğinden çalışır.

---

## Telegram'a ne gelir?

1. **Video:** Uzun basıp kaydedin, Instagram'da Reels olarak paylaşın.
2. **Açıklama:** Uzun basıp kopyalayın. Hashtag'ler ve görsel kaynakları içinde.
3. **Editör notları ve kaynaklar:** Doğrulama adımının şüpheli bulduğu noktalar. Paylaşmadan önce göz atın.

Bir sorun olursa Telegram'a ⚠️ ile başlayan bir mesaj gelir.

## Ayarlar

| Ne | Nasıl |
|---|---|
| Durdurmak | Actions → Tarih videosu üret → `...` → **Disable workflow** |
| Saatleri değiştirmek | `.github/workflows/video.yml` içindeki `cron` satırları (saatler UTC, Türkiye'den 3 saat geri) |
| Sesi değiştirmek | Settings → Secrets and variables → Actions → **Variables** → `PIPER_VOICE` = `tr_TR-fettah-medium` veya `tr_TR-dfki-medium` |
| Daha dikkatli doğrulama | Aynı yerde `FACTCHECK_MODEL` = `opus` (daha çok Pro kotası harcar) |
| Görünüm | `remotion/HistoryShort.jsx`: renkler, yazı tipleri, animasyonlar |

## Dürüst notlar

- **Pro kotası** sohbetlerinizle ortaktır. Günde 2 videonun sohbetlerinizi fark edilir şekilde etkilememesi beklenir; etkilerse saatlerden birini silin.
- **GitHub'ın zamanlanmış görevleri** bazen birkaç dakika ile bir saat arası gecikebilir.
- **Claude anahtarının süresi** dolarsa Telegram'a hata gelir; 2. ve 3. adımı tekrarlamanız yeterli.
- **Doğruluk:** Doğrulama adımı hataları azaltır ama sıfırlamaz. Editör notlarına bakmadan paylaşmayın.
- **Görseller:** Lisans kontrolü otomatik, ama Wikimedia'daki bilgiler yükleyene dayanır. Kaynak satırı açıklamada kalsın.
