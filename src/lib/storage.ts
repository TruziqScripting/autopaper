import type {
  AutoDocument,
  Company,
  Counters,
  CustomerRecord,
  DocumentType,
  IdType,
  LineItem,
  Party,
  PartyKind,
  PaymentMethod,
  Store,
  TradeIn,
  VatMode,
  Vehicle,
} from '../types';
import {
  bumpCounters,
  emptyCompany,
  emptyCounters,
  emptyParty,
  emptyStore,
  emptyTradeIn,
  emptyVehicle,
  STATUS_OPTIONS,
} from './documents';
import { clampDays, formatEuKenteken, normalizeVin } from './format';
import { countryCode, vehicleMode, VEHICLE_ID_MODES } from './vehicleId';

export const STORE_KEY = 'autopaper.store.v1';
export const THEME_KEY = 'autopaper.theme';
export const OWNER_KEY = 'autopaper.owner';

const TYPES: DocumentType[] = ['factuur', 'offerte', 'verkoopverklaring', 'inkoopverklaring'];
const VAT: VatMode[] = ['btw', 'marge'];
const METHODS: PaymentMethod[] = ['bank', 'contant', 'pin', 'financiering'];
const ID_TYPES: Array<Exclude<IdType, ''>> = ['paspoort', 'identiteitskaart', 'rijbewijs', 'verblijfsvergunning'];

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function str(value: unknown, max = 400): string {
  if (typeof value !== 'string') return '';
  return value.slice(0, max);
}

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? value as T : fallback;
}

function sanitizeVehicle(value: unknown): Vehicle {
  const raw = asRecord(value);
  const base = emptyVehicle();
  if (!raw) return base;
  const idMode = oneOf(raw.idMode, VEHICLE_ID_MODES, 'nl');
  const kenteken = str(raw.kenteken, 18);
  return {
    idMode,
    euCountry: countryCode(str(raw.euCountry, 4)),
    kenteken: idMode === 'eu' ? formatEuKenteken(kenteken) : kenteken,
    merk: str(raw.merk, 80),
    model: str(raw.model, 120),
    bouwjaar: str(raw.bouwjaar, 4).replace(/\D/g, '').slice(0, 4),
    kilometerstand: str(raw.kilometerstand, 12).replace(/\D/g, ''),
    vin: normalizeVin(str(raw.vin, 32)),
    brandstof: str(raw.brandstof, 60),
    kleur: str(raw.kleur, 60),
    meldcode: str(raw.meldcode, 12),
    apkVervaldatum: str(raw.apkVervaldatum, 10),
  };
}

function sanitizeParty(value: unknown): Party {
  const raw = asRecord(value);
  const base = emptyParty();
  if (!raw) return base;
  const kind: PartyKind = raw.kind === 'bedrijf' ? 'bedrijf' : 'particulier';
  const idType = oneOf(raw.idType, ID_TYPES, '');
  return {
    kind,
    name: str(raw.name, 160),
    contact: str(raw.contact, 160),
    address: str(raw.address, 160),
    postcode: str(raw.postcode, 10),
    city: str(raw.city, 80),
    email: str(raw.email, 160),
    phone: str(raw.phone, 40),
    kvk: str(raw.kvk, 20),
    btw: str(raw.btw, 20),
    idType: idType === '' ? '' : idType,
    idNumber: str(raw.idNumber, 40),
  };
}

function sanitizeTradeIn(value: unknown): TradeIn {
  const raw = asRecord(value);
  const base = emptyTradeIn();
  if (!raw) return base;
  const idMode = oneOf(raw.idMode, VEHICLE_ID_MODES, 'nl');
  const kenteken = str(raw.kenteken, 18);
  return {
    enabled: raw.enabled === true,
    idMode,
    euCountry: countryCode(str(raw.euCountry, 4)),
    kenteken: vehicleMode({ idMode }) === 'eu' ? formatEuKenteken(kenteken) : kenteken,
    vin: normalizeVin(str(raw.vin, 32)),
    description: str(raw.description, 160),
    kilometerstand: str(raw.kilometerstand, 12).replace(/\D/g, ''),
    value: Math.max(0, num(raw.value)),
  };
}

function sanitizeLines(value: unknown): LineItem[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 30).map((item, index) => {
    const raw = asRecord(item);
    return {
      id: str(raw?.id, 80) || `regel-${index + 1}`,
      description: str(raw?.description, 180),
      amount: num(raw?.amount),
    };
  });
}

function sanitizeDocument(value: unknown): AutoDocument | null {
  const raw = asRecord(value);
  if (!raw || !TYPES.includes(raw.type as DocumentType)) return null;
  const type = raw.type as DocumentType;
  const status = oneOf(raw.status, STATUS_OPTIONS[type], 'concept');
  const now = new Date().toISOString();
  return {
    id: str(raw.id, 80) || crypto.randomUUID(),
    type,
    number: str(raw.number, 40) || 'Concept',
    status,
    createdAt: str(raw.createdAt, 40) || now,
    updatedAt: str(raw.updatedAt, 40) || now,
    date: str(raw.date, 10),
    dueDate: str(raw.dueDate, 10),
    validUntil: str(raw.validUntil, 10),
    deliveryDate: str(raw.deliveryDate, 10),
    place: str(raw.place, 80),
    vatMode: oneOf(raw.vatMode, VAT, 'btw'),
    priceIncludesVat: raw.priceIncludesVat !== false,
    vehiclePrice: num(raw.vehiclePrice),
    lineItems: sanitizeLines(raw.lineItems),
    tradeIn: sanitizeTradeIn(raw.tradeIn),
    vehicle: sanitizeVehicle(raw.vehicle),
    party: sanitizeParty(raw.party),
    paymentMethod: oneOf(raw.paymentMethod, METHODS, 'bank'),
    paymentReference: str(raw.paymentReference, 60),
    iban: str(raw.iban, 42),
    warranty: str(raw.warranty, 240),
    additionalAgreements: str(raw.additionalAgreements, 4000),
    notes: str(raw.notes, 4000),
    showPaymentQr: raw.showPaymentQr !== false,
    sellerSignature: imageData(raw.sellerSignature),
    buyerSignature: imageData(raw.buyerSignature),
    sourceId: str(raw.sourceId, 80) || undefined,
  };
}

function imageData(value: unknown, max = 800_000): string {
  if (typeof value !== 'string' || !value.startsWith('data:image/') || value.length > max) return '';
  return value;
}

function sanitizeCompany(value: unknown): Company {
  const raw = asRecord(value);
  const base = emptyCompany();
  if (!raw) return base;
  const logo = str(raw.logo, 1_500_000);
  const idType = oneOf(raw.idType, ID_TYPES, '');
  return {
    profileType: raw.profileType === 'particulier' ? 'particulier' : 'bedrijf',
    name: str(raw.name, 160),
    logo: logo.startsWith('data:image/') ? logo : '',
    address: str(raw.address, 160),
    postcode: str(raw.postcode, 10),
    city: str(raw.city, 80),
    kvk: str(raw.kvk, 20),
    btw: str(raw.btw, 20),
    iban: str(raw.iban, 42),
    phone: str(raw.phone, 40),
    email: str(raw.email, 160),
    website: str(raw.website, 160),
    paymentTermDays: clampDays(raw.paymentTermDays),
    footer: str(raw.footer, 800),
    signature: imageData(raw.signature),
    idType: idType === '' ? '' : idType,
    idNumber: str(raw.idNumber, 40),
  };
}

function sanitizeCustomers(value: unknown): CustomerRecord[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const customers: CustomerRecord[] = [];
  for (const item of value.slice(0, 300)) {
    const raw = asRecord(item);
    if (!raw) continue;
    const party = sanitizeParty(raw.party);
    const key = `${party.kind}|${party.name.trim().toLowerCase().replace(/\s+/g, ' ')}`;
    if (party.name.trim().length < 2 || seen.has(key)) continue;
    seen.add(key);
    const updatedAt = str(raw.updatedAt, 40) || new Date().toISOString();
    customers.push({
      id: str(raw.id, 80) || crypto.randomUUID(),
      party,
      notes: str(raw.notes, 4000),
      createdAt: str(raw.createdAt, 40) || updatedAt,
      updatedAt,
    });
  }
  return customers;
}

function sanitizeCounters(value: unknown, documents: AutoDocument[]): Counters {
  const raw = asRecord(value);
  const year = new Date().getFullYear();
  let counters = emptyCounters(year);
  if (raw && Number(raw.year) === year) {
    counters = {
      year,
      factuur: Math.max(0, Math.round(num(raw.factuur))),
      offerte: Math.max(0, Math.round(num(raw.offerte))),
      verkoopverklaring: Math.max(0, Math.round(num(raw.verkoopverklaring))),
      inkoopverklaring: Math.max(0, Math.round(num(raw.inkoopverklaring))),
    };
  }
  for (const doc of documents) counters = bumpCounters(counters, doc.number);
  return counters;
}

export function sanitizeStore(value: unknown): Store {
  const raw = asRecord(value);
  if (!raw) return emptyStore();
  const documents = Array.isArray(raw.documents)
    ? raw.documents.map(sanitizeDocument).filter((doc): doc is AutoDocument => doc !== null)
    : [];
  return {
    version: 1,
    company: sanitizeCompany(raw.company),
    profileUpdatedAt: str(raw.profileUpdatedAt, 40),
    documents,
    counters: sanitizeCounters(raw.counters, documents),
    customers: sanitizeCustomers(raw.customers),
  };
}

export function loadStore(): Store {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return emptyStore();
    return sanitizeStore(JSON.parse(raw));
  } catch {
    return emptyStore();
  }
}

export function readOwner(): string {
  try {
    return localStorage.getItem(OWNER_KEY) ?? '';
  } catch {
    return '';
  }
}

export function writeOwner(owner: string): void {
  try {
    if (owner) localStorage.setItem(OWNER_KEY, owner);
    else localStorage.removeItem(OWNER_KEY);
  } catch {
    /* De browseropslag is niet beschikbaar. */
  }
}

function stashKey(owner: string): string {
  return `${STORE_KEY}.${owner}`;
}

/** Zet de lokale cache op het account dat gaat inloggen, zonder gegevens van een ander account te mengen. */
export function activateOwner(nextOwner: string): { store: Store; switched: boolean } {
  const currentOwner = readOwner();
  const current = loadStore();
  if (currentOwner === nextOwner) return { store: current, switched: false };
  if (currentOwner) {
    try {
      localStorage.setItem(stashKey(currentOwner), JSON.stringify(current));
    } catch {
      /* Volle opslag: het vorige account blijft in het hoofdgeheugen tot deze sessie eindigt. */
    }
    writeOwner(nextOwner);
    const raw = localStorage.getItem(stashKey(nextOwner));
    if (!raw) {
      const empty = emptyStore();
      persistStore(empty);
      return { store: empty, switched: true };
    }
    try {
      const parsed = sanitizeStore(JSON.parse(raw));
      persistStore(parsed);
      return { store: parsed, switched: true };
    } catch {
      const empty = emptyStore();
      persistStore(empty);
      return { store: empty, switched: true };
    }
  }
  writeOwner(nextOwner);
  return { store: current, switched: false };
}

/** Wist documenten, profiel, klantboek en account-caches. Het thema blijft staan. */
export function clearAutoPaperStorage(): void {
  let theme: string | null = null;
  try {
    theme = localStorage.getItem(THEME_KEY);
    const keys: string[] = [];
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key?.startsWith('autopaper.')) keys.push(key);
    }
    for (const key of keys) localStorage.removeItem(key);
    if (theme === 'light' || theme === 'dark') localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* De browseropslag is niet beschikbaar. */
  }
}

export function persistStore(store: Store): { ok: true } | { ok: false; message: string } {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
    return { ok: true };
  } catch {
    return {
      ok: false,
      message: 'De browseropslag is vol. Verwijder documenten, gebruik een kleiner logo of maak eerst een back-up.',
    };
  }
}

export function exportPayload(store: Store): string {
  return JSON.stringify({
    app: 'autopaper',
    exportedAt: new Date().toISOString(),
    ...store,
  }, null, 2);
}

export function isCompanyEmpty(company: Company): boolean {
  return !company.name.trim() && !company.address.trim() && !company.iban.trim() && !company.email.trim();
}

export function parseBackup(text: string): Store | null {
  try {
    const parsed: unknown = JSON.parse(text);
    const raw = asRecord(parsed);
    if (!raw || raw.version !== 1 || !asRecord(raw.company) || !Array.isArray(raw.documents)) return null;
    return sanitizeStore(parsed);
  } catch {
    return null;
  }
}
