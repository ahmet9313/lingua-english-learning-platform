import { useState } from 'react';
import { ArrowUp, ArrowDown, Trash2, Edit3, Type, Sparkles } from 'lucide-react';
import WordCanvas from '../../components/words/WordCanvas';
import TTSButton from '../../components/tts/TTSButton';

// One speech-bubble block: source (drag-select + İngilizce sesli okuma) +
// editable translation + kendi "Çevir" butonu (AI ile sadece bu bloğu çevirir).
export default function TranslationBlock({
  block, index, total, viewMode = 'bubble', onSelectWord, onChange, onMove, onRemove, onTranslate,
}) {
  const [editing, setEditing] = useState(false);
  const [translating, setTranslating] = useState(false);

  const translate = async () => {
    if (!block.source_text?.trim()) return;
    setTranslating(true);
    try {
      await onTranslate();
    } finally {
      setTranslating(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 shadow-sm">
      <div className="flex justify-between items-center mb-2">
        <span className="text-[10px] font-bold text-slate-400 uppercase">#{index + 1}</span>
        <div className="flex items-center gap-0.5">
          {/* İngilizce kaynağı sesli oku */}
          <TTSButton text={block.source_text} size="sm" />
          <button onClick={() => onMove(-1)} disabled={index === 0} className="p-1 text-slate-400 hover:text-indigo-500 disabled:opacity-30">
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => onMove(1)} disabled={index === total - 1} className="p-1 text-slate-400 hover:text-indigo-500 disabled:opacity-30">
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => setEditing((e) => !e)} className="p-1 text-slate-400 hover:text-slate-700">
            {editing ? <Type className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
          </button>
          <button onClick={onRemove} className="p-1 text-slate-400 hover:text-red-500">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Kaynak (İngilizce): baloncuk/metin görünümü — orijinal korunur, seçilebilir */}
      {editing ? (
        <textarea
          value={block.source_text}
          onChange={(e) => onChange({ source_text: e.target.value })}
          className="w-full p-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-indigo-500"
          rows={2}
          placeholder="Orijinal metin..."
        />
      ) : (
        <div className="p-2 bg-slate-50 dark:bg-slate-900/50 rounded-lg min-h-[40px]">
          {block.source_text ? (
            <WordCanvas key={block.source_text + viewMode} text={block.source_text} mode={viewMode} onSelect={(text) => onSelectWord(text, block.source_text)} />
          ) : (
            <span className="text-xs text-slate-400">—</span>
          )}
        </div>
      )}

      {/* Çeviri kutusu + bu bloğa özel Çevir butonu */}
      <div className="flex gap-2 mt-2">
        <textarea
          value={block.translated_text || ''}
          onChange={(e) => onChange({ translated_text: e.target.value })}
          className="flex-1 p-2 text-sm rounded-lg bg-indigo-50/40 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-800 outline-none focus:ring-2 focus:ring-indigo-500"
          rows={2}
          placeholder="Çeviri... (Çevir'e bas → AI doldurur)"
        />
        <button
          onClick={translate}
          disabled={translating || !block.source_text?.trim()}
          className="flex-shrink-0 w-[58px] rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white flex flex-col items-center justify-center gap-1 disabled:opacity-50"
          title="Bu bloğu çevir"
        >
          <Sparkles className={`w-4 h-4 ${translating ? 'animate-spin' : ''}`} />
          <span className="text-[9px] font-bold">{translating ? '...' : 'Çevir'}</span>
        </button>
      </div>
    </div>
  );
}
