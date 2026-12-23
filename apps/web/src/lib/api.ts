export type FieldErrors = Readonly<Record<string, readonly string[]>>;

export interface ApiErrorOptions {
  readonly status: number;
  readonly code: string;
  readonly message: string;
  readonly requestId?: string;
  readonly fieldErrors?: FieldErrors;
  readonly cause?: unknown;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | undefined;
  readonly fieldErrors: FieldErrors | undefined;

  constructor(options: ApiErrorOptions) {
    super(options.message, options.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'ApiError';
    this.status = options.status;
    this.code = options.code;
    this.requestId = options.requestId;
    this.fieldErrors = options.fieldErrors;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'signal'> {
  readonly timeoutMs?: number;
  readonly idempotencyKey?: string;
  readonly signal?: AbortSignal;
}

export interface HealthResponse {
  readonly status: string;
  readonly service?: string;
  readonly uptimeSeconds?: number;
  readonly timestamp?: string;
}

export interface ReadyResponse {
  readonly status: string;
  readonly database?: string;
  readonly timestamp?: string;
  readonly checks?: Readonly<Record<string, string>>;
}

export interface MetaResponse {
  readonly service?: string;
  readonly version?: string;
  readonly phase?: string;
  readonly timezone?: string;
  readonly hospitalName?: string;
  readonly hospitalCode?: string;
  readonly emergencyHotline?: string;
}

export interface TimedResponse<T> {
  readonly data: T;
  readonly latencyMs: number;
}

const DEFAULT_API_BASE_URL = 'http://localhost:4000/api/v1';
const DEFAULT_TIMEOUT_MS = 10_000;

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  return trimTrailingSlash(configured && configured.length > 0 ? configured : DEFAULT_API_BASE_URL);
}

export function getApiOrigin(): string {
  const baseUrl = getApiBaseUrl();
  if (baseUrl.startsWith('http://') || baseUrl.startsWith('https://')) {
    try {
      return new URL(baseUrl).origin;
    } catch {
      return baseUrl;
    }
  }
  const stripped = baseUrl.replace(/\/api(?:\/v\d+)?$/, '');
  return trimTrailingSlash(stripped);
}

function resolveRequestUrl(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  const base = getApiBaseUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseFieldErrors(raw: unknown): FieldErrors | undefined {
  if (!isRecord(raw)) {
    return undefined;
  }
  const parsed: Record<string, readonly string[]> = {};
  let hasEntry = false;

  for (const [field, value] of Object.entries(raw)) {
    if (Array.isArray(value)) {
      const messages = value.filter((item): item is string => typeof item === 'string' && item.length > 0);
      if (messages.length > 0) {
        parsed[field] = messages;
        hasEntry = true;
      }
    } else if (typeof value === 'string' && value.length > 0) {
      parsed[field] = [value];
      hasEntry = true;
    }
  }

  return hasEntry ? parsed : undefined;
}

function extractRequestId(body: unknown, response: Response): string | undefined {
  if (isRecord(body)) {
    if (typeof body.requestId === 'string' && body.requestId.length > 0) {
      return body.requestId;
    }
    if (isRecord(body.error) && typeof body.error.requestId === 'string' && body.error.requestId.length > 0) {
      return body.error.requestId;
    }
  }
  const headerId = response.headers.get('x-request-id');
  return headerId && headerId.length > 0 ? headerId : undefined;
}

function parseErrorResponse(response: Response, payload: unknown): ApiError {
  const requestId = extractRequestId(payload, response);
  let code = `HTTP_${response.status}`;
  let message = response.statusText || `Request failed with status ${response.status}`;
  let fieldErrors: FieldErrors | undefined;

  if (isRecord(payload)) {
    const source = isRecord(payload.error) ? payload.error : payload;

    if (typeof source.code === 'string' && source.code.length > 0) {
      code = source.code;
    }
    if (typeof source.message === 'string' && source.message.length > 0) {
      message = source.message;
    } else if (typeof payload.message === 'string' && payload.message.length > 0) {
      message = payload.message;
    }
    fieldErrors = parseFieldErrors(source.fieldErrors ?? payload.fieldErrors);
  }

  return new ApiError({
    status: response.status,
    code,
    message,
    requestId,
    fieldErrors,
  });
}

async function safeParseJson(response: Response): Promise<unknown> {
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    return undefined;
  }
  try {
    return (await response.json()) as unknown;
  } catch {
    return undefined;
  }
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, idempotencyKey, signal: callerSignal, headers: rawHeaders, ...rest } = options;

  const headers = new Headers(rawHeaders);
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  if (idempotencyKey && idempotencyKey.trim().length > 0) {
    headers.set('Idempotency-Key', idempotencyKey.trim());
  }
  if (rest.body !== undefined && !(rest.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const controller = new AbortController();
  let timedOut = false;

  const onCallerAbort = (): void => {
    controller.abort(callerSignal?.reason);
  };

  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort(callerSignal.reason);
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }

  const timeoutHandle = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let response: Response;
  try {
    response = await fetch(resolveRequestUrl(path), {
      ...rest,
      headers,
      credentials: 'include',
      signal: controller.signal,
    });
  } catch (error: unknown) {
    if (timedOut) {
      throw new ApiError({
        status: 0,
        code: 'TIMEOUT',
        message: `Request timed out after ${timeoutMs}ms.`,
        cause: error,
      });
    }
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError({
        status: 0,
        code: 'ABORTED',
        message: 'Request was cancelled.',
        cause: error,
      });
    }
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Unable to reach the VitalCare API server.',
      cause: error,
    });
  } finally {
    globalThis.clearTimeout(timeoutHandle);
    callerSignal?.removeEventListener('abort', onCallerAbort);
  }

  if (!response.ok) {
    const errorPayload = await safeParseJson(response);
    throw parseErrorResponse(response, errorPayload);
  }

  if (response.status === 204 || response.status === 205) {
    return undefined as T;
  }

  const contentLength = response.headers.get('content-length');
  if (contentLength === '0') {
    return undefined as T;
  }

  const text = await response.text();
  if (text.trim().length === 0) {
    return undefined as T;
  }

  try {
    return JSON.parse(text) as T;
  } catch (error: unknown) {
    throw new ApiError({
      status: response.status,
      code: 'INVALID_JSON',
      message: 'Server returned an invalid JSON response.',
      requestId: response.headers.get('x-request-id') ?? undefined,
      cause: error,
    });
  }
}

export async function fetchHealth(signal?: AbortSignal): Promise<TimedResponse<HealthResponse>> {
  const startedAt = performance.now();
  const data = await apiRequest<HealthResponse>(`${getApiOrigin()}/health`, {
    method: 'GET',
    timeoutMs: 5_000,
    signal,
  });
  return {
    data,
    latencyMs: Math.max(0, Math.round(performance.now() - startedAt)),
  };
}

export async function fetchReady(signal?: AbortSignal): Promise<TimedResponse<ReadyResponse>> {
  const startedAt = performance.now();
  const data = await apiRequest<ReadyResponse>(`${getApiOrigin()}/ready`, {
    method: 'GET',
    timeoutMs: 5_000,
    signal,
  });
  return {
    data,
    latencyMs: Math.max(0, Math.round(performance.now() - startedAt)),
  };
}

export async function fetchMeta(signal?: AbortSignal): Promise<MetaResponse> {
  return apiRequest<MetaResponse>('/meta', {
    method: 'GET',
    timeoutMs: 5_000,
    signal,
  });
}
