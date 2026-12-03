import type { AutoDocument, VatMode } from '../types';
import { formatKm, joinParts, round2 } from './format';
import { identifierDetail, vehicleMode } from './vehicleId';

export interface MoneyLine {
  id: string;
  description: string;
  detail: string;
  excl: number;
  vat: number;
  incl: number;
}

export interface Totals {
  lines: MoneyLine[];
  subtotalExcl: number;
  vat: number;
  subtotalIncl: number;
  tradeIn: number;
  payable: number;
  vatApplies: boolean;
}

function splitAmount(amount: number, vatMode: VatMode, priceIncludesVat: boolean): { excl: number; vat: number; incl: number } {
  const safe = round2(amount);
  if (vatMode !== 'btw') return { excl: safe, vat: 0, incl: safe };
  if (priceIncludesVat) {
    const excl = round2(safe / 1.21);
    const vat = round2(safe - excl);
    return { excl, vat, incl: safe };
  }
  const vat = round2(safe * 0.21);
  return { excl: safe, vat, incl: round2(safe + vat) };
}

function vehicleDetail(doc: AutoDocument): string {
  const vehicle = doc.vehicle;
  return joinParts([
    vehicle.bouwjaar,
    formatKm(vehicle.kilometerstand),
    vehicle.brandstof,
    vehicle.kleur,
  ]);
}

export function calcTotals(doc: AutoDocument): Totals {
  const vatApplies = doc.type !== 'inkoopverklaring' && doc.vatMode === 'btw';
  const mode: VatMode = vatApplies ? 'btw' : 'marge';
  const includes = doc.priceIncludesVat;
  const title = joinParts([doc.vehicle.merk, doc.vehicle.model], ' ') || 'Voertuig';
  const vehicle = splitAmount(doc.vehiclePrice, mode, includes);
  const chassis = vehicleMode(doc.vehicle) === 'vin' || !doc.vehicle.vin.trim()
    ? ''
    : `Chassisnummer ${doc.vehicle.vin.trim().toUpperCase()}`;
  const lines: MoneyLine[] = [
    {
      id: 'vehicle',
      description: title,
      detail: joinParts([identifierDetail(doc.vehicle), vehicleDetail(doc), chassis]),
      ...vehicle,
    },
  ];

  if (doc.type !== 'inkoopverklaring') {
    for (const item of doc.lineItems) {
      if (!item.description.trim() && !item.amount) continue;
      const split = splitAmount(item.amount, mode, includes);
      lines.push({
        id: item.id,
        description: item.description.trim() || 'Extra',
        detail: '',
        ...split,
      });
    }
  }

  const subtotalExcl = round2(lines.reduce((sum, line) => sum + line.excl, 0));
  const vat = round2(lines.reduce((sum, line) => sum + line.vat, 0));
  const subtotalIncl = round2(lines.reduce((sum, line) => sum + line.incl, 0));
  const tradeIn = doc.type !== 'inkoopverklaring' && doc.tradeIn.enabled ? round2(Math.max(0, doc.tradeIn.value)) : 0;
  const payable = round2(subtotalIncl - tradeIn);

  return { lines, subtotalExcl, vat, subtotalIncl, tradeIn, payable, vatApplies };
}
