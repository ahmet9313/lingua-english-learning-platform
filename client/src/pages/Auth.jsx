import { BookImage, BookOpenText, Eye, EyeOff, Languages, Moon, PenLine, Sun } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { Splash } from '../components/layout/AppShell.jsx';
import { Button, IconButton } from '../components/ui/Button.jsx';
import { LANGS, setLang, useT } from '../i18n/index.js';
import { signIn, useMe } from '../lib/auth.js';
import { useDocumentTitle } from '../lib/hooks.js';
import { useStore } from '../lib/store.js';
import { isDark, setTheme, ui } from '../lib/ui.js';

const FEATURES = [
  { icon: PenLine, key: 'stories' },
  { icon: BookImage, key: 'manga' },
  { icon: BookOpenText, key: 'novels' },
];

export function Component() {
  const t = useT();
  const me = useMe();
  const location = useLocation();
  const navigate = useNavigate();
  const mode = location.pathname === '/register' ? 'register' : 'login';
  const lang = useStore(ui, (s) => s.lang);
  useStore(ui, (s) => s.theme);
  const [form, setForm] = useState({ username: '', email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useDocumentTitle(t(`auth.${mode}`));

  if (me.isPending) return <Splash />;
  if (me.data) return <Navigate to={location.state?.from || '/'} replace />;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const payload = { username: form.username.trim(), password: form.password };
      if (mode === 'register' && form.email.trim()) payload.email = form.email.trim();
      await signIn(mode, payload);
      navigate(location.state?.from || '/', { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const nextLang = LANGS.find((l) => l.id !== lang);
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      {/* Brand panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-accent p-12 text-accent-fg lg:flex">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-accent-fg font-serif text-2xl font-semibold italic leading-none text-accent">L</span>
          <span className="font-serif text-2xl font-semibold tracking-tight">Lingua</span>
        </div>
        <div className="max-w-md">
          <h2 className="font-serif text-[2.75rem] font-medium leading-[1.08] tracking-tight">{t('auth.tagline')}</h2>
          <ul className="mt-10 flex flex-col gap-5">
            {FEATURES.map(({ icon: Icon, key }) => (
              <li key={key} className="flex items-start gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-fg/15">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span>
                  <span className="block font-semibold">{t(`auth.feature.${key}.title`)}</span>
                  <span className="block text-sm opacity-80">{t(`auth.feature.${key}.text`)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="font-serif text-lg italic opacity-80">“{t('auth.quote')}”</p>
        <span className="pointer-events-none absolute -bottom-44 -right-10 select-none font-serif text-[34rem] font-semibold italic leading-none opacity-[0.06]" aria-hidden>
          L
        </span>
      </aside>

      {/* Form */}
      <main className="flex flex-col px-5 py-5 sm:px-10">
        <div className="flex items-center justify-between lg:justify-end">
          <div className="flex items-center gap-2.5 lg:hidden">
            <span className="grid size-9 place-items-center rounded-[0.7rem] bg-accent font-serif text-xl font-semibold italic leading-none text-accent-fg">L</span>
            <span className="font-serif text-[1.35rem] font-semibold tracking-tight">Lingua</span>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => setLang(nextLang.id)}>
              <Languages aria-hidden />
              {nextLang.label}
            </Button>
            <IconButton label={isDark() ? t('nav.lightTheme') : t('nav.darkTheme')} size="sm" onClick={() => setTheme(isDark() ? 'light' : 'dark')}>
              {isDark() ? <Sun /> : <Moon />}
            </IconButton>
          </div>
        </div>

        <div className="m-auto w-full max-w-[23rem] py-10">
          <h1 className="font-serif text-[2rem] font-semibold leading-tight tracking-tight">{t(`auth.${mode}Title`)}</h1>
          <p className="mt-1.5 text-muted">{t(`auth.${mode}Subtitle`)}</p>

          <form onSubmit={submit} className="mt-8 flex flex-col gap-4" noValidate={false}>
            <div>
              <label className="label" htmlFor="username">
                {t('auth.username')}
              </label>
              <input
                id="username"
                className="field"
                value={form.username}
                onChange={set('username')}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                minLength={3}
                maxLength={32}
                autoFocus
              />
            </div>
            {mode === 'register' && (
              <div>
                <label className="label" htmlFor="email">
                  {t('auth.email')} <span className="font-normal text-faint">({t('common.optional')})</span>
                </label>
                <input id="email" type="email" className="field" value={form.email} onChange={set('email')} autoComplete="email" maxLength={120} />
              </div>
            )}
            <div>
              <label className="label" htmlFor="password">
                {t('auth.password')}
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  className="field pr-11"
                  value={form.password}
                  onChange={set('password')}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                  minLength={mode === 'register' ? 8 : undefined}
                  maxLength={200}
                  aria-describedby={mode === 'register' ? 'password-hint' : undefined}
                />
                <IconButton
                  label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                  size="sm"
                  className="absolute right-1 top-1/2 -translate-y-1/2"
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? <EyeOff /> : <Eye />}
                </IconButton>
              </div>
              {mode === 'register' && (
                <p id="password-hint" className="mt-1.5 text-xs text-faint">
                  {t('auth.passwordHint')}
                </p>
              )}
            </div>

            {error && (
              <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger-text">
                {error}
              </p>
            )}

            <Button type="submit" size="lg" loading={busy} className="mt-1">
              {t(`auth.${mode}`)}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted">
            {t(mode === 'login' ? 'auth.noAccount' : 'auth.haveAccount')}{' '}
            <Link to={mode === 'login' ? '/register' : '/login'} state={location.state} className="font-semibold text-accent-text hover:underline" onClick={() => setError('')}>
              {t(mode === 'login' ? 'auth.register' : 'auth.login')}
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
