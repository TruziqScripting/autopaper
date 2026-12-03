import { formatDate, humanizeRdwName, normalizeKenteken } from './format';
import type { Vehicle } from '../types';

export interface RdwLookup {
  vehicle: Partial<Vehicle>;
  fuelNote: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';
}

function rdwDateToISO(value: unknown): string {
  const raw = text(value);
  if (/^\d{8}$/.test(raw)) return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  return '';
}

function mapFuel(records: unknown): { fuel: string; failed: boolean } {
  if (!Array.isArray(records)) return { fuel: '', failed: true };
  const names = records
    .map((record) => text(asRecord(record)?.brandstof_omschrijving))
    .filter(Boolean);
  const lower = names.map((name) => name.toLowerCase());
  const has = (needle: string) => lower.some((name) => name.includes(needle));
  if (has('elektriciteit') && has('benzine')) return { fuel: 'Hybride (benzine/elektrisch)', failed: false };
  if (has('elektriciteit') && has('diesel')) return { fuel: 'Hybride (diesel/elektrisch)', failed: false };
  if (has('elektriciteit')) return { fuel: 'Elektrisch', failed: false };
  if (has('waterstof')) return { fuel: 'Waterstof', failed: false };
  if (has('benzine')) return { fuel: 'Benzine', failed: false };
  if (has('diesel')) return { fuel: 'Diesel', failed: false };
  if (has('lpg')) return { fuel: 'LPG', failed: false };
  if (has('cng') || has('aardgas')) return { fuel: 'CNG', failed: false };
  if (names.length === 0) return { fuel: '', failed: false };
  return { fuel: names.join(' / '), failed: false };
}

function mapColor(record: Record<string, unknown>): string {
  const first = humanizeRdwName(text(record.eerste_kleur));
  const secondRaw = text(record.tweede_kleur);
  const second = humanizeRdwName(secondRaw);
  const ignore = /niet geregistreerd|n\.v\.t|onbekend/i;
  if (!first) return '';
  if (!second || ignore.test(secondRaw) || second.toLowerCase() === first.toLowerCase()) return first;
  return `${first} / ${second}`;
}

export async function lookupRdw(kenteken: string): Promise<RdwLookup> {
  const plate = normalizeKenteken(kenteken);
  if (plate.length < 4) {
    throw new Error('Vul eerst een geldig kenteken in.');
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 12000);

  try {
    let response: Response;
    try {
      response = await fetch(`https://opendata.rdw.nl/resource/m9d7-ebf2.json?kenteken=${encodeURIComponent(plate)}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new Error('RDW reageerde niet op tijd. Controleer uw verbinding en probeer het opnieuw.');
      }
      throw new Error('RDW is niet bereikbaar. Controleer uw internetverbinding.');
    }

    if (!response.ok) {
      throw new Error('RDW gaf een foutmelding terug. Probeer het later opnieuw.');
    }

    const payload: unknown = await response.json();
    if (!Array.isArray(payload) || payload.length === 0) {
      throw new Error('Geen voertuig gevonden voor dit kenteken.');
    }

    const record = asRecord(payload[0]);
    if (!record) throw new Error('Geen voertuig gevonden voor dit kenteken.');

    const firstAdmission = rdwDateToISO(record.datum_eerste_toelating || record.datum_eerste_toelating_dt);
    const apk = rdwDateToISO(record.vervaldatum_apk || record.vervaldatum_apk_dt);

    let fuel = '';
    let fuelNote = '';
    try {
      const fuelResponse = await fetch(`https://opendata.rdw.nl/resource/8ys7-d773.json?kenteken=${encodeURIComponent(plate)}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (fuelResponse.ok) {
        const mapped = mapFuel(await fuelResponse.json());
        fuel = mapped.fuel;
        if (mapped.failed) fuelNote = 'Brandstof kon niet worden gelezen.';
      } else {
        fuelNote = 'Brandstof kon niet worden opgehaald.';
      }
    } catch {
      fuelNote = 'Brandstof kon niet worden opgehaald.';
    }

    const vehicle: Partial<Vehicle> = {
      kenteken: plate,
      merk: humanizeRdwName(text(record.merk)),
      model: humanizeRdwName(text(record.handelsbenaming)),
      bouwjaar: firstAdmission.slice(0, 4),
      kleur: mapColor(record),
      apkVervaldatum: apk,
    };
    if (fuel) vehicle.brandstof = fuel;

    if (apk && formatDate(apk) === '') {
      delete vehicle.apkVervaldatum;
    }

    return { vehicle, fuelNote };
  } finally {
    window.clearTimeout(timer);
  }
}
