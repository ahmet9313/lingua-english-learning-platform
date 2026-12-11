import { createBrowserRouter } from 'react-router';
import { AppShell, NotFound, RouteError, Splash } from './components/layout/AppShell.jsx';
import { pages } from './pages/index.js';

// handle.immersive: full-height workspaces that bring their own toolbar (no mobile tab bar).
export const router = createBrowserRouter([
  { path: '/login', lazy: pages.auth, ErrorBoundary: RouteError, HydrateFallback: Splash },
  { path: '/register', lazy: pages.auth, ErrorBoundary: RouteError, HydrateFallback: Splash },
  {
    path: '/',
    Component: AppShell,
    ErrorBoundary: RouteError,
    HydrateFallback: Splash,
    children: [
      {
        ErrorBoundary: RouteError,
        children: [
          { index: true, lazy: pages.dashboard },
          { path: 'stories/:id?', lazy: pages.stories },
          { path: 'manga', lazy: pages.mangaLibrary },
          { path: 'manga/:id', lazy: pages.mangaWorkspace, handle: { immersive: true } },
          { path: 'novels', lazy: pages.novelLibrary },
          { path: 'novels/:id', lazy: pages.novelReader, handle: { immersive: true } },
          { path: 'saved', lazy: pages.saved },
          { path: 'words', lazy: pages.words },
          { path: 'practice', lazy: pages.practice },
          { path: 'profile', lazy: pages.profile },
          { path: '*', Component: NotFound },
        ],
      },
    ],
  },
]);
