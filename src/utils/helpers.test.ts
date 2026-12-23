import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { formatCurrency, formatDateReadable, generateReference, getInitials, cn, downloadCalendarInvite } from './helpers';
import type { Appointment } from '@/types/healthcare';

describe('formatCurrency', () => {
  it('formats whole numbers correctly', () => {
    expect(formatCurrency(89)).toBe('$89');
  });

  it('formats large numbers with commas', () => {
    expect(formatCurrency(1250)).toBe('$1,250');
  });

  it('handles zero', () => {
    expect(formatCurrency(0)).toBe('$0');
  });
});

describe('formatDateReadable', () => {
  it('formats ISO date correctly', () => {
    const result = formatDateReadable('2026-01-15');
    expect(result).toMatch(/Jan 15, 2026/);
  });

  it('handles invalid dates gracefully', () => {
    expect(formatDateReadable('invalid')).toBe('invalid');
  });
});

describe('generateReference', () => {
  it('generates reference with default prefix', () => {
    const ref = generateReference();
    expect(ref).toMatch(/^VC-\d{6}$/);
  });

  it('generates reference with custom prefix', () => {
    const ref = generateReference('ER');
    expect(ref).toMatch(/^ER-\d{6}$/);
  });

  it('generates unique references', () => {
    const refs = new Set();
    for (let i = 0; i < 100; i++) {
      refs.add(generateReference());
    }
    expect(refs.size).toBe(100);
  });
});

describe('getInitials', () => {
  it('returns first two initials', () => {
    expect(getInitials('Aarav Sharma')).toBe('AS');
  });

  it('handles single name', () => {
    expect(getInitials('John')).toBe('J');
  });

  it('handles extra whitespace', () => {
    expect(getInitials('  Jane   Doe  ')).toBe('JD');
  });

  it('handles empty string', () => {
    expect(getInitials('')).toBe('VC');
  });
});

describe('cn', () => {
  it('joins class names', () => {
    expect(cn('a', 'b', 'c')).toBe('a b c');
  });

  it('filters falsy values', () => {
    expect(cn('a', false && 'b', null, undefined, 'c')).toBe('a c');
  });
});

describe('downloadCalendarInvite', () => {
  const appointment: Appointment = {
    id: 'apt-123',
    reference: 'VC-123456',
    patientId: 'patient-1',
    patientName: 'Test User',
    patientEmail: 'test@example.com',
    patientPhone: '+15551234567',
    serviceSlug: 'general-checkup',
    serviceTitle: 'General Checkup',
    doctorId: 'doc-1',
    doctorName: 'Dr. Test',
    doctorSpecialty: 'Primary Care',
    visitType: 'in-person',
    scheduledAt: '2026-01-15T10:00:00.000Z',
    durationMinutes: 30,
    status: 'scheduled',
    notes: 'Test appointment',
    fee: 89,
    locationId: 'loc-1',
    locationName: 'VitalCare Clinic',
    createdAt: '2026-01-10T00:00:00.000Z',
    updatedAt: '2026-01-10T00:00:00.000Z',
    remindersSent: [],
  };

  let originalCreateElement: typeof document.createElement;
  let originalAppendChild: typeof document.body.appendChild;
  let originalRemoveChild: typeof document.body.removeChild;
  let originalClick: typeof HTMLAnchorElement.prototype.click;
  let originalCreateObjectURL: typeof URL.createObjectURL;
  let originalRevokeObjectURL: typeof URL.revokeObjectURL;

  let createdLink: HTMLAnchorElement | null = null;
  let blobUrl = '';

  beforeEach(() => {
    originalCreateElement = document.createElement;
    originalAppendChild = document.body.appendChild;
    originalRemoveChild = document.body.removeChild;
    originalClick = HTMLAnchorElement.prototype.click;
    originalCreateObjectURL = URL.createObjectURL;
    originalRevokeObjectURL = URL.revokeObjectURL;

    createdLink = null;
    blobUrl = '';
  });

  afterEach(() => {
    document.createElement = originalCreateElement;
    document.body.appendChild = originalAppendChild;
    document.body.removeChild = originalRemoveChild;
    HTMLAnchorElement.prototype.click = originalClick;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('creates valid ICS content', () => {
    document.createElement = vi.fn((tag: string) => {
      if (tag === 'a') {
        createdLink = originalCreateElement.call(document, 'a') as HTMLAnchorElement;
        return createdLink;
      }
      return originalCreateElement.call(document, tag);
    });

    HTMLAnchorElement.prototype.click = vi.fn();
    document.body.appendChild = vi.fn();
    document.body.removeChild = vi.fn();
    URL.createObjectURL = vi.fn((_blob: Blob) => {
      blobUrl = 'blob:test';
      return blobUrl;
    });
    URL.revokeObjectURL = vi.fn();

    downloadCalendarInvite(appointment);

    expect(createdLink).not.toBeNull();
    expect(createdLink?.download).toBe('vitalcare-vc-123456.ics');
    expect(URL.createObjectURL).toHaveBeenCalled();
  });
});