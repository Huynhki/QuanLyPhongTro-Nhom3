import { Injectable } from '@nestjs/common';
import { IsIn, IsOptional, IsString, Matches, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Db, nextId } from '../../platform/db';
import { Audit } from '../../platform/audit';
import { Clock } from '../../platform/clock';
import { ContractAccess } from '../../platform/access';
import { Idempotency } from '../../platform/idempotency';
import { Principal } from '../../platform/auth';
import { parsePage } from '../../platform/paging';
import { NotFound, Conflict, Unprocessable } from '../../platform/errors';
import { receiptPdf } from '../invoices/pdf';

export class PayDto {
  @ApiProperty({ example: '2026-12-14' }) @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Ngày nhận phải có dạng yyyy-MM-dd' }) paid_on!: string;
  // trừ cọc chỉ đi qua quyết toán (BR-13)
  @ApiProperty({ enum: ['tien_mat', 'chuyen_khoan'] }) @IsIn(['tien_mat', 'chuyen_khoan'], { message: 'Hình thức thanh toán không hợp lệ' }) method!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() note?: string;
}
export class ReverseDto { @ApiProperty() @IsString() @MinLength(5, { message: 'Lý do đảo thu phải từ 5 ký tự' }) reason!: string; }

const SEL = `SELECT p.id, p.invoice_id, p.branch_id, p.kind, p.amount::float8 AS amount, p.received_on::text, p.method, p.receipt_code, p.note, p.reason,
  p.reversed_payment_id, p.after_reversal_id, p.created_at, h.code AS invoice_code, r.code AS room_code,
  (SELECT n.full_name FROM thanhvien_hopdong m JOIN nguoithue n ON n.id=m.tenant_id WHERE m.contract_id=h.contract_id AND m.is_representative LIMIT 1) AS tenant_name,
  (p.kind='thu' AND rv.id IS NULL) AS effective, rv.received_on::text AS reversed_on, rv.reason AS reversed_reason
  FROM thanhtoan p LEFT JOIN thanhtoan rv ON rv.reversed_payment_id=p.id JOIN hoadon h ON h.id=p.invoice_id JOIN phong r ON r.id=h.room_id`;

@Injectable()
export class PaymentsService {
  constructor(private db: Db, private audit: Audit, private clock: Clock, private access: ContractAccess, private idem: Idempotency) {}

  pay(me: Principal, invoiceId: number, d: PayDto, key: string | undefined) {
    return this.idem.run(me, key, 'invoice.pay', { invoiceId, ...d }, async c => {
      const h = await c.one<any>(`SELECT id, status, branch_id, total_amount FROM hoadon WHERE id=$1 AND owner_id=$2 FOR UPDATE`, [invoiceId, me.ownerId]);
      if (!h) throw new NotFound();
      if (h.status !== 'phat_hanh') throw new Unprocessable('INVOICE_NOT_ISSUED', 'Chỉ thu được hóa đơn đã phát hành');
      if (await c.one(`SELECT 1 FROM thanhtoan p WHERE p.invoice_id=$1 AND p.kind='thu' AND NOT EXISTS(SELECT 1 FROM thanhtoan d WHERE d.reversed_payment_id=p.id)`, [invoiceId]))
        throw new Conflict('ALREADY_PAID', 'Hóa đơn đã được thu');
      const last = await c.one<any>(`SELECT id, kind FROM thanhtoan WHERE invoice_id=$1 ORDER BY id DESC LIMIT 1`, [invoiceId]);
      const pid = await nextId(c, 'thanhtoan');
      const row = await c.one<any>(`INSERT INTO thanhtoan(id,owner_id,branch_id,invoice_id,kind,amount,received_on,method,receipt_code,note,after_reversal_id,recorded_by)
        OVERRIDING SYSTEM VALUE VALUES($11,$1,$2,$3,'thu',$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [me.ownerId, h.branch_id, invoiceId, h.total_amount, d.paid_on, d.method, `PT-${String(pid).padStart(6, '0')}`, d.note ?? null, last?.kind === 'dao' ? last.id : null, me.accountId, pid]);
      await this.audit.log(c, me, { action: 'payment.create', entity: 'thanhtoan', entityId: row.id, after: { invoice_id: invoiceId, ...d } });
      return c.one(`${SEL} WHERE p.id=$1`, [row.id]);
    });
  }

  reverse(me: Principal, id: number, d: ReverseDto, key: string | undefined) {
    return this.idem.run(me, key, 'payment.reverse', { id, ...d }, async c => {
      const p = await c.one<any>(`SELECT * FROM thanhtoan WHERE id=$1 AND owner_id=$2`, [id, me.ownerId]);
      if (!p) throw new NotFound();
      await c.query(`SELECT 1 FROM hoadon WHERE id=$1 FOR UPDATE`, [p.invoice_id]); // khóa hóa đơn rồi mới kiểm tra
      if (p.kind !== 'thu') throw new Unprocessable('NOT_A_PAYMENT', 'Chỉ đảo được khoản thu');
      if (await c.one(`SELECT 1 FROM thanhtoan WHERE reversed_payment_id=$1`, [id])) throw new Conflict('ALREADY_REVERSED', 'Khoản thu đã được đảo');
      const row = await c.one<any>(`INSERT INTO thanhtoan(owner_id,branch_id,invoice_id,kind,amount,received_on,method,reversed_payment_id,reason,recorded_by)
        VALUES($1,$2,$3,'dao',$4,$5,$6,$7,$8,$9) RETURNING id`, [me.ownerId, p.branch_id, p.invoice_id, p.amount, this.clock.today(), p.method, id, d.reason, me.accountId]);
      await this.audit.log(c, me, { action: 'payment.reverse', entity: 'thanhtoan', entityId: row.id, before: { payment_id: id }, reason: d.reason });
      return c.one(`${SEL} WHERE p.id=$1`, [row.id]);
    });
  }

  async list(me: Principal, q: any) {
    const { page, size, offset } = parsePage(q);
    const w = ['p.owner_id=$1']; const a: any[] = [me.ownerId];
    if (q.invoice_id) { a.push(+q.invoice_id); w.push(`p.invoice_id=$${a.length}`); }
    if (q.kind) { a.push(q.kind); w.push(`p.kind=$${a.length}`); }
    if (q.branch_id) { a.push(+q.branch_id); w.push(`p.branch_id=$${a.length}`); }
    const where = w.join(' AND ');
    const total = +(await this.db.query<any>(`SELECT COUNT(*) AS n FROM thanhtoan p WHERE ${where}`, a))[0].n;
    const items = await this.db.query(`${SEL} WHERE ${where} ORDER BY p.id DESC LIMIT ${size} OFFSET ${offset}`, a);
    return { items, total, page, size };
  }

  async receipt(me: Principal, id: number) {
    const [p] = await this.db.query<any>(`${SEL} WHERE p.id=$1 AND p.owner_id=$2`, [id, me.ownerId]);
    if (!p || p.kind !== 'thu') throw new NotFound();
    if (me.role === 'TENANT') {
      const [h] = await this.db.query<any>(`SELECT contract_id FROM hoadon WHERE id=$1`, [p.invoice_id]);
      await this.access.assert(me, h.contract_id);
    }
    return receiptPdf(p);
  }
}
