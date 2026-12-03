import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Check } from 'lucide-react';
import { digitsOnly, displayNlKenteken, formatEuroPlain, formatEuKenteken, formatKenteken, formatVin, parseEuroInput } from '../lib/format';
import { SHEET_HEIGHT, SHEET_WIDTH } from '../lib/pdf';
import type { Vehicle } from '../types';
import { EU_COUNTRIES, countryCode, emptyIdentifier, vehicleMode, vinStatus } from '../lib/vehicleId';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

function StarRing() {
  const star = 'M0,-1.05 L0.25,-0.32 L1,-0.32 L0.4,0.12 L0.62,0.86 L0,0.4 L-0.62,0.86 L-0.4,0.12 L-1,-0.32 L-0.25,-0.32 Z';
  return (
    <svg className="euroband-stars" viewBox="0 0 24 24" aria-hidden="true">
      <g fill="#FFCC00" transform="translate(12 12)">
        {Array.from({ length: 12 }, (_, index) => (
          <path key={index} d={star} transform={`rotate(${index * 30}) translate(0 -7.2) scale(1.15)`} />
        ))}
      </g>
    </svg>
  );
}

export function Euroband({ code }: { code: string }) {
  const label = (code.trim().toUpperCase().slice(0, 2) || 'EU');
  return (
    <span className="euroband" aria-hidden="true">
      <StarRing />
      <span className="euroband-code">{label}</span>
    </span>
  );
}

export function Plate({
  value,
  size = 'md',
  tone = 'nl',
  country = 'NL',
}: {
  value: string;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'nl' | 'eu';
  country?: string;
}) {
  const text = tone === 'eu' ? value.trim().toUpperCase() : displayNlKenteken(value);
  if (!text) return null;
  const code = tone === 'eu' ? countryCode(country) : 'NL';
  const label = tone === 'eu' ? `EU-kenteken ${code} ${text}` : `Kenteken ${text}`;
  return (
    <span className={cx('plate', `plate-${size}`, tone === 'eu' && 'plate-eu')} role="img" aria-label={label}>
      <Euroband code={code} />
      <span className="plate-text">{text}</span>
    </span>
  );
}

export function VinBadge({ value, size = 'md' }: { value: string; size?: 'sm' | 'md' | 'lg' }) {
  const text = value.trim().toUpperCase();
  if (!text) return null;
  return (
    <span className={`vin-badge vin-badge-${size}`} role="img" aria-label={`Chassisnummer ${text}`}>
      <span className="vin-tag">VIN</span>
      <span className="vin-text">{text}</span>
    </span>
  );
}

export function VehicleMark({
  vehicle,
  size = 'md',
  showEmpty = false,
}: {
  vehicle: Vehicle;
  size?: 'sm' | 'md' | 'lg';
  showEmpty?: boolean;
}) {
  const mode = vehicleMode(vehicle);
  if (mode === 'vin') {
    if (!vehicle.vin.trim()) return showEmpty ? <span className="muted">{emptyIdentifier(vehicle)}</span> : null;
    return <VinBadge value={vehicle.vin} size={size} />;
  }
  if (!vehicle.kenteken.trim()) return showEmpty ? <span className="muted">{emptyIdentifier(vehicle)}</span> : null;
  if (mode === 'eu') return <Plate value={vehicle.kenteken} size={size} tone="eu" country={vehicle.euCountry} />;
  return <Plate value={vehicle.kenteken} size={size} />;
}

export function PlateField({
  id,
  tone,
  country = 'NL',
  value,
  placeholder,
  onChange,
}: {
  id: string;
  tone: 'nl' | 'eu';
  country?: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  const code = tone === 'eu' ? countryCode(country) : 'NL';
  return (
    <label className={cx('plate-field', tone === 'eu' && 'plate-eu')}>
      <Euroband code={code} />
      <input
        id={id}
        value={value}
        placeholder={placeholder}
        aria-label={tone === 'eu' ? 'EU-kenteken' : 'Kenteken'}
        autoCapitalize="characters"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        maxLength={tone === 'eu' ? 16 : 8}
        onChange={(event) => onChange(tone === 'eu' ? formatEuKenteken(event.target.value) : formatKenteken(event.target.value))}
      />
    </label>
  );
}

export function VinField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const status = vinStatus(value);
  return (
    <div className="vin-field">
      <span className="vin-tag" aria-hidden="true">VIN</span>
      <input
        id={id}
        value={value}
        placeholder="WVWZZZ1KZAW123456"
        aria-label="Chassisnummer"
        autoCapitalize="characters"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        maxLength={17}
        onChange={(event) => onChange(formatVin(event.target.value))}
      />
      <span className={cx('vin-count', status.tone === 'ok' && 'is-ok', status.tone === 'warn' && 'is-warn')}>{status.countLabel}</span>
    </div>
  );
}

export function CountrySelect({
  id,
  value,
  onChange,
  pills = true,
}: {
  id: string;
  value: string;
  onChange: (code: string) => void;
  pills?: boolean;
}) {
  const code = countryCode(value);
  return (
    <div className="country-select">
      <select id={id} className="control" value={code} onChange={(event) => onChange(event.target.value)}>
        {EU_COUNTRIES.map((country) => (
          <option key={country.code} value={country.code}>{country.code} — {country.name}</option>
        ))}
      </select>
      {pills && (
        <div className="country-pills" role="group" aria-label="Landcodes">
          {EU_COUNTRIES.map((country) => (
            <button
              key={country.code}
              type="button"
              className="chip country-pill"
              aria-pressed={code === country.code}
              title={country.name}
              onClick={() => onChange(country.code)}
            >
              {country.code}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  children,
  className,
}: {
  label?: string;
  htmlFor?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('field', className)}>
      {label && <label htmlFor={htmlFor}>{label}</label>}
      {children}
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

export function EuroInput({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  return (
    <label className="euro">
      <span>€</span>
      <input
        id={id}
        inputMode="decimal"
        value={text ?? formatEuroPlain(value)}
        onFocus={() => setText(formatEuroPlain(value))}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          onChange(parseEuroInput(text ?? ''));
          setText(null);
        }}
      />
    </label>
  );
}

export function KmInput({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: string;
  onChange: (digits: string) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const formatted = value ? new Intl.NumberFormat('nl-NL').format(Number(value)) : '';
  return (
    <input
      id={id}
      className="control"
      inputMode="numeric"
      value={text ?? formatted}
      placeholder="0"
      onFocus={() => setText(formatted)}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => {
        onChange(digitsOnly(text ?? ''));
        setText(null);
      }}
    />
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div className={cx('segmented', className)} role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Modal({
  title,
  children,
  confirmLabel,
  danger,
  onConfirm,
  onClose,
}: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-back no-print" onMouseDown={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" onMouseDown={(event) => event.stopPropagation()}>
        <h2 id="modal-title">{title}</h2>
        <div>{children}</div>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Annuleren</button>
          <button type="button" className={danger ? 'btn btn-danger' : 'btn btn-primary'} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

interface MenuBox {
  top: number;
  left: number;
  width: number;
}

export function Menu({
  label,
  items,
  className,
}: {
  label: ReactNode;
  items: Array<{ id: string; title: string; description: string; onClick: () => void }>;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState<MenuBox | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  const place = useCallback(() => {
    const anchor = ref.current;
    const pop = popRef.current;
    if (!anchor || !pop) return;
    const rect = anchor.getBoundingClientRect();
    const margin = 12;
    const width = Math.min(320, window.innerWidth - margin * 2);
    const popHeight = pop.offsetHeight || 280;
    let left = rect.right - width;
    left = Math.max(margin, Math.min(left, window.innerWidth - margin - width));
    let top = rect.bottom + 8;
    if (top + popHeight > window.innerHeight - margin) {
      const above = rect.top - 8 - popHeight;
      top = above >= margin ? above : Math.max(margin, window.innerHeight - margin - popHeight);
    }
    setBox((prev) => (prev && prev.top === top && prev.left === left && prev.width === width ? prev : { top, left, width }));
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    place();
  }, [open, place, items.length]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (ref.current?.contains(target) || popRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, place]);

  return (
    <div className="menu" ref={ref}>
      <button
        type="button"
        className={cx('btn', className ?? 'btn-primary')}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
      >
        {label}
      </button>
      {open && createPortal(
        <div
          ref={popRef}
          className="menu-pop"
          role="menu"
          style={box
            ? { top: box.top, left: box.left, width: box.width }
            : { top: 0, left: 12, width: Math.min(320, window.innerWidth - 24), visibility: 'hidden' }}
        >
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                item.onClick();
              }}
            >
              <strong>{item.title}</strong>
              <span>{item.description}</span>
            </button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}

export function ToastView({ toast }: { toast: { message: string; tone: 'ok' | 'err' } | null }) {
  if (!toast) return null;
  const Icon = toast.tone === 'err' ? AlertCircle : Check;
  return (
    <div className={cx('toast', toast.tone === 'err' && 'toast-err')} role="status">
      <Icon size={16} />
      <span>{toast.message}</span>
    </div>
  );
}

export function useMinWidth(px: number): boolean {
  const query = `(min-width: ${px}px)`;
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const onChange = () => setMatches(media.matches);
    onChange();
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

export function PaperStage({ children, fit = 'width' }: { children: ReactNode; fit?: 'width' | 'contain' }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState(SHEET_HEIGHT);

  useEffect(() => {
    const stage = stageRef.current;
    const sheet = sheetRef.current;
    if (!stage || !sheet) return;
    const apply = () => {
      const sheetHeight = sheet.offsetHeight || SHEET_HEIGHT;
      const availW = stage.clientWidth;
      const availH = stage.clientHeight;
      const byW = availW > 0 ? availW / SHEET_WIDTH : 1;
      const byH = fit === 'contain' && availH > 0 ? availH / sheetHeight : 1;
      const next = Math.min(1, byW, byH);
      setScale(next > 0 ? next : 1);
      setHeight(sheetHeight);
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(stage);
    observer.observe(sheet);
    return () => observer.disconnect();
  }, [fit]);

  return (
    <div ref={stageRef} className={fit === 'contain' ? 'paper-stage is-contain' : 'paper-stage'}>
      <div className="paper-scale" style={{ width: SHEET_WIDTH * scale, height: height * scale }}>
        <div ref={sheetRef} style={{ width: SHEET_WIDTH, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
          {children}
        </div>
      </div>
    </div>
  );
}
