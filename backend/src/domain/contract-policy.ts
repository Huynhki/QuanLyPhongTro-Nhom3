/** Hai khoảng nửa mở giao nhau khi đầu này < cuối kia và đầu kia < cuối này. */
export const overlaps = (a1: string, a2: string, b1: string, b2: string): boolean => a1 < b2 && b1 < a2;
export function checkContract(c: { start_date: string; end_date: string; period_anchor_day: number; monthly_rent: number; deposit_agreed: number },
  members: { is_representative: boolean }[], capacity: number, existing: { start_date: string; end_date: string }[]): string | null {
  if (c.end_date <= c.start_date) return 'Ngày kết thúc phải sau ngày bắt đầu';
  if (c.period_anchor_day < 1 || c.period_anchor_day > 31) return 'Ngày bắt đầu kỳ phải từ 1 đến 31';
  if (c.monthly_rent < 0 || c.deposit_agreed < 0) return 'Tiền không được âm';
  if (members.length < 1) return 'Cần ít nhất một người thuê';
  if (members.filter(m => m.is_representative).length !== 1) return 'Phải có đúng một người đại diện';
  if (members.length > capacity) return `Vượt sức chứa ${capacity} người`;
  if (existing.some(e => overlaps(c.start_date, c.end_date, e.start_date, e.end_date))) return 'Phòng đã có hợp đồng trong khoảng thời gian này';
  return null;
}
