import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Moon, Plus, Sun } from 'lucide-react';
import type { AutoDocument, CustomerRecord, DocStatus, DocumentType, Party, Route, Store, ThemeMode } from './types';
import { AccountButton } from './components/AccountButton';
import { Customers } from './components/Customers';
import { Dashboard } from './components/Dashboard';
import { DeleteAccountDialog } from './components/DeleteAccountDialog';
import { DocumentSheet } from './components/DocumentSheet';
import { Editor } from './components/Editor';
import { PrivacyLink, PrivacyModal } from './components/PrivacyModal';
import { Settings } from './components/Settings';
import { Menu, Modal, ToastView } from './components/ui';
import { requestAccountDeletion } from './lib/account';
import { stampStore } from './lib/cloud';
import { listCustomers, removeCustomer, saveCustomerRecord, upsertCustomer } from './lib/customers';
import {
  bumpCounters,
  convertDocument,
  createDocument,
  DOC_TYPE_HINT,
  DOC_TYPE_LABEL,
  duplicateDocument,
  emptyStore,
} from './lib/documents';
import { downloadPdf, pdfFilename } from './lib/pdf';
import { appendSample } from './lib/sample';
import { clearAutoPaperStorage, exportPayload, loadStore, parseBackup, persistStore, THEME_KEY } from './lib/storage';
import { supabase } from './lib/supabase';
import { useCloudSync } from './lib/useCloudSync';
import { todayISO } from './lib/format';

interface Toast {
  message: string;
  tone: 'ok' | 'err';
}

function readTheme(): ThemeMode {
  const stored = localStorage.getItem(THEME_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export default function App() {
  const [store, setStore] = useState<Store>(() => loadStore());
  const [route, setRoute] = useState<Route>({ name: 'dashboard' });
  const [theme, setTheme] = useState<ThemeMode>(() => readTheme());
  const [toast, setToast] = useState<Toast | null>(null);
  const [paperDoc, setPaperDoc] = useState<AutoDocument | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [exportDoc, setExportDoc] = useState<AutoDocument | null>(null);
  const [pendingImport, setPendingImport] = useState<Store | null>(null);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [wipeOpen, setWipeOpen] = useState(false);
  const paperRef = useRef<HTMLElement>(null);
  const toastTimer = useRef<number | null>(null);
  const persistHold = useRef(false);
  const pushHold = useRef(false);

  const notify = useCallback((message: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ message, tone });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  }, []);
  const cloud = useCloudSync(store, setStore, notify, persistHold, pushHold);

  const openPrivacy = useCallback(() => setPrivacyOpen(true), []);

  function closeTransient() {
    setPrivacyOpen(false);
    setDeleteOpen(false);
    setWipeOpen(false);
    setDeleteError(null);
    setPendingImport(null);
    setPaperDoc(null);
    setExportDoc(null);
  }

  function wipeLocal() {
    persistHold.current = true;
    clearAutoPaperStorage();
    setStore(emptyStore());
    closeTransient();
    setRoute({ name: 'dashboard' });
    notify('De lokale gegevens in deze browser zijn gewist.');
    window.setTimeout(() => { persistHold.current = false; }, 0);
  }

  async function deleteAccount() {
    if (deleting) return;
    setDeleteError(null);
    setDeleting(true);
    pushHold.current = true;
    const result = await requestAccountDeletion();
    if (!result.ok) {
      pushHold.current = false;
      setDeleting(false);
      setDeleteError(result.message);
      return;
    }
    persistHold.current = true;
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) await supabase.auth.signOut({ scope: 'local' });
    } catch {
      try { await supabase.auth.signOut({ scope: 'local' }); } catch { /* De lokale sessie blijft dan staan tot de browser hem loslaat. */ }
    }
    clearAutoPaperStorage();
    setStore(emptyStore());
    closeTransient();
    setRoute({ name: 'dashboard' });
    setDeleting(false);
    notify('Je account en alle gegevens zijn definitief verwijderd.');
    window.setTimeout(() => {
      persistHold.current = false;
      pushHold.current = false;
    }, 0);
  }

  const onPaper = useCallback((doc: AutoDocument | null) => {
    setPaperDoc(doc);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_KEY, theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0c0e13' : '#f3efe6');
  }, [theme]);

  useEffect(() => {
    if (persistHold.current) return;
    const result = persistStore(store);
    if (!result.ok) notify(result.message, 'err');
  }, [store, notify]);

  useEffect(() => {
    const title = route.name === 'settings'
      ? 'Mijn gegevens — AutoPaper'
      : route.name === 'customers'
        ? 'Klantboek — AutoPaper'
        : route.name === 'editor'
          ? 'Document — AutoPaper'
          : 'AutoPaper — Voertuigdocumenten';
    document.title = title;
    window.scrollTo(0, 0);
  }, [route]);

  function create(type: DocumentType, party?: Party) {
    const created = createDocument(type, store);
    const doc = party ? { ...created.doc, party: { ...party } } : created.doc;
    setStore({ ...store, counters: created.counters, documents: [doc, ...store.documents] });
    setRoute({ name: 'editor', id: doc.id });
  }

  function duplicate(id: string) {
    const source = store.documents.find((doc) => doc.id === id);
    if (!source) return;
    const created = duplicateDocument(source, store);
    setStore({ ...store, counters: created.counters, documents: [created.doc, ...store.documents] });
    setRoute({ name: 'editor', id: created.doc.id });
    notify(`Kopie ${created.doc.number} gemaakt.`);
  }

  function remove(id: string) {
    setStore({ ...store, documents: store.documents.filter((doc) => doc.id !== id) });
    if (route.name === 'editor' && route.id === id) setRoute({ name: 'dashboard' });
    notify('Document verwijderd.');
  }

  function convert(id: string, target: 'factuur' | 'verkoopverklaring') {
    const source = store.documents.find((doc) => doc.id === id);
    if (!source || source.type !== 'offerte') return;
    const created = convertDocument(source, target, store);
    const now = created.doc.updatedAt;
    setStore({
      ...store,
      counters: created.counters,
      documents: [
        created.doc,
        ...store.documents.map((doc) => doc.id === id ? { ...doc, status: 'omgezet' as const, updatedAt: now } : doc),
      ],
    });
    setRoute({ name: 'editor', id: created.doc.id });
    notify(`Offerte omgezet naar ${target === 'factuur' ? 'factuur' : 'verkoopverklaring'} ${created.doc.number}.`);
  }

  function setStatus(id: string, status: DocStatus) {
    setStore((prev) => ({
      ...prev,
      documents: prev.documents.map((doc) => doc.id === id ? { ...doc, status, updatedAt: new Date().toISOString() } : doc),
    }));
  }

  function saveCustomer(party: Party) {
    if (party.name.trim().length < 2) {
      notify('Vul eerst de naam van de klant in.', 'err');
      return;
    }
    setStore((prev) => ({ ...prev, customers: upsertCustomer(prev.customers, party) }));
    notify(`${party.name.trim()} staat in het klantboek.`);
  }

  function saveRelation(record: CustomerRecord) {
    setStore((prev) => ({ ...prev, customers: saveCustomerRecord(prev.customers, record) }));
    notify(`${record.party.name.trim()} staat in het klantboek.`);
  }

  function deleteRelation(id: string) {
    setStore((prev) => ({ ...prev, customers: removeCustomer(prev.customers, id) }));
    notify('Relatie verwijderd uit het klantboek.');
  }

  function updateDocument(doc: AutoDocument) {
    setStore((prev) => ({
      ...prev,
      counters: bumpCounters(prev.counters, doc.number),
      documents: prev.documents.map((item) => item.id === doc.id ? { ...doc, updatedAt: new Date().toISOString() } : item),
    }));
  }

  async function downloadCurrent() {
    const node = paperRef.current;
    if (!node || !paperDoc) {
      notify('Het voorbeeld is nog niet klaar. Probeer het opnieuw.', 'err');
      return;
    }
    setPdfBusy(true);
    try {
      await downloadPdf(node, pdfFilename(paperDoc));
      notify('PDF gedownload.');
    } catch {
      notify('PDF maken is niet gelukt. Gebruik Afdrukken als alternatief.', 'err');
    } finally {
      setPdfBusy(false);
    }
  }

  function exportBackup() {
    const blob = new Blob([exportPayload(store)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `autopaper-backup-${todayISO()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    notify('Back-up gedownload.');
  }

  function requestImport(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseBackup(String(reader.result ?? ''));
      if (!parsed) {
        notify('Dit bestand is geen geldige AutoPaper-back-up.', 'err');
        return;
      }
      setPendingImport(parsed);
    };
    reader.onerror = () => notify('Het bestand kon niet worden gelezen.', 'err');
    reader.readAsText(file);
  }

  const active = route.name === 'editor' ? store.documents.find((doc) => doc.id === route.id) : undefined;

  const themeLabel = theme === 'dark' ? 'Lichte modus' : 'Donkere modus';

  return (
    <div className={route.name === 'editor' ? 'app app-editor' : 'app'}>
      <header className="topbar no-print">
        <button type="button" className="brand" onClick={() => setRoute({ name: 'dashboard' })}>
          <img className="brand-mark" src={`${import.meta.env.BASE_URL}autopaper-logo.png`} alt="" />
          <span>
            <strong>AutoPaper</strong>
            <small>Voertuigdocumenten</small>
          </span>
        </button>
        <nav className="nav" aria-label="Hoofdmenu">
          <button type="button" className={route.name === 'dashboard' ? 'nav-link active' : 'nav-link'} aria-current={route.name === 'dashboard' ? 'page' : undefined} onClick={() => setRoute({ name: 'dashboard' })}>Overzicht</button>
          <button type="button" className={route.name === 'customers' ? 'nav-link active' : 'nav-link'} aria-current={route.name === 'customers' ? 'page' : undefined} onClick={() => setRoute({ name: 'customers' })}>Klantboek</button>
          <button type="button" className={route.name === 'settings' ? 'nav-link active' : 'nav-link'} aria-current={route.name === 'settings' ? 'page' : undefined} onClick={() => setRoute({ name: 'settings' })}>Mijn gegevens</button>
          <button
            type="button"
            className="nav-link"
            aria-label={themeLabel}
            title={themeLabel}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            <span className="theme-label">Thema</span>
          </button>
        </nav>
        <div className="topbar-actions">
          <AccountButton
            email={cloud.email}
            phase={cloud.phase}
            ready={cloud.ready}
            onOpenPrivacy={openPrivacy}
            onDeleteAccount={() => {
              setDeleteError(null);
              setDeleteOpen(true);
            }}
          />
          <Menu
            label={<><Plus size={18} /> <span className="new-doc-full">Nieuw document</span><span className="new-doc-short">Nieuw</span></>}
            items={(['factuur', 'offerte', 'verkoopverklaring', 'inkoopverklaring'] as const).map((type) => ({
              id: type,
              title: DOC_TYPE_LABEL[type],
              description: DOC_TYPE_HINT[type],
              onClick: () => create(type),
            }))}
          />
        </div>
      </header>

      <main className="no-print">
        {route.name === 'dashboard' && (
          <Dashboard
            store={store}
            onOpen={(id) => setRoute({ name: 'editor', id })}
            onStatus={setStatus}
            onDuplicate={duplicate}
            onNotify={notify}
            onDelete={remove}
            onConvert={convert}
            onPdf={setExportDoc}
            onSample={(replaceCompany) => {
              setStore((prev) => appendSample(prev, replaceCompany));
              notify('Voorbeelddata geladen.');
            }}
            onExport={exportBackup}
            onImport={requestImport}
            onSettings={() => setRoute({ name: 'settings' })}
          />
        )}
        {route.name === 'customers' && (
          <Customers
            customers={store.customers}
            onSave={saveRelation}
            onDelete={deleteRelation}
            onCreateDocument={create}
          />
        )}
        {route.name === 'settings' && (
          <Settings
            company={store.company}
            counters={store.counters}
            signedIn={Boolean(cloud.email)}
            ready={cloud.ready}
            onChange={(company) => setStore((prev) => ({ ...prev, company, profileUpdatedAt: new Date().toISOString() }))}
            onExport={exportBackup}
            onImport={requestImport}
            onNotify={notify}
            onOpenPrivacy={openPrivacy}
            onDeleteAccount={() => {
              setDeleteError(null);
              setDeleteOpen(true);
            }}
            onWipeLocal={() => setWipeOpen(true)}
          />
        )}
        {route.name === 'editor' && active && (
          <Editor
            key={active.id}
            doc={active}
            company={store.company}
            documents={store.documents}
            customers={listCustomers(store.documents, store.customers, active.id)}
            pdfBusy={pdfBusy}
            onChange={updateDocument}
            onSaveCustomer={saveCustomer}
            onPaper={onPaper}
            onBack={() => setRoute({ name: 'dashboard' })}
            onDuplicate={() => duplicate(active.id)}
            onDelete={() => remove(active.id)}
            onConvert={(target) => convert(active.id, target)}
            onPdf={() => void downloadCurrent()}
            onPrint={() => window.print()}
            onNotify={notify}
            onOpenPrivacy={openPrivacy}
          />
        )}
        {route.name === 'editor' && !active && (
          <div className="page">
            <h1>Document niet gevonden</h1>
            <button type="button" className="btn" onClick={() => setRoute({ name: 'dashboard' })}>Terug naar overzicht</button>
            <PrivacyLink onOpen={openPrivacy} />
          </div>
        )}
        {route.name !== 'editor' && <PrivacyLink onOpen={openPrivacy} />}
      </main>

      {paperDoc && (
        <div className="capture-host" aria-hidden="true">
          <DocumentSheet ref={paperRef} doc={paperDoc} company={store.company} />
        </div>
      )}
      {exportDoc && (
        <ExportHost
          doc={exportDoc}
          company={store.company}
          onDone={() => {
            setExportDoc(null);
            notify('PDF gedownload.');
          }}
          onError={() => {
            setExportDoc(null);
            notify('PDF maken is niet gelukt. Open het document en gebruik Afdrukken.', 'err');
          }}
        />
      )}
      {pdfBusy && (
        <div className="modal-back no-print">
          <div className="pdf-busy"><Loader2 className="spin" size={18} /> PDF wordt gemaakt…</div>
        </div>
      )}
      {pendingImport && (
        <Modal
          title="Back-up terugzetten?"
          confirmLabel="Vervangen"
          danger
          onClose={() => setPendingImport(null)}
          onConfirm={() => {
            setStore(cloud.email ? stampStore(pendingImport) : pendingImport);
            setPendingImport(null);
            setRoute({ name: 'dashboard' });
            notify('Back-up teruggezet.');
          }}
        >
          <p>
            {cloud.email
              ? `Alle huidige documenten en gegevens in deze browser en in uw account worden vervangen door de back-up (${pendingImport.documents.length} documenten).`
              : `Alle huidige documenten en gegevens in deze browser worden vervangen door de back-up (${pendingImport.documents.length} documenten).`}
          </p>
        </Modal>
      )}
      {wipeOpen && (
        <Modal
          title="Lokale gegevens wissen?"
          confirmLabel="Lokale gegevens wissen"
          danger
          onClose={() => setWipeOpen(false)}
          onConfirm={wipeLocal}
        >
          <p>
            Dit wist in deze browser uw profielgegevens, alle opgeslagen documenten en het klantboek. Dit kan niet ongedaan worden gemaakt.
          </p>
        </Modal>
      )}
      {deleteOpen && (
        <DeleteAccountDialog
          busy={deleting}
          error={deleteError}
          onClose={() => { if (!deleting) setDeleteOpen(false); }}
          onConfirm={() => { void deleteAccount(); }}
        />
      )}
      {privacyOpen && <PrivacyModal onClose={() => setPrivacyOpen(false)} />}
      <ToastView toast={toast} />
    </div>
  );
}

function ExportHost({
  doc,
  company,
  onDone,
  onError,
}: {
  doc: AutoDocument;
  company: Store['company'];
  onDone: () => void;
  onError: () => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const done = useRef(onDone);
  const fail = useRef(onError);
  done.current = onDone;
  fail.current = onError;

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let cancel = false;
    downloadPdf(node, pdfFilename(doc))
      .then(() => { if (!cancel) done.current(); })
      .catch(() => { if (!cancel) fail.current(); });
    return () => { cancel = true; };
  }, [doc]);

  return (
    <div className="capture-host" aria-hidden="true">
      <DocumentSheet ref={ref} doc={doc} company={company} />
    </div>
  );
}
