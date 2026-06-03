import { createContext, useContext, useState, useCallback, useMemo } from 'react';

// Combines layout/nav state + focus mode (distraction-free).
const UIContext = createContext(null);

const NAV_KEY = 'lingua_nav';
// nav states: 'expanded' | 'collapsed' | 'hidden'
const NAV_STATES = ['expanded', 'collapsed', 'hidden'];

export function UIProvider({ children }) {
  const [navState, setNavState] = useState(() => localStorage.getItem(NAV_KEY) || 'expanded');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);

  const setNav = useCallback((next) => {
    setNavState(next);
    localStorage.setItem(NAV_KEY, next);
  }, []);

  // Cycle expanded → collapsed → hidden (desktop button)
  const cycleNav = useCallback(() => {
    setNavState((cur) => {
      const idx = NAV_STATES.indexOf(cur);
      const next = NAV_STATES[(idx + 1) % NAV_STATES.length];
      localStorage.setItem(NAV_KEY, next);
      return next;
    });
  }, []);

  const toggleFocus = useCallback(() => setFocusMode((f) => !f), []);

  const value = useMemo(
    () => ({
      navState,
      setNav,
      cycleNav,
      mobileNavOpen,
      setMobileNavOpen,
      focusMode,
      toggleFocus,
      setFocusMode,
    }),
    [navState, setNav, cycleNav, mobileNavOpen, focusMode, toggleFocus]
  );

  return <UIContext.Provider value={value}>{children}</UIContext.Provider>;
}

export function useUI() {
  const ctx = useContext(UIContext);
  if (!ctx) throw new Error('useUI must be used within UIProvider');
  return ctx;
}
