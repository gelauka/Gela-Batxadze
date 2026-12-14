import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';

const SessionContext = createContext(null);

export function SessionProvider({ children }) {
  const [state, setState] = useState({ user: null, permissions: [], loading: true });

  const refresh = useCallback(async () => {
    try {
      const data = await api.get('/auth/me');
      setState({ user: data.user, permissions: data.permissions, loading: false });
      return data.user;
    } catch {
      setState({ user: null, permissions: [], loading: false });
      return null;
    }
  }, []);

  useEffect(() => {
    refresh();
    const onUnauthorized = () => setState({ user: null, permissions: [], loading: false });
    window.addEventListener('sf:unauthorized', onUnauthorized);
    return () => window.removeEventListener('sf:unauthorized', onUnauthorized);
  }, [refresh]);

  const login = useCallback(async (email, password) => {
    const data = await api.post('/auth/login', { email, password });
    setState({ user: data.user, permissions: data.permissions, loading: false });
    return data.user;
  }, []);

  const register = useCallback(async (name, email, password) => {
    const data = await api.post('/auth/register', { name, email, password });
    setState({ user: data.user, permissions: data.permissions, loading: false });
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout', {});
    } finally {
      setState({ user: null, permissions: [], loading: false });
    }
  }, []);

  const can = useCallback(
    (permission) => {
      if (!permission) return true;
      const list = state.permissions || [];
      return list.includes('*') || list.includes(permission);
    },
    [state.permissions]
  );

  const setUser = useCallback((user) => {
    setState((prev) => ({ ...prev, user }));
  }, []);

  const value = useMemo(
    () => ({ ...state, login, register, logout, refresh, can, setUser }),
    [state, login, register, logout, refresh, can, setUser]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}
