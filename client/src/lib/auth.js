import { useQuery } from '@tanstack/react-query';
import { api, getToken, setToken, setUnauthorizedHandler } from './api.js';
import { queryClient } from './queryClient.js';
import { setTheme, ui } from './ui.js';
import { setLang } from '../i18n/index.js';
import { wordStatus } from './wordStatus.js';

const ME = ['me'];

/** The signed-in user (null when signed out). Loaded once per session. */
export function useMe() {
  return useQuery({
    queryKey: ME,
    queryFn: () => (getToken() ? api.get('/auth/me').then((r) => r.user) : null),
    staleTime: Infinity,
    gcTime: Infinity,
  });
}

export const currentUser = () => queryClient.getQueryData(ME) || null;

export async function signIn(mode, form) {
  const { token, user } = await api.post(`/auth/${mode}`, form);
  setToken(token);
  // A returning user gets their saved look & language on a new device.
  if (mode === 'login') {
    if (user.theme && user.theme !== ui.get().theme) setTheme(user.theme);
    if (user.ui_language && user.ui_language !== ui.get().lang) await setLang(user.ui_language).catch(() => {});
  }
  queryClient.setQueryData(ME, user);
  return user;
}

export function signOut() {
  setToken(null);
  wordStatus.reset();
  // Publish "signed out" first (mounted screens react to it), then drop everyone's cached data.
  queryClient.setQueryData(ME, null);
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== ME[0] });
}

// An expired / revoked token anywhere in the app drops back to the login screen.
setUnauthorizedHandler(signOut);

/** Optimistic profile/preference update. */
export async function updateProfile(patch) {
  const previous = currentUser();
  queryClient.setQueryData(ME, { ...previous, ...patch });
  try {
    const { user } = await api.patch('/profile', patch);
    queryClient.setQueryData(ME, user);
    return user;
  } catch (err) {
    queryClient.setQueryData(ME, previous);
    throw err;
  }
}
