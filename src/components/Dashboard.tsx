import { useMemo, useRef, useState } from 'react';
import { Download, FileInput, Search, Upload } from 'lucide-react';
import type { AutoDocument, DocStatus, DocumentType, Store } from '../types';
import { DOC_TYPE_LABEL, STATUS_LABEL, isOverdue, nextStatus } from '../lib/documents';
import { formatDate, formatEuro } from '../lib/format';
import { calcTotals } from '../lib/money';
import { deliverShare, shareMessage } from '../lib/share';
import { isCompanyEmpty } from '../lib/storage';
import { documentMatchesQuery } from '../lib/vehicleId';
import { Modal, VehicleMark } from './ui';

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
  onStatus: (id: string, status: DocStatus) => void;
  onDuplicate: (id: string) => void;
  onNotify: (message: string, tone?: 'ok' | 'err') => void;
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
  onStatus,
  onDuplicate,
  onNotify,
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
    return [...store.documents]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .filter((doc) => filter === 'alle' || doc.type === filter)
      .filter((doc) => documentMatchesQuery(doc, query));
  }, [store.documents, query, filter]);

  const openInvoices = store.documents.filter((doc) => doc.type === 'factuur' && doc.status === 'openstaand');
  const openSum = openInvoices.reduce((sum, doc) => sum + calcTotals(doc).payable, 0);
  const quotes = store.documents.filter((doc) => doc.type === 'offerte' && doc.status !== 'omgezet').length;
  const overdueCount = store.documents.filter((doc) => isOverdue(doc)).length;

  async function shareDoc(doc: AutoDocument) {
    try {
      const result = await deliverShare(shareMessage(doc, store.company));
      onNotify(result === 'shared'
        ? 'Deelvenster geopend.'
        : 'Tekst gekopieerd. Plak deze in WhatsApp of e-mail.');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      onNotify('Het bericht kon niet worden gekopieerd.', 'err');
    }
  }

  function requestSample() {
    if (store.documents.length === 0 && isCompanyEmpty(store.company)) {
      onSample(true);
      return;
    }
    setReplaceCompany(isCompanyEmpty(store.company));
    setSampleOpen(true);
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Documenten</h1>
          <p className="lede">Facturen, offertes en overeenkomsten. Zonder account blijven ze op dit apparaat; ingelogd worden ze gesynchroniseerd.</p>
        </div>
      </div>

      {store.documents.length > 0 && isCompanyEmpty(store.company) && (
        <div className="banner">
          <span>Vul uw gegevens in zodat ze automatisch op elk document komen.</span>
          <button type="button" className="btn btn-soft btn-sm" onClick={onSettings}>Mijn gegevens</button>
        </div>
      )}

      {store.documents.length > 0 && (
        <div className="summary-bar" aria-label="Samenvatting">
          <div><span>Documenten</span><strong>{store.documents.length}</strong></div>
          <div>
            <span>Openstaand</span>
            <strong>{formatEuro(openSum)}</strong>
            {overdueCount > 0 && <em className="summary-alert">{overdueCount} vervallen</em>}
          </div>
          <div><span>Offertes</span><strong>{quotes}</strong></div>
        </div>
      )}

      <div className="toolbar">
        <label className="search">
          <Search size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Kenteken, chassisnummer, klant of nummer"
            aria-label="Zoeken"
          />
        </label>
        <div className="filters" role="group" aria-label="Filter op documenttype">
          {FILTERS.map((item) => (
            <button key={item.id} type="button" className="chip" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
      </div>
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

      {store.documents.length === 0 ? (
        <section className="empty">
          <FileInput size={36} />
          <h2>Welkom bij AutoPaper</h2>
          <p className="lede" style={{ marginInline: 'auto' }}>
            Maak een verkoopfactuur, offerte, koopovereenkomst of inkoopverklaring. Zonder account blijven de gegevens op dit apparaat.
          </p>
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={requestSample}>Voorbeelddata laden</button>
            <button type="button" className="btn" onClick={onSettings}>Mijn gegevens</button>
          </div>
        </section>
      ) : documents.length === 0 ? (
        <section className="empty">
          <h2>Geen documenten gevonden</h2>
          <p className="lede" style={{ marginInline: 'auto' }}>Pas uw zoekopdracht of filter aan.</p>
        </section>
      ) : (
        <div className="doc-list">
          {documents.map((doc) => {
            const totals = calcTotals(doc);
            const vehicleName = [doc.vehicle.merk, doc.vehicle.model].filter(Boolean).join(' ') || 'Voertuig';
            return (
              <article key={doc.id} className="doc-row">
                <div
                  className="doc-main"
                  role="link"
                  tabIndex={0}
                  onClick={() => onOpen(doc.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onOpen(doc.id);
                    }
                  }}
                >
                  <div className="doc-id">
                    <div className="doc-pills">
                      <span className={`badge badge-${doc.type}`}>{DOC_TYPE_LABEL[doc.type]}</span>
                      <button
                        type="button"
                        className={`badge badge-${doc.status} badge-status`}
                        aria-label={`Status ${STATUS_LABEL[doc.status]}. Klik om te wijzigen naar ${STATUS_LABEL[nextStatus(doc)]}.`}
                        onClick={(event) => {
                          event.stopPropagation();
                          onStatus(doc.id, nextStatus(doc));
                        }}
                      >
                        {STATUS_LABEL[doc.status]}
                      </button>
                      {isOverdue(doc) && <span className="badge badge-vervallen">Vervallen</span>}
                    </div>
                    <strong>{doc.number}</strong>
                    <span className="muted">{formatDate(doc.date)}</span>
                  </div>
                  <div className="doc-who">
                    <span className="customer-cell">{doc.party.name || 'Naamloos'}</span>
                    {doc.party.city ? <span className="muted">{doc.party.city}</span> : null}
                  </div>
                  <div className="doc-car">
                    <VehicleMark vehicle={doc.vehicle} size="sm" showEmpty />
                    <span className="muted">{vehicleName}</span>
                  </div>
                </div>
                <div className="doc-side">
                  <div className="doc-amount">{formatEuro(totals.payable)}</div>
                  <div className="doc-actions">
                    <button type="button" onClick={() => onOpen(doc.id)}>Bewerken</button>
                    <button type="button" onClick={() => onPdf(doc)}>PDF</button>
                    <button type="button" onClick={() => void shareDoc(doc)}>Delen</button>
                    <button type="button" onClick={() => onDuplicate(doc.id)}>Dupliceren</button>
                    {doc.type === 'offerte' && <button type="button" onClick={() => setConvertDoc(doc)}>Omzetten</button>}
                    <button type="button" className="danger" onClick={() => setPendingDelete(doc)}>Verwijderen</button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="utility-row">
        <button type="button" className="text-btn" onClick={requestSample}>Voorbeelddata laden</button>
        <button type="button" className="text-btn" onClick={onExport}><Download size={15} /> Back-up</button>
        <button type="button" className="text-btn" onClick={() => fileRef.current?.click()}><Upload size={15} /> Importeren</button>
      </div>
      <p className="footer-note">Zonder account blijven documenten in deze browser. Log in om ze te synchroniseren, of maak een back-up.</p>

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
            <span>Mijn gegevens vervangen door Autohuis De Linde</span>
          </label>
        </Modal>
      )}
    </div>
  );
}
