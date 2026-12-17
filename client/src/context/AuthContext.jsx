import { useCallback, useEffect, useMemo, useState } from 'react';
import { authApi } from '../api';
import { TOKEN_KEY } from '../api/http';
import { AuthContext } from './auth-context';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  // "checking" while we validate a stored token on first load.
  const [status, setStatus] = useState(() =>
    localStorage.getItem(TOKEN_KEY) ? 'checking' : 'ready'
  );

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    setStatus('ready');
  }, []);

  const startSession = useCallback(({ token, user: nextUser }) => {
    localStorage.setItem(TOKEN_KEY, token);
    setUser(nextUser);
    setStatus('ready');
    return nextUser;
  }, []);

  // Restore the session from a saved token.
  useEffect(() => {
    if (status !== 'checking') return;
    authApi
      .me()
      .then(({ user: me }) => {
        setUser(me);
        setStatus('ready');
      })
      .catch(logout);
  }, [status, logout]);

  // The API client fires this when the server rejects our token.
  useEffect(() => {
    window.addEventListener('auth:expired', logout);
    return () => window.removeEventListener('auth:expired', logout);
  }, [logout]);

  const value = useMemo(
    () => ({
      user,
      isReady: status === 'ready',
      login: async (credentials) => startSession(await authApi.login(credentials)),
      register: async (payload) => startSession(await authApi.register(payload)),
      logout,
    }),
    [user, status, startSession, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
