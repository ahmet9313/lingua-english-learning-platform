import { useState } from 'react';
import { ArrowUp, ArrowDown, Trash2, Edit3, Type } from 'lucide-react';
import WordCanvas from '../../components/words/WordCanvas';
import TTSButton from '../../components/tts/TTSButton';

// One speech-bubble block: source (drag-select) + editable translation + controls.
export default function TranslationBlock({ block, index, total, onSelectWord, onChange, onMove, onRemove }) {
  const [editing, setEditing] = useState(false);

  return (
    <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 shadow-sm">
      <div className="flex justify-between items-center mb-2">
        <span className="text-[10px] font-bold text-slate-400 uppercase">#{index + 1}</span>
        <div className="flex items-center gap-0.5">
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

      {/* Source: text view always preserved (drag to analyze) */}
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
            <WordCanvas key={block.source_text} text={block.source_text} mode="bubble" onSelect={(text) => onSelectWord(text, block.source_text)} />
          ) : (
            <span className="text-xs text-slate-400">—</span>
          )}
        </div>
      )}

      {/* Translation */}
      <div className="flex gap-2 mt-2">
        <textarea
          value={block.translated_text || ''}
          onChange={(e) => onChange({ translated_text: e.target.value })}
          className="flex-1 p-2 text-sm rounded-lg bg-indigo-50/40 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-800 outline-none focus:ring-2 focus:ring-indigo-500"
          rows={2}
          placeholder="Çeviri..."
        />
        <TTSButton text={block.translated_text} size="sm" />
      </div>
    </div>
  );
}
