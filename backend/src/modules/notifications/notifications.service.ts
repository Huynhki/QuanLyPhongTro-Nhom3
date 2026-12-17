import { Injectable } from '@nestjs/common';
import { Db, Tx } from '../../platform/db';
import { Principal } from '../../platform/auth';
import { Audit } from '../../platform/audit';
import { Clock } from '../../platform/clock';
import { parsePage } from '../../platform/paging';
import { NotFound, Unprocessable } from '../../platform/errors';

const LOCK_KEY = 7706001;
const RETRY_MIN = [1, 5, 30, 120, 360]; // hẹn thử lại tăng dần; tối đa 5 lần

@Injectable()
export class NotificationsService {
  constructor(private db: Db, private audit: Audit, private clock: Clock) {}

  /** Ghi người nhận + outbox email trong cùng giao dịch. Trả số người nhận. */
  private async deliver(c: Tx, ownerId: number, tbId: number, accountIds: number[], emailEnabled: boolean) {
    if (!accountIds.length) return 0;
    const rows = await c.query<{ id: number; recipient_account_id: number }>(
      `INSERT INTO nguoinhan_thongbao(owner_id,notification_id,recipient_account_id)
       SELECT $1,$2,unnest($3::bigint[]) ON CONFLICT DO NOTHING RETURNING id, recipient_account_id`, [ownerId, tbId, accountIds]);
    if (!emailEnabled) return rows.length;
    const mails = await c.query<{ account_id: number; addr: string }>(
      `SELECT l.account_id, n.email addr FROM lienket_taikhoan l JOIN nguoithue n ON n.id=l.tenant_id AND n.owner_id=l.owner_id
         WHERE l.owner_id=$1 AND l.account_id=ANY($2) AND l.status='da_xac_nhan'
       UNION ALL SELECT account_id, contact_email FROM chutro WHERE id=$1 AND account_id=ANY($2)`, [ownerId, accountIds]);
    const addr = new Map(mails.filter((m) => m.addr).map((m) => [Number(m.account_id), m.addr]));
    let unreachable = 0;
    for (const r of rows) {
      const a = addr.get(Number(r.recipient_account_id));
      if (!a) { unreachable++; continue; }
      await c.query(`INSERT INTO hangdoi_email(owner_id,recipient_row_id,to_address,next_attempt_at) VALUES($1,$2,$3,now()) ON CONFLICT DO NOTHING`, [ownerId, r.id, a]);
    }
    if (unreachable) await c.query('UPDATE thongbao SET unreachable_count=$2 WHERE id=$1', [tbId, unreachable]);
    return rows.length;
  }

  private async emailEnabled(c: Tx, ownerId: number) {
    return !!(await c.one('SELECT 1 x FROM cauhinh_chutro WHERE owner_id=$1 AND email_enabled', [ownerId]));
  }

  async compose(me: Principal, b: any) {
    return this.db.tx(async (c) => {
      const o = me.ownerId;
      const t = b.audience_type;
      let target: string;
      const params: any[] = [o];
      if (t === 'tat_ca') target = 'TRUE';
      else if (t === 'tai_khoan') {
        if (!b.audience_account_id) throw new Unprocessable('AUDIENCE', 'Chọn tài khoản nhận.', 'audience_account_id');
        params.push(b.audience_account_id); target = 'l.account_id=$2';
      } else if (t === 'phong' || t === 'day') {
        const id = t === 'phong' ? b.audience_room_id : b.audience_branch_id;
        if (!id) throw new Unprocessable('AUDIENCE', t === 'phong' ? 'Chọn phòng nhận.' : 'Chọn dãy nhận.', t === 'phong' ? 'audience_room_id' : 'audience_branch_id');
        const ok = await c.one(t === 'phong' ? 'SELECT 1 x FROM phong WHERE id=$1 AND owner_id=$2' : 'SELECT 1 x FROM daytro WHERE id=$1 AND owner_id=$2', [id, o]);
        if (!ok) throw new NotFound();
        params.push(id);
        target = `l.tenant_id IN (SELECT m.tenant_id FROM thanhvien_hopdong m JOIN hopdong h ON h.id=m.contract_id AND h.owner_id=m.owner_id
          JOIN phong p ON p.id=h.room_id WHERE m.owner_id=$1 AND m.left_on IS NULL AND h.cancelled_at IS NULL AND h.ended_at IS NULL
          AND ${t === 'phong' ? 'p.id' : 'p.branch_id'}=$2)`;
      } else throw new Unprocessable('AUDIENCE', 'Đối tượng nhận không hợp lệ.', 'audience_type');
      const rec = await c.query<{ account_id: number }>(
        `SELECT DISTINCT l.account_id FROM lienket_taikhoan l WHERE l.owner_id=$1 AND l.status='da_xac_nhan' AND l.account_id IS NOT NULL AND ${target}`, params);
      if (t === 'tai_khoan' && !rec.length) throw new NotFound();
      const tb = (await c.query(
        `INSERT INTO thongbao(owner_id,kind,title,body,audience_type,audience_account_id,audience_room_id,audience_branch_id,created_by)
         VALUES($1,'thu_cong',$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [o, b.title, b.body, t, t === 'tai_khoan' ? b.audience_account_id : null, t === 'phong' ? b.audience_room_id : null, t === 'day' ? b.audience_branch_id : null, me.accountId]))[0];
      const n = await this.deliver(c, o, tb.id, rec.map((r) => Number(r.account_id)), await this.emailEnabled(c, o));
      await this.audit.log(c, me, { action: 'thongbao.gui', entity: 'thongbao', entityId: tb.id, after: { audience_type: t, recipients: n } });
      return { ...tb, recipient_count: n };
    });
  }

  async listSent(me: Principal, q: any) {
    const { page, size, offset } = parsePage(q);
    const total = +(await this.db.query('SELECT count(*) n FROM thongbao WHERE owner_id=$1', [me.ownerId]))[0].n;
    const items = await this.db.query(
      `SELECT t.*, (SELECT count(*) FROM nguoinhan_thongbao n WHERE n.notification_id=t.id)::int recipient_count,
              (SELECT count(*) FROM nguoinhan_thongbao n WHERE n.notification_id=t.id AND n.read_at IS NOT NULL)::int read_count
       FROM thongbao t WHERE t.owner_id=$1 ORDER BY t.id DESC LIMIT ${size} OFFSET ${offset}`, [me.ownerId]);
    return { items, total, page, size };
  }

  async mine(me: Principal, q: any) {
    const { page, size, offset } = parsePage(q);
    const w = `n.owner_id=$1 AND n.recipient_account_id=$2${q.unread === 'true' ? ' AND n.read_at IS NULL' : ''}`;
    const p = [me.ownerId, me.accountId];
    const total = +(await this.db.query(`SELECT count(*) n FROM nguoinhan_thongbao n WHERE ${w}`, p))[0].n;
    const items = await this.db.query(
      `SELECT t.id, t.kind, t.title, t.body, t.invoice_id, t.contract_id, t.request_id, n.delivered_at, n.read_at
       FROM nguoinhan_thongbao n JOIN thongbao t ON t.id=n.notification_id WHERE ${w}
       ORDER BY n.delivered_at DESC, n.id DESC LIMIT ${size} OFFSET ${offset}`, p);
    return { items, total, page, size };
  }

  async unread(me: Principal) {
    const r = await this.db.query('SELECT count(*) n FROM nguoinhan_thongbao WHERE owner_id=$1 AND recipient_account_id=$2 AND read_at IS NULL', [me.ownerId, me.accountId]);
    return { count: +r[0].n };
  }

  async markRead(me: Principal, id: number) {
    const r = await this.db.query(
      `UPDATE nguoinhan_thongbao SET read_at=COALESCE(read_at, greatest(now(), delivered_at)) WHERE notification_id=$1 AND owner_id=$2 AND recipient_account_id=$3 RETURNING read_at`,
      [id, me.ownerId, me.accountId]);
    if (!r.length) throw new NotFound();
    return { id, read_at: r[0].read_at };
  }

  // ---------- nhắc việc ----------
  private async accountsOf(c: Tx, ownerId: number, contractId: number) {
    const r = await c.query<{ a: number }>(
      `SELECT l.account_id a FROM lienket_taikhoan l JOIN thanhvien_hopdong m ON m.tenant_id=l.tenant_id AND m.owner_id=l.owner_id
        WHERE m.contract_id=$1 AND m.owner_id=$2 AND m.left_on IS NULL AND l.status='da_xac_nhan' AND l.account_id IS NOT NULL
       UNION SELECT account_id FROM chutro WHERE id=$2`, [contractId, ownerId]);
    return r.map((x) => Number(x.a));
  }

  private async emit(c: Tx, ownerId: number, email: boolean, kind: string, title: string, body: string, ref: { invoice_id?: number; contract_id?: number }, key: string, contractId: number) {
    const tb = await c.one(
      `INSERT INTO thongbao(owner_id,kind,title,body,audience_type,invoice_id,contract_id,dedupe_key)
       VALUES($1,$2,$3,$4,'tu_dong',$5,$6,$7) ON CONFLICT (owner_id,dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING RETURNING id`,
      [ownerId, kind, title, body, ref.invoice_id ?? null, ref.contract_id ?? null, key]);
    if (!tb) return false;
    await this.deliver(c, ownerId, tb.id, await this.accountsOf(c, ownerId, contractId), email);
    return true;
  }

  /** Nhắc cho một chủ trọ; chạy lại cùng ngày không sinh trùng nhờ dedupe_key. */
  async remindOwner(c: Tx, ownerId: number, today: string) {
    const cfg = (await c.one<any>('SELECT contract_reminder_days cd, invoice_reminder_days idays, email_enabled FROM cauhinh_chutro WHERE owner_id=$1', [ownerId])) ?? {};
    const cd: number[] = (cfg.cd ?? [7, 3]).map(Number), id: number[] = (cfg.idays ?? [7, 3]).map(Number), email = !!cfg.email_enabled;
    const pick = (days: number[], left: number) => Math.min(...days.filter((d) => d >= left));
    let created = 0, skipped = 0;
    const count = (ok: boolean) => (ok ? created++ : skipped++);

    const hds = await c.query<any>(
      `SELECT h.id, h.code, h.end_date::text end_date, (h.end_date - $2::date) AS days_left FROM hopdong h
       WHERE h.owner_id=$1 AND h.cancelled_at IS NULL AND h.ended_at IS NULL AND h.end_date >= $2::date AND (h.end_date - $2::date) <= $3`, [ownerId, today, Math.max(...cd)]);
    for (const h of hds) {
      const n = pick(cd, h.days_left);
      if (!isFinite(n)) continue;
      count(await this.emit(c, ownerId, email, 'nhac_hop_dong', `Hợp đồng ${h.code} sắp hết hạn`, `Hợp đồng ${h.code} sẽ hết hạn ngày ${h.end_date} (còn ${h.days_left} ngày).`, { contract_id: h.id }, `nhac_hop_dong:hd:${h.id}:${n}`, h.id));
    }
    const hds2 = await c.query<any>(
      `SELECT h.id, h.contract_id, h.code, h.total_amount, h.due_date::text due, (h.due_date - $2::date) AS days_left FROM hoadon h
       WHERE h.owner_id=$1 AND h.status='phat_hanh' AND (h.due_date - $2::date) <= $3
         AND NOT EXISTS (SELECT 1 FROM thanhtoan t WHERE t.invoice_id=h.id AND t.kind='thu'
                         AND NOT EXISTS (SELECT 1 FROM thanhtoan d WHERE d.reversed_payment_id=t.id))`, [ownerId, today, Math.max(...id)]);
    for (const h of hds2) {
      const over = h.days_left < 0, n = over ? 'qh' : pick(id, h.days_left);
      if (n === Infinity) continue;
      const title = over ? `Hóa đơn ${h.code} đã quá hạn` : `Hóa đơn ${h.code} sắp đến hạn`;
      count(await this.emit(c, ownerId, email, 'nhac_hoa_don', title, `${title}: ${h.total_amount} đ, hạn đóng ${h.due}.`, { invoice_id: h.id }, `nhac_hoa_don:hdon:${h.id}:${n}`, h.contract_id));
    }
    return { created, skipped };
  }

  async runManual(me: Principal) {
    return this.db.tx(async (c) => {
      const r = await this.remindOwner(c, me.ownerId, this.clock.today());
      await this.audit.log(c, me, { action: 'nhacviec.chay_tay', entity: 'thongbao', entityId: 0, after: r });
      return r;
    });
  }

  /** Lượt hằng ngày của worker: advisory lock + sổ lichchay_nhac; chạy bù nếu hôm nay chưa hoàn tất. */
  async runDaily() {
    const today = this.clock.today();
    try {
      return await this.db.tx(async (c) => {
        const got = await c.one<any>('SELECT pg_try_advisory_xact_lock($1) ok', [LOCK_KEY]);
        if (!got.ok) return { status: 'locked' };
        if (await c.one(`SELECT 1 x FROM lichchay_nhac WHERE job_name='nhac_viec_hang_ngay' AND run_date=$1 AND status='hoan_tat'`, [today])) return { status: 'done_today' };
        let created = 0, skipped = 0;
        for (const o of await c.query<any>('SELECT id FROM chutro')) {
          const r = await this.remindOwner(c, Number(o.id), today);
          created += r.created; skipped += r.skipped;
        }
        await c.query(`INSERT INTO lichchay_nhac(run_date,status,finished_at,notifications_created,skipped_count) VALUES($1,'hoan_tat',now(),$2,$3)`, [today, created, skipped]);
        return { status: 'ok', created, skipped };
      });
    } catch (e: any) {
      await this.db.query(`INSERT INTO lichchay_nhac(run_date,status,finished_at,error_message) VALUES($1,'loi',now(),$2)`, [today, String(e?.message ?? e).slice(0, 500)]);
      throw e;
    }
  }

  /** Gửi một lô email chờ; send ném lỗi thì hẹn thử lại. */
  async processOutbox(send: (to: string, subject: string, text: string) => Promise<void>, limit = 20) {
    return this.db.tx(async (c) => {
      const rows = await c.query<any>(
        `SELECT e.id, e.to_address, e.attempts, t.id tb_id, t.title, t.body FROM hangdoi_email e
         JOIN nguoinhan_thongbao n ON n.id=e.recipient_row_id JOIN thongbao t ON t.id=n.notification_id
         WHERE e.status='cho_gui' AND e.next_attempt_at <= now() ORDER BY e.id LIMIT ${limit} FOR UPDATE OF e SKIP LOCKED`);
      let sent = 0, failed = 0;
      for (const r of rows) {
        try {
          await send(r.to_address, r.title, r.body);
          await c.query(`UPDATE hangdoi_email SET status='da_gui', attempts=attempts+1, sent_at=now(), next_attempt_at=NULL, last_error=NULL WHERE id=$1`, [r.id]);
          sent++;
        } catch (e: any) {
          const att = r.attempts + 1, msg = String(e?.message ?? e).slice(0, 500);
          if (att >= 5) {
            await c.query(`UPDATE hangdoi_email SET status='that_bai', attempts=$2, last_error=$3, next_attempt_at=NULL WHERE id=$1`, [r.id, att, msg]);
            await c.query('UPDATE thongbao SET unreachable_count=unreachable_count+1 WHERE id=$1', [r.tb_id]);
          } else await c.query(`UPDATE hangdoi_email SET attempts=$2, last_error=$3, next_attempt_at=now()+($4||' minutes')::interval WHERE id=$1`, [r.id, att, msg, String(RETRY_MIN[att - 1])]);
          failed++;
        }
      }
      return { sent, failed };
    });
  }
}
