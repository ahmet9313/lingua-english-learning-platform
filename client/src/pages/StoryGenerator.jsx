import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Wand2, Type, LayoutGrid, Trash2 } from 'lucide-react';
import Button from '../components/common/Button';
import ProgressBar from '../components/progress/ProgressBar';
import WordCanvas from '../components/words/WordCanvas';
import WordAnalysisModal from '../components/words/WordAnalysisModal';
import TTSButton from '../components/tts/TTSButton';
import { CefrBadge, EmptyState } from '../components/common/misc';
import { storiesApi } from '../api/endpoints';
import { CEFR_LEVELS, STORY_LENGTHS } from '../lib/cefr';
import { useI18n } from '../i18n';

// Pick the sentence a selected word belongs to (rough split on . ! ?)
function sentenceOf(text, selected) {
  const sentences = text.split(/(?<=[.!?])\s+/);
  return sentences.find((s) => s.includes(selected)) || text;
}

export default function StoryGenerator() {
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const [cefr, setCefr] = useState('b1');
  const [length, setLength] = useState('short');
  const [story, setStory] = useState(null);
  const [mode, setMode] = useState('bubble');
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState(null);

  const { data: history } = useQuery({ queryKey: ['stories'], queryFn: storiesApi.list });

  const generate = async () => {
    setBusy(true);
    setStory(null);
    try {
      const r = await storiesApi.generate({ cefr, length });
      setStory(r.story);
      qc.invalidateQueries({ queryKey: ['stories'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (e) {
      alert(e.message);
    } finally {
      setBusy(false);
    }
  };

  const onSelect = (text) => setSel({ text, sentence: story ? sentenceOf(story.body, text) : '' });

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-black text-slate-900 dark:text-white">{t('stories.title')}</h1>
        <p className="text-sm text-slate-400">{t('stories.newEachTime')}</p>
      </div>

      {/* Controls */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700 space-y-3">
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
        <Button className="w-full" onClick={generate} disabled={busy}>
          <Wand2 className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} /> {busy ? t('stories.generating') : t('stories.generate')}
        </Button>
        {busy && <ProgressBar indeterminate label={t('stories.generating')} />}
      </div>

      {/* Story display */}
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
          <WordCanvas text={story.body} mode={mode} onSelect={onSelect} />
        </div>
      )}

      {/* History */}
      <div>
        <h3 className="font-bold text-sm text-slate-500 uppercase mb-2">{t('stories.history')}</h3>
        {!history?.stories?.length ? (
          <EmptyState message={t('common.empty')} icon={Wand2} />
        ) : (
          <div className="grid sm:grid-cols-2 gap-2">
            {history.stories.map((s) => (
              <div key={s.id} className="flex items-center justify-between bg-white dark:bg-slate-800 rounded-lg p-3 border border-slate-200 dark:border-slate-700">
                <button
                  className="text-left min-w-0 flex-1"
                  onClick={async () => {
                    const r = await storiesApi.get(s.id);
                    setStory(r.story);
                  }}
                >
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
