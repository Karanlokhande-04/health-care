import crypto from 'node:crypto';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import Fastify, {
  type FastifyError,
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
} from 'fastify';
import {
  AuditLogQuerySchema,
  BumpPrioritySchema,
  ChangePasswordSchema,
  CreateAddendumSchema,
  CreateAppointmentSchema,
  CreateDepartmentSchema,
  CreateInvoiceSchema,
  CreatePatientSchema,
  CreatePaymentLegSchema,
  CreateRefundSchema,
  CreateStaffSchema,
  ERROR_CODES,
  EnableMfaSchema,
  LoginSchema,
  QUEUE_STATUSES,
  RecordVitalsSchema,
  SaveEncounterDraftSchema,
  UpdateDoctorPreferencesSchema,
  UpdateHospitalSettingsSchema,
  UpdatePatientSchema,
  UpdateQueueStatusSchema,
  VoidReceiptSchema,
  type QueueStatus,
  type Role,
} from '@vitalcare/shared';
import type { AppEnv } from './config/env.js';
import {
  buildTotpUri,
  decryptSecret,
  encryptSecret,
  generateOpaqueToken,
  generateTotpSecret,
  hashPassword,
  sha256Hex,
  timingSafeEqualStr,
  verifyPassword,
  verifyTotpCode,
} from './lib/crypto.js';
import {
  createDomainError,
  type AppRepositoryError,
  type AuditEntryInput,
  type AuthUserRecord,
  type OpdRepository,
  type SessionRecord,
} from './repositories/types.js';

export interface BuildAppOptions {
  env: AppEnv;
  repo?: OpdRepository;
  checkDb?: () => Promise<boolean | { ok: boolean; latencyMs?: number; error?: string }>;
  enableLogger?: boolean;
  logger?: boolean;
}

const SESSION_COOKIE = 'vc_session';
const CSRF_COOKIE = 'vc_csrf';
const REQUEST_ID_PATTERN = /^[a-zA-Z0-9._-]{1,64}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthUserRecord;
    authSession?: SessionRecord;
  }
}

interface RateBucket {
  count: number;
  resetAt: number;
}

function sendError(
  reply: FastifyReply,
  statusCode: number,
  code: string,
  message: string,
  requestId: string,
  fieldErrors?: Record<string, string[]>
) {
  return reply.code(statusCode).send({
    code,
    message,
    requestId,
    ...(fieldErrors ? { fieldErrors } : {}),
  });
}

function formatZodErrors(issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of issues) {
    const key = issue.path.map(String).join('.') || '_root';
    out[key] = out[key] ?? [];
    out[key].push(issue.message);
  }
  return out;
}

function parseBody<T>(
  schema: { safeParse: (d: unknown) => { success: true; data: T } | { success: false; error: { issues: ReadonlyArray<{ path: PropertyKey[]; message: string }> } } },
  data: unknown,
  reply: FastifyReply,
  requestId: string
): T | null {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    void sendError(reply, 400, ERROR_CODES.VALIDATION_ERROR, 'Validation failed', requestId, formatZodErrors(parsed.error.issues));
    return null;
  }
  return parsed.data;
}

function actorFrom(req: FastifyRequest): AuditEntryInput {
  return {
    actorUserId: req.authUser?.id ?? null,
    action: '',
    entityType: '',
    ipAddress: req.ip || null,
    userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 200) : null,
    requestId: req.id,
  };
}

function publicUser(u: AuthUserRecord) {
  return {
    id: u.id,
    email: u.email,
    phone: u.phone,
    fullName: u.fullName,
    role: u.role,
    nmcRegNumber: u.nmcRegNumber,
    qualification: u.qualification,
    maxDiscountInr: u.maxDiscountInr,
    mfaEnabled: u.mfaEnabled,
    isActive: u.isActive,
  };
}

export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const { env, repo, checkDb, enableLogger, logger } = options;
  const shouldLog = logger ?? enableLogger ?? env.NODE_ENV !== 'test';

  const loggerConfig = shouldLog
    ? {
        level: env.LOG_LEVEL,
        redact: {
          paths: [
            'req.headers.cookie',
            'req.headers.authorization',
            'req.headers["x-csrf-token"]',
            '*.password',
            '*.passwordHash',
            '*.token',
            '*.totpCode',
            '*.phone',
            '*.email',
            '*.allergies',
          ],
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

  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin || env.ALLOWED_ORIGINS.includes(origin)) {
        cb(null, true);
        return;
      }
      cb(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-Request-Id', 'X-CSRF-Token', 'Idempotency-Key', 'X-Background-Poll'],
    exposedHeaders: ['X-Request-Id', 'X-Idempotent-Replay'],
  });

  await app.register(cookie);

  app.addHook('onSend', async (req, reply, payload) => {
    reply.header('X-Request-Id', req.id);
    if (req.url.startsWith('/api/')) {
      reply.header('Cache-Control', 'no-store');
      reply.header('Pragma', 'no-cache');
    }
    return payload;
  });

  app.setNotFoundHandler((req, reply) => {
    return sendError(reply, 404, ERROR_CODES.NOT_FOUND, 'Route not found', req.id);
  });

  app.setErrorHandler((err: FastifyError | AppRepositoryError, req, reply) => {
    if ('validation' in err && err.validation) {
      return sendError(reply, 400, ERROR_CODES.VALIDATION_ERROR, 'Request validation failed', req.id);
    }
    const status =
      typeof err.statusCode === 'number' && err.statusCode >= 400 && err.statusCode < 600
        ? err.statusCode
        : 500;
    const isServer = status >= 500;
    if (isServer) {
      req.log.error({ err, requestId: req.id }, 'Unhandled server error');
    }
    const code =
      !isServer && typeof err.code === 'string'
        ? err.code
        : isServer
          ? ERROR_CODES.INTERNAL_ERROR
          : ERROR_CODES.BAD_REQUEST;
    const message = isServer ? 'Internal server error' : err.message || 'Request failed';
    return sendError(reply, status, code, message, req.id);
  });

  // --- Liveness / Readiness / Non-PHI Meta ---
  app.get('/health', async () => ({
    status: 'ok',
    service: '@vitalcare/api',
    uptimeSec: Math.round(process.uptime()),
    memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
    timestamp: new Date().toISOString(),
  }));

  app.get('/ready', async (req, reply) => {
    const raw = checkDb ? await checkDb() : { ok: true };
    const result = typeof raw === 'boolean' ? { ok: raw } : raw;
    if (!result.ok) {
      return reply.code(503).send({
        status: 'not_ready',
        database: 'down',
        code: ERROR_CODES.SERVICE_UNAVAILABLE,
        message: 'Database is unavailable',
        requestId: req.id,
      });
    }
    return {
      status: 'ready',
      database: 'up',
      ...(result.latencyMs !== undefined ? { latencyMs: result.latencyMs } : {}),
      timestamp: new Date().toISOString(),
    };
  });

  app.get('/api/v1/meta', async () => {
    if (repo) {
      try {
        const settings = await repo.getHospitalSettings();
        return {
          name: settings.name,
          timezone: settings.timezone,
          erHotline: settings.erHotline,
          apiVersion: 'v1',
        };
      } catch {
        // Fall through to env metadata
      }
    }
    return {
      name: env.HOSPITAL_NAME,
      timezone: env.HOSPITAL_TIMEZONE,
      erHotline: env.EMERGENCY_HOTLINE,
      apiVersion: 'v1',
    };
  });

  // Public waiting-room TV board endpoint: strictly TODAY (IST) and strictly ZERO PHI.
  app.get('/api/v1/board', async (_req, reply) => {
    reply.header('Cache-Control', 'no-store');
    reply.header('Pragma', 'no-cache');
    const todayIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
    if (!repo) {
      return {
        hospitalName: env.HOSPITAL_NAME,
        erHotline: env.EMERGENCY_HOTLINE,
        queueDate: todayIst,
        generatedAt: new Date().toISOString(),
        nowServing: [],
        upNext: [],
        upNextTotal: 0,
        onHold: [],
      };
    }
    return repo.getTokenBoard(todayIst);
  });

  if (!repo) {
    return app;
  }

  // --- In-memory Rate Limiters (bounded for 1 GB B1s) ---
  const loginBuckets = new Map<string, RateBucket>();
  const MAX_RATE_BUCKETS = 10_000;
  function checkRateLimit(key: string, maxRequests: number, windowMs = 15 * 60_000): boolean {
    const now = Date.now();
    if (loginBuckets.size > 1000) {
      for (const [k, v] of loginBuckets) {
        if (now > v.resetAt) loginBuckets.delete(k);
      }
      if (loginBuckets.size >= MAX_RATE_BUCKETS) {
        loginBuckets.clear();
      }
    }
    const bucket = loginBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      loginBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    if (bucket.count >= maxRequests) return false;
    bucket.count += 1;
    return true;
  }

  // Precomputed dummy scrypt hash so unknown-email logins spend comparable CPU time (anti-enumeration).
  const dummyPasswordHash = await hashPassword(crypto.randomBytes(24).toString('hex'));

  // --- Auth & RBAC Helpers ---
  async function authenticate(req: FastifyRequest, reply: FastifyReply): Promise<boolean> {
    const rawToken = req.cookies[SESSION_COOKIE];
    if (!rawToken) {
      void sendError(reply, 401, ERROR_CODES.UNAUTHORIZED, 'Authentication required', req.id);
      return false;
    }
    const found = await repo!.findActiveSessionByTokenHash(sha256Hex(rawToken));
    if (!found) {
      void sendError(reply, 401, ERROR_CODES.UNAUTHORIZED, 'Invalid or revoked session', req.id);
      return false;
    }
    if (!found.user.isActive) {
      await repo!.revokeSession(found.session.id);
      void sendError(reply, 403, ERROR_CODES.ACCOUNT_DEACTIVATED, 'Account has been deactivated', req.id);
      return false;
    }
    const now = Date.now();
    if (new Date(found.session.expiresAt).getTime() < now) {
      await repo!.revokeSession(found.session.id);
      void sendError(reply, 401, ERROR_CODES.SESSION_EXPIRED, 'Session expired. Please sign in again.', req.id);
      return false;
    }
    const idleMs = env.SESSION_IDLE_MINUTES * 60_000;
    if (now - new Date(found.session.lastSeenAt).getTime() > idleMs) {
      await repo!.revokeSession(found.session.id);
      void sendError(reply, 401, ERROR_CODES.SESSION_EXPIRED, 'Session locked due to inactivity. Please sign in again.', req.id);
      return false;
    }
    // Enforce CSRF token for all state-changing requests
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const csrfHeader = req.headers['x-csrf-token'];
      if (typeof csrfHeader !== 'string' || !csrfHeader) {
        void sendError(reply, 403, ERROR_CODES.CSRF_INVALID, 'Missing CSRF token header', req.id);
        return false;
      }
      if (!timingSafeEqualStr(sha256Hex(csrfHeader), found.session.csrfTokenHash)) {
        void sendError(reply, 403, ERROR_CODES.CSRF_INVALID, 'Invalid CSRF token', req.id);
        return false;
      }
    }
    const isBackgroundPoll = req.headers['x-background-poll'] === '1';
    if (!isBackgroundPoll) {
      await repo!.touchSession(found.session.id);
    }
    req.authUser = found.user;
    req.authSession = found.session;
    return true;
  }

  function requireRoles(allowed: Role[]) {
    return async (req: FastifyRequest, reply: FastifyReply) => {
      const ok = await authenticate(req, reply);
      if (!ok) return reply;
      if (!allowed.includes(req.authUser!.role)) {
        return sendError(
          reply,
          403,
          ERROR_CODES.FORBIDDEN,
          `This action requires role: ${allowed.join(' or ')}`,
          req.id
        );
      }
    };
  }

  const anyStaff = requireRoles(['ADMIN', 'RECEPTION', 'DOCTOR']);
  const adminOnly = requireRoles(['ADMIN']);
  const doctorOrAdmin = requireRoles(['DOCTOR', 'ADMIN']);
  const receptionOrAdmin = requireRoles(['RECEPTION', 'ADMIN']);

  function ensureUuid(id: string, reply: FastifyReply, requestId: string): boolean {
    if (!UUID_PATTERN.test(id)) {
      void sendError(reply, 400, ERROR_CODES.VALIDATION_ERROR, 'Invalid identifier format', requestId);
      return false;
    }
    return true;
  }

  // Resolve real client IP behind Cloudflare Tunnel (loopback peer only; ignores spoofed headers off-loopback).
  function getClientIp(req: FastifyRequest): string {
    const peer = req.socket.remoteAddress ?? '';
    const isLoopbackPeer = peer === '127.0.0.1' || peer === '::1' || peer === '::ffff:127.0.0.1';
    if (isLoopbackPeer) {
      const cfIp = req.headers['cf-connecting-ip'];
      if (typeof cfIp === 'string' && cfIp.trim().length > 0 && cfIp.trim().length <= 45) {
        return cfIp.trim();
      }
    }
    return req.ip || 'unknown';
  }

  // --- Auth Routes ---
  app.post('/api/v1/auth/login', async (req, reply) => {
    const body = parseBody(LoginSchema, req.body, reply, req.id);
    if (!body) return;

    const clientIp = getClientIp(req);
    const ipRateKey = `login-ip:${clientIp}`;
    const rateKey = `login:${clientIp}:${body.email.toLowerCase()}`;
    if (!checkRateLimit(ipRateKey, 60) || !checkRateLimit(rateKey, 20)) {
      return sendError(reply, 429, ERROR_CODES.RATE_LIMITED, 'Too many login attempts. Try again in 15 minutes.', req.id);
    }

    const user = await repo.findUserByEmail(body.email);
    if (!user) {
      await verifyPassword(body.password, dummyPasswordHash);
      return sendError(reply, 401, ERROR_CODES.INVALID_CREDENTIALS, 'Invalid email or password', req.id);
    }
    if (!user.isActive) {
      await verifyPassword(body.password, dummyPasswordHash);
      return sendError(reply, 403, ERROR_CODES.ACCOUNT_DEACTIVATED, 'Account has been deactivated by admin', req.id);
    }
    const pwdOk = await verifyPassword(body.password, user.passwordHash);
    if (!pwdOk) {
      await repo.writeAuditLog({
        ...actorFrom(req),
        actorUserId: user.id,
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'user',
        entityId: user.id,
      });
      return sendError(reply, 401, ERROR_CODES.INVALID_CREDENTIALS, 'Invalid email or password', req.id);
    }

    if (user.mfaEnabled && user.mfaSecretEncrypted) {
      if (!body.totpCode) {
        return sendError(reply, 401, ERROR_CODES.MFA_REQUIRED, 'Enter your 6-digit authenticator code', req.id);
      }
      const secret = decryptSecret(user.mfaSecretEncrypted, env.SESSION_SECRET);
      if (!verifyTotpCode(secret, body.totpCode)) {
        return sendError(reply, 401, ERROR_CODES.MFA_INVALID, 'Invalid authenticator code', req.id);
      }
    }

    const rawSessionToken = generateOpaqueToken(32);
    const rawCsrfToken = generateOpaqueToken(24);
    const expiresAt = new Date(Date.now() + 12 * 60 * 60_000);
    await repo.createSession({
      tokenHash: sha256Hex(rawSessionToken),
      csrfTokenHash: sha256Hex(rawCsrfToken),
      userId: user.id,
      ipAddress: clientIp === 'unknown' ? null : clientIp,
      userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 200) : null,
      expiresAt,
    });

    await repo.writeAuditLog({
      ...actorFrom(req),
      actorUserId: user.id,
      action: 'AUTH_LOGIN_SUCCESS',
      entityType: 'user',
      entityId: user.id,
    });

    reply.setCookie(SESSION_COOKIE, rawSessionToken, {
      httpOnly: true,
      secure: env.COOKIE_SECURE,
      sameSite: 'lax',
      path: '/',
      expires: expiresAt,
    });
    reply.setCookie(CSRF_COOKIE, rawCsrfToken, {
      httpOnly: false,
      secure: env.COOKIE_SECURE,
      sameSite: 'lax',
      path: '/',
      expires: expiresAt,
    });

    return {
      user: publicUser(user),
      csrfToken: rawCsrfToken,
      idleTimeoutMinutes: env.SESSION_IDLE_MINUTES,
    };
  });

  app.post('/api/v1/auth/logout', { preHandler: anyStaff }, async (req, reply) => {
    await repo.revokeSession(req.authSession!.id);
    await repo.writeAuditLog({
      ...actorFrom(req),
      action: 'AUTH_LOGOUT',
      entityType: 'user',
      entityId: req.authUser!.id,
    });
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    reply.clearCookie(CSRF_COOKIE, { path: '/' });
    return reply.code(204).send();
  });

  app.get('/api/v1/auth/me', { preHandler: anyStaff }, async (req) => ({
    user: publicUser(req.authUser!),
    csrfToken: typeof req.cookies[CSRF_COOKIE] === 'string' ? req.cookies[CSRF_COOKIE] : null,
    idleTimeoutMinutes: env.SESSION_IDLE_MINUTES,
  }));

  app.post('/api/v1/auth/mfa/setup', { preHandler: anyStaff }, async (req, reply) => {
    if (req.authUser!.mfaEnabled) {
      return sendError(
        reply,
        409,
        ERROR_CODES.CONFLICT,
        'TOTP MFA is already enabled on this account. Contact admin to reset MFA.',
        req.id
      );
    }
    const secret = generateTotpSecret();
    await repo.saveUserMfaSecret(req.authUser!.id, encryptSecret(secret, env.SESSION_SECRET), false);
    await repo.writeAuditLog({
      ...actorFrom(req),
      action: 'AUTH_MFA_SETUP_INITIATED',
      entityType: 'user',
      entityId: req.authUser!.id,
    });
    return {
      secret,
      otpauthUri: buildTotpUri(secret, req.authUser!.email, env.HOSPITAL_NAME),
    };
  });

  app.post('/api/v1/auth/mfa/enable', { preHandler: anyStaff }, async (req, reply) => {
    if (!checkRateLimit(`mfa-enable:${req.authUser!.id}`, 10)) {
      return sendError(reply, 429, ERROR_CODES.RATE_LIMITED, 'Too many MFA verification attempts. Try again in 15 minutes.', req.id);
    }
    const body = parseBody(EnableMfaSchema, req.body, reply, req.id);
    if (!body) return;
    if (req.authUser!.mfaEnabled) {
      return sendError(reply, 409, ERROR_CODES.CONFLICT, 'TOTP MFA is already enabled on this account', req.id);
    }
    if (!req.authUser!.mfaSecretEncrypted) {
      return sendError(reply, 400, ERROR_CODES.BAD_REQUEST, 'Run MFA setup first', req.id);
    }
    const secret = decryptSecret(req.authUser!.mfaSecretEncrypted, env.SESSION_SECRET);
    if (!verifyTotpCode(secret, body.code)) {
      return sendError(reply, 400, ERROR_CODES.MFA_INVALID, 'Invalid 6-digit code. Check device clock and try again.', req.id);
    }
    await repo.saveUserMfaSecret(req.authUser!.id, req.authUser!.mfaSecretEncrypted, true);
    await repo.writeAuditLog({
      ...actorFrom(req),
      action: 'AUTH_MFA_ENABLED',
      entityType: 'user',
      entityId: req.authUser!.id,
    });
    return { mfaEnabled: true };
  });

  app.post('/api/v1/auth/change-password', { preHandler: anyStaff }, async (req, reply) => {
    const body = parseBody(ChangePasswordSchema, req.body, reply, req.id);
    if (!body) return;
    const valid = await verifyPassword(body.currentPassword, req.authUser!.passwordHash);
    if (!valid) {
      return sendError(reply, 401, ERROR_CODES.INVALID_CREDENTIALS, 'Current password is incorrect', req.id);
    }
    const newHash = await hashPassword(body.newPassword);
    await repo.updateUserPassword(req.authUser!.id, newHash, actorFrom(req), 'AUTH_PASSWORD_CHANGED', req.authSession!.id);
    return { ok: true };
  });

  // --- Hospital Settings, Departments & Staff ---
  app.get('/api/v1/settings', { preHandler: anyStaff }, async () => repo.getHospitalSettings());

  app.patch('/api/v1/settings', { preHandler: adminOnly }, async (req, reply) => {
    const body = parseBody(UpdateHospitalSettingsSchema, req.body, reply, req.id);
    if (!body) return;
    return repo.updateHospitalSettings(body, actorFrom(req));
  });

  app.get('/api/v1/departments', { preHandler: anyStaff }, async () => repo.listDepartments());

  app.post('/api/v1/departments', { preHandler: adminOnly }, async (req, reply) => {
    const body = parseBody(CreateDepartmentSchema, req.body, reply, req.id);
    if (!body) return;
    const dept = await repo.createDepartment(body, actorFrom(req));
    return reply.code(201).send(dept);
  });

  app.get('/api/v1/staff', { preHandler: anyStaff }, async (req) => {
    const all = await repo.listStaff();
    return req.authUser!.role === 'ADMIN' ? all : all.filter((s) => s.isActive);
  });

  app.get('/api/v1/doctors', { preHandler: anyStaff }, async () => {
    const all = await repo.listStaff();
    return all.filter((s) => s.role === 'DOCTOR' && s.isActive);
  });

  app.post('/api/v1/staff', { preHandler: adminOnly }, async (req, reply) => {
    const body = parseBody(CreateStaffSchema, req.body, reply, req.id);
    if (!body) return;
    const autoGenerated = !body.password;
    const tempPassword = body.password ?? generateOpaqueToken(12);
    const passwordHash = await hashPassword(tempPassword);
    const staff = await repo.createStaff({ ...body, passwordHash }, actorFrom(req));
    return reply.code(201).send(autoGenerated ? { ...staff, temporaryPassword: tempPassword } : staff);
  });

  app.post<{ Params: { id: string } }>(
    '/api/v1/staff/:id/deactivate',
    { preHandler: adminOnly },
    async (req, reply) => {
      if (!ensureUuid(req.params.id, reply, req.id)) return;
      if (req.params.id === req.authUser!.id) {
        return sendError(reply, 400, ERROR_CODES.BAD_REQUEST, 'You cannot deactivate your own active account', req.id);
      }
      return repo.deactivateStaff(req.params.id, actorFrom(req));
    }
  );

  app.post<{ Params: { id: string } }>(
    '/api/v1/staff/:id/reset-password',
    { preHandler: adminOnly },
    async (req, reply) => {
      if (!ensureUuid(req.params.id, reply, req.id)) return;
      const tempPassword = generateOpaqueToken(12);
      const newHash = await hashPassword(tempPassword);
      await repo.updateUserPassword(req.params.id, newHash, actorFrom(req), 'STAFF_PASSWORD_RESET');
      return { temporaryPassword: tempPassword };
    }
  );

  app.put('/api/v1/doctors/me/preferences', { preHandler: doctorOrAdmin }, async (req, reply) => {
    const body = parseBody(UpdateDoctorPreferencesSchema, req.body, reply, req.id);
    if (!body) return;
    return repo.updateDoctorPreferences(req.authUser!.id, body, actorFrom(req));
  });

  // --- Patients ---
  app.get<{ Querystring: { q?: string } }>('/api/v1/patients', { preHandler: anyStaff }, async (req) => {
    return repo.searchPatients(req.query.q ?? '', 50);
  });

  app.get<{ Querystring: { phone?: string; fullName?: string } }>(
    '/api/v1/patients/duplicates',
    { preHandler: anyStaff },
    async (req) => {
      if (!req.query.phone && !req.query.fullName) return [];
      return repo.findPotentialDuplicates({
        phone: req.query.phone,
        fullName: req.query.fullName ?? '',
      });
    }
  );

  app.get<{ Params: { id: string } }>('/api/v1/patients/:id', { preHandler: anyStaff }, async (req, reply) => {
    if (!ensureUuid(req.params.id, reply, req.id)) return;
    const patient = await repo.getPatientById(req.params.id);
    if (!patient) return sendError(reply, 404, ERROR_CODES.NOT_FOUND, 'Patient not found', req.id);
    const [appointments, vitals, encounters, invoices] = await Promise.all([
      repo.listAppointments({ patientId: patient.id }),
      repo.listVitalsByPatient(patient.id),
      repo.listEncountersByPatient(patient.id),
      repo.listInvoices({ patientId: patient.id }),
    ]);
    await repo.writeAuditLog({
      ...actorFrom(req),
      action: 'PATIENT_VIEW',
      entityType: 'patient',
      entityId: patient.id,
    });
    return { patient, appointments, vitals, encounters, invoices };
  });

  app.post('/api/v1/patients', { preHandler: anyStaff }, async (req, reply) => {
    const body = parseBody(CreatePatientSchema, req.body, reply, req.id);
    if (!body) return;
    const duplicates = body.isUnknownEmergency
      ? []
      : await repo.findPotentialDuplicates({ phone: body.phone, fullName: body.fullName });
    const patient = await repo.createPatient(body, actorFrom(req));
    return reply.code(201).send({ patient, potentialDuplicates: duplicates });
  });

  app.patch<{ Params: { id: string } }>('/api/v1/patients/:id', { preHandler: anyStaff }, async (req, reply) => {
    if (!ensureUuid(req.params.id, reply, req.id)) return;
    const body = parseBody(UpdatePatientSchema, req.body, reply, req.id);
    if (!body) return;
    return repo.updatePatient(req.params.id, body, actorFrom(req));
  });

  // --- Appointments & Queue ---
  app.get<{ Querystring: { date?: string; doctorId?: string; status?: string } }>(
    '/api/v1/appointments',
    { preHandler: anyStaff },
    async (req) => {
      const status =
        req.query.status && (QUEUE_STATUSES as readonly string[]).includes(req.query.status)
          ? (req.query.status as QueueStatus)
          : undefined;
      return repo.listAppointments({
        queueDate: req.query.date,
        doctorId: req.query.doctorId,
        status,
      });
    }
  );

  app.get<{ Params: { id: string } }>('/api/v1/appointments/:id', { preHandler: anyStaff }, async (req, reply) => {
    if (!ensureUuid(req.params.id, reply, req.id)) return;
    const apt = await repo.getAppointmentById(req.params.id);
    if (!apt) return sendError(reply, 404, ERROR_CODES.NOT_FOUND, 'Appointment not found', req.id);
    const [vitals, encounter] = await Promise.all([
      repo.listVitalsByAppointment(apt.id),
      repo.getEncounterByAppointment(apt.id),
    ]);
    return { appointment: apt, vitals, encounter };
  });

  app.post('/api/v1/appointments', { preHandler: anyStaff }, async (req, reply) => {
    const body = parseBody(CreateAppointmentSchema, req.body, reply, req.id);
    if (!body) return;
    const idempotencyKey =
      typeof req.headers['idempotency-key'] === 'string' && req.headers['idempotency-key'].trim()
        ? req.headers['idempotency-key'].trim().slice(0, 128)
        : undefined;
    const result = await repo.createAppointment({ ...body, idempotencyKey }, actorFrom(req));
    if (result.replayed) reply.header('X-Idempotent-Replay', 'true');
    return reply.code(result.replayed ? 200 : 201).send(result.appointment);
  });

  app.patch<{ Params: { id: string } }>(
    '/api/v1/appointments/:id/status',
    { preHandler: anyStaff },
    async (req, reply) => {
      if (!ensureUuid(req.params.id, reply, req.id)) return;
      const body = parseBody(UpdateQueueStatusSchema, req.body, reply, req.id);
      if (!body) return;
      return repo.updateQueueStatus(req.params.id, body.status, body.reason, actorFrom(req));
    }
  );

  app.post<{ Params: { id: string } }>(
    '/api/v1/appointments/:id/priority',
    { preHandler: anyStaff },
    async (req, reply) => {
      if (!ensureUuid(req.params.id, reply, req.id)) return;
      const body = parseBody(BumpPrioritySchema, req.body, reply, req.id);
      if (!body) return;
      return repo.bumpPriority(req.params.id, body, actorFrom(req));
    }
  );

  // --- Vitals ---
  app.post('/api/v1/vitals', { preHandler: anyStaff }, async (req, reply) => {
    const body = parseBody(RecordVitalsSchema, req.body, reply, req.id);
    if (!body) return;
    const entry = await repo.recordVitals(body, actorFrom(req));
    return reply.code(201).send(entry);
  });

  // --- Encounters & Prescriptions ---
  app.put<{ Params: { appointmentId: string } }>(
    '/api/v1/appointments/:appointmentId/encounter',
    { preHandler: doctorOrAdmin },
    async (req, reply) => {
      if (!ensureUuid(req.params.appointmentId, reply, req.id)) return;
      const body = parseBody(SaveEncounterDraftSchema, req.body, reply, req.id);
      if (!body) return;
      return repo.saveEncounterDraft(req.params.appointmentId, body, actorFrom(req));
    }
  );

  app.post<{ Params: { id: string } }>(
    '/api/v1/encounters/:id/sign',
    { preHandler: doctorOrAdmin },
    async (req, reply) => {
      if (!ensureUuid(req.params.id, reply, req.id)) return;
      return repo.signEncounter(req.params.id, actorFrom(req));
    }
  );

  app.post<{ Params: { id: string } }>(
    '/api/v1/encounters/:id/addenda',
    { preHandler: doctorOrAdmin },
    async (req, reply) => {
      if (!ensureUuid(req.params.id, reply, req.id)) return;
      const body = parseBody(CreateAddendumSchema, req.body, reply, req.id);
      if (!body) return;
      return reply.code(201).send(await repo.addEncounterAddendum(req.params.id, body, actorFrom(req)));
    }
  );

  app.get<{ Params: { id: string } }>('/api/v1/encounters/:id', { preHandler: anyStaff }, async (req, reply) => {
    if (!ensureUuid(req.params.id, reply, req.id)) return;
    const enc = await repo.getEncounterById(req.params.id);
    if (!enc) return sendError(reply, 404, ERROR_CODES.NOT_FOUND, 'Encounter not found', req.id);
    const patient = await repo.getPatientById(enc.patientId);
    const settings = await repo.getHospitalSettings();
    return { encounter: enc, patient, hospital: settings };
  });

  // --- Billing & Cash Drawer (NO DELETE allowed!) ---
  app.get<{ Querystring: { date?: string; status?: string; patientId?: string } }>(
    '/api/v1/invoices',
    { preHandler: anyStaff },
    async (req) => repo.listInvoices(req.query)
  );

  app.get<{ Params: { id: string } }>('/api/v1/invoices/:id', { preHandler: anyStaff }, async (req, reply) => {
    if (!ensureUuid(req.params.id, reply, req.id)) return;
    const inv = await repo.getInvoiceById(req.params.id);
    if (!inv) return sendError(reply, 404, ERROR_CODES.NOT_FOUND, 'Invoice not found', req.id);
    return inv;
  });

  app.post('/api/v1/invoices', { preHandler: receptionOrAdmin }, async (req, reply) => {
    const body = parseBody(CreateInvoiceSchema, req.body, reply, req.id);
    if (!body) return;
    const idempotencyKey =
      typeof req.headers['idempotency-key'] === 'string' && req.headers['idempotency-key'].trim()
        ? req.headers['idempotency-key'].trim().slice(0, 128)
        : undefined;
    const res = await repo.createInvoice(
      {
        ...body,
        idempotencyKey,
        actorMaxDiscountInr: req.authUser!.maxDiscountInr,
        actorRole: req.authUser!.role,
      },
      actorFrom(req)
    );
    if (res.replayed) reply.header('X-Idempotent-Replay', 'true');
    return reply.code(res.replayed ? 200 : 201).send(res.invoice);
  });

  app.post<{ Params: { id: string } }>(
    '/api/v1/invoices/:id/payments',
    { preHandler: receptionOrAdmin },
    async (req, reply) => {
      if (!ensureUuid(req.params.id, reply, req.id)) return;
      const body = parseBody(CreatePaymentLegSchema, req.body, reply, req.id);
      if (!body) return;
      return repo.addPaymentLeg(req.params.id, body, actorFrom(req));
    }
  );

  app.post<{ Params: { id: string } }>(
    '/api/v1/invoices/:id/void',
    { preHandler: adminOnly },
    async (req, reply) => {
      if (!ensureUuid(req.params.id, reply, req.id)) return;
      const body = parseBody(VoidReceiptSchema, req.body, reply, req.id);
      if (!body) return;
      return repo.voidInvoice(req.params.id, body.reason, actorFrom(req));
    }
  );

  app.post<{ Params: { id: string } }>(
    '/api/v1/invoices/:id/refund',
    { preHandler: adminOnly },
    async (req, reply) => {
      if (!ensureUuid(req.params.id, reply, req.id)) return;
      const body = parseBody(CreateRefundSchema, req.body, reply, req.id);
      if (!body) return;
      return repo.refundInvoice(req.params.id, body, actorFrom(req));
    }
  );

  app.post<{ Params: { id: string } }>(
    '/api/v1/invoices/:id/reprint',
    { preHandler: anyStaff },
    async (req, reply) => {
      if (!ensureUuid(req.params.id, reply, req.id)) return;
      return repo.recordReceiptReprint(req.params.id, actorFrom(req));
    }
  );

  // Explicitly refuse DELETE on receipts with clear domain error
  app.delete<{ Params: { id: string } }>(
    '/api/v1/invoices/:id',
    { preHandler: anyStaff },
    async (_req, reply) => {
      throw createDomainError(
        405,
        ERROR_CODES.RECEIPT_IMMUTABLE,
        'Paid/issued receipts cannot be deleted. Use POST /api/v1/invoices/:id/void with a reason instead.'
      );
      return reply;
    }
  );

  app.get<{ Querystring: { date?: string } }>(
    '/api/v1/reports/cash-drawer',
    { preHandler: receptionOrAdmin },
    async (req) => {
      const todayIst = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
      return repo.getCashDrawerReport(req.query.date || todayIst);
    }
  );

  // --- Immutable Audit Log Viewer (ADMIN only) ---
  app.get('/api/v1/audit-logs', { preHandler: adminOnly }, async (req, reply) => {
    const parsed = AuditLogQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return sendError(reply, 400, ERROR_CODES.VALIDATION_ERROR, 'Invalid audit query parameters', req.id);
    }
    return repo.listAuditLogs(parsed.data);
  });

  return app;
}
