import { Injectable } from '@nestjs/common';
import { Db } from '../../platform/db';
import { Principal } from '../../platform/auth';
import { Clock } from '../../platform/clock';
import { Unprocessable } from '../../platform/errors';

// Khoản thu hiệu lực = kind 'thu' chưa bị khoản đảo trỏ tới (cùng nghĩa v_thanhtoan_hieu_luc)
const EFFECTIVE = `t.kind='thu' AND NOT EXISTS (SELECT 1 FROM thanhtoan d WHERE d.reversed_payment_id=t.id)`;

export function csvCell(v: any): string {
  if (v === null || v === undefined) return '';
  let s = v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // chống CSV injection
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

@Injectable()
export class ReportsService {
  constructor(private db: Db, private clock: Clock) {}

  private range(q: any) {
    const today = this.clock.today();
    const from = q.from || today.slice(0, 8) + '01', to = q.to || today;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) throw new Unprocessable('BAD_RANGE', 'Khoảng ngày không hợp lệ (yyyy-MM-dd).', 'from');
    if (from > to) throw new Unprocessable('BAD_RANGE', 'Ngày bắt đầu phải trước ngày kết thúc.', 'from');
    return { from, to };
  }

  async cashflow(me: Principal, q: any) {
    const { from, to } = this.range(q);
    const br = q.branch_id ? +q.branch_id : null;
    const months = await this.db.query<any>(
      `WITH inc AS (SELECT to_char(t.received_on,'YYYY-MM') m, sum(t.amount) v FROM thanhtoan t
          WHERE t.owner_id=$1 AND ${EFFECTIVE} AND t.received_on BETWEEN $2 AND $3 AND ($4::bigint IS NULL OR t.branch_id=$4) GROUP BY 1),
        exp AS (SELECT to_char(e.spent_on,'YYYY-MM') m, sum(e.amount) v FROM chiphi e
          WHERE e.owner_id=$1 AND e.cancelled_at IS NULL AND e.spent_on BETWEEN $2 AND $3 AND ($4::bigint IS NULL OR e.branch_id=$4) GROUP BY 1)
       SELECT m AS month, COALESCE(inc.v,0)::bigint AS income, COALESCE(exp.v,0)::bigint AS expense, (COALESCE(inc.v,0)-COALESCE(exp.v,0))::bigint AS net
       FROM inc FULL JOIN exp USING (m) ORDER BY 1`, [me.ownerId, from, to, br]);
    const num = (r: any) => ({ ...r, income: +r.income, expense: +r.expense, net: +r.net });
    const rows = months.map(num);
    const general = br === null ? +(await this.db.query<any>(
      `SELECT COALESCE(sum(amount),0) v FROM chiphi WHERE owner_id=$1 AND cancelled_at IS NULL AND branch_id IS NULL AND spent_on BETWEEN $2 AND $3`, [me.ownerId, from, to]))[0].v : 0;
    const income = rows.reduce((a, r) => a + r.income, 0), expense = rows.reduce((a, r) => a + r.expense, 0);
    return { from, to, branch_id: br, months: rows, total_income: income, total_expense: expense, net: income - expense, general_expense: general };
  }

  /** Thống kê phòng theo dãy (đồng thời là so sánh giữa các dãy). */
  async rooms(me: Principal, q: any) {
    const { from, to } = this.range(q);
    const today = this.clock.today(), br = q.branch_id ? +q.branch_id : null;
    const rows = await this.db.query<any>(
      `SELECT b.id branch_id, b.name branch_name,
         count(p.id) FILTER (WHERE p.archived_at IS NULL)::int total_rooms,
         count(p.id) FILTER (WHERE p.archived_at IS NULL AND p.under_maintenance)::int maintenance,
         count(p.id) FILTER (WHERE p.archived_at IS NULL AND NOT p.under_maintenance AND occ.room_id IS NOT NULL)::int occupied,
         count(p.id) FILTER (WHERE p.archived_at IS NULL AND NOT p.under_maintenance AND occ.room_id IS NULL)::int vacant,
         COALESCE((SELECT sum(t.amount) FROM thanhtoan t WHERE t.branch_id=b.id AND t.owner_id=b.owner_id AND ${EFFECTIVE} AND t.received_on BETWEEN $2 AND $3),0)::bigint income,
         COALESCE((SELECT sum(e.amount) FROM chiphi e WHERE e.branch_id=b.id AND e.owner_id=b.owner_id AND e.cancelled_at IS NULL AND e.spent_on BETWEEN $2 AND $3),0)::bigint expense
       FROM daytro b LEFT JOIN phong p ON p.branch_id=b.id AND p.owner_id=b.owner_id
       LEFT JOIN (SELECT DISTINCT room_id FROM hopdong WHERE owner_id=$1 AND cancelled_at IS NULL AND ended_at IS NULL AND start_date<=$4::date AND end_date>=$4::date) occ ON occ.room_id=p.id
       WHERE b.owner_id=$1 AND b.archived_at IS NULL AND ($5::bigint IS NULL OR b.id=$5) GROUP BY b.id, b.name, b.owner_id ORDER BY b.id`, [me.ownerId, from, to, today, br]);
    const items = rows.map((r) => ({ ...r, income: +r.income, expense: +r.expense, net: +r.income - +r.expense,
      occupancy_rate: r.total_rooms - r.maintenance > 0 ? Math.round((r.occupied / (r.total_rooms - r.maintenance)) * 1000) / 10 : 0 }));
    return { from, to, items };
  }

  async dashboard(me: Principal) {
    const today = this.clock.today();
    const [rm, other] = await Promise.all([this.rooms(me, { from: today.slice(0, 8) + '01', to: today }), this.db.query<any>(
      `SELECT
        (SELECT count(*) FROM yeucau WHERE owner_id=$1 AND status='cho')::int pending_requests,
        (SELECT count(*) FROM yeucau WHERE owner_id=$1 AND status='dang_xu_ly')::int in_progress_requests,
        (SELECT count(*) FROM hopdong h LEFT JOIN cauhinh_chutro c ON c.owner_id=h.owner_id WHERE h.owner_id=$1 AND h.cancelled_at IS NULL AND h.ended_at IS NULL
           AND h.end_date>=$2::date AND h.end_date-$2::date <= COALESCE((SELECT max(x) FROM unnest(c.contract_reminder_days) x),7))::int expiring_contracts,
        (SELECT count(*) FROM hoadon h WHERE h.owner_id=$1 AND h.status='phat_hanh' AND h.due_date<$2::date
           AND NOT EXISTS (SELECT 1 FROM thanhtoan t WHERE t.invoice_id=h.id AND ${EFFECTIVE}))::int overdue_invoices`, [me.ownerId, today])]);
    const cf = await this.cashflow(me, {});
    const sum = (k: string) => rm.items.reduce((a: number, r: any) => a + r[k], 0);
    return { ...other[0], rooms: { total: sum('total_rooms'), occupied: sum('occupied'), vacant: sum('vacant'), maintenance: sum('maintenance') },
      month_income: cf.total_income, month_expense: cf.total_expense, month_net: cf.net };
  }

  /** Trả về [tiêu đề cột, generator các dòng] để phát luồng CSV. */
  async exportRows(me: Principal, q: any): Promise<{ header: string[]; rows: () => AsyncGenerator<any[]> }> {
    const { from, to } = this.range(q);
    const type = q.type ?? 'cashflow', br = q.branch_id ? +q.branch_id : null;
    if (type === 'cashflow') {
      const r = await this.cashflow(me, { from, to, branch_id: q.branch_id });
      return { header: ['Tháng', 'Thực thu', 'Thực chi', 'Chênh lệch'], rows: async function* () { for (const m of r.months) yield [m.month, m.income, m.expense, m.net]; } };
    }
    if (type === 'rooms') {
      const r = await this.rooms(me, { from, to, branch_id: q.branch_id });
      return { header: ['Dãy', 'Tổng phòng', 'Đang thuê', 'Trống', 'Bảo trì', 'Tỷ lệ lấp đầy %', 'Thực thu', 'Thực chi'],
        rows: async function* () { for (const x of r.items) yield [x.branch_name, x.total_rooms, x.occupied, x.vacant, x.maintenance, x.occupancy_rate, x.income, x.expense]; } };
    }
    if (type === 'expenses') {
      const d = await this.db.query<any>(`SELECT spent_on::text d, category, description, amount, performer FROM chiphi WHERE owner_id=$1 AND cancelled_at IS NULL AND spent_on BETWEEN $2 AND $3 AND ($4::bigint IS NULL OR branch_id=$4) ORDER BY spent_on, id`, [me.ownerId, from, to, br]);
      return { header: ['Ngày chi', 'Nhóm', 'Nội dung', 'Số tiền', 'Người thực hiện'], rows: async function* () { for (const x of d) yield [x.d, x.category, x.description, x.amount, x.performer]; } };
    }
    if (type === 'payments') {
      const d = await this.db.query<any>(`SELECT t.received_on::text d, t.receipt_code, h.code inv, t.amount, t.method, t.note FROM thanhtoan t JOIN hoadon h ON h.id=t.invoice_id WHERE t.owner_id=$1 AND ${EFFECTIVE} AND t.received_on BETWEEN $2 AND $3 AND ($4::bigint IS NULL OR t.branch_id=$4) ORDER BY t.received_on, t.id`, [me.ownerId, from, to, br]);
      return { header: ['Ngày thu', 'Biên lai', 'Hóa đơn', 'Số tiền', 'Hình thức', 'Ghi chú'], rows: async function* () { for (const x of d) yield [x.d, x.receipt_code, x.inv, x.amount, x.method, x.note]; } };
    }
    throw new Unprocessable('BAD_TYPE', 'Loại báo cáo không hợp lệ (cashflow, rooms, expenses, payments).', 'type');
  }
}
