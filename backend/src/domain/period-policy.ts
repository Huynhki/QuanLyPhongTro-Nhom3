const MS = 86400000;
export const parseDate = (s: string): number => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const fmtDate = (t: number): string => new Date(t).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string): number => Math.round((parseDate(b) - parseDate(a)) / MS);
export const daysInMonth = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m: 1-12
/** Ngày bắt đầu kỳ của tháng (y,m); tháng thiếu ngày dùng ngày cuối tháng. Tính từ ngày gốc, không cộng dồn. */
export function periodStart(anchorDay: number, y: number, m: number): string {
  if (!Number.isInteger(anchorDay) || anchorDay < 1 || anchorDay > 31) throw new Error('period_anchor_day phải 1-31');
  const yy = y + Math.floor((m - 1) / 12), mm = ((m - 1) % 12 + 12) % 12 + 1;
  return fmtDate(Date.UTC(yy, mm - 1, Math.min(anchorDay, daysInMonth(yy, mm))));
}
/** Kỳ chuẩn nửa mở [start, end) bắt đầu ở tháng (y,m). n = số ngày. */
export function standardPeriod(anchorDay: number, y: number, m: number) {
  const start = periodStart(anchorDay, y, m), end = periodStart(anchorDay, y, m + 1);
  return { start, end, n: daysBetween(start, end) };
}
/** Kỳ chuẩn chứa ngày `date`. */
export function periodContaining(anchorDay: number, date: string) {
  const [y, m] = date.split('-').map(Number);
  const p = standardPeriod(anchorDay, y, m);
  return date >= p.start ? p : standardPeriod(anchorDay, y, m - 1);
}
/** Số ngày thuê d trong kỳ: ngày nhận tính, ngày trả không. */
export function daysInPeriod(period: { start: string; end: string }, from: string, toExclusive: string): number {
  const a = from > period.start ? from : period.start, b = toExclusive < period.end ? toExclusive : period.end;
  return Math.max(0, daysBetween(a, b));
}
