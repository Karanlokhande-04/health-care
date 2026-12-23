import crypto from 'node:crypto';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import Fastify, {
  type FastifyError,
  type FastifyInstance,
  type FastifyServerOptions,
} from 'fastify';
import type { AppEnv } from './config/env.js';

export type DbCheckFn = () => Promise<{
  ok: boolean;
  latencyMs?: number;
  error?: string;
}>;

export interface BuildAppOptions {
  env: AppEnv;
  checkDb?: DbCheckFn;
  logger?: boolean;
}

const REQUEST_ID_PATTERN = /^[a-zA-Z0-9._-]{8,64}$/;

const PHI_REDACT_PATHS = [
  'req.headers.cookie',
  'req.headers.authorization',
  'res.headers["set-cookie"]',
  '*.password',
  '*.passwordHash',
  '*.password_hash',
  '*.token',
  '*.tokenHash',
  '*.token_hash',
  '*.phone',
  '*.email',
  '*.allergies',
  '*.mfaSecret',
  '*.mfa_secret_encrypted',
];

function isErrorWithCode(err: unknown): err is FastifyError & { code: string } {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    typeof (err as { code: unknown }).code === 'string'
  );
}

export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const { env, checkDb, logger = env.NODE_ENV !== 'test' } = options;

  const loggerConfig: FastifyServerOptions['logger'] = logger
    ? {
        level: env.LOG_LEVEL,
        redact: {
          paths: PHI_REDACT_PATHS,
          censor: '[REDACTED]',
        },
      }
    : false;

  const app = Fastify({
    logger: loggerConfig,
    requestIdHeader: false,
    genReqId: (req) => {
      const incoming = req.headers['x-request-id'];
      if (typeof incoming === 'string' && REQUEST_ID_PATTERN.test(incoming)) {
        return incoming;
      }
      return crypto.randomUUID();
    },
    trustProxy: env.NODE_ENV === 'production' ? 'loopback' : false,
  });

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginResourcePolicy: { policy: 'same-origin' },
    referrerPolicy: { policy: 'no-referrer' },
  });

  const allowedOrigins = new Set(env.ALLOWED_ORIGINS);
  await app.register(cors, {
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      callback(null, allowedOrigins.has(origin));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id'],
  });

  await app.register(cookie, {
    secret: env.SESSION_SECRET,
  });

  app.addHook('onSend', async (request, reply, payload) => {
    reply.header('X-Request-Id', request.id);
    if (request.url === '/api' || request.url.startsWith('/api/')) {
      reply.header('Cache-Control', 'no-store');
      reply.header('Pragma', 'no-cache');
    }
    return payload;
  });

  app.setNotFoundHandler(async (request, reply) => {
    return reply.code(404).send({
      code: 'NOT_FOUND',
      message: 'Route not found',
      requestId: request.id,
    });
  });

  app.setErrorHandler((error, request, reply) => {
    const fastifyError = error as FastifyError;
    const rawStatus =
      typeof fastifyError.statusCode === 'number' ? fastifyError.statusCode : 500;
    const statusCode = rawStatus >= 400 && rawStatus <= 599 ? rawStatus : 500;

    if (fastifyError.validation) {
      request.log.warn({ err: fastifyError, requestId: request.id }, 'Request validation failed');
      return reply.code(400).send({
        code: 'VALIDATION_ERROR',
        message: 'Invalid request payload',
        requestId: request.id,
      });
    }

    if (statusCode >= 500) {
      request.log.error({ err: fastifyError, requestId: request.id }, 'Unhandled server error');
      return reply.code(statusCode).send({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error',
        requestId: request.id,
      });
    }

    const code = isErrorWithCode(error) ? error.code : 'REQUEST_ERROR';
    const message =
      error instanceof Error && error.message ? error.message : 'Request failed';

    return reply.code(statusCode).send({
      code,
      message,
      requestId: request.id,
    });
  });

  app.get('/health', async () => {
    const memory = process.memoryUsage();
    return {
      status: 'ok',
      service: '@vitalcare/api',
      uptimeSec: Math.round(process.uptime() * 100) / 100,
      memoryMb: Math.round((memory.rss / (1024 * 1024)) * 100) / 100,
      timestamp: new Date().toISOString(),
    };
  });

  app.get('/ready', async (request, reply) => {
    if (!checkDb) {
      return reply.code(503).send({
        status: 'not_ready',
        database: 'unconfigured',
        code: 'SERVICE_UNAVAILABLE',
        message: 'Database health check is not configured',
        requestId: request.id,
        timestamp: new Date().toISOString(),
      });
    }

    const result = await checkDb();
    if (!result.ok) {
      request.log.warn({ requestId: request.id }, 'Readiness check failed: database unavailable');
      return reply.code(503).send({
        status: 'not_ready',
        database: 'down',
        code: 'SERVICE_UNAVAILABLE',
        message: 'Database is unavailable',
        requestId: request.id,
        timestamp: new Date().toISOString(),
      });
    }

    return reply.code(200).send({
      status: 'ready',
      database: 'up',
      latencyMs: result.latencyMs,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/v1/meta', async () => {
    return {
      name: env.HOSPITAL_NAME,
      timezone: env.HOSPITAL_TIMEZONE,
      erHotline: env.EMERGENCY_HOTLINE,
      apiVersion: 'v1',
    };
  });

  return app;
}
