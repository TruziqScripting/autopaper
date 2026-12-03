import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Eye, EyeOff, KeyRound, Loader2, LogOut, Trash2, User } from 'lucide-react';
import { SYNC_LABEL, type SyncPhase } from '../lib/cloud';
import { authRedirectError, authReturnUrl, passwordRecoveryPending, subscribePasswordRecovery, supabase } from '../lib/supabase';
import { Field, Segmented } from './ui';

interface AccountButtonProps {
  email: string | null;
  phase: SyncPhase;
  ready: boolean;
  onOpenPrivacy: () => void;
  onDeleteAccount: () => void;
}

type AuthMode = 'login' | 'register' | 'forgot';

const MIN_PASSWORD = 8;

const FALLBACK = {
  login: 'Inloggen is niet gelukt. Probeer het opnieuw.',
  register: 'Account aanmaken is niet gelukt. Probeer het opnieuw.',
  reset: 'De herstellink kon niet worden verstuurd. Probeer het opnieuw.',
  password: 'Het wachtwoord kon niet worden gewijzigd. Probeer het opnieuw.',
} as const;

function dutchAuthError(message: string, fallback: string): string {
  const text = message.toLowerCase();
  if (text.includes('invalid login') || text.includes('invalid credentials') || text.includes('invalid email or password')) {
    return 'E-mailadres of wachtwoord klopt niet.';
  }
  if (text.includes('email not confirmed') || text.includes('email_not_confirmed')) {
    return 'Bevestig eerst je e-mailadres via de link in je inbox.';
  }
  if (text.includes('already registered') || text.includes('already been registered') || text.includes('user already exists')) {
    return 'Er bestaat al een account met dit e-mailadres. Probeer in te loggen.';
  }
  if (text.includes('password should be at least') || text.includes('password is too short')) {
    return 'Wachtwoord moet minimaal 8 tekens lang zijn.';
  }
  if (text.includes('known to be weak') || text.includes('easy to guess') || text.includes('pwned')) {
    return 'Dit wachtwoord is te makkelijk te raden. Kies een sterker wachtwoord.';
  }
  if (text.includes('different from the old')) {
    return 'Kies een ander wachtwoord dan je huidige.';
  }
  if (text.includes('session missing') || text.includes('auth session missing')) {
    return 'Je sessie is nog niet klaar. Wacht een moment en probeer het opnieuw.';
  }
  if (
    text.includes('rate limit')
    || text.includes('too many')
    || text.includes('over_request')
    || text.includes('over_email')
    || text.includes('only request this after')
  ) {
    return 'Te veel pogingen. Wacht een paar minuten en probeer het opnieuw.';
  }
  if (
    text.includes('failed to fetch')
    || text.includes('networkerror')
    || text.includes('network error')
    || text.includes('load failed')
    || text.includes('timeout')
    || text.includes('fetch failed')
  ) {
    return 'Geen verbinding. Controleer je internet en probeer het opnieuw.';
  }
  if (text.includes('unable to validate') || (text.includes('email') && text.includes('invalid'))) {
    return 'Dit e-mailadres lijkt ongeldig.';
  }
  if (text.includes('redirect') || text.includes('not allowed')) {
    return 'Deze terugkeerlink is niet toegestaan. Open AutoPaper opnieuw en probeer het nog eens.';
  }
  if (text.includes('signups not allowed') || text.includes('signup is disabled')) {
    return 'Nieuwe accounts zijn op dit moment niet mogelijk.';
  }
  return fallback;
}

function validEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function passwordIssue(password: string, confirm: string): string | null {
  if (password.length < MIN_PASSWORD) return 'Wachtwoord moet minimaal 8 tekens lang zijn.';
  if (password !== confirm) return 'De wachtwoorden komen niet overeen.';
  return null;
}

function PasswordField({
  id,
  label,
  autoComplete,
  value,
  shown,
  hint,
  autoFocus,
  onChange,
  onToggle,
}: {
  id: string;
  label: string;
  autoComplete: 'current-password' | 'new-password';
  value: string;
  shown: boolean;
  hint?: string;
  autoFocus?: boolean;
  onChange: (value: string) => void;
  onToggle: () => void;
}) {
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <div className="secret">
        <input
          id={id}
          className="control"
          type={shown ? 'text' : 'password'}
          name={autoComplete === 'current-password' ? 'password' : 'new-password'}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoFocus={autoFocus}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className="secret-toggle"
          aria-label={shown ? 'Verberg wachtwoord' : 'Toon wachtwoord'}
          aria-pressed={shown}
          onClick={onToggle}
        >
          {shown ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </Field>
  );
}

export function AccountButton({ email, phase, ready, onOpenPrivacy, onDeleteAccount }: AccountButtonProps) {
  const [loginOpen, setLoginOpen] = useState(Boolean(authRedirectError));
  const [recoveryOpen, setRecoveryOpen] = useState(passwordRecoveryPending);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mode, setMode] = useState<AuthMode>('login');
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(authRedirectError);
  const [changing, setChanging] = useState(false);
  const [nextPassword, setNextPassword] = useState('');
  const [nextConfirm, setNextConfirm] = useState('');
  const [changeBusy, setChangeBusy] = useState(false);
  const [changeNotice, setChangeNotice] = useState<string | null>(null);
  const [changeError, setChangeError] = useState<string | null>(null);
  const [menuError, setMenuError] = useState<string | null>(null);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ top: number; left: number; width: number } | null>(null);

  const openRecovery = useCallback(() => {
    setLoginOpen(false);
    setMenuOpen(false);
    setRecoveryOpen(true);
    setPassword('');
    setConfirm('');
    setError(null);
    setNotice(null);
    setBusy(false);
  }, []);

  useEffect(() => {
    if (passwordRecoveryPending()) openRecovery();
    return subscribePasswordRecovery(openRecovery);
  }, [openRecovery]);

  useEffect(() => {
    if (email) setLoginOpen(false);
  }, [email]);

  useEffect(() => {
    if (!loginOpen && !recoveryOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (recoveryOpen) setRecoveryOpen(false);
      else setLoginOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [loginOpen, recoveryOpen]);

  const place = useCallback(() => {
    const anchor = anchorRef.current;
    const pop = popRef.current;
    if (!anchor || !pop) return;
    const rect = anchor.getBoundingClientRect();
    const viewport = document.documentElement.clientWidth;
    const margin = 16;
    const width = Math.min(changing ? 340 : 280, Math.max(0, viewport - margin * 2));
    const height = pop.offsetHeight || 140;
    let left = rect.right - width;
    left = Math.max(margin, Math.min(left, viewport - margin - width));
    let top = rect.bottom + 8;
    if (top + height > window.innerHeight - margin) top = Math.max(margin, rect.top - 8 - height);
    setBox((prev) => (prev && prev.top === top && prev.left === left && prev.width === width ? prev : { top, left, width }));
  }, [changing]);

  useLayoutEffect(() => {
    if (!menuOpen) return;
    place();
  }, [menuOpen, place, email, phase, changing, changeError, changeNotice, menuError, nextPassword, nextConfirm]);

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

  function toggleShown(id: string) {
    setShown((current) => ({ ...current, [id]: !current[id] }));
  }

  function switchMode(next: AuthMode) {
    setMode(next);
    setPassword('');
    setConfirm('');
    setShown({});
    setError(null);
    setNotice(null);
    setBusy(false);
  }

  function openLogin() {
    switchMode('login');
    setLoginOpen(true);
  }

  async function signIn(event: FormEvent) {
    event.preventDefault();
    const target = address.trim().toLowerCase();
    if (!validEmail(target)) {
      setNotice(null);
      setError('Vul een geldig e-mailadres in.');
      return;
    }
    if (!password) {
      setNotice(null);
      setError('Vul je wachtwoord in.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({ email: target, password });
      if (authError) setError(dutchAuthError(authError.message, FALLBACK.login));
      else {
        setPassword('');
        setConfirm('');
      }
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : '';
      setError(dutchAuthError(message, FALLBACK.login));
    } finally {
      setBusy(false);
    }
  }

  async function signUp(event: FormEvent) {
    event.preventDefault();
    const target = address.trim().toLowerCase();
    if (!validEmail(target)) {
      setNotice(null);
      setError('Vul een geldig e-mailadres in.');
      return;
    }
    const issue = passwordIssue(password, confirm);
    if (issue) {
      setNotice(null);
      setError(issue);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { data, error: authError } = await supabase.auth.signUp({
        email: target,
        password,
        options: { emailRedirectTo: authReturnUrl() },
      });
      if (authError) {
        setError(dutchAuthError(authError.message, FALLBACK.register));
        return;
      }
      if (data.session) {
        setPassword('');
        setConfirm('');
        setLoginOpen(false);
        return;
      }
      if (data.user && !data.session) {
        setPassword('');
        setConfirm('');
        setNotice('Account aangemaakt! Check je e-mail om je account te bevestigen.');
      }
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : '';
      setError(dutchAuthError(message, FALLBACK.register));
    } finally {
      setBusy(false);
    }
  }

  async function sendReset(event: FormEvent) {
    event.preventDefault();
    const target = address.trim().toLowerCase();
    if (!validEmail(target)) {
      setNotice(null);
      setError('Vul een geldig e-mailadres in.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { error: authError } = await supabase.auth.resetPasswordForEmail(target, { redirectTo: authReturnUrl() });
      if (authError) {
        setError(dutchAuthError(authError.message, FALLBACK.reset));
        return;
      }
      setNotice('Als dit e-mailadres bekend is, ontvang je een herstellink per e-mail.');
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : '';
      setError(dutchAuthError(message, FALLBACK.reset));
    } finally {
      setBusy(false);
    }
  }

  async function savePassword(event: FormEvent, source: 'recovery' | 'account') {
    event.preventDefault();
    const next = source === 'recovery' ? password : nextPassword;
    const repeated = source === 'recovery' ? confirm : nextConfirm;
    const issue = passwordIssue(next, repeated);
    if (issue) {
      if (source === 'recovery') {
        setNotice(null);
        setError(issue);
      } else {
        setChangeNotice(null);
        setChangeError(issue);
      }
      return;
    }
    if (source === 'recovery') setBusy(true);
    else setChangeBusy(true);
    if (source === 'recovery') {
      setError(null);
      setNotice(null);
    } else {
      setChangeError(null);
      setChangeNotice(null);
    }
    try {
      const { error: authError } = await supabase.auth.updateUser({ password: next });
      if (authError) {
        const text = dutchAuthError(authError.message, FALLBACK.password);
        if (source === 'recovery') setError(text);
        else setChangeError(text);
        return;
      }
      if (source === 'recovery') {
        setPassword('');
        setConfirm('');
        setNotice('Je nieuwe wachtwoord is opgeslagen.');
      } else {
        setNextPassword('');
        setNextConfirm('');
        setChangeNotice('Je wachtwoord is gewijzigd.');
      }
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : '';
      const text = dutchAuthError(message, FALLBACK.password);
      if (source === 'recovery') setError(text);
      else setChangeError(text);
    } finally {
      if (source === 'recovery') setBusy(false);
      else setChangeBusy(false);
    }
  }

  async function signOut() {
    setChanging(false);
    setMenuError(null);
    const { error: authError } = await supabase.auth.signOut();
    if (authError) {
      setMenuError(dutchAuthError(authError.message, 'Uitloggen is niet gelukt. Probeer het opnieuw.'));
      return;
    }
    setMenuOpen(false);
  }

  const status = phase === 'idle' ? null : SYNC_LABEL[phase];
  const title = mode === 'register' ? 'Account aanmaken' : mode === 'forgot' ? 'Wachtwoord vergeten' : 'Inloggen';
  const lead = mode === 'register'
    ? 'Een account houdt je profiel, documenten en het klantboek synchroon tussen apparaten.'
    : mode === 'forgot'
      ? 'Vul het e-mailadres van je account in. We sturen een link waarmee je een nieuw wachtwoord kiest.'
      : 'Log in met je e-mailadres en wachtwoord. Je profiel, documenten en het klantboek worden daarna gesynchroniseerd.';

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
        className={email ? 'account-pill account-pill-signed' : 'account-pill'}
        aria-haspopup={email ? 'menu' : 'dialog'}
        aria-expanded={email ? menuOpen : loginOpen || recoveryOpen}
        aria-busy={!ready}
        aria-label={email ?? undefined}
        onClick={() => {
          if (email) setMenuOpen((open) => !open);
          else openLogin();
        }}
      >
        {email ? (
          <>
            <span className="account-mark" aria-hidden="true">
              <User size={15} strokeWidth={2.25} />
            </span>
            <span className="account-email">{email}</span>
            {status && <span className="sync-dot sync-dot-inline" data-state={phase} />}
          </>
        ) : 'Inloggen'}
      </button>
      {email && menuOpen && createPortal(
        <div
          ref={popRef}
          className="menu-pop account-pop"
          role="menu"
          aria-label="Account"
          style={box
            ? { top: box.top, left: box.left, width: box.width }
            : { top: 0, left: 16, width: Math.min(changing ? 340 : 280, window.innerWidth - 32), visibility: 'hidden' }}
        >
          <p className="account-pop-email">{email}</p>
          {status && <p className="account-pop-status" data-state={phase}>{status}</p>}
          {menuError && <p className="field-error account-pop-error" role="alert">{menuError}</p>}
          <button
            type="button"
            role="menuitem"
            aria-expanded={changing}
            onClick={() => {
              setChanging((open) => !open);
              setChangeError(null);
              setChangeNotice(null);
              setNextPassword('');
              setNextConfirm('');
            }}
          >
            <strong><KeyRound size={14} /> Wachtwoord wijzigen</strong>
          </button>
          {changing && (
            <form className="account-password" noValidate onSubmit={(event) => void savePassword(event, 'account')}>
              <PasswordField
                id="change-password"
                label="Nieuw wachtwoord"
                autoComplete="new-password"
                value={nextPassword}
                shown={Boolean(shown['change-password'])}
                hint="Minimaal 8 tekens."
                onChange={setNextPassword}
                onToggle={() => toggleShown('change-password')}
              />
              <PasswordField
                id="change-password-2"
                label="Herhaal wachtwoord"
                autoComplete="new-password"
                value={nextConfirm}
                shown={Boolean(shown['change-password-2'])}
                onChange={setNextConfirm}
                onToggle={() => toggleShown('change-password-2')}
              />
              {changeError && <p className="field-error" role="alert">{changeError}</p>}
              {changeNotice && <p className="field-ok" role="status">{changeNotice}</p>}
              <div className="modal-actions">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setChanging(false)}>Annuleren</button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={changeBusy}>
                  {changeBusy && <Loader2 size={16} className="spin" />}
                  Opslaan
                </button>
              </div>
            </form>
          )}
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
            className="modal auth-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-title"
            aria-describedby="auth-lead"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <h2 id="auth-title">{title}</h2>
            {mode !== 'forgot' && (
              <Segmented
                className="auth-switch"
                label="Kies inloggen of account aanmaken"
                value={mode}
                options={[
                  { value: 'login', label: 'Inloggen' },
                  { value: 'register', label: 'Account aanmaken' },
                ]}
                onChange={switchMode}
              />
            )}
            <p id="auth-lead" className="auth-lead">{lead}</p>
            {mode === 'login' && (
              <form className="auth-form" noValidate onSubmit={(event) => void signIn(event)}>
                <Field label="E-mailadres" htmlFor="login-email">
                  <input
                    id="login-email"
                    className="control"
                    type="email"
                    name="email"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    autoFocus
                    value={address}
                    onChange={(event) => setAddress(event.target.value)}
                    placeholder="naam@voorbeeld.nl"
                  />
                </Field>
                <PasswordField
                  id="login-password"
                  label="Wachtwoord"
                  autoComplete="current-password"
                  value={password}
                  shown={Boolean(shown['login-password'])}
                  onChange={setPassword}
                  onToggle={() => toggleShown('login-password')}
                />
                <div className="auth-row">
                  <button type="button" className="auth-link" onClick={() => switchMode('forgot')}>Wachtwoord vergeten?</button>
                </div>
                {error && <p className="field-error" role="alert">{error}</p>}
                {notice && <p className="field-ok" role="status">{notice}</p>}
                <div className="modal-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => setLoginOpen(false)}>Sluiten</button>
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    {busy && <Loader2 size={16} className="spin" />}
                    Inloggen
                  </button>
                </div>
              </form>
            )}
            {mode === 'register' && (
              <form className="auth-form" noValidate onSubmit={(event) => void signUp(event)}>
                <Field label="E-mailadres" htmlFor="register-email">
                  <input
                    id="register-email"
                    className="control"
                    type="email"
                    name="email"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    autoFocus
                    value={address}
                    onChange={(event) => setAddress(event.target.value)}
                    placeholder="naam@voorbeeld.nl"
                  />
                </Field>
                <PasswordField
                  id="register-password"
                  label="Wachtwoord"
                  autoComplete="new-password"
                  value={password}
                  shown={Boolean(shown['register-password'])}
                  hint="Minimaal 8 tekens."
                  onChange={setPassword}
                  onToggle={() => toggleShown('register-password')}
                />
                <PasswordField
                  id="register-password-2"
                  label="Herhaal wachtwoord"
                  autoComplete="new-password"
                  value={confirm}
                  shown={Boolean(shown['register-password-2'])}
                  onChange={setConfirm}
                  onToggle={() => toggleShown('register-password-2')}
                />
                {error && <p className="field-error" role="alert">{error}</p>}
                {notice && <p className="field-ok" role="status">{notice}</p>}
                <div className="modal-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => setLoginOpen(false)}>Sluiten</button>
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    {busy && <Loader2 size={16} className="spin" />}
                    Account aanmaken
                  </button>
                </div>
              </form>
            )}
            {mode === 'forgot' && (
              <form className="auth-form" noValidate onSubmit={(event) => void sendReset(event)}>
                <Field label="E-mailadres" htmlFor="forgot-email">
                  <input
                    id="forgot-email"
                    className="control"
                    type="email"
                    name="email"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    autoFocus
                    value={address}
                    onChange={(event) => setAddress(event.target.value)}
                    placeholder="naam@voorbeeld.nl"
                  />
                </Field>
                {error && <p className="field-error" role="alert">{error}</p>}
                {notice && <p className="field-ok" role="status">{notice}</p>}
                <div className="auth-row">
                  <button type="button" className="auth-link" onClick={() => switchMode('login')}>Terug naar inloggen</button>
                </div>
                <div className="modal-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => setLoginOpen(false)}>Sluiten</button>
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    {busy && <Loader2 size={16} className="spin" />}
                    Herstellink sturen
                  </button>
                </div>
              </form>
            )}
            <p className="privacy-inline">
              <button type="button" onClick={onOpenPrivacy}>Lees onze Privacyverklaring</button>
            </p>
          </div>
        </div>
      )}
      {recoveryOpen && (
        <div className="modal-back no-print" onMouseDown={() => setRecoveryOpen(false)}>
          <div
            className="modal auth-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="recovery-title"
            aria-describedby="recovery-lead"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <h2 id="recovery-title">Nieuw wachtwoord instellen</h2>
            <p id="recovery-lead" className="auth-lead">Kies een nieuw wachtwoord voor je account.</p>
            {notice ? (
              <>
                <p className="field-ok" role="status">{notice}</p>
                <div className="modal-actions">
                  <button type="button" className="btn btn-primary" onClick={() => setRecoveryOpen(false)}>Sluiten</button>
                </div>
              </>
            ) : (
              <form className="auth-form" noValidate onSubmit={(event) => void savePassword(event, 'recovery')}>
                <PasswordField
                  id="recovery-password"
                  label="Nieuw wachtwoord"
                  autoComplete="new-password"
                  value={password}
                  shown={Boolean(shown['recovery-password'])}
                  hint="Minimaal 8 tekens."
                  autoFocus
                  onChange={setPassword}
                  onToggle={() => toggleShown('recovery-password')}
                />
                <PasswordField
                  id="recovery-password-2"
                  label="Herhaal wachtwoord"
                  autoComplete="new-password"
                  value={confirm}
                  shown={Boolean(shown['recovery-password-2'])}
                  onChange={setConfirm}
                  onToggle={() => toggleShown('recovery-password-2')}
                />
                {error && <p className="field-error" role="alert">{error}</p>}
                <div className="modal-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => setRecoveryOpen(false)}>Sluiten</button>
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    {busy && <Loader2 size={16} className="spin" />}
                    Wachtwoord opslaan
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
