# API Referansı

Tüm uçlar `/api` altında. 🔒 = JWT gerekli (`Authorization: Bearer <token>`). 🤖 = kullanıcının saklı AI anahtarını kullanır. 🌐 = ücretsiz dış servis proxy'si.

## Auth
| Method | Path | Açıklama |
|---|---|---|
| POST | `/auth/register` | Kayıt → `{token, user}` |
| POST | `/auth/login` | Giriş → `{token, user}` |
| GET | `/auth/me` 🔒 | Mevcut kullanıcı |
| POST | `/auth/logout` 🔒 | (no-op, client token siler) |

## Profile
| Method | Path | Açıklama |
|---|---|---|
| GET | `/profile` 🔒 | Kullanıcı bilgisi |
| PATCH | `/profile` 🔒 | ui_language, theme, tts_pref, tts_voice, translate_pref, email |
| POST | `/profile/avatar` 🔒 | multipart `avatar` → resim yükle |
| GET | `/profile/keys` 🔒 | Sağlayıcılar + maskeli anahtar |
| PUT | `/profile/keys/:provider` 🔒 | `{apiKey, model, label}` kaydet (şifreli) |
| DELETE | `/profile/keys/:provider` 🔒 | Anahtarı sil |

## Stats / Quote
| Method | Path | Açıklama |
|---|---|---|
| GET | `/stats/dashboard` 🔒 | Tüm sayaçlar + giriş serisi |
| POST | `/stats/activity` 🔒 | `{kind, amount, meta}` aktivite logla |
| GET | `/stats/quote/today` | Günün İngilizce sözü |

## Stories 🤖
| Method | Path | Açıklama |
|---|---|---|
| POST | `/stories/generate` 🔒🤖 | `{cefr, length}` → taze hikaye |
| GET | `/stories` 🔒 | Geçmiş |
| GET | `/stories/:id` 🔒 | Tek hikaye |
| DELETE | `/stories/:id` 🔒 | Sil |

## Assistant
| Method | Path | Açıklama |
|---|---|---|
| GET | `/assistant/personalities` 🔒 | 3 öğretmen |
| POST | `/assistant/session` 🔒 | Oturum başlat |
| POST | `/assistant/evaluate` 🔒🤖 | `{personality, source_text, user_translation}` → geri bildirim |

## Manga
| Method | Path | Açıklama |
|---|---|---|
| GET | `/manga/series?q=` 🔒 | Liste + arama (save% dahil) |
| POST | `/manga/series` 🔒 | Yeni seri |
| GET | `/manga/series/:id` 🔒 | Seri + sayfalar |
| PATCH | `/manga/series/:id` 🔒 | rename, split_ratio, split_direction, last_page_index |
| DELETE | `/manga/series/:id` 🔒 | Sil (dosyalar dahil) |
| POST | `/manga/series/:id/pages` 🔒 | multipart `images[]` yükle |
| GET | `/manga/pages/:pageId` 🔒 | Bloklar |
| POST | `/manga/pages/:pageId/ocr` 🔒🤖 | Görselden baloncuk metni (Gemini) |
| GET | `/manga/pages/:pageId/translate` 🔒🤖 | **SSE** — blokları çevir (% yayını) |
| POST | `/manga/pages/:pageId/blocks` 🔒 | Boş blok ekle |
| PATCH | `/manga/blocks/:id` 🔒 | Düzenle/sırala |
| DELETE | `/manga/blocks/:id` 🔒 | Sil |
| POST | `/manga/series/:id/autosave` 🔒 | Toplu blok + konum + split kaydı |

## Novels
| Method | Path | Açıklama |
|---|---|---|
| GET | `/novels` 🔒 | Liste |
| POST | `/novels` 🔒 | multipart `file` (pdf/epub/txt) **veya** `text` (yapıştır) |
| GET | `/novels/:id` 🔒 | Novel + parçalar |
| PATCH | `/novels/:id` 🔒 | title, part_size, last_part_index |
| DELETE | `/novels/:id` 🔒 | Sil |
| POST | `/novels/:id/repaginate` 🔒 | `{part_size}` → yeniden böl |
| POST | `/novels/:id/ai-fulltext` 🔒🤖 | Dağınık PDF metnini AI ile temizle |
| GET | `/novels/parts/:partId/blocks` 🔒 | Çeviri blokları |
| GET | `/novels/parts/:partId/translate` 🔒🤖 | **SSE** — böl + çevir (% yayını) |
| PATCH | `/novels/blocks/:id` 🔒 | Blok düzenle |

## Vocab
| Method | Path | Açıklama |
|---|---|---|
| GET | `/vocab/words?level=a1` 🔒 | CEFR listesi + kullanıcı durumu |
| POST | `/vocab/words/status-map` 🔒 | `{lemmas[]}` → durum haritası (renklendirme) |
| PUT | `/vocab/words/status` 🔒 | `{lemma, status}` upsert |
| GET | `/vocab/saved` 🔒 | Kaydedilen kelimeler + cümleler |
| POST | `/vocab/saved` 🔒 | Kaydet (lemma'ya göre upsert + cümle + AI detay) |
| PATCH | `/vocab/saved/:id` 🔒 | status, quick_translation, ai_detail güncelle |
| POST | `/vocab/saved/:id/ai-edit` 🔒🤖 | AI ile zenginleştir |
| DELETE | `/vocab/saved/:id` 🔒 | Sil |

## Practice
| Method | Path | Açıklama |
|---|---|---|
| GET | `/practice/deck?type=flashcard\|fillblank` 🔒 | Kaydedilenlerden deste üret |
| POST | `/practice/result` 🔒 | Sonuç kaydet |

## Translate / TTS
| Method | Path | Açıklama |
|---|---|---|
| POST | `/translate/quick` 🔒🌐 | Hızlı çeviri (MyMemory/Google) |
| POST | `/translate/dictionary` 🔒🌐 | Sözlük anlamları |
| POST | `/translate/ai` 🔒🤖 | Detaylı AI kelime analizi |
| GET | `/tts/voices` 🔒 | Edge ses listesi |
| POST | `/tts/speak` 🔒 | `{text, voice}` → mp3 (Edge). Hata → 503 + `fallback: webspeech` |
