import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL || 'https://ngoynnetdoehlhzmkxit.supabase.co';
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_ODcA-H59tJOIWrwdLs4H1Q_xRrNKpR-';

function captureAuthCallback(): { error: string | null; recovery: boolean } {
  if (typeof window === 'undefined') return { error: null, recovery: false };
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const query = new URLSearchParams(window.location.search);
  const recovery = hash.get('type') === 'recovery' || query.get('type') === 'recovery';
  const hasGrant = Boolean(query.get('code') || hash.get('access_token') || hash.get('token_hash') || query.get('token_hash'));
  if (hasGrant) return { error: null, recovery };
  const error = hash.get('error_description') || query.get('error_description') || hash.get('error') || query.get('error');
  if (!error) return { error: null, recovery: false };
  const next = new URL(window.location.href);
  next.hash = '';
  next.searchParams.delete('error');
  next.searchParams.delete('error_code');
  next.searchParams.delete('error_description');
  window.history.replaceState(window.history.state, '', `${next.pathname}${next.search}`);
  return { error: 'De link is ongeldig of verlopen. Vraag een nieuwe link aan.', recovery: false };
}

const authCallback = captureAuthCallback();

/** Fout uit een mislukte bevestigings- of herstellink, gelezen vóór de client de URL verwerkt. */
export const authRedirectError = authCallback.error;

/**
 * Publieke browserclient. Alleen de publishable key, nooit een geheime serversleutel.
 * PKCE: een bevestigings- of herstellink moet in dezelfde browser worden geopend.
 */
export const supabase = createClient(url, publishableKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'pkce',
  },
});

/** Terugkeeradres voor bevestigings- en herstellinks, inclusief de /autopaper/ basis. */
export function authReturnUrl(): string {
  return window.location.origin + window.location.pathname;
}

const recoveryListeners = new Set<() => void>();
let passwordRecovery = authCallback.recovery;

function markPasswordRecovery(): void {
  passwordRecovery = true;
  recoveryListeners.forEach((listener) => listener());
}

/** Of een herstellink de pagina opende. Blijft waar tot de pagina opnieuw laadt. */
export function passwordRecoveryPending(): boolean {
  return passwordRecovery;
}

export function subscribePasswordRecovery(listener: () => void): () => void {
  recoveryListeners.add(listener);
  return () => {
    recoveryListeners.delete(listener);
  };
}

supabase.auth.onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') markPasswordRecovery();
});
