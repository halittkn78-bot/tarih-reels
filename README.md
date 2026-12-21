# Tarih Reels

Her gün iki kez (09:17 ve 18:17) kendiliğinden tarih konulu bir Reels videosu üretir ve **Gmail adresinize** gönderir.
Beğendiğiniz videoyu Instagram'da kendiniz paylaşırsınız.

**Bilgisayar ve ek ücret gerekmez:** GitHub'ın ücretsiz sunucularında ve Claude Pro aboneliğinizle çalışır.

```
Konu seç ─► Senaryo ─► Doğrulama ─► Seslendirme ─► Görseller ─► Video ─► Gmail
     (Claude Pro)                     (Piper)     (Wikimedia) (Remotion)
```

| Parça | Maliyet |
|---|---|
| Sunucu (GitHub Actions) | Ücretsiz. Özel depolarda aylık 2.000 dakika; günde 2 video yaklaşık 600-900 dakika eder |
| Claude | Pro aboneliğinize dahil, kullanım Pro limitlerinizden düşer |
| Seslendirme (Piper) | Ücretsiz |
| Görseller (Wikimedia Commons) | Ücretsiz, yalnızca serbest lisanslı |
| Video (Remotion) | Bireyler için ücretsiz |
| Gmail ile gönderim | Ücretsiz |

---

## Kurulum (hepsi telefondan yapılabilir)

GitHub'ın bazı ayarları telefonda görünmezse tarayıcı menüsünden **"Masaüstü sitesi"** seçeneğini açın.

### 1. Gmail uygulama şifresi

Sistem videoyu kendi Gmail adresinizden yine kendinize gönderir. Bunun için normal şifreniz değil, yalnızca bu işe özel bir "uygulama şifresi" kullanılır:

1. Google hesabınızda **2 Adımlı Doğrulama** açık olmalı: myaccount.google.com/security
2. myaccount.google.com/apppasswords adresini açın.
3. Uygulama adı olarak `Tarih Reels` yazıp **Oluştur**'a basın.
4. Çıkan 16 harfli şifreyi kopyalayın. Bir daha gösterilmez.

İstediğiniz zaman aynı sayfadan silerek sistemin erişimini kapatabilirsiniz.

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
| `GMAIL_ADDRESS` | Gmail adresiniz |
| `GMAIL_APP_PASSWORD` | 1. adımdaki 16 harfli şifre |

### 4. İlk video

Depo → **Actions** → solda **Tarih videosu üret** → **Run workflow**.
Yaklaşık 10-15 dakika sonra video e-postanıza gelir. Bundan sonra her gün kendiliğinden çalışır.

---

## E-postada ne var?

- **Video eki:** Telefona indirip Instagram'da Reels olarak paylaşın. Eke sığmazsa sistem videoyu otomatik küçültür.
- **Açıklama:** Kopyalayıp yapıştırın. Hashtag'ler ve görsel kaynakları içinde.
- **Editör notları ve kaynaklar:** Doğrulama adımının şüpheli bulduğu noktalar. Paylaşmadan önce göz atın.

Bir sorun olursa "⚠️ video üretilemedi" konulu bir e-posta gelir. E-posta hiç gelmezse video 7 gün boyunca Actions sayfasında ilgili çalıştırmanın altındaki **Artifacts** bölümünden de indirilebilir.

## Ayarlar

| Ne | Nasıl |
|---|---|
| Durdurmak | Actions → Tarih videosu üret → `...` → **Disable workflow** |
| Saatleri değiştirmek | `.github/workflows/video.yml` içindeki `cron` satırları (saatler UTC, Türkiye'den 3 saat geri) |
| Sesi değiştirmek | Settings → Secrets and variables → Actions → **Variables** → (şu an tek Türkçe Piper sesi `tr_TR-dfki-medium`; daha doğal ses için README'deki Google seçeneğine bakın) |
| Daha dikkatli doğrulama | Aynı yerde `FACTCHECK_MODEL` = `opus` (daha çok Pro kotası harcar) |
| Görünüm | `remotion/HistoryShort.jsx`: renkler, yazı tipleri, animasyonlar |

## Dürüst notlar

- **Pro kotası** sohbetlerinizle ortaktır. Günde 2 videonun sohbetlerinizi fark edilir şekilde etkilememesi beklenir; etkilerse saatlerden birini silin.
- **GitHub'ın zamanlanmış görevleri** bazen birkaç dakika ile bir saat arası gecikebilir.
- **Claude anahtarının süresi** dolarsa hata e-postası gelir; 2. ve 3. adımı tekrarlamanız yeterli.
- **Doğruluk:** Doğrulama adımı hataları azaltır ama sıfırlamaz. Editör notlarına bakmadan paylaşmayın.
- **Görseller:** Lisans kontrolü otomatik, ama Wikimedia'daki bilgiler yükleyene dayanır. Kaynak satırı açıklamada kalsın.
