import type { AutoDocument, Counters, CustomerRecord, Store } from '../types';
import { bumpCounters, emptyCounters, emptyStore } from './documents';
import { supabase } from './supabase';
import { sanitizeStore } from './storage';

export type SyncPhase = 'idle' | 'saving' | 'synced' | 'offline';

export const SYNC_LABEL: Record<Exclude<SyncPhase, 'idle'>, string> = {
  saving: 'Opslaan...',
  synced: 'Gesynchroniseerd',
  offline: 'Offline',
};

interface ProfileRow {
  profile_type: string;
  data: unknown;
  updated_at: string;
}

interface DocumentRow {
  id: string;
  doc_type: string;
  doc_number: string;
  status: string;
  data: unknown;
  created_at: string;
  updated_at: string;
}

interface CustomerRow {
  id: string;
  customer_type: string;
  name: string;
  data: unknown;
  created_at: string;
  updated_at: string;
}

export interface RemoteBundle {
  profile: ProfileRow | null;
  documents: DocumentRow[];
  customers: CustomerRow[];
}

export interface MergeResult {
  store: Store;
  baseline: Store;
  /** Remote rijen die na samenvoegen niet meer in de lokale lijst staan. */
  removedDocIds: string[];
  removedCustomerIds: string[];
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function time(value: string): number {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function later(a: string, b: string): string {
  return time(a) >= time(b) ? a : b;
}

function parseDocument(row: DocumentRow): AutoDocument | null {
  const data = asRecord(row.data) ?? {};
  const updatedAt = later(text(data.updatedAt), row.updated_at);
  const createdAt = text(data.createdAt) || row.created_at;
  const parsed = sanitizeStore({
    version: 1,
    documents: [{
      ...data,
      id: row.id,
      type: text(data.type) || row.doc_type,
      number: text(data.number) || row.doc_number,
      status: text(data.status) || row.status,
      createdAt,
      updatedAt,
    }],
  });
  return parsed.documents[0] ?? null;
}

function parseCustomer(row: CustomerRow): CustomerRecord | null {
  const data = asRecord(row.data) ?? {};
  const party = asRecord(data.party) ?? data;
  const updatedAt = later(text(data.updatedAt), row.updated_at);
  const createdAt = text(data.createdAt) || row.created_at;
  const parsed = sanitizeStore({
    version: 1,
    customers: [{
      id: row.id,
      notes: data.notes,
      createdAt,
      updatedAt,
      party: {
        ...party,
        kind: row.customer_type === 'bedrijf' ? 'bedrijf' : party.kind,
        name: text(party.name) || row.name,
      },
    }],
  });
  return parsed.customers[0] ?? null;
}

function parseProfile(row: ProfileRow | null): Store {
  if (!row) return emptyStore();
  const data = asRecord(row.data) ?? {};
  const company = asRecord(data.company) ?? data;
  return sanitizeStore({
    version: 1,
    company: { ...company, profileType: row.profile_type === 'particulier' ? 'particulier' : 'bedrijf' },
    profileUpdatedAt: typeof data.profileUpdatedAt === 'string' ? data.profileUpdatedAt : row.updated_at,
    counters: data.counters,
    documents: [],
    customers: [],
  });
}

function maxCounters(local: Counters, remote: Counters, documents: AutoDocument[]): Counters {
  const year = new Date().getFullYear();
  let counters = emptyCounters(year);
  for (const source of [local, remote]) {
    if (source.year !== year) continue;
    counters = {
      year,
      factuur: Math.max(counters.factuur, source.factuur),
      offerte: Math.max(counters.offerte, source.offerte),
      verkoopverklaring: Math.max(counters.verkoopverklaring, source.verkoopverklaring),
      inkoopverklaring: Math.max(counters.inkoopverklaring, source.inkoopverklaring),
    };
  }
  for (const doc of documents) counters = bumpCounters(counters, doc.number);
  return counters;
}

function countersEqual(a: Counters, b: Counters): boolean {
  return a.year === b.year
    && a.factuur === b.factuur
    && a.offerte === b.offerte
    && a.verkoopverklaring === b.verkoopverklaring
    && a.inkoopverklaring === b.inkoopverklaring;
}

export function mergeWithRemote(local: Store, remote: RemoteBundle): MergeResult {
  const remoteProfile = parseProfile(remote.profile);
  const remoteDocs = remote.documents.map(parseDocument).filter((doc): doc is AutoDocument => doc !== null);
  const remoteCustomers = remote.customers.map(parseCustomer).filter((item): item is CustomerRecord => item !== null);
  const localDocs = new Map(local.documents.map((doc) => [doc.id, doc]));
  const remoteDocMap = new Map(remoteDocs.map((doc) => [doc.id, doc]));
  const documents: AutoDocument[] = [];
  for (const id of new Set([...localDocs.keys(), ...remoteDocMap.keys()])) {
    const left = localDocs.get(id);
    const right = remoteDocMap.get(id);
    if (left && right) documents.push(time(left.updatedAt) > time(right.updatedAt) ? left : right);
    else documents.push((left ?? right)!);
  }
  documents.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.number.localeCompare(b.number, 'nl'));

  const localCustomers = new Map(local.customers.map((item) => [item.id, item]));
  const remoteCustomerMap = new Map(remoteCustomers.map((item) => [item.id, item]));
  const customers: CustomerRecord[] = [];
  for (const id of new Set([...localCustomers.keys(), ...remoteCustomerMap.keys()])) {
    const left = localCustomers.get(id);
    const right = remoteCustomerMap.get(id);
    if (left && right) customers.push(time(left.updatedAt) > time(right.updatedAt) ? left : right);
    else customers.push((left ?? right)!);
  }
  customers.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.party.name.localeCompare(b.party.name, 'nl'));

  const localProfileTime = time(local.profileUpdatedAt);
  const remoteProfileTime = remote.profile ? time(remoteProfile.profileUpdatedAt) : 0;
  const useLocalProfile = !remote.profile || localProfileTime > remoteProfileTime;
  const company = useLocalProfile ? local.company : remoteProfile.company;
  const profileUpdatedAt = useLocalProfile ? local.profileUpdatedAt : remoteProfile.profileUpdatedAt;
  const remoteCounters = maxCounters(emptyCounters(), remoteProfile.counters, remoteDocs);
  const counters = maxCounters(local.counters, remoteProfile.counters, documents);

  const store = sanitizeStore({
    version: 1,
    company,
    profileUpdatedAt,
    documents,
    counters,
    customers,
  });

  const keptDocIds = new Set(store.documents.map((doc) => doc.id));
  const keptCustomerIds = new Set(store.customers.map((item) => item.id));
  const onServer = (updatedAt: string, remoteUpdatedAt: string | undefined) => (
    remoteUpdatedAt !== undefined && time(updatedAt) <= time(remoteUpdatedAt)
  );
  const baseline = sanitizeStore({
    version: 1,
    company: useLocalProfile ? remoteProfile.company : store.company,
    profileUpdatedAt: useLocalProfile ? (remote.profile ? remoteProfile.profileUpdatedAt : '') : store.profileUpdatedAt,
    counters: remoteCounters,
    documents: [
      ...store.documents.filter((doc) => onServer(doc.updatedAt, remoteDocMap.get(doc.id)?.updatedAt)),
      ...remoteDocs.filter((doc) => !keptDocIds.has(doc.id)),
    ],
    customers: [
      ...store.customers.filter((item) => onServer(item.updatedAt, remoteCustomerMap.get(item.id)?.updatedAt)),
      ...remoteCustomers.filter((item) => !keptCustomerIds.has(item.id)),
    ],
  });
  if (!useLocalProfile && countersEqual(store.counters, remoteCounters)) {
    baseline.counters = store.counters;
    baseline.company = store.company;
    baseline.profileUpdatedAt = store.profileUpdatedAt;
  }
  return {
    store,
    baseline,
    removedDocIds: remoteDocs.map((doc) => doc.id).filter((id) => !keptDocIds.has(id)),
    removedCustomerIds: remoteCustomers.map((item) => item.id).filter((id) => !keptCustomerIds.has(id)),
  };
}

export interface CloudDiff {
  profile: boolean;
  upsertDocs: AutoDocument[];
  deleteDocIds: string[];
  upsertCustomers: CustomerRecord[];
  deleteCustomerIds: string[];
}

export function diffStore(prev: Store, next: Store): CloudDiff {
  const prevDocs = new Map(prev.documents.map((doc) => [doc.id, doc]));
  const nextDocs = new Map(next.documents.map((doc) => [doc.id, doc]));
  const prevCustomers = new Map(prev.customers.map((item) => [item.id, item]));
  const nextCustomers = new Map(next.customers.map((item) => [item.id, item]));
  return {
    profile: prev.profileUpdatedAt !== next.profileUpdatedAt
      || JSON.stringify(prev.company) !== JSON.stringify(next.company)
      || JSON.stringify(prev.counters) !== JSON.stringify(next.counters),
    upsertDocs: next.documents.filter((doc) => {
      const old = prevDocs.get(doc.id);
      return !old || old.updatedAt !== doc.updatedAt || old.status !== doc.status || old.number !== doc.number || old.type !== doc.type;
    }),
    deleteDocIds: [...prevDocs.keys()].filter((id) => !nextDocs.has(id)),
    upsertCustomers: next.customers.filter((item) => {
      const old = prevCustomers.get(item.id);
      return !old || old.updatedAt !== item.updatedAt || old.party.kind !== item.party.kind || old.party.name !== item.party.name;
    }),
    deleteCustomerIds: [...prevCustomers.keys()].filter((id) => !nextCustomers.has(id)),
  };
}

export function diffIsEmpty(diff: CloudDiff): boolean {
  return !diff.profile && diff.upsertDocs.length === 0 && diff.deleteDocIds.length === 0
    && diff.upsertCustomers.length === 0 && diff.deleteCustomerIds.length === 0;
}

function throwIf(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

async function chunked<T>(items: T[], size: number, run: (slice: T[]) => Promise<void>): Promise<void> {
  for (let index = 0; index < items.length; index += size) {
    await run(items.slice(index, index + size));
  }
}

export async function fetchRemote(): Promise<RemoteBundle> {
  const [profile, documents, customers] = await Promise.all([
    supabase.from('user_profiles').select('profile_type,data,updated_at').maybeSingle(),
    supabase.from('documents').select('id,doc_type,doc_number,status,data,created_at,updated_at'),
    supabase.from('customers').select('id,customer_type,name,data,created_at,updated_at'),
  ]);
  throwIf(profile.error);
  throwIf(documents.error);
  throwIf(customers.error);
  return {
    profile: profile.data as ProfileRow | null,
    documents: (documents.data ?? []) as DocumentRow[],
    customers: (customers.data ?? []) as CustomerRow[],
  };
}

export async function pushDiff(userId: string, diff: CloudDiff, next: Store): Promise<void> {
  if (diff.profile) {
    const updatedAt = next.profileUpdatedAt || new Date().toISOString();
    const { error } = await supabase.from('user_profiles').upsert({
      user_id: userId,
      profile_type: next.company.profileType === 'particulier' ? 'particulier' : 'bedrijf',
      data: {
        company: next.company,
        counters: next.counters,
        profileUpdatedAt: updatedAt,
      },
      updated_at: updatedAt,
    }, { onConflict: 'user_id' });
    throwIf(error);
  }

  await chunked(diff.upsertDocs, 8, async (slice) => {
    const { error } = await supabase.from('documents').upsert(slice.map((doc) => ({
      user_id: userId,
      id: doc.id,
      doc_type: doc.type,
      doc_number: doc.number,
      status: doc.status,
      data: doc,
      created_at: doc.createdAt,
      updated_at: doc.updatedAt,
    })), { onConflict: 'user_id,id' });
    throwIf(error);
  });

  await chunked(diff.deleteDocIds, 40, async (ids) => {
    const { error } = await supabase.from('documents').delete().eq('user_id', userId).in('id', ids);
    throwIf(error);
  });

  await chunked(diff.upsertCustomers, 20, async (slice) => {
    const { error } = await supabase.from('customers').upsert(slice.map((item) => ({
      user_id: userId,
      id: item.id,
      customer_type: item.party.kind === 'bedrijf' ? 'bedrijf' : 'particulier',
      name: item.party.name,
      data: {
        party: item.party,
        notes: item.notes,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
      },
      created_at: item.createdAt,
      updated_at: item.updatedAt,
    })), { onConflict: 'user_id,id' });
    throwIf(error);
  });

  await chunked(diff.deleteCustomerIds, 40, async (ids) => {
    const { error } = await supabase.from('customers').delete().eq('user_id', userId).in('id', ids);
    throwIf(error);
  });
}

export function stampStore(store: Store): Store {
  const now = new Date().toISOString();
  return {
    ...store,
    profileUpdatedAt: now,
    documents: store.documents.map((doc) => ({ ...doc, updatedAt: now })),
    customers: store.customers.map((item) => ({ ...item, updatedAt: now })),
  };
}

export function isNetworkError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  const message = error instanceof Error ? error.message : '';
  return /failed to fetch|network|load failed|offline|timeout/i.test(message);
}
