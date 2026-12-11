import {
  Bookmark,
  BookImage,
  Compass,
  TriangleAlert,
  BookOpenText,
  Dumbbell,
  House,
  LayoutGrid,
  ListChecks,
  LogOut,
  Minimize2,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PenLine,
  Scan,
  Sun,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useMatches, useNavigation, useRouteError } from 'react-router';
import { useT } from '../../i18n/index.js';
import { signOut, updateProfile, useMe } from '../../lib/auth.js';
import { cn } from '../../lib/cn.js';
import { useHotkeys, useMediaQuery, useStudyTimer } from '../../lib/hooks.js';
import { useStore } from '../../lib/store.js';
import { isDark, setFocusMode, setNavCollapsed, setTheme, ui } from '../../lib/ui.js';
import { preload } from '../../pages/index.js';
import { Avatar, EmptyState, Spinner } from '../ui/bits.jsx';
import { Button, ButtonLink } from '../ui/Button.jsx';
import { Dialog } from '../ui/Dialog.jsx';

const NAV = [
  { group: null, items: [{ to: '/', key: 'home', icon: House, chunk: 'dashboard', end: true }] },
  {
    group: 'nav.groupRead',
    items: [
      { to: '/stories', key: 'stories', icon: PenLine, chunk: 'stories' },
      { to: '/manga', key: 'manga', icon: BookImage, chunk: 'mangaLibrary' },
      { to: '/novels', key: 'novels', icon: BookOpenText, chunk: 'novelLibrary' },
    ],
  },
  {
    group: 'nav.groupWords',
    items: [
      { to: '/saved', key: 'saved', icon: Bookmark, chunk: 'saved' },
      { to: '/words', key: 'words', icon: ListChecks, chunk: 'words' },
      { to: '/practice', key: 'practice', icon: Dumbbell, chunk: 'practice' },
    ],
  },
];
const ALL = NAV.flatMap((g) => g.items);
const TABS = ALL.slice(0, 4);

export function toggleTheme() {
  const theme = isDark() ? 'light' : 'dark';
  setTheme(theme);
  updateProfile({ theme }).catch(() => {});
}

function Brand({ compact }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 rounded-lg" aria-label="Lingua">
      <span className="grid size-9 shrink-0 place-items-center rounded-[0.7rem] bg-accent font-serif text-xl font-semibold italic leading-none text-accent-fg">L</span>
      {!compact && <span className="font-serif text-[1.35rem] font-semibold tracking-tight">Lingua</span>}
    </Link>
  );
}

function SideLink({ item, compact }) {
  const t = useT();
  const label = t(`nav.${item.key}`);
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      title={compact ? label : undefined}
      onPointerEnter={() => preload(item.chunk)}
      onFocus={() => preload(item.chunk)}
      className={({ isActive }) =>
        cn(
          'flex h-10 items-center gap-3 rounded-[0.625rem] text-sm font-medium transition-colors',
          compact ? 'justify-center px-0' : 'px-3',
          isActive ? 'bg-accent-soft font-semibold text-accent-text' : 'text-muted hover:bg-raised hover:text-fg'
        )
      }
    >
      <Icon className="size-[1.125rem] shrink-0" aria-hidden />
      {compact ? <span className="sr-only">{label}</span> : <span className="truncate">{label}</span>}
    </NavLink>
  );
}

function SideAction({ icon: Icon, label, compact, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={compact ? label : undefined}
      className={cn(
        'flex h-9 w-full items-center gap-3 rounded-[0.625rem] text-[0.8125rem] font-medium text-muted transition-colors hover:bg-raised hover:text-fg',
        compact ? 'justify-center' : 'px-3'
      )}
    >
      <Icon className="size-[1.125rem] shrink-0" aria-hidden />
      {compact ? <span className="sr-only">{label}</span> : <span className="truncate">{label}</span>}
    </button>
  );
}

function Sidebar({ user }) {
  const t = useT();
  const pinned = useStore(ui, (s) => s.navCollapsed);
  const narrow = useMediaQuery('(max-width: 1099px)');
  useStore(ui, (s) => s.theme);
  const compact = pinned || narrow;
  return (
    <aside
      className={cn(
        'hidden shrink-0 flex-col border-r border-line bg-surface transition-[width] duration-200 md:flex',
        compact ? 'w-[4.25rem] px-2.5' : 'w-60 px-3'
      )}
    >
      <div className={cn('flex h-16 shrink-0 items-center', compact ? 'justify-center' : 'px-1.5')}>
        <Brand compact={compact} />
      </div>
      <nav className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto pb-2" aria-label={t('nav.main')}>
        {NAV.map((section, i) => (
          <div key={i} className={cn('flex flex-col gap-0.5', i > 0 && 'mt-4')}>
            {section.group && (compact ? <div className="mx-2 mb-2 h-px bg-line" /> : <div className="eyebrow mb-1 px-3">{t(section.group)}</div>)}
            {section.items.map((item) => (
              <SideLink key={item.to} item={item} compact={compact} />
            ))}
          </div>
        ))}
      </nav>
      <div className="flex shrink-0 flex-col gap-0.5 border-t border-line py-2.5">
        <SideAction icon={Scan} label={t('nav.focus')} compact={compact} onClick={() => setFocusMode(true)} />
        <SideAction icon={isDark() ? Sun : Moon} label={isDark() ? t('nav.lightTheme') : t('nav.darkTheme')} compact={compact} onClick={toggleTheme} />
        {!narrow && (
          <SideAction
            icon={pinned ? PanelLeftOpen : PanelLeftClose}
            label={pinned ? t('nav.expand') : t('nav.collapse')}
            compact={compact}
            onClick={() => setNavCollapsed(!pinned)}
          />
        )}
        <NavLink
          to="/profile"
          onPointerEnter={() => preload('profile')}
          title={compact ? user.username : undefined}
          className={({ isActive }) =>
            cn('mt-1.5 flex items-center gap-2.5 rounded-xl p-1.5 transition-colors hover:bg-raised', compact && 'justify-center', isActive && 'bg-raised')
          }
        >
          <Avatar user={user} className="size-8 text-sm" />
          {!compact && (
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold leading-tight">{user.username}</span>
              <span className="block truncate text-xs text-faint">{t('nav.profile')}</span>
            </span>
          )}
        </NavLink>
      </div>
    </aside>
  );
}

function MobileNav({ user }) {
  const t = useT();
  const [more, setMore] = useState(false);
  const { pathname } = useLocation();
  useStore(ui, (s) => s.theme);
  useEffect(() => setMore(false), [pathname]);
  const inMore = ['/saved', '/words', '/practice', '/profile'].some((p) => pathname.startsWith(p));
  const tab = 'flex flex-1 flex-col items-center justify-center gap-0.5 text-[0.6875rem] font-medium';
  const row = 'flex items-center gap-3 rounded-xl px-3 py-3 text-[0.9375rem] font-medium hover:bg-raised';
  return (
    <>
      <nav
        className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/90 backdrop-blur-lg md:hidden"
        aria-label={t('nav.main')}
      >
        <div className="flex h-14">
          {TABS.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => cn(tab, isActive ? 'text-accent-text' : 'text-muted')}>
              <item.icon className="size-5" aria-hidden />
              {t(`nav.${item.key}Short`)}
            </NavLink>
          ))}
          <button type="button" className={cn(tab, inMore ? 'text-accent-text' : 'text-muted')} aria-haspopup="dialog" onClick={() => setMore(true)}>
            <LayoutGrid className="size-5" aria-hidden />
            {t('nav.more')}
          </button>
        </div>
      </nav>
      <Dialog open={more} onClose={() => setMore(false)} title={t('nav.more')}>
        <div className="-mx-2 flex flex-col">
          {ALL.slice(4).map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => cn(row, isActive && 'bg-accent-soft text-accent-text')}>
              <item.icon className="size-5 text-muted" aria-hidden />
              {t(`nav.${item.key}`)}
            </NavLink>
          ))}
          <div className="my-2 h-px bg-line" />
          <NavLink to="/profile" className={({ isActive }) => cn(row, isActive && 'bg-accent-soft text-accent-text')}>
            <Avatar user={user} className="size-6 text-xs" />
            {t('nav.profile')}
          </NavLink>
          <button type="button" className={row} onClick={toggleTheme}>
            {isDark() ? <Sun className="size-5 text-muted" aria-hidden /> : <Moon className="size-5 text-muted" aria-hidden />}
            {isDark() ? t('nav.lightTheme') : t('nav.darkTheme')}
          </button>
          <button type="button" className={row} onClick={signOut}>
            <LogOut className="size-5 text-muted" aria-hidden />
            {t('profile.logout')}
          </button>
        </div>
      </Dialog>
    </>
  );
}

export function Splash() {
  return (
    <div className="grid h-dvh place-items-center text-faint">
      <Spinner className="size-6" />
    </div>
  );
}

export function AppShell() {
  const t = useT();
  const me = useMe();
  const location = useLocation();
  const navigation = useNavigation();
  const immersive = useMatches().some((m) => m.handle?.immersive);
  const focus = useStore(ui, (s) => s.focus);
  const main = useRef(null);
  const user = me.data;

  useStudyTimer(!!user);
  useHotkeys({ Escape: () => setFocusMode(false) }, focus);
  useEffect(() => {
    main.current?.scrollTo(0, 0);
  }, [location.pathname]);
  // Focus mode belongs to the page it was started on.
  useEffect(() => () => setFocusMode(false), [location.pathname]);

  if (me.isPending) return <Splash />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  const tabBar = !focus && !immersive;
  return (
    <div className="flex h-dvh">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-accent px-4 py-2 font-semibold text-accent-fg focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        {t('nav.skip')}
      </a>
      {!focus && <Sidebar user={user} />}
      <main
        id="main"
        ref={main}
        tabIndex={-1}
        className={cn('relative min-w-0 flex-1 overflow-y-auto outline-none', tabBar && 'pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:pb-0')}
      >
        {navigation.state === 'loading' && (
          <div className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden" role="progressbar" aria-label={t('common.loading')}>
            <div className="h-full w-2/5 animate-slide bg-accent" />
          </div>
        )}
        <Outlet />
      </main>
      {tabBar && <MobileNav user={user} />}
      {focus && (
        <button
          type="button"
          onClick={() => setFocusMode(false)}
          className="fixed bottom-4 right-4 z-40 flex h-10 animate-rise items-center gap-2 rounded-full border border-line bg-surface/90 px-4 text-[0.8125rem] font-semibold text-muted shadow-pop backdrop-blur hover:text-fg"
        >
          <Minimize2 className="size-4" aria-hidden />
          {t('nav.exitFocus')}
          <kbd className="hidden rounded border border-line px-1 text-[0.6875rem] font-medium text-faint sm:inline">Esc</kbd>
        </button>
      )}
    </div>
  );
}

export function NotFound() {
  const t = useT();
  return (
    <div className="grid min-h-[70dvh] place-items-center">
      <EmptyState icon={Compass} title={t('errors.notFoundTitle')} message={t('errors.notFound')}>
        <ButtonLink to="/">{t('errors.goHome')}</ButtonLink>
      </EmptyState>
    </div>
  );
}

export function RouteError() {
  const t = useT();
  const error = useRouteError();
  const notFound = error?.status === 404;
  if (notFound) return <NotFound />;
  // A stale tab after a deploy: the chunk it wants no longer exists.
  const stale = /dynamically imported module|module script failed/i.test(error?.message || '');
  return (
    <div className="grid min-h-[70dvh] place-items-center">
      <EmptyState
        icon={TriangleAlert}
        title={t('errors.crashTitle')}
        message={stale ? t('errors.stale') : error?.message || t('common.error')}
      >
        <Button onClick={() => location.reload()}>{t('errors.reload')}</Button>
      </EmptyState>
    </div>
  );
}
