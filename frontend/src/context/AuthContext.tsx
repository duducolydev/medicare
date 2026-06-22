import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { AuthContextType, RoleAction, User } from '../types';
import { api } from '../services/api';

const AuthContext = createContext<AuthContextType | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user,        setUser]        = useState<User | null>(null);
  const [socketToken, setSocketToken] = useState<string | null>(null);
  const [isLoading,   setIsLoading]   = useState(true);

  const fetchSocketToken = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/socket-token');
      setSocketToken(data.socketToken ?? null);
    } catch { /* silent */ }
  }, []);

  const fetchMe = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      fetchSocketToken();
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, [fetchSocketToken]);

  useEffect(() => { fetchMe(); }, [fetchMe]);

  const login = async (email: string, password: string): Promise<{ role?: string; requiresTwoFactor?: boolean }> => {
    const { data } = await api.post('/auth/login', { email, password });
    if (data.requiresTwoFactor) return { requiresTwoFactor: true };
    setUser(data.user);
    fetchSocketToken();
    return { role: data.user.role as string };
  };

  const verify2FA = async (code: string): Promise<string> => {
    const { data } = await api.post('/auth/2fa/verify', { code });
    setUser(data.user);
    fetchSocketToken();
    return data.user.role as string;
  };

  const logout = async () => {
    try { await api.post('/auth/logout'); } catch { /* silent */ }
    setUser(null);
    setSocketToken(null);
    window.location.href = '/login';
  };

  const updateUser = (u: User) => setUser(u);

  const hasPermission = (module: string, action: RoleAction): boolean => {
    if (!user) return false;
    if (user.role === 'admin') return true;
    if (!user.roleRef) return true;
    const perm = user.roleRef.permissions.find(p => p.module === module);
    return perm?.actions.includes(action) ?? false;
  };

  return (
    <AuthContext.Provider value={{
      user, token: socketToken, login, verify2FA, logout, updateUser,
      isAuthenticated: !!user, isLoading, hasPermission,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans AuthProvider');
  return ctx;
};
