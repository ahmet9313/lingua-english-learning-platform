-- Kullanıcının varsayılan kelime görünümü (baloncuk | metin) — story/manga/novel'de kullanılır.
ALTER TABLE users ADD COLUMN word_view TEXT NOT NULL DEFAULT 'bubble';
