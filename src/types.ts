export type DocumentType = 'factuur' | 'offerte' | 'verkoopverklaring' | 'inkoopverklaring';

export type VatMode = 'btw' | 'marge';

export type DocStatus = 'concept' | 'openstaand' | 'betaald' | 'verstuurd' | 'omgezet' | 'getekend';

export type PaymentMethod = 'bank' | 'contant' | 'pin' | 'financiering';

export type PartyKind = 'particulier' | 'bedrijf';

export type ProfileType = PartyKind;

export type IdType = '' | 'paspoort' | 'identiteitskaart' | 'rijbewijs' | 'verblijfsvergunning';

export type VehicleIdMode = 'nl' | 'eu' | 'vin';

export interface Company {
  profileType: ProfileType;
  name: string;
  logo: string;
  address: string;
  postcode: string;
  city: string;
  kvk: string;
  btw: string;
  iban: string;
  phone: string;
  email: string;
  website: string;
  paymentTermDays: number;
  footer: string;
  /** Standaard handtekening, als data-URL. */
  signature: string;
  idType: IdType;
  idNumber: string;
}

export interface Party {
  kind: PartyKind;
  name: string;
  contact: string;
  address: string;
  postcode: string;
  city: string;
  email: string;
  phone: string;
  kvk: string;
  btw: string;
  idType: IdType;
  idNumber: string;
}

export interface Vehicle {
  idMode: VehicleIdMode;
  euCountry: string;
  kenteken: string;
  merk: string;
  model: string;
  bouwjaar: string;
  kilometerstand: string;
  vin: string;
  brandstof: string;
  kleur: string;
  meldcode: string;
  apkVervaldatum: string;
}

export interface LineItem {
  id: string;
  description: string;
  amount: number;
}

export interface TradeIn {
  enabled: boolean;
  idMode: VehicleIdMode;
  euCountry: string;
  kenteken: string;
  vin: string;
  description: string;
  kilometerstand: string;
  value: number;
}

export interface AutoDocument {
  id: string;
  type: DocumentType;
  number: string;
  status: DocStatus;
  createdAt: string;
  updatedAt: string;
  date: string;
  dueDate: string;
  validUntil: string;
  deliveryDate: string;
  place: string;
  vatMode: VatMode;
  priceIncludesVat: boolean;
  vehiclePrice: number;
  lineItems: LineItem[];
  tradeIn: TradeIn;
  vehicle: Vehicle;
  party: Party;
  paymentMethod: PaymentMethod;
  paymentReference: string;
  iban: string;
  warranty: string;
  additionalAgreements: string;
  notes: string;
  /** Toon het betaalblok (wijze, termijn, IBAN en instructie) op het document. */
  showPayment: boolean;
  sellerSignature: string;
  buyerSignature: string;
  sourceId?: string;
}

export interface CustomerRecord {
  id: string;
  party: Party;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Counters {
  year: number;
  factuur: number;
  offerte: number;
  verkoopverklaring: number;
  inkoopverklaring: number;
}

export interface Store {
  version: 1;
  company: Company;
  /** Wanneer de profielgegevens zelf zijn gewijzigd. Leeg tot de eerste wijziging. */
  profileUpdatedAt: string;
  documents: AutoDocument[];
  counters: Counters;
  customers: CustomerRecord[];
}

export type ThemeMode = 'light' | 'dark';

export type Route =
  | { name: 'dashboard' }
  | { name: 'customers' }
  | { name: 'editor'; id: string }
  | { name: 'settings' };
