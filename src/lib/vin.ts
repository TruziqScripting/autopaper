import { humanizeRdwName, normalizeVin } from './format';
import type { Vehicle } from '../types';

export interface VinDecode {
  vehicle: Partial<Pick<Vehicle, 'merk' | 'model' | 'bouwjaar' | 'brandstof'>>;
  message: string;
  tone: 'ok' | 'warn';
}

const YEAR_CODE: Record<string, number> = {
  A: 1980, B: 1981, C: 1982, D: 1983, E: 1984, F: 1985, G: 1986, H: 1987,
  J: 1988, K: 1989, L: 1990, M: 1991, N: 1992, P: 1993, R: 1994, S: 1995,
  T: 1996, V: 1997, W: 1998, X: 1999, Y: 2000,
  '1': 2001, '2': 2002, '3': 2003, '4': 2004, '5': 2005,
  '6': 2006, '7': 2007, '8': 2008, '9': 2009,
};

const WMI_MAKE: Record<string, string> = {
  WVW: 'Volkswagen', WV1: 'Volkswagen', WV2: 'Volkswagen', WVG: 'Volkswagen',
  '1VW': 'Volkswagen', '3VW': 'Volkswagen', '9BW': 'Volkswagen',
  WAU: 'Audi', TRU: 'Audi', WA1: 'Audi',
  WBA: 'BMW', WBS: 'BMW', WBY: 'BMW', '4US': 'BMW', '5UX': 'BMW', '5YM': 'BMW',
  WMW: 'MINI',
  WDB: 'Mercedes-Benz', WDD: 'Mercedes-Benz', WDC: 'Mercedes-Benz', WDF: 'Mercedes-Benz',
  W1K: 'Mercedes-Benz', W1N: 'Mercedes-Benz', W1V: 'Mercedes-Benz', '4JG': 'Mercedes-Benz',
  WME: 'Smart',
  W0L: 'Opel', W0V: 'Opel',
  VF1: 'Renault', VF3: 'Peugeot', VF7: 'Citroën', UU1: 'Dacia',
  ZFA: 'Fiat', ZAR: 'Alfa Romeo', ZFF: 'Ferrari', ZHW: 'Lamborghini', ZAM: 'Maserati',
  TMB: 'Škoda', VSS: 'SEAT',
  WP0: 'Porsche', WP1: 'Porsche',
  YV1: 'Volvo', YV4: 'Volvo', LYV: 'Volvo',
  SAL: 'Land Rover', SAJ: 'Jaguar', SAD: 'Jaguar',
  WF0: 'Ford', '1FA': 'Ford', '1FT': 'Ford', '1FM': 'Ford',
  SJN: 'Nissan', JN1: 'Nissan', '1N4': 'Nissan', '3N1': 'Nissan',
  NMT: 'Toyota', SB1: 'Toyota', JTD: 'Toyota', JT2: 'Toyota', JTE: 'Toyota', '4T1': 'Toyota', '2T1': 'Toyota',
  JHM: 'Honda', JHL: 'Honda', '1HG': 'Honda', '2HG': 'Honda',
  JMZ: 'Mazda', JM1: 'Mazda',
  KMH: 'Hyundai', TMA: 'Hyundai', '5NP': 'Hyundai',
  KNA: 'Kia', KND: 'Kia', U5Y: 'Kia',
  JMB: 'Mitsubishi', JA4: 'Mitsubishi',
  TSM: 'Suzuki', JSA: 'Suzuki',
  '5YJ': 'Tesla', '7SA': 'Tesla', LRW: 'Tesla',
  WMA: 'MAN',
};

const MAKE_DISPLAY: Record<string, string> = {
  BMW: 'BMW',
  MINI: 'MINI',
  SEAT: 'SEAT',
  MAN: 'MAN',
  'ALFA ROMEO': 'Alfa Romeo',
  'MERCEDES-BENZ': 'Mercedes-Benz',
  'MERCEDES BENZ': 'Mercedes-Benz',
  'LAND ROVER': 'Land Rover',
  'ROLLS-ROYCE': 'Rolls-Royce',
  'ROLLS ROYCE': 'Rolls-Royce',
  VOLKSWAGEN: 'Volkswagen',
  VW: 'Volkswagen',
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function useful(value: unknown): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const trimmed = String(value).trim();
  if (!trimmed || /^(not applicable|n\/a|null|undefined|0)$/i.test(trimmed)) return '';
  return trimmed;
}

function presentMake(value: string): string {
  const upper = value.trim().toUpperCase();
  if (!upper || /not applicable/.test(upper)) return '';
  if (MAKE_DISPLAY[upper]) return MAKE_DISPLAY[upper];
  for (const [needle, label] of Object.entries(MAKE_DISPLAY)) {
    if (upper.includes(needle)) return label;
  }
  return humanizeRdwName(value);
}

function presentModel(value: string): string {
  const cleaned = useful(value);
  if (!cleaned) return '';
  if (cleaned === cleaned.toUpperCase()) return humanizeRdwName(cleaned);
  return cleaned;
}

export function vinModelYear(vin: string, now = new Date()): string {
  if (vin.length < 10) return '';
  const base = YEAR_CODE[vin.toUpperCase()[9] ?? ''];
  if (!base) return '';
  const limit = now.getFullYear() + 1;
  let year = base;
  if (year + 30 <= limit) year += 30;
  if (year > limit) return '';
  return String(year);
}

export function makeFromWmi(vin: string): string {
  return WMI_MAKE[vin.slice(0, 3).toUpperCase()] ?? '';
}

function mapFuel(primary: string, electric: string): string {
  const fuel = primary.toLowerCase();
  const level = electric.toLowerCase();
  if ((!fuel && !level) || /not applicable/.test(fuel)) return '';
  const plug = level.includes('plug-in') || level.includes('phev');
  const hybrid = plug || level.includes('hev') || level.includes('hybrid') || fuel.includes('hybrid');
  const diesel = fuel.includes('diesel');
  if (plug && diesel) return 'Hybride (diesel/elektrisch)';
  if (plug) return 'Plug-in hybride';
  if (hybrid && diesel) return 'Hybride (diesel/elektrisch)';
  if (hybrid && (fuel.includes('gasoline') || fuel.includes('petrol'))) return 'Hybride (benzine/elektrisch)';
  if (hybrid) return 'Hybride';
  if (level.includes('bev') || fuel.includes('electric')) return 'Elektrisch';
  if (fuel.includes('hydrogen') || fuel.includes('fuel cell')) return 'Waterstof';
  if (diesel) return 'Diesel';
  if (fuel.includes('gasoline') || fuel.includes('petrol') || fuel.includes('ethanol') || fuel.includes('flex')) return 'Benzine';
  if (fuel.includes('lpg') || fuel.includes('propane')) return 'LPG';
  if (fuel.includes('natural gas') || fuel.includes('cng') || fuel.includes('lng')) return 'CNG';
  return '';
}

function fallbackFromVin(vin: string): Partial<Pick<Vehicle, 'merk' | 'bouwjaar'>> {
  const result: Partial<Pick<Vehicle, 'merk' | 'bouwjaar'>> = {};
  const merk = makeFromWmi(vin);
  const bouwjaar = vinModelYear(vin);
  if (merk) result.merk = merk;
  if (bouwjaar) result.bouwjaar = bouwjaar;
  return result;
}

function hasAny(vehicle: Partial<Pick<Vehicle, 'merk' | 'model' | 'bouwjaar' | 'brandstof'>>): boolean {
  return Boolean(vehicle.merk || vehicle.model || vehicle.bouwjaar || vehicle.brandstof);
}

function parseNhtsa(payload: unknown): Partial<Pick<Vehicle, 'merk' | 'model' | 'bouwjaar' | 'brandstof'>> {
  const root = asRecord(payload);
  const results = root?.Results;
  const record = Array.isArray(results) ? asRecord(results[0]) : null;
  if (!record) return {};
  const year = useful(record.ModelYear);
  const vehicle: Partial<Pick<Vehicle, 'merk' | 'model' | 'bouwjaar' | 'brandstof'>> = {};
  const merk = presentMake(useful(record.Make) || useful(record.Manufacturer));
  const model = presentModel(useful(record.Model));
  const brandstof = mapFuel(useful(record.FuelTypePrimary), useful(record.ElectrificationLevel));
  if (merk) vehicle.merk = merk;
  if (model) vehicle.model = model;
  if (/^\d{4}$/.test(year)) {
    const numeric = Number(year);
    if (numeric >= 1950 && numeric <= new Date().getFullYear() + 1) vehicle.bouwjaar = year;
  }
  if (brandstof) vehicle.brandstof = brandstof;
  return vehicle;
}

function messageFor(vehicle: Partial<Pick<Vehicle, 'merk' | 'model' | 'bouwjaar' | 'brandstof'>>, source: 'api' | 'offline' | 'local'): { message: string; tone: 'ok' | 'warn' } {
  if (source === 'offline') {
    return {
      tone: 'warn',
      message: 'De VIN-database is niet bereikbaar. Merk en bouwjaar zijn afgeleid uit het chassisnummer. Controleer ze voor gebruik.',
    };
  }
  if (source === 'local') {
    return {
      tone: 'warn',
      message: 'Geen volledige treffer in de VIN-database. Merk en bouwjaar zijn afgeleid uit het chassisnummer. Controleer ze voor gebruik.',
    };
  }
  const missing = (['merk', 'model', 'bouwjaar', 'brandstof'] as const).filter((key) => !vehicle[key]);
  if (missing.length === 0) {
    return {
      tone: 'ok',
      message: 'Gegevens overgenomen. Controleer merk, model, bouwjaar en brandstof voor gebruik.',
    };
  }
  const list = missing.length === 1
    ? missing[0]
    : `${missing.slice(0, -1).join(', ')} en ${missing[missing.length - 1]}`;
  return {
    tone: 'ok',
    message: `Gegevens deels overgenomen. Niet gevonden: ${list}. Controleer de gegevens voor gebruik.`,
  };
}

function isAbort(error: unknown): boolean {
  return (error instanceof DOMException && error.name === 'AbortError')
    || (error instanceof Error && error.name === 'AbortError');
}

export async function decodeVin(vin: string): Promise<VinDecode> {
  const clean = normalizeVin(vin);
  if (clean.length < 10) {
    throw new Error('Vul minstens 10 tekens in. Een standaard VIN heeft 17 tekens; een korter chassisnummer kunt u zelf aanvullen.');
  }

  const fallback = fallbackFromVin(clean);
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 12000);
  let api: Partial<Pick<Vehicle, 'merk' | 'model' | 'bouwjaar' | 'brandstof'>> | null = null;
  let failure: 'timeout' | 'network' | null = null;

  try {
    try {
      const response = await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${encodeURIComponent(clean)}?format=json`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        failure = 'network';
      } else {
        api = parseNhtsa(await response.json());
      }
    } catch (error) {
      failure = isAbort(error) ? 'timeout' : 'network';
    }
  } finally {
    window.clearTimeout(timer);
  }

  const apiHit = Boolean(api && hasAny(api));
  const vehicle: Partial<Pick<Vehicle, 'merk' | 'model' | 'bouwjaar' | 'brandstof'>> = {
    merk: api?.merk || fallback.merk,
    model: api?.model,
    bouwjaar: api?.bouwjaar || fallback.bouwjaar,
    brandstof: api?.brandstof,
  };
  if (!vehicle.merk) delete vehicle.merk;
  if (!vehicle.model) delete vehicle.model;
  if (!vehicle.bouwjaar) delete vehicle.bouwjaar;
  if (!vehicle.brandstof) delete vehicle.brandstof;

  if (!hasAny(vehicle)) {
    if (failure === 'timeout') {
      throw new Error('De VIN-database reageerde niet op tijd. Controleer uw verbinding en probeer het opnieuw.');
    }
    if (failure) {
      throw new Error('De VIN-database is niet bereikbaar. Controleer uw internetverbinding of vul de gegevens zelf in.');
    }
    throw new Error('Geen voertuiggegevens gevonden voor dit chassisnummer.');
  }

  const source = apiHit ? 'api' : failure ? 'offline' : 'local';
  const { message, tone } = messageFor(vehicle, source);
  return { vehicle, message, tone };
}
