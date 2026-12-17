import Decimal from 'decimal.js';
/** Làm tròn nửa lên về 1 VNĐ - hàm duy nhất của hệ thống. */
export const roundHalfUp = (x: Decimal.Value): number => new Decimal(x).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
export const prorate = (amount: number, d: number, n: number): number => roundHalfUp(new Decimal(amount).mul(d).div(n));
export type LineKind = 'RENT' | 'METER' | 'FIXED_ROOM' | 'FIXED_PERSON';
export interface BillInput {
  rent: number; d: number; n: number; persons: number;
  services: { service_id: number; name: string; kind: 'METER' | 'FIXED_ROOM' | 'FIXED_PERSON'; unit_price: number; usage?: number; quantity?: number }[];
}
export interface BillLine { kind: LineKind; service_id: number | null; description: string; quantity: number; unit_price: number; amount: number }
export function buildInvoice(i: BillInput): { lines: BillLine[]; total: number } {
  const lines: BillLine[] = [{ kind: 'RENT', service_id: null, description: 'Tiền phòng', quantity: i.d, unit_price: i.rent, amount: prorate(i.rent, i.d, i.n) }];
  for (const s of i.services) {
    if (s.kind === 'METER') { const q = s.usage ?? 0; lines.push({ kind: 'METER', service_id: s.service_id, description: s.name, quantity: q, unit_price: s.unit_price, amount: roundHalfUp(new Decimal(q).mul(s.unit_price)) }); }
    else { const q = s.kind === 'FIXED_PERSON' ? (s.quantity ?? i.persons) : (s.quantity ?? 1); lines.push({ kind: s.kind, service_id: s.service_id, description: s.name, quantity: q, unit_price: s.unit_price, amount: roundHalfUp(new Decimal(s.unit_price).mul(q).mul(i.d).div(i.n)) }); }
  }
  return { lines, total: lines.reduce((a, l) => a + l.amount, 0) };
}
