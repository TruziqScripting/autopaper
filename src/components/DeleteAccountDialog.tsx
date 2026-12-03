import { useEffect, useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { DELETE_PHRASE, phraseMatches } from '../lib/account';
import { Field } from './ui';

export function DeleteAccountDialog({
  busy,
  error,
  onConfirm,
  onClose,
}: {
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const [phrase, setPhrase] = useState('');
  const confirmed = phraseMatches(phrase);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (confirmed && !busy) onConfirm();
  }

  return (
    <div className="modal-back no-print" onMouseDown={() => { if (!busy) onClose(); }}>
      <div
        className="modal delete-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-account-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 id="delete-account-title">Account definitief verwijderen?</h2>
        <p>Dit kan niet ongedaan worden gemaakt. Definitief verwijderd worden:</p>
        <ul className="delete-list">
          <li>je account</li>
          <li>profielgegevens</li>
          <li>alle opgeslagen documenten</li>
          <li>het volledige klantboek (in de cloud én lokaal in deze browser)</li>
        </ul>
        <form onSubmit={submit}>
          <Field label={`Typ ${DELETE_PHRASE} om te bevestigen`} htmlFor="delete-confirm" hint="Hoofdletters maken niet uit.">
            <input
              id="delete-confirm"
              className="control"
              value={phrase}
              autoFocus
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              disabled={busy}
              aria-invalid={phrase.trim().length > 0 && !confirmed}
              onChange={(event) => setPhrase(event.target.value)}
            />
          </Field>
          {error && <p className="field-error" role="alert">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>Annuleren</button>
            <button type="submit" className="btn btn-danger" disabled={!confirmed || busy} aria-busy={busy}>
              {busy && <Loader2 size={16} className="spin" />}
              {busy ? 'Verwijderen...' : 'Definitief verwijderen'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
