import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { AuthContextType, RoleAction, User } from '../types';
import { api } from '../services/api';

const AuthContext = createContext<AuthContextType | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('mc_token'));
  const [isLoading, setIsLoading] = useState(true);

  const fetchMe = useCallback(async () => {
    if (!token) { setIsLoading(false); return; }
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
    } catch {
      localStorage.removeItem('mc_token');
      setToken(null);
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchMe(); }, [fetchMe]);

  const login = async (email: string, password: string): Promise<string> => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('mc_token', data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user.role as string;
  };

  const logout = () => {
    localStorage.removeItem('mc_token');
    setToken(null);
    setUser(null);
    window.location.href = '/login';
  };

  const updateUser = (u: User) => setUser(u);

  const hasPermission = (module: string, action: RoleAction): boolean => {
    if (!user) return false;
    if (user.role === 'admin') return true;
    // Sans roleRef assigné → pas de restriction (rétrocompatibilité)
    if (!user.roleRef) return true;
    const perm = user.roleRef.permissions.find(p => p.module === module);
    return perm?.actions.includes(action) ?? false;
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout, updateUser, isAuthenticated: !!user, isLoading, hasPermission }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans AuthProvider');
  return ctx;
};
