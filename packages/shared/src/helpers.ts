import {
  CRITICAL_VITALS_THRESHOLDS,
  DEFAULT_TIMEZONE,
} from './constants.js';

export interface CriticalVitalsInput {
  systolic?: number | undefined;
  diastolic?: number | undefined;
  pulse?: number | undefined;
  spo2?: number | undefined;
  tempF?: number | undefined;
  weightKg?: number | undefined;
  heightCm?: number | undefined;
  respiratoryRate?: number | undefined;
}

const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const IST_DATE_TIME_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  timeZone: DEFAULT_TIMEZONE,
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

const IST_DATE_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  timeZone: DEFAULT_TIMEZONE,
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const INDIAN_MOBILE_10_REGEX = /^[6-9]\d{9}$/;

function parseValidDate(isoUtc: string): Date {
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Invalid ISO date string: "${isoUtc}"`);
  }
  return date;
}

export function formatInr(amount: number): string {
  if (!Number.isFinite(amount)) {
    throw new RangeError(`Invalid INR amount: ${String(amount)}`);
  }
  return INR_FORMATTER.format(amount);
}

export function formatIstDateTime(isoUtc: string): string {
  return IST_DATE_TIME_FORMATTER.format(parseValidDate(isoUtc));
}

export function formatIstDate(isoUtc: string): string {
  return IST_DATE_FORMATTER.format(parseValidDate(isoUtc));
}

export function normalizeIndianPhone(input: string): string | null {
  const cleaned = input.replace(/[\s\-().]/g, '');
  let national = '';

  if (cleaned.startsWith('+91')) {
    national = cleaned.slice(3);
  } else if (cleaned.length === 12 && cleaned.startsWith('91')) {
    national = cleaned.slice(2);
  } else if (cleaned.length === 11 && cleaned.startsWith('0')) {
    national = cleaned.slice(1);
  } else {
    national = cleaned;
  }

  if (!INDIAN_MOBILE_10_REGEX.test(national)) {
    return null;
  }

  return `+91${national}`;
}

export function maskPhoneLast4(phone: string): string {
  const normalized = normalizeIndianPhone(phone);
  const digits = normalized
    ? normalized.slice(3)
    : phone.replace(/\D/g, '');
  const last4 = digits.slice(-4);
  return `${'\u2022'.repeat(6)}${last4}`;
}

export function formatUhid(prefix: string, seq: number): string {
  const trimmedPrefix = prefix.trim().toUpperCase();
  if (!trimmedPrefix) {
    throw new RangeError('UHID prefix must be non-empty');
  }
  if (!Number.isInteger(seq) || seq < 0) {
    throw new RangeError(`UHID sequence must be a non-negative integer: ${String(seq)}`);
  }
  return `${trimmedPrefix}-${String(seq).padStart(6, '0')}`;
}

export function formatReceiptNumber(
  prefix: string,
  year: number,
  seq: number,
): string {
  const trimmedPrefix = prefix.trim().toUpperCase();
  if (!trimmedPrefix) {
    throw new RangeError('Receipt prefix must be non-empty');
  }
  if (!Number.isInteger(year) || year < 1000 || year > 9999) {
    throw new RangeError(`Receipt year must be a 4-digit integer: ${String(year)}`);
  }
  if (!Number.isInteger(seq) || seq < 0) {
    throw new RangeError(`Receipt sequence must be a non-negative integer: ${String(seq)}`);
  }
  return `${trimmedPrefix}-${year}-${String(seq).padStart(4, '0')}`;
}

export function evaluateCriticalVitals(vitals: CriticalVitalsInput): string[] {
  const warnings: string[] = [];
  const t = CRITICAL_VITALS_THRESHOLDS;

  if (vitals.systolic !== undefined) {
    if (vitals.systolic >= t.systolicHigh) {
      warnings.push(
        `Critical high systolic BP: ${vitals.systolic} mmHg (threshold >= ${t.systolicHigh})`,
      );
    } else if (vitals.systolic <= t.systolicLow) {
      warnings.push(
        `Critical low systolic BP: ${vitals.systolic} mmHg (threshold <= ${t.systolicLow})`,
      );
    }
  }

  if (vitals.diastolic !== undefined && vitals.diastolic >= t.diastolicHigh) {
    warnings.push(
      `Critical high diastolic BP: ${vitals.diastolic} mmHg (threshold >= ${t.diastolicHigh})`,
    );
  }

  if (vitals.spo2 !== undefined && vitals.spo2 <= t.spo2Low) {
    warnings.push(
      `Critical low SpO2: ${vitals.spo2}% (threshold <= ${t.spo2Low}%)`,
    );
  }

  if (vitals.tempF !== undefined && vitals.tempF >= t.tempHighF) {
    warnings.push(
      `Critical high temperature: ${vitals.tempF} °F (threshold >= ${t.tempHighF} °F)`,
    );
  }

  if (vitals.pulse !== undefined) {
    if (vitals.pulse >= t.pulseHigh) {
      warnings.push(
        `Critical high pulse: ${vitals.pulse} bpm (threshold >= ${t.pulseHigh})`,
      );
    } else if (vitals.pulse <= t.pulseLow) {
      warnings.push(
        `Critical low pulse: ${vitals.pulse} bpm (threshold <= ${t.pulseLow})`,
      );
    }
  }

  return warnings;
}

export function maskTokenBoardLabel(fullName: string, uhid: string): string {
  const initial = fullName.trim().charAt(0).toUpperCase() || '?';
  const tail = uhid.split('-').pop()?.replace(/[^A-Za-z0-9]/g, '') ?? '';
  const suffix = tail ? tail.slice(-4).padStart(Math.min(4, Math.max(tail.length, 4)), '0') : '0000';
  return `${initial}. ••••${suffix}`;
}

export function buildWhatsAppLink(
  phone: string,
  message: string,
): string | null {
  const normalized = normalizeIndianPhone(phone);
  if (!normalized) {
    return null;
  }
  const waNumber = normalized.slice(1);
  return `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;
}
