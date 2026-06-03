import { useState, useEffect, useCallback } from 'react';
import { Layers, PencilLine, RotateCcw, Check, X, ArrowRight } from 'lucide-react';
import Button from '../../components/common/Button';
import TTSButton from '../../components/tts/TTSButton';
import { EmptyState, CenterSpinner } from '../../components/common/misc';
import { practiceApi } from '../../api/endpoints';
import { useI18n } from '../../i18n';

export default function PracticeHub() {
  const { t } = useI18n();
  const [type, setType] = useState('flashcard');
  const [cards, setCards] = useState(null);
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [answer, setAnswer] = useState('');
  const [result, setResult] = useState(null);
  const [score, setScore] = useState({ correct: 0, total: 0 });

  const load = useCallback(async (tp) => {
    setCards(null);
    setIdx(0);
    setRevealed(false);
    setAnswer('');
    setResult(null);
    setScore({ correct: 0, total: 0 });
    const r = await practiceApi.deck(tp, 20);
    setCards(r.cards);
  }, []);

  useEffect(() => {
    load(type);
  }, [type, load]);

  const card = cards?.[idx];

  const record = async (correct) => {
    setScore((s) => ({ correct: s.correct + (correct ? 1 : 0), total: s.total + 1 }));
    if (card) practiceApi.result({ saved_item_id: card.id, exercise_type: type, correct }).catch(() => {});
  };

  const nextCard = () => {
    setRevealed(false);
    setAnswer('');
    setResult(null);
    setIdx((i) => i + 1);
  };

  const checkBlank = () => {
    const ok = answer.trim().toLowerCase() === (card.lemma || '').toLowerCase();
    setResult(ok);
    record(ok);
  };

  const flashAnswer = (correct) => {
    record(correct);
    nextCard();
  };

  return (
    <div className="p-4 md:p-6 max-w-xl mx-auto space-y-4">
      <h1 className="text-2xl font-black text-slate-900 dark:text-white">{t('practice.title')}</h1>

      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => setType('flashcard')}
          className={`p-3 rounded-xl border-2 flex items-center justify-center gap-2 font-bold text-sm ${
            type === 'flashcard' ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600' : 'border-slate-200 dark:border-slate-700 text-slate-500'
          }`}
        >
          <Layers className="w-4 h-4" /> {t('practice.flashcards')}
        </button>
        <button
          onClick={() => setType('fillblank')}
          className={`p-3 rounded-xl border-2 flex items-center justify-center gap-2 font-bold text-sm ${
            type === 'fillblank' ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600' : 'border-slate-200 dark:border-slate-700 text-slate-500'
          }`}
        >
          <PencilLine className="w-4 h-4" /> {t('practice.fillblank')}
        </button>
      </div>

      {cards === null ? (
        <CenterSpinner />
      ) : !cards.length ? (
        <EmptyState message={t('practice.noData')} />
      ) : idx >= cards.length ? (
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-8 text-center border border-slate-200 dark:border-slate-700">
          <div className="text-4xl font-black text-indigo-600">
            {score.correct}/{score.total}
          </div>
          <p className="text-slate-400 mt-1 mb-4">{t('practice.score')}</p>
          <Button onClick={() => load(type)}>
            <RotateCcw className="w-4 h-4" /> {t('practice.title')}
          </Button>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-200 dark:border-slate-700 min-h-[240px] flex flex-col">
          <div className="text-xs text-slate-400 font-bold mb-4">
            {idx + 1} / {cards.length}
          </div>

          {type === 'flashcard' ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center">
              <div className="flex items-center gap-2">
                <h2 className="text-3xl font-black text-slate-900 dark:text-white">{card.lemma}</h2>
                <TTSButton text={card.lemma} />
              </div>
              {revealed ? (
                <>
                  <p className="text-xl text-indigo-600 dark:text-indigo-400 font-bold mt-3">{card.translation}</p>
                  {card.example && <p className="text-sm text-slate-400 mt-2 italic">{card.example.en}</p>}
                  <div className="flex gap-2 mt-6">
                    <Button variant="danger" onClick={() => flashAnswer(false)}>
                      <X className="w-4 h-4" /> {t('practice.wrong')}
                    </Button>
                    <Button variant="success" onClick={() => flashAnswer(true)}>
                      <Check className="w-4 h-4" /> {t('practice.correct')}
                    </Button>
                  </div>
                </>
              ) : (
                <Button variant="secondary" className="mt-6" onClick={() => setRevealed(true)}>
                  {t('practice.showAnswer')}
                </Button>
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-center">
              <p className="text-lg text-slate-800 dark:text-slate-100 mb-1">{card.prompt || card.sentence || `( ${card.translation} )`}</p>
              <p className="text-sm text-slate-400 mb-4">💡 {card.translation}</p>
              <input
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                disabled={result !== null}
                onKeyDown={(e) => e.key === 'Enter' && result === null && checkBlank()}
                placeholder="..."
                className="w-full px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {result !== null && (
                <p className={`mt-2 font-bold text-sm ${result ? 'text-emerald-600' : 'text-red-500'}`}>
                  {result ? `✓ ${t('practice.correct')}` : `✗ ${card.lemma}`}
                </p>
              )}
              <div className="mt-4">
                {result === null ? (
                  <Button className="w-full" onClick={checkBlank} disabled={!answer.trim()}>
                    {t('practice.check')}
                  </Button>
                ) : (
                  <Button className="w-full" variant="secondary" onClick={nextCard}>
                    {t('practice.next')} <ArrowRight className="w-4 h-4" />
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
