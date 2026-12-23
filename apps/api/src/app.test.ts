import { describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import { parseEnv } from './config/env.js';

function createTestEnv() {
  return parseEnv({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    API_HOST: '127.0.0.1',
    API_PORT: '4000',
    CORS_ORIGIN: 'http://localhost:5173',
    HOSPITAL_NAME: 'VitalCare Test Hospital',
    HOSPITAL_TIMEZONE: 'Asia/Kolkata',
    EMERGENCY_HOTLINE: '108',
  });
}

describe('parseEnv', () => {
  it('uses safe defaults in test/development', () => {
    const env = createTestEnv();
    expect(env.NODE_ENV).toBe('test');
    expect(env.COOKIE_SECURE).toBe(false);
    expect(env.SESSION_SECRET.length).toBeGreaterThanOrEqual(32);
    expect(env.DATABASE_URL.startsWith('postgresql://')).toBe(true);
  });

  it('fails fast in production when DATABASE_URL or SESSION_SECRET is missing/short', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        SESSION_SECRET: 'too-short',
      }),
    ).toThrow(/DATABASE_URL.*SESSION_SECRET/);
  });

  it('parses COOKIE_SECURE="false" accurately as boolean false', () => {
    const env = parseEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@127.0.0.1:5432/vitalcare_opd',
      SESSION_SECRET: 'a'.repeat(40),
      COOKIE_SECURE: 'false',
    });
    expect(env.COOKIE_SECURE).toBe(false);
  });
});

describe('Phase 0 API app', () => {
  it('GET /health returns liveness payload and X-Request-Id', async () => {
    const app = await buildApp({ env: createTestEnv(), logger: false });
    try {
      const res = await app.inject({ method: 'GET', url: '/health' });
      expect(res.statusCode).toBe(200);
      expect(res.headers['x-request-id']).toBeTruthy();

      const body = res.json<{
        status: string;
        service: string;
        uptimeSec: number;
        memoryMb: number;
        timestamp: string;
      }>();
      expect(body.status).toBe('ok');
      expect(body.service).toBe('@vitalcare/api');
      expect(typeof body.uptimeSec).toBe('number');
      expect(typeof body.memoryMb).toBe('number');
      expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
    } finally {
      await app.close();
    }
  });

  it('GET /ready returns 200 when database is healthy', async () => {
    const app = await buildApp({
      env: createTestEnv(),
      logger: false,
      checkDb: async () => ({ ok: true, latencyMs: 1.5 }),
    });
    try {
      const res = await app.inject({ method: 'GET', url: '/ready' });
      expect(res.statusCode).toBe(200);
      const body = res.json<{ status: string; database: string; latencyMs: number }>();
      expect(body.status).toBe('ready');
      expect(body.database).toBe('up');
      expect(body.latencyMs).toBe(1.5);
    } finally {
      await app.close();
    }
  });

  it('GET /ready returns 503 when database is down without leaking internals', async () => {
    const app = await buildApp({
      env: createTestEnv(),
      logger: false,
      checkDb: async () => ({ ok: false, error: 'secret internal host 10.0.0.5 refused' }),
    });
    try {
      const res = await app.inject({ method: 'GET', url: '/ready' });
      expect(res.statusCode).toBe(503);
      const body = res.json<{
        status: string;
        database: string;
        code: string;
        message: string;
        requestId: string;
      }>();
      expect(body.status).toBe('not_ready');
      expect(body.database).toBe('down');
      expect(body.code).toBe('SERVICE_UNAVAILABLE');
      expect(body.message).toBe('Database is unavailable');
      expect(body.requestId).toBe(res.headers['x-request-id']);
      expect(res.body).not.toContain('10.0.0.5');
    } finally {
      await app.close();
    }
  });

  it('GET /api/v1/meta returns non-PHI hospital metadata with Cache-Control: no-store', async () => {
    const app = await buildApp({ env: createTestEnv(), logger: false });
    try {
      const res = await app.inject({ method: 'GET', url: '/api/v1/meta' });
      expect(res.statusCode).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.headers['pragma']).toBe('no-cache');
      expect(res.headers['x-request-id']).toBeTruthy();

      expect(res.json()).toEqual({
        name: 'VitalCare Test Hospital',
        timezone: 'Asia/Kolkata',
        erHotline: '108',
        apiVersion: 'v1',
      });
    } finally {
      await app.close();
    }
  });

  it('echoes valid X-Request-Id header and replaces invalid ones', async () => {
    const app = await buildApp({ env: createTestEnv(), logger: false });
    try {
      const validId = 'req-valid-12345';
      const echoed = await app.inject({
        method: 'GET',
        url: '/health',
        headers: { 'x-request-id': validId },
      });
      expect(echoed.headers['x-request-id']).toBe(validId);

      const replaced = await app.inject({
        method: 'GET',
        url: '/health',
        headers: { 'x-request-id': 'bad id with spaces!' },
      });
      expect(replaced.headers['x-request-id']).toBeTruthy();
      expect(replaced.headers['x-request-id']).not.toBe('bad id with spaces!');
    } finally {
      await app.close();
    }
  });

  it('returns structured 404 error format with Cache-Control: no-store on /api/*', async () => {
    const app = await buildApp({ env: createTestEnv(), logger: false });
    try {
      const res = await app.inject({ method: 'GET', url: '/api/v1/does-not-exist' });
      expect(res.statusCode).toBe(404);
      expect(res.headers['cache-control']).toBe('no-store');
      const body = res.json<{ code: string; message: string; requestId: string }>();
      expect(body).toEqual({
        code: 'NOT_FOUND',
        message: 'Route not found',
        requestId: res.headers['x-request-id'],
      });
    } finally {
      await app.close();
    }
  });

  it('returns structured 500 error without leaking stack trace in production', async () => {
    const prodEnv = parseEnv({
      NODE_ENV: 'production',
      LOG_LEVEL: 'silent',
      DATABASE_URL: 'postgresql://user:pass@127.0.0.1:5432/vitalcare_opd',
      SESSION_SECRET: 's'.repeat(40),
      CORS_ORIGIN: 'https://opd.example.com',
    });
    const app = await buildApp({ env: prodEnv, logger: false });
    app.get('/api/v1/boom', async () => {
      throw new Error('sensitive db password leak');
    });
    try {
      const res = await app.inject({ method: 'GET', url: '/api/v1/boom' });
      expect(res.statusCode).toBe(500);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body).not.toContain('sensitive db password leak');
      expect(res.body).not.toContain('stack');
      expect(res.json()).toEqual({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error',
        requestId: res.headers['x-request-id'],
      });
    } finally {
      await app.close();
    }
  });
});
