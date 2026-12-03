export function todayISO(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(iso: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return todayISO();
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  date.setDate(date.getDate() + days);
  return todayISO(date);
}

export function formatDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return '';
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function formatEuro(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(safe));
  return formatted.replace(/\s/g, ' ');
}

export function formatEuroPlain(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('nl-NL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

/** Accepts Dutch (12.500,00) and plain (12500.50) input. */
export function parseEuroInput(value: string): number {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  let normalized = trimmed.replace(/[^\d,.-]/g, '');
  if (!normalized || normalized === '-' || normalized === ',' || normalized === '.') return 0;
  const negative = normalized.startsWith('-');
  normalized = normalized.replace(/-/g, '');
  if (normalized.includes(',') && normalized.includes('.')) {
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  } else if (normalized.includes(',')) {
    normalized = normalized.replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/\./g, '');
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return 0;
  return negative ? -parsed : parsed;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatKm(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (!digits) return '';
  return `${new Intl.NumberFormat('nl-NL').format(Number(digits))} km`;
}

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '').slice(0, 7);
}

export function normalizeKenteken(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

const SIDECODES: Array<{ test: RegExp; cuts: [number, number] }> = [
  { test: /^[A-Z]{2}\d{4}$/, cuts: [2, 4] },
  { test: /^\d{4}[A-Z]{2}$/, cuts: [2, 4] },
  { test: /^\d{2}[A-Z]{2}\d{2}$/, cuts: [2, 4] },
  { test: /^[A-Z]{2}\d{2}[A-Z]{2}$/, cuts: [2, 4] },
  { test: /^[A-Z]{4}\d{2}$/, cuts: [2, 4] },
  { test: /^\d{2}[A-Z]{4}$/, cuts: [2, 4] },
  { test: /^\d{2}[A-Z]{3}\d$/, cuts: [2, 5] },
  { test: /^\d[A-Z]{3}\d{2}$/, cuts: [1, 4] },
  { test: /^[A-Z]{2}\d{3}[A-Z]$/, cuts: [2, 5] },
  { test: /^[A-Z]\d{3}[A-Z]{2}$/, cuts: [1, 4] },
  { test: /^[A-Z]{3}\d{2}[A-Z]$/, cuts: [3, 5] },
  { test: /^[A-Z]\d{2}[A-Z]{3}$/, cuts: [1, 3] },
  { test: /^\d[A-Z]{2}\d{3}$/, cuts: [1, 3] },
  { test: /^\d{3}[A-Z]{2}\d$/, cuts: [3, 5] },
];

export function formatKenteken(input: string): string {
  const raw = normalizeKenteken(input);
  if (raw.length < 6) return raw;
  for (const side of SIDECODES) {
    if (side.test.test(raw)) {
      const [a, b] = side.cuts;
      return `${raw.slice(0, a)}-${raw.slice(a, b)}-${raw.slice(b)}`;
    }
  }
  return raw;
}

/** EU plates keep their own spaces and hyphens; Dutch sidecode dashes are not applied. */
export function formatEuKenteken(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9 -]/g, '')
    .replace(/ {2,}/g, ' ')
    .replace(/-{2,}/g, '-')
    .slice(0, 16);
}

/** Dutch sidecodes for 1–6 characters. Longer plates stay intact instead of being cut to BAB123. */
export function displayNlKenteken(input: string): string {
  const compact = compactId(input);
  if (compact.length > 6) return formatEuKenteken(input).trim();
  return formatKenteken(input);
}

export function normalizeVin(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
}

export function formatVin(input: string): string {
  return normalizeVin(input).slice(0, 17);
}

export function compactId(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function formatIban(input: string): string {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 34);
  return raw.replace(/(.{4})/g, '$1 ').trim();
}

export function formatPostcode(input: string): string {
  const raw = input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (raw.length <= 4) return raw;
  return `${raw.slice(0, 4)} ${raw.slice(4)}`;
}

export function formatBtw(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 14);
}

const RDW_KEEP_UPPER = new Set([
  'TFSI', 'TSI', 'TDI', 'GTI', 'GTE', 'CDI', 'HDI', 'V6', 'V8', 'V12', 'LPG', 'CNG',
  'EV', 'PHEV', 'BMW', 'VW', 'MG', 'BYD', 'DS', 'AMG', 'GDI', 'MPI', 'CRDI', 'TGI',
  'MHEV', 'HEV', 'LED', 'ABS', 'ESP', 'TSI', 'GPF', 'XL', 'GLA', 'GLB', 'GLC', 'GLE',
  'GLS', 'RS', 'ST', 'XR', 'GT', 'SXT',
]);

export function humanizeRdwName(value: string): string {
  const raw = value.trim();
  if (!raw) return '';
  return raw
    .split(/(\s+|-)/)
    .map((part) => {
      if (!part || /^\s+$/.test(part) || part === '-') return part;
      const upper = part.toUpperCase();
      if (RDW_KEEP_UPPER.has(upper) || /\d/.test(part)) return upper;
      const lower = upper.toLowerCase();
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join('');
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AP';
  const skip = new Set(['de', 'het', 'van', 'der', 'den', 'ten', 'ter', 'en', 'bv', 'nv']);
  const significant = parts.filter((part) => !skip.has(part.toLowerCase().replace(/\./g, '')));
  const use = significant.length >= 2 ? significant : parts;
  const first = use[0]?.[0] ?? 'A';
  const second = use[1]?.[0] ?? use[0]?.[1] ?? 'P';
  return `${first}${second}`.toUpperCase();
}

export function joinParts(parts: Array<string | undefined | null>, separator = ' · '): string {
  return parts.map((part) => part?.trim()).filter(Boolean).join(separator);
}

export function clampDays(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return 14;
  return Math.min(365, Math.max(0, Math.round(parsed)));
}
