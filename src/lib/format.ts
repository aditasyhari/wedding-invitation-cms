const MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

const ATTENDANCE_LABELS: Record<string, string> = {
  hadir: 'Hadir',
  tidak_hadir: 'Tidak hadir',
  ragu: 'Masih ragu',
};

export function parseDateOnly(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || !month || !day) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

export function formatIndonesianDate(value: string, includeWeekday = true): string {
  const date = parseDateOnly(value);
  if (!date) return value;

  const weekday = DAYS[date.getUTCDay()];
  const formatted = `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
  return includeWeekday ? `${weekday}, ${formatted}` : formatted;
}

export function formatIndonesianDateShort(value: string): string {
  return formatIndonesianDate(value, false);
}

export function formatTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(date);
}

export function parseTimeRange(value: string): { startHour: number; startMinute: number; endHour: number; endMinute: number } {
  const matches = value.match(/(\d{1,2})[.:](\d{2})/g);
  const fallback = { startHour: 8, startMinute: 0, endHour: 12, endMinute: 0 };
  if (!matches || matches.length === 0) return fallback;

  const parse = (token: string) => {
    const [hour, minute] = token.split(/[.:]/).map((part) => Number.parseInt(part, 10));
    return { hour: Number.isFinite(hour) ? hour : 0, minute: Number.isFinite(minute) ? minute : 0 };
  };

  const start = parse(matches[0]);
  const end = matches[1] ? parse(matches[1]) : { hour: start.hour + 4, minute: start.minute };

  return {
    startHour: start.hour,
    startMinute: start.minute,
    endHour: end.hour,
    endMinute: end.minute,
  };
}

/** Returns an ISO string anchored to Jakarta time (UTC+7) for countdowns and calendars. */
export function eventStartIso(dateValue: string, timeValue: string): string {
  const date = parseDateOnly(dateValue);
  if (!date) return new Date().toISOString();
  const { startHour, startMinute } = parseTimeRange(timeValue);
  const utcMillis = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
    Math.max(0, startHour - 7),
    startMinute,
    0,
  );
  return new Date(utcMillis).toISOString();
}

export function eventEndIso(dateValue: string, timeValue: string): string {
  const date = parseDateOnly(dateValue);
  if (!date) return new Date().toISOString();
  const { endHour, endMinute } = parseTimeRange(timeValue);
  const utcMillis = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
    Math.max(0, endHour - 7),
    endMinute,
    0,
  );
  return new Date(utcMillis).toISOString();
}

export function initials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .split(/\s+/)
    .filter((word) => word.length > 0);
  if (words.length === 0) return 'SR';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

export function firstName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts[0] ?? name;
}

export function normalizePhone(phone: string | null | undefined): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function slugifyGuest(name: string): string {
  const base = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base.length > 0 ? base : 'tamu';
}

export function slugSuffix(): string {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return values[0].toString(36).slice(0, 5);
}

export function attendanceLabel(attendance: string): string {
  return ATTENDANCE_LABELS[attendance] ?? 'Masih ragu';
}

export function applyWhatsAppTemplate(
  template: string,
  values: {
    nama: string;
    mempelai: string;
    tanggal: string;
    lokasi: string;
    link: string;
  },
): string {
  return template
    .replaceAll('{nama}', values.nama)
    .replaceAll('{mempelai}', values.mempelai)
    .replaceAll('{tanggal}', values.tanggal)
    .replaceAll('{lokasi}', values.lokasi)
    .replaceAll('{link}', values.link);
}

export function sanitizeGuestName(value: string | null): string {
  if (!value) return '';
  return value
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
    .replace(/[\uD800-\uDBFF]$/, '')
    .trim();
}

export function sanitizeWishMessage(value: unknown, maxLength = 500): string {
  if (typeof value !== 'string') return '';
  const cleaned = value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
  return cleaned.replace(/[\uD800-\uDBFF]$/, '').trim();
}

export function formatIcsDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function escapeCsvValue(value: string | number | boolean | null | undefined): string {
  let raw = value === null || value === undefined ? '' : String(value);
  // Prevent spreadsheet apps from evaluating guest-supplied text as a formula.
  if (/^[=+\-@\t\r]/.test(raw)) raw = `'${raw}`;
  if (/["\n\r,;]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}
