import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2, GraduationCap, HelpCircle, Bookmark, TrendingUp, Award,
  Image as ImageIcon, BookOpen, Languages, BookText, Clock, Flame, Quote,
} from 'lucide-react';
import { statsApi } from '../api/endpoints';
import { useI18n } from '../i18n';
import { useAuth } from '../context/AuthContext';
import { CenterSpinner } from '../components/common/misc';

function StatCard({ icon: Icon, label, value, color }) {
  return (
    <div className="bg-white dark:bg-slate-800 rounded-xl p-4 border border-slate-200 dark:border-slate-700 flex items-center gap-3">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${color}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="min-w-0">
        <div className="text-2xl font-black text-slate-900 dark:text-white leading-tight">{value}</div>
        <div className="text-xs text-slate-400 truncate">{label}</div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data, isLoading } = useQuery({ queryKey: ['dashboard'], queryFn: statsApi.dashboard });
  const { data: quoteData } = useQuery({ queryKey: ['quote'], queryFn: statsApi.quote });

  if (isLoading) return <CenterSpinner label={t('common.loading')} />;
  const w = data?.words || {};
  const a = data?.activity || {};

  const cards = [
    { icon: CheckCircle2, label: t('dashboard.wordsKnown'), value: w.known || 0, color: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300' },
    { icon: GraduationCap, label: t('dashboard.wordsLearning'), value: w.learning || 0, color: 'bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-300' },
    { icon: Bookmark, label: t('dashboard.savedTotal'), value: w.savedTotal || 0, color: 'bg-indigo-100 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-300' },
    { icon: TrendingUp, label: t('dashboard.addedThisWeek'), value: w.addedThisWeek || 0, color: 'bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300' },
    { icon: Award, label: t('dashboard.learnedThisWeek'), value: w.learnedThisWeek || 0, color: 'bg-purple-100 text-purple-600 dark:bg-purple-900/40 dark:text-purple-300' },
    { icon: ImageIcon, label: t('dashboard.mangaTranslated'), value: a.mangaTranslated || 0, color: 'bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-300' },
    { icon: BookOpen, label: t('dashboard.novelsRead'), value: a.novelsRead || 0, color: 'bg-teal-100 text-teal-600 dark:bg-teal-900/40 dark:text-teal-300' },
    { icon: Languages, label: t('dashboard.translationsDone'), value: a.translationsDone || 0, color: 'bg-cyan-100 text-cyan-600 dark:bg-cyan-900/40 dark:text-cyan-300' },
    { icon: BookText, label: t('dashboard.storiesGenerated'), value: a.storiesGenerated || 0, color: 'bg-fuchsia-100 text-fuchsia-600 dark:bg-fuchsia-900/40 dark:text-fuchsia-300' },
    { icon: Flame, label: t('dashboard.loginStreak'), value: a.loginStreak || 0, color: 'bg-orange-100 text-orange-600 dark:bg-orange-900/40 dark:text-orange-300' },
    { icon: Clock, label: t('dashboard.studyTime'), value: a.studyMinutes || 0, color: 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300' },
    { icon: HelpCircle, label: t('dashboard.wordsUnseen'), value: w.unseen || 0, color: 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400' },
  ];

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-black text-slate-900 dark:text-white">
          {t('dashboard.title')}, {user?.username} 👋
        </h1>
      </div>

      {quoteData?.quote && (
        <div className="bg-gradient-to-r from-indigo-600 to-purple-600 rounded-2xl p-5 text-white relative overflow-hidden">
          <Quote className="absolute -top-2 -right-2 w-20 h-20 opacity-10" />
          <div className="text-[10px] font-black uppercase tracking-widest opacity-80 mb-1">{t('dashboard.quoteOfDay')}</div>
          <p className="text-lg md:text-xl font-bold leading-snug">"{quoteData.quote.text}"</p>
          <p className="text-sm opacity-80 mt-2">— {quoteData.quote.author}</p>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
        {cards.map((c, i) => (
          <StatCard key={i} {...c} />
        ))}
      </div>
    </div>
  );
}
