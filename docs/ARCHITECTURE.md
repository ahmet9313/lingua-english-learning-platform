# Mimari & Geliştirici Rehberi (ARCHITECTURE)

Bu doküman **ne nerede, nasıl çalışıyor** sorusunu yanıtlar. Hem insan geliştiriciler hem de yapay zekâ ajanları için yazıldı. Yeni dil eklemek, özellik eklemek/çıkarmak veya bir hatayı bulmak istediğinde buradan başla.

> Lingua — English Learning Platform, full-stack web uygulaması.
> **Client:** React + Vite + Tailwind + React Router + React Query.
> **Server:** Node + Express + better-sqlite3 (yerel SQLite).
> Hem mobil hem masaüstü uyumlu, LAN üzerinden telefondan erişilebilir.

---

## 1. Tepeden Bakış

```
lingua-english-learning-platform/
├─ package.json        # npm workspaces (client + server), `npm run dev` ikisini başlatır
├─ client/             # React arayüz (Vite)
├─ server/             # Express API + SQLite
└─ docs/               # bu dokümanlar
```

İki komut:
- `npm install` — tüm bağımlılıkları kurar (kök workspace).
- `npm run dev` — server'ı (`:4000`) ve client'ı (`:5173`) birlikte başlatır. Vite, `/api` ve `/uploads`'u backend'e proxy'ler.

İlk açılışta server otomatik olarak: (1) migration'ları çalıştırır, (2) kelime + söz havuzunu seed'ler. Veritabanı dosyası `server/data/app.db` (gitignore'lu).

---

## 2. Server (`server/src`)

| Klasör/Dosya | Görevi |
|---|---|
| `index.js` | Express bootstrap. Migration + seed çalıştırır, tüm router'ları `/api/*` altına bağlar, `/uploads` statik servis eder. |
| `config.js` | Ortam değişkenleri, yollar, JWT secret, şifreleme anahtarı. `.env`'den okur. |
| `db/connection.js` | better-sqlite3 bağlantısı (WAL + foreign_keys). Upload klasörlerini oluşturur. |
| `db/migrate.js` | `migrations/*.sql` dosyalarını sırayla, idempotent uygular. `_migrations` tablosunda takip eder. |
| `db/migrations/001_init.sql` | **Tüm veri modeli.** Yeni tablo/kolon için yeni numaralı `.sql` ekle (örn. `003_*.sql`). |
| `middleware/auth.js` | JWT imzala/doğrula. `authRequired` → `req.user`. |
| `middleware/error.js` | Merkezi hata yakalama + `asyncH()` async route sarmalayıcı. |
| `middleware/upload.js` | Multer storage'ları (avatar, manga, novel). Dosyalar **diske** yazılır, DB'ye path. |
| `lib/aiClients.js` | `callAI({provider,apiKey,model,...})` → OpenAI/Claude/Gemini. Retry + JSON parse helper. |
| `lib/promptTemplates.js` | Tüm AI prompt'ları tek yerde (hikaye, asistan, manga OCR, blok çeviri, novel bölme). |
| `lib/translateFree.js` | Ücretsiz çeviri (MyMemory/Google) + sözlük (dictionaryapi.dev). |
| `lib/ttsEdge.js` | `msedge-tts` ile Edge neural ses üretimi. |
| `lib/extractText.js` | PDF (`pdf-parse`) / EPUB (`epub2`) / TXT → düz metin. |
| `lib/paginate.js` | Uzun metni `part_size` karaktere göre parçalara böler. |
| `lib/crypto.js` | bcrypt (şifre) + AES-256-GCM (API key şifreleme) + maskeleme. |
| `services/` | İş mantığı / DB sorguları. Önemliler: `vocabService` (kelime/kaydet), `statsService` (dashboard/aktivite), `aiKeys` (kullanıcı anahtarını çöz). |
| `routes/*.routes.js` | Express router'lar. Domain başına bir dosya. Tam liste için `docs/API.md`. |
| `seed/` | `words_en.json` (CEFR kelimeler) + `quotes.json` + `run-seed.js`. |

**Akış:** `routes → services → db`. AI gerektiren route'lar `aiKeys.requireAIKey()` ile kullanıcının (şifreli saklanan) anahtarını çözer, `callAI()`'a verir. Anahtar **asla** tarayıcıya dönmez.

**İlerleme (%) yayını:** Manga/novel toplu çevirileri SSE (`text/event-stream`) ile `data: {type,percent}` olayları yollar. Client `streamSSE()` (bkz. `client/src/api/http.js`) ile okur.

---

## 3. Client (`client/src`)

| Klasör | İçerik |
|---|---|
| `main.jsx` | Provider zinciri: QueryClient → I18n → Theme → Auth → UI → Router. |
| `App.jsx` | Route tanımları + `ProtectedRoute` + sayfa başlığı eşlemesi. |
| `api/http.js` | `fetch` sarmalayıcı (JWT ekler, JSON, hata fırlatır) + `streamSSE`. |
| `api/endpoints.js` | Tüm API çağrıları domain'lere göre gruplu (authApi, mangaApi, vocabApi...). |
| `context/` | `AuthContext` (kullanıcı/JWT), `ThemeContext` (dark/light), `UIContext` (nav durumu + focus mode). |
| `i18n/` | `index.jsx` (`useI18n` + `t()`), `locales/tr.json` & `en.json`. |
| `hooks/` | `useTTS` (edge+webspeech), `useWordSelection` (drag-seç), `useSplitPane` (oran ayarı), `useAutoSave` (debounce). |
| `lib/` | `cefr.js` (seviyeler/renkler), `wordStatus.js` (durum renkleri + lemma normalize). |
| `components/common/` | Button, Modal, ConfirmDialog, LibraryCard, misc (Spinner, SearchBar, CefrBadge, EmptyState). |
| `components/progress/ProgressBar.jsx` | **Global % bileşeni.** Her sayfada geri bildirim için. |
| `components/words/` | `WordCanvas` (bubble/text drag-seç), `WordAnalysisModal` (hızlı/sözlük/AI + kaydet), `WordStatusLegend`. |
| `components/tts/TTSButton.jsx` | Sesli okuma butonu. |
| `components/layout/` | `AppLayout`, `SideNav` (3 durum), `TopBar`. |
| `pages/` | Her sayfa: Dashboard, Profile, StoryGenerator, Assistant, manga/, novel/, vocab/, practice/, auth/. |

**Çekirdek tekrar kullanım:** `WordCanvas` + `WordAnalysisModal` hikaye, asistan, manga bloğu, novel bloğu ve kelime listesinde aynen kullanılır. Bir kelimeye sürükle-seç → modal açılır → hızlı/sözlük/AI çeviri → "öğreniyorum/biliyorum" ile kaydet.

**State:** Sunucu verisi React Query ile (cache + invalidation). Çapraz state Context ile. Manga/novel düzenleme `useAutoSave` (debounce 800-900ms) ile toplu kaydedilir.

---

## 4. Kelime Durum Modeli (önemli)

- `words` tablosu: sabit CEFR sözlüğü (seed).
- `user_words`: kullanıcı başına `status` = `unseen | learning | known`. Renklendirmeyi besler.
- `saved_items`: "Kaydedilenler" — `UNIQUE(user, lemma)` → aynı kelime tekrar seçilince **üstüne yazılır**.
- `saved_sentences` + `saved_item_sentences`: bir kelime birden fazla cümlede geçebilir (many-to-many).
- Lemma her zaman normalize edilir (lowercase + kenar noktalama temizliği) — hem client (`lib/wordStatus.js`) hem server (`vocabService.normalizeLemma`).

Renkler: `client/src/lib/wordStatus.js` (`STATUS_BUBBLE`, `STATUS_TEXT`).

---

## 5. Sık Yapılan Değişiklikler

- **Yeni AI sağlayıcı** → `lib/aiClients.js`'e `callX` ekle + `callAI` switch'ine ekle, `001_init.sql`'deki provider CHECK'ini güncelle.
- **Yeni sayfa** → bkz. `docs/ADDING_A_FEATURE.md`.
- **Yeni dil** → bkz. `docs/ADDING_A_LANGUAGE.md`.
- **Kelime listesini büyüt** → `server/seed/words_en.json`'a ekle, DB'yi sil ve yeniden seed et (ya da yeni migration ile ekle).
- **Tüm endpoint listesi** → `docs/API.md`.

---

## 6. Güvenlik Notları

- Şifreler bcrypt ile hash'lenir.
- API anahtarları AES-256-GCM ile şifreli saklanır (`ENCRYPTION_KEY`), client'a maskeli döner.
- Üretimde mutlaka `.env` içinde güçlü `JWT_SECRET` ve `ENCRYPTION_KEY` ayarla (`.env.example`'a bak).
