import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import { apiClient } from '@/api/client';
import { STORAGE_KEYS } from '@/config';
import type { UserProfile } from '@/types/healthcare';

interface AuthContextValue {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string, rememberMe?: boolean) => Promise<{ ok: boolean; error?: string }>;
  register: (data: { fullName: string; email: string; phone: string; password: string }) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  forgotPassword: (email: string) => Promise<{ ok: boolean; error?: string }>;
  resetPassword: (token: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadSession = useCallback(async () => {
    try {
      const token = localStorage.getItem(STORAGE_KEYS.authToken);
      if (!token) {
        setIsLoading(false);
        return;
      }

      apiClient.setAuthToken(token);
      const refreshToken = localStorage.getItem(STORAGE_KEYS.refreshToken);
      if (refreshToken) {
        apiClient.setRefreshToken(refreshToken);
      }

      const profile = await apiClient.get<UserProfile>('/auth/me');
      setUser(profile);
    } catch (error) {
      console.error('Failed to load session:', error);
      apiClient.setAuthToken(null);
      apiClient.setRefreshToken(null);
      localStorage.removeItem(STORAGE_KEYS.authToken);
      localStorage.removeItem(STORAGE_KEYS.refreshToken);
      localStorage.removeItem(STORAGE_KEYS.userProfile);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const login = async (email: string, password: string, rememberMe = false): Promise<{ ok: boolean; error?: string }> => {
    try {
      setIsLoading(true);
      const response = await apiClient.post<{ user: UserProfile; accessToken: string; refreshToken: string }>(
        '/auth/login',
        { email, password, rememberMe },
        { skipAuth: true }
      );

      apiClient.setAuthToken(response.accessToken);
      apiClient.setRefreshToken(response.refreshToken);
      localStorage.setItem(STORAGE_KEYS.userProfile, JSON.stringify(response.user));
      setUser(response.user);

      return { ok: true };
    } catch (error) {
      if (error instanceof Error && 'code' in error) {
        const apiError = error as { code: string; message: string };
        return { ok: false, error: apiError.message };
      }
      return { ok: false, error: 'Login failed. Please try again.' };
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (data: { fullName: string; email: string; phone: string; password: string }): Promise<{ ok: boolean; error?: string }> => {
    try {
      setIsLoading(true);
      const response = await apiClient.post<{ user: UserProfile; accessToken: string; refreshToken: string }>(
        '/auth/register',
        data,
        { skipAuth: true }
      );

      apiClient.setAuthToken(response.accessToken);
      apiClient.setRefreshToken(response.refreshToken);
      localStorage.setItem(STORAGE_KEYS.userProfile, JSON.stringify(response.user));
      setUser(response.user);

      return { ok: true };
    } catch (error) {
      if (error instanceof Error && 'code' in error) {
        const apiError = error as { code: string; message: string };
        return { ok: false, error: apiError.message };
      }
      return { ok: false, error: 'Registration failed. Please try again.' };
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async (): Promise<void> => {
    try {
      await apiClient.post<void>('/auth/logout');
    } catch {
      // Ignore logout errors
    } finally {
      apiClient.setAuthToken(null);
      apiClient.setRefreshToken(null);
      localStorage.removeItem(STORAGE_KEYS.userProfile);
      setUser(null);
    }
  };

  const updateProfile = async (updates: Partial<UserProfile>): Promise<void> => {
    const updated = await apiClient.patch<UserProfile>('/auth/profile', updates);
    setUser(updated);
    localStorage.setItem(STORAGE_KEYS.userProfile, JSON.stringify(updated));
  };

  const changePassword = async (currentPassword: string, newPassword: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      await apiClient.post<void>('/auth/change-password', { currentPassword, newPassword });
      return { ok: true };
    } catch (error) {
      if (error instanceof Error && 'code' in error) {
        const apiError = error as { code: string; message: string };
        return { ok: false, error: apiError.message };
      }
      return { ok: false, error: 'Failed to change password.' };
    }
  };

  const forgotPassword = async (email: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      await apiClient.post<void>('/auth/forgot-password', { email }, { skipAuth: true });
      return { ok: true };
    } catch (error) {
      if (error instanceof Error && 'code' in error) {
        const apiError = error as { code: string; message: string };
        return { ok: false, error: apiError.message };
      }
      return { ok: false, error: 'Failed to send reset email.' };
    }
  };

  const resetPassword = async (token: string, newPassword: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      await apiClient.post<void>('/auth/reset-password', { token, newPassword }, { skipAuth: true });
      return { ok: true };
    } catch (error) {
      if (error instanceof Error && 'code' in error) {
        const apiError = error as { code: string; message: string };
        return { ok: false, error: apiError.message };
      }
      return { ok: false, error: 'Failed to reset password.' };
    }
  };

  const refreshSession = async (): Promise<void> => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      const profile = await apiClient.get<UserProfile>('/auth/me');
      setUser(profile);
      localStorage.setItem(STORAGE_KEYS.userProfile, JSON.stringify(profile));
    } catch {
      await logout();
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        register,
        logout,
        updateProfile,
        changePassword,
        forgotPassword,
        resetPassword,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}