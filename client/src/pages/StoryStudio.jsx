import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Wand2, Type, LayoutGrid, Trash2, Smile, GraduationCap, Flame, Send,
} from 'lucide-react';
import Button from '../components/common/Button';
import ProgressBar from '../components/progress/ProgressBar';
import WordCanvas from '../components/words/WordCanvas';
import WordAnalysisModal from '../components/words/WordAnalysisModal';
import TTSButton from '../components/tts/TTSButton';
import { CefrBadge, EmptyState } from '../components/common/misc';
import { storiesApi, assistantApi } from '../api/endpoints';
import { CEFR_LEVELS, STORY_LENGTHS } from '../lib/cefr';
import { useI18n } from '../i18n';

const TEACHERS = [
  { id: 'easy', icon: Smile, color: 'emerald' },
  { id: 'normal', icon: GraduationCap, color: 'blue' },
  { id: 'strict', icon: Flame, color: 'red' },
];

// Pick the sentence a selected word belongs to (rough split on . ! ?)
function sentenceOf(text, selected) {
  const sentences = String(text || '').split(/(?<=[.!?])\s+/);
  return sentences.find((s) => s.includes(selected)) || text;
}

// Birleşik sayfa: AI hikaye üret → aynı hikaye üzerinde öğretmenle çeviri alıştırması.
export default function StoryStudio() {
  const { t, lang } = useI18n();
  const qc = useQueryClient();

  // --- story generation ---
  const [cefr, setCefr] = useState('b1');
  const [length, setLength] = useState('short');
  const [story, setStory] = useState(null);
  const [mode, setMode] = useState('bubble');
  const [genBusy, setGenBusy] = useState(false);
  const [sel, setSel] = useState(null);

  // --- translation practice (assistant) ---
  const [personality, setPersonality] = useState('normal');
  const [source, setSource] = useState('');
  const [translation, setTranslation] = useState('');
  const [feedback, setFeedback] = useState('');
  const [evalBusy, setEvalBusy] = useState(false);

  const { data: history } = useQuery({ queryKey: ['stories'], queryFn: storiesApi.list });

  const generate = async () => {
    setGenBusy(true);
    setStory(null);
    setFeedback('');
    try {
      const r = await storiesApi.generate({ cefr, length });
      setStory(r.story);
      setSource(r.story.body); // hikaye, çeviri alıştırmasının kaynağı olur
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
    setSource(r.story.body);
    setFeedback('');
  };

  const evaluate = async () => {
    if (!translation.trim() || !source.trim()) return;
    setEvalBusy(true);
    setFeedback('');
    try {
      const r = await assistantApi.evaluate({ personality, source_text: source, user_translation: translation });
      setFeedback(r.feedback);
    } catch (e) {
      setFeedback(e.message);
    } finally {
      setEvalBusy(false);
    }
  };

  const onSelect = (text) => setSel({ text, sentence: sentenceOf(source || story?.body, text) });

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-black text-slate-900 dark:text-white">{t('studio.title')}</h1>
        <p className="text-sm text-slate-400">{t('studio.subtitle')}</p>
      </div>

      {/* ===== 1) HİKAYE ÜRET ===== */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700 space-y-3">
        <h2 className="font-bold text-sm uppercase text-slate-400 flex items-center gap-1.5">
          <Wand2 className="w-4 h-4" /> {t('stories.title')}
        </h2>
        <div>
          <span className="text-xs font-bold text-slate-400 uppercase">{t('stories.level')}</span>
          <div className="flex flex-wrap gap-1.5 mt-1.5">
            {CEFR_LEVELS.map((l) => (
              <button
                key={l}
                onClick={() => setCefr(l)}
                className={`px-3 py-1.5 rounded-lg text-sm font-bold uppercase transition-colors ${
                  cefr === l ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-500'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="text-xs font-bold text-slate-400 uppercase">{t('stories.length')}</span>
          <div className="flex flex-wrap gap-1.5 mt-1.5">
            {STORY_LENGTHS.map((l) => (
              <button
                key={l.id}
                onClick={() => setLength(l.id)}
                className={`px-3 py-1.5 rounded-lg text-sm font-bold transition-colors ${
                  length === l.id ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-500'
                }`}
              >
                {lang === 'tr' ? l.tr : l.en}
              </button>
            ))}
          </div>
        </div>
        <Button className="w-full" onClick={generate} disabled={genBusy}>
          <Wand2 className={`w-4 h-4 ${genBusy ? 'animate-spin' : ''}`} /> {genBusy ? t('stories.generating') : t('stories.generate')}
        </Button>
        {genBusy && <ProgressBar indeterminate label={t('stories.generating')} />}
      </div>

      {/* ===== 2) HİKAYE GÖRÜNÜMÜ (kelime seç + sesli oku) ===== */}
      {story && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 md:p-6 border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <h2 className="font-bold text-lg">{story.title}</h2>
              <CefrBadge level={story.cefr} />
            </div>
            <div className="flex items-center gap-1">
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
          <WordCanvas key={story.id + mode} text={story.body} mode={mode} onSelect={onSelect} />
        </div>
      )}

      {/* ===== 3) ÇEVİRİ ALIŞTIRMASI (öğretmen) ===== */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700 space-y-3">
        <h2 className="font-bold text-sm uppercase text-slate-400 flex items-center gap-1.5">
          <GraduationCap className="w-4 h-4" /> {t('assistant.title')}
        </h2>

        {/* teacher picker */}
        <div>
          <span className="text-xs font-bold text-slate-400 uppercase">{t('assistant.chooseTeacher')}</span>
          <div className="grid grid-cols-3 gap-2 mt-1.5">
            {TEACHERS.map((tc) => {
              const active = personality === tc.id;
              return (
                <button
                  key={tc.id}
                  onClick={() => setPersonality(tc.id)}
                  className={`p-3 rounded-xl border-2 flex flex-col items-center gap-1 transition-colors ${
                    active ? `border-${tc.color}-500 bg-${tc.color}-50 dark:bg-${tc.color}-900/30` : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <tc.icon className={`w-6 h-6 text-${tc.color}-500`} />
                  <span className="text-xs font-bold">{t(`assistant.${tc.id}`)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* source (defaults to generated story, editable / pasteable) */}
        <div>
          <span className="text-xs font-bold text-slate-400 uppercase">{t('assistant.sourceText')}</span>
          <textarea
            value={source}
            onChange={(e) => setSource(e.target.value)}
            rows={3}
            placeholder={t('studio.sourcePlaceholder')}
            className="mt-1.5 w-full p-3 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        {/* your translation */}
        <div>
          <span className="text-xs font-bold text-slate-400 uppercase">{t('assistant.yourTranslation')}</span>
          <textarea
            value={translation}
            onChange={(e) => setTranslation(e.target.value)}
            rows={3}
            placeholder={t('assistant.yourTranslation')}
            className="mt-1.5 w-full p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <Button className="w-full" onClick={evaluate} disabled={evalBusy || !translation.trim() || !source.trim()}>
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

      {/* ===== Geçmiş hikayeler ===== */}
      <div>
        <h3 className="font-bold text-sm text-slate-500 uppercase mb-2">{t('stories.history')}</h3>
        {!history?.stories?.length ? (
          <EmptyState message={t('common.empty')} icon={Wand2} />
        ) : (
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
        )}
      </div>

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
