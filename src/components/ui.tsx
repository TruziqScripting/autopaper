import { useEffect, useRef, useState, type ReactNode } from 'react';
import { digitsOnly, formatEuroPlain, formatKenteken, parseEuroInput } from '../lib/format';
import { SHEET_HEIGHT, SHEET_WIDTH } from '../lib/pdf';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function EuBadge() {
  const star = 'M0,-1.05 L0.25,-0.32 L1,-0.32 L0.4,0.12 L0.62,0.86 L0,0.4 L-0.62,0.86 L-0.4,0.12 L-1,-0.32 L-0.25,-0.32 Z';
  return (
    <svg className="eu-svg" viewBox="0 0 40 56" aria-hidden="true">
      <rect width="40" height="56" fill="#003399" />
      <g fill="#FFCC00" transform="translate(20 18)">
        {Array.from({ length: 12 }, (_, index) => (
          <path key={index} d={star} transform={`rotate(${index * 30}) translate(0 -8) scale(2.05)`} />
        ))}
      </g>
      <text x="20" y="48" textAnchor="middle" fontSize="12" fontFamily="Outfit, sans-serif" fontWeight="700" fill="#ffffff">NL</text>
    </svg>
  );
}

export function Plate({ value, size = 'md' }: { value: string; size?: 'sm' | 'md' | 'lg' }) {
  const text = formatKenteken(value);
  if (!text) return null;
  return (
    <span className={`plate plate-${size}`}>
      <EuBadge />
      <span className="plate-text">{text}</span>
    </span>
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
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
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

export function Menu({
  label,
  items,
}: {
  label: ReactNode;
  items: Array<{ id: string; title: string; description: string; onClick: () => void }>;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="menu" ref={ref}>
      <button type="button" className="btn btn-primary" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {label}
      </button>
      {open && (
        <div className="menu-pop" role="menu">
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
        </div>
      )}
    </div>
  );
}

export function ToastView({ toast }: { toast: { message: string; tone: 'ok' | 'err' } | null }) {
  if (!toast) return null;
  return <div className={cx('toast', toast.tone === 'err' && 'toast-err')} role="status">{toast.message}</div>;
}

export function PaperStage({ children }: { children: ReactNode }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState(SHEET_HEIGHT);

  useEffect(() => {
    const stage = stageRef.current;
    const sheet = sheetRef.current;
    if (!stage || !sheet) return;
    const apply = () => {
      const next = Math.min(1, stage.clientWidth / SHEET_WIDTH);
      setScale(next > 0 ? next : 1);
      setHeight(sheet.offsetHeight || SHEET_HEIGHT);
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(stage);
    observer.observe(sheet);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={stageRef} className="paper-stage">
      <div className="paper-scale" style={{ width: SHEET_WIDTH * scale, height: height * scale }}>
        <div ref={sheetRef} style={{ width: SHEET_WIDTH, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
          {children}
        </div>
      </div>
    </div>
  );
}
