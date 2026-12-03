import { forwardRef } from 'react';
import type { AutoDocument, Company } from '../types';
import {
  companyRole,
  DOC_HEADING,
  ID_LABEL,
  isPrivateProfile,
  partyRole,
  payableLabel,
  PAYMENT_LABEL,
} from '../lib/documents';
import { epcPayload } from '../lib/epc';
import { formatDate, formatEuro, formatIban, formatKm, initials, joinParts } from '../lib/format';
import { calcTotals } from '../lib/money';
import { qrDataUrl } from '../lib/qr';
import { hasIdentifier, missingIdentifier, tradeIdentifier, tradeMention, vehicleCaption, vehicleMode } from '../lib/vehicleId';
import { VehicleMark } from './ui';

const MARGE_NOTICE = 'Bijzondere regeling – gebruikte goederen (margeregeling), geen btw aftrekbaar';

function signatureSrc(value: string): string {
  return value.startsWith('data:image/') ? value : '';
}

function SignatureSlot({ label, name, image }: { label: string; name: string; image: string }) {
  return (
    <div>
      <div className="sheet-label">{label}</div>
      {image ? <img className="sheet-signimg" src={image} alt="" /> : <div className="sheet-signline" />}
      <div>{name}</div>
    </div>
  );
}

function paymentPhrase(method: AutoDocument['paymentMethod']): string {
  if (method === 'bank') return 'per bankoverschrijving';
  if (method === 'contant') return 'contant';
  if (method === 'pin') return 'per pinbetaling';
  return 'via financiering';
}

function paymentBlurb(doc: AutoDocument, company: Company, amount: string): string {
  if (doc.type === 'factuur' && doc.status === 'betaald') {
    if (doc.paymentMethod === 'contant') return 'Deze factuur is voldaan per contante betaling.';
    if (doc.paymentMethod === 'pin') return 'Deze factuur is voldaan per pinbetaling.';
    if (doc.paymentMethod === 'financiering') return 'Deze factuur is voldaan via financiering.';
    return 'Deze factuur is voldaan. Hartelijk dank voor uw betaling.';
  }
  if (doc.paymentMethod === 'contant') return `Te voldoen ${amount} per contante betaling.`;
  if (doc.paymentMethod === 'pin') return `Te voldoen ${amount} per pinbetaling.`;
  if (doc.paymentMethod === 'financiering') return `Betaling van ${amount} geschiedt via financiering.`;
  const due = doc.dueDate ? ` vóór ${formatDate(doc.dueDate)}` : '';
  const iban = formatIban(doc.iban || company.iban);
  const name = company.name || 'de verkoper';
  const reference = doc.paymentReference || doc.number;
  return `Gelieve ${amount} over te maken${due}${iban ? ` op ${iban}` : ''} t.n.v. ${name}, onder vermelding van ${reference}.`;
}

export const DocumentSheet = forwardRef<HTMLElement, { doc: AutoDocument; company: Company }>(function DocumentSheet({ doc, company }, ref) {
  const totals = calcTotals(doc);
  const heading = DOC_HEADING[doc.type];
  const personal = isPrivateProfile(company);
  const role = companyRole(doc.type, company.profileType);
  const address = joinParts([company.postcode, company.city], ' ');
  const legal = personal ? '' : joinParts([
    company.kvk ? `KvK ${company.kvk}` : '',
    company.btw ? `Btw ${company.btw}` : '',
  ]);
  const senderName = company.name.trim();
  const senderFallback = personal ? 'Uw naam' : 'Bedrijfsnaam';
  const vehicleTitle = joinParts([doc.vehicle.merk, doc.vehicle.model], ' ') || 'Voertuig';
  const mode = vehicleMode(doc.vehicle);
  const caption = vehicleCaption(doc.vehicle);
  const specs: Array<[string, string]> = [
    ['Bouwjaar', doc.vehicle.bouwjaar],
    ['Kilometerstand', formatKm(doc.vehicle.kilometerstand)],
    ['Brandstof', doc.vehicle.brandstof],
    ['Kleur', doc.vehicle.kleur],
    ...(mode === 'vin' ? [] : [['Chassisnummer', doc.vehicle.vin.trim().toUpperCase()] as [string, string]]),
    ['Meldcode', doc.vehicle.meldcode],
    ['APK tot', formatDate(doc.vehicle.apkVervaldatum)],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]));
  const tradeLabel = joinParts(['Inruil', tradeIdentifier(doc.tradeIn), doc.tradeIn.description]);
  const payable = formatEuro(totals.payable);
  const regime = doc.type === 'inkoopverklaring' ? '' : doc.vatMode === 'marge' ? 'Margeregeling' : 'Btw 21%';

  const paragraphs: string[] = [];
  if (doc.type === 'factuur') {
    paragraphs.push(personal
      ? 'Hierbij factureer ik u het hieronder omschreven voertuig.'
      : 'Hierbij factureren wij u het hieronder omschreven voertuig.');
  } else if (doc.type === 'offerte') {
    const offer = personal
      ? 'Hierbij bied ik u vrijblijvend het volgende aan.'
      : 'Hierbij bieden wij u vrijblijvend het volgende aan.';
    paragraphs.push(doc.validUntil
      ? `${offer} Deze offerte is geldig tot ${formatDate(doc.validUntil)}. Aan aanbiedingen na deze datum kunnen geen rechten worden ontleend.`
      : offer);
  } else if (doc.type === 'verkoopverklaring') {
    const mention = tradeMention(doc.tradeIn);
    const trade = doc.tradeIn.enabled
      ? ` In mindering komt de inruil van ${doc.tradeIn.description || 'het ingeruilde voertuig'}${mention ? ` (${mention})` : ''} voor ${formatEuro(totals.tradeIn)}.`
      : '';
    const regimeText = doc.vatMode === 'marge'
      ? MARGE_NOTICE
      : doc.priceIncludesVat
        ? 'De koopprijs is inclusief 21% btw.'
        : 'De koopprijs is exclusief 21% btw.';
    const delivery = doc.deliveryDate ? ` Levering vindt plaats op ${formatDate(doc.deliveryDate)}.` : '';
    const km = formatKm(doc.vehicle.kilometerstand);
    paragraphs.push(`Verkoper verkoopt aan koper het hierboven omschreven voertuig voor ${payable}.${trade} ${doc.vatMode === 'marge' ? regimeText : 'Het totaalbedrag is de overeengekomen koopprijs.'}`);
    paragraphs.push(`Het voertuig wordt geleverd in de staat waarin koper het heeft gezien en bereden, tenzij hieronder anders is vermeld.${delivery}${km ? ` De kilometerstand bij deze overeenkomst bedraagt ${km}.` : ''}`);
    paragraphs.push(`Garantie en staat: ${doc.warranty || 'Zoals gezien, bereden en akkoord bevonden'}.`);
    paragraphs.push('Verkoper verklaart bevoegd te zijn het voertuig te verkopen. Het voertuig blijft eigendom van verkoper totdat de koopprijs volledig is voldaan.');
    if (doc.vatMode === 'btw') paragraphs.push(regimeText);
  } else {
    const id = doc.party.idType && doc.party.idNumber ? ` Legitimatie verkoper: ${ID_LABEL[doc.party.idType]} ${doc.party.idNumber}.` : '';
    paragraphs.push(`Verkoper verklaart eigenaar te zijn van het hierboven omschreven voertuig en bevoegd te zijn dit aan koper te verkopen.${id}`);
    paragraphs.push('Verkoper verklaart dat het voertuig vrij is van beslag, pandrecht en andere beperkte rechten, dat het niet is gestolen en dat de opgegeven kilometerstand naar zijn beste weten juist is.');
    paragraphs.push(`Koper betaalt voor het voertuig ${payable} ${paymentPhrase(doc.paymentMethod)}.`);
  }

  const footer: string[] = [];
  const who = joinParts([company.name, joinParts([company.address, address], ', ')], ' · ');
  if (who) footer.push(who);
  const legalLine = joinParts([legal, company.iban ? `IBAN ${formatIban(company.iban)}` : '']);
  if (legalLine) footer.push(legalLine);
  const contact = joinParts([company.phone, company.email, personal ? '' : company.website]);
  if (contact) footer.push(contact);
  if (company.footer.trim()) footer.push(company.footer.trim());

  const sellerName = doc.type === 'inkoopverklaring' ? (doc.party.name || 'Verkoper') : (company.name || 'Verkoper');
  const buyerName = doc.type === 'inkoopverklaring' ? (company.name || 'Koper') : (doc.party.name || 'Koper');
  const payIban = doc.iban || company.iban;
  const qrPayload = doc.type === 'factuur' && doc.showPaymentQr
    ? epcPayload({
      name: company.name,
      iban: payIban,
      amount: totals.payable,
      reference: doc.number || 'Factuur',
    })
    : null;
  const qrUrl = qrPayload ? qrDataUrl(qrPayload) : '';

  return (
    <article className="sheet" ref={ref}>
      {doc.type === 'factuur' && doc.status === 'betaald' && <div className="sheet-stamp">Betaald</div>}
      <header className="sheet-header">
        <div className={personal ? 'sheet-brand is-private' : 'sheet-brand'}>
          {!personal && (company.logo ? <img className="sheet-logo" src={company.logo} alt="" /> : <div className="sheet-mono">{initials(company.name)}</div>)}
          <div>
            {role && <div className="sheet-role">{role}</div>}
            <div className="sheet-company">{senderName || senderFallback}</div>
            {company.address && <div className="sheet-muted">{company.address}</div>}
            {address && <div className="sheet-muted">{address}</div>}
            {legal && <div className="sheet-muted">{legal}</div>}
            {personal && company.idType && company.idNumber && (
              <div className="sheet-muted">Legitimatie: {ID_LABEL[company.idType]} {company.idNumber}</div>
            )}
            {!senderName && (
              <div className="sheet-missing">
                {personal
                  ? 'Vul uw gegevens in onder Mijn gegevens. Die verschijnen hier automatisch.'
                  : 'Vul uw bedrijfsgegevens in. Die verschijnen hier automatisch.'}
              </div>
            )}
          </div>
        </div>
        <div className="sheet-identity">
          <div className="sheet-kicker">{heading.kicker}</div>
          <h1 className="sheet-title">{heading.title}</h1>
          <div className="sheet-number">{doc.number}</div>
          <div className="sheet-tags">
            {doc.status === 'concept' && <span className="sheet-concept">Concept</span>}
            {regime && <span className="sheet-tag">{regime}</span>}
          </div>
          <dl className="sheet-meta">
            <div><dt>Datum</dt><dd>{formatDate(doc.date) || '—'}</dd></div>
            {doc.type === 'factuur' && doc.dueDate && <div><dt>Vervaldatum</dt><dd>{formatDate(doc.dueDate)}</dd></div>}
            {doc.type === 'offerte' && doc.validUntil && <div><dt>Geldig tot</dt><dd>{formatDate(doc.validUntil)}</dd></div>}
            {doc.type === 'verkoopverklaring' && doc.deliveryDate && <div><dt>Levering</dt><dd>{formatDate(doc.deliveryDate)}</dd></div>}
          </dl>
        </div>
      </header>

      <div className="sheet-rule" />

      <section className="sheet-grid">
        <div className="sheet-card">
          <div className="sheet-label">{partyRole(doc.type)}</div>
          <div className="sheet-party">{doc.party.name || 'Naam nog niet ingevuld'}</div>
          {doc.party.kind === 'bedrijf' && doc.party.contact && <div>t.a.v. {doc.party.contact}</div>}
          {doc.party.address && <div>{doc.party.address}</div>}
          {(doc.party.postcode || doc.party.city) && <div>{joinParts([doc.party.postcode, doc.party.city], ' ')}</div>}
          {doc.party.phone && <div>{doc.party.phone}</div>}
          {doc.party.email && <div>{doc.party.email}</div>}
          {doc.party.kind === 'bedrijf' && doc.party.kvk && <div>KvK {doc.party.kvk}</div>}
          {doc.party.kind === 'bedrijf' && doc.party.btw && <div>Btw {doc.party.btw}</div>}
          {doc.type === 'inkoopverklaring' && doc.party.idType && doc.party.idNumber && (
            <div>Legitimatie: {ID_LABEL[doc.party.idType]} {doc.party.idNumber}</div>
          )}
        </div>
        <div className="sheet-card">
          <div className="sheet-label">Voertuig</div>
          {caption && <div className="sheet-id-caption">{caption}</div>}
          {hasIdentifier(doc.vehicle) ? <VehicleMark vehicle={doc.vehicle} size="lg" /> : <div className="sheet-missing">{missingIdentifier(doc.vehicle)}</div>}
          <div className="sheet-vehicle-title">{vehicleTitle}</div>
          {specs.length > 0 && (
            <dl className="sheet-specs">
              {specs.map(([label, value]) => (
                <div key={label} style={{ display: 'contents' }}>
                  <dt>{label}</dt>
                  <dd className={label === 'Chassisnummer' ? 'sheet-mono-id' : undefined}>{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </section>

      <div className="sheet-intro">
        {paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
        {doc.additionalAgreements.trim() && <p><strong>Aanvullende afspraken. </strong>{doc.additionalAgreements.trim()}</p>}
        {doc.notes.trim() && <p><strong>Opmerkingen. </strong>{doc.notes.trim()}</p>}
      </div>

      <table>
        <thead>
          <tr>
            <th>Omschrijving</th>
            <th className="num">{totals.vatApplies ? 'Excl. btw' : 'Bedrag'}</th>
          </tr>
        </thead>
        <tbody>
          {totals.lines.map((line) => (
            <tr key={line.id}>
              <td>
                {line.description}
                {line.detail && <span className="detail">{line.detail}</span>}
              </td>
              <td className="num">{formatEuro(totals.vatApplies ? line.excl : line.incl)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {totals.vatApplies && <p className="sheet-note">Bedragen per regel zijn exclusief 21% btw.</p>}

      <div className="sheet-split">
        <div>
          {doc.vatMode === 'marge' && doc.type !== 'inkoopverklaring' && <div className="sheet-notice">{MARGE_NOTICE}</div>}
        </div>
        <div className="sheet-totals">
          {totals.vatApplies && (
            <>
              <div><span>Subtotaal excl. btw</span><span>{formatEuro(totals.subtotalExcl)}</span></div>
              <div><span>Btw 21%</span><span>{formatEuro(totals.vat)}</span></div>
              <div><span>Totaal incl. btw</span><span>{formatEuro(totals.subtotalIncl)}</span></div>
            </>
          )}
          {!totals.vatApplies && (totals.lines.length > 1 || totals.tradeIn > 0) && (
            <div><span>Subtotaal</span><span>{formatEuro(totals.subtotalIncl)}</span></div>
          )}
          {totals.tradeIn > 0 && <div><span>{tradeLabel}</span><span>− {formatEuro(totals.tradeIn)}</span></div>}
          <div className="grand"><span>{payableLabel(doc.type)}</span><span>{payable}</span></div>
        </div>
      </div>

      {doc.type !== 'verkoopverklaring' && doc.type !== 'inkoopverklaring' && (
        <div className="sheet-pay">
          <div className="sheet-pay-main">
            <strong>Betaling · {PAYMENT_LABEL[doc.paymentMethod]}</strong>
            <div>{paymentBlurb(doc, company, payable)}</div>
            {doc.paymentMethod === 'bank' && payIban && <div>IBAN {formatIban(payIban)}</div>}
            <div>Kenmerk {doc.paymentReference || doc.number}</div>
          </div>
          {qrUrl && (
            <div className="sheet-qr">
              <img src={qrUrl} alt="SEPA-betaalcode" width={112} height={112} />
              <span>Scan om te betalen</span>
            </div>
          )}
        </div>
      )}

      {doc.type === 'inkoopverklaring' && doc.paymentMethod === 'bank' && doc.iban && (
        <div className="sheet-pay">
          <strong>Betaling aan verkoper</strong>
          <div>IBAN {formatIban(doc.iban)} · kenmerk {doc.paymentReference || doc.number}</div>
        </div>
      )}

      {doc.type !== 'factuur' && (
        <section className="sheet-signoff">
          {doc.type !== 'offerte' && (
            <p className="sheet-place">Aldus overeengekomen te {doc.place || '____________________'} op {formatDate(doc.date) || '____________________'}.</p>
          )}
          {doc.type === 'offerte' ? (
            <div className="sheet-signs sheet-signs-single">
              <div>
                <div className="sheet-label">Voor akkoord</div>
                <div className="sheet-signline" />
                <div>{doc.party.name || 'Koper'}</div>
                <div className="sheet-muted">Datum: ____________________</div>
              </div>
            </div>
          ) : (
            <div className="sheet-signs">
              <SignatureSlot label="Handtekening verkoper" name={sellerName} image={signatureSrc(doc.sellerSignature)} />
              <SignatureSlot label="Handtekening koper" name={buyerName} image={signatureSrc(doc.buyerSignature)} />
            </div>
          )}
        </section>
      )}

      <footer className="sheet-footer">
        {footer.length > 0 ? footer.map((line) => <p key={line}>{line}</p>) : <p>AutoPaper</p>}
      </footer>
    </article>
  );
});
