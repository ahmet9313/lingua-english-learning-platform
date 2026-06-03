import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Wand2, Type, LayoutGrid, Trash2, Smile, GraduationCap, Flame, Send, Sparkles,
} from 'lucide-react';
import Button from '../components/common/Button';
import ProgressBar from '../components/progress/ProgressBar';
import WordCanvas from '../components/words/WordCanvas';
import WordAnalysisModal from '../components/words/WordAnalysisModal';
import TTSButton from '../components/tts/TTSButton';
import { CefrBadge, EmptyState } from '../components/common/misc';
import { storiesApi, assistantApi } from '../api/endpoints';
import { CEFR_LEVELS, STORY_LENGTHS } from '../lib/cefr';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n';

const TEACHERS = [
  { id: 'easy', icon: Smile, color: 'emerald' },
  { id: 'normal', icon: GraduationCap, color: 'blue' },
  { id: 'strict', icon: Flame, color: 'red' },
];

function sentenceOf(text, selected) {
  const sentences = String(text || '').split(/(?<=[.!?])\s+/);
  return sentences.find((s) => s.includes(selected)) || text;
}

// Gövdenin başındaki başlık satırını çıkar (başlık zaten ayrı gösteriliyor).
function stripTitle(body, title) {
  const lines = String(body || '').split('\n');
  let i = 0;
  while (i < lines.length && !lines[i].trim()) i++;
  if (i < lines.length) {
    const firstClean = lines[i].replace(/^#+\s*/, '').replace(/[*_#]/g, '').trim();
    if (title && firstClean.toLowerCase() === title.trim().toLowerCase()) {
      lines.splice(0, i + 1);
    }
  }
  return lines.join('\n').replace(/^[\s\n]+/, '');
}

// Birleşik sayfa: AI hikaye üret → aynı hikaye (baloncuklu, orijinal korunur)
// üzerinde öğretmenle çeviri alıştırması. Ayrı "İngilizce Metin" kutusu yok.
export default function StoryStudio() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();

  const [cefr, setCefr] = useState('b1');
  const [length, setLength] = useState('short');
  const [story, setStory] = useState(null);
  const [mode, setMode] = useState(user?.word_view || 'bubble');
  const [genBusy, setGenBusy] = useState(false);
  const [sel, setSel] = useState(null);

  const [personality, setPersonality] = useState('normal');
  const [translation, setTranslation] = useState('');
  const [feedback, setFeedback] = useState('');
  const [evalBusy, setEvalBusy] = useState(false);

  const { data: history } = useQuery({ queryKey: ['stories'], queryFn: storiesApi.list });

  const generate = async () => {
    setGenBusy(true);
    setStory(null);
    setFeedback('');
    setTranslation('');
    try {
      const r = await storiesApi.generate({ cefr, length });
      setStory(r.story);
      qc.invalidateQueries({ queryKey: ['stories'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (e) {
      alert(e.message);
    } finally {
      setGenBusy(false);
    }
  };

  const loadStory = async (id) => {
    const r = await storiesApi.get(id);
    setStory(r.story);
    setFeedback('');
    setTranslation('');
  };

  const evaluate = async () => {
    if (!translation.trim() || !story) return;
    setEvalBusy(true);
    setFeedback('');
    try {
      const r = await assistantApi.evaluate({ personality, source_text: story.body, user_translation: translation });
      setFeedback(r.feedback);
    } catch (e) {
      setFeedback(e.message);
    } finally {
      setEvalBusy(false);
    }
  };

  // Gösterilen gövde: başlıksız, orijinal satır/paragraf yapısı korunur.
  const displayBody = story ? stripTitle(story.body, story.title) : '';

  const onSelect = (text) => setSel({ text, sentence: sentenceOf(displayBody, text) });

  const Chip = ({ active, onClick, children }) => (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 rounded-lg text-sm font-bold uppercase transition-colors ${
        active ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-100 dark:bg-slate-700/60 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700'
      }`}
    >
      {children}
    </button>
  );

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-black text-slate-900 dark:text-white">{t('studio.title')}</h1>
        <p className="text-sm text-slate-400">{t('studio.subtitle')}</p>
      </div>

      {/* ===== ÜRETİM KONTROLLERİ (kompakt) ===== */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-400 uppercase shrink-0">{t('stories.level')}</span>
            <div className="flex flex-wrap gap-1.5">
              {CEFR_LEVELS.map((l) => (
                <Chip key={l} active={cefr === l} onClick={() => setCefr(l)}>{l}</Chip>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-400 uppercase shrink-0">{t('stories.length')}</span>
            <div className="flex flex-wrap gap-1.5">
              {STORY_LENGTHS.map((l) => (
                <Chip key={l.id} active={length === l.id} onClick={() => setLength(l.id)}>
                  {lang === 'tr' ? l.tr : l.en}
                </Chip>
              ))}
            </div>
          </div>
        </div>
        <Button className="w-full mt-3" onClick={generate} disabled={genBusy}>
          <Wand2 className={`w-4 h-4 ${genBusy ? 'animate-spin' : ''}`} /> {genBusy ? t('stories.generating') : t('stories.generate')}
        </Button>
        {genBusy && <ProgressBar indeterminate label={t('stories.generating')} className="mt-3" />}
      </div>

      {/* ===== HİKAYE + ÇEVİRİ ALIŞTIRMASI (tek kart) ===== */}
      {!story ? (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700">
          <EmptyState message={t('studio.empty')} icon={Sparkles} />
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
          {/* hikaye başlık + kontroller */}
          <div className="flex items-center justify-between gap-2 p-4 border-b border-slate-100 dark:border-slate-700">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="font-bold text-lg truncate">{story.title}</h2>
              <CefrBadge level={story.cefr} />
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <TTSButton text={story.body} />
              <div className="flex bg-slate-100 dark:bg-slate-700 rounded-lg p-0.5">
                <button onClick={() => setMode('bubble')} className={`p-1.5 rounded ${mode === 'bubble' ? 'bg-white dark:bg-slate-600' : ''}`} title={t('words.bubbleMode')}>
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button onClick={() => setMode('text')} className={`p-1.5 rounded ${mode === 'text' ? 'bg-white dark:bg-slate-600' : ''}`} title={t('words.textMode')}>
                  <Type className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* KAYNAK: baloncuklu, seçilebilir, orijinal görünüm korunur */}
          <div className="p-4">
            <WordCanvas key={story.id + mode} text={displayBody} mode={mode} onSelect={onSelect} />
          </div>

          {/* ÇEVİRİ ALIŞTIRMASI */}
          <div className="p-4 border-t border-slate-100 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/30 space-y-3">
            <span className="text-xs font-bold text-slate-400 uppercase flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4" /> {t('assistant.title')}
            </span>

            {/* öğretmen seçimi — kompakt satır */}
            <div className="grid grid-cols-3 gap-2">
              {TEACHERS.map((tc) => {
                const active = personality === tc.id;
                return (
                  <button
                    key={tc.id}
                    onClick={() => setPersonality(tc.id)}
                    className={`py-2 rounded-lg border flex items-center justify-center gap-1.5 text-xs font-bold transition-colors ${
                      active ? `border-${tc.color}-500 bg-${tc.color}-50 dark:bg-${tc.color}-900/30 text-${tc.color}-600` : 'border-slate-200 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    <tc.icon className={`w-4 h-4 ${active ? `text-${tc.color}-500` : ''}`} /> {t(`assistant.${tc.id}`)}
                  </button>
                );
              })}
            </div>

            <textarea
              value={translation}
              onChange={(e) => setTranslation(e.target.value)}
              rows={3}
              placeholder={t('assistant.yourTranslation')}
              className="w-full p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
            />
            <Button className="w-full" onClick={evaluate} disabled={evalBusy || !translation.trim()}>
              <Send className="w-4 h-4" /> {evalBusy ? t('assistant.evaluating') : t('assistant.evaluate')}
            </Button>
            {evalBusy && <ProgressBar indeterminate label={t('assistant.evaluating')} />}

            {feedback && (
              <div className="bg-slate-900 dark:bg-slate-950 text-slate-100 rounded-xl p-4 animate-fade-in">
                {feedback.split('\n').map((line, i) => (
                  <p key={i} className="leading-relaxed text-sm" dangerouslySetInnerHTML={{ __html: line.replace(/\*\*(.*?)\*\*/g, '<strong class="text-emerald-400">$1</strong>') }} />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===== Geçmiş hikayeler ===== */}
      {history?.stories?.length > 0 && (
        <div>
          <h3 className="font-bold text-sm text-slate-500 uppercase mb-2">{t('stories.history')}</h3>
          <div className="grid sm:grid-cols-2 gap-2">
            {history.stories.map((s) => (
              <div key={s.id} className="flex items-center justify-between bg-white dark:bg-slate-800 rounded-lg p-3 border border-slate-200 dark:border-slate-700">
                <button className="text-left min-w-0 flex-1" onClick={() => loadStory(s.id)}>
                  <span className="font-semibold text-sm truncate block">{s.title}</span>
                  <CefrBadge level={s.cefr} />
                </button>
                <button
                  onClick={async () => {
                    await storiesApi.remove(s.id);
                    qc.invalidateQueries({ queryKey: ['stories'] });
                  }}
                  className="p-1.5 text-slate-400 hover:text-red-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <WordAnalysisModal
        open={!!sel}
        onClose={() => setSel(null)}
        text={sel?.text}
        sentence={sel?.sentence}
        sourceType="story"
        sourceRef={story ? String(story.id) : null}
      />
    </div>
  );
}
