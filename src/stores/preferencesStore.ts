import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { AppPreferences, SupportedLanguage } from '@/types/healthcare';

interface PreferencesState {
  preferences: AppPreferences;
  setLanguage: (language: SupportedLanguage) => void;
  setTheme: (theme: 'light' | 'dark' | 'system') => void;
  setAnimations: (enabled: boolean) => void;
  setCompactMode: (enabled: boolean) => void;
  setAutoRefresh: (enabled: boolean) => void;
  setRefreshInterval: (interval: number) => void;
  setNotificationSound: (enabled: boolean) => void;
  setDesktopNotifications: (enabled: boolean) => void;
  setEmailNotifications: (enabled: boolean) => void;
  setSmsNotifications: (enabled: boolean) => void;
  setDataRetention: (days: number) => void;
  resetPreferences: () => void;
}

const defaultPreferences: AppPreferences = {
  language: 'en',
  theme: 'system',
  animationsEnabled: true,
  compactMode: false,
  autoRefresh: true,
  refreshInterval: 30000,
  notificationSound: true,
  desktopNotifications: true,
  emailNotifications: true,
  smsNotifications: false,
  dataRetentionDays: 365,
};

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      preferences: defaultPreferences,
      setLanguage: (language) =>
        set((state) => ({ preferences: { ...state.preferences, language } })),
      setTheme: (theme) =>
        set((state) => ({ preferences: { ...state.preferences, theme } })),
      setAnimations: (animationsEnabled) =>
        set((state) => ({ preferences: { ...state.preferences, animationsEnabled } })),
      setCompactMode: (compactMode) =>
        set((state) => ({ preferences: { ...state.preferences, compactMode } })),
      setAutoRefresh: (autoRefresh) =>
        set((state) => ({ preferences: { ...state.preferences, autoRefresh } })),
      setRefreshInterval: (refreshInterval) =>
        set((state) => ({ preferences: { ...state.preferences, refreshInterval } })),
      setNotificationSound: (notificationSound) =>
        set((state) => ({ preferences: { ...state.preferences, notificationSound } })),
      setDesktopNotifications: (desktopNotifications) =>
        set((state) => ({ preferences: { ...state.preferences, desktopNotifications } })),
      setEmailNotifications: (emailNotifications) =>
        set((state) => ({ preferences: { ...state.preferences, emailNotifications } })),
      setSmsNotifications: (smsNotifications) =>
        set((state) => ({ preferences: { ...state.preferences, smsNotifications } })),
      setDataRetention: (dataRetentionDays) =>
        set((state) => ({ preferences: { ...state.preferences, dataRetentionDays } })),
      resetPreferences: () => set({ preferences: defaultPreferences }),
    }),
    {
      name: 'vitalcare-preferences',
      storage: createJSONStorage(() => localStorage),
      version: 1,
      migrate: (persistedState: unknown, version: number) => {
        if (version === 0) {
          const state = persistedState as { preferences?: Partial<AppPreferences> };
          return { preferences: { ...defaultPreferences, ...state.preferences } };
        }
        return persistedState as PreferencesState;
      },
    }
  )
);

export const useLanguage = () => usePreferencesStore((s: PreferencesState) => s.preferences.language);
export const useTheme = () => usePreferencesStore((s: PreferencesState) => s.preferences.theme);
export const useAnimationsEnabled = () => usePreferencesStore((s: PreferencesState) => s.preferences.animationsEnabled);
export const useCompactMode = () => usePreferencesStore((s: PreferencesState) => s.preferences.compactMode);
export const useAutoRefresh = () => usePreferencesStore((s: PreferencesState) => s.preferences.autoRefresh);
export const useRefreshInterval = () => usePreferencesStore((s: PreferencesState) => s.preferences.refreshInterval);
export const useNotificationSound = () => usePreferencesStore((s: PreferencesState) => s.preferences.notificationSound);
export const useDesktopNotifications = () => usePreferencesStore((s: PreferencesState) => s.preferences.desktopNotifications);
export const useEmailNotifications = () => usePreferencesStore((s: PreferencesState) => s.preferences.emailNotifications);
export const useSmsNotifications = () => usePreferencesStore((s: PreferencesState) => s.preferences.smsNotifications);
export const useDataRetention = () => usePreferencesStore((s: PreferencesState) => s.preferences.dataRetentionDays);
export const useAllPreferences = () => usePreferencesStore((s: PreferencesState) => s.preferences);