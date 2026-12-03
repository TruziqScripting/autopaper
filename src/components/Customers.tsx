import { useMemo, useState } from 'react';
import { FilePlus2, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import type { CustomerRecord, DocumentType, IdType, Party, PartyKind } from '../types';
import { DOC_TYPE_HINT, DOC_TYPE_LABEL, ID_LABEL } from '../lib/documents';
import { formatBtw, formatPostcode } from '../lib/format';
import { Field, Menu, Modal, Segmented } from './ui';

interface CustomersProps {
  customers: CustomerRecord[];
  onSave: (record: CustomerRecord) => void;
  onDelete: (id: string) => void;
  onCreateDocument: (type: DocumentType, party: Party) => void;
}

interface Draft {
  id: string;
  kind: PartyKind;
  personName: string;
  companyName: string;
  address: string;
  postcode: string;
  city: string;
  email: string;
  phone: string;
  kvk: string;
  btw: string;
  idType: IdType;
  idNumber: string;
  notes: string;
  createdAt: string;
}

const DOC_TYPES: DocumentType[] = ['factuur', 'offerte', 'verkoopverklaring', 'inkoopverklaring'];

function emptyDraft(): Draft {
  return {
    id: crypto.randomUUID(),
    kind: 'particulier',
    personName: '',
    companyName: '',
    address: '',
    postcode: '',
    city: '',
    email: '',
    phone: '',
    kvk: '',
    btw: '',
    idType: '',
    idNumber: '',
    notes: '',
    createdAt: new Date().toISOString(),
  };
}

function draftFrom(record: CustomerRecord): Draft {
  const business = record.party.kind === 'bedrijf';
  return {
    id: record.id,
    kind: record.party.kind,
    personName: business ? record.party.contact : record.party.name,
    companyName: business ? record.party.name : '',
    address: record.party.address,
    postcode: record.party.postcode,
    city: record.party.city,
    email: record.party.email,
    phone: record.party.phone,
    kvk: record.party.kvk,
    btw: record.party.btw,
    idType: record.party.idType,
    idNumber: record.party.idNumber,
    notes: record.notes,
    createdAt: record.createdAt,
  };
}

function partyFrom(draft: Draft): Party {
  return {
    kind: draft.kind,
    name: draft.kind === 'bedrijf' ? draft.companyName.trim() : draft.personName.trim(),
    contact: draft.kind === 'bedrijf' ? draft.personName.trim() : '',
    address: draft.address.trim(),
    postcode: draft.postcode.trim(),
    city: draft.city.trim(),
    email: draft.email.trim(),
    phone: draft.phone.trim(),
    kvk: draft.kind === 'bedrijf' ? draft.kvk.trim() : '',
    btw: draft.kind === 'bedrijf' ? draft.btw.trim() : '',
    idType: draft.idType,
    idNumber: draft.idNumber.trim(),
  };
}

function matches(record: CustomerRecord, query: string): boolean {
  if (!query) return true;
  const party = record.party;
  const haystack = [party.name, party.contact, party.email, party.phone, party.city, party.kvk]
    .join(' ')
    .toLowerCase();
  return haystack.includes(query);
}

export function Customers({ customers, onSave, onDelete, onCreateDocument }: CustomersProps) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<'alle' | PartyKind>('alle');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editing, setEditing] = useState(false);
  const [formError, setFormError] = useState('');
  const [pendingDelete, setPendingDelete] = useState<CustomerRecord | null>(null);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return customers.filter((item) => (kind === 'alle' || item.party.kind === kind) && matches(item, needle));
  }, [customers, query, kind]);

  function patch(partial: Partial<Draft>) {
    setDraft((current) => current ? { ...current, ...partial } : current);
  }

  function openNew() {
    setFormError('');
    setEditing(false);
    setDraft(emptyDraft());
  }

  function openEdit(record: CustomerRecord) {
    setFormError('');
    setEditing(true);
    setDraft(draftFrom(record));
  }

  function saveDraft() {
    if (!draft) return;
    const party = partyFrom(draft);
    if (party.name.trim().length < 2) {
      setFormError(draft.kind === 'bedrijf' ? 'Vul de bedrijfsnaam in.' : 'Vul de naam in (minstens 2 tekens).');
      return;
    }
    onSave({
      id: draft.id,
      party,
      notes: draft.notes.trim(),
      createdAt: draft.createdAt,
      updatedAt: new Date().toISOString(),
    });
    setDraft(null);
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Klantboek</h1>
          <p className="lede">Relaties voor facturen, offertes en overeenkomsten. Dezelfde lijst vult het document in.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openNew}><Plus size={18} /> Nieuwe relatie</button>
      </div>

      <div className="toolbar">
        <label className="search">
          <Search size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Naam, plaats, e-mail, telefoon of KvK"
            aria-label="Zoeken in het klantboek"
          />
        </label>
        <div className="filters" role="group" aria-label="Filter op relatietype">
          {([
            ['alle', 'Alle'],
            ['particulier', 'Particulier'],
            ['bedrijf', 'Bedrijf'],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" className="chip" aria-pressed={kind === id} onClick={() => setKind(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {customers.length === 0 ? (
        <section className="empty">
          <h2>Nog geen relaties</h2>
          <p className="lede" style={{ marginInline: 'auto' }}>
            Voeg uw eerste particulier of bedrijf toe. Vanuit een document kunt u iemand ook in het klantboek bewaren.
          </p>
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={openNew}><Plus size={18} /> Nieuwe relatie</button>
          </div>
        </section>
      ) : visible.length === 0 ? (
        <section className="empty">
          <h2>Geen relaties gevonden</h2>
          <p className="lede" style={{ marginInline: 'auto' }}>Pas uw zoekopdracht of filter aan.</p>
        </section>
      ) : (
        <div className="relation-grid">
          {visible.map((record) => {
            const party = record.party;
            const place = [party.postcode, party.city].filter(Boolean).join(' ');
            return (
              <article key={record.id} className="relation-card">
                <header>
                  <h2>{party.name}</h2>
                  <span className={party.kind === 'bedrijf' ? 'badge badge-bedrijf' : 'badge badge-particulier'}>
                    {party.kind === 'bedrijf' ? 'Bedrijf' : 'Particulier'}
                  </span>
                </header>
                <div className="relation-meta">
                  {party.kind === 'bedrijf' && party.contact && <span>{party.contact}</span>}
                  {party.address && <span>{party.address}</span>}
                  {place && <span>{place}</span>}
                  {party.email && <span>{party.email}</span>}
                  {party.phone && <span>{party.phone}</span>}
                  {party.kind === 'bedrijf' && party.kvk && <span>KvK {party.kvk}</span>}
                  {record.notes && <span className="relation-notes">{record.notes}</span>}
                </div>
                <div className="relation-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(record)}>
                    <Pencil size={14} /> Bewerken
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPendingDelete(record)}>
                    <Trash2 size={14} /> Verwijderen
                  </button>
                  <Menu
                    className="btn-ghost btn-sm"
                    label={<><FilePlus2 size={14} /> Document</>}
                    items={DOC_TYPES.map((type) => ({
                      id: type,
                      title: DOC_TYPE_LABEL[type],
                      description: DOC_TYPE_HINT[type],
                      onClick: () => onCreateDocument(type, party),
                    }))}
                  />
                </div>
              </article>
            );
          })}
        </div>
      )}

      {draft && (
        <div className="modal-back no-print" onMouseDown={() => setDraft(null)}>
          <div
            className="modal modal-scroll"
            role="dialog"
            aria-modal="true"
            aria-labelledby="relation-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <h2 id="relation-title">{editing ? 'Relatie bewerken' : 'Nieuwe relatie'}</h2>
            <form
              className="relation-form"
              onSubmit={(event) => {
                event.preventDefault();
                saveDraft();
              }}
            >
              <Segmented
                label="Type relatie"
                value={draft.kind}
                onChange={(next) => patch({ kind: next })}
                options={[{ value: 'particulier', label: 'Particulier' }, { value: 'bedrijf', label: 'Bedrijf' }]}
              />
              <div className="grid-2">
                <Field label="Naam" htmlFor="rel-name" hint={draft.kind === 'bedrijf' ? 'Contactpersoon, optioneel.' : undefined}>
                  <input id="rel-name" className="control" value={draft.personName} onChange={(event) => patch({ personName: event.target.value })} />
                </Field>
                {draft.kind === 'bedrijf' && (
                  <Field label="Bedrijfsnaam" htmlFor="rel-company">
                    <input id="rel-company" className="control" value={draft.companyName} onChange={(event) => patch({ companyName: event.target.value })} />
                  </Field>
                )}
                <Field label="Adres" htmlFor="rel-address">
                  <input id="rel-address" className="control" value={draft.address} onChange={(event) => patch({ address: event.target.value })} />
                </Field>
                <Field label="Postcode" htmlFor="rel-postcode">
                  <input id="rel-postcode" className="control" value={draft.postcode} onChange={(event) => patch({ postcode: formatPostcode(event.target.value) })} />
                </Field>
                <Field label="Plaats" htmlFor="rel-city">
                  <input id="rel-city" className="control" value={draft.city} onChange={(event) => patch({ city: event.target.value })} />
                </Field>
                <Field label="E-mail" htmlFor="rel-email">
                  <input id="rel-email" className="control" type="email" value={draft.email} onChange={(event) => patch({ email: event.target.value })} />
                </Field>
                <Field label="Telefoon" htmlFor="rel-phone">
                  <input id="rel-phone" className="control" value={draft.phone} onChange={(event) => patch({ phone: event.target.value })} />
                </Field>
                {draft.kind === 'bedrijf' && (
                  <>
                    <Field label="KvK-nummer" htmlFor="rel-kvk">
                      <input id="rel-kvk" className="control" value={draft.kvk} onChange={(event) => patch({ kvk: event.target.value })} />
                    </Field>
                    <Field label="Btw-nummer" htmlFor="rel-btw">
                      <input id="rel-btw" className="control" value={draft.btw} onChange={(event) => patch({ btw: formatBtw(event.target.value) })} />
                    </Field>
                  </>
                )}
                <Field label="Legitimatie" htmlFor="rel-id-type">
                  <select id="rel-id-type" className="control" value={draft.idType} onChange={(event) => patch({ idType: event.target.value as IdType })}>
                    <option value="">Geen / niet vastgelegd</option>
                    {Object.entries(ID_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </Field>
                <Field label="Legitimatienummer" htmlFor="rel-id-number">
                  <input id="rel-id-number" className="control" value={draft.idNumber} onChange={(event) => patch({ idNumber: event.target.value })} />
                </Field>
              </div>
              <Field label="Notities" htmlFor="rel-notes">
                <textarea id="rel-notes" className="control" value={draft.notes} onChange={(event) => patch({ notes: event.target.value })} />
              </Field>
              {formError && <p className="field-error">{formError}</p>}
              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setDraft(null)}>Annuleren</button>
                <button type="submit" className="btn btn-primary">Opslaan</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {pendingDelete && (
        <Modal
          title="Relatie verwijderen?"
          confirmLabel="Verwijderen"
          danger
          onClose={() => setPendingDelete(null)}
          onConfirm={() => {
            onDelete(pendingDelete.id);
            setPendingDelete(null);
          }}
        >
          <p>{pendingDelete.party.name} verdwijnt uit het klantboek. Bestaande documenten blijven bewaard.</p>
        </Modal>
      )}
    </div>
  );
}
