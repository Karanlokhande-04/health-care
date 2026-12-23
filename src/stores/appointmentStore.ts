import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { Appointment, AppointmentFormData, AppointmentStatus, VisitType } from '@/types/healthcare';

interface AppointmentState {
  appointments: Appointment[];
  selectedAppointment: Appointment | null;
  filters: {
    status: AppointmentStatus | 'all';
    visitType: VisitType | 'all';
    dateRange: { start: string | null; end: string | null };
    doctorId: string | 'all';
    search: string;
  };
  pagination: {
    page: number;
    pageSize: number;
    total: number;
  };
  isLoading: boolean;
  error: string | null;
}

interface AppointmentActions {
  setAppointments: (appointments: Appointment[]) => void;
  addAppointment: (appointment: Appointment) => void;
  updateAppointment: (id: string, updates: Partial<Appointment>) => void;
  removeAppointment: (id: string) => void;
  setSelectedAppointment: (appointment: Appointment | null) => void;
  setFilters: (filters: Partial<AppointmentState['filters']>) => void;
  clearFilters: () => void;
  setPagination: (pagination: Partial<AppointmentState['pagination']>) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  getFilteredAppointments: () => Appointment[];
  getAppointmentById: (id: string) => Appointment | undefined;
  getUpcomingAppointments: () => Appointment[];
  getPastAppointments: () => Appointment[];
}

type AppointmentStore = AppointmentState & AppointmentActions;

const defaultFilters: AppointmentState['filters'] = {
  status: 'all',
  visitType: 'all',
  dateRange: { start: null, end: null },
  doctorId: 'all',
  search: '',
};

export const useAppointmentStore = create<AppointmentStore>()(
  persist(
    (set, get) => ({
      appointments: [],
      selectedAppointment: null,
      filters: defaultFilters,
      pagination: { page: 1, pageSize: 10, total: 0 },
      isLoading: false,
      error: null,

      setAppointments: (appointments) =>
        set({ appointments, pagination: { ...get().pagination, total: appointments.length } }),

      addAppointment: (appointment) =>
        set((state) => ({
          appointments: [appointment, ...state.appointments],
          pagination: { ...state.pagination, total: state.pagination.total + 1 },
        })),

      updateAppointment: (id, updates) =>
        set((state) => ({
          appointments: state.appointments.map((a) =>
            a.id === id ? { ...a, ...updates } : a
          ),
          selectedAppointment:
            state.selectedAppointment?.id === id
              ? { ...state.selectedAppointment, ...updates }
              : state.selectedAppointment,
        })),

      removeAppointment: (id) =>
        set((state) => ({
          appointments: state.appointments.filter((a) => a.id !== id),
          pagination: { ...state.pagination, total: state.pagination.total - 1 },
          selectedAppointment:
            state.selectedAppointment?.id === id ? null : state.selectedAppointment,
        })),

      setSelectedAppointment: (appointment) => set({ selectedAppointment: appointment }),

      setFilters: (filters) =>
        set((state) => ({ filters: { ...state.filters, ...filters } })),

      clearFilters: () => set({ filters: defaultFilters }),

      setPagination: (pagination) =>
        set((state) => ({ pagination: { ...state.pagination, ...pagination } })),

      setLoading: (isLoading) => set({ isLoading }),

      setError: (error) => set({ error }),

      getFilteredAppointments: () => {
        const { appointments, filters } = get();
        let filtered = [...appointments];

        if (filters.status !== 'all') {
          filtered = filtered.filter((a) => a.status === filters.status);
        }
        if (filters.visitType !== 'all') {
          filtered = filtered.filter((a) => a.visitType === filters.visitType);
        }
        if (filters.doctorId !== 'all') {
          filtered = filtered.filter((a) => a.doctorId === filters.doctorId);
        }
        if (filters.dateRange.start) {
          filtered = filtered.filter((a) => a.scheduledAt >= filters.dateRange.start!);
        }
        if (filters.dateRange.end) {
          filtered = filtered.filter((a) => a.scheduledAt <= filters.dateRange.end!);
        }
        if (filters.search) {
          const search = filters.search.toLowerCase();
          filtered = filtered.filter(
            (a) =>
              a.patientName.toLowerCase().includes(search) ||
              a.doctorName.toLowerCase().includes(search) ||
              a.serviceTitle.toLowerCase().includes(search) ||
              a.reference.toLowerCase().includes(search)
          );
        }

        return filtered.sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime());
      },

      getAppointmentById: (id) => get().appointments.find((a) => a.id === id),

      getUpcomingAppointments: () => {
        const now = new Date().toISOString();
        return get()
          .appointments.filter((a) => a.scheduledAt >= now && ['scheduled', 'confirmed'].includes(a.status))
          .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
      },

      getPastAppointments: () => {
        const now = new Date().toISOString();
        return get()
          .appointments.filter((a) => a.scheduledAt < now || ['completed', 'cancelled', 'no-show'].includes(a.status))
          .sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime());
      },
    }),
    {
      name: 'vitalcare-appointments',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        appointments: state.appointments,
        filters: state.filters,
      }),
    }
  )
);

export const useAppointments = () => useAppointmentStore((s: AppointmentState) => s.appointments);
export const useSelectedAppointment = () => useAppointmentStore((s: AppointmentState) => s.selectedAppointment);
export const useAppointmentFilters = () => useAppointmentStore((s: AppointmentState) => s.filters);
export const useAppointmentPagination = () => useAppointmentStore((s: AppointmentState) => s.pagination);
export const useAppointmentLoading = () => useAppointmentStore((s: AppointmentState) => s.isLoading);
export const useAppointmentError = () => useAppointmentStore((s: AppointmentState) => s.error);