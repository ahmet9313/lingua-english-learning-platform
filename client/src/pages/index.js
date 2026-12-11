// Route-level code splitting: every page is its own chunk.
// `preload(name)` warms a chunk on hover/focus so navigation feels instant.
export const pages = {
  auth: () => import('./Auth.jsx'),
  dashboard: () => import('./Dashboard.jsx'),
  stories: () => import('./StoryStudio.jsx'),
  mangaLibrary: () => import('./MangaLibrary.jsx'),
  mangaWorkspace: () => import('./MangaWorkspace.jsx'),
  novelLibrary: () => import('./NovelLibrary.jsx'),
  novelReader: () => import('./NovelReader.jsx'),
  saved: () => import('./Saved.jsx'),
  words: () => import('./Words.jsx'),
  practice: () => import('./Practice.jsx'),
  profile: () => import('./Profile.jsx'),
};

export const preload = (name) => pages[name]?.().catch(() => {});
