import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ChevronLeft, ChevronRight, BookOpen, Languages, Sparkles, Settings2, LayoutGrid, Type,
} from 'lucide-react';
import Button from '../../components/common/Button';
import ProgressBar from '../../components/progress/ProgressBar';
import WordCanvas from '../../components/words/WordCanvas';
import WordAnalysisModal from '../../components/words/WordAnalysisModal';
import TTSButton from '../../components/tts/TTSButton';
import Modal from '../../components/common/Modal';
import { CenterSpinner } from '../../components/common/misc';
import { novelsApi } from '../../api/endpoints';
import { streamSSE } from '../../api/http';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';

export default function NovelReader() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useI18n();
  const { user } = useAuth();

  const [novel, setNovel] = useState(null);
  const [parts, setParts] = useState([]);
  const [partIdx, setPartIdx] = useState(0);
  const [mode, setMode] = useState('read'); // read | translate
  const [viewMode, setViewMode] = useState(user?.word_view || 'text'); // bubble | text — orijinal görünüm korunur
  const [blocks, setBlocks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [sel, setSel] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [partSize, setPartSize] = useState(3000);

  const part = parts[partIdx];

  useEffect(() => {
    novelsApi
      .get(id)
      .then((r) => {
        setNovel(r.novel);
        setParts(r.parts);
        setPartSize(r.novel.part_size);
        setPartIdx(Math.min(r.novel.last_part_index || 0, Math.max(0, r.parts.length - 1)));
      })
      .catch(() => navigate('/novels'))
      .finally(() => setLoading(false));
  }, [id, navigate]);

  // persist resume position
  useEffect(() => {
    if (novel) novelsApi.update(id, { last_part_index: partIdx }).catch(() => {});
  }, [partIdx]); // eslint-disable-line

  // load translation blocks when entering translate mode
  const loadBlocks = useCallback(() => {
    if (!part) return;
    novelsApi.partBlocks(part.id).then((r) => setBlocks(r.blocks));
  }, [part]);

  useEffect(() => {
    if (mode === 'translate') loadBlocks();
  }, [mode, part?.id, loadBlocks]);

  const translatePart = async () => {
    if (!part) return;
    setBusy(true);
    setProgress({ value: 0, label: t('novels.translatePart') });
    try {
      await streamSSE(`/novels/parts/${part.id}/translate`, (ev) => {
        if (ev.type === 'status') setProgress({ value: 0, label: ev.message });
        if (ev.type === 'progress') setProgress({ value: ev.percent, label: t('novels.translatePart') });
        if (ev.type === 'done') setBlocks(ev.blocks);
      });
    } catch (e) {
      alert(e.message);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const repaginate = async () => {
    setBusy(true);
    try {
      const r = await novelsApi.repaginate(id, { part_size: Number(partSize) });
      const fresh = await novelsApi.get(id);
      setParts(fresh.parts);
      setPartIdx(0);
      setSettingsOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const aiFulltext = async () => {
    setBusy(true);
    setProgress({ value: 0, label: t('novels.aiFulltext') });
    try {
      await novelsApi.aiFulltext(id);
      const fresh = await novelsApi.get(id);
      setNovel(fresh.novel);
      setParts(fresh.parts);
      setPartIdx(0);
    } catch (e) {
      alert(e.message);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const updateBlock = (blockId, value) => {
    setBlocks((bs) => bs.map((b) => (b.id === blockId ? { ...b, translated_text: value } : b)));
    novelsApi.updateBlock(blockId, { translated_text: value }).catch(() => {});
  };

  if (loading) return <CenterSpinner />;

  return (
    <div className="flex flex-col h-full">
      {/* toolbar */}
      <div className="shrink-0 flex items-center justify-between gap-2 p-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <button onClick={() => navigate('/novels')} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 text-sm font-semibold min-w-0">
          <ArrowLeft className="w-4 h-4 shrink-0" /> <span className="truncate">{novel?.title}</span>
        </button>
        <div className="flex items-center gap-2">
          <div className="flex bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5">
            <button onClick={() => setMode('read')} className={`px-2.5 py-1.5 rounded text-xs font-bold flex items-center gap-1 ${mode === 'read' ? 'bg-white dark:bg-slate-600' : 'text-slate-400'}`}>
              <BookOpen className="w-3.5 h-3.5" /> <span className="hidden sm:inline">{t('novels.readMode')}</span>
            </button>
            <button onClick={() => setMode('translate')} className={`px-2.5 py-1.5 rounded text-xs font-bold flex items-center gap-1 ${mode === 'translate' ? 'bg-white dark:bg-slate-600' : 'text-slate-400'}`}>
              <Languages className="w-3.5 h-3.5" /> <span className="hidden sm:inline">{t('novels.translateMode')}</span>
            </button>
          </div>
          {/* baloncuk/metin görünüm geçişi — orijinal görünüm korunur */}
          <div className="flex bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5">
            <button onClick={() => setViewMode('bubble')} className={`p-1.5 rounded ${viewMode === 'bubble' ? 'bg-white dark:bg-slate-600' : 'text-slate-400'}`} title={t('words.bubbleMode')}>
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button onClick={() => setViewMode('text')} className={`p-1.5 rounded ${viewMode === 'text' ? 'bg-white dark:bg-slate-600' : 'text-slate-400'}`} title={t('words.textMode')}>
              <Type className="w-4 h-4" />
            </button>
          </div>
          <button onClick={() => setSettingsOpen(true)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
            <Settings2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* part nav */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-800">
        <button onClick={() => setPartIdx(Math.max(0, partIdx - 1))} disabled={partIdx === 0} className="p-1.5 rounded-lg bg-white dark:bg-slate-800 disabled:opacity-30">
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-xs font-bold">{t('novels.part')} {parts.length ? partIdx + 1 : 0} / {parts.length}</span>
        <button onClick={() => setPartIdx(Math.min(parts.length - 1, partIdx + 1))} disabled={partIdx >= parts.length - 1} className="p-1.5 rounded-lg bg-white dark:bg-slate-800 disabled:opacity-30">
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {progress && (
        <div className="px-3 py-2">
          <ProgressBar value={progress.value} label={progress.label} />
        </div>
      )}

      {/* content */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 md:p-6">
        <div className="max-w-2xl mx-auto">
          {!part ? (
            <p className="text-center text-slate-400">{t('common.empty')}</p>
          ) : mode === 'read' ? (
            <div className="space-y-3">
              <div className="flex justify-end">
                <TTSButton text={part.text} />
              </div>
              {/* Orijinal metin görünümü korunur (paragraflar) — baloncuk/metin seçilebilir */}
              <WordCanvas key={part.id + viewMode} text={part.text} mode={viewMode} onSelect={(text) => setSel({ text, sentence: part.text.slice(0, 200) })} />
            </div>
          ) : (
            <div className="space-y-3">
              {!blocks.length ? (
                <Button className="w-full" onClick={translatePart} disabled={busy}>
                  <Sparkles className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} /> {t('novels.translatePart')}
                </Button>
              ) : (
                blocks.map((b) => (
                  <div key={b.id} className="bg-white dark:bg-slate-800 rounded-xl p-3 border border-slate-200 dark:border-slate-700">
                    <div className="flex justify-between items-start gap-2">
                      <div className="flex-1">
                        <WordCanvas key={b.source_text + viewMode} text={b.source_text} mode={viewMode} onSelect={(text) => setSel({ text, sentence: b.source_text })} />
                      </div>
                      <TTSButton text={b.translated_text} size="sm" />
                    </div>
                    <textarea
                      value={b.translated_text || ''}
                      onChange={(e) => updateBlock(b.id, e.target.value)}
                      rows={2}
                      placeholder="Çeviri..."
                      className="mt-2 w-full p-2 text-sm rounded-lg bg-indigo-50/40 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-800 outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* settings */}
      <Modal open={settingsOpen} onClose={() => setSettingsOpen(false)} title={t('common.edit')}>
        <label className="block mb-4">
          <span className="text-xs font-bold text-slate-400 uppercase">{t('novels.partSize')} (karakter)</span>
          <input
            type="number"
            value={partSize}
            onChange={(e) => setPartSize(e.target.value)}
            min={500}
            step={500}
            className="mt-1 w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </label>
        <Button className="w-full mb-2" onClick={repaginate} disabled={busy}>
          {t('novels.repaginate')}
        </Button>
        <Button variant="secondary" className="w-full" onClick={aiFulltext} disabled={busy}>
          <Sparkles className="w-4 h-4" /> {t('novels.aiFulltext')}
        </Button>
      </Modal>

      <WordAnalysisModal open={!!sel} onClose={() => setSel(null)} text={sel?.text} sentence={sel?.sentence} sourceType="novel" sourceRef={id} />
    </div>
  );
}
