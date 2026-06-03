import { useState, useEffect } from 'react';
import { Zap, BookOpen, Sparkles, GraduationCap, Check } from 'lucide-react';
import clsx from 'clsx';
import Modal from '../common/Modal';
import Button from '../common/Button';
import TTSButton from '../tts/TTSButton';
import { CenterSpinner } from '../common/misc';
import { translateApi, vocabApi } from '../../api/endpoints';
import { normalizeLemma } from '../../lib/wordStatus';
import { useI18n } from '../../i18n';

// Central word/phrase analysis: quick translate, dictionary, detailed AI + save.
// Reused by story, assistant, manga block, novel block, word list.
export default function WordAnalysisModal({ open, onClose, text, sentence, sourceType, sourceRef, onSaved }) {
  const { t } = useI18n();
  const [tab, setTab] = useState('quick');
  const [quick, setQuick] = useState(null);
  const [dict, setDict] = useState(null);
  const [ai, setAi] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTab('quick');
    setQuick(null);
    setDict(null);
    setAi(null);
    setSaved(false);
    // auto-load quick translate
    setLoading(true);
    translateApi
      .quick(text)
      .then((r) => setQuick(r))
      .catch(() => setQuick({ translation: t('common.error') }))
      .finally(() => setLoading(false));
  }, [open, text]); // eslint-disable-line

  const loadDict = async () => {
    setTab('dictionary');
    if (dict) return;
    setLoading(true);
    try {
      setDict(await translateApi.dictionary(text));
    } catch (e) {
      setDict({ meanings: [], translations: [] });
    } finally {
      setLoading(false);
    }
  };

  const loadAI = async () => {
    setTab('detailed');
    if (ai) return;
    setLoading(true);
    try {
      const r = await translateApi.ai(text, sentence);
      setAi(r.analysis);
    } catch (e) {
      setAi({ translation: '', meaning: e.message });
    } finally {
      setLoading(false);
    }
  };

  const save = async (status) => {
    const payload = {
      lemma: text,
      status,
      quick_translation: quick?.translation || null,
      dictionary: dict || null,
      ai_detail: ai || null,
      sentence: sentence || null,
      source_type: sourceType || null,
      source_ref: sourceRef || null,
    };
    const r = await vocabApi.save(payload);
    setSaved(true);
    // Tüm WordCanvas'lara anında renk güncellemesi için yayın yap.
    window.dispatchEvent(
      new CustomEvent('lingua:wordStatus', { detail: { lemma: normalizeLemma(text), status } })
    );
    if (onSaved) onSaved(r.item);
  };

  const tabs = [
    { id: 'quick', label: t('wordModal.quick'), icon: Zap, onClick: () => setTab('quick') },
    { id: 'dictionary', label: t('wordModal.dictionary'), icon: BookOpen, onClick: loadDict },
    { id: 'detailed', label: t('wordModal.detailed'), icon: Sparkles, onClick: loadAI },
  ];

  return (
    <Modal open={open} onClose={onClose} maxWidth="max-w-lg">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <span className="text-[10px] font-black text-indigo-500 uppercase tracking-widest">{t('wordModal.analyzing')}</span>
          <h2 className="text-xl md:text-2xl font-black text-slate-900 dark:text-white">{text}</h2>
        </div>
        <TTSButton text={text} />
      </div>

      {/* tabs */}
      <div className="flex gap-1 mb-4 bg-slate-100 dark:bg-slate-900/50 p-1 rounded-lg">
        {tabs.map((tb) => (
          <button
            key={tb.id}
            onClick={tb.onClick}
            className={clsx(
              'flex-1 flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-xs font-bold transition-colors',
              tab === tb.id ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-sm' : 'text-slate-500'
            )}
          >
            <tb.icon className="w-3.5 h-3.5" /> {tb.label}
          </button>
        ))}
      </div>

      <div className="min-h-[120px]">
        {loading ? (
          <CenterSpinner />
        ) : tab === 'quick' ? (
          <div className="space-y-3">
            <div className="bg-slate-50 dark:bg-slate-900 p-4 rounded-xl border border-slate-100 dark:border-slate-700">
              <h3 className="text-[10px] font-black text-slate-400 uppercase mb-1">{quick?.source || t('wordModal.quick')}</h3>
              <p className="text-lg font-bold text-slate-900 dark:text-white">{quick?.translation || '—'}</p>
            </div>
            <Button variant="primary" className="w-full" onClick={loadAI}>
              <Sparkles className="w-4 h-4" /> {t('wordModal.detailedAnalyze')}
            </Button>
          </div>
        ) : tab === 'dictionary' ? (
          <div className="space-y-3">
            {dict?.phonetic && <p className="text-sm text-slate-500 font-mono">{dict.phonetic}</p>}
            {dict?.translations?.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {dict.translations.map((tr, i) => (
                  <span key={i} className="px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 text-sm font-medium">
                    {tr}
                  </span>
                ))}
              </div>
            )}
            {(dict?.meanings || []).map((m, i) => (
              <div key={i} className="border-l-2 border-slate-200 dark:border-slate-700 pl-3">
                <span className="text-[10px] font-bold text-slate-400 uppercase">{m.pos}</span>
                {m.definitions.map((d, j) => (
                  <p key={j} className="text-sm text-slate-700 dark:text-slate-300 mt-1">
                    • {d.definition}
                  </p>
                ))}
              </div>
            ))}
            {!dict?.meanings?.length && !dict?.translations?.length && (
              <p className="text-sm text-slate-400">{t('common.empty')}</p>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {ai && (
              <>
                <div className="bg-blue-50 dark:bg-blue-900/30 p-3 rounded-xl border border-blue-100 dark:border-blue-800">
                  <h3 className="text-[10px] font-black text-blue-500 uppercase mb-1">{t('wordModal.translation')}</h3>
                  <p className="text-lg font-bold text-slate-900 dark:text-white">{ai.translation}</p>
                </div>
                {ai.meaning && (
                  <div>
                    <h3 className="text-[10px] font-black text-slate-400 uppercase mb-1">{t('wordModal.meaning')}</h3>
                    <p className="text-sm text-slate-700 dark:text-slate-300">{ai.meaning}</p>
                  </div>
                )}
                {ai.usage_here && (
                  <div>
                    <h3 className="text-[10px] font-black text-slate-400 uppercase mb-1">{t('wordModal.usage')}</h3>
                    <p className="text-sm italic text-slate-600 dark:text-slate-400 border-l-2 border-blue-300 pl-3">{ai.usage_here}</p>
                  </div>
                )}
                {ai.examples?.length > 0 && (
                  <div>
                    <h3 className="text-[10px] font-black text-slate-400 uppercase mb-2">{t('wordModal.examples')}</h3>
                    <div className="space-y-2">
                      {ai.examples.map((ex, i) => (
                        <div key={i} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-800 text-sm">
                          <p className="font-semibold text-slate-800 dark:text-slate-200">{ex.en}</p>
                          <p className="text-blue-600 dark:text-blue-400 mt-0.5">{ex.tr}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* save actions */}
      <div className="flex gap-2 mt-5 pt-4 border-t border-slate-100 dark:border-slate-700">
        {saved ? (
          <div className="flex-1 flex items-center justify-center gap-1.5 text-emerald-600 font-bold text-sm py-2">
            <Check className="w-4 h-4" /> {t('wordModal.saved')}
          </div>
        ) : (
          <>
            <Button variant="secondary" className="flex-1" onClick={() => save('learning')}>
              <GraduationCap className="w-4 h-4" /> {t('wordModal.markLearning')}
            </Button>
            <Button variant="success" className="flex-1" onClick={() => save('known')}>
              <Check className="w-4 h-4" /> {t('wordModal.markKnown')}
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}
