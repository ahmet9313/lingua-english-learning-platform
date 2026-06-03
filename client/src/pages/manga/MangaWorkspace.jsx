import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ChevronLeft, ChevronRight, Upload, Wand2, Plus, ArrowLeft, FileDown,
  PanelLeft, PanelRight, PanelTop, PanelBottom, Image as ImageIcon, LayoutGrid, Type,
} from 'lucide-react';
import Button from '../../components/common/Button';
import ProgressBar from '../../components/progress/ProgressBar';
import WordAnalysisModal from '../../components/words/WordAnalysisModal';
import TranslationBlock from './TranslationBlock';
import { CenterSpinner } from '../../components/common/misc';
import { useSplitPane } from '../../hooks/useSplitPane';
import { useAutoSave } from '../../hooks/useAutoSave';
import { mangaApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';

const LAYOUTS = [
  { id: 'left', icon: PanelLeft },
  { id: 'right', icon: PanelRight },
  { id: 'top', icon: PanelTop },
  { id: 'bottom', icon: PanelBottom },
];

export default function MangaWorkspace() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useI18n();
  const { user } = useAuth();

  const [series, setSeries] = useState(null);
  const [pages, setPages] = useState([]);
  const [pageIdx, setPageIdx] = useState(0);
  const [blocks, setBlocks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [progress, setProgress] = useState(null);
  const [sel, setSel] = useState(null);
  const [direction, setDirection] = useState('left'); // PC: left | right
  const [mobileDir, setMobileDir] = useState('top'); // Telefon: top | bottom
  const [viewMode, setViewMode] = useState(user?.word_view || 'bubble'); // baloncuk | metin
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );
  const imageInputRef = useRef(null);

  // PC ↔ telefon: yatay (sağ/sol) ↔ dikey (alt/üst) otomatik geçiş
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const handler = (e) => setIsMobile(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Etkin yön: telefonda dikey (alt/üst), PC'de yatay (sağ/sol)
  const effectiveDir = isMobile ? mobileDir : direction;
  const isHorizontal = effectiveDir === 'left' || effectiveDir === 'right';
  const currentPage = pages[pageIdx];

  // ---- autosave (blocks + position + split) ----
  const { trigger: autosave, flush } = useAutoSave((payload) => {
    mangaApi.autosave(id, payload).catch(() => {});
  }, 900);

  const { ratio, startDrag } = useSplitPane({
    initialRatio: series ? Math.round(series.split_ratio * 100) : 50,
    direction: effectiveDir,
    onCommit: (r) => autosave({ split_ratio: r / 100, split_direction: effectiveDir, last_page_index: pageIdx }),
  });

  // ---- load series ----
  useEffect(() => {
    mangaApi
      .get(id)
      .then((r) => {
        setSeries(r.series);
        setPages(r.pages);
        const saved = r.series.split_direction || 'left';
        if (saved === 'top' || saved === 'bottom') setMobileDir(saved);
        else setDirection(saved);
        setPageIdx(Math.min(r.series.last_page_index || 0, Math.max(0, r.pages.length - 1)));
      })
      .catch(() => navigate('/manga'))
      .finally(() => setLoading(false));
  }, [id, navigate]);

  // ---- load blocks when page changes ----
  useEffect(() => {
    if (!currentPage) {
      setBlocks([]);
      return;
    }
    mangaApi.blocks(currentPage.id).then((r) => setBlocks(r.blocks));
    autosave({ last_page_index: pageIdx });
  }, [currentPage?.id]); // eslint-disable-line

  const updateBlockLocal = (blockId, patch) => {
    setBlocks((bs) => {
      const next = bs.map((b) => (b.id === blockId ? { ...b, ...patch } : b));
      autosave({ blocks: next.map((b, i) => ({ id: b.id, source_text: b.source_text, translated_text: b.translated_text, block_index: i })) });
      return next;
    });
  };

  const moveBlock = (blockId, dir) => {
    setBlocks((bs) => {
      const i = bs.findIndex((b) => b.id === blockId);
      if (i < 0 || i + dir < 0 || i + dir >= bs.length) return bs;
      const next = [...bs];
      [next[i], next[i + dir]] = [next[i + dir], next[i]];
      autosave({ blocks: next.map((b, idx) => ({ id: b.id, source_text: b.source_text, translated_text: b.translated_text, block_index: idx })) });
      return next;
    });
  };

  const removeBlock = async (blockId) => {
    await mangaApi.removeBlock(blockId);
    setBlocks((bs) => bs.filter((b) => b.id !== blockId));
  };

  const addBlock = async () => {
    const r = await mangaApi.addBlock(currentPage.id, { source_text: '', translated_text: '' });
    setBlocks((bs) => [...bs, r.block]);
  };

  const uploadImages = async (e) => {
    const files = e.target.files;
    if (!files?.length) return;
    setBusy('upload');
    try {
      const r = await mangaApi.uploadPages(id, files);
      setPages(r.pages);
    } finally {
      setBusy('');
      e.target.value = null;
    }
  };

  const runOCR = async () => {
    if (!currentPage) return;
    setBusy('ocr');
    setProgress({ value: 0, label: t('manga.extractText') });
    try {
      const r = await mangaApi.ocr(currentPage.id);
      setBlocks(r.blocks);
    } catch (e) {
      alert(e.message);
    } finally {
      setBusy('');
      setProgress(null);
    }
  };

  // Tek bir bloğu AI ile çevir (her kutunun kendi Çevir butonu).
  const translateBlock = async (blockId) => {
    try {
      const r = await mangaApi.translateBlock(blockId);
      setBlocks((bs) => bs.map((b) => (b.id === blockId ? { ...b, translated_text: r.translated_text } : b)));
    } catch (e) {
      alert(e.message);
    }
  };

  // TXT dışa aktar (Orijinal / Çeviri formatı)
  const exportTxt = async () => {
    try {
      const r = await mangaApi.exportTxt(id);
      const blob = new Blob([r.text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = r.filename || 'manga.txt';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      alert(e.message);
    }
  };

  const changeDirection = (d) => {
    if (d === 'top' || d === 'bottom') setMobileDir(d);
    else setDirection(d);
    autosave({ split_direction: d });
  };

  const goPage = (next) => {
    flush();
    setPageIdx(next);
  };

  if (loading) return <CenterSpinner />;

  const flexDir = { left: 'flex-row', right: 'flex-row-reverse', top: 'flex-col', bottom: 'flex-col-reverse' }[effectiveDir];

  // ---- translation panel ----
  const TranslationPanel = (
    <div className="flex flex-col h-full min-h-0 bg-slate-50 dark:bg-slate-900/40">
      {/* Sayfa navigasyonu + OCR — her zaman en üstte sabit (odak modunda da kaybolmaz) */}
      <div className="shrink-0 p-2 border-b border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <button onClick={() => goPage(Math.max(0, pageIdx - 1))} disabled={pageIdx === 0} className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-30">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-bold">{t('manga.page')} {pages.length ? pageIdx + 1 : 0} / {pages.length}</span>
          <button onClick={() => goPage(Math.min(pages.length - 1, pageIdx + 1))} disabled={pageIdx >= pages.length - 1} className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-30">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <Button size="sm" variant="secondary" className="w-full" onClick={runOCR} disabled={!!busy || !currentPage}>
          <Wand2 className={`w-3.5 h-3.5 ${busy === 'ocr' ? 'animate-spin' : ''}`} /> {t('manga.extractText')}
        </Button>
        {progress && <ProgressBar value={progress.value} label={progress.label} />}
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-2">
        {blocks.map((b, i) => (
          <TranslationBlock
            key={b.id}
            block={b}
            index={i}
            total={blocks.length}
            viewMode={viewMode}
            onSelectWord={(text, sentence) => setSel({ text, sentence })}
            onChange={(patch) => updateBlockLocal(b.id, patch)}
            onMove={(dir) => moveBlock(b.id, dir)}
            onRemove={() => removeBlock(b.id)}
            onTranslate={() => translateBlock(b.id)}
          />
        ))}
        {currentPage && (
          <button onClick={addBlock} className="w-full py-2.5 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl text-slate-500 text-sm font-bold flex items-center justify-center gap-1.5 hover:border-indigo-400">
            <Plus className="w-4 h-4" /> {t('manga.addBlock')}
          </button>
        )}
      </div>
    </div>
  );

  // ---- image panel ----
  const ImagePanel = (
    <div className="h-full min-h-0 bg-[#0a0a0a] overflow-auto flex items-start justify-center p-2">
      {currentPage ? (
        <img src={currentPage.image_path} alt="" className="max-w-full h-auto rounded shadow-2xl" />
      ) : (
        <div className="flex items-center justify-center h-full opacity-20">
          <ImageIcon className="w-16 h-16 text-white" />
        </div>
      )}
    </div>
  );

  return (
    <div className="flex flex-col h-full">
      {/* toolbar */}
      <div className="shrink-0 flex items-center justify-between gap-2 p-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <button onClick={() => navigate('/manga')} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 text-sm font-semibold">
          <ArrowLeft className="w-4 h-4" /> {series?.name}
        </button>
        <div className="flex items-center gap-2">
          {/* baloncuk/metin görünümü (İngilizce kaynak) */}
          <div className="flex bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5">
            <button onClick={() => setViewMode('bubble')} className={`p-1.5 rounded ${viewMode === 'bubble' ? 'bg-white dark:bg-slate-600' : 'text-slate-400'}`} title={t('words.bubbleMode')}>
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button onClick={() => setViewMode('text')} className={`p-1.5 rounded ${viewMode === 'text' ? 'bg-white dark:bg-slate-600' : 'text-slate-400'}`} title={t('words.textMode')}>
              <Type className="w-4 h-4" />
            </button>
          </div>
          {/* yön: PC'de sağ/sol, telefonda alt/üst */}
          <div className="flex bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5">
            {(isMobile ? LAYOUTS.filter((l) => l.id === 'top' || l.id === 'bottom') : LAYOUTS.filter((l) => l.id === 'left' || l.id === 'right')).map((l) => (
              <button key={l.id} onClick={() => changeDirection(l.id)} className={`p-1.5 rounded ${effectiveDir === l.id ? 'bg-white dark:bg-slate-600' : 'text-slate-400'}`}>
                <l.icon className="w-4 h-4" />
              </button>
            ))}
          </div>
          <Button size="sm" variant="secondary" onClick={exportTxt} title={t('manga.exportTxt')}>
            <FileDown className="w-4 h-4" /> <span className="hidden sm:inline">TXT</span>
          </Button>
          <input ref={imageInputRef} type="file" accept="image/*" multiple className="hidden" onChange={uploadImages} />
          <Button size="sm" variant="secondary" onClick={() => imageInputRef.current?.click()} disabled={busy === 'upload'}>
            <Upload className="w-4 h-4" /> <span className="hidden sm:inline">{t('manga.uploadImages')}</span>
          </Button>
        </div>
      </div>

      {/* split panes */}
      <div className={`flex flex-1 min-h-0 ${flexDir}`}>
        <div style={{ flexBasis: `${ratio}%` }} className="min-h-0 min-w-0">
          {TranslationPanel}
        </div>
        <div
          onMouseDown={startDrag}
          onTouchStart={startDrag}
          className={`shrink-0 flex items-center justify-center bg-slate-200 dark:bg-slate-700 hover:bg-indigo-400 touch-none ${
            isHorizontal ? 'w-2 cursor-col-resize' : 'h-2 cursor-row-resize'
          }`}
          style={{ touchAction: 'none' }}
        >
          <div className={isHorizontal ? 'w-0.5 h-10 bg-slate-400 rounded' : 'h-0.5 w-10 bg-slate-400 rounded'} />
        </div>
        <div style={{ flexBasis: `${100 - ratio}%` }} className="min-h-0 min-w-0">
          {ImagePanel}
        </div>
      </div>

      <WordAnalysisModal open={!!sel} onClose={() => setSel(null)} text={sel?.text} sentence={sel?.sentence} sourceType="manga" sourceRef={id} />
    </div>
  );
}
