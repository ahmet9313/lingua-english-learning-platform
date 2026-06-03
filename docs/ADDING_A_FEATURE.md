# Özellik Ekleme / Çıkarma Rehberi

## Yeni bir sayfa eklemek

Örnek: "Günlük" (journal) sayfası ekleyelim.

### Backend (gerekiyorsa)
1. **Tablo:** `server/src/db/migrations/003_journal.sql` oluştur (yeni numaralı migration). Server açılışta otomatik uygular.
2. **Route:** `server/src/routes/journal.routes.js` yaz. Mevcut bir route'u (örn. `stories.routes.js`) örnek al. `authRequired` kullan, `asyncH()` ile sar.
3. **Bağla:** `server/src/index.js`'e `app.use('/api/journal', require('./routes/journal.routes'));` ekle.

### Frontend
4. **API:** `client/src/api/endpoints.js`'e `export const journalApi = { list: () => http.get('/journal'), ... }` ekle.
5. **Sayfa:** `client/src/pages/Journal.jsx` oluştur. React Query (`useQuery`/`useMutation`) ile veriyi çek.
6. **Route:** `client/src/App.jsx`'e `<Route path="/journal" element={<Journal />} />` + başlık eşlemesine ekle.
7. **Nav:** `client/src/components/layout/SideNav.jsx`'deki `ITEMS` dizisine `{ to: '/journal', key: 'journal', icon: BookMarked }` ekle.
8. **i18n:** `tr.json` ve `en.json`'a `nav.journal` ve sayfaya özel anahtarları ekle.

## Bir özelliği kaldırmak

1. `SideNav.jsx` `ITEMS`'ten çıkar (menüden gizler).
2. `App.jsx`'ten route'u sil.
3. İlgili `pages/` dosyalarını sil.
4. Backend route'unu `index.js`'ten kaldır ve `routes/` dosyasını sil (veri tablolarını silmek istersen migration ekle; korumak istersen bırak).

Modüler yapı sayesinde bir özelliği kaldırmak diğerlerini etkilemez.

## Tekrar kullanılabilir parçalar (yeniden icat etme!)

| İhtiyaç | Kullan |
|---|---|
| Kelime sürükle-seç + renklendirme | `components/words/WordCanvas` |
| Kelime analizi + kaydet modalı | `components/words/WordAnalysisModal` |
| Yüzde ilerleme çubuğu | `components/progress/ProgressBar` |
| Sesli okuma | `components/tts/TTSButton` veya `hooks/useTTS` |
| Silme onayı ("emin misin?") | `components/common/ConfirmDialog` |
| Kütüphane kartı (kapak + ilerleme + sil) | `components/common/LibraryCard` |
| Ayarlanabilir bölünmüş panel | `hooks/useSplitPane` |
| Otomatik kayıt (debounce) | `hooks/useAutoSave` |
| AI çağrısı (server) | `lib/aiClients.callAI` + `services/aiKeys.requireAIKey` |
| SSE ilerleme yayını (server→client) | server'da `res.write('data: ...')`, client'ta `streamSSE` |

## Yeni AI sağlayıcı eklemek

`server/src/lib/aiClients.js`:
1. `callX({apiKey, model, system, prompt, json})` fonksiyonu yaz (mevcut `callOpenAI`'ı örnek al).
2. `callAI` switch'ine `case 'x': return callX(o);` ekle.
3. `001_init.sql`'deki `user_api_keys.provider` CHECK listesine `'x'` ekle (yeni migration ile).
4. `client/src/pages/Profile.jsx`'deki `PROVIDERS` dizisine ekle.
