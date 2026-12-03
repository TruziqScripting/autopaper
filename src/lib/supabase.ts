import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL || 'https://ngoynnetdoehlhzmkxit.supabase.co';
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_ODcA-H59tJOIWrwdLs4H1Q_xRrNKpR-';

function captureAuthRedirectError(): string | null {
  if (typeof window === 'undefined') return null;
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const query = new URLSearchParams(window.location.search);
  if (query.get('code') || hash.get('access_token')) return null;
  const error = hash.get('error_description') || query.get('error_description') || hash.get('error') || query.get('error');
  if (!error) return null;
  const next = new URL(window.location.href);
  next.hash = '';
  next.searchParams.delete('error');
  next.searchParams.delete('error_code');
  next.searchParams.delete('error_description');
  window.history.replaceState(window.history.state, '', `${next.pathname}${next.search}`);
  return 'De inloglink is ongeldig of verlopen. Vraag een nieuwe link aan.';
}

/** Fout uit een mislukte magic-link, gelezen vóór de client de URL verwerkt. */
export const authRedirectError = captureAuthRedirectError();

/**
 * Publieke browserclient. Alleen de publishable key, nooit een geheime serversleutel.
 * PKCE: de inloglink moet in dezelfde browser worden geopend.
 */
export const supabase = createClient(url, publishableKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'pkce',
  },
});

export function magicLinkRedirect(): string {
  return window.location.origin + window.location.pathname;
}
