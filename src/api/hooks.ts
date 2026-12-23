import {
  useQuery,
  useMutation,
  useQueryClient,
  UseQueryOptions,
  UseMutationOptions,
} from '@tanstack/react-query';
import { apiClient } from './client';
import {
  QUERY_KEYS,
  MUTATION_KEYS,
  API_ENDPOINTS,
} from '@/config';
import type {
  UserProfile,
  Appointment,
  Prescription,
  LabRecord,
  VitalPoint,
  AppNotification,
  EmergencyDispatch,
  ContactSubmission,
  ClinicLocation,
  HealthcareService,
  Doctor,
  Testimonial,
  SearchFilters,
  PaginatedResponse,
  AvailabilityResponse,
  InsuranceVerification,
  BillingSummary,
  PaymentPlan,
  HealthRecordAccess,
  AuditLogEntry,
  RefillRequest,
  AppointmentReminder,
  UserPreferences,
  ContactResponse,
  ApiError,
} from '@/types/healthcare';

const authApi = {
  login: (credentials: { email: string; password: string; rememberMe?: boolean }) =>
    apiClient.post<{ user: UserProfile; accessToken: string; refreshToken: string }>(
      API_ENDPOINTS.auth.login,
      credentials,
      { skipAuth: true }
    ),

  register: (data: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    dateOfBirth?: string;
    insuranceProvider?: string;
    insuranceId?: string;
  }) =>
    apiClient.post<{ user: UserProfile; accessToken: string; refreshToken: string }>(
      API_ENDPOINTS.auth.register,
      data,
      { skipAuth: true }
    ),

  logout: () =>
    apiClient.post<void>(API_ENDPOINTS.auth.logout),

  refreshSession: () =>
    apiClient.post<{ accessToken: string; refreshToken: string }>(
      API_ENDPOINTS.auth.refresh,
      { refreshToken: apiClient.getAuthToken() },
      { skipAuth: true }
    ),

  forgotPassword: (email: string) =>
    apiClient.post<void>(API_ENDPOINTS.auth.forgotPassword, { email }, { skipAuth: true }),

  resetPassword: (token: string, newPassword: string) =>
    apiClient.post<void>(API_ENDPOINTS.auth.resetPassword, { token, newPassword }, { skipAuth: true }),

  verifyEmail: (token: string) =>
    apiClient.post<void>(API_ENDPOINTS.auth.verifyEmail, { token }, { skipAuth: true }),

  resendVerification: (email: string) =>
    apiClient.post<void>(API_ENDPOINTS.auth.resendVerification, { email }, { skipAuth: true }),

  getMe: () =>
    apiClient.get<UserProfile>(API_ENDPOINTS.auth.me),

  updateProfile: (updates: Partial<UserProfile>) =>
    apiClient.patch<UserProfile>(API_ENDPOINTS.auth.updateProfile, updates),

  changePassword: (currentPassword: string, newPassword: string) =>
    apiClient.post<void>(API_ENDPOINTS.auth.changePassword, { currentPassword, newPassword }),

  deleteAccount: (password: string) =>
    apiClient.delete<void>(API_ENDPOINTS.auth.deleteAccount, { body: JSON.stringify({ password }) }),
};

const appointmentsApi = {
  list: (filters?: SearchFilters) =>
    apiClient.get<PaginatedResponse<Appointment>>(API_ENDPOINTS.appointments.list, filters),

  get: (id: string) =>
    apiClient.get<Appointment>(API_ENDPOINTS.appointments.get(id)),

  create: (data: Omit<Appointment, 'id' | 'reference' | 'createdAt' | 'updatedAt' | 'status' | 'remindersSent'>) =>
    apiClient.post<Appointment>(API_ENDPOINTS.appointments.create, data),

  update: (id: string, data: Partial<Appointment>) =>
    apiClient.patch<Appointment>(API_ENDPOINTS.appointments.update(id), data),

  cancel: (id: string, reason?: string) =>
    apiClient.post<void>(API_ENDPOINTS.appointments.cancel(id), { reason }),

  reschedule: (id: string, scheduledAt: string, durationMinutes?: number) =>
    apiClient.post<Appointment>(API_ENDPOINTS.appointments.reschedule(id), { scheduledAt, durationMinutes }),

  checkIn: (id: string) =>
    apiClient.post<void>(API_ENDPOINTS.appointments.checkIn(id)),

  complete: (id: string, notes?: string) =>
    apiClient.post<void>(API_ENDPOINTS.appointments.complete(id), { notes }),

  getVideoToken: (id: string) =>
    apiClient.get<{ token: string; url: string }>(API_ENDPOINTS.appointments.videoToken(id)),

  getReminders: (id: string) =>
    apiClient.get<AppointmentReminder[]>(API_ENDPOINTS.appointments.reminders(id)),

  getAvailability: (doctorId: string, date: string, visitType: 'in-person' | 'video') =>
    apiClient.get<AvailabilityResponse>(API_ENDPOINTS.appointments.availability, { doctorId, date, visitType }),

  getStats: () =>
    apiClient.get<{ upcoming: number; completed: number; cancelled: number; noShow: number }>(API_ENDPOINTS.appointments.stats),
};

const doctorsApi = {
  list: (filters?: SearchFilters) =>
    apiClient.get<PaginatedResponse<Doctor>>(API_ENDPOINTS.doctors.list, filters),

  get: (id: string) =>
    apiClient.get<Doctor>(API_ENDPOINTS.doctors.get(id)),

  getSchedule: (id: string, weekStart?: string) =>
    apiClient.get<{ schedule: Doctor['schedule'] }>(API_ENDPOINTS.doctors.schedule(id), { weekStart }),

  getAvailability: (id: string, date: string) =>
    apiClient.get<AvailabilityResponse>(API_ENDPOINTS.doctors.availability(id), { date }),

  getReviews: (id: string) =>
    apiClient.get<Testimonial[]>(API_ENDPOINTS.doctors.reviews(id)),
};

const servicesApi = {
  list: (filters?: SearchFilters) =>
    apiClient.get<PaginatedResponse<HealthcareService>>(API_ENDPOINTS.services.list, filters),

  get: (slug: string) =>
    apiClient.get<HealthcareService>(API_ENDPOINTS.services.get(slug)),

  getCategories: () =>
    apiClient.get<{ category: string; count: number }[]>(API_ENDPOINTS.services.categories),

  getFeatured: () =>
    apiClient.get<HealthcareService[]>(API_ENDPOINTS.services.featured),
};

const prescriptionsApi = {
  list: (filters?: SearchFilters) =>
    apiClient.get<PaginatedResponse<Prescription>>(API_ENDPOINTS.prescriptions.list, filters),

  get: (id: string) =>
    apiClient.get<Prescription>(API_ENDPOINTS.prescriptions.get(id)),

  requestRefill: (id: string, pharmacyId?: string, notes?: string) =>
    apiClient.post<RefillRequest>(API_ENDPOINTS.prescriptions.refill(id), { pharmacyId, notes }),

  getHistory: (id: string) =>
    apiClient.get<RefillRequest[]>(API_ENDPOINTS.prescriptions.history(id)),

  transfer: (id: string, pharmacyId: string) =>
    apiClient.post<void>(API_ENDPOINTS.prescriptions.transfer(id), { pharmacyId }),
};

const labsApi = {
  list: (filters?: SearchFilters) =>
    apiClient.get<PaginatedResponse<LabRecord>>(API_ENDPOINTS.labs.list, filters),

  get: (id: string) =>
    apiClient.get<LabRecord>(API_ENDPOINTS.labs.get(id)),

  getPdf: (id: string) =>
    apiClient.get<{ url: string }>(API_ENDPOINTS.labs.pdf(id)),

  getTrends: (metric: string, period: 'week' | 'month' | 'quarter' | 'year') =>
    apiClient.get<VitalPoint[]>(API_ENDPOINTS.labs.trends, { metric, period }),
};

const vitalsApi = {
  list: (filters?: SearchFilters) =>
    apiClient.get<PaginatedResponse<VitalPoint>>(API_ENDPOINTS.vitals.list, filters),

  create: (data: Omit<VitalPoint, 'date'> & { date: string }) =>
    apiClient.post<VitalPoint>(API_ENDPOINTS.vitals.create, data),

  getTrends: (metrics: string[], period: 'week' | 'month' | 'quarter' | 'year') =>
    apiClient.get<Record<string, VitalPoint[]>>(API_ENDPOINTS.vitals.trends, { metrics: metrics.join(','), period }),

  getLatest: () =>
    apiClient.get<VitalPoint | null>(API_ENDPOINTS.vitals.latest),
};

const notificationsApi = {
  list: (filters?: SearchFilters) =>
    apiClient.get<PaginatedResponse<AppNotification>>(API_ENDPOINTS.notifications.list, filters),

  markRead: (id: string) =>
    apiClient.post<void>(API_ENDPOINTS.notifications.markRead(id)),

  markAllRead: () =>
    apiClient.post<void>(API_ENDPOINTS.notifications.markAllRead),

  getPreferences: () =>
    apiClient.get<UserPreferences['notifications']>(API_ENDPOINTS.notifications.preferences),

  updatePreferences: (preferences: Partial<UserPreferences['notifications']>) =>
    apiClient.patch<UserPreferences['notifications']>(API_ENDPOINTS.notifications.preferences, preferences),

  subscribe: (endpoint: string, keys: { p256dh: string; auth: string }) =>
    apiClient.post<void>(API_ENDPOINTS.notifications.subscribe, { endpoint, keys }),

  unsubscribe: (endpoint: string) =>
    apiClient.delete<void>(API_ENDPOINTS.notifications.unsubscribe, { body: JSON.stringify({ endpoint }) }),
};

const emergencyApi = {
  dispatch: (data: {
    severity: EmergencyDispatch['severity'];
    symptoms: string[];
    patientName: string;
    phone: string;
    address: string;
    latitude?: number;
    longitude?: number;
  }) =>
    apiClient.post<EmergencyDispatch>(API_ENDPOINTS.emergency.dispatch, data),

  getActive: () =>
    apiClient.get<EmergencyDispatch | null>(API_ENDPOINTS.emergency.active),

  getHistory: (filters?: SearchFilters) =>
    apiClient.get<PaginatedResponse<EmergencyDispatch>>(API_ENDPOINTS.emergency.history, filters),

  cancel: (id: string, reason?: string) =>
    apiClient.post<void>(API_ENDPOINTS.emergency.cancel(id), { reason }),

  track: (id: string) =>
    apiClient.get<{ location: { lat: number; lng: number; updatedAt: string }; eta: number }>(API_ENDPOINTS.emergency.track(id)),

  getUnits: () =>
    apiClient.get<{ id: string; type: string; location: { lat: number; lng: number }; status: string }[]>(API_ENDPOINTS.emergency.units),
};

const contactApi = {
  submit: (data: Omit<ContactSubmission, 'id' | 'ticketId' | 'createdAt' | 'updatedAt' | 'status' | 'responses' | 'attachments'>) =>
    apiClient.post<ContactSubmission>(API_ENDPOINTS.contact.submit, data),

  list: (filters?: SearchFilters) =>
    apiClient.get<PaginatedResponse<ContactSubmission>>(API_ENDPOINTS.contact.list, filters),

  get: (id: string) =>
    apiClient.get<ContactSubmission>(API_ENDPOINTS.contact.get(id)),

  respond: (id: string, message: string, internal?: boolean) =>
    apiClient.post<ContactResponse>(API_ENDPOINTS.contact.respond(id), { message, internal }),

  close: (id: string, resolution: string) =>
    apiClient.post<void>(API_ENDPOINTS.contact.close(id), { resolution }),
};

const locationsApi = {
  list: () =>
    apiClient.get<ClinicLocation[]>(API_ENDPOINTS.locations.list),

  get: (id: string) =>
    apiClient.get<ClinicLocation>(API_ENDPOINTS.locations.get(id)),

  getWaitTimes: () =>
    apiClient.get<{ locationId: string; waitMinutes: number; updatedAt: string }[]>(API_ENDPOINTS.locations.waitTimes),
};

const insuranceApi = {
  verify: (data: { provider: string; memberId: string; groupId?: string; serviceSlug?: string }) =>
    apiClient.post<InsuranceVerification>(API_ENDPOINTS.insurance.verify, data),

  getPlans: () =>
    apiClient.get<{ id: string; name: string; type: string; network: string }[]>(API_ENDPOINTS.insurance.plans),

  getClaims: (filters?: SearchFilters) =>
    apiClient.get<PaginatedResponse<{ id: string; date: string; amount: number; status: string }>>(API_ENDPOINTS.insurance.claims, filters),
};

const billingApi = {
  getSummary: () =>
    apiClient.get<BillingSummary>(API_ENDPOINTS.billing.summary),

  getStatements: (filters?: SearchFilters) =>
    apiClient.get<PaginatedResponse<{ id: string; date: string; amount: number; status: string; pdfUrl: string }>>(API_ENDPOINTS.billing.statements, filters),

  getPayments: (filters?: SearchFilters) =>
    apiClient.get<PaginatedResponse<{ id: string; date: string; amount: number; method: string; status: string }>>(API_ENDPOINTS.billing.payments, filters),

  getPaymentPlans: () =>
    apiClient.get<PaymentPlan[]>(API_ENDPOINTS.billing.paymentPlans),

  createPaymentPlan: (data: Omit<PaymentPlan, 'id'>) =>
    apiClient.post<PaymentPlan>(API_ENDPOINTS.billing.paymentPlans, data),

  makePayment: (data: { amount: number; methodId: string; paymentPlanId?: string; invoiceId?: string }) =>
    apiClient.post<{ transactionId: string; status: string }>(API_ENDPOINTS.billing.pay, data),
};

const healthRecordsApi = {
  export: (format: 'pdf' | 'json' | 'fhir', dateFrom?: string, dateTo?: string) =>
    apiClient.get<{ url: string; expiresAt: string }>(API_ENDPOINTS.healthRecords.export, { format, dateFrom, dateTo }),

  share: (data: { recipientEmail: string; permissions: ('read' | 'write' | 'share')[]; expiresAt?: string }) =>
    apiClient.post<HealthRecordAccess>(API_ENDPOINTS.healthRecords.share, data),

  getAccessList: () =>
    apiClient.get<HealthRecordAccess[]>(API_ENDPOINTS.healthRecords.access),

  revokeAccess: (id: string) =>
    apiClient.delete<void>(API_ENDPOINTS.healthRecords.revoke(id)),
};

const auditApi = {
  getLogs: (filters?: SearchFilters) =>
    apiClient.get<PaginatedResponse<AuditLogEntry>>(API_ENDPOINTS.audit.logs, filters),
};

export const api = {
  auth: authApi,
  appointments: appointmentsApi,
  doctors: doctorsApi,
  services: servicesApi,
  prescriptions: prescriptionsApi,
  labs: labsApi,
  vitals: vitalsApi,
  notifications: notificationsApi,
  emergency: emergencyApi,
  contact: contactApi,
  locations: locationsApi,
  insurance: insuranceApi,
  billing: billingApi,
  healthRecords: healthRecordsApi,
  audit: auditApi,
};

export const {
  useAuth,
  useAppointments,
  useAppointment,
  useDoctors,
  useDoctor,
  useServices,
  useService,
  usePrescriptions,
  usePrescription,
  useLabs,
  useLab,
  useVitals,
  useNotifications,
  useEmergency,
  useLocations,
  useBilling,
} = queryHooks;

export const queryHooks = {
  useAuth: (options?: UseQueryOptions<UserProfile>) =>
    useQuery({
      queryKey: QUERY_KEYS.auth,
      queryFn: () => apiClient.get<UserProfile>(API_ENDPOINTS.auth.me),
      staleTime: 5 * 60 * 1000,
      retry: false,
      ...options,
    }),

  useAppointments: (filters?: SearchFilters, options?: UseQueryOptions<PaginatedResponse<Appointment>>) =>
    useQuery({
      queryKey: [...QUERY_KEYS.appointments, filters],
      queryFn: () => apiClient.get<PaginatedResponse<Appointment>>(API_ENDPOINTS.appointments.list, filters),
      staleTime: 2 * 60 * 1000,
      ...options,
    }),

  useAppointment: (id: string, options?: UseQueryOptions<Appointment>) =>
    useQuery({
      queryKey: QUERY_KEYS.appointment(id),
      queryFn: () => apiClient.get<Appointment>(API_ENDPOINTS.appointments.get(id)),
      enabled: !!id,
      staleTime: 2 * 60 * 1000,
      ...options,
    }),

  useDoctors: (filters?: SearchFilters, options?: UseQueryOptions<PaginatedResponse<Doctor>>) =>
    useQuery({
      queryKey: [...QUERY_KEYS.doctors, filters],
      queryFn: () => apiClient.get<PaginatedResponse<Doctor>>(API_ENDPOINTS.doctors.list, filters),
      staleTime: 10 * 60 * 1000,
      ...options,
    }),

  useDoctor: (id: string, options?: UseQueryOptions<Doctor>) =>
    useQuery({
      queryKey: QUERY_KEYS.doctor(id),
      queryFn: () => apiClient.get<Doctor>(API_ENDPOINTS.doctors.get(id)),
      enabled: !!id,
      staleTime: 10 * 60 * 1000,
      ...options,
    }),

  useServices: (filters?: SearchFilters, options?: UseQueryOptions<PaginatedResponse<HealthcareService>>) =>
    useQuery({
      queryKey: [...QUERY_KEYS.services, filters],
      queryFn: () => apiClient.get<PaginatedResponse<HealthcareService>>(API_ENDPOINTS.services.list, filters),
      staleTime: 15 * 60 * 1000,
      ...options,
    }),

  useService: (slug: string, options?: UseQueryOptions<HealthcareService>) =>
    useQuery({
      queryKey: QUERY_KEYS.service(slug),
      queryFn: () => apiClient.get<HealthcareService>(API_ENDPOINTS.services.get(slug)),
      enabled: !!slug,
      staleTime: 15 * 60 * 1000,
      ...options,
    }),

  usePrescriptions: (filters?: SearchFilters, options?: UseQueryOptions<PaginatedResponse<Prescription>>) =>
    useQuery({
      queryKey: [...QUERY_KEYS.prescriptions, filters],
      queryFn: () => apiClient.get<PaginatedResponse<Prescription>>(API_ENDPOINTS.prescriptions.list, filters),
      staleTime: 5 * 60 * 1000,
      ...options,
    }),

  useLabs: (filters?: SearchFilters, options?: UseQueryOptions<PaginatedResponse<LabRecord>>) =>
    useQuery({
      queryKey: [...QUERY_KEYS.labs, filters],
      queryFn: () => apiClient.get<PaginatedResponse<LabRecord>>(API_ENDPOINTS.labs.list, filters),
      staleTime: 5 * 60 * 1000,
      ...options,
    }),

  useVitals: (filters?: SearchFilters, options?: UseQueryOptions<PaginatedResponse<VitalPoint>>) =>
    useQuery({
      queryKey: [...QUERY_KEYS.vitals, filters],
      queryFn: () => apiClient.get<PaginatedResponse<VitalPoint>>(API_ENDPOINTS.vitals.list, filters),
      staleTime: 2 * 60 * 1000,
      ...options,
    }),

  useNotifications: (filters?: SearchFilters, options?: UseQueryOptions<PaginatedResponse<AppNotification>>) =>
    useQuery({
      queryKey: [...QUERY_KEYS.notifications, filters],
      queryFn: () => apiClient.get<PaginatedResponse<AppNotification>>(API_ENDPOINTS.notifications.list, filters),
      staleTime: 1 * 60 * 1000,
      refetchInterval: 30 * 1000,
      ...options,
    }),

  useEmergency: (options?: UseQueryOptions<EmergencyDispatch | null>) =>
    useQuery({
      queryKey: QUERY_KEYS.emergency,
      queryFn: () => apiClient.get<EmergencyDispatch | null>(API_ENDPOINTS.emergency.active),
      refetchInterval: 10 * 1000,
      ...options,
    }),

  useLocations: (options?: UseQueryOptions<ClinicLocation[]>) =>
    useQuery({
      queryKey: QUERY_KEYS.locations,
      queryFn: () => apiClient.get<ClinicLocation[]>(API_ENDPOINTS.locations.list),
      staleTime: 30 * 60 * 1000,
      ...options,
    }),

  useBilling: (options?: UseQueryOptions<BillingSummary>) =>
    useQuery({
      queryKey: QUERY_KEYS.billing,
      queryFn: () => apiClient.get<BillingSummary>(API_ENDPOINTS.billing.summary),
      staleTime: 5 * 60 * 1000,
      ...options,
    }),

  useLogin: (options?: UseMutationOptions<{ user: UserProfile; accessToken: string; refreshToken: string }, ApiError, { email: string; password: string; rememberMe?: boolean }>) =>
    useMutation({
      mutationKey: MUTATION_KEYS.login,
      mutationFn: (credentials) => apiClient.post(API_ENDPOINTS.auth.login, credentials, { skipAuth: true }),
      ...options,
    }),

  useRegister: (options?: UseMutationOptions<{ user: UserProfile; accessToken: string; refreshToken: string }, ApiError, { fullName: string; email: string; phone: string; password: string }>) =>
    useMutation({
      mutationKey: MUTATION_KEYS.register,
      mutationFn: (data) => apiClient.post(API_ENDPOINTS.auth.register, data, { skipAuth: true }),
      ...options,
    }),

  useLogout: (options?: UseMutationOptions<void, ApiError, void>) =>
    useMutation({
      mutationKey: MUTATION_KEYS.logout,
      mutationFn: async () => { await apiClient.post(API_ENDPOINTS.auth.logout); },
      ...options,
    }),

  useForgotPassword: (options?: UseMutationOptions<void, ApiError, string>) =>
    useMutation({
      mutationKey: MUTATION_KEYS.forgotPassword,
      mutationFn: (email) => apiClient.post(API_ENDPOINTS.auth.forgotPassword, { email }, { skipAuth: true }),
      ...options,
    }),

  useResetPassword: (options?: UseMutationOptions<void, ApiError, { token: string; newPassword: string }>) =>
    useMutation({
      mutationKey: MUTATION_KEYS.resetPassword,
      mutationFn: ({ token, newPassword }) => apiClient.post(API_ENDPOINTS.auth.resetPassword, { token, newPassword }, { skipAuth: true }),
      ...options,
    }),

  useUpdateProfile: (options?: UseMutationOptions<UserProfile, ApiError, Partial<UserProfile>>) =>
    useMutation({
      mutationKey: MUTATION_KEYS.updateProfile,
      mutationFn: (updates) => apiClient.patch(API_ENDPOINTS.auth.updateProfile, updates),
      onSuccess: () => {
        const queryClient = useQueryClient();
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.auth });
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.user });
      },
      ...options,
    }),

  useBookAppointment: (options?: UseMutationOptions<Appointment, ApiError, Omit<Appointment, 'id' | 'reference' | 'createdAt' | 'updatedAt' | 'status' | 'remindersSent'>>) =>
    useMutation({
      mutationKey: MUTATION_KEYS.bookAppointment,
      mutationFn: (data) => apiClient.post(API_ENDPOINTS.appointments.create, data),
      onSuccess: () => {
        const queryClient = useQueryClient();
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.appointments });
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.notifications });
      },
      ...options,
    }),

  useCancelAppointment: (options?: UseMutationOptions<void, ApiError, { id: string; reason?: string }>) =>
    useMutation({
      mutationKey: MUTATION_KEYS.cancelAppointment,
      mutationFn: ({ id, reason }) => apiClient.post(API_ENDPOINTS.appointments.cancel(id), { reason }),
      onSuccess: () => {
        const queryClient = useQueryClient();
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.appointments });
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.notifications });
      },
      ...options,
    }),

  useRescheduleAppointment: (options?: UseMutationOptions<Appointment, ApiError, { id: string; scheduledAt: string; durationMinutes?: number }>) =>
    useMutation({
      mutationKey: MUTATION_KEYS.rescheduleAppointment,
      mutationFn: ({ id, scheduledAt, durationMinutes }) => apiClient.post(API_ENDPOINTS.appointments.reschedule(id), { scheduledAt, durationMinutes }),
      onSuccess: () => {
        const queryClient = useQueryClient();
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.appointments });
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.notifications });
      },
      ...options,
    }),

  useCheckInAppointment: (options?: UseMutationOptions<void, ApiError, string>) =>
    useMutation({
      mutationKey: MUTATION_KEYS.checkInAppointment,
      mutationFn: (id) => apiClient.post(API_ENDPOINTS.appointments.checkIn(id)),
      onSuccess: () => {
        const queryClient = useQueryClient();
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.appointments });
      },
      ...options,
    }),

  useRequestRefill: (options?: UseMutationOptions<RefillRequest, ApiError, { id: string; pharmacyId?: string; notes?: string }>) =>
    useMutation({
      mutationKey: MUTATION_KEYS.requestRefill,
      mutationFn: ({ id, pharmacyId, notes }) => apiClient.post(API_ENDPOINTS.prescriptions.refill(id), { pharmacyId, notes }),
      onSuccess: () => {
        const queryClient = useQueryClient();
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.prescriptions });
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.notifications });
      },
      ...options,
    }),

  useMarkNotificationRead: (options?: UseMutationOptions<void, ApiError, string>) =>
    useMutation({
      mutationKey: MUTATION_KEYS.markNotificationRead,
      mutationFn: (id) => apiClient.post(API_ENDPOINTS.notifications.markRead(id)),
      onSuccess: () => {
        const queryClient = useQueryClient();
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.notifications });
      },
      ...options,
    }),

  useDispatchEmergency: (options?: UseMutationOptions<EmergencyDispatch, ApiError, { severity: EmergencyDispatch['severity']; symptoms: string[]; patientName: string; phone: string; address: string }>) =>
    useMutation({
      mutationKey: MUTATION_KEYS.dispatchEmergency,
      mutationFn: (data) => apiClient.post(API_ENDPOINTS.emergency.dispatch, data),
      onSuccess: () => {
        const queryClient = useQueryClient();
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.emergency });
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.notifications });
      },
      ...options,
    }),

  useSubmitContact: (options?: UseMutationOptions<ContactSubmission, ApiError, Omit<ContactSubmission, 'id' | 'ticketId' | 'createdAt' | 'updatedAt' | 'status' | 'responses' | 'attachments'>>) =>
    useMutation({
      mutationKey: MUTATION_KEYS.submitContact,
      mutationFn: (data) => apiClient.post(API_ENDPOINTS.contact.submit, data),
      onSuccess: () => {
        const queryClient = useQueryClient();
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.notifications });
      },
      ...options,
    }),

  useVerifyInsurance: (options?: UseMutationOptions<InsuranceVerification, ApiError, { provider: string; memberId: string; groupId?: string; serviceSlug?: string }>) =>
    useMutation({
      mutationKey: MUTATION_KEYS.verifyInsurance,
      mutationFn: (data) => apiClient.post(API_ENDPOINTS.insurance.verify, data),
      ...options,
    }),

  useMakePayment: (options?: UseMutationOptions<{ transactionId: string; status: string }, ApiError, { amount: number; methodId: string; paymentPlanId?: string; invoiceId?: string }>) =>
    useMutation({
      mutationKey: MUTATION_KEYS.makePayment,
      mutationFn: (data) => apiClient.post(API_ENDPOINTS.billing.pay, data),
      onSuccess: () => {
        const queryClient = useQueryClient();
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.billing });
      },
      ...options,
    }),
};