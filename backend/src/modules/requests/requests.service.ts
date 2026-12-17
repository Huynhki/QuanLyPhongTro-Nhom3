import { Injectable } from '@nestjs/common';
import { Db, Tx, nextId } from '../../platform/db';
import { Principal } from '../../platform/auth';
import { Audit } from '../../platform/audit';
import { Clock } from '../../platform/clock';
import { parsePage } from '../../platform/paging';
import { NotFound, Conflict, Unprocessable } from '../../platform/errors';

export const ST_OUT: Record<string, string> = { cho: 'PENDING', dang_xu_ly: 'IN_PROGRESS', hoan_tat: 'DONE', da_huy: 'CANCELLED' };
const ST_IN: Record<string, string> = { PENDING: 'cho', IN_PROGRESS: 'dang_xu_ly', DONE: 'hoan_tat' };
// [from][to] hợp lệ; DONE→IN_PROGRESS là mở lại (bắt buộc lý do)
const NEXT: Record<string, string[]> = { cho: ['dang_xu_ly'], dang_xu_ly: ['hoan_tat'], hoan_tat: ['dang_xu_ly'] };
const out = (r: any) => (r ? { ...r, status: ST_OUT[r.status] ?? r.status } : r);

@Injectable()
export class RequestsService {
  constructor(private db: Db, private audit: Audit, private clock: Clock) {}

  async list(me: Principal, q: any) {
    const { page, size, offset } = parsePage(q);
    const p: any[] = [me.ownerId];
    let w = 'y.owner_id=$1';
    if (me.role === 'TENANT') { p.push(me.accountId); w += ` AND y.sender_account_id=$${p.length}`; }
    if (q.status && ST_IN[q.status]) { p.push(ST_IN[q.status]); w += ` AND y.status=$${p.length}`; }
    if (q.kind) { p.push(q.kind); w += ` AND y.kind=$${p.length}`; }
    if (q.q) { p.push(`%${q.q}%`); w += ` AND (y.code ILIKE $${p.length} OR y.description ILIKE $${p.length})`; }
    const total = +(await this.db.query(`SELECT count(*) n FROM yeucau y WHERE ${w}`, p))[0].n;
    const items = await this.db.query(
      `SELECT y.*, p.code room_code, n.full_name tenant_name FROM yeucau y
       JOIN phong p ON p.id=y.room_id JOIN nguoithue n ON n.id=y.tenant_id
       WHERE ${w} ORDER BY y.submitted_at DESC, y.id DESC LIMIT ${size} OFFSET ${offset}`, p);
    return { items: items.map(out), total, page, size };
  }

  async get(me: Principal, id: number) {
    const p: any[] = [me.ownerId, id];
    let w = 'y.owner_id=$1 AND y.id=$2';
    if (me.role === 'TENANT') { p.push(me.accountId); w += ' AND y.sender_account_id=$3'; }
    const r = (await this.db.query(
      `SELECT y.*, p.code room_code, n.full_name tenant_name FROM yeucau y
       JOIN phong p ON p.id=y.room_id JOIN nguoithue n ON n.id=y.tenant_id WHERE ${w}`, p))[0];
    if (!r) throw new NotFound();
    const replies = await this.db.query('SELECT id,body,assignee_name,responded_by,created_at FROM phanhoi_yeucau WHERE request_id=$1 AND owner_id=$2 ORDER BY id', [id, me.ownerId]);
    const history = await this.db.query('SELECT id,from_status,to_status,changed_by,changed_at,response_id,reason FROM lichsu_yeucau WHERE request_id=$1 AND owner_id=$2 ORDER BY id', [id, me.ownerId]);
    const map = (s: any) => (s ? ST_OUT[s] : s);
    return { ...out(r), replies, history: history.map((h: any) => ({ ...h, from_status: map(h.from_status), to_status: map(h.to_status) })) };
  }

  create(me: Principal, b: { kind: string; description: string; contract_id?: number; file_id?: number }) {
    return this.db.tx(async (c) => {
      const link = await c.one('SELECT id,tenant_id FROM lienket_taikhoan WHERE account_id=$1 AND owner_id=$2 AND status=$3', [me.accountId, me.ownerId, 'da_xac_nhan']);
      if (!link) throw new Unprocessable('NO_LINK', 'Tài khoản chưa được liên kết với hồ sơ người thuê.');
      const ct = await c.one(
        `SELECT h.id, h.room_id, p.branch_id FROM thanhvien_hopdong m JOIN hopdong h ON h.id=m.contract_id AND h.owner_id=m.owner_id
         JOIN phong p ON p.id=h.room_id
         WHERE m.owner_id=$1 AND m.tenant_id=$2 AND (m.left_on IS NULL OR m.left_on>$4::date) AND h.cancelled_at IS NULL AND h.ended_at IS NULL
           AND ($3::bigint IS NULL OR h.id=$3) ORDER BY h.start_date DESC LIMIT 1`, [me.ownerId, link.tenant_id, b.contract_id ?? null, this.clock.today()]);
      if (!ct) throw new Unprocessable('NO_CONTRACT', 'Bạn chưa có hợp đồng đang hiệu lực để gửi yêu cầu.', 'contract_id');
      const yid = await nextId(c, 'yeucau');
      const r = (await c.query(
        `INSERT INTO yeucau(id,owner_id,code,kind,branch_id,room_id,contract_id,link_id,tenant_id,sender_account_id,description,file_id)
         OVERRIDING SYSTEM VALUE VALUES($12,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
        [me.ownerId, `YC-${String(yid).padStart(4, '0')}`, b.kind, ct.branch_id, ct.room_id, ct.id, link.id, link.tenant_id, me.accountId, b.description, b.file_id ?? null, yid]))[0];
      await c.query('INSERT INTO lichsu_yeucau(owner_id,request_id,from_status,to_status,changed_by) VALUES($1,$2,NULL,$3,$4)', [me.ownerId, r.id, 'cho', me.accountId]);
      await this.audit.log(c, me, { action: 'yeucau.tao', entity: 'yeucau', entityId: r.id, after: r });
      return out(r);
    });
  }

  changeStatus(me: Principal, id: number, b: { status: string; reason?: string; version: number }) {
    const to = ST_IN[b.status];
    if (!to) throw new Unprocessable('BAD_STATUS', 'Trạng thái không hợp lệ.', 'status');
    return this.db.tx(async (c: Tx) => {
      const r = await c.one('SELECT * FROM yeucau WHERE id=$1 AND owner_id=$2 FOR UPDATE', [id, me.ownerId]);
      if (!r) throw new NotFound();
      if (r.version !== b.version) throw new Conflict('VERSION', 'Yêu cầu đã được cập nhật bởi người khác, hãy tải lại.');
      if (!NEXT[r.status]?.includes(to)) throw new Unprocessable('BAD_TRANSITION', 'Không thể chuyển trạng thái này.', 'status');
      const reopen = r.status === 'hoan_tat';
      const reason = (b.reason ?? '').trim();
      if (reopen && reason.length < 3) throw new Unprocessable('REASON_REQUIRED', 'Mở lại yêu cầu bắt buộc nhập lý do.', 'reason');
      let responseId: number | null = null;
      if (!reopen) {
        const body = reason || (to === 'dang_xu_ly' ? 'Đã tiếp nhận yêu cầu.' : 'Đã hoàn tất xử lý.');
        responseId = (await c.one('INSERT INTO phanhoi_yeucau(owner_id,request_id,body,responded_by) VALUES($1,$2,$3,$4) RETURNING id', [me.ownerId, id, body, me.accountId]))!.id;
      }
      const u = (await c.query(
        `UPDATE yeucau SET status=$3, version=version+1, updated_at=now(),
           accepted_at=CASE WHEN $3='dang_xu_ly' AND accepted_at IS NULL THEN now() ELSE accepted_at END,
           completed_at=CASE WHEN $3='hoan_tat' THEN now() ELSE NULL END
         WHERE id=$1 AND owner_id=$2 RETURNING *`, [id, me.ownerId, to]))[0];
      await c.query('INSERT INTO lichsu_yeucau(owner_id,request_id,from_status,to_status,changed_by,response_id,reason) VALUES($1,$2,$3,$4,$5,$6,$7)',
        [me.ownerId, id, r.status, to, me.accountId, responseId, reopen ? reason : null]);
      await this.audit.log(c, me, { action: reopen ? 'yeucau.mo_lai' : 'yeucau.doi_trang_thai', entity: 'yeucau', entityId: id, before: { status: r.status }, after: { status: to }, reason: reopen ? reason : undefined });
      // thông báo cho người gửi (khóa chống trùng theo yêu cầu + phiên bản)
      const tb = await c.one(
        `INSERT INTO thongbao(owner_id,kind,title,body,audience_type,request_id,dedupe_key)
         VALUES($1,'yeu_cau',$2,$3,'tu_dong',$4,$5) ON CONFLICT (owner_id,dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING RETURNING id`,
        [me.ownerId, `Yêu cầu ${r.code} chuyển sang ${ST_OUT[to]}`, reason || `Trạng thái yêu cầu ${r.code} đã được cập nhật.`, id, `yeu_cau:doi_trang_thai:${id}:${u.version}`]);
      if (tb) await c.query('INSERT INTO nguoinhan_thongbao(owner_id,notification_id,recipient_account_id) VALUES($1,$2,$3)', [me.ownerId, tb.id, r.sender_account_id]);
      return out(u);
    });
  }

  /** Người thuê tự hủy yêu cầu của mình khi còn chờ xử lý (cho -> da_huy); đã tiếp nhận thì 409. */
  cancel(me: Principal, id: number, b: { version: number; reason: string }) {
    return this.db.tx(async (c: Tx) => {
      const r = await c.one('SELECT * FROM yeucau WHERE id=$1 AND owner_id=$2 AND sender_account_id=$3 FOR UPDATE', [id, me.ownerId, me.accountId]);
      if (!r) throw new NotFound();
      if (r.version !== b.version) throw new Conflict('VERSION', 'Yêu cầu đã được cập nhật bởi người khác, hãy tải lại.');
      if (r.status !== 'cho') throw new Conflict('REQUEST_NOT_PENDING', 'Chỉ hủy được yêu cầu đang chờ xử lý.');
      const reason = b.reason.trim();
      const u = (await c.query("UPDATE yeucau SET status='da_huy', cancelled_at=now(), version=version+1, updated_at=now() WHERE id=$1 RETURNING *", [id]))[0];
      await c.query("INSERT INTO lichsu_yeucau(owner_id,request_id,from_status,to_status,changed_by,reason) VALUES($1,$2,'cho','da_huy',$3,$4)", [me.ownerId, id, me.accountId, reason]);
      await this.audit.log(c, me, { action: 'yeucau.huy', entity: 'yeucau', entityId: id, before: { status: 'cho' }, after: { status: 'da_huy' }, reason });
      return out(u);
    });
  }

  reply(me: Principal, id: number, b: { body: string; assignee_name?: string }) {
    return this.db.tx(async (c) => {
      if (!(await c.one('SELECT 1 x FROM yeucau WHERE id=$1 AND owner_id=$2 FOR SHARE', [id, me.ownerId]))) throw new NotFound();
      const r = (await c.query('INSERT INTO phanhoi_yeucau(owner_id,request_id,body,assignee_name,responded_by) VALUES($1,$2,$3,$4,$5) RETURNING *', [me.ownerId, id, b.body, b.assignee_name ?? null, me.accountId]))[0];
      await this.audit.log(c, me, { action: 'yeucau.phan_hoi', entity: 'yeucau', entityId: id, after: { response_id: r.id } });
      return r;
    });
  }
}
