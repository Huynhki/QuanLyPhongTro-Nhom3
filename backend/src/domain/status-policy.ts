export type RoomStatus = 'VACANT' | 'OCCUPIED' | 'RESERVED' | 'MAINTENANCE';
export type ContractStatus = 'UPCOMING' | 'ACTIVE' | 'EXPIRING' | 'EXPIRED' | 'ENDED' | 'CANCELLED';
export type InvoiceStatus = 'DRAFT' | 'ISSUED' | 'OVERDUE' | 'PAID' | 'CANCELLED';
export function roomStatus(r: { maintenance?: boolean; hasActive: boolean; hasUpcoming?: boolean }): RoomStatus {
  return r.maintenance ? 'MAINTENANCE' : r.hasActive ? 'OCCUPIED' : r.hasUpcoming ? 'RESERVED' : 'VACANT';
}
/** end_date: ngày ở cuối cùng theo hợp đồng (vẫn tính, khớp stay_range = end_date + 1). ended_on: ngày kết thúc thực tế khi đã thanh lý. */
export function contractStatus(c: { start_date: string; end_date: string; cancelled?: boolean; ended_on?: string | null }, today: string, expiringDays = 30): ContractStatus {
  if (c.cancelled) return 'CANCELLED';
  if (c.ended_on) return 'ENDED';
  if (today < c.start_date) return 'UPCOMING';
  if (today > c.end_date) return 'EXPIRED';
  const left = Math.round((Date.parse(c.end_date) - Date.parse(today)) / 86400000);
  return left <= expiringDays ? 'EXPIRING' : 'ACTIVE';
}
/** Quá hạn khi đã phát hành, chưa hủy, chưa thu và ngày hiện tại > hạn đóng (AT-11). */
export function invoiceStatus(i: { issued: boolean; cancelled?: boolean; paid?: boolean; due_date: string }, today: string): InvoiceStatus {
  if (i.cancelled) return 'CANCELLED';
  if (!i.issued) return 'DRAFT';
  if (i.paid) return 'PAID';
  return today > i.due_date ? 'OVERDUE' : 'ISSUED';
}
