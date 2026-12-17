import { Tx } from '../../platform/db';

const pad = (n: number) => String(n).padStart(2, '0');
const dim = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m: 1..12
export function anchorDate(anchor: number, y: number, m: number): string {
  while (m > 12) { m -= 12; y++; }
  while (m < 1) { m += 12; y--; }
  return `${y}-${pad(m)}-${pad(Math.min(anchor, dim(y, m)))}`;
}
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

/** e = cận trên LOẠI TRỪ của thời gian ở (end_date là ngày ở cuối cùng; actual_end_date là ngày trả phòng), khớp stay_range [). */
/** Tạo các kỳ còn thiếu phủ thời gian lưu trú của hợp đồng (bảng chỉ thêm). */
export async function ensurePeriods(c: Tx, ownerId: number, contractId: number) {
  const k = await c.one<any>(
    `SELECT id, room_id, period_anchor_day, start_date::text AS s, COALESCE(actual_end_date, end_date + 1)::text AS e
       FROM hopdong WHERE id=$1 AND owner_id=$2`, [contractId, ownerId]);
  if (!k) return null;
  let y = +k.s.slice(0, 4), m = +k.s.slice(5, 7);
  if (anchorDate(k.period_anchor_day, y, m) > k.s) m--;
  for (let i = 0; i < 120; i++, m++) {
    const ps = anchorDate(k.period_anchor_day, y, m);
    if (ps >= k.e) break;
    const pe = anchorDate(k.period_anchor_day, y, m + 1);
    const ex = await c.one(`SELECT 1 FROM kythue WHERE contract_id=$1 AND period_start=$2`, [contractId, ps]);
    if (!ex) await c.query(
      `INSERT INTO kythue(owner_id,contract_id,room_id,anchor_day,period_start,period_end) VALUES($1,$2,$3,$4,$5,$6)`,
      [ownerId, contractId, k.room_id, k.period_anchor_day, ps, pe]);
  }
  return k;
}
