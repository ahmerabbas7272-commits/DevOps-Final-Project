import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, SESSION_ENDED } from '../services/api';
import type { Profile } from '../types';

interface Auth {
  user: Profile | null;
  /** True until the first check for an existing session has finished. */
  checking: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  setUser: (user: Profile) => void;
}

const AuthContext = createContext<Auth | null>(null);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<Profile | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    // The session lives in an HttpOnly cookie, so only the server can tell whether it is valid.
    api
      .get<Profile>('/auth/me')
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setChecking(false));
    const end = () => setUser(null);
    window.addEventListener(SESSION_ENDED, end);
    return () => window.removeEventListener(SESSION_ENDED, end);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    setUser(await api.post<Profile>('/auth/login', { email, password }));
  }, []);
  const logout = useCallback(async () => {
    await api.post('/auth/logout');
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, checking, login, logout, setUser }), [user, checking, login, logout]);
  return <AuthContext value={value}>{children}</AuthContext>;
};

export const useAuth = () => {
  const auth = use(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside AuthProvider');
  return auth;
};

/** The signed-in user. Only for pages behind the route guard. */
export const useUser = () => {
  const { user } = useAuth();
  if (!user) throw new Error('useUser must be used on a protected page');
  return user;
};
