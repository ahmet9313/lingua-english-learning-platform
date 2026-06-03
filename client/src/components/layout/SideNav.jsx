import { NavLink } from 'react-router-dom';
import {
  Home, BookText, GraduationCap, Image, BookOpen, Bookmark, ListChecks, Dumbbell, User, Sparkles, X,
} from 'lucide-react';
import clsx from 'clsx';
import { useI18n } from '../../i18n';
import { useUI } from '../../context/UIContext';

const ITEMS = [
  { to: '/', key: 'dashboard', icon: Home, end: true },
  { to: '/stories', key: 'stories', icon: BookText },
  { to: '/assistant', key: 'assistant', icon: GraduationCap },
  { to: '/manga', key: 'manga', icon: Image },
  { to: '/novels', key: 'novels', icon: BookOpen },
  { to: '/saved', key: 'saved', icon: Bookmark },
  { to: '/words', key: 'words', icon: ListChecks },
  { to: '/practice', key: 'practice', icon: Dumbbell },
  { to: '/profile', key: 'profile', icon: User },
];

export default function SideNav() {
  const { t } = useI18n();
  const { navState, mobileNavOpen, setMobileNavOpen } = useUI();
  const collapsed = navState === 'collapsed';

  // Hidden on desktop when navState === 'hidden'; mobile uses drawer overlay.
  return (
    <>
      {/* Mobile overlay */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 bg-slate-900/50 md:hidden" onClick={() => setMobileNavOpen(false)} />
      )}

      <aside
        className={clsx(
          'bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col z-50 transition-all duration-200',
          // desktop
          'md:relative md:translate-x-0',
          navState === 'hidden' ? 'md:w-0 md:overflow-hidden md:border-0' : collapsed ? 'md:w-16' : 'md:w-60',
          // mobile drawer
          'fixed inset-y-0 left-0 w-64',
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        )}
      >
        <div className="flex items-center justify-between h-14 px-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2 overflow-hidden">
            <Sparkles className="w-5 h-5 text-indigo-600 shrink-0" />
            {!collapsed && (
              <span className="font-black text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-purple-600 whitespace-nowrap">
                {t('app.name')}
              </span>
            )}
          </div>
          <button onClick={() => setMobileNavOpen(false)} className="md:hidden p-1 text-slate-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-1">
          {ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) =>
                clsx(
                  'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors',
                  collapsed && 'md:justify-center md:px-2',
                  isActive
                    ? 'bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                )
              }
              title={t(`nav.${item.key}`)}
            >
              <item.icon className="w-5 h-5 shrink-0" />
              {!collapsed && <span className="whitespace-nowrap">{t(`nav.${item.key}`)}</span>}
            </NavLink>
          ))}
        </nav>
      </aside>
    </>
  );
}
