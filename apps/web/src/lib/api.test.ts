import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest } from './api';

describe('apiRequest', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('parses structured ApiError payloads including fieldErrors and requestId', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 'SLOT_TAKEN',
            message: 'Selected slot was already booked.',
            requestId: 'req-abc-123',
            fieldErrors: {
              slotId: ['Slot is no longer available'],
            },
          },
        }),
        {
          status: 409,
          statusText: 'Conflict',
          headers: {
            'Content-Type': 'application/json',
          },
        },
      ),
    );
    globalThis.fetch = mockFetch;

    await expect(apiRequest('/bookings', { method: 'POST', body: '{}' })).rejects.toSatisfy((error: unknown) => {
      expect(error).toBeInstanceOf(ApiError);
      const apiErr = error as ApiError;
      expect(apiErr.status).toBe(409);
      expect(apiErr.code).toBe('SLOT_TAKEN');
      expect(apiErr.message).toBe('Selected slot was already booked.');
      expect(apiErr.requestId).toBe('req-abc-123');
      expect(apiErr.fieldErrors).toEqual({
        slotId: ['Slot is no longer available'],
      });
      return true;
    });
  });

  it('falls back to x-request-id header when body omits requestId', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 'UNAUTHORIZED',
          message: 'Session expired.',
        }),
        {
          status: 401,
          headers: {
            'Content-Type': 'application/json',
            'x-request-id': 'hdr-req-999',
          },
        },
      ),
    );
    globalThis.fetch = mockFetch;

    await expect(apiRequest('/auth/me')).rejects.toSatisfy((error: unknown) => {
      expect(error).toBeInstanceOf(ApiError);
      const apiErr = error as ApiError;
      expect(apiErr.status).toBe(401);
      expect(apiErr.code).toBe('UNAUTHORIZED');
      expect(apiErr.requestId).toBe('hdr-req-999');
      return true;
    });
  });

  it('aborts requests exceeding timeoutMs and throws TIMEOUT ApiError', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockImplementation((_input, init) => {
      return new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal;
        if (!signal) {
          return;
        }
        signal.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted.', 'AbortError'));
        });
      });
    });
    globalThis.fetch = mockFetch;

    await expect(apiRequest('/slow-endpoint', { timeoutMs: 25 })).rejects.toSatisfy((error: unknown) => {
      expect(error).toBeInstanceOf(ApiError);
      const apiErr = error as ApiError;
      expect(apiErr.status).toBe(0);
      expect(apiErr.code).toBe('TIMEOUT');
      return true;
    });
  });

  it('returns undefined cleanly for 204 No Content responses', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));
    globalThis.fetch = mockFetch;

    const result = await apiRequest<void>('/auth/logout', { method: 'POST' });
    expect(result).toBeUndefined();
  });

  it('forwards Idempotency-Key header, credentials include, and JSON content-type', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ receiptNo: 'RCP-2026-0001' }), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = mockFetch;

    const result = await apiRequest<{ receiptNo: string }>('/billing/receipts', {
      method: 'POST',
      idempotencyKey: '  idem-key-001  ',
      body: JSON.stringify({ amountPaise: 50000 }),
    });

    expect(result).toEqual({ receiptNo: 'RCP-2026-0001' });
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [, init] = mockFetch.mock.calls[0] ?? [];
    expect(init?.credentials).toBe('include');

    const headers = new Headers(init?.headers);
    expect(headers.get('Idempotency-Key')).toBe('idem-key-001');
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(headers.get('Accept')).toBe('application/json');
  });

  it('does not trigger unauthorized logout handler on 401 from /auth/change-password', async () => {
    const { setUnauthorizedHandler } = await import('./api');
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({ code: 'INVALID_CREDENTIALS', message: 'Current password is incorrect' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    globalThis.fetch = mockFetch;

    try {
      await expect(
        apiRequest('/auth/change-password', { method: 'POST', body: { currentPassword: 'bad', newPassword: 'goodpassword1' } }),
      ).rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
      expect(onUnauthorized).not.toHaveBeenCalled();
    } finally {
      setUnauthorizedHandler(null);
    }
  });
});
