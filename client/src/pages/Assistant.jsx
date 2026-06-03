import { useState } from 'react';
import { Smile, GraduationCap, Flame, Send, Type, LayoutGrid } from 'lucide-react';
import Button from '../components/common/Button';
import ProgressBar from '../components/progress/ProgressBar';
import WordCanvas from '../components/words/WordCanvas';
import WordAnalysisModal from '../components/words/WordAnalysisModal';
import TTSButton from '../components/tts/TTSButton';
import { assistantApi } from '../api/endpoints';
import { useI18n } from '../i18n';

const TEACHERS = [
  { id: 'easy', icon: Smile, color: 'emerald' },
  { id: 'normal', icon: GraduationCap, color: 'blue' },
  { id: 'strict', icon: Flame, color: 'red' },
];

export default function Assistant() {
  const { t } = useI18n();
  const [personality, setPersonality] = useState('normal');
  const [source, setSource] = useState('The old man looked at the sea and smiled, remembering his youth.');
  const [translation, setTranslation] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState('bubble');
  const [sel, setSel] = useState(null);

  const evaluate = async () => {
    if (!translation.trim()) return;
    setBusy(true);
    setFeedback('');
    try {
      const r = await assistantApi.evaluate({ personality, source_text: source, user_translation: translation });
      setFeedback(r.feedback);
    } catch (e) {
      setFeedback(e.message);
    } finally {
      setBusy(false);
    }
  };

  const colorOf = (id) => TEACHERS.find((tt) => tt.id === id).color;

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-5">
      <h1 className="text-2xl font-black text-slate-900 dark:text-white">{t('assistant.title')}</h1>

      {/* Teacher picker */}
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
                  active
                    ? `border-${tc.color}-500 bg-${tc.color}-50 dark:bg-${tc.color}-900/30`
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <tc.icon className={`w-6 h-6 text-${tc.color}-500`} />
                <span className="text-xs font-bold">{t(`assistant.${tc.id}`)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Source text */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-slate-400 uppercase">{t('assistant.sourceText')}</span>
          <div className="flex items-center gap-1">
            <TTSButton text={source} size="sm" />
            <div className="flex bg-slate-100 dark:bg-slate-700 rounded-lg p-0.5">
              <button onClick={() => setMode('bubble')} className={`p-1 rounded ${mode === 'bubble' ? 'bg-white dark:bg-slate-600' : ''}`}>
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => setMode('text')} className={`p-1 rounded ${mode === 'text' ? 'bg-white dark:bg-slate-600' : ''}`}>
                <Type className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
        <WordCanvas key={source} text={source} mode={mode} onSelect={(text) => setSel({ text, sentence: source })} />
        <textarea
          value={source}
          onChange={(e) => setSource(e.target.value)}
          className="mt-3 w-full text-sm p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-indigo-500"
          rows={2}
          placeholder={t('assistant.sourceText')}
        />
      </div>

      {/* Your translation */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700">
        <span className="text-xs font-bold text-slate-400 uppercase">{t('assistant.yourTranslation')}</span>
        <textarea
          value={translation}
          onChange={(e) => setTranslation(e.target.value)}
          rows={3}
          className="mt-1.5 w-full p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-indigo-500"
          placeholder={t('assistant.yourTranslation')}
        />
        <Button className="w-full mt-2" onClick={evaluate} disabled={busy || !translation.trim()}>
          <Send className="w-4 h-4" /> {busy ? t('assistant.evaluating') : t('assistant.evaluate')}
        </Button>
        {busy && <ProgressBar indeterminate className="mt-2" label={t('assistant.evaluating')} />}
      </div>

      {feedback && (
        <div className="bg-slate-900 dark:bg-slate-950 text-slate-100 rounded-2xl p-4 md:p-5 animate-fade-in">
          {feedback.split('\n').map((line, i) => (
            <p key={i} className="leading-relaxed text-sm" dangerouslySetInnerHTML={{ __html: line.replace(/\*\*(.*?)\*\*/g, '<strong class="text-emerald-400">$1</strong>') }} />
          ))}
        </div>
      )}

      <WordAnalysisModal open={!!sel} onClose={() => setSel(null)} text={sel?.text} sentence={sel?.sentence} sourceType="assistant" />
    </div>
  );
}
