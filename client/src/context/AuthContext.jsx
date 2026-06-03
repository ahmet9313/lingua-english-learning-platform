import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi, profileApi } from '../api/endpoints';
import { setToken, getToken } from '../api/http';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    authApi
      .me()
      .then((r) => setUser(r.user))
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (body) => {
    const r = await authApi.login(body);
    setToken(r.token);
    setUser(r.user);
    return r.user;
  }, []);

  const register = useCallback(async (body) => {
    const r = await authApi.register(body);
    setToken(r.token);
    setUser(r.user);
    return r.user;
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  // Patch profile + reflect locally
  const updateUser = useCallback(async (patch) => {
    const r = await profileApi.update(patch);
    setUser(r.user);
    return r.user;
  }, []);

  const refreshUser = useCallback(async () => {
    const r = await profileApi.get();
    setUser(r.user);
    return r.user;
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateUser, refreshUser, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
