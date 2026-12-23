import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { AppNotification } from '@/types/healthcare';

interface UIState {
  sidebarOpen: boolean;
  sidebarCollapsed: boolean;
  mobileMenuOpen: boolean;
  searchOpen: boolean;
  activeModal: string | null;
  modalData: Record<string, unknown>;
  notifications: AppNotification[];
  unreadCount: number;
  toasts: Array<{ id: string; type: 'success' | 'error' | 'warning' | 'info'; message: string }>;
  loadingStates: Record<string, boolean>;
}

interface UIActions {
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleMobileMenu: () => void;
  setMobileMenuOpen: (open: boolean) => void;
  toggleSearch: () => void;
  openModal: (modalId: string, data?: Record<string, unknown>) => void;
  closeModal: (modalId?: string) => void;
  addNotification: (notification: Omit<AppNotification, 'id' | 'createdAt' | 'read'>) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  removeNotification: (id: string) => void;
  addToast: (toast: Omit<UIState['toasts'][0], 'id'>) => string;
  removeToast: (id: string) => void;
  setLoading: (key: string, loading: boolean) => void;
  clearAllLoading: () => void;
}

type UIStore = UIState & UIActions;

const initialState: UIState = {
  sidebarOpen: false,
  sidebarCollapsed: false,
  mobileMenuOpen: false,
  searchOpen: false,
  activeModal: null,
  modalData: {},
  notifications: [],
  unreadCount: 0,
  toasts: [],
  loadingStates: {},
};

export const useUIStore = create<UIStore>()(
  persist(
    (set, get) => ({
      ...initialState,
      toggleSidebar: () => set((state: UIState) => ({ sidebarOpen: !state.sidebarOpen })),
      setSidebarOpen: (open: boolean) => set({ sidebarOpen: open }),
      setSidebarCollapsed: (collapsed: boolean) => set({ sidebarCollapsed: collapsed }),
      toggleMobileMenu: () => set((state: UIState) => ({ mobileMenuOpen: !state.mobileMenuOpen })),
      setMobileMenuOpen: (open: boolean) => set({ mobileMenuOpen: open }),
      toggleSearch: () => set((state: UIState) => ({ searchOpen: !state.searchOpen })),
      openModal: (modalId: string, data: Record<string, unknown> = {}) =>
        set((state: UIState) => ({
          activeModal: modalId,
          modalData: { ...state.modalData, [modalId]: data },
        })),
      closeModal: (modalId?: string) =>
        set((state: UIState) => {
          if (modalId) {
            const { [modalId]: _, ...rest } = state.modalData;
            return {
              activeModal: state.activeModal === modalId ? null : state.activeModal,
              modalData: rest,
            };
          }
          return { activeModal: null, modalData: {} };
        }),
      addNotification: (notification: Omit<AppNotification, 'id' | 'createdAt' | 'read'>) =>
        set((state: UIState) => {
          const newNotification: AppNotification = {
            ...notification,
            id: crypto.randomUUID(),
            createdAt: new Date().toISOString(),
            read: false,
          };
          return {
            notifications: [newNotification, ...state.notifications].slice(0, 100),
            unreadCount: state.unreadCount + 1,
          };
        }),
      markNotificationRead: (id: string) =>
        set((state: UIState) => {
          const notification = state.notifications.find((n) => n.id === id);
          if (!notification || notification.read) return state;
          return {
            notifications: state.notifications.map((n) =>
              n.id === id ? { ...n, read: true } : n
            ),
            unreadCount: Math.max(0, state.unreadCount - 1),
          };
        }),
      markAllNotificationsRead: () =>
        set((state: UIState) => ({
          notifications: state.notifications.map((n) => ({ ...n, read: true })),
          unreadCount: 0,
        })),
      removeNotification: (id: string) =>
        set((state: UIState) => {
          const notification = state.notifications.find((n) => n.id === id);
          return {
            notifications: state.notifications.filter((n) => n.id !== id),
            unreadCount: notification && !notification.read ? state.unreadCount - 1 : state.unreadCount,
          };
        }),
      addToast: (toast: Omit<UIState['toasts'][0], 'id'>) => {
        const id = crypto.randomUUID();
        set((state: UIState) => ({ toasts: [...state.toasts, { ...toast, id }] }));
        setTimeout(() => get().removeToast(id), 5000);
        return id;
      },
      removeToast: (id: string) =>
        set((state: UIState) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
      setLoading: (key: string, loading: boolean) =>
        set((state: UIState) => ({
          loadingStates: { ...state.loadingStates, [key]: loading },
        })),
      clearAllLoading: () => set({ loadingStates: {} }),
    }),
    {
      name: 'vitalcare-ui',
      storage: createJSONStorage(() => localStorage),
      partialize: (state: UIState) => ({
        sidebarCollapsed: state.sidebarCollapsed,
        notifications: state.notifications.slice(0, 50),
      }),
    }
  )
);

export const useSidebarOpen = () => useUIStore((s: UIState) => s.sidebarOpen);
export const useSidebarCollapsed = () => useUIStore((s: UIState) => s.sidebarCollapsed);
export const useMobileMenuOpen = () => useUIStore((s: UIState) => s.mobileMenuOpen);
export const useSearchOpen = () => useUIStore((s: UIState) => s.searchOpen);
export const useActiveModal = () => useUIStore((s: UIState) => s.activeModal);
export const useModalData = (modalId: string) => useUIStore((s: UIState) => s.modalData[modalId]);
export const useNotifications = () => useUIStore((s: UIState) => s.notifications);
export const useUnreadCount = () => useUIStore((s: UIState) => s.unreadCount);
export const useToasts = () => useUIStore((s: UIState) => s.toasts);
export const useLoading = (key: string) => useUIStore((s: UIState) => s.loadingStates[key]);