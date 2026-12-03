import { useMemo, useRef, useState } from 'react';
import { Copy, Download, FileInput, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import type { AutoDocument, DocumentType, Store } from '../types';
import { DOC_TYPE_HINT, DOC_TYPE_LABEL, STATUS_LABEL } from '../lib/documents';
import { formatDate, formatEuro, normalizeKenteken } from '../lib/format';
import { calcTotals } from '../lib/money';
import { isCompanyEmpty } from '../lib/storage';
import { Menu, Modal, Plate } from './ui';

const FILTERS: Array<{ id: 'alle' | DocumentType; label: string }> = [
  { id: 'alle', label: 'Alle' },
  { id: 'factuur', label: 'Facturen' },
  { id: 'offerte', label: 'Offertes' },
  { id: 'verkoopverklaring', label: 'Verkoopverklaringen' },
  { id: 'inkoopverklaring', label: 'Inkoopverklaringen' },
];

interface DashboardProps {
  store: Store;
  onOpen: (id: string) => void;
  onCreate: (type: DocumentType) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onConvert: (id: string, target: 'factuur' | 'verkoopverklaring') => void;
  onPdf: (doc: AutoDocument) => void;
  onSample: (replaceCompany: boolean) => void;
  onExport: () => void;
  onImport: (file: File) => void;
  onSettings: () => void;
}

export function Dashboard({
  store,
  onOpen,
  onCreate,
  onDuplicate,
  onDelete,
  onConvert,
  onPdf,
  onSample,
  onExport,
  onImport,
  onSettings,
}: DashboardProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'alle' | DocumentType>('alle');
  const [pendingDelete, setPendingDelete] = useState<AutoDocument | null>(null);
  const [convertDoc, setConvertDoc] = useState<AutoDocument | null>(null);
  const [sampleOpen, setSampleOpen] = useState(false);
  const [replaceCompany, setReplaceCompany] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const documents = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const plate = normalizeKenteken(query);
    return [...store.documents]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .filter((doc) => filter === 'alle' || doc.type === filter)
      .filter((doc) => {
        if (!needle) return true;
        const haystack = [
          doc.number,
          doc.party.name,
          doc.party.city,
          doc.vehicle.merk,
          doc.vehicle.model,
          doc.vehicle.kenteken,
          normalizeKenteken(doc.vehicle.kenteken),
          doc.vehicle.vin,
        ].join(' ').toLowerCase();
        return haystack.includes(needle) || (plate.length >= 2 && normalizeKenteken(doc.vehicle.kenteken).includes(plate));
      });
  }, [store.documents, query, filter]);

  const openInvoices = store.documents.filter((doc) => doc.type === 'factuur' && doc.status === 'openstaand');
  const openSum = openInvoices.reduce((sum, doc) => sum + calcTotals(doc).payable, 0);
  const quotes = store.documents.filter((doc) => doc.type === 'offerte' && doc.status !== 'omgezet').length;

  function requestSample() {
    if (store.documents.length === 0 && isCompanyEmpty(store.company)) {
      onSample(true);
      return;
    }
    setReplaceCompany(isCompanyEmpty(store.company));
    setSampleOpen(true);
  }

  const menuItems = (['factuur', 'offerte', 'verkoopverklaring', 'inkoopverklaring'] as const).map((type) => ({
    id: type,
    title: DOC_TYPE_LABEL[type],
    description: DOC_TYPE_HINT[type],
    onClick: () => onCreate(type),
  }));

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Documenten</h1>
          <p className="lede">Facturen, offertes en overeenkomsten voor uw autobedrijf. Alles blijft in deze browser.</p>
        </div>
        <div className="actions">
          <Menu label={<><Plus size={18} /> Nieuw document</>} items={menuItems} />
        </div>
      </div>

      {store.documents.length > 0 && isCompanyEmpty(store.company) && (
        <div className="banner">
          <span>Vul uw bedrijfsgegevens in zodat ze automatisch op elk document komen.</span>
          <button type="button" className="btn btn-soft btn-sm" onClick={onSettings}>Bedrijfsgegevens</button>
        </div>
      )}

      {store.documents.length > 0 && (
        <div className="stat-row">
          <div className="stat"><span>Documenten</span><strong>{store.documents.length}</strong></div>
          <div className="stat"><span>Openstaande facturen</span><strong>{formatEuro(openSum)}</strong></div>
          <div className="stat"><span>Open offertes</span><strong>{quotes}</strong></div>
        </div>
      )}

      <div className="toolbar">
        <label className="search">
          <Search size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Kenteken, klant of nummer"
            aria-label="Zoeken"
          />
        </label>
        <button type="button" className="btn btn-ghost" onClick={requestSample}>Voorbeelddata laden</button>
        <button type="button" className="btn btn-ghost" onClick={onExport}><Download size={16} /> Back-up</button>
        <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()}><Upload size={16} /> Importeren</button>
        <input
          ref={fileRef}
          hidden
          type="file"
          accept="application/json,.json"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) onImport(file);
          }}
        />
      </div>

      <div className="filters" role="group" aria-label="Filter op documenttype">
        {FILTERS.map((item) => (
          <button key={item.id} type="button" className="chip" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>
            {item.label}
          </button>
        ))}
      </div>

      {store.documents.length === 0 ? (
        <section className="empty">
          <FileInput size={36} />
          <h2>Welkom bij AutoPaper</h2>
          <p className="lede" style={{ marginInline: 'auto' }}>
            Maak een verkoopfactuur, offerte, koopovereenkomst of inkoopverklaring. Geen account nodig: de gegevens blijven op dit apparaat.
          </p>
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={requestSample}>Voorbeelddata laden</button>
            <button type="button" className="btn" onClick={onSettings}>Bedrijfsgegevens</button>
          </div>
        </section>
      ) : documents.length === 0 ? (
        <section className="empty">
          <h2>Geen documenten gevonden</h2>
          <p className="lede" style={{ marginInline: 'auto' }}>Pas uw zoekopdracht of filter aan.</p>
        </section>
      ) : (
        <>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Nummer</th>
                  <th>Datum</th>
                  <th>Klant</th>
                  <th>Voertuig</th>
                  <th className="num">Bedrag</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {documents.map((doc) => {
                  const totals = calcTotals(doc);
                  return (
                    <tr key={doc.id} onClick={() => onOpen(doc.id)}>
                      <td><span className={`badge badge-${doc.type}`}>{DOC_TYPE_LABEL[doc.type]}</span></td>
                      <td>{doc.number}</td>
                      <td>{formatDate(doc.date)}</td>
                      <td>
                        <div className="customer-cell">
                          {doc.party.name || 'Naamloos'}
                          <small>{doc.party.city}</small>
                        </div>
                      </td>
                      <td>
                        <div className="vehicle-cell">
                          {doc.vehicle.kenteken ? <Plate value={doc.vehicle.kenteken} size="sm" /> : <small>Geen kenteken</small>}
                          <small>{[doc.vehicle.merk, doc.vehicle.model].filter(Boolean).join(' ') || 'Voertuig'}</small>
                        </div>
                      </td>
                      <td className="num">{formatEuro(totals.payable)}</td>
                      <td><span className={`badge badge-${doc.status}`}>{STATUS_LABEL[doc.status]}</span></td>
                      <td>
                        <div className="row-actions" onClick={(event) => event.stopPropagation()}>
                          <button type="button" className="icon-btn tiny" title="Bewerken" aria-label="Bewerken" onClick={() => onOpen(doc.id)}><Pencil size={16} /></button>
                          <button type="button" className="icon-btn tiny" title="Dupliceren" aria-label="Dupliceren" onClick={() => onDuplicate(doc.id)}><Copy size={16} /></button>
                          {doc.type === 'offerte' && (
                            <button type="button" className="icon-btn tiny" title="Omzetten" aria-label="Omzetten" onClick={() => setConvertDoc(doc)}><FileInput size={16} /></button>
                          )}
                          <button type="button" className="icon-btn tiny" title="Download PDF" aria-label="Download PDF" onClick={() => onPdf(doc)}><Download size={16} /></button>
                          <button type="button" className="icon-btn tiny" title="Verwijderen" aria-label="Verwijderen" onClick={() => setPendingDelete(doc)}><Trash2 size={16} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="card-list">
            {documents.map((doc) => {
              const totals = calcTotals(doc);
              return (
                <article key={doc.id} className="doc-card">
                  <header>
                    <span className={`badge badge-${doc.type}`}>{DOC_TYPE_LABEL[doc.type]}</span>
                    <span className={`badge badge-${doc.status}`}>{STATUS_LABEL[doc.status]}</span>
                  </header>
                  <button type="button" className="stretch" onClick={() => onOpen(doc.id)}>
                    <h3>{doc.number}</h3>
                    <div>{doc.party.name || 'Naamloos'} · {formatDate(doc.date)}</div>
                    <div style={{ marginTop: 8 }}>{doc.vehicle.kenteken ? <Plate value={doc.vehicle.kenteken} size="sm" /> : 'Geen kenteken'}</div>
                    <div>{[doc.vehicle.merk, doc.vehicle.model].filter(Boolean).join(' ') || 'Voertuig'}</div>
                    <strong>{formatEuro(totals.payable)}</strong>
                  </button>
                  <div className="card-actions">
                    <button type="button" className="btn btn-sm" onClick={() => onOpen(doc.id)}>Bewerken</button>
                    <button type="button" className="btn btn-sm" onClick={() => onDuplicate(doc.id)}>Dupliceren</button>
                    {doc.type === 'offerte' && <button type="button" className="btn btn-sm" onClick={() => setConvertDoc(doc)}>Omzetten</button>}
                    <button type="button" className="btn btn-sm" onClick={() => onPdf(doc)}>PDF</button>
                    <button type="button" className="btn btn-sm btn-danger" onClick={() => setPendingDelete(doc)}>Wissen</button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      <p className="footer-note">Documenten blijven in deze browser. Maak een back-up als u ze wilt bewaren of meenemen.</p>

      {pendingDelete && (
        <Modal
          title="Document verwijderen?"
          confirmLabel="Verwijderen"
          danger
          onClose={() => setPendingDelete(null)}
          onConfirm={() => {
            onDelete(pendingDelete.id);
            setPendingDelete(null);
          }}
        >
          <p>Dit verwijdert {pendingDelete.number} van {pendingDelete.party.name || 'deze klant'} definitief uit deze browser.</p>
        </Modal>
      )}

      {convertDoc && (
        <div className="modal-back no-print" onMouseDown={() => setConvertDoc(null)}>
          <div className="modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}>
            <h2>Offerte omzetten</h2>
            <p>Kies welk document u wilt maken op basis van {convertDoc.number}. De offerte wordt gemarkeerd als omgezet.</p>
            <div className="actions" style={{ flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary" onClick={() => { onConvert(convertDoc.id, 'factuur'); setConvertDoc(null); }}>Omzetten naar factuur</button>
              <button type="button" className="btn" onClick={() => { onConvert(convertDoc.id, 'verkoopverklaring'); setConvertDoc(null); }}>Omzetten naar verkoopverklaring</button>
              <button type="button" className="btn btn-ghost" onClick={() => setConvertDoc(null)}>Annuleren</button>
            </div>
          </div>
        </div>
      )}

      {sampleOpen && (
        <Modal
          title="Voorbeelddata laden"
          confirmLabel="Toevoegen"
          onClose={() => setSampleOpen(false)}
          onConfirm={() => {
            onSample(replaceCompany);
            setSampleOpen(false);
          }}
        >
          <p>Er worden vijf voorbeelddocumenten toegevoegd. Bestaande documenten blijven bewaard.</p>
          <label className="check">
            <input type="checkbox" checked={replaceCompany} onChange={(event) => setReplaceCompany(event.target.checked)} />
            <span>Bedrijfsgegevens vervangen door Autohuis De Linde</span>
          </label>
        </Modal>
      )}
    </div>
  );
}
