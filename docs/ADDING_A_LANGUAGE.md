# Yeni Dil Ekleme (Arayüz Dili / i18n)

Tüm arayüz metinleri JSON dosyalarında. Yeni bir arayüz dili (örn. Almanca) eklemek 3 adım:

### 1. Locale dosyası oluştur
`client/src/i18n/locales/de.json` dosyasını oluştur. En kolayı `en.json`'u kopyalayıp değerleri çevirmek. **Anahtarları (key) değiştirme**, sadece değerleri çevir:

```json
{
  "nav": { "dashboard": "Startseite", "stories": "Geschichten", ... },
  ...
}
```

### 2. Kaydet
`client/src/i18n/index.jsx` içinde:

```js
import de from './locales/de.json';
const LOCALES = { tr, en, de };               // ekle
export const AVAILABLE_LANGS = [
  { id: 'tr', label: 'Türkçe' },
  { id: 'en', label: 'English' },
  { id: 'de', label: 'Deutsch' },              // ekle
];
```

### 3. (Opsiyonel) Profil seçeneği
`client/src/pages/Profile.jsx` içindeki dil `<select>`'ine yeni `<option>` ekle. TopBar'daki dil butonu sadece TR/EN arasında geçiş yapıyorsa, çoklu dil için orayı da `AVAILABLE_LANGS` üzerinden döngüye çevirebilirsin.

Bu kadar. `t('nav.dashboard')` çağrıları otomatik yeni dili kullanır. Eksik anahtar olursa İngilizce'ye, o da yoksa anahtarın kendisine düşer (güvenli fallback).

---

## Öğretilen dili değiştirmek (İngilizce → başka)

Şu an platform **İngilizce öğretiyor** (kaynak dil EN, açıklama dili TR). Bunu değiştirmek daha kapsamlı:

- **Kelime listesi:** `server/seed/words_en.json` → hedef dilin CEFR kelime listesiyle değiştir.
- **Çeviri yönü:** `server/src/lib/translateFree.js` içindeki `from='en'`, `to='tr'` varsayılanlarını değiştir.
- **Prompt'lar:** `server/src/lib/promptTemplates.js` içindeki "English" referanslarını güncelle.
- **TTS sesleri:** `server/src/lib/ttsEdge.js`'deki `VOICES` listesine hedef dil seslerini ekle.

Mimari dil-agnostik tasarlandığı için bu noktalar dışında değişiklik gerekmez.
