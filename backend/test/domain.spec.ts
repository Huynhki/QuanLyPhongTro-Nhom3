import { describe, it, expect } from 'vitest';
import { buildInvoice, prorate } from '../src/domain/billing';
import { periodStart, standardPeriod, daysInPeriod } from '../src/domain/period-policy';
import { settleDeposit } from '../src/domain/deposit-policy';
import { invoiceStatus, contractStatus } from '../src/domain/status-policy';
import { checkContract, overlaps } from '../src/domain/contract-policy';
describe('domain', () => {
  it('AT-02 = 3.460.000', () => {
    const r = buildInvoice({ rent: 2800000, d: 31, n: 31, persons: 1, services: [
      { service_id: 1, name: 'Điện', kind: 'METER', unit_price: 4000, usage: 128 },
      { service_id: 2, name: 'Nước', kind: 'METER', unit_price: 18500, usage: 8 }] });
    expect(r.total).toBe(3460000);
  });
  it('AT-03/04 làm tròn nửa lên', () => { expect(prorate(3000000, 17, 31)).toBe(1645161); expect(prorate(3000000, 15, 31)).toBe(1451613); expect(prorate(1, 1, 2)).toBe(1); });
  it('gốc 31/01 -> kỳ 28/02', () => { expect(periodStart(31, 2027, 2)).toBe('2027-02-28'); expect(standardPeriod(31, 2027, 1)).toEqual({ start: '2027-01-31', end: '2027-02-28', n: 28 }); });
  it('d nửa mở', () => { expect(daysInPeriod({ start: '2026-10-01', end: '2026-11-01' }, '2026-10-15', '2027-01-01')).toBe(17); });
  it('hoàn cọc FR-10.1', () => { expect(settleDeposit(3000000, [{ amount: 200000, reason: 'x' }], 1000000)).toEqual({ refund: 1800000, still_owed: 0 }); expect(settleDeposit(1, [{ amount: 5, reason: 'x' }]).still_owed).toBe(4); });
  it('AT-11 quá hạn', () => { const i = { issued: true, due_date: '2026-10-05' }; expect(invoiceStatus(i, '2026-10-05')).toBe('ISSUED'); expect(invoiceStatus(i, '2026-10-06')).toBe('OVERDUE'); });
  it('hợp đồng', () => {
    expect(overlaps('2026-01-01', '2026-02-01', '2026-02-01', '2026-03-01')).toBe(false);
    expect(checkContract({ start_date: '2026-01-01', end_date: '2026-12-01', period_anchor_day: 1, monthly_rent: 1, deposit_agreed: 0 }, [{ is_representative: true }, { is_representative: false }, { is_representative: false }], 2, [])).toMatch(/sức chứa/);
    expect(contractStatus({ start_date: '2026-01-01', end_date: '2026-12-31' }, '2026-12-14')).toBe('EXPIRING');
  });
});
