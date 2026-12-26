import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { ApiError, opdApi, setCsrfToken, setUnauthorizedHandler, type AuthUser } from '@/lib/api';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  sessionExpiredMsg: string | null;
  login: (email: string, password: string, totpCode?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  clearExpiredMsg: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [idleMinutes, setIdleMinutes] = useState(15);
  const [sessionExpiredMsg, setSessionExpiredMsg] = useState<string | null>(null);

  const refreshSession = useCallback(async () => {
    try {
      const res = await opdApi.auth.me();
      setUser(res.user);
      setCsrfToken(res.csrfToken);
      setIdleMinutes(res.idleTimeoutMinutes);
    } catch (err) {
      setUser(null);
      setCsrfToken(null);
      if (err instanceof ApiError && err.code === 'SESSION_EXPIRED') {
        setSessionExpiredMsg(err.message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setCsrfToken(null);
      setSessionExpiredMsg('Your session expired or was revoked. Please sign in again.');
    });
    void refreshSession();
    return () => setUnauthorizedHandler(null);
  }, [refreshSession]);

  // Client-side idle auto-lock synced across tabs via BroadcastChannel (zero PHI: numeric timestamp only)
  useEffect(() => {
    if (!user) return;
    const timeoutMs = idleMinutes * 60_000;
    let lastActivityAt = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    let lastBroadcastAt = 0;
    const channel =
      typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('vitalcare-auth-sync') : null;

    const scheduleCheck = () => {
      clearTimeout(timer);
      const remaining = Math.max(1000, timeoutMs - (Date.now() - lastActivityAt));
      timer = setTimeout(() => {
        if (Date.now() - lastActivityAt < timeoutMs) {
          scheduleCheck();
          return;
        }
        channel?.postMessage({ type: 'logout', reason: `Locked after ${idleMinutes} minutes of inactivity.` });
        void opdApi.auth.logout().catch(() => {});
        setUser(null);
        setCsrfToken(null);
        setSessionExpiredMsg(`Locked after ${idleMinutes} minutes of inactivity.`);
      }, remaining);
    };

    const recordActivity = () => {
      const now = Date.now();
      lastActivityAt = now;
      scheduleCheck();
      if (channel && now - lastBroadcastAt > 10_000) {
        lastBroadcastAt = now;
        channel.postMessage({ type: 'activity', ts: now });
      }
    };

    if (channel) {
      channel.onmessage = (event: MessageEvent<{ type?: string; ts?: number; reason?: string }>) => {
        const msg = event.data;
        if (msg?.type === 'activity' && typeof msg.ts === 'number' && msg.ts > lastActivityAt) {
          lastActivityAt = msg.ts;
          scheduleCheck();
        } else if (msg?.type === 'logout') {
          clearTimeout(timer);
          setUser(null);
          setCsrfToken(null);
          if (msg.reason) setSessionExpiredMsg(msg.reason);
        }
      };
    }

    const events = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((e) => window.addEventListener(e, recordActivity, { passive: true }));
    scheduleCheck();
    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, recordActivity));
      channel?.close();
    };
  }, [user, idleMinutes]);

  const login = async (email: string, password: string, totpCode?: string) => {
    const res = await opdApi.auth.login({ email, password, ...(totpCode ? { totpCode } : {}) });
    setUser(res.user);
    setCsrfToken(res.csrfToken);
    setIdleMinutes(res.idleTimeoutMinutes);
    setSessionExpiredMsg(null);
  };

  const logout = async () => {
    try {
      await opdApi.auth.logout();
    } finally {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel('vitalcare-auth-sync');
        ch.postMessage({ type: 'logout' });
        ch.close();
      }
      setUser(null);
      setCsrfToken(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        sessionExpiredMsg,
        login,
        logout,
        refreshSession,
        clearExpiredMsg: () => setSessionExpiredMsg(null),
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
