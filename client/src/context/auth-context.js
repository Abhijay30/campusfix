import { createContext } from 'react';

/** { user, isReady, login, register, logout } — provided by <AuthProvider>. */
export const AuthContext = createContext(null);
