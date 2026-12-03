import { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, Copy, Download, Loader2, Printer, Share2, Trash2 } from 'lucide-react';
import type { AutoDocument, Company, CustomerRecord, LineItem, Party, Vehicle } from '../types';
import { customerLabel } from '../lib/customers';
import {
  DOC_TYPE_LABEL,
  ID_LABEL,
  PAYMENT_LABEL,
  PAYMENT_METHODS,
  PURCHASE_METHODS,
  STATUS_LABEL,
  STATUS_OPTIONS,
  WARRANTY_PRESETS,
  isOverdue,
  payableLabel,
  priceLabel,
} from '../lib/documents';
import { epcPayload } from '../lib/epc';
import { addDaysISO, formatBtw, formatEuro, formatIban, formatKenteken, formatPostcode, formatVin } from '../lib/format';
import { calcTotals, splitVat } from '../lib/money';
import { lookupRdw } from '../lib/rdw';
import { deliverShare, shareMessage } from '../lib/share';
import { decodeVin } from '../lib/vin';
import { ID_MODE_OPTIONS, vehicleMode, vinStatus } from '../lib/vehicleId';
import { DocumentSheet } from './DocumentSheet';
import { PrivacyLink } from './PrivacyModal';
import { SignaturePad } from './SignaturePad';
import { CountrySelect, EuroInput, Field, KmInput, Modal, PaperStage, PlateField, Segmented, VinField, useMinWidth } from './ui';

const QUICK_LINES = ['Afleverkosten', 'Garantiepakket', 'Accessoires', 'Banden', 'Leges'];
const FUELS = ['Benzine', 'Diesel', 'Elektrisch', 'Hybride', 'Plug-in hybride', 'LPG', 'CNG', 'Waterstof'];
const COLORS = ['Zwart', 'Wit', 'Grijs', 'Zilver', 'Blauw', 'Rood', 'Groen', 'Bruin', 'Beige', 'Oranje', 'Geel'];

interface EditorProps {
  doc: AutoDocument;
  company: Company;
  documents: AutoDocument[];
  customers: CustomerRecord[];
  pdfBusy: boolean;
  onChange: (doc: AutoDocument) => void;
  onSaveCustomer: (party: Party) => void;
  onPaper: (doc: AutoDocument | null) => void;
  onBack: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onConvert: (target: 'factuur' | 'verkoopverklaring') => void;
  onPdf: () => void;
  onPrint: () => void;
  onNotify: (message: string, tone?: 'ok' | 'err') => void;
  onOpenPrivacy: () => void;
}

export function Editor({
  doc,
  company,
  documents,
  customers,
  pdfBusy,
  onChange,
  onSaveCustomer,
  onPaper,
  onBack,
  onDuplicate,
  onDelete,
  onConvert,
  onPdf,
  onPrint,
  onNotify,
  onOpenPrivacy,
}: EditorProps) {
  const [tab, setTab] = useState<'form' | 'preview'>('form');
  const [rdwState, setRdwState] = useState<'idle' | 'loading' | 'ok' | 'err'>('idle');
  const [rdwMessage, setRdwMessage] = useState('');
  const [vinState, setVinState] = useState<'idle' | 'loading' | 'ok' | 'warn' | 'err'>('idle');
  const [vinMessage, setVinMessage] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const skipSaveFlash = useRef(true);
  const desktop = useMinWidth(1100);
  const sales = doc.type !== 'inkoopverklaring';
  const totals = calcTotals(doc);
  const duplicateNumber = documents.some((item) => item.id !== doc.id && item.number.trim() && item.number.trim() === doc.number.trim());
  const source = doc.sourceId ? documents.find((item) => item.id === doc.sourceId) : undefined;

  useEffect(() => {
    onPaper(doc);
  }, [doc, onPaper]);

  useEffect(() => () => onPaper(null), [onPaper]);

  useEffect(() => {
    if (skipSaveFlash.current) {
      skipSaveFlash.current = false;
      return;
    }
    setJustSaved(true);
    const timer = window.setTimeout(() => setJustSaved(false), 1600);
    return () => window.clearTimeout(timer);
  }, [doc.updatedAt]);

  function patch(partial: Partial<AutoDocument>) {
    onChange({ ...doc, ...partial });
  }

  function patchVehicle(partial: Partial<Vehicle>) {
    patch({ vehicle: { ...doc.vehicle, ...partial } });
  }

  function patchTrade(partial: Partial<AutoDocument['tradeIn']>) {
    patch({ tradeIn: { ...doc.tradeIn, ...partial } });
  }

  function patchParty(partial: Partial<Party>) {
    patch({ party: { ...doc.party, ...partial } });
  }

  async function fetchRdw() {
    setRdwState('loading');
    setRdwMessage('');
    try {
      const result = await lookupRdw(doc.vehicle.kenteken);
      const vehicle = { ...doc.vehicle };
      const filled = result.vehicle;
      if (filled.kenteken?.trim()) vehicle.kenteken = formatKenteken(filled.kenteken);
      if (filled.merk?.trim()) vehicle.merk = filled.merk;
      if (filled.model?.trim()) vehicle.model = filled.model;
      if (filled.bouwjaar?.trim()) vehicle.bouwjaar = filled.bouwjaar;
      if (filled.kilometerstand?.trim()) vehicle.kilometerstand = filled.kilometerstand;
      if (filled.vin?.trim()) vehicle.vin = filled.vin;
      if (filled.brandstof?.trim()) vehicle.brandstof = filled.brandstof;
      if (filled.kleur?.trim()) vehicle.kleur = filled.kleur;
      if (filled.meldcode?.trim()) vehicle.meldcode = filled.meldcode;
      if (filled.apkVervaldatum?.trim()) vehicle.apkVervaldatum = filled.apkVervaldatum;
      patch({ vehicle });
      setRdwState('ok');
      setRdwMessage(result.fuelNote
        ? `Voertuig gevonden. ${result.fuelNote} Controleer de gegevens voor gebruik.`
        : 'Gegevens overgenomen van RDW. Controleer ze voor gebruik.');
      onNotify(result.fuelNote ? `Voertuig gevonden. ${result.fuelNote}` : 'RDW-gegevens ingevuld. Controleer ze voor gebruik.', result.fuelNote ? 'err' : 'ok');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'RDW is niet bereikbaar.';
      setRdwState('err');
      setRdwMessage(message);
      onNotify(message, 'err');
    }
  }

  async function fetchVin() {
    setVinState('loading');
    setVinMessage('');
    try {
      const result = await decodeVin(doc.vehicle.vin);
      const vehicle = { ...doc.vehicle };
      (['merk', 'model', 'bouwjaar', 'brandstof'] as const).forEach((key) => {
        const value = result.vehicle[key];
        if (value && value.trim()) vehicle[key] = value;
      });
      patch({ vehicle });
      setVinState(result.tone);
      setVinMessage(result.message);
      onNotify(result.message, 'ok');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Het chassisnummer kon niet worden gedecodeerd.';
      setVinState('err');
      setVinMessage(message);
      onNotify(message, 'err');
    }
  }

  function addLine(description: string) {
    const line: LineItem = { id: crypto.randomUUID(), description, amount: 0 };
    patch({ lineItems: [...doc.lineItems, line] });
  }

  async function shareDoc() {
    try {
      const result = await deliverShare(shareMessage(doc, company));
      onNotify(result === 'shared'
        ? 'Deelvenster geopend.'
        : 'Tekst gekopieerd. Plak deze in WhatsApp of e-mail.');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      onNotify('Het bericht kon niet worden gekopieerd.', 'err');
    }
  }

  function handlePdf() {
    const missing: string[] = [];
    if (!company.name.trim()) missing.push(company.profileType === 'particulier' ? 'naam' : 'bedrijfsnaam');
    if (!doc.party.name.trim()) missing.push(doc.type === 'inkoopverklaring' ? 'verkoper' : 'klant');
    const identified = vehicleMode(doc.vehicle) === 'vin' ? doc.vehicle.vin.trim() : doc.vehicle.kenteken.trim();
    if (!identified && !doc.vehicle.merk.trim()) missing.push('voertuig');
    if (missing.length) onNotify(`PDF wordt gemaakt. Nog leeg: ${missing.join(', ')}.`, 'err');
    onPdf();
  }

  const warrantyCustom = !WARRANTY_PRESETS.includes(doc.warranty as typeof WARRANTY_PRESETS[number]);
  const methods = doc.type === 'inkoopverklaring' ? PURCHASE_METHODS : PAYMENT_METHODS;
  const contracts = doc.type === 'verkoopverklaring' || doc.type === 'inkoopverklaring';
  const dealerIsSeller = doc.type === 'verkoopverklaring';
  const priceEntry = doc.vatMode === 'btw' && sales;
  const vehicleSplit = splitVat(doc.vehiclePrice, doc.priceIncludesVat);
  const qrReady = doc.type === 'factuur' && Boolean(epcPayload({
    name: company.name,
    iban: doc.iban || company.iban,
    amount: totals.payable,
    reference: doc.number || 'Factuur',
  }));
  const idMode = vehicleMode(doc.vehicle);
  const tradeMode = vehicleMode(doc.tradeIn);
  const vinLook = vinStatus(doc.vehicle.vin);
  const modeHint = idMode === 'eu'
    ? 'Wit Europees kenteken. Het land staat in de blauwe balk. Spaties en streepjes blijven staan.'
    : idMode === 'vin'
      ? 'Voor import, export of een voertuig zonder kenteken. Het chassisnummer is dan het kenmerk.'
      : 'Geel Nederlands kenteken. Gegevens kunnen via RDW worden opgehaald.';

  return (
    <div className="editor-shell">
      <div className="editor-bar no-print">
        <button type="button" className="btn btn-ghost" onClick={onBack}><ChevronLeft size={18} /> Overzicht</button>
        <div className="editor-title">
          <div className="row">
            <span className={`badge badge-${doc.type}`}>{DOC_TYPE_LABEL[doc.type]}</span>
            {isOverdue(doc) && <span className="badge badge-vervallen">Vervallen</span>}
            <h1>{doc.number || 'Concept'}</h1>
          </div>
          <div className={justSaved ? 'saved saved-live' : 'saved'}>
            <Check size={14} /> {justSaved ? 'Opgeslagen' : 'Automatisch opgeslagen'}
          </div>
        </div>
        <div className="editor-actions">
          <button type="button" className="btn" onClick={onDuplicate}><Copy size={16} /> Dupliceren</button>
          <button type="button" className="btn" onClick={() => void shareDoc()}><Share2 size={16} /> Deel / Kopieer tekst</button>
          <button type="button" className="btn" onClick={onPrint}><Printer size={16} /> Afdrukken</button>
          <button type="button" className="btn btn-primary" onClick={handlePdf} disabled={pdfBusy}>
            {pdfBusy ? <Loader2 size={16} className="spin" /> : <Download size={16} />} Download PDF
          </button>
        </div>
      </div>

      <div className="mobile-tabs no-print">
        <Segmented
          label="Weergave"
          value={tab}
          onChange={setTab}
          options={[{ value: 'form', label: 'Bewerken' }, { value: 'preview', label: 'A4 Voorbeeld' }]}
        />
      </div>

      <div className="editor-layout">
        <form className={tab === 'form' ? 'form-pane no-print' : 'form-pane is-hidden no-print'} onSubmit={(event) => event.preventDefault()}>
          {source && <div className="banner">Gemaakt vanuit {DOC_TYPE_LABEL[source.type]} {source.number}.</div>}
          <div className="mobile-share">
            <button type="button" className="btn" onClick={() => void shareDoc()}><Share2 size={16} /> Deel / Kopieer tekst</button>
          </div>

          <section className="card">
            <header className="card-head"><h2>Document</h2></header>
            <div className="card-body">
              <div className="grid-2">
                <Field label="Documentnummer" htmlFor="number">
                  <input id="number" className="control" value={doc.number} onChange={(event) => {
                    const number = event.target.value;
                    patch({
                      number,
                      paymentReference: doc.paymentReference === doc.number ? number : doc.paymentReference,
                    });
                  }} />
                  {duplicateNumber && <p className="field-error">Dit documentnummer bestaat al.</p>}
                </Field>
                <Field label="Status" htmlFor="status">
                  <select id="status" className="control" value={doc.status} onChange={(event) => patch({ status: event.target.value as AutoDocument['status'] })}>
                    {STATUS_OPTIONS[doc.type].map((status) => <option key={status} value={status}>{STATUS_LABEL[status]}</option>)}
                  </select>
                </Field>
                <Field label="Datum" htmlFor="date">
                  <input id="date" className="control" type="date" value={doc.date} onChange={(event) => patch({ date: event.target.value })} />
                </Field>
                {doc.type === 'factuur' && (
                  <Field label="Vervaldatum" htmlFor="due" hint={`Standaard ${company.paymentTermDays || 14} dagen`}>
                    <input id="due" className="control" type="date" value={doc.dueDate} onChange={(event) => patch({ dueDate: event.target.value })} />
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => patch({ dueDate: addDaysISO(doc.date, company.paymentTermDays || 14) })}>
                      + {company.paymentTermDays || 14} dagen
                    </button>
                    {isOverdue(doc) && <p className="field-error">De vervaldatum is verstreken. Op het overzicht staat deze factuur als vervallen.</p>}
                  </Field>
                )}
                {doc.type === 'offerte' && (
                  <Field label="Geldig tot" htmlFor="valid">
                    <input id="valid" className="control" type="date" value={doc.validUntil} onChange={(event) => patch({ validUntil: event.target.value })} />
                  </Field>
                )}
                {doc.type === 'verkoopverklaring' && (
                  <Field label="Leverdatum" htmlFor="delivery">
                    <input id="delivery" className="control" type="date" value={doc.deliveryDate} onChange={(event) => patch({ deliveryDate: event.target.value })} />
                  </Field>
                )}
                {doc.type !== 'factuur' && (
                  <Field label="Plaats" htmlFor="place" hint="Voor de ondertekening">
                    <input id="place" className="control" value={doc.place} onChange={(event) => patch({ place: event.target.value })} />
                  </Field>
                )}
              </div>
            </div>
          </section>

          <section className="card">
            <header className="card-head">
              <h2>{doc.type === 'inkoopverklaring' ? 'Verkoper' : 'Klant'}</h2>
            </header>
            <div className="card-body">
              <Field
                label="Kies bestaande klant"
                htmlFor="customer-book"
                hint={customers.length ? 'Uit het klantboek en eerdere documenten.' : 'Bewaar een relatie in het klantboek, of vul de gegevens hier in.'}
              >
                <select
                  id="customer-book"
                  className="control"
                  value=""
                  disabled={customers.length === 0}
                  onChange={(event) => {
                    const found = customers.find((item) => item.id === event.target.value);
                    if (found) patch({ party: { ...found.party } });
                  }}
                >
                  <option value="">{customers.length ? 'Kies bestaande klant…' : 'Nog geen klanten'}</option>
                  {customers.map((item) => (
                    <option key={item.id} value={item.id}>{customerLabel(item.party)}</option>
                  ))}
                </select>
              </Field>
              <div className="sign-actions">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => onSaveCustomer(doc.party)}>Bewaar in klantboek</button>
              </div>
              <Segmented
                label="Type relatie"
                value={doc.party.kind}
                onChange={(kind) => patchParty({ kind })}
                options={[{ value: 'particulier', label: 'Particulier' }, { value: 'bedrijf', label: 'Bedrijf' }]}
              />
              <div className="grid-2">
                <Field label={doc.party.kind === 'bedrijf' ? 'Bedrijfsnaam' : 'Naam'} htmlFor="party-name">
                  <input id="party-name" className="control" value={doc.party.name} onChange={(event) => patchParty({ name: event.target.value })} />
                </Field>
                {doc.party.kind === 'bedrijf' && (
                  <Field label="Contactpersoon" htmlFor="contact">
                    <input id="contact" className="control" value={doc.party.contact} onChange={(event) => patchParty({ contact: event.target.value })} />
                  </Field>
                )}
                <Field label="Adres" htmlFor="address">
                  <input id="address" className="control" value={doc.party.address} onChange={(event) => patchParty({ address: event.target.value })} />
                </Field>
                <Field label="Postcode" htmlFor="postcode">
                  <input id="postcode" className="control" value={doc.party.postcode} onChange={(event) => patchParty({ postcode: formatPostcode(event.target.value) })} />
                </Field>
                <Field label="Plaats" htmlFor="city">
                  <input id="city" className="control" value={doc.party.city} onChange={(event) => patchParty({ city: event.target.value })} />
                </Field>
                <Field label="Telefoon" htmlFor="phone">
                  <input id="phone" className="control" value={doc.party.phone} onChange={(event) => patchParty({ phone: event.target.value })} />
                </Field>
                <Field label="E-mail" htmlFor="email">
                  <input id="email" className="control" type="email" value={doc.party.email} onChange={(event) => patchParty({ email: event.target.value })} />
                </Field>
                {doc.party.kind === 'bedrijf' && (
                  <>
                    <Field label="KvK-nummer" htmlFor="kvk">
                      <input id="kvk" className="control" value={doc.party.kvk} onChange={(event) => patchParty({ kvk: event.target.value })} />
                    </Field>
                    <Field label="Btw-nummer" htmlFor="btw">
                      <input id="btw" className="control" value={doc.party.btw} onChange={(event) => patchParty({ btw: formatBtw(event.target.value) })} />
                    </Field>
                  </>
                )}
                {doc.type === 'inkoopverklaring' && (
                  <>
                    <Field label="Legitimatiebewijs" htmlFor="id-type">
                      <select id="id-type" className="control" value={doc.party.idType} onChange={(event) => patchParty({ idType: event.target.value as Party['idType'] })}>
                        <option value="">Geen / niet vastgelegd</option>
                        {Object.entries(ID_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </Field>
                    <Field label="Documentnummer" htmlFor="id-number">
                      <input id="id-number" className="control" value={doc.party.idNumber} onChange={(event) => patchParty({ idNumber: event.target.value })} />
                    </Field>
                  </>
                )}
              </div>
            </div>
          </section>

          <section className="card">
            <header className="card-head"><h2>Voertuig</h2></header>
            <div className="card-body">
              <Field label="Identificatie" hint={modeHint}>
                <Segmented
                  className="segmented-id"
                  label="Voertuigidentificatie"
                  value={idMode}
                  onChange={(next) => {
                    setRdwState('idle');
                    setVinState('idle');
                    patchVehicle({ idMode: next });
                  }}
                  options={ID_MODE_OPTIONS}
                />
              </Field>
              {idMode === 'nl' && (
                <Field label="Kenteken" htmlFor="kenteken">
                  <div className="plate-row">
                    <PlateField
                      id="kenteken"
                      tone="nl"
                      value={doc.vehicle.kenteken}
                      placeholder="XX-999-X"
                      onChange={(kenteken) => { setRdwState('idle'); patchVehicle({ kenteken }); }}
                    />
                    <button type="button" className="btn rdw-btn" onClick={fetchRdw} disabled={rdwState === 'loading'}>
                      {rdwState === 'loading' ? <Loader2 size={16} className="spin" /> : null}
                      Haal gegevens op bij RDW
                    </button>
                  </div>
                  {rdwState === 'err' && <p className="field-error">{rdwMessage}</p>}
                  {rdwState === 'ok' && <p className="field-ok">{rdwMessage}</p>}
                </Field>
              )}
              {idMode === 'eu' && (
                <>
                  <Field label="Land" htmlFor="eu-country">
                    <CountrySelect id="eu-country" value={doc.vehicle.euCountry} onChange={(euCountry) => patchVehicle({ euCountry })} />
                  </Field>
                  <Field label="Kenteken" htmlFor="kenteken" hint="Bijvoorbeeld B-AB 1234, 1-ABC-234 of AB-123-CD.">
                    <PlateField
                      id="kenteken"
                      tone="eu"
                      country={doc.vehicle.euCountry}
                      value={doc.vehicle.kenteken}
                      placeholder="B-AB 1234"
                      onChange={(kenteken) => patchVehicle({ kenteken })}
                    />
                  </Field>
                </>
              )}
              {idMode === 'vin' && (
                <Field label="Chassisnummer (VIN)" htmlFor="vin">
                  <div className="plate-row">
                    <VinField
                      id="vin"
                      value={doc.vehicle.vin}
                      onChange={(vin) => { setVinState('idle'); patchVehicle({ vin }); }}
                    />
                    <button type="button" className="btn rdw-btn" onClick={fetchVin} disabled={vinState === 'loading'}>
                      {vinState === 'loading' ? <Loader2 size={16} className="spin" /> : null}
                      Decodeer VIN
                    </button>
                  </div>
                  {vinState === 'idle' && <p className={vinLook.tone === 'ok' ? 'field-ok' : vinLook.tone === 'warn' ? 'field-warn' : 'hint'}>{vinLook.hint}</p>}
                  {vinState === 'ok' && <p className="field-ok">{vinMessage}</p>}
                  {vinState === 'warn' && <p className="field-warn">{vinMessage}</p>}
                  {vinState === 'err' && <p className="field-error">{vinMessage}</p>}
                </Field>
              )}
              <div className="grid-2">
                <Field label="Merk" htmlFor="merk"><input id="merk" className="control" value={doc.vehicle.merk} onChange={(event) => patchVehicle({ merk: event.target.value })} /></Field>
                <Field label="Model" htmlFor="model"><input id="model" className="control" value={doc.vehicle.model} onChange={(event) => patchVehicle({ model: event.target.value })} /></Field>
                <Field label="Bouwjaar" htmlFor="year"><input id="year" className="control" inputMode="numeric" maxLength={4} value={doc.vehicle.bouwjaar} onChange={(event) => patchVehicle({ bouwjaar: event.target.value.replace(/\D/g, '').slice(0, 4) })} /></Field>
                <Field label="Kilometerstand" htmlFor="km"><KmInput id="km" value={doc.vehicle.kilometerstand} onChange={(kilometerstand) => patchVehicle({ kilometerstand })} /></Field>
                <Field label="Brandstof" htmlFor="fuel">
                  <input id="fuel" className="control" list="brandstoffen" value={doc.vehicle.brandstof} onChange={(event) => patchVehicle({ brandstof: event.target.value })} />
                </Field>
                <Field label="Kleur" htmlFor="color">
                  <input id="color" className="control" list="kleuren" value={doc.vehicle.kleur} onChange={(event) => patchVehicle({ kleur: event.target.value })} />
                </Field>
                {idMode !== 'vin' && (
                  <Field label="Chassisnummer" htmlFor="vin">
                    <div className="vin-inline">
                      <input
                        id="vin"
                        className="control vin-input"
                        value={doc.vehicle.vin}
                        placeholder="Optioneel"
                        autoCapitalize="characters"
                        autoCorrect="off"
                        autoComplete="off"
                        spellCheck={false}
                        maxLength={17}
                        onChange={(event) => patchVehicle({ vin: formatVin(event.target.value) })}
                      />
                      <span className={`vin-count${vinLook.tone === 'ok' ? ' is-ok' : ''}${vinLook.tone === 'warn' ? ' is-warn' : ''}`}>{vinLook.countLabel}</span>
                    </div>
                    <p className={vinLook.tone === 'ok' ? 'field-ok' : vinLook.tone === 'warn' ? 'field-warn' : 'hint'}>
                      {doc.vehicle.vin.trim() ? vinLook.hint : 'Optioneel. Een standaard VIN heeft 17 tekens.'}
                    </p>
                  </Field>
                )}
                <Field label="Meldcode" htmlFor="meldcode"><input id="meldcode" className="control" value={doc.vehicle.meldcode} onChange={(event) => patchVehicle({ meldcode: event.target.value })} /></Field>
                <Field label="APK-vervaldatum" htmlFor="apk"><input id="apk" className="control" type="date" value={doc.vehicle.apkVervaldatum} onChange={(event) => patchVehicle({ apkVervaldatum: event.target.value })} /></Field>
              </div>
              <datalist id="brandstoffen">{FUELS.map((fuel) => <option key={fuel} value={fuel} />)}</datalist>
              <datalist id="kleuren">{COLORS.map((color) => <option key={color} value={color} />)}</datalist>
            </div>
          </section>

          <section className="card">
            <header className="card-head"><h2>Prijzen</h2></header>
            <div className="card-body">
              {sales && (
                <>
                  <p className="subhead">Btw of marge</p>
                  <Segmented
                    label="Btw-regime"
                    value={doc.vatMode}
                    onChange={(vatMode) => patch({ vatMode })}
                    options={[{ value: 'btw', label: 'BTW-auto' }, { value: 'marge', label: 'Marge-auto' }]}
                  />
                  {doc.vatMode === 'btw' ? (
                    <>
                      <p className="subhead">Prijsinvoer</p>
                      <Segmented
                        label="Prijsinvoer"
                        value={doc.priceIncludesVat ? 'incl' : 'excl'}
                        onChange={(value) => patch({ priceIncludesVat: value === 'incl' })}
                        options={[{ value: 'excl', label: 'Excl. BTW' }, { value: 'incl', label: 'Incl. BTW' }]}
                      />
                      <p className="hint">
                        {doc.priceIncludesVat
                          ? 'U vult de prijs inclusief 21% btw in, zoals vaak op de showroomprijs. AutoPaper rekent exclusief btw en de btw terug.'
                          : 'U vult de prijs exclusief btw in. AutoPaper telt er 21% btw bij.'}
                      </p>
                    </>
                  ) : (
                    <p className="hint">Bijzondere regeling – gebruikte goederen (margeregeling), geen btw aftrekbaar.</p>
                  )}
                </>
              )}
              <Field label={priceEntry ? `${priceLabel(doc.type)} (${doc.priceIncludesVat ? 'incl. btw' : 'excl. btw'})` : priceLabel(doc.type)} htmlFor="price">
                <EuroInput id="price" value={doc.vehiclePrice} onChange={(vehiclePrice) => patch({ vehiclePrice })} />
              </Field>
              {priceEntry && (
                <p className="vat-readout">
                  <span>Excl. btw <strong>{formatEuro(vehicleSplit.excl)}</strong></span>
                  <span>Btw 21% <strong>{formatEuro(vehicleSplit.vat)}</strong></span>
                  <span>Incl. btw <strong>{formatEuro(vehicleSplit.incl)}</strong></span>
                </p>
              )}
              {sales && (
                <>
                  <p className="subhead">Extra regels</p>
                  {priceEntry && <p className="hint">Extra regels volgen dezelfde keuze: excl. of incl. btw.</p>}
                  <div className="lines">
                    {doc.lineItems.map((item) => (
                      <div className="line" key={item.id}>
                        <input
                          className="control"
                          aria-label="Omschrijving"
                          placeholder="Omschrijving"
                          value={item.description}
                          onChange={(event) => patch({
                            lineItems: doc.lineItems.map((line) => line.id === item.id ? { ...line, description: event.target.value } : line),
                          })}
                        />
                        <EuroInput value={item.amount} onChange={(amount) => patch({
                          lineItems: doc.lineItems.map((line) => line.id === item.id ? { ...line, amount } : line),
                        })} />
                        <button type="button" className="icon-btn tiny" aria-label="Regel verwijderen" onClick={() => patch({ lineItems: doc.lineItems.filter((line) => line.id !== item.id) })}>
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="chips">
                    <button type="button" className="chip" onClick={() => addLine('')}>+ Regel</button>
                    {QUICK_LINES.map((label) => (
                      <button key={label} type="button" className="chip" onClick={() => addLine(label)}>+ {label}</button>
                    ))}
                  </div>
                  <p className="subhead">Inruil</p>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={doc.tradeIn.enabled}
                      onChange={(event) => patch({ tradeIn: { ...doc.tradeIn, enabled: event.target.checked } })}
                    />
                    {doc.type === 'offerte' ? 'Inruilschatting toevoegen' : 'Inruil toevoegen'}
                  </label>
                  {doc.tradeIn.enabled && (
                    <div className="trade-block">
                      <Segmented
                        className="segmented-id"
                        label="Identificatie inruil"
                        value={tradeMode}
                        onChange={(next) => patchTrade({ idMode: next })}
                        options={ID_MODE_OPTIONS}
                      />
                      {tradeMode === 'eu' && (
                        <Field label="Land inruil" htmlFor="trade-country">
                          <CountrySelect id="trade-country" value={doc.tradeIn.euCountry} onChange={(euCountry) => patchTrade({ euCountry })} pills={false} />
                        </Field>
                      )}
                      {tradeMode === 'vin' ? (
                        <Field label="Chassisnummer inruil" htmlFor="trade-vin" hint="Voor een inruil zonder kenteken.">
                          <VinField id="trade-vin" value={doc.tradeIn.vin} onChange={(vin) => patchTrade({ vin })} />
                        </Field>
                      ) : (
                        <Field label="Kenteken inruil" htmlFor="trade-plate">
                          <PlateField
                            id="trade-plate"
                            tone={tradeMode === 'eu' ? 'eu' : 'nl'}
                            country={doc.tradeIn.euCountry}
                            value={doc.tradeIn.kenteken}
                            placeholder={tradeMode === 'eu' ? '1-ABC-234' : 'XX-999-X'}
                            onChange={(kenteken) => patchTrade({ kenteken })}
                          />
                        </Field>
                      )}
                      <div className="grid-2">
                        <Field label="Merk / model" htmlFor="trade-desc">
                          <input id="trade-desc" className="control" value={doc.tradeIn.description} onChange={(event) => patchTrade({ description: event.target.value })} />
                        </Field>
                        <Field label="Kilometerstand" htmlFor="trade-km">
                          <KmInput id="trade-km" value={doc.tradeIn.kilometerstand} onChange={(kilometerstand) => patchTrade({ kilometerstand })} />
                        </Field>
                        <Field label="Inruilwaarde" htmlFor="trade-value" hint="Wordt afgetrokken van het te betalen bedrag">
                          <EuroInput id="trade-value" value={doc.tradeIn.value} onChange={(value) => patchTrade({ value })} />
                        </Field>
                      </div>
                    </div>
                  )}
                </>
              )}
              <div className="summary">
                {totals.vatApplies && (
                  <>
                    <div><span>Excl. btw</span><span>{formatEuro(totals.subtotalExcl)}</span></div>
                    <div><span>Btw 21%</span><span>{formatEuro(totals.vat)}</span></div>
                  </>
                )}
                {totals.tradeIn > 0 && <div><span>Inruil</span><span>− {formatEuro(totals.tradeIn)}</span></div>}
                <div className="grand"><span>{payableLabel(doc.type)}</span><span>{formatEuro(totals.payable)}</span></div>
              </div>
            </div>
          </section>

          <section className="card">
            <header className="card-head"><h2>Betaling</h2></header>
            <div className="card-body">
              <div className="grid-2">
                <Field label="Betaalwijze" htmlFor="method">
                  <select id="method" className="control" value={doc.paymentMethod} onChange={(event) => patch({ paymentMethod: event.target.value as AutoDocument['paymentMethod'] })}>
                    {methods.map((method) => <option key={method} value={method}>{PAYMENT_LABEL[method]}</option>)}
                  </select>
                </Field>
                <Field label="Betalingskenmerk" htmlFor="reference">
                  <input id="reference" className="control" value={doc.paymentReference} onChange={(event) => patch({ paymentReference: event.target.value })} />
                </Field>
                {(doc.paymentMethod === 'bank' || doc.type !== 'inkoopverklaring') && (
                  <Field label={doc.type === 'inkoopverklaring' ? 'IBAN verkoper' : 'IBAN'} htmlFor="iban" className="field">
                    <input id="iban" className="control" value={doc.iban} onChange={(event) => patch({ iban: formatIban(event.target.value) })} />
                    {doc.type !== 'inkoopverklaring' && company.iban && doc.iban !== company.iban && (
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => patch({ iban: company.iban })}>IBAN uit mijn gegevens</button>
                    )}
                  </Field>
                )}
              </div>
              {doc.type === 'factuur' && (
                <>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={doc.showPaymentQr}
                      onChange={(event) => patch({ showPaymentQr: event.target.checked })}
                    />
                    Toon betaal-QR op factuur
                  </label>
                  {doc.showPaymentQr && !qrReady && (
                    <p className="hint">De QR verschijnt zodra {company.profileType === 'particulier' ? 'uw naam' : 'de bedrijfsnaam'} en een geldig IBAN zijn ingevuld en het te betalen bedrag hoger is dan € 0,00.</p>
                  )}
                  {qrReady && <p className="field-ok">SEPA-betaalcode staat in het betaalblok van de factuur.</p>}
                </>
              )}
            </div>
          </section>

          {contracts && (
            <section className="card">
              <header className="card-head"><h2>Handtekeningen</h2></header>
              <div className="card-body">
                <p className="hint">Teken met uw vinger of met de muis. Een leeg vlak blijft een stippellijn op het document.</p>
                <div className="grid-2">
                  <div className="sign-block">
                    <p className="subhead">Verkoper</p>
                    <SignaturePad label="Handtekening verkoper" value={doc.sellerSignature} onChange={(sellerSignature) => patch({ sellerSignature })} />
                    {dealerIsSeller && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={!company.signature}
                        title={company.signature ? 'Vult de opgeslagen handtekening in' : 'Sla eerst een standaard handtekening op bij Mijn gegevens'}
                        onClick={() => patch({ sellerSignature: company.signature })}
                      >
                        Gebruik standaard handtekening
                      </button>
                    )}
                  </div>
                  <div className="sign-block">
                    <p className="subhead">Koper</p>
                    <SignaturePad label="Handtekening koper" value={doc.buyerSignature} onChange={(buyerSignature) => patch({ buyerSignature })} />
                    {!dealerIsSeller && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={!company.signature}
                        title={company.signature ? 'Vult de opgeslagen handtekening in' : 'Sla eerst een standaard handtekening op bij Mijn gegevens'}
                        onClick={() => patch({ buyerSignature: company.signature })}
                      >
                        Gebruik standaard handtekening
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          <section className="card">
            <header className="card-head"><h2>Voorwaarden & opmerkingen</h2></header>
            <div className="card-body">
              {doc.type === 'verkoopverklaring' && (
                <>
                  <Field label="Garantie en staat" htmlFor="warranty">
                    <select
                      id="warranty"
                      className="control"
                      value={warrantyCustom ? '__custom' : doc.warranty}
                      onChange={(event) => patch({ warranty: event.target.value === '__custom' ? '' : event.target.value })}
                    >
                      {WARRANTY_PRESETS.map((preset) => <option key={preset} value={preset}>{preset}</option>)}
                      <option value="__custom">Eigen tekst</option>
                    </select>
                  </Field>
                  {warrantyCustom && (
                    <Field label="Eigen formulering" htmlFor="warranty-custom">
                      <textarea id="warranty-custom" className="control" value={doc.warranty} onChange={(event) => patch({ warranty: event.target.value })} />
                    </Field>
                  )}
                </>
              )}
              {(doc.type === 'verkoopverklaring' || doc.type === 'inkoopverklaring') && (
                <Field label="Aanvullende afspraken" htmlFor="agreements">
                  <textarea id="agreements" className="control" value={doc.additionalAgreements} onChange={(event) => patch({ additionalAgreements: event.target.value })} />
                </Field>
              )}
              <Field label="Opmerkingen" htmlFor="notes" hint="Verschijnt op het document">
                <textarea id="notes" className="control" value={doc.notes} onChange={(event) => patch({ notes: event.target.value })} />
              </Field>
            </div>
          </section>

          {doc.type === 'offerte' && (
            <section className="card">
              <div className="card-body">
                <div className="callout">
                  <p className="hint" style={{ margin: 0 }}>Zet deze offerte om. De offerte zelf wordt gemarkeerd als omgezet.</p>
                  <div className="actions">
                    <button type="button" className="btn btn-primary" onClick={() => onConvert('factuur')}>Omzetten naar factuur</button>
                    <button type="button" className="btn" onClick={() => onConvert('verkoopverklaring')}>Omzetten naar verkoopverklaring</button>
                  </div>
                </div>
              </div>
            </section>
          )}

          <section className="card">
            <div className="card-body danger-zone">
              <button type="button" className="btn" onClick={onDuplicate}><Copy size={16} /> Dupliceren</button>
              <button type="button" className="btn btn-danger" onClick={() => setConfirmDelete(true)}><Trash2 size={16} /> Verwijderen</button>
            </div>
          </section>
          <PrivacyLink placement="editor" onOpen={onOpenPrivacy} />
        </form>

        <aside className={tab === 'preview' ? 'preview-pane desk is-active no-print' : 'preview-pane desk no-print'}>
          <p className="preview-label">Afdrukvoorbeeld · A4</p>
          <PaperStage fit={desktop ? 'contain' : 'width'}>
            <DocumentSheet doc={doc} company={company} />
          </PaperStage>
          <PrivacyLink placement="preview" onOpen={onOpenPrivacy} />
        </aside>
      </div>

      <div className="dock no-print">
        <span className={justSaved ? 'saved saved-live' : 'saved'}><Check size={15} /> Opgeslagen</span>
        <button type="button" className="icon-btn" aria-label="Afdrukken" onClick={onPrint}><Printer size={18} /></button>
        <button type="button" className="btn" onClick={() => void shareDoc()}>Deel</button>
        <button type="button" className="btn btn-primary" onClick={handlePdf} disabled={pdfBusy}>
          {pdfBusy ? <Loader2 size={16} className="spin" /> : <Download size={16} />} PDF
        </button>
      </div>

      {confirmDelete && (
        <Modal title="Document verwijderen?" confirmLabel="Verwijderen" danger onClose={() => setConfirmDelete(false)} onConfirm={onDelete}>
          <p>{doc.number} wordt definitief uit deze browser verwijderd.</p>
        </Modal>
      )}
    </div>
  );
}

