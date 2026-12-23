import type { Appointment } from '@/types/healthcare';

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateReadable(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return isoDate;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function generateReference(prefix = 'VC'): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `${prefix}-${num}`;
}

export function downloadCalendarInvite(apt: Appointment): void {
  const scheduledDate = new Date(apt.scheduledAt);
  const timeStart = scheduledDate.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const timeEnd = new Date(scheduledDate.getTime() + apt.durationMinutes * 60000).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//VitalCare Clinic//Appointment//EN',
    'BEGIN:VEVENT',
    `UID:${apt.reference}@vitalcareclinic.com`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`,
    `DTSTART:${timeStart}`,
    `DTEND:${timeEnd}`,
    `SUMMARY:${apt.serviceTitle} - ${apt.doctorName}`,
    `DESCRIPTION:Booking Ref: ${apt.reference}\\nVisit Type: ${apt.visitType}\\nTime: ${scheduledDate.toLocaleTimeString()}\\nNotes: ${apt.notes || 'None'}`,
    `LOCATION:${apt.locationName}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `vitalcare-${apt.reference.toLowerCase()}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() || '')
    .join('') || 'VC';
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export function getTodayISO(): string {
  return new Date().toISOString().split('T')[0];
}
