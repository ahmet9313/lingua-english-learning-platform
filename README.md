<div align="center">

# 🌍 Lingua — English Learning Platform

**AI destekli, hepsi bir arada İngilizce öğrenme uygulaması.**
Kendi hikayeni üret, manga & roman çevir, kelime biriktir, alıştırma yap — hepsi tek yerde, mobil ve masaüstü uyumlu.

[Özellikler](#-özellikler) · [Hızlı Başlangıç](#-hızlı-başlangıç) · [Mimari](docs/ARCHITECTURE.md) · [API](docs/API.md)

</div>

---

## ✨ Özellikler

- 🔐 **Hesap sistemi** — kayıt, giriş, profil resmi (JWT + bcrypt).
- 🏠 **Anasayfa panosu** — bildiğin/öğrendiğin/bilmediğin kelime, bu hafta eklenen/öğrenilen, çevrilen manga, okunan roman, giriş serisi, çalışma süresi + **günün İngilizce sözü**.
- 📖 **AI Hikaye Üretici** — CEFR seviyesi (A1–C2) ve uzunluk seç; her seferinde **farklı** özgün hikaye.
- 🎓 **Dil Öğrenme Asistanı** — 3 öğretmen kişiliği (motive edici / normal / disiplinli). Kendi çevirini yaz, AI değerlendirsin.
- 🖼️ **Manga Çeviri** — seri kütüphanesi, görsel yükle, sayfadan baloncuk metni çıkar (AI), blok blok çevir; **panel oranını ve yönünü** (sol/sağ/üst/alt) keyfine göre ayarla; otomatik kayıt, kaldığın sayfadan devam, kütüphanede % kayıt.
- 📚 **Novel Çeviri & Okuma** — PDF / EPUB / TXT / yapıştır; okuma modu + çeviri modu; ayarlanabilir parça uzunluğu; dağınık PDF'i AI ile tam metne çevir.
- 🔖 **Kaydedilenler** — kelime seç → öğreniyor/biliyor işaretle; geçtiği cümlelerle birlikte saklanır; aynı kelime üstüne yazılır; AI ile zenginleştir.
- 🔤 **Kelime Listesi** — A1–C2 tüm kelimeler, baloncuk/metin modu; bildiğin/öğrendiğin kelimeler **farklı renkte**.
- 🏋️ **Alıştırmalar** — kaydettiğin kelimelerden kelime kartı + boşluk doldurma.
- 🔊 **Sesli okuma** — Edge-TTS (doğal sesler) + tarayıcı Web Speech yedeği.
- 🌐 **Çeviri** — ücretsiz hızlı çeviri + sözlük + kendi AI anahtarınla detaylı çeviri.
- 🎯 **Odak modu** — dağıtıcı panelleri gizle, sadece içeriğe odaklan.
- 🧭 **Gizlenebilir side nav** (açık / daraltılmış / gizli) — hem mobil hem PC.
- 🌗 **Açık/koyu tema** · 🇹🇷🇬🇧 **TR/EN arayüz** (tamamı JSON locale).

## 🛠️ Teknoloji

**Frontend:** React · Vite · Tailwind CSS · React Router · React Query · lucide-react
**Backend:** Node · Express · better-sqlite3 (yerel SQLite) · JWT · multer · msedge-tts
**AI:** OpenAI / Claude / Gemini (kendi anahtarın) · MyMemory & sözlük (ücretsiz)

## 🚀 Hızlı Başlangıç

Gereksinim: **Node.js 18+**

```bash
# 1) Bağımlılıkları kur (kök dizinde)
npm install

# 2) (Opsiyonel ama önerilir) ortam değişkenleri
cp .env.example server/.env
#   JWT_SECRET ve ENCRYPTION_KEY değerlerini güçlü rastgele dizelerle değiştir:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 3) Geliştirme modunda başlat (server :4000 + client :5173 birlikte)
npm run dev
```

Tarayıcıda **http://localhost:5173** aç. Telefondan erişmek için aynı ağda **http://<bilgisayar-ip>:5173**.

İlk açılışta veritabanı otomatik oluşturulur ve CEFR kelimeleri + sözler seed'lenir.

### AI özelliklerini açmak
Hikaye üretimi, asistan değerlendirmesi, manga/novel çevirisi ve detaylı kelime analizi için **Profil → AI API Anahtarları** kısmından bir OpenAI / Claude / Gemini anahtarı gir. (Manga görsel OCR'ı için Gemini önerilir.) Anahtarlar sunucuda **şifreli** saklanır.

### Üretim derlemesi
```bash
npm run build          # client/dist üretir
npm start              # server'ı production modda çalıştırır
```

## 📁 Proje Yapısı

```
lingua-english-learning-platform/
├─ client/        # React arayüz (Vite + Tailwind)
├─ server/        # Express API + SQLite
├─ docs/          # ARCHITECTURE, API, dil/özellik ekleme rehberleri
└─ package.json   # npm workspaces
```

Detaylı geliştirici dokümantasyonu: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**
Yeni dil eklemek: **[docs/ADDING_A_LANGUAGE.md](docs/ADDING_A_LANGUAGE.md)** ·
Yeni özellik: **[docs/ADDING_A_FEATURE.md](docs/ADDING_A_FEATURE.md)**

## 📝 Lisans

Kişisel/eğitim amaçlı. İstediğin gibi kullan ve geliştir.

---

<div align="center">
<sub>Modüler, yazılımcı-dostu ve genişletilebilir olacak şekilde tasarlandı — yeni diller ve özellikler kolayca eklenebilir.</sub>
</div>
