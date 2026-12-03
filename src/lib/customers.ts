import type { AutoDocument, CustomerRecord, Party } from '../types';

export function customerKey(party: Party): string {
  return `${party.kind}|${party.name.trim().toLowerCase().replace(/\s+/g, ' ')}`;
}

export function customerLabel(party: Party): string {
  const extra = party.city.trim() || (party.kind === 'bedrijf' ? 'Bedrijf' : '');
  return extra ? `${party.name.trim()} · ${extra}` : party.name.trim();
}

export function listCustomers(documents: AutoDocument[], saved: CustomerRecord[], excludeId?: string): CustomerRecord[] {
  const map = new Map<string, CustomerRecord>();
  const put = (record: CustomerRecord) => {
    if (record.party.name.trim().length < 2) return;
    const key = customerKey(record.party);
    const prev = map.get(key);
    if (!prev || record.updatedAt > prev.updatedAt) map.set(key, record);
  };
  for (const item of saved) put(item);
  for (const doc of documents) {
    if (excludeId && doc.id === excludeId) continue;
    put({
      id: `doc:${doc.id}`,
      party: doc.party,
      notes: '',
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    });
  }
  return [...map.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.party.name.localeCompare(b.party.name, 'nl'));
}

export function upsertCustomer(customers: CustomerRecord[], party: Party): CustomerRecord[] {
  if (party.name.trim().length < 2) return customers;
  const key = customerKey(party);
  const existing = customers.find((item) => customerKey(item.party) === key);
  const now = new Date().toISOString();
  const next: CustomerRecord = {
    id: existing?.id ?? crypto.randomUUID(),
    party: { ...party },
    notes: existing?.notes ?? '',
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  return [next, ...customers.filter((item) => item.id !== next.id && customerKey(item.party) !== key)].slice(0, 300);
}

export function saveCustomerRecord(customers: CustomerRecord[], record: CustomerRecord): CustomerRecord[] {
  if (record.party.name.trim().length < 2) return customers;
  const key = customerKey(record.party);
  const now = new Date().toISOString();
  const next: CustomerRecord = {
    ...record,
    party: { ...record.party },
    notes: record.notes ?? '',
    createdAt: record.createdAt || now,
    updatedAt: now,
  };
  return [next, ...customers.filter((item) => item.id !== next.id && customerKey(item.party) !== key)].slice(0, 300);
}

export function removeCustomer(customers: CustomerRecord[], id: string): CustomerRecord[] {
  return customers.filter((item) => item.id !== id);
}
