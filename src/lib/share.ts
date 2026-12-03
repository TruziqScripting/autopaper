import type { AutoDocument, Company } from '../types';
import { DOC_TYPE_LABEL } from './documents';
import { displayNlKenteken, formatEuro, formatEuKenteken, joinParts } from './format';
import { calcTotals } from './money';
import { countryCode, vehicleMode } from './vehicleId';

function vehicleLines(doc: AutoDocument): string[] {
  const lines: string[] = [];
  const name = joinParts([doc.vehicle.merk, doc.vehicle.model], ' ');
  if (name) lines.push(`Voertuig: ${name}`);
  const mode = vehicleMode(doc.vehicle);
  if (mode === 'vin') {
    const vin = doc.vehicle.vin.trim().toUpperCase();
    if (vin) lines.push(`Chassisnummer: ${vin}`);
  } else if (mode === 'eu') {
    const plate = formatEuKenteken(doc.vehicle.kenteken).trim();
    if (plate) lines.push(`Kenteken: ${countryCode(doc.vehicle.euCountry)} ${plate}`);
  } else {
    const plate = displayNlKenteken(doc.vehicle.kenteken);
    if (plate) lines.push(`Kenteken: ${plate}`);
  }
  if (mode !== 'vin' && doc.vehicle.vin.trim()) lines.push(`Chassisnummer: ${doc.vehicle.vin.trim().toUpperCase()}`);
  return lines;
}

export function shareMessage(doc: AutoDocument, company: Company): string {
  const who = company.name.trim();
  const lines = [
    'Beste,',
    '',
    `Hierbij de ${DOC_TYPE_LABEL[doc.type].toLowerCase()} ${doc.number}${who ? ` van ${who}` : ''}.`,
    '',
    ...vehicleLines(doc),
    `Totaalbedrag: ${formatEuro(calcTotals(doc).payable)}`,
    '',
    'Met vriendelijke groet,',
  ];
  if (who) lines.push(who);
  return lines.join('\n');
}

export async function deliverShare(text: string): Promise<'shared' | 'copied'> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: 'AutoPaper', text });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error;
    }
  }
  if (!navigator.clipboard?.writeText) throw new Error('clipboard');
  await navigator.clipboard.writeText(text);
  return 'copied';
}
