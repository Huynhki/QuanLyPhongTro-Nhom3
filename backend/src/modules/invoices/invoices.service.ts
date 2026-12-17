import { Injectable } from '@nestjs/common';
import { IsInt, IsOptional, IsString, Matches, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import Decimal from 'decimal.js';
import { roundHalfUp as rnd } from '../../domain/billing';
import { Db, Tx } from '../../platform/db';
import { Audit } from '../../platform/audit';
import { Clock } from '../../platform/clock';
import { ContractAccess } from '../../platform/access';
import { Idempotency } from '../../platform/idempotency';
import { Principal } from '../../platform/auth';
import { parsePage } from '../../platform/paging';
import { NotFound, Conflict, Unprocessable } from '../../platform/errors';
import { ensurePeriods } from '../meters/periods';
import { invoicePdf } from './pdf';

export class InvoiceKeyDto {
  @ApiProperty() @IsInt({ message: 'Hợp đồng không hợp lệ' }) contract_id!: number;
  @ApiProperty({ example: '2026-12-01' }) @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Ngày đầu kỳ phải có dạng yyyy-MM-dd' }) period_start!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsInt() replaces_invoice_id?: number;
}
export class ReasonDto { @ApiProperty() @IsString() @MinLength(5, { message: 'Lý do phải từ 5 ký tự' }) reason!: string; }

// Trạng thái suy ra, không lưu (BR-11)
export const EFFECTIVE_PAY = `EXISTS(SELECT 1 FROM thanhtoan p WHERE p.invoice_id=h.id AND p.kind='thu'
  AND NOT EXISTS(SELECT 1 FROM thanhtoan d WHERE d.reversed_payment_id=p.id))`;
const statusSql = (today: string) => `(CASE h.status WHEN 'huy' THEN 'CANCELLED' WHEN 'nhap' THEN 'DRAFT'
  WHEN 'phat_hanh' THEN CASE WHEN ${EFFECTIVE_PAY} THEN 'PAID' WHEN h.due_date < '${today}'::date THEN 'OVERDUE' ELSE 'ISSUED' END END)`;
const LIST = (today: string) => `SELECT h.id, h.code, h.contract_id, h.room_id, h.branch_id, h.period_id, h.period_start::text, h.period_end::text,
  h.stay_from::text, h.stay_to::text, h.stay_days, h.due_date::text, h.total_amount::float8 AS total_amount, h.issued_on::text, h.version,
  h.cancel_reason, h.replaces_invoice_id, ${statusSql(today)} AS status, r.code AS room_code, k.code AS contract_code,
  (SELECT n.full_name FROM thanhvien_hopdong m JOIN nguoithue n ON n.id=m.tenant_id WHERE m.contract_id=h.contract_id AND m.is_representative LIMIT 1) AS tenant_name
  FROM hoadon h JOIN phong r ON r.id=h.room_id JOIN hopdong k ON k.id=h.contract_id`;


@Injectable()
export class InvoicesService {
  constructor(private db: Db, private audit: Audit, private clock: Clock, private access: ContractAccess, private idem: Idempotency) {}

  /** Tính dòng từ điều khoản, chỉ số đã chốt, thành viên (hàm thuần theo dữ liệu truyền vào đã đọc trong giao dịch). */
  private async compute(c: Tx, ownerId: number, contractId: number, periodStart: string) {
    const k = await ensurePeriods(c, ownerId, contractId);
    if (!k) throw new NotFound();
    const per = await c.one<any>(`SELECT id, room_id, period_start::text AS ps, period_end::text AS pe, period_days FROM kythue WHERE contract_id=$1 AND period_start=$2`, [contractId, periodStart]);
    if (!per) throw new Unprocessable('PERIOD_NOT_FOUND', 'Không có kỳ thuê bắt đầu vào ngày này', 'period_start');
    const from = k.s > per.ps ? k.s : per.ps, to = k.e < per.pe ? k.e : per.pe;
    const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
    if (days < 1) throw new Unprocessable('NO_STAY', 'Kỳ này không có ngày lưu trú để tính tiền', 'period_start');
    const t = await c.one<any>(`SELECT id, monthly_rent, payment_due_days FROM dieukhoan_hopdong WHERE contract_id=$1 AND effective_from<=$2 ORDER BY version_no DESC LIMIT 1`, [contractId, from]);
    if (!t) throw new Unprocessable('NO_TERMS', 'Hợp đồng chưa có điều khoản áp dụng', 'contract_id');
    const lines: any[] = [{ line_type: 'tien_phong', description: 'Tiền phòng', service_id: null, reading_id: null, unit: 'tháng', quantity: 1,
      unit_price: +t.monthly_rent, days_in_period: per.period_days, days_charged: days, persons_charged: null,
      amount: rnd(new Decimal(t.monthly_rent).mul(days).div(per.period_days)) }];
    const svs = await c.query<any>(`SELECT s.service_id, s.service_name, s.service_type, s.unit, s.unit_price, d.billing_method
      FROM dieukhoan_dichvu s JOIN dichvu d ON d.id=s.service_id WHERE s.terms_id=$1 ORDER BY s.service_id`, [t.id]);
    for (const s of svs) {
      if (s.billing_method === 'theo_chi_so') {
        const rd = await c.query<any>(`SELECT id, usage_qty FROM chiso_diennuoc WHERE period_id=$1 AND service_id=$2 AND status='da_chot' ORDER BY segment_no`, [per.id, s.service_id]);
        if (!rd.length) throw new Unprocessable('MISSING_READING', `Chưa có chỉ số đã chốt cho ${s.service_name}`, 'period_start');
        const qty = rd.reduce((a, r) => a.plus(r.usage_qty), new Decimal(0));
        lines.push({ line_type: s.service_type === 'dien' ? 'dien' : 'nuoc', description: s.service_name, service_id: s.service_id, reading_id: rd[0].id,
          unit: s.unit, quantity: qty.toNumber(), unit_price: +s.unit_price, days_in_period: null, days_charged: null, persons_charged: null, amount: rnd(qty.mul(s.unit_price)) });
      } else {
        let persons: number | null = null, f = new Decimal(s.unit_price).mul(days).div(per.period_days);
        if (s.billing_method === 'theo_nguoi') {
          persons = +(await c.one<any>(`SELECT COUNT(*) AS n FROM thanhvien_hopdong WHERE contract_id=$1 AND joined_on<$3 AND (left_on IS NULL OR left_on>$2)`, [contractId, from, to])).n;
          f = f.mul(persons);
        }
        lines.push({ line_type: s.billing_method === 'theo_nguoi' ? 'dich_vu_nguoi' : 'dich_vu_phong', description: s.service_name, service_id: s.service_id, reading_id: null,
          unit: s.unit, quantity: 1, unit_price: +s.unit_price, days_in_period: per.period_days, days_charged: days, persons_charged: persons, amount: rnd(f) });
      }
    }
    lines.forEach((l, i) => (l.line_no = i + 1));
    const due = new Date(Date.parse(to) + t.payment_due_days * 86400000).toISOString().slice(0, 10);
    return { lines, total: lines.reduce((a, l) => a + l.amount, 0), per, from, to, days, due };
  }

  async preview(me: Principal, d: InvoiceKeyDto) {
    return this.db.tx(async c => { const r = await this.compute(c, me.ownerId, d.contract_id, d.period_start); return { lines: r.lines, total: r.total }; });
  }

  private async writeLines(c: Tx, ownerId: number, id: number, lines: any[]) {
    for (const l of lines) await c.query(`INSERT INTO chitiet_hoadon(owner_id,invoice_id,line_no,line_type,description,service_id,reading_id,unit,quantity,unit_price,days_in_period,days_charged,persons_charged,amount)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`, [ownerId, id, l.line_no, l.line_type, l.description, l.service_id, l.reading_id, l.unit, l.quantity, l.unit_price, l.days_in_period, l.days_charged, l.persons_charged, l.amount]);
  }

  createDraft(me: Principal, d: InvoiceKeyDto) {
    return this.db.tx(async c => {
      const r = await this.compute(c, me.ownerId, d.contract_id, d.period_start);
      const dup = await c.one(`SELECT id FROM hoadon WHERE contract_id=$1 AND period_id=$2 AND status<>'huy'`, [d.contract_id, r.per.id]);
      if (dup) throw new Conflict('INVOICE_EXISTS', 'Kỳ này đã có hóa đơn chưa hủy');
      const room = await c.one<any>(`SELECT p.branch_id FROM phong p WHERE p.id=$1`, [r.per.room_id]);
      const h = await c.one<any>(`INSERT INTO hoadon(owner_id,contract_id,period_id,room_id,branch_id,period_start,period_end,stay_from,stay_to,stay_days,due_date,total_amount,replaces_invoice_id,created_by)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
        [me.ownerId, d.contract_id, r.per.id, r.per.room_id, room.branch_id, r.per.ps, r.per.pe, r.from, r.to, r.days, r.due, r.total, d.replaces_invoice_id ?? null, me.accountId]);
      await this.writeLines(c, me.ownerId, h.id, r.lines);
      await this.audit.log(c, me, { action: 'invoice.draft', entity: 'hoadon', entityId: h.id, after: { total: r.total } });
      return this.load(c, me, h.id);
    });
  }

  async load(q: { query: Db['query'] } | Tx, me: Principal, id: number, onlyIssued = false) {
    const today = this.clock.today();
    const [h] = await q.query<any>(`${LIST(today)} WHERE h.id=$1 AND h.owner_id=$2 ${onlyIssued ? `AND h.status='phat_hanh'` : ''}`, [id, me.ownerId]);
    if (!h) throw new NotFound();
    h.lines = (await q.query<any>(`SELECT line_no, line_type, description, service_id, reading_id, unit, quantity::float8, unit_price::float8, days_in_period, days_charged, persons_charged, amount::float8 FROM chitiet_hoadon WHERE invoice_id=$1 ORDER BY line_no`, [id]));
    h.payments = await q.query<any>(`SELECT id, kind, amount::float8, received_on::text, method, receipt_code, note, reason, reversed_payment_id FROM thanhtoan WHERE invoice_id=$1 ORDER BY id`, [id]);
    return h;
  }

  async list(me: Principal, q: any) {
    const { page, size, offset } = parsePage(q);
    const today = this.clock.today(); const w = ['h.owner_id=$1']; const p: any[] = [me.ownerId];
    if (q.branch_id) { p.push(+q.branch_id); w.push(`h.branch_id=$${p.length}`); }
    if (q.q) { p.push(`%${q.q}%`); w.push(`(h.code ILIKE $${p.length} OR r.code ILIKE $${p.length} OR k.code ILIKE $${p.length})`); }
    const base = `${LIST(today)} WHERE ${w.join(' AND ')}`;
    const wrap = q.status ? `WHERE x.status=$${p.length + 1}` : '';
    const args = q.status ? [...p, q.status] : p;
    const total = +(await this.db.query<any>(`SELECT COUNT(*) AS n FROM (${base}) x ${wrap}`, args))[0].n;
    const items = await this.db.query(`SELECT x.* FROM (${base}) x ${wrap} ORDER BY x.period_start DESC, x.id DESC LIMIT ${size} OFFSET ${offset}`, args);
    return { items, total, page, size };
  }

  detail(me: Principal, id: number) { return this.load(this.db, me, id); }

  async myList(me: Principal, q: any) {
    const ids = await this.access.contractIds(me);
    const { page, size, offset } = parsePage(q);
    const base = `${LIST(this.clock.today())} WHERE h.owner_id=$1 AND h.contract_id=ANY($2) AND h.status='phat_hanh'`;
    const total = +(await this.db.query<any>(`SELECT COUNT(*) AS n FROM (${base}) x`, [me.ownerId, ids]))[0].n;
    const items = await this.db.query(`${base} ORDER BY h.period_start DESC LIMIT ${size} OFFSET ${offset}`, [me.ownerId, ids]);
    return { items, total, page, size };
  }
  async myDetail(me: Principal, id: number) {
    const h = await this.load(this.db, me, id, true);
    await this.access.assert(me, h.contract_id);
    return h;
  }

  issue(me: Principal, id: number, key: string | undefined) {
    return this.idem.run(me, key, 'invoice.issue', { id }, async c => {
      const h = await c.one<any>(`SELECT *, period_start::text AS ps FROM hoadon WHERE id=$1 AND owner_id=$2 FOR UPDATE`, [id, me.ownerId]);
      if (!h) throw new NotFound();
      if (h.status === 'phat_hanh') return this.load(c, me, id); // phát hành lặp: trả lại kết quả
      if (h.status === 'huy') throw new Conflict('INVOICE_CANCELLED', 'Hóa đơn đã hủy, không thể phát hành');
      const r = await this.compute(c, me.ownerId, h.contract_id, h.ps);
      await c.query(`DELETE FROM chitiet_hoadon WHERE invoice_id=$1`, [id]); // chụp lại giá, mức dùng ngay lúc phát hành
      await c.query(`UPDATE hoadon SET total_amount=$2, due_date=$3, version=version+1, updated_at=now() WHERE id=$1`, [id, r.total, r.due]);
      await this.writeLines(c, me.ownerId, id, r.lines);
      await c.query(`UPDATE hoadon SET status='phat_hanh', code=$2, issued_on=$3, issued_at=now(), issued_by=$4, version=version+1, updated_at=now() WHERE id=$1`,
        [id, `HD-${String(id).padStart(6, '0')}`, this.clock.today(), me.accountId]);
      await this.audit.log(c, me, { action: 'invoice.issue', entity: 'hoadon', entityId: id, after: { total: r.total } });
      return this.load(c, me, id);
    });
  }

  cancel(me: Principal, id: number, d: ReasonDto) {
    return this.db.tx(async c => {
      const h = await c.one<any>(`SELECT * FROM hoadon h WHERE id=$1 AND owner_id=$2 FOR UPDATE`, [id, me.ownerId]);
      if (!h) throw new NotFound();
      if (h.status === 'huy') return this.load(c, me, id);
      if (h.status === 'nhap') { // nháp chưa có hiệu lực: xóa hẳn, nhật ký vẫn giữ
        await c.query(`DELETE FROM chitiet_hoadon WHERE invoice_id=$1`, [id]); await c.query(`DELETE FROM hoadon WHERE id=$1`, [id]);
        await this.audit.log(c, me, { action: 'invoice.discard', entity: 'hoadon', entityId: id, before: h, reason: d.reason });
        return { id, discarded: true };
      }
      if (await c.one(`SELECT 1 FROM hoadon h WHERE h.id=$1 AND ${EFFECTIVE_PAY}`, [id])) throw new Conflict('INVOICE_HAS_PAYMENT', 'Hóa đơn còn khoản thu hiệu lực, hãy đảo thu trước khi hủy');
      await c.query(`UPDATE hoadon SET status='huy', cancelled_at=now(), cancelled_by=$2, cancel_reason=$3, version=version+1, updated_at=now() WHERE id=$1`, [id, me.accountId, d.reason]);
      await this.audit.log(c, me, { action: 'invoice.cancel', entity: 'hoadon', entityId: id, before: h, reason: d.reason });
      return this.load(c, me, id);
    });
  }

  async pdf(me: Principal, id: number) {
    const h = await this.load(this.db, me, id, me.role === 'TENANT');
    if (me.role === 'TENANT') await this.access.assert(me, h.contract_id);
    return invoicePdf(h);
  }
}
