import type {
  AutoDocument,
  Company,
  Counters,
  DocStatus,
  DocumentType,
  Party,
  PaymentMethod,
  ProfileType,
  Store,
  TradeIn,
  Vehicle,
} from '../types';
import { addDaysISO, todayISO } from './format';

export const WARRANTY_PRESETS = [
  'Zoals gezien, bereden en akkoord bevonden',
  'BOVAG-garantie, 6 maanden',
  'BOVAG-garantie, 12 maanden',
  'Eigen garantie, 3 maanden',
  'Eigen garantie, 6 maanden',
  'Resterende fabrieksgarantie',
] as const;

export const DOC_TYPE_LABEL: Record<DocumentType, string> = {
  factuur: 'Verkoopfactuur',
  offerte: 'Offerte',
  verkoopverklaring: 'Verkoopverklaring',
  inkoopverklaring: 'Inkoopverklaring',
};

export const DOC_HEADING: Record<DocumentType, { kicker: string; title: string }> = {
  factuur: { kicker: 'Verkoopfactuur', title: 'Factuur' },
  offerte: { kicker: 'Vrijblijvende aanbieding', title: 'Offerte' },
  verkoopverklaring: { kicker: 'Verkoopverklaring', title: 'Koopovereenkomst' },
  inkoopverklaring: { kicker: 'Verklaring van inkoop', title: 'Inkoopverklaring' },
};

export const DOC_TYPE_HINT: Record<DocumentType, string> = {
  factuur: 'BTW of margeregeling, met regels en inruil',
  offerte: 'Vrijblijvende prijsopgave met geldigheid',
  verkoopverklaring: 'Koopovereenkomst met handtekeningen',
  inkoopverklaring: 'Inkoop van een particulier of bedrijf',
};

export const STATUS_LABEL: Record<DocStatus, string> = {
  concept: 'Concept',
  openstaand: 'Openstaand',
  betaald: 'Betaald',
  verstuurd: 'Verzonden',
  omgezet: 'Omgezet',
  getekend: 'Getekend',
};

export const STATUS_OPTIONS: Record<DocumentType, DocStatus[]> = {
  factuur: ['concept', 'openstaand', 'betaald'],
  offerte: ['concept', 'verstuurd', 'omgezet'],
  verkoopverklaring: ['concept', 'getekend'],
  inkoopverklaring: ['concept', 'getekend'],
};

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  bank: 'Bankoverschrijving',
  contant: 'Contant',
  pin: 'Pinbetaling',
  financiering: 'Financiering',
};

export const ID_LABEL: Record<Exclude<Party['idType'], ''>, string> = {
  paspoort: 'Paspoort',
  identiteitskaart: 'Identiteitskaart',
  rijbewijs: 'Rijbewijs',
  verblijfsvergunning: 'Verblijfsvergunning',
};

export const PAYMENT_METHODS: PaymentMethod[] = ['bank', 'contant', 'pin', 'financiering'];
export const PURCHASE_METHODS: PaymentMethod[] = ['bank', 'contant'];

const PREFIX: Record<DocumentType, string> = {
  factuur: 'F',
  offerte: 'O',
  verkoopverklaring: 'V',
  inkoopverklaring: 'I',
};

export function emptyCompany(): Company {
  return {
    profileType: 'bedrijf',
    name: '',
    logo: '',
    address: '',
    postcode: '',
    city: '',
    kvk: '',
    btw: '',
    iban: '',
    phone: '',
    email: '',
    website: '',
    paymentTermDays: 14,
    footer: '',
    signature: '',
    idType: '',
    idNumber: '',
  };
}

export function isPrivateProfile(company: Pick<Company, 'profileType'>): boolean {
  return company.profileType === 'particulier';
}

export function emptyParty(): Party {
  return {
    kind: 'particulier',
    name: '',
    contact: '',
    address: '',
    postcode: '',
    city: '',
    email: '',
    phone: '',
    kvk: '',
    btw: '',
    idType: '',
    idNumber: '',
  };
}

export function emptyVehicle(): Vehicle {
  return {
    idMode: 'nl',
    euCountry: 'DE',
    kenteken: '',
    merk: '',
    model: '',
    bouwjaar: '',
    kilometerstand: '',
    vin: '',
    brandstof: '',
    kleur: '',
    meldcode: '',
    apkVervaldatum: '',
  };
}

export function emptyTradeIn(): TradeIn {
  return {
    enabled: false,
    idMode: 'nl',
    euCountry: 'DE',
    kenteken: '',
    vin: '',
    description: '',
    kilometerstand: '',
    value: 0,
  };
}

export function emptyCounters(year = new Date().getFullYear()): Counters {
  return { year, factuur: 0, offerte: 0, verkoopverklaring: 0, inkoopverklaring: 0 };
}

export function emptyStore(): Store {
  return {
    version: 1,
    company: emptyCompany(),
    profileUpdatedAt: '',
    documents: [],
    counters: emptyCounters(),
    customers: [],
  };
}

export function upcomingNumber(type: DocumentType, counters: Counters): string {
  const year = new Date().getFullYear();
  const current = counters.year === year ? counters[type] : 0;
  return `${PREFIX[type]}-${year}-${String(current + 1).padStart(4, '0')}`;
}

export function nextStatus(doc: Pick<AutoDocument, 'type' | 'status'>): DocStatus {
  const options = STATUS_OPTIONS[doc.type];
  const index = options.indexOf(doc.status);
  return options[(index + 1) % options.length] ?? 'concept';
}

export function isOverdue(doc: Pick<AutoDocument, 'type' | 'status' | 'dueDate'>, today = todayISO()): boolean {
  if (doc.type !== 'factuur' || doc.status === 'betaald' || !doc.dueDate) return false;
  return doc.dueDate < today;
}

export function nextNumber(type: DocumentType, counters: Counters): { number: string; counters: Counters } {
  const year = new Date().getFullYear();
  const base: Counters = counters.year === year
    ? { ...counters }
    : emptyCounters(year);
  base[type] += 1;
  const number = `${PREFIX[type]}-${year}-${String(base[type]).padStart(4, '0')}`;
  return { number, counters: base };
}

export function bumpCounters(counters: Counters, number: string): Counters {
  const match = /^(F|O|V|I)-(\d{4})-(\d+)$/.exec(number.trim());
  if (!match) return counters;
  const year = Number(match[2]);
  const value = Number(match[3]);
  if (year !== counters.year || !Number.isFinite(value)) return counters;
  const type: DocumentType = match[1] === 'F'
    ? 'factuur'
    : match[1] === 'O'
      ? 'offerte'
      : match[1] === 'V'
        ? 'verkoopverklaring'
        : 'inkoopverklaring';
  if (value <= counters[type]) return counters;
  return { ...counters, [type]: value };
}

export function createDocument(type: DocumentType, store: Store): { doc: AutoDocument; counters: Counters } {
  const { number, counters } = nextNumber(type, store.counters);
  const today = todayISO();
  const now = new Date().toISOString();
  const term = store.company.paymentTermDays || 14;
  const doc: AutoDocument = {
    id: crypto.randomUUID(),
    type,
    number,
    status: 'concept',
    createdAt: now,
    updatedAt: now,
    date: today,
    dueDate: type === 'factuur' ? addDaysISO(today, term) : '',
    validUntil: type === 'offerte' ? addDaysISO(today, 14) : '',
    deliveryDate: type === 'verkoopverklaring' ? today : '',
    place: store.company.city || '',
    vatMode: 'btw',
    priceIncludesVat: true,
    vehiclePrice: 0,
    lineItems: [],
    tradeIn: emptyTradeIn(),
    vehicle: emptyVehicle(),
    party: emptyParty(),
    paymentMethod: type === 'inkoopverklaring' ? 'contant' : 'bank',
    paymentReference: number,
    iban: type === 'inkoopverklaring' ? '' : store.company.iban || '',
    warranty: WARRANTY_PRESETS[0],
    additionalAgreements: '',
    notes: '',
    showPaymentQr: true,
    sellerSignature: '',
    buyerSignature: '',
  };
  return { doc, counters };
}

export function duplicateDocument(source: AutoDocument, store: Store): { doc: AutoDocument; counters: Counters } {
  const { number, counters } = nextNumber(source.type, store.counters);
  const today = todayISO();
  const now = new Date().toISOString();
  const term = store.company.paymentTermDays || 14;
  const doc: AutoDocument = {
    ...structuredClone(source),
    id: crypto.randomUUID(),
    number,
    status: 'concept',
    date: today,
    dueDate: source.type === 'factuur' ? addDaysISO(today, term) : '',
    validUntil: source.type === 'offerte' ? addDaysISO(today, 14) : '',
    deliveryDate: source.type === 'verkoopverklaring' ? today : '',
    paymentReference: number,
    createdAt: now,
    updatedAt: now,
    sourceId: undefined,
    sellerSignature: '',
    buyerSignature: '',
  };
  return { doc, counters };
}

export function convertDocument(
  source: AutoDocument,
  target: 'factuur' | 'verkoopverklaring',
  store: Store,
): { doc: AutoDocument; counters: Counters } {
  const { number, counters } = nextNumber(target, store.counters);
  const today = todayISO();
  const now = new Date().toISOString();
  const term = store.company.paymentTermDays || 14;
  const doc: AutoDocument = {
    ...structuredClone(source),
    id: crypto.randomUUID(),
    type: target,
    number,
    status: 'concept',
    date: today,
    dueDate: target === 'factuur' ? addDaysISO(today, term) : '',
    validUntil: '',
    deliveryDate: target === 'verkoopverklaring' ? (source.deliveryDate || today) : '',
    paymentReference: number,
    iban: source.iban || store.company.iban,
    createdAt: now,
    updatedAt: now,
    sourceId: source.id,
    sellerSignature: '',
    buyerSignature: '',
  };
  return { doc, counters };
}

export function partyRole(type: DocumentType): string {
  if (type === 'inkoopverklaring') return 'Verkoper';
  if (type === 'factuur') return 'Factuuradres';
  if (type === 'offerte') return 'Aan';
  return 'Koper';
}

export function companyRole(type: DocumentType, profileType: ProfileType = 'bedrijf'): string {
  if (type === 'inkoopverklaring') return 'Koper';
  if (type === 'verkoopverklaring') return 'Verkoper';
  if (profileType === 'particulier') return 'Van';
  return '';
}

export function priceLabel(type: DocumentType): string {
  if (type === 'inkoopverklaring') return 'Inkoopprijs';
  if (type === 'verkoopverklaring') return 'Overeengekomen koopprijs';
  if (type === 'offerte') return 'Offerteprijs voertuig';
  return 'Verkoopprijs voertuig';
}

export function payableLabel(type: DocumentType): string {
  if (type === 'inkoopverklaring') return 'Te betalen aan verkoper';
  if (type === 'offerte') return 'Totaal';
  if (type === 'verkoopverklaring') return 'Door koper te voldoen';
  return 'Te voldoen';
}
