import { Injectable } from '@nestjs/common';
import { Audit } from '../../platform/audit';
import { Principal } from '../../platform/auth';
import { Db, Tx, nextId } from '../../platform/db';
import { Conflict, NotFound, Unprocessable } from '../../platform/errors';
import { Idempotency } from '../../platform/idempotency';
import { guard } from '../_shared/sql';

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

@Injectable()
export class SettlementsService {
  constructor(private db: Db, private audit: Audit, private idem: Idempotency) {}

  /** C (cọc nhận chưa đảo), hóa đơn còn nợ, rồi K, B, Hoàn, Còn phải thu (BR-13). */
  private async compute(c: Tx, cid: number, ownerId: number, K: number, lock: boolean) {
    const C = Number((await c.one(`SELECT coalesce(sum(g.amount),0)::bigint s FROM giaodich_coc g WHERE g.contract_id=$1 AND g.owner_id=$2 AND g.txn_type='nhan_coc' AND NOT EXISTS (SELECT 1 FROM giaodich_coc d WHERE d.reversed_txn_id=g.id)`, [cid, ownerId]))!.s);
    const debts = (await c.query(`SELECT i.id,i.code,i.branch_id,i.total_amount::bigint total_amount,i.due_date FROM hoadon i WHERE i.contract_id=$1 AND i.owner_id=$2 AND i.status='phat_hanh' AND i.total_amount>0
      AND NOT EXISTS (SELECT 1 FROM thanhtoan t WHERE t.invoice_id=i.id AND t.kind='thu' AND NOT EXISTS (SELECT 1 FROM thanhtoan d WHERE d.reversed_payment_id=t.id))
      ORDER BY i.period_start, i.id ${lock ? 'FOR UPDATE OF i' : ''}`, [cid, ownerId])).map((r) => ({ ...r, total_amount: Number(r.total_amount) }));
    const B = sum(debts.map((d) => d.total_amount));
    return { deposit_received: C, deduction_total: K, offset_total: B, refund_amount: Math.max(C - K - B, 0), shortfall_amount: Math.max(K + B - C, 0), debts };
  }

  async preview(me: Principal, id: number, actual: string, K: number) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(actual ?? '')) throw new Unprocessable('BAD_DATES', 'Ngày trả phòng thực tế phải dạng yyyy-MM-dd.', 'actual_end_date');
    const h = await this.db.query(`SELECT 1 FROM hopdong WHERE id=$1 AND owner_id=$2`, [id, me.ownerId]);
    if (!h[0]) throw new NotFound();
    return this.db.tx((c) => this.compute(c, id, me.ownerId, Number.isFinite(K) ? K : 0, false)).then((r) => ({ actual_end_date: actual, ...r }));
  }

  terminate(me: Principal, id: number, b: any, key: string) {
    return guard(() => this.idem.run(me, key, `contract.terminate:${id}`, b, async (c) => {
      const h0 = await c.one(`SELECT room_id FROM hopdong WHERE id=$1 AND owner_id=$2`, [id, me.ownerId]);
      if (!h0) throw new NotFound();
      await c.query(`SELECT 1 FROM phong WHERE id=$1 AND owner_id=$2 FOR UPDATE`, [h0.room_id, me.ownerId]); // Phòng
      const h = await c.one(`SELECT *, to_char(start_date,'YYYY-MM-DD') sd, to_char(end_date,'YYYY-MM-DD') ed FROM hopdong WHERE id=$1 AND owner_id=$2 FOR UPDATE`, [id, me.ownerId]); // Hợp đồng
      const done = await c.one(`SELECT * FROM quyettoan_coc WHERE contract_id=$1 AND owner_id=$2`, [id, me.ownerId]);
      if (done) throw new Conflict('ALREADY_SETTLED', 'Hợp đồng đã kết thúc và quyết toán cọc.');
      if (h.cancelled_at) throw new Conflict('CONTRACT_CANCELLED', 'Hợp đồng đã hủy, không thể kết thúc.');
      if (h.version !== b.version) throw new Conflict('VERSION_CONFLICT', 'Hợp đồng đã được thay đổi, vui lòng tải lại.');
      if (b.actual_end_date <= h.sd || b.actual_end_date > h.ed) throw new Unprocessable('BAD_DATES', 'Ngày trả phòng phải sau ngày bắt đầu và không sau ngày hết hạn.', 'actual_end_date');
      const K = sum(b.damages.map((d: any) => d.amount));
      const r = await this.compute(c, id, me.ownerId, K, true); // Hóa đơn (khóa)
      const q = await c.one(`INSERT INTO quyettoan_coc(owner_id,contract_id,settled_on,deposit_received,deduction_total,offset_total,refund_amount,shortfall_amount,status,completed_at,note,created_by)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,'hoan_tat',now(),$9,$10) RETURNING *`, [me.ownerId, id, b.actual_end_date, r.deposit_received, K, r.offset_total, r.refund_amount, r.shortfall_amount, b.refund_method ?? null, me.accountId]);
      const gd = (type: string, amount: number, x: any = {}) => c.one(`INSERT INTO giaodich_coc(owner_id,contract_id,settlement_id,invoice_id,payment_id,txn_type,amount,txn_date,reason,note,recorded_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [me.ownerId, id, q.id, x.invoice_id ?? null, x.payment_id ?? null, type, amount, b.actual_end_date, x.reason ?? null, x.note ?? null, me.accountId]);
      for (const d of b.damages) await gd('khau_tru', d.amount, { reason: d.reason });
      let avail = Math.max(r.deposit_received - K, 0);
      for (const d of r.debts) { // Khoản thu
        const pid = await nextId(c, 'thanhtoan');
        const p = await c.one(`INSERT INTO thanhtoan(id,owner_id,branch_id,invoice_id,kind,amount,received_on,method,receipt_code,note,after_reversal_id,recorded_by)
          OVERRIDING SYSTEM VALUE VALUES($9,$1,$2,$3,'thu',$4,$5,'tru_coc',$6,$7,(SELECT id FROM thanhtoan WHERE invoice_id=$3 AND kind='dao' ORDER BY id DESC LIMIT 1),$8) RETURNING id`,
          [me.ownerId, d.branch_id, d.id, d.total_amount, b.actual_end_date, `PT-${String(pid).padStart(6, '0')}`, 'Bù nợ từ tiền cọc khi quyết toán', me.accountId, pid]);
        const part = Math.min(avail, d.total_amount);
        if (part > 0) await gd('bu_no', part, { invoice_id: d.id, payment_id: p!.id });
        if (d.total_amount - part > 0) await gd('thu_bo_sung', d.total_amount - part, { invoice_id: d.id, payment_id: p!.id });
        avail -= part;
      }
      if (r.refund_amount > 0) await gd('hoan_coc', r.refund_amount, { note: b.refund_method });
      const after = await c.one(`UPDATE hopdong SET actual_end_date=$3, ended_at=now(), ended_by=$4, version=version+1, updated_at=now() WHERE id=$1 AND owner_id=$2 RETURNING *`, [id, me.ownerId, b.actual_end_date, me.accountId]);
      await c.query(`UPDATE thanhvien_hopdong SET left_on=$3, version=version+1, updated_at=now() WHERE contract_id=$1 AND owner_id=$2 AND (left_on IS NULL OR left_on>$3::date)`, [id, me.ownerId, b.actual_end_date]);
      await c.query(`INSERT INTO lichsu_hopdong(owner_id,contract_id,event_type,actor_account_id,details) VALUES($1,$2,'ket_thuc',$3,$4)`, [me.ownerId, id, me.accountId, JSON.stringify({ actual_end_date: b.actual_end_date, settlement_id: q.id })]);
      await this.audit.log(c, me, { action: 'contract.terminate', entity: 'hopdong', entityId: id, before: h, after: { contract: after, settlement: q } });
      return { settlement: q, contract: after, offset_invoices: r.debts.map((d: any) => d.id), replayed: false };
    }), 'Không thể kết thúc hợp đồng do xung đột dữ liệu.');
  }

  async deposits(me: Principal, id: number) {
    if (!(await this.db.query(`SELECT 1 FROM hopdong WHERE id=$1 AND owner_id=$2`, [id, me.ownerId]))[0]) throw new NotFound();
    const items = await this.db.query(`SELECT g.*, r.txn_type reversed_type FROM giaodich_coc g LEFT JOIN giaodich_coc r ON r.id=g.reversed_txn_id WHERE g.contract_id=$1 AND g.owner_id=$2 ORDER BY g.id`, [id, me.ownerId]);
    const sign = (g: any) => { const t = g.txn_type === 'dao' ? g.reversed_type : g.txn_type; const s = t === 'nhan_coc' ? 1 : t === 'thu_bo_sung' ? 0 : -1; return (g.txn_type === 'dao' ? -s : s) * Number(g.amount); };
    return { items, balance: sum(items.map(sign)) };
  }

  deposit(me: Principal, id: number, b: any, key: string) {
    return guard(() => this.idem.run(me, key, `contract.deposit:${id}`, b, async (c) => {
      const h0 = await c.one(`SELECT room_id FROM hopdong WHERE id=$1 AND owner_id=$2`, [id, me.ownerId]);
      if (!h0) throw new NotFound();
      await c.query(`SELECT 1 FROM phong WHERE id=$1 AND owner_id=$2 FOR UPDATE`, [h0.room_id, me.ownerId]);
      const h = await c.one(`SELECT * FROM hopdong WHERE id=$1 AND owner_id=$2 FOR UPDATE`, [id, me.ownerId]);
      if (h.cancelled_at || h.ended_at) throw new Conflict('CONTRACT_CLOSED', 'Hợp đồng đã hủy hoặc đã kết thúc, không ghi thêm giao dịch cọc.');
      let amount = b.amount, rev: number | null = null;
      if (b.txn_type === 'dao') {
        if (!b.reversed_txn_id || !b.reason || b.reason.trim().length < 3) throw new Unprocessable('REASON_REQUIRED', 'Đảo giao dịch cần giao dịch gốc và lý do (tối thiểu 3 ký tự).', 'reason');
        const o = await c.one(`SELECT * FROM giaodich_coc WHERE id=$1 AND contract_id=$2 AND owner_id=$3 AND txn_type='nhan_coc' AND settlement_id IS NULL FOR UPDATE`, [b.reversed_txn_id, id, me.ownerId]);
        if (!o) throw new NotFound('Không tìm thấy giao dịch nhận cọc để đảo.');
        amount = Number(o.amount); rev = o.id;
      } else if (!amount) throw new Unprocessable('AMOUNT_REQUIRED', 'Số tiền là bắt buộc.', 'amount');
      const g = await c.one(`INSERT INTO giaodich_coc(owner_id,contract_id,hold_id,txn_type,amount,txn_date,reason,reversed_txn_id,note,recorded_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
        [me.ownerId, id, b.hold_id ?? null, b.txn_type, amount, b.txn_date, b.reason ?? null, rev, b.note ?? null, me.accountId]);
      await this.audit.log(c, me, { action: 'deposit.' + b.txn_type, entity: 'giaodich_coc', entityId: g.id, after: g, reason: b.reason });
      return g;
    }), 'Giao dịch cọc này đã được đảo trước đó.');
  }
}
