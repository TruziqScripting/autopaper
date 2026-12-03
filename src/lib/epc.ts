/** EPC069-12 SEPA credit transfer payload for a Dutch payment QR. */

export function compactIban(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isValidIban(value: string): boolean {
  const iban = compactIban(value);
  if (iban.length < 15 || iban.length > 34) return false;
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const char of rearranged) {
    const chunk = char >= 'A' && char <= 'Z' ? String(char.charCodeAt(0) - 55) : char;
    for (const digit of chunk) remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
}

function trimChars(value: string, max: number): string {
  let out = '';
  for (const char of value) {
    if (out.length + char.length > max) break;
    out += char;
  }
  return out;
}

function plain(value: string): string {
  return value.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function epcPayload(input: {
  name: string;
  iban: string;
  amount: number;
  reference: string;
}): string | null {
  const iban = compactIban(input.iban);
  if (!isValidIban(iban)) return null;
  if (!(input.amount > 0) || input.amount > 999_999_999.99) return null;
  const name = trimChars(plain(input.name), 70);
  if (!name) return null;
  const cents = Math.round((input.amount + Number.EPSILON) * 100);
  const amount = `EUR${(cents / 100).toFixed(2)}`;
  const reference = trimChars(plain(input.reference) || 'Factuur', 140);
  const payload = [
    'BCD',
    '002',
    '1',
    'SCT',
    '',
    name,
    iban,
    amount,
    '',
    '',
    reference,
  ].join('\n');
  if (new TextEncoder().encode(payload).length > 331) return null;
  return payload;
}
