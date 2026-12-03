import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, LogOut, Trash2 } from 'lucide-react';
import { SYNC_LABEL, type SyncPhase } from '../lib/cloud';
import { authRedirectError, supabase } from '../lib/supabase';
import { Field } from './ui';

interface AccountButtonProps {
  email: string | null;
  phase: SyncPhase;
  ready: boolean;
  onOpenPrivacy: () => void;
  onDeleteAccount: () => void;
}

function authErrorText(message: string): string {
  const text = message.toLowerCase();
  if (text.includes('rate') || text.includes('too many') || text.includes('over_request')) {
    return 'Er zijn te veel inloglinks verstuurd. Wacht een paar minuten en probeer het opnieuw.';
  }
  if (text.includes('redirect') || text.includes('not allowed')) {
    return 'De terugkeerlink is niet toegestaan. Open AutoPaper opnieuw en vraag een nieuwe link aan.';
  }
  if (text.includes('email') && (text.includes('invalid') || text.includes('unable'))) {
    return 'Dit e-mailadres lijkt ongeldig.';
  }
  return 'De inloglink kon niet worden verstuurd. Controleer het e-mailadres en probeer het opnieuw.';
}

function validEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function AccountButton({ email, phase, ready, onOpenPrivacy, onDeleteAccount }: AccountButtonProps) {
  const [loginOpen, setLoginOpen] = useState(Boolean(authRedirectError));
  const [menuOpen, setMenuOpen] = useState(false);
  const [address, setAddress] = useState('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(authRedirectError);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ top: number; left: number; width: number } | null>(null);

  const place = useCallback(() => {
    const anchor = anchorRef.current;
    const pop = popRef.current;
    if (!anchor || !pop) return;
    const rect = anchor.getBoundingClientRect();
    const margin = 12;
    const width = Math.min(280, window.innerWidth - margin * 2);
    const height = pop.offsetHeight || 140;
    let left = rect.right - width;
    left = Math.max(margin, Math.min(left, window.innerWidth - margin - width));
    let top = rect.bottom + 8;
    if (top + height > window.innerHeight - margin) top = Math.max(margin, rect.top - 8 - height);
    setBox((prev) => (prev && prev.top === top && prev.left === left && prev.width === width ? prev : { top, left, width }));
  }, []);

  useLayoutEffect(() => {
    if (!menuOpen) return;
    place();
  }, [menuOpen, place, email, phase]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (anchorRef.current?.contains(target) || popRef.current?.contains(target)) return;
      setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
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
  }, [menuOpen, place]);

  async function sendLink(event: FormEvent) {
    event.preventDefault();
    const target = address.trim().toLowerCase();
    if (!validEmail(target)) {
      setNotice(null);
      setError('Vul een geldig e-mailadres in.');
      return;
    }
    setSending(true);
    setError(null);
    setNotice(null);
    const { error: authError } = await supabase.auth.signInWithOtp({
      email: target,
      options: { emailRedirectTo: window.location.origin + window.location.pathname },
    });
    setSending(false);
    if (authError) {
      setError(authErrorText(authError.message));
      return;
    }
    setNotice(`Inloglink verstuurd naar ${target} — open de link in je e-mail op dit apparaat`);
  }

  async function signOut() {
    setMenuOpen(false);
    const { error: authError } = await supabase.auth.signOut();
    if (authError) setError(authErrorText(authError.message));
  }

  const status = phase === 'idle' ? null : SYNC_LABEL[phase];

  return (
    <div className="account-cluster">
      {email && status && (
        <span className="sync-status" data-state={phase} aria-live="polite">
          <span className="sync-dot" />
          <span className="sync-label">{status}</span>
        </span>
      )}
      <button
        ref={anchorRef}
        type="button"
        className="account-pill"
        aria-haspopup={email ? 'menu' : 'dialog'}
        aria-expanded={email ? menuOpen : loginOpen}
        aria-busy={!ready}
        onClick={() => {
          if (email) setMenuOpen((open) => !open);
          else {
            setNotice(null);
            setLoginOpen(true);
          }
        }}
      >
        {email ? <span className="account-email">{email}</span> : 'Inloggen'}
        {email && status && <span className="sync-dot sync-dot-inline" data-state={phase} />}
      </button>
      {email && menuOpen && createPortal(
        <div
          ref={popRef}
          className="menu-pop account-pop"
          role="menu"
          style={box
            ? { top: box.top, left: box.left, width: box.width }
            : { top: 0, left: 12, width: Math.min(280, window.innerWidth - 24), visibility: 'hidden' }}
        >
          <p className="account-pop-email">{email}</p>
          {status && <p className="account-pop-status" data-state={phase}>{status}</p>}
          <button type="button" role="menuitem" onClick={() => void signOut()}>
            <strong><LogOut size={14} /> Uitloggen</strong>
          </button>
          <button
            type="button"
            role="menuitem"
            className="menu-danger"
            onClick={() => {
              setMenuOpen(false);
              onDeleteAccount();
            }}
          >
            <strong><Trash2 size={14} /> Account verwijderen</strong>
          </button>
        </div>,
        document.body,
      )}
      {loginOpen && !email && (
        <div className="modal-back no-print" onMouseDown={() => setLoginOpen(false)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="login-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <h2 id="login-title">Inloggen</h2>
            <p>U logt in met een link in uw e-mail. Geen wachtwoord nodig.</p>
            <form onSubmit={(event) => void sendLink(event)}>
              <Field label="E-mailadres" htmlFor="login-email">
                <input
                  id="login-email"
                  className="control"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoFocus
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  placeholder="naam@voorbeeld.nl"
                />
              </Field>
              {error && <p className="field-error">{error}</p>}
              {notice && <p className="field-ok">{notice}</p>}
              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setLoginOpen(false)}>Sluiten</button>
                <button type="submit" className="btn btn-primary" disabled={sending}>
                  {sending && <Loader2 size={16} className="spin" />}
                  Stuur inloglink
                </button>
              </div>
            </form>
            <p className="privacy-inline">
              <button type="button" onClick={onOpenPrivacy}>Lees onze Privacyverklaring</button>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
