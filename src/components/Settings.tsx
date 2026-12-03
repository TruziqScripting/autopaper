import { useRef, useState } from 'react';
import { Trash2, Upload } from 'lucide-react';
import type { Company, Counters, DocumentType } from '../types';
import { DOC_TYPE_LABEL, ID_LABEL, isPrivateProfile, upcomingNumber } from '../lib/documents';
import { formatBtw, formatIban, formatPostcode, initials } from '../lib/format';
import { SignaturePad } from './SignaturePad';
import { Field, Segmented } from './ui';

interface SettingsProps {
  company: Company;
  counters: Counters;
  signedIn: boolean;
  ready: boolean;
  onChange: (company: Company) => void;
  onExport: () => void;
  onImport: (file: File) => void;
  onNotify: (message: string, tone?: 'ok' | 'err') => void;
  onOpenPrivacy: () => void;
  onDeleteAccount: () => void;
  onWipeLocal: () => void;
}

const NUMBER_TYPES: DocumentType[] = ['factuur', 'offerte', 'verkoopverklaring', 'inkoopverklaring'];

export function Settings({
  company,
  counters,
  signedIn,
  ready,
  onChange,
  onExport,
  onImport,
  onNotify,
  onOpenPrivacy,
  onDeleteAccount,
  onWipeLocal,
}: SettingsProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  function patch(partial: Partial<Company>) {
    onChange({ ...company, ...partial });
  }

  async function takeLogo(file: File) {
    if (!file.type.startsWith('image/')) {
      onNotify('Kies een afbeelding (PNG, JPG of WebP).', 'err');
      return;
    }
    if (file.size > 8_000_000) {
      onNotify('Dit bestand is te groot. Kies een afbeelding kleiner dan 8 MB.', 'err');
      return;
    }
    try {
      patch({ logo: await fileToLogo(file) });
      onNotify('Logo opgeslagen.');
    } catch {
      onNotify('Het logo kon niet worden gelezen.', 'err');
    }
  }

  const personal = isPrivateProfile(company);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Mijn gegevens</h1>
          <p className="lede">Deze gegevens komen op elk document. Zonder account blijven ze in deze browser; met een account worden ze gesynchroniseerd.</p>
        </div>
      </div>
      <div className="settings-layout">
        <form className="card" onSubmit={(event) => event.preventDefault()}>
          <div className="card-body">
            <div className="profile-switch">
              <span>Ik werk als</span>
              <Segmented
                label="Profiel"
                value={company.profileType}
                onChange={(profileType) => patch({ profileType })}
                options={[{ value: 'bedrijf', label: 'Bedrijf' }, { value: 'particulier', label: 'Particulier' }]}
              />
            </div>
            {!personal && (
            <Field label="Logo">
              <label
                className="dropzone"
                style={dragOver ? { borderColor: 'var(--accent)' } : undefined}
                onDragOver={(event) => { event.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragOver(false);
                  const file = event.dataTransfer.files[0];
                  if (file) void takeLogo(file);
                }}
              >
                <input
                  ref={fileRef}
                  hidden
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) void takeLogo(file);
                  }}
                />
                {company.logo ? <img src={company.logo} alt="Bedrijfslogo" /> : <span>Sleep een logo hierheen of klik om te uploaden</span>}
              </label>
              {company.logo && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => patch({ logo: '' })}><Trash2 size={14} /> Logo verwijderen</button>
              )}
            </Field>
            )}
            <div className="grid-2">
              <Field label={personal ? 'Volledige naam' : 'Bedrijfsnaam'} htmlFor="company-name">
                <input id="company-name" className="control" value={company.name} onChange={(event) => patch({ name: event.target.value })} />
              </Field>
              <Field label="Adres" htmlFor="company-address">
                <input id="company-address" className="control" value={company.address} onChange={(event) => patch({ address: event.target.value })} />
              </Field>
              <Field label="Postcode" htmlFor="company-postcode">
                <input id="company-postcode" className="control" value={company.postcode} onChange={(event) => patch({ postcode: formatPostcode(event.target.value) })} />
              </Field>
              <Field label="Plaats" htmlFor="company-city">
                <input id="company-city" className="control" value={company.city} onChange={(event) => patch({ city: event.target.value })} />
              </Field>
              <Field label="Telefoon" htmlFor="company-phone">
                <input id="company-phone" className="control" value={company.phone} onChange={(event) => patch({ phone: event.target.value })} />
              </Field>
              <Field label="E-mail" htmlFor="company-email">
                <input id="company-email" className="control" type="email" value={company.email} onChange={(event) => patch({ email: event.target.value })} />
              </Field>
              {!personal && (
                <Field label="Website" htmlFor="company-web">
                  <input id="company-web" className="control" value={company.website} onChange={(event) => patch({ website: event.target.value })} />
                </Field>
              )}
              {!personal && (
                <Field label="KvK-nummer" htmlFor="company-kvk">
                  <input id="company-kvk" className="control" value={company.kvk} onChange={(event) => patch({ kvk: event.target.value })} />
                </Field>
              )}
              {!personal && (
                <Field label="Btw-nummer" htmlFor="company-btw">
                  <input id="company-btw" className="control" value={company.btw} onChange={(event) => patch({ btw: formatBtw(event.target.value) })} />
                </Field>
              )}
              <Field label="IBAN" htmlFor="company-iban">
                <input id="company-iban" className="control" value={company.iban} onChange={(event) => patch({ iban: formatIban(event.target.value) })} />
              </Field>
              {personal && (
                <Field label="Legitimatie" htmlFor="company-id-type" hint="Optioneel. Verschijnt op de overeenkomst.">
                  <select id="company-id-type" className="control" value={company.idType} onChange={(event) => patch({ idType: event.target.value as Company['idType'] })}>
                    <option value="">Geen / niet vastgelegd</option>
                    {Object.entries(ID_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </Field>
              )}
              {personal && (
                <Field label="Legitimatienummer" htmlFor="company-id-number">
                  <input id="company-id-number" className="control" value={company.idNumber} onChange={(event) => patch({ idNumber: event.target.value })} />
                </Field>
              )}
              <Field label="Standaard betaaltermijn (dagen)" htmlFor="company-term">
                <input
                  id="company-term"
                  className="control"
                  type="number"
                  min={0}
                  max={365}
                  value={company.paymentTermDays}
                  onChange={(event) => patch({ paymentTermDays: Number(event.target.value) })}
                />
              </Field>
            </div>
            <Field
              label={personal ? 'Standaard handtekening' : 'Standaard handtekening verkoper'}
              hint={personal
                ? 'Eén klik op een nieuwe koop- of inkoopovereenkomst. Bij een verkoop bent u de verkoper, bij een inkoop de koper.'
                : 'Eén klik op een nieuwe koop- of inkoopovereenkomst. Op een verkoopverklaring vult dit de verkoper, op een inkoopverklaring de koper.'}
            >
              <SignaturePad
                label={personal ? 'Standaard handtekening' : 'Standaard handtekening verkoper'}
                value={company.signature}
                onChange={(signature) => patch({ signature })}
              />
            </Field>
            <Field label="Standaard voettekst" htmlFor="company-footer" hint="Staat onderaan elk document.">
              <textarea id="company-footer" className="control" value={company.footer} onChange={(event) => patch({ footer: event.target.value })} />
            </Field>
            <div className="numbering">
              <div>
                <h2>Documentnummering</h2>
                <p className="hint">Het volgende nummer per soort. De reeks loopt automatisch door in dit kalenderjaar.</p>
              </div>
              <dl>
                {NUMBER_TYPES.map((type) => (
                  <div key={type}>
                    <dt>{DOC_TYPE_LABEL[type]}</dt>
                    <dd>{upcomingNumber(type, counters)}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <p className="hint">De teksten zijn sjablonen voor dagelijks gebruik en geen juridisch advies.</p>
          </div>
        </form>
        <aside className="settings-side">
          <div className="letterhead">
            <div className="letterhead-row">
              {!personal && (company.logo ? <img src={company.logo} alt="" /> : <div className="sheet-mono">{initials(company.name)}</div>)}
              <div>
                <strong>{company.name || (personal ? 'Uw naam' : 'Bedrijfsnaam')}</strong>
                <div>{company.address || 'Adres'}</div>
                <div>{[company.postcode, company.city].filter(Boolean).join(' ') || 'Postcode en plaats'}</div>
                {!personal && company.kvk && <div>KvK {company.kvk}</div>}
              </div>
            </div>
            <p>Zo komt de kop van uw documenten eruit te zien.</p>
          </div>
          <div className="card">
            <div className="card-body">
              <h2>Back-up</h2>
              <p className="hint">Exporteer alle documenten en uw gegevens als JSON, of zet een eerdere back-up terug.</p>
              <div className="actions">
                <button type="button" className="btn btn-primary" onClick={onExport}>Back-up maken</button>
                <button type="button" className="btn" onClick={() => importRef.current?.click()}><Upload size={16} /> Importeren</button>
                <input
                  ref={importRef}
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
            </div>
          </div>
        </aside>
      </div>
      <section className="card privacy-card">
        <div className="card-body">
          <h2>Privacy & gegevens</h2>
          <p className="hint">
            U bepaalt zelf wat er met uw gegevens gebeurt. Lees de privacyverklaring, of wis alles wat AutoPaper van u bewaart.
          </p>
          <div className="actions">
            <button type="button" className="btn" onClick={onOpenPrivacy}>Privacyverklaring</button>
            {ready && signedIn && (
              <button type="button" className="btn btn-danger" onClick={onDeleteAccount}>
                <Trash2 size={16} /> Account en alle gegevens verwijderen
              </button>
            )}
            {ready && !signedIn && (
              <button type="button" className="btn btn-danger-quiet" onClick={onWipeLocal}>
                Lokale gegevens wissen
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function fileToLogo(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const max = 640;
      const scale = Math.min(1, max / Math.max(image.width || 1, image.height || 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((image.width || 1) * scale));
      canvas.height = Math.max(1, Math.round((image.height || 1) * scale));
      const context = canvas.getContext('2d');
      if (!context) {
        URL.revokeObjectURL(url);
        reject(new Error('canvas'));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/png'));
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('image'));
    };
    image.src = url;
  });
}
