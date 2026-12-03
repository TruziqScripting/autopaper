import { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, Copy, Download, Loader2, Printer, Trash2 } from 'lucide-react';
import type { AutoDocument, Company, LineItem, Party, Vehicle } from '../types';
import {
  DOC_TYPE_LABEL,
  ID_LABEL,
  PAYMENT_LABEL,
  PAYMENT_METHODS,
  PURCHASE_METHODS,
  STATUS_LABEL,
  STATUS_OPTIONS,
  WARRANTY_PRESETS,
  payableLabel,
  priceLabel,
} from '../lib/documents';
import { addDaysISO, formatBtw, formatEuro, formatIban, formatKenteken, formatPostcode } from '../lib/format';
import { calcTotals } from '../lib/money';
import { lookupRdw } from '../lib/rdw';
import { DocumentSheet } from './DocumentSheet';
import { EuBadge, EuroInput, Field, KmInput, Modal, PaperStage, Segmented, useMinWidth } from './ui';

const QUICK_LINES = ['Afleverkosten', 'Garantiepakket', 'Accessoires', 'Banden', 'Leges'];
const FUELS = ['Benzine', 'Diesel', 'Elektrisch', 'Hybride', 'Plug-in hybride', 'LPG', 'CNG', 'Waterstof'];
const COLORS = ['Zwart', 'Wit', 'Grijs', 'Zilver', 'Blauw', 'Rood', 'Groen', 'Bruin', 'Beige', 'Oranje', 'Geel'];

interface EditorProps {
  doc: AutoDocument;
  company: Company;
  documents: AutoDocument[];
  pdfBusy: boolean;
  onChange: (doc: AutoDocument) => void;
  onPaper: (doc: AutoDocument | null) => void;
  onBack: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onConvert: (target: 'factuur' | 'verkoopverklaring') => void;
  onPdf: () => void;
  onPrint: () => void;
  onNotify: (message: string, tone?: 'ok' | 'err') => void;
}

export function Editor({
  doc,
  company,
  documents,
  pdfBusy,
  onChange,
  onPaper,
  onBack,
  onDuplicate,
  onDelete,
  onConvert,
  onPdf,
  onPrint,
  onNotify,
}: EditorProps) {
  const [tab, setTab] = useState<'form' | 'preview'>('form');
  const [rdwState, setRdwState] = useState<'idle' | 'loading' | 'ok' | 'err'>('idle');
  const [rdwMessage, setRdwMessage] = useState('');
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

  function patchParty(partial: Partial<Party>) {
    patch({ party: { ...doc.party, ...partial } });
  }

  async function fetchRdw() {
    setRdwState('loading');
    setRdwMessage('');
    try {
      const result = await lookupRdw(doc.vehicle.kenteken);
      const vehicle = { ...doc.vehicle };
      (Object.keys(result.vehicle) as Array<keyof Vehicle>).forEach((key) => {
        const value = result.vehicle[key];
        if (typeof value === 'string' && value.trim()) {
          vehicle[key] = key === 'kenteken' ? formatKenteken(value) : value;
        }
      });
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

  function addLine(description: string) {
    const line: LineItem = { id: crypto.randomUUID(), description, amount: 0 };
    patch({ lineItems: [...doc.lineItems, line] });
  }

  function handlePdf() {
    const missing: string[] = [];
    if (!company.name.trim()) missing.push('bedrijfsnaam');
    if (!doc.party.name.trim()) missing.push(doc.type === 'inkoopverklaring' ? 'verkoper' : 'klant');
    if (!doc.vehicle.kenteken.trim() && !doc.vehicle.merk.trim()) missing.push('voertuig');
    if (missing.length) onNotify(`PDF wordt gemaakt. Nog leeg: ${missing.join(', ')}.`, 'err');
    onPdf();
  }

  const warrantyCustom = !WARRANTY_PRESETS.includes(doc.warranty as typeof WARRANTY_PRESETS[number]);
  const methods = doc.type === 'inkoopverklaring' ? PURCHASE_METHODS : PAYMENT_METHODS;

  return (
    <div className="editor-shell">
      <div className="editor-bar no-print">
        <button type="button" className="btn btn-ghost" onClick={onBack}><ChevronLeft size={18} /> Overzicht</button>
        <div className="editor-title">
          <div className="row">
            <span className={`badge badge-${doc.type}`}>{DOC_TYPE_LABEL[doc.type]}</span>
            <h1>{doc.number || 'Concept'}</h1>
          </div>
          <div className={justSaved ? 'saved saved-live' : 'saved'}>
            <Check size={14} /> {justSaved ? 'Opgeslagen' : 'Automatisch opgeslagen'}
          </div>
        </div>
        <div className="editor-actions">
          <button type="button" className="btn" onClick={onDuplicate}><Copy size={16} /> Dupliceren</button>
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
              <Field label="Kenteken" htmlFor="kenteken">
                <div className="plate-row">
                  <label className="plate-field">
                    <EuBadge />
                    <PlateInput value={doc.vehicle.kenteken} onChange={(kenteken) => { setRdwState('idle'); patchVehicle({ kenteken }); }} />
                  </label>
                  <button type="button" className="btn rdw-btn" onClick={fetchRdw} disabled={rdwState === 'loading'}>
                    {rdwState === 'loading' ? <Loader2 size={16} className="spin" /> : null}
                    Haal gegevens op bij RDW
                  </button>
                </div>
                {rdwState === 'err' && <p className="field-error">{rdwMessage}</p>}
                {rdwState === 'ok' && <p className="field-ok">{rdwMessage}</p>}
              </Field>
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
                <Field label="VIN / chassisnummer" htmlFor="vin"><input id="vin" className="control" value={doc.vehicle.vin} onChange={(event) => patchVehicle({ vin: event.target.value.toUpperCase() })} /></Field>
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
                      <p className="hint">Op het document tonen we het bedrag exclusief btw, het btw-bedrag en het bedrag inclusief btw.</p>
                      <Segmented
                        label="Prijsinclusie"
                        value={doc.priceIncludesVat ? 'incl' : 'excl'}
                        onChange={(value) => patch({ priceIncludesVat: value === 'incl' })}
                        options={[{ value: 'incl', label: 'Bedrag is inclusief btw' }, { value: 'excl', label: 'Bedrag is exclusief btw' }]}
                      />
                    </>
                  ) : (
                    <p className="hint">Bijzondere regeling – gebruikte goederen (margeregeling), geen btw aftrekbaar.</p>
                  )}
                </>
              )}
              <Field label={priceLabel(doc.type)} htmlFor="price">
                <EuroInput id="price" value={doc.vehiclePrice} onChange={(vehiclePrice) => patch({ vehiclePrice })} />
              </Field>
              {sales && (
                <>
                  <p className="subhead">Extra regels</p>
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
                    <div className="grid-2">
                      <Field label="Kenteken inruil" htmlFor="trade-plate">
                        <input id="trade-plate" className="control" value={doc.tradeIn.kenteken} onChange={(event) => patch({ tradeIn: { ...doc.tradeIn, kenteken: formatKenteken(event.target.value) } })} />
                      </Field>
                      <Field label="Merk / model" htmlFor="trade-desc">
                        <input id="trade-desc" className="control" value={doc.tradeIn.description} onChange={(event) => patch({ tradeIn: { ...doc.tradeIn, description: event.target.value } })} />
                      </Field>
                      <Field label="Kilometerstand" htmlFor="trade-km">
                        <KmInput id="trade-km" value={doc.tradeIn.kilometerstand} onChange={(kilometerstand) => patch({ tradeIn: { ...doc.tradeIn, kilometerstand } })} />
                      </Field>
                      <Field label="Inruilwaarde" htmlFor="trade-value" hint="Wordt afgetrokken van het te betalen bedrag">
                        <EuroInput id="trade-value" value={doc.tradeIn.value} onChange={(value) => patch({ tradeIn: { ...doc.tradeIn, value } })} />
                      </Field>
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
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => patch({ iban: company.iban })}>IBAN uit bedrijfsgegevens</button>
                    )}
                  </Field>
                )}
              </div>
            </div>
          </section>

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
        </form>

        <aside className={tab === 'preview' ? 'preview-pane desk is-active no-print' : 'preview-pane desk no-print'}>
          <p className="preview-label">Afdrukvoorbeeld · A4</p>
          <PaperStage fit={desktop ? 'contain' : 'width'}>
            <DocumentSheet doc={doc} company={company} />
          </PaperStage>
        </aside>
      </div>

      <div className="dock no-print">
        <span className={justSaved ? 'saved saved-live' : 'saved'}><Check size={15} /> Opgeslagen</span>
        <button type="button" className="btn" onClick={onPrint}><Printer size={16} /> Afdrukken</button>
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

function PlateInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <input
      id="kenteken"
      value={value}
      placeholder="XX-999-X"
      aria-label="Kenteken"
      autoCapitalize="characters"
      autoCorrect="off"
      spellCheck={false}
      maxLength={8}
      onChange={(event) => onChange(formatKenteken(event.target.value))}
    />
  );
}
