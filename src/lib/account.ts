import { supabase } from './supabase';

export const DELETE_PHRASE = 'VERWIJDER';

export function phraseMatches(value: string): boolean {
  return value.trim().toUpperCase() === DELETE_PHRASE;
}

function deletionErrorText(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  const message = error instanceof Error ? error.message : '';
  const offline = typeof navigator !== 'undefined' && !navigator.onLine;
  const unreachable = offline
    || name === 'FunctionsFetchError'
    || name === 'FunctionsRelayError'
    || /failed to fetch|failed to send|network|load failed|offline|timeout/i.test(message);
  if (unreachable) {
    return 'Je bent offline of de server is niet bereikbaar. Het account is niet verwijderd en je gegevens zijn blijven staan.';
  }
  return 'Het verwijderen is niet gelukt. Probeer het opnieuw. Je gegevens zijn niet gewist.';
}

/** Roept de live Edge Function aan. Wist niets lokaal; dat doet de aanroeper pas na succes. */
export async function requestAccountDeletion(): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const { data, error } = await supabase.functions.invoke<{ deleted?: boolean }>('delete-account');
    if (!error && data?.deleted) return { ok: true };
    return { ok: false, message: deletionErrorText(error) };
  } catch (error) {
    return { ok: false, message: deletionErrorText(error) };
  }
}
