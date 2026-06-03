import { Menu, PanelLeftClose, Moon, Sun, Eye, EyeOff, Globe, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useUI } from '../../context/UIContext';
import { useTheme } from '../../context/ThemeContext';
import { useI18n } from '../../i18n';
import { useAuth } from '../../context/AuthContext';

export default function TopBar({ title }) {
  const { cycleNav, setMobileNavOpen, focusMode, toggleFocus } = useUI();
  const { toggle: toggleTheme } = useTheme();
  const { lang, changeLang } = useI18n();
  const { user, logout, updateUser } = useAuth();
  const navigate = useNavigate();

  const switchLang = () => {
    const next = lang === 'tr' ? 'en' : 'tr';
    changeLang(next);
    updateUser({ ui_language: next }).catch(() => {});
  };

  const doLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="h-14 shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-3 md:px-4 gap-2">
      <div className="flex items-center gap-2 min-w-0">
        {/* mobile hamburger */}
        <button onClick={() => setMobileNavOpen(true)} className="md:hidden p-2 text-slate-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
          <Menu className="w-5 h-5" />
        </button>
        {/* desktop nav cycle: expanded → collapsed → hidden */}
        <button onClick={cycleNav} className="hidden md:flex p-2 text-slate-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800" title="Menü">
          <PanelLeftClose className="w-5 h-5" />
        </button>
        <h1 className="font-bold text-slate-800 dark:text-slate-100 truncate">{title}</h1>
      </div>

      <div className="flex items-center gap-1">
        <button onClick={toggleFocus} className="p-2 text-slate-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800" title="Odak Modu">
          {focusMode ? <EyeOff className="w-5 h-5 text-indigo-500" /> : <Eye className="w-5 h-5" />}
        </button>
        <button onClick={switchLang} className="p-2 text-slate-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1" title="Dil">
          <Globe className="w-5 h-5" />
          <span className="text-xs font-bold uppercase">{lang}</span>
        </button>
        <button onClick={toggleTheme} className="p-2 text-slate-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800" title="Tema">
          <Sun className="w-5 h-5 hidden dark:block" />
          <Moon className="w-5 h-5 dark:hidden" />
        </button>
        <div className="w-px h-6 bg-slate-200 dark:bg-slate-700 mx-1" />
        <div className="flex items-center gap-2">
          {user?.avatar_path ? (
            <img src={user.avatar_path} alt="" className="w-8 h-8 rounded-full object-cover" />
          ) : (
            <div className="w-8 h-8 rounded-full bg-indigo-100 dark:bg-indigo-900 flex items-center justify-center text-indigo-600 dark:text-indigo-300 font-bold text-sm">
              {(user?.username || '?')[0].toUpperCase()}
            </div>
          )}
          <button onClick={doLogout} className="p-2 text-slate-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800" title="Çıkış">
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>
    </header>
  );
}
