import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sparkles, Globe } from 'lucide-react';
import Button from '../../components/common/Button';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';

export default function Login() {
  const { login } = useAuth();
  const { t, lang, changeLang } = useI18n();
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(form);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-indigo-50 to-purple-50 dark:from-slate-950 dark:to-slate-900">
      <div className="w-full max-w-sm">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <Sparkles className="w-7 h-7 text-indigo-600" />
            <span className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-purple-600">
              {t('app.name')}
            </span>
          </div>
          <button onClick={() => changeLang(lang === 'tr' ? 'en' : 'tr')} className="flex items-center gap-1 text-sm text-slate-500 font-bold">
            <Globe className="w-4 h-4" /> {lang.toUpperCase()}
          </button>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl p-6 border border-slate-100 dark:border-slate-700">
          <h1 className="text-xl font-bold mb-1 text-slate-900 dark:text-white">{t('auth.welcome')}</h1>
          <p className="text-sm text-slate-400 mb-5">{t('app.tagline')}</p>

          <form onSubmit={submit} className="space-y-3">
            <input
              className="w-full px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder={t('auth.username')}
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
            />
            <input
              type="password"
              className="w-full px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder={t('auth.password')}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
            {error && <p className="text-sm text-red-500">{error}</p>}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? t('common.loading') : t('auth.login')}
            </Button>
          </form>

          <p className="text-sm text-center mt-4 text-slate-500">
            {t('auth.noAccount')}{' '}
            <Link to="/register" className="text-indigo-600 font-bold">
              {t('auth.register')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
