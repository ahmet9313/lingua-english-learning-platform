import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { useI18n } from './i18n';
import AppLayout from './components/layout/AppLayout';
import { CenterSpinner } from './components/common/misc';

import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import Dashboard from './pages/Dashboard';
import Profile from './pages/Profile';
import StoryGenerator from './pages/StoryGenerator';
import Assistant from './pages/Assistant';
import MangaLibrary from './pages/manga/MangaLibrary';
import MangaWorkspace from './pages/manga/MangaWorkspace';
import NovelLibrary from './pages/novel/NovelLibrary';
import NovelReader from './pages/novel/NovelReader';
import SavedItems from './pages/vocab/SavedItems';
import WordListBrowser from './pages/vocab/WordListBrowser';
import PracticeHub from './pages/practice/PracticeHub';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <CenterSpinner />;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  const { t } = useI18n();
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/register" element={user ? <Navigate to="/" replace /> : <Register />} />

      <Route
        element={
          <ProtectedRoute>
            <LayoutTitleSwitch />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<Dashboard />} />
        <Route path="/stories" element={<StoryGenerator />} />
        <Route path="/assistant" element={<Assistant />} />
        <Route path="/manga" element={<MangaLibrary />} />
        <Route path="/manga/:id" element={<MangaWorkspace />} />
        <Route path="/novels" element={<NovelLibrary />} />
        <Route path="/novels/:id" element={<NovelReader />} />
        <Route path="/saved" element={<SavedItems />} />
        <Route path="/words" element={<WordListBrowser />} />
        <Route path="/practice" element={<PracticeHub />} />
        <Route path="/profile" element={<Profile />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

// Renders AppLayout; the page title is derived from the current route via i18n.
import { useLocation } from 'react-router-dom';
function LayoutTitleSwitch() {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const map = {
    '/': 'dashboard',
    '/stories': 'stories',
    '/assistant': 'assistant',
    '/manga': 'manga',
    '/novels': 'novels',
    '/saved': 'saved',
    '/words': 'words',
    '/practice': 'practice',
    '/profile': 'profile',
  };
  const base = '/' + (pathname.split('/')[1] || '');
  const key = map[pathname] || map[base] || 'dashboard';
  return <AppLayout title={t(`nav.${key}`)} />;
}
