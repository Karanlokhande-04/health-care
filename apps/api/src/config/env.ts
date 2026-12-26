import { z } from 'zod';

const NODE_ENV_VALUES = ['development', 'test', 'production'] as const;
const LOG_LEVEL_VALUES = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

const DEV_DEFAULT_DATABASE_URL =
  'postgresql://vitalcare_app:change_me_local_only@127.0.0.1:5432/vitalcare_opd';
const DEV_DEFAULT_SESSION_SECRET =
  'dev_only_insecure_session_secret_change_in_prod_32plus';

function parseBooleanString(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === '') {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') {
    return true;
  }
  if (normalized === 'false' || normalized === '0' || normalized === 'no') {
    return false;
  }
  throw new Error(`Invalid boolean environment value: "${value}"`);
}

const baseEnvSchema = z.object({
  NODE_ENV: z.enum(NODE_ENV_VALUES).default('development'),
  LOG_LEVEL: z.enum(LOG_LEVEL_VALUES).default('info'),
  API_HOST: z.string().trim().min(1).default('127.0.0.1'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.string().trim().min(1).default('http://localhost:5173'),
  DATABASE_URL: z.string().trim().optional(),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
  SESSION_SECRET: z.string().optional(),
  SESSION_IDLE_MINUTES: z.coerce.number().int().min(5).max(1440).default(15),
  COOKIE_SECURE: z.string().optional(),
  HOSPITAL_CODE: z.string().trim().min(1).max(16).default('HOSP'),
  HOSPITAL_NAME: z.string().trim().min(1).max(120).default('VitalCare Hospital'),
  HOSPITAL_TIMEZONE: z.string().trim().min(1).max(64).default('Asia/Kolkata'),
  EMERGENCY_HOTLINE: z.string().trim().min(1).max(32).default('108'),
});

export interface AppEnv {
  NODE_ENV: (typeof NODE_ENV_VALUES)[number];
  LOG_LEVEL: (typeof LOG_LEVEL_VALUES)[number];
  API_HOST: string;
  API_PORT: number;
  CORS_ORIGIN: string;
  ALLOWED_ORIGINS: string[];
  DATABASE_URL: string;
  DB_POOL_MAX: number;
  SESSION_SECRET: string;
  SESSION_IDLE_MINUTES: number;
  COOKIE_SECURE: boolean;
  HOSPITAL_CODE: string;
  HOSPITAL_NAME: string;
  HOSPITAL_TIMEZONE: string;
  EMERGENCY_HOTLINE: string;
}

function isPostgresUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'postgres:' || parsed.protocol === 'postgresql:';
  } catch {
    return false;
  }
}

export function parseEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  const result = baseEnvSchema.safeParse(raw);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const parsed = result.data;
  const isProd = parsed.NODE_ENV === 'production';
  const errors: string[] = [];

  const databaseUrl =
    parsed.DATABASE_URL && parsed.DATABASE_URL.length > 0
      ? parsed.DATABASE_URL
      : isProd
        ? ''
        : DEV_DEFAULT_DATABASE_URL;

  if (!databaseUrl) {
    errors.push('DATABASE_URL is required in production');
  } else if (!isPostgresUrl(databaseUrl)) {
    errors.push('DATABASE_URL must be a valid postgres:// or postgresql:// URL');
  }

  const sessionSecret =
    parsed.SESSION_SECRET !== undefined && parsed.SESSION_SECRET.length > 0
      ? parsed.SESSION_SECRET
      : isProd
        ? ''
        : DEV_DEFAULT_SESSION_SECRET;

  if (!sessionSecret) {
    errors.push('SESSION_SECRET is required in production');
  } else if (sessionSecret.length < 32) {
    errors.push('SESSION_SECRET must be at least 32 characters long');
  }

  const allowedOrigins = parsed.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  if (allowedOrigins.length === 0) {
    errors.push('CORS_ORIGIN must include at least one allowed origin');
  } else if (isProd && allowedOrigins.includes('*')) {
    errors.push('CORS_ORIGIN must not use wildcard "*" in production');
  }

  let cookieSecure: boolean;
  try {
    cookieSecure = parseBooleanString(parsed.COOKIE_SECURE, isProd);
  } catch (err) {
    errors.push(err instanceof Error ? err.message : 'Invalid COOKIE_SECURE value');
    cookieSecure = isProd;
  }

  if (errors.length > 0) {
    throw new Error(`Invalid environment configuration: ${errors.join('; ')}`);
  }

  return {
    NODE_ENV: parsed.NODE_ENV,
    LOG_LEVEL: parsed.LOG_LEVEL,
    API_HOST: parsed.API_HOST,
    API_PORT: parsed.API_PORT,
    CORS_ORIGIN: parsed.CORS_ORIGIN,
    ALLOWED_ORIGINS: allowedOrigins,
    DATABASE_URL: databaseUrl,
    DB_POOL_MAX: parsed.DB_POOL_MAX,
    SESSION_SECRET: sessionSecret,
    SESSION_IDLE_MINUTES: parsed.SESSION_IDLE_MINUTES,
    COOKIE_SECURE: cookieSecure,
    HOSPITAL_CODE: parsed.HOSPITAL_CODE,
    HOSPITAL_NAME: parsed.HOSPITAL_NAME,
    HOSPITAL_TIMEZONE: parsed.HOSPITAL_TIMEZONE,
    EMERGENCY_HOTLINE: parsed.EMERGENCY_HOTLINE,
  };
}

let cachedEnv: AppEnv | undefined;

export function loadEnv(): AppEnv {
  if (!cachedEnv) {
    cachedEnv = parseEnv(process.env);
  }
  return cachedEnv;
}
