# Lingua — okuyarak İngilizce öğren

Yapay zekâ destekli, hepsi bir arada İngilizce öğrenme uygulaması: seviyene göre hikâye üret, manga ve roman çevir, takıldığın kelimeye dokun, kaydet ve aralıklı tekrarla pekiştir. Masaüstü ve telefonda aynı deneyim, açık/koyu tema, Türkçe/İngilizce arayüz.

[Mimari](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Özellik eklemek](docs/ADDING_A_FEATURE.md) · [Dil eklemek](docs/ADDING_A_LANGUAGE.md) · [AGENTS.md](AGENTS.md)

## Neler yapar

| Bölüm | Ne işe yarar |
| --- | --- |
| **Anasayfa** | Kaldığın yerden devam kartları, kelime dağarcığı özeti, tekrar bekleyen kelimeler, son 7 günün çalışma grafiği, günlük seri. |
| **Hikâye Stüdyosu** | A1–C2 seviyesinde, her seferinde farklı bir hikâye üretir. Hikâyeyi Türkçeye çevir; üç farklı tarzdaki "öğretmen" puanlasın, hatalarını tek tek açıklasın. |
| **Manga** | Sayfa görsellerini yükle, konuşma balonlarını yapay zekâyla metne dök, tek tek ya da toplu çevir. Yeniden boyutlanan bölünmüş panel, otomatik kayıt, `.txt` dışa aktarma. |
| **Roman** | PDF / EPUB / TXT yükle ya da metin yapıştır. Bölüm bölüm oku; istersen cümle cümle Türkçesiyle yan yana gör. |
| **Kelime seçimi** | Her metinde bir kelimeye dokun (ya da birkaç kelimenin üzerinden sürükle): anlık çeviri, sözlük, yapay zekâ analizi, sesli okuma. "Öğreniyorum" / "Biliyorum" olarak işaretlediğin kelimeler bütün metinlerde renklenir. |
| **Kaydedilenler** | İşaretlediğin kelimeler, geçtikleri cümlelerle birlikte. |
| **Kelime Listesi** | A1–C2 temel kelimeler ve seviye başına ilerleme. |
| **Alıştırma** | Kelime kartları ve boşluk doldurma; Leitner yöntemiyle aralıklı tekrar (1, 2, 4, 8, 16, 32 gün). |

## Hızlı başlangıç

Gereksinim: **Node.js 22+**

```bash
npm install                      # kök dizinde: client + server birlikte kurulur
cp .env.example server/.env      # JWT_SECRET ve ENCRYPTION_KEY değerlerini değiştir
npm run dev                      # API :4000 + arayüz :5173
```

Tarayıcıda **http://localhost:5173** adresini aç. Aynı ağdaki telefondan `http://<bilgisayar-ip>:5173`.

Veritabanı (SQLite) ilk açılışta kendiliğinden oluşur; şema güncellemeleri ve örnek kelime/söz verisi otomatik uygulanır.

### Yapay zekâ özellikleri

Hikâye üretimi, çeviri değerlendirme, manga metin çıkarma, toplu çeviri ve kelime analizi **kendi API anahtarınla** çalışır: **Profil → AI anahtarları** bölümünden Gemini, Claude ya da OpenAI anahtarı ekle (biri yeterli). Anahtar kaydedilince o anahtarın kullanabildiği modeller listelenir ve istediğini seçebilirsin. Anahtarlar sunucuda AES-256-GCM ile şifrelenir.

Anlık çeviri, sözlük ve sesli okuma anahtar gerektirmez.

### Tek süreç olarak çalıştırma (üretim)

```bash
npm run build     # client/dist üretir
npm start         # API + arayüz aynı porttan (:4000) sunulur
```

`npm start` üretim kipinde çalışır ve `JWT_SECRET` varsayılan değerde bırakılmışsa başlamaz.

## Teknoloji

- **Arayüz:** React 19, Vite 8, Tailwind CSS 4, React Router 8, TanStack Query 5, lucide-react. Sayfa başına ayrı paket (route-level code splitting), kendi barındırdığımız değişken yazı tipleri.
- **Sunucu:** Node 22+, Express 5, better-sqlite3 (WAL), JWT, multer, msedge-tts.
- **Yapay zekâ:** Gemini / Claude (resmî SDK) / OpenAI — kullanıcının kendi anahtarı. MyMemory + Free Dictionary (ücretsiz).

## Klasörler

```
client/   React arayüzü (bkz. docs/ARCHITECTURE.md)
server/   Express API + SQLite
docs/     Mimari, API, nasıl-yapılır belgeleri
```

Veriler `server/data/` altında durur (`app.db`, `uploads/`, `cache/`); `DATA_DIR` ile başka bir yere taşınabilir. Yedek almak için bu klasörü kopyalamak yeterlidir.
