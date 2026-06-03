import { Trash2, Image as ImageIcon, BookOpen, Pencil } from 'lucide-react';
import ProgressBar from '../progress/ProgressBar';

// Shared library card for manga series + novels.
export default function LibraryCard({ title, cover, meta, progress, kind = 'manga', onOpen, onRename, onDelete }) {
  const Icon = kind === 'manga' ? ImageIcon : BookOpen;
  return (
    <div className="group bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden hover:shadow-lg transition-shadow flex flex-col">
      <button onClick={onOpen} className="block aspect-[3/4] bg-slate-100 dark:bg-slate-900 relative overflow-hidden">
        {cover ? (
          <img src={cover} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Icon className="w-10 h-10 text-slate-300 dark:text-slate-600" />
          </div>
        )}
      </button>
      <div className="p-3 flex flex-col gap-2 flex-1">
        <button onClick={onOpen} className="text-left">
          <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 truncate">{title}</h3>
          {meta && <p className="text-xs text-slate-400">{meta}</p>}
        </button>
        {progress != null && <ProgressBar value={progress} label="Kayıt" />}
        <div className="flex justify-end gap-1 mt-auto">
          {onRename && (
            <button onClick={onRename} className="p-1.5 text-slate-400 hover:text-indigo-500 rounded-lg" title="Yeniden adlandır">
              <Pencil className="w-4 h-4" />
            </button>
          )}
          <button onClick={onDelete} className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg" title="Sil">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
