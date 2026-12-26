import type {
  AppointmentDto,
  AuditLogDto,
  BumpPriority,
  CashDrawerReportDto,
  CreateAddendum,
  CreateAppointment,
  CreateDepartment,
  CreateInvoice,
  CreatePatientInput,
  CreatePaymentLeg,
  CreateRefund,
  CreateStaffInput,
  DepartmentDto,
  EncounterDto,
  FavoriteMedicine,
  HospitalSettingsDto,
  InvoiceDto,
  NoteTemplate,
  PatientDto,
  QueueStatus,
  RecordVitals,
  Role,
  SaveEncounterDraft,
  StaffDto,
  TokenBoardDto,
  UpdateHospitalSettings,
  UpdatePatient,
  VitalsDto,
} from '@vitalcare/shared';

export interface ApiErrorPayload {
  code?: string;
  message?: string;
  requestId?: string;
  fieldErrors?: Record<string, string[]>;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | undefined;
  readonly fieldErrors: Record<string, string[]> | undefined;

  constructor(
    status: number,
    code: string,
    message: string,
    requestId?: string,
    fieldErrors?: Record<string, string[]>
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.fieldErrors = fieldErrors;
  }
}

export interface HealthResponse {
  status: string;
  service: string;
  uptimeSec: number;
  memoryMb: number;
  timestamp: string;
}

export interface ReadyResponse {
  status: string;
  database: string;
  latencyMs?: number;
  timestamp?: string;
}

export interface MetaResponse {
  name: string;
  timezone: string;
  erHotline: string;
  apiVersion: string;
}

export interface AuthUser {
  id: string;
  email: string;
  phone: string | null;
  fullName: string;
  role: Role;
  nmcRegNumber: string | null;
  qualification: string | null;
  maxDiscountInr: number;
  mfaEnabled: boolean;
  isActive: boolean;
}

export interface AuthSessionResponse {
  user: AuthUser;
  csrfToken: string | null;
  idleTimeoutMinutes: number;
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  timeoutMs?: number;
  idempotencyKey?: string;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:4000/api/v1';
export const API_BASE_URL = RAW_API_BASE.replace(/\/+$/, '');
const API_ORIGIN = API_BASE_URL.replace(/\/api\/v\d+$/, '');

let currentCsrfToken: string | null = null;
let onUnauthorizedHandler: (() => void) | null = null;

export function setCsrfToken(token: string | null): void {
  currentCsrfToken = token;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorizedHandler = handler;
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${name}=`)) {
      return decodeURIComponent(trimmed.slice(name.length + 1));
    }
  }
  return null;
}

function resolveUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { body, timeoutMs = DEFAULT_TIMEOUT_MS, idempotencyKey, headers, signal, ...rest } = options;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), timeoutMs);

  const onExternalAbort = () => controller.abort(signal?.reason);
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason);
    else signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const method = (rest.method ?? 'GET').toUpperCase();
  const requestHeaders = new Headers(headers);
  if (body !== undefined && !requestHeaders.has('Content-Type')) {
    requestHeaders.set('Content-Type', 'application/json');
  }
  if (!requestHeaders.has('Accept')) {
    requestHeaders.set('Accept', 'application/json');
  }
  if (idempotencyKey) {
    requestHeaders.set('Idempotency-Key', idempotencyKey);
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = currentCsrfToken ?? readCookie('vc_csrf');
    if (csrf && !requestHeaders.has('X-CSRF-Token')) {
      requestHeaders.set('X-CSRF-Token', csrf);
    }
  }

  try {
    const response = await fetch(resolveUrl(path), {
      ...rest,
      method,
      headers: requestHeaders,
      credentials: 'include',
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const headerRequestId = response.headers.get('X-Request-Id') ?? undefined;

    if (!response.ok) {
      let payload: ApiErrorPayload | null = null;
      try {
        const raw = (await response.json()) as ApiErrorPayload & { error?: ApiErrorPayload };
        payload = raw.error && typeof raw.error === 'object' ? raw.error : raw;
      } catch {
        payload = null;
      }
      if (
        response.status === 401 &&
        !path.includes('/auth/login') &&
        !path.includes('/auth/change-password') &&
        onUnauthorizedHandler
      ) {
        onUnauthorizedHandler();
      }
      throw new ApiError(
        response.status,
        payload?.code ?? `HTTP_${response.status}`,
        payload?.message ?? response.statusText ?? 'Request failed',
        payload?.requestId ?? headerRequestId,
        payload?.fieldErrors
      );
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const contentLength = response.headers.get('Content-Length');
    if (contentLength === '0') {
      return undefined as T;
    }

    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && (error.name === 'AbortError' || error.name === 'TimeoutError')) {
      throw new ApiError(0, 'TIMEOUT', `Request timed out after ${timeoutMs}ms`);
    }
    if (error instanceof TypeError) {
      throw new ApiError(0, 'NETWORK_ERROR', 'Unable to reach the hospital API server');
    }
    throw new ApiError(0, 'UNKNOWN_ERROR', 'An unexpected network error occurred');
  } finally {
    clearTimeout(timeoutId);
    if (signal) signal.removeEventListener('abort', onExternalAbort);
  }
}

export function fetchHealth(timeoutMs = 5000): Promise<HealthResponse> {
  return apiRequest<HealthResponse>(`${API_ORIGIN}/health`, { timeoutMs });
}

export function fetchReady(timeoutMs = 5000): Promise<ReadyResponse> {
  return apiRequest<ReadyResponse>(`${API_ORIGIN}/ready`, { timeoutMs });
}

export function fetchMeta(timeoutMs = 5000): Promise<MetaResponse> {
  return apiRequest<MetaResponse>('/meta', { timeoutMs });
}

export function fetchTokenBoard(timeoutMs = 5000): Promise<TokenBoardDto> {
  return apiRequest<TokenBoardDto>('/board', { timeoutMs });
}

export function createIdempotencyKey(prefix = 'op'): string {
  const rand = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`;
}

export const opdApi = {
  auth: {
    login: (input: { email: string; password: string; totpCode?: string }) =>
      apiRequest<AuthSessionResponse>('/auth/login', { method: 'POST', body: input }),
    logout: () => apiRequest<void>('/auth/logout', { method: 'POST' }),
    me: () => apiRequest<AuthSessionResponse>('/auth/me'),
    setupMfa: () => apiRequest<{ secret: string; otpauthUri: string }>('/auth/mfa/setup', { method: 'POST' }),
    enableMfa: (code: string) => apiRequest<{ mfaEnabled: boolean }>('/auth/mfa/enable', { method: 'POST', body: { code } }),
    changePassword: (currentPassword: string, newPassword: string) =>
      apiRequest<{ ok: boolean }>('/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } }),
  },
  settings: {
    get: () => apiRequest<HospitalSettingsDto>('/settings'),
    update: (body: UpdateHospitalSettings) => apiRequest<HospitalSettingsDto>('/settings', { method: 'PATCH', body }),
  },
  departments: {
    list: () => apiRequest<DepartmentDto[]>('/departments'),
    create: (body: CreateDepartment) => apiRequest<DepartmentDto>('/departments', { method: 'POST', body }),
  },
  staff: {
    list: () => apiRequest<StaffDto[]>('/staff'),
    doctors: () => apiRequest<StaffDto[]>('/doctors'),
    create: (body: CreateStaffInput) => apiRequest<StaffDto>('/staff', { method: 'POST', body }),
    deactivate: (id: string) => apiRequest<StaffDto>(`/staff/${id}/deactivate`, { method: 'POST' }),
    resetPassword: (id: string) => apiRequest<{ temporaryPassword: string }>(`/staff/${id}/reset-password`, { method: 'POST' }),
    updateDoctorPrefs: (body: { favoriteMedicines: FavoriteMedicine[]; noteTemplates: NoteTemplate[] }) =>
      apiRequest<StaffDto>('/doctors/me/preferences', { method: 'PUT', body }),
  },
  patients: {
    search: (q: string) => apiRequest<PatientDto[]>(`/patients?q=${encodeURIComponent(q)}`),
    duplicates: (phone: string, fullName: string) =>
      apiRequest<PatientDto[]>(`/patients/duplicates?phone=${encodeURIComponent(phone)}&fullName=${encodeURIComponent(fullName)}`),
    detail: (id: string) =>
      apiRequest<{
        patient: PatientDto;
        appointments: AppointmentDto[];
        vitals: VitalsDto[];
        encounters: EncounterDto[];
        invoices: InvoiceDto[];
      }>(`/patients/${id}`),
    create: (body: CreatePatientInput) =>
      apiRequest<{ patient: PatientDto; potentialDuplicates: PatientDto[] }>('/patients', { method: 'POST', body }),
    update: (id: string, body: UpdatePatient) =>
      apiRequest<PatientDto>(`/patients/${id}`, { method: 'PATCH', body }),
  },
  appointments: {
    list: (params: { date?: string; doctorId?: string; status?: QueueStatus } = {}, opts?: { background?: boolean }) => {
      const qs = new URLSearchParams();
      if (params.date) qs.set('date', params.date);
      if (params.doctorId) qs.set('doctorId', params.doctorId);
      if (params.status) qs.set('status', params.status);
      const q = qs.toString();
      return apiRequest<AppointmentDto[]>(`/appointments${q ? `?${q}` : ''}`, {
        ...(opts?.background ? { headers: { 'X-Background-Poll': '1' } } : {}),
      });
    },
    detail: (id: string) =>
      apiRequest<{ appointment: AppointmentDto; vitals: VitalsDto[]; encounter: EncounterDto | null }>(`/appointments/${id}`),
    create: (body: CreateAppointment, idempotencyKey: string) =>
      apiRequest<AppointmentDto>('/appointments', { method: 'POST', body, idempotencyKey }),
    updateStatus: (id: string, status: QueueStatus, reason?: string) =>
      apiRequest<AppointmentDto>(`/appointments/${id}/status`, { method: 'PATCH', body: { status, ...(reason ? { reason } : {}) } }),
    bumpPriority: (id: string, body: BumpPriority) =>
      apiRequest<AppointmentDto>(`/appointments/${id}/priority`, { method: 'POST', body }),
  },
  vitals: {
    record: (body: RecordVitals) => apiRequest<VitalsDto>('/vitals', { method: 'POST', body }),
  },
  encounters: {
    saveDraft: (appointmentId: string, body: SaveEncounterDraft) =>
      apiRequest<EncounterDto>(`/appointments/${appointmentId}/encounter`, { method: 'PUT', body }),
    sign: (encounterId: string) =>
      apiRequest<EncounterDto>(`/encounters/${encounterId}/sign`, { method: 'POST' }),
    addAddendum: (encounterId: string, body: CreateAddendum) =>
      apiRequest<EncounterDto>(`/encounters/${encounterId}/addenda`, { method: 'POST', body }),
    detail: (encounterId: string) =>
      apiRequest<{ encounter: EncounterDto; patient: PatientDto; hospital: HospitalSettingsDto }>(`/encounters/${encounterId}`),
  },
  invoices: {
    list: (params: { date?: string; status?: string; patientId?: string } = {}) => {
      const qs = new URLSearchParams();
      if (params.date) qs.set('date', params.date);
      if (params.status) qs.set('status', params.status);
      if (params.patientId) qs.set('patientId', params.patientId);
      const q = qs.toString();
      return apiRequest<InvoiceDto[]>(`/invoices${q ? `?${q}` : ''}`);
    },
    create: (body: CreateInvoice, idempotencyKey: string) =>
      apiRequest<InvoiceDto>('/invoices', { method: 'POST', body, idempotencyKey }),
    addPayment: (id: string, body: CreatePaymentLeg) =>
      apiRequest<InvoiceDto>(`/invoices/${id}/payments`, { method: 'POST', body }),
    void: (id: string, reason: string) =>
      apiRequest<InvoiceDto>(`/invoices/${id}/void`, { method: 'POST', body: { reason } }),
    refund: (id: string, body: CreateRefund) =>
      apiRequest<InvoiceDto>(`/invoices/${id}/refund`, { method: 'POST', body }),
    reprint: (id: string) =>
      apiRequest<InvoiceDto>(`/invoices/${id}/reprint`, { method: 'POST' }),
    cashDrawer: (date: string) =>
      apiRequest<CashDrawerReportDto>(`/reports/cash-drawer?date=${encodeURIComponent(date)}`),
  },
  auditLogs: {
    list: (params: { entityType?: string; action?: string; limit?: number } = {}) => {
      const qs = new URLSearchParams();
      if (params.entityType) qs.set('entityType', params.entityType);
      if (params.action) qs.set('action', params.action);
      if (params.limit) qs.set('limit', String(params.limit));
      const q = qs.toString();
      return apiRequest<AuditLogDto[]>(`/audit-logs${q ? `?${q}` : ''}`);
    },
  },
};
