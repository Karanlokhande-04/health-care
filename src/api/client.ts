import {
  APP_CONFIG,
  API_ENDPOINTS,
  HTTP_STATUS,
  ERROR_CODES,
  STORAGE_KEYS,
} from '@/config';
import type {
  ApiResponse,
  ApiError as ApiErrorType,
  SearchFilters,
} from '@/types/healthcare';

class ApiErrorClass extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;
  public readonly requestId: string;
  public readonly timestamp: string;

  constructor(error: ApiErrorType) {
    super(error.message);
    this.name = 'ApiError';
    this.code = error.code;
    this.statusCode = error.statusCode;
    this.details = error.details;
    this.requestId = error.requestId;
    this.timestamp = error.timestamp;
  }
}

class NetworkError extends Error {
  public readonly originalError: Error;

  constructor(message: string, originalError: Error) {
    super(message);
    this.name = 'NetworkError';
    this.originalError = originalError;
  }
}

interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined> | SearchFilters;
  skipAuth?: boolean;
  retries?: number;
  timeout?: number;
}

interface QueuedRequest {
  id: string;
  url: string;
  options: RequestOptions;
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timestamp: number;
}

class ApiClient {
  private baseUrl: string;
  private defaultHeaders: HeadersInit;
  private authToken: string | null = null;
  private refreshToken: string | null = null;
  private isRefreshing = false;
  private refreshPromise: Promise<string> | null = null;
  private offlineQueue: QueuedRequest[] = [];
  private isOnline = true;
  private abortControllers = new Map<string, AbortController>();

  constructor() {
    this.baseUrl = APP_CONFIG.apiBaseUrl;
    this.defaultHeaders = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-Client-Version': APP_CONFIG.version,
    };
    this.loadTokens();
    this.setupOnlineListener();
    this.processOfflineQueue();
  }

  private loadTokens(): void {
    try {
      this.authToken = localStorage.getItem(STORAGE_KEYS.authToken);
      this.refreshToken = localStorage.getItem(STORAGE_KEYS.refreshToken);
    } catch {
      // Ignore storage errors
    }
  }

  private saveTokens(): void {
    try {
      if (this.authToken) {
        localStorage.setItem(STORAGE_KEYS.authToken, this.authToken);
      } else {
        localStorage.removeItem(STORAGE_KEYS.authToken);
      }
      if (this.refreshToken) {
        localStorage.setItem(STORAGE_KEYS.refreshToken, this.refreshToken);
      } else {
        localStorage.removeItem(STORAGE_KEYS.refreshToken);
      }
    } catch {
      // Ignore storage errors
    }
  }

  private setupOnlineListener(): void {
    window.addEventListener('online', () => {
      this.isOnline = true;
      this.processOfflineQueue();
    });
    window.addEventListener('offline', () => {
      this.isOnline = false;
    });
    this.isOnline = navigator.onLine;
  }

  private async processOfflineQueue(): Promise<void> {
    if (!this.isOnline || this.offlineQueue.length === 0) return;

    const queue = [...this.offlineQueue];
    this.offlineQueue = [];

    for (const request of queue) {
      try {
        const response = await this.request(request.url, request.options);
        request.resolve(response);
      } catch (error) {
        request.reject(error as Error);
      }
    }
  }

  setAuthToken(token: string | null): void {
    this.authToken = token;
    this.saveTokens();
  }

  setRefreshToken(token: string | null): void {
    this.refreshToken = token;
    this.saveTokens();
  }

  getAuthToken(): string | null {
    return this.authToken;
  }

  isAuthenticated(): boolean {
    return !!this.authToken;
  }

  private buildUrl(endpoint: string, params?: Record<string, string | number | boolean | undefined> | SearchFilters): string {
    const url = new URL(endpoint, this.baseUrl);
    if (params) {
      Object.entries(params as Record<string, string | number | boolean | undefined>).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          url.searchParams.append(key, String(value));
        }
      });
    }
    return url.toString();
  }

  private getHeaders(skipAuth = false): HeadersInit {
    const headers: HeadersInit = { ...this.defaultHeaders };
    if (!skipAuth && this.authToken) {
      (headers as Record<string, string>)['Authorization'] = `Bearer ${this.authToken}`;
    }
    return headers;
  }

  private generateRequestId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private async handleResponse<T>(response: Response): Promise<ApiResponse<T>> {
    const requestId = response.headers.get('X-Request-ID') || this.generateRequestId();

    if (!response.ok) {
      let errorData: ApiErrorType;
      try {
        errorData = await response.json();
      } catch {
        errorData = {
          code: ERROR_CODES.UNKNOWN_ERROR,
          message: response.statusText || 'An error occurred',
          statusCode: response.status,
          timestamp: new Date().toISOString(),
          requestId,
        };
      }

      if (response.status === HTTP_STATUS.UNAUTHORIZED && !response.url.includes('/auth/refresh')) {
        await this.handleTokenRefresh();
      }

      throw new ApiErrorClass(errorData);
    }

    if (response.status === HTTP_STATUS.NO_CONTENT) {
      return { data: null, error: null, meta: undefined };
    }

    try {
      const data = await response.json();
      return {
        data: data.data ?? data,
        error: null,
        meta: data.meta,
      };
    } catch {
      return { data: null, error: null, meta: undefined };
    }
  }

  private async handleTokenRefresh(): Promise<void> {
    if (this.isRefreshing) {
      await this.refreshPromise;
      return;
    }

    if (!this.refreshToken) {
      this.clearAuth();
      window.location.href = '/login';
      return;
    }

    this.isRefreshing = true;
    this.refreshPromise = this.performTokenRefresh();

    try {
      await this.refreshPromise;
    } finally {
      this.isRefreshing = false;
      this.refreshPromise = null;
    }
  }

  private async performTokenRefresh(): Promise<string> {
    const response = await fetch(this.buildUrl(API_ENDPOINTS.auth.refresh), {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({ refreshToken: this.refreshToken }),
    });

    if (!response.ok) {
      this.clearAuth();
      window.location.href = '/login';
      throw new ApiErrorClass({
        code: ERROR_CODES.TOKEN_EXPIRED,
        message: 'Session expired. Please log in again.',
        statusCode: HTTP_STATUS.UNAUTHORIZED,
        timestamp: new Date().toISOString(),
        requestId: this.generateRequestId(),
      });
    }

    const data = await response.json();
    this.setAuthToken(data.accessToken);
    if (data.refreshToken) {
      this.setRefreshToken(data.refreshToken);
    }

    return data.accessToken;
  }

  private clearAuth(): void {
    this.authToken = null;
    this.refreshToken = null;
    this.saveTokens();
  }

  private createAbortController(requestId: string): AbortController {
    const controller = new AbortController();
    this.abortControllers.set(requestId, controller);
    return controller;
  }

  private removeAbortController(requestId: string): void {
    this.abortControllers.delete(requestId);
  }

  abortRequest(requestId: string): void {
    const controller = this.abortControllers.get(requestId);
    if (controller) {
      controller.abort();
      this.removeAbortController(requestId);
    }
  }

  abortAllRequests(): void {
    this.abortControllers.forEach((controller) => controller.abort());
    this.abortControllers.clear();
  }

  async request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
    const {
      params,
      skipAuth = false,
      retries = 3,
      timeout = 30000,
      headers,
      ...fetchOptions
    } = options;

    const requestId = this.generateRequestId();
    const controller = this.createAbortController(requestId);
    const url = this.buildUrl(endpoint, params);

    const requestHeaders = {
      ...this.getHeaders(skipAuth),
      ...headers,
      'X-Request-ID': requestId,
    };

    const fetchOptionsWithDefaults: RequestInit = {
      ...fetchOptions,
      headers: requestHeaders,
      signal: controller.signal,
    };

    let lastError: Error;
    let attempt = 0;

    while (attempt <= retries) {
      try {
        const timeoutPromise = new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error('Request timeout')), timeout);
        });

        const response = await Promise.race([
          fetch(url, fetchOptionsWithDefaults),
          timeoutPromise,
        ]);

        this.removeAbortController(requestId);
        const apiResponse = await this.handleResponse<T>(response);
        return apiResponse.data as T;
      } catch (error) {
        this.removeAbortController(requestId);
        lastError = error as Error;

        if (error instanceof ApiErrorClass) {
          if (error.statusCode === HTTP_STATUS.UNAUTHORIZED && attempt < retries) {
            await this.handleTokenRefresh();
            attempt++;
            continue;
          }
          if (error.statusCode >= 500 && error.statusCode < 600 && attempt < retries) {
            await this.delay(Math.min(1000 * Math.pow(2, attempt), 10000));
            attempt++;
            continue;
          }
          throw error;
        }

        if (error instanceof DOMException && error.name === 'AbortError') {
          throw new Error('Request aborted');
        }

        if (!this.isOnline) {
          throw new NetworkError('You are offline. Request queued for when connection returns.', lastError);
        }

        if (attempt < retries) {
          await this.delay(Math.min(1000 * Math.pow(2, attempt), 10000));
          attempt++;
          continue;
        }

        throw new NetworkError('Network request failed', lastError);
      }
    }

    throw lastError!;
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async get<T>(endpoint: string, params?: Record<string, string | number | boolean | undefined> | SearchFilters, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'GET', params });
  }

  async post<T>(endpoint: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async put<T>(endpoint: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async patch<T>(endpoint: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PATCH',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async delete<T>(endpoint: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'DELETE' });
  }

  async upload<T>(endpoint: string, file: File, onProgress?: (progress: number) => void, _options?: RequestOptions): Promise<T> {
    const requestId = this.generateRequestId();
    this.createAbortController(requestId);

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', this.buildUrl(endpoint));
      xhr.setRequestHeader('Authorization', `Bearer ${this.authToken}`);
      xhr.setRequestHeader('X-Request-ID', requestId);

      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress((event.loaded / event.total) * 100);
        }
      });

      xhr.addEventListener('load', async () => {
        this.removeAbortController(requestId);
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const response = JSON.parse(xhr.responseText);
            resolve(response.data ?? response);
          } catch {
            resolve(null as T);
          }
        } else {
          try {
            const error = JSON.parse(xhr.responseText);
            reject(new ApiErrorClass(error));
          } catch {
            reject(new ApiErrorClass({
              code: ERROR_CODES.UNKNOWN_ERROR,
              message: 'Upload failed',
              statusCode: xhr.status,
              timestamp: new Date().toISOString(),
              requestId,
            }));
          }
        }
      });

      xhr.addEventListener('error', () => {
        this.removeAbortController(requestId);
        reject(new NetworkError('Upload failed', new Error('Network error')));
      });

      xhr.addEventListener('abort', () => {
        this.removeAbortController(requestId);
        reject(new Error('Upload aborted'));
      });

      const formData = new FormData();
      formData.append('file', file);
      xhr.send(formData);
    });
  }

  queueRequestWhenOnline<T>(endpoint: string, options: RequestOptions): Promise<T> {
    return new Promise((resolve, reject) => {
      const request: QueuedRequest = {
        id: this.generateRequestId(),
        url: endpoint,
        options,
        resolve: resolve as (value: unknown) => void,
        reject,
        timestamp: Date.now(),
      };

      this.offlineQueue.push(request);
      this.saveOfflineQueue();
    });
  }

  private saveOfflineQueue(): void {
    try {
      const queueData = this.offlineQueue.map((req) => ({
        id: req.id,
        url: req.url,
        options: req.options,
        timestamp: req.timestamp,
      }));
      localStorage.setItem(STORAGE_KEYS.offlineQueue, JSON.stringify(queueData));
    } catch {
      // Ignore storage errors
    }
  }

  getOfflineQueueLength(): number {
    return this.offlineQueue.length;
  }

  clearOfflineQueue(): void {
    this.offlineQueue = [];
    try {
      localStorage.removeItem(STORAGE_KEYS.offlineQueue);
    } catch {
      // Ignore storage errors
    }
  }
}

export const apiClient = new ApiClient();
export { ApiErrorClass as ApiError, NetworkError };