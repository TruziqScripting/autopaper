import type { AutoDocument, TradeIn, Vehicle, VehicleIdMode } from '../types';
import { compactId, displayNlKenteken, formatEuKenteken, normalizeKenteken } from './format';

export const EU_COUNTRIES = [
  { code: 'DE', name: 'Duitsland' },
  { code: 'BE', name: 'België' },
  { code: 'FR', name: 'Frankrijk' },
  { code: 'LU', name: 'Luxemburg' },
  { code: 'PL', name: 'Polen' },
  { code: 'ES', name: 'Spanje' },
  { code: 'IT', name: 'Italië' },
  { code: 'AT', name: 'Oostenrijk' },
  { code: 'CZ', name: 'Tsjechië' },
  { code: 'DK', name: 'Denemarken' },
  { code: 'SE', name: 'Zweden' },
  { code: 'PT', name: 'Portugal' },
  { code: 'IE', name: 'Ierland' },
  { code: 'HU', name: 'Hongarije' },
  { code: 'RO', name: 'Roemenië' },
  { code: 'BG', name: 'Bulgarije' },
  { code: 'SK', name: 'Slowakije' },
  { code: 'HR', name: 'Kroatië' },
  { code: 'SI', name: 'Slovenië' },
  { code: 'FI', name: 'Finland' },
  { code: 'GR', name: 'Griekenland' },
  { code: 'EU', name: 'Europa (overig)' },
] as const;

export type EuCountryCode = (typeof EU_COUNTRIES)[number]['code'];

const EU_CODES = new Set<string>(EU_COUNTRIES.map((country) => country.code));

export const VEHICLE_ID_MODES: readonly VehicleIdMode[] = ['nl', 'eu', 'vin'];

export const ID_MODE_OPTIONS: Array<{ value: VehicleIdMode; label: string }> = [
  { value: 'nl', label: 'NL-kenteken' },
  { value: 'eu', label: 'EU-kenteken' },
  { value: 'vin', label: 'Chassisnummer' },
];

export function vehicleMode(value: { idMode?: string | null } | null | undefined): VehicleIdMode {
  return value?.idMode === 'eu' || value?.idMode === 'vin' ? value.idMode : 'nl';
}

export function countryCode(value: string | null | undefined): EuCountryCode {
  const code = (value ?? '').trim().toUpperCase();
  return EU_CODES.has(code) ? (code as EuCountryCode) : 'EU';
}

export function vinStatus(value: string): { countLabel: string; hint: string; tone: 'idle' | 'ok' | 'warn' } {
  const vin = value.toUpperCase();
  const illegal = /[IOQ]/.test(vin);
  let tone: 'idle' | 'ok' | 'warn' = 'idle';
  let hint = 'Een standaard VIN heeft 17 tekens. Kortere chassisnummers blijven mogelijk.';
  if (illegal) {
    tone = 'warn';
    hint = 'Een standaard VIN gebruikt geen I, O of Q. U kunt het nummer wel bewaren.';
  } else if (vin.length === 17) {
    tone = 'ok';
    hint = '17 tekens, standaard VIN-formaat.';
  } else if (vin.length > 17) {
    tone = 'warn';
    hint = 'Een standaard VIN heeft 17 tekens. Dit nummer is langer; u kunt het wel bewaren.';
  } else if (vin.length > 0) {
    hint = `${vin.length} van 17 tekens. Kortere chassisnummers blijven mogelijk.`;
  }
  return { countLabel: `${vin.length}/17`, hint, tone };
}

export function hasIdentifier(vehicle: Vehicle): boolean {
  return vehicleMode(vehicle) === 'vin' ? Boolean(vehicle.vin.trim()) : Boolean(vehicle.kenteken.trim());
}

export function vehicleCaption(vehicle: Vehicle): string | null {
  const mode = vehicleMode(vehicle);
  if (mode === 'eu') return `EU-kenteken (${countryCode(vehicle.euCountry)})`;
  if (mode === 'vin') return 'Chassisnummer (VIN)';
  return null;
}

export function missingIdentifier(vehicle: Vehicle): string {
  return vehicleMode(vehicle) === 'vin' ? 'Chassisnummer nog niet ingevuld' : 'Kenteken nog niet ingevuld';
}

export function emptyIdentifier(vehicle: Vehicle): string {
  return vehicleMode(vehicle) === 'vin' ? 'Geen chassisnummer' : 'Geen kenteken';
}

export function identifierDetail(vehicle: Vehicle): string {
  const mode = vehicleMode(vehicle);
  if (mode === 'vin') {
    const vin = vehicle.vin.trim().toUpperCase();
    return vin ? `Chassisnummer ${vin}` : '';
  }
  if (mode === 'eu') {
    const plate = formatEuKenteken(vehicle.kenteken).trim();
    return plate ? `EU-kenteken (${countryCode(vehicle.euCountry)}) ${plate}` : '';
  }
  const plate = displayNlKenteken(vehicle.kenteken);
  return plate ? `Kenteken ${plate}` : '';
}

export function tradeIdentifier(trade: TradeIn): string {
  const mode = vehicleMode(trade);
  if (mode === 'vin') return trade.vin.trim().toUpperCase();
  if (mode === 'eu') {
    const plate = formatEuKenteken(trade.kenteken).trim();
    return plate ? `${countryCode(trade.euCountry)} ${plate}` : '';
  }
  return displayNlKenteken(trade.kenteken);
}

export function tradeMention(trade: TradeIn): string {
  const mode = vehicleMode(trade);
  if (mode === 'vin') {
    const vin = trade.vin.trim().toUpperCase();
    return vin ? `chassisnummer ${vin}` : '';
  }
  if (mode === 'eu') {
    const plate = formatEuKenteken(trade.kenteken).trim();
    return plate ? `EU-kenteken (${countryCode(trade.euCountry)}) ${plate}` : '';
  }
  return displayNlKenteken(trade.kenteken);
}

/** Readable plate or VIN for a PDF filename, keeping Dutch dashes. */
export function filenameToken(vehicle: Vehicle): string {
  const mode = vehicleMode(vehicle);
  if (mode === 'vin') return compactId(vehicle.vin).slice(0, 17);
  if (mode === 'eu') {
    const plate = formatEuKenteken(vehicle.kenteken).trim().replace(/\s+/g, '-');
    return plate ? `${countryCode(vehicle.euCountry)}-${plate}` : '';
  }
  return displayNlKenteken(vehicle.kenteken);
}

export function fileToken(vehicle: Vehicle): string {
  const mode = vehicleMode(vehicle);
  if (mode === 'vin') return compactId(vehicle.vin).slice(0, 17);
  if (mode === 'eu') {
    const plate = compactId(vehicle.kenteken);
    return plate ? `${countryCode(vehicle.euCountry)}${plate}` : '';
  }
  const compact = compactId(vehicle.kenteken);
  return compact.length > 6 ? compact : normalizeKenteken(vehicle.kenteken);
}

export function documentMatchesQuery(doc: AutoDocument, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const haystack = [
    doc.number,
    doc.party.name,
    doc.party.city,
    doc.vehicle.merk,
    doc.vehicle.model,
    doc.vehicle.kenteken,
    doc.vehicle.vin,
    doc.tradeIn.kenteken,
    doc.tradeIn.vin,
    doc.tradeIn.description,
  ].join(' ').toLowerCase();
  if (haystack.includes(needle)) return true;
  const compact = compactId(query);
  if (compact.length < 2) return false;
  return [doc.vehicle.kenteken, doc.vehicle.vin, doc.tradeIn.kenteken, doc.tradeIn.vin]
    .map(compactId)
    .some((token) => token.includes(compact));
}
