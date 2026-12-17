import { Injectable } from '@nestjs/common';
import { Audit } from '../../platform/audit';
import { Principal } from '../../platform/auth';
import { Clock } from '../../platform/clock';
import { ContractAccess } from '../../platform/access';
import { Db, Tx, nextId } from '../../platform/db';
import { Conflict, NotFound, Unprocessable } from '../../platform/errors';
import { parsePage } from '../../platform/paging';
import { guard, patchRow } from '../_shared/sql';

const OVERLAP = 'Phòng đã có hợp đồng trong khoảng thời gian này.';
const stCase = (t: string) => `CASE WHEN h.cancelled_at IS NOT NULL THEN 'CANCELLED' WHEN h.ended_at IS NOT NULL THEN 'ENDED' WHEN h.start_date > ${t}::date THEN 'UPCOMING' WHEN h.end_date < ${t}::date THEN 'EXPIRED' WHEN h.end_date - ${t}::date <= 30 THEN 'EXPIRING' ELSE 'ACTIVE' END`;

@Injectable()
export class ContractsService {
  constructor(private db: Db, private audit: Audit, private clock: Clock, private access: ContractAccess) {}

  async list(me: Principal, q: any) {
    const { page, size, offset } = parsePage(q);
    const p: any[] = [me.ownerId, this.clock.today()];
    let w = 'h.owner_id=$1';
    if (q.room_id) { p.push(Number(q.room_id)); w += ` AND h.room_id=$${p.length}`; }
    if (q.branch_id) { p.push(Number(q.branch_id)); w += ` AND r.branch_id=$${p.length}`; }
    if (q.q) { p.push(`%${q.q}%`); w += ` AND (h.code ILIKE $${p.length} OR r.code ILIKE $${p.length} OR rep.full_name ILIKE $${p.length})`; }
    if (q.status) { p.push(q.status); w += ` AND ${stCase('$2')}=$${p.length}`; }
    const from = `FROM hopdong h JOIN phong r ON r.id=h.room_id AND r.owner_id=h.owner_id JOIN daytro d ON d.id=r.branch_id AND d.owner_id=r.owner_id
      LEFT JOIN LATERAL (SELECT n.full_name FROM thanhvien_hopdong m JOIN nguoithue n ON n.id=m.tenant_id AND n.owner_id=m.owner_id WHERE m.contract_id=h.id AND m.is_representative ORDER BY (m.left_on IS NULL OR m.left_on>$2::date) DESC, m.joined_on DESC LIMIT 1) rep ON true
      LEFT JOIN LATERAL (SELECT monthly_rent, deposit_agreed FROM dieukhoan_hopdong t WHERE t.contract_id=h.id ORDER BY version_no DESC LIMIT 1) tm ON true WHERE ${w}`;
    const total = Number((await this.db.query(`SELECT count(*)::int n ${from}`, p))[0].n);
    const items = await this.db.query(`SELECT h.*, ${stCase('$2')} status, r.code room_code, d.name branch_name, rep.full_name representative_name, tm.monthly_rent, tm.deposit_agreed ${from} ORDER BY h.id DESC LIMIT ${size} OFFSET ${offset}`, p);
    return { items, total, page, size };
  }

  async mine(me: Principal) {
    const ids = await this.access.contractIds(me);
    if (!ids.length) return [];
    return this.db.query(`SELECT h.id,h.code,h.room_id,h.start_date,h.end_date,h.actual_end_date, ${stCase('$2')} status, r.code room_code, d.name branch_name,
      (SELECT t.monthly_rent FROM dieukhoan_hopdong t WHERE t.contract_id=h.id ORDER BY t.version_no DESC LIMIT 1) monthly_rent
      FROM hopdong h JOIN phong r ON r.id=h.room_id AND r.owner_id=h.owner_id JOIN daytro d ON d.id=r.branch_id AND d.owner_id=r.owner_id WHERE h.id=ANY($1) AND h.owner_id=$3 ORDER BY h.start_date DESC`, [ids, this.clock.today(), me.ownerId]);
  }

  async detail(me: Principal, id: number, tenantView: boolean) {
    if (tenantView) await this.access.assert(me, id);
    const today = this.clock.today();
    const h = (await this.db.query(`SELECT h.*, ${stCase('$3')} status, r.code room_code, d.name branch_name FROM hopdong h JOIN phong r ON r.id=h.room_id AND r.owner_id=h.owner_id JOIN daytro d ON d.id=r.branch_id AND d.owner_id=r.owner_id WHERE h.id=$1 AND h.owner_id=$2`, [id, me.ownerId, today]))[0];
    if (!h) throw new NotFound();
    const terms = await this.db.query(`SELECT * FROM dieukhoan_hopdong WHERE contract_id=$1 AND owner_id=$2 ORDER BY version_no`, [id, me.ownerId]);
    const svc = await this.db.query(`SELECT * FROM dieukhoan_dichvu WHERE owner_id=$1 AND terms_id=ANY($2)`, [me.ownerId, terms.map((t) => t.id)]);
    terms.forEach((t) => (t.services = svc.filter((s) => s.terms_id === t.id)));
    const members = await this.db.query(`SELECT m.*, n.full_name, n.phone, n.id_type, n.id_number, n.email, n.relative_contact FROM thanhvien_hopdong m JOIN nguoithue n ON n.id=m.tenant_id AND n.owner_id=m.owner_id WHERE m.contract_id=$1 AND m.owner_id=$2 ORDER BY m.joined_on, m.id`, [id, me.ownerId]);
    const cur = terms[terms.length - 1];
    const out: any = { ...h, terms, members, services: cur?.services ?? [], monthly_rent: cur?.monthly_rent, deposit_agreed: cur?.deposit_agreed, payment_due_days: cur?.payment_due_days };
    if (tenantView) {
      // người thuê: chỉ thấy CCCD/liên hệ của chính mình
      out.members = members.map((m) => m.tenant_id === me.tenantId ? m : { id: m.id, contract_id: m.contract_id, tenant_id: m.tenant_id, full_name: m.full_name, relation: m.relation, is_representative: m.is_representative, joined_on: m.joined_on, left_on: m.left_on });
      delete out.note; delete out.created_by; delete out.cancelled_by; delete out.ended_by;
    } else {
      out.history = await this.db.query(`SELECT * FROM lichsu_hopdong WHERE contract_id=$1 AND owner_id=$2 ORDER BY occurred_at, id`, [id, me.ownerId]);
    }
    return out;
  }

  private async lockRoom(c: Tx, roomId: number, ownerId: number) {
    const r = await c.one(`SELECT id,capacity,archived_at,under_maintenance FROM phong WHERE id=$1 AND owner_id=$2 FOR UPDATE`, [roomId, ownerId]);
    if (!r) throw new NotFound();
    return r;
  }
  private async overlap(c: Tx, roomId: number, ownerId: number, from: string, to: string, exceptId = 0) {
    if (await c.one(`SELECT 1 x FROM hopdong WHERE room_id=$1 AND owner_id=$2 AND cancelled_at IS NULL AND id<>$5 AND stay_range && daterange($3::date,$4::date+1)`, [roomId, ownerId, from, to, exceptId]))
      throw new Conflict('CONTRACT_OVERLAP', OVERLAP);
  }
  private async lockContract(c: Tx, id: number, ownerId: number) {
    const h = await c.one(`SELECT * FROM hopdong WHERE id=$1 AND owner_id=$2 FOR UPDATE`, [id, ownerId]);
    if (!h) throw new NotFound();
    return h;
  }
  private hist(c: Tx, me: Principal, ownerId: number, cid: number, type: string, x: any = {}) {
    return c.query(`INSERT INTO lichsu_hopdong(owner_id,contract_id,event_type,actor_account_id,terms_version_no,previous_end_date,new_end_date,details,reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [ownerId, cid, type, me.accountId, x.terms_version_no ?? null, x.previous_end_date ?? null, x.new_end_date ?? null, x.details ? JSON.stringify(x.details) : null, x.reason ?? null]);
  }
  private async snapshotServices(c: Tx, ownerId: number, termsId: number, svcs: { service_id: number; unit_price: number }[]) {
    for (const s of svcs) {
      const d = await c.one(`SELECT * FROM dichvu WHERE id=$1 AND owner_id=$2 AND archived_at IS NULL`, [s.service_id, ownerId]);
      if (!d) throw new Unprocessable('SERVICE_INVALID', 'Dịch vụ không tồn tại hoặc đã ngừng dùng.', 'services');
      await c.query(`INSERT INTO dieukhoan_dichvu(owner_id,terms_id,service_id,service_name,service_type,billing_method,unit,unit_price) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
        [ownerId, termsId, d.id, d.name, d.service_type, d.billing_method, d.unit, s.unit_price]);
    }
  }

  create(me: Principal, b: any) {
    if (b.end_date < b.start_date) throw new Unprocessable('BAD_DATES', 'Ngày hết hạn không được trước ngày bắt đầu.', 'end_date');
    const reps = b.members.filter((m: any) => m.is_representative).length;
    if (reps !== 1) throw new Unprocessable('REP_COUNT', 'Phải có đúng một người đại diện.', 'members');
    if (new Set(b.members.map((m: any) => m.tenant_id)).size !== b.members.length) throw new Unprocessable('MEMBER_DUP', 'Một người không được xuất hiện hai lần trong hợp đồng.', 'members');
    return guard(() => this.db.tx(async (c) => {
      const room = await this.lockRoom(c, b.room_id, me.ownerId); // khóa gốc tập hợp (lớp chính)
      if (room.archived_at || room.under_maintenance) throw new Unprocessable('ROOM_UNAVAILABLE', 'Phòng đã lưu trữ hoặc đang bảo trì, không thể lập hợp đồng.', 'room_id');
      await this.overlap(c, b.room_id, me.ownerId, b.start_date, b.end_date);
      if (b.members.length > room.capacity) throw new Unprocessable('CAPACITY', `Số người vượt sức chứa của phòng (${room.capacity}).`, 'members');
      const ids = b.members.map((m: any) => m.tenant_id);
      const okT = await c.one(`SELECT count(*)::int n FROM nguoithue WHERE owner_id=$1 AND id=ANY($2) AND archived_at IS NULL`, [me.ownerId, ids]);
      if (okT!.n !== ids.length) throw new Unprocessable('TENANT_INVALID', 'Có người thuê không tồn tại hoặc đã lưu trữ.', 'members');
      const hid = await nextId(c, 'hopdong'), code = b.code ?? `HD-${b.start_date.slice(0, 4)}-${String(hid).padStart(3, '0')}`;
      const h = await c.one(`INSERT INTO hopdong(id,owner_id,code,room_id,start_date,end_date,period_anchor_day,note,created_by) OVERRIDING SYSTEM VALUE VALUES($9,$1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [me.ownerId, code, b.room_id, b.start_date, b.end_date, b.period_anchor_day, b.note ?? null, me.accountId, hid]);
      const t = await c.one(`INSERT INTO dieukhoan_hopdong(owner_id,contract_id,version_no,effective_from,monthly_rent,deposit_agreed,payment_due_days,created_by) VALUES($1,$2,1,$3,$4,$5,$6,$7) RETURNING id`,
        [me.ownerId, h.id, b.start_date, b.monthly_rent, b.deposit_agreed, b.payment_due_days ?? (await c.one(`SELECT default_payment_due_days d FROM cauhinh_chutro WHERE owner_id=$1`, [me.ownerId]))?.d ?? 5, me.accountId]);
      await this.snapshotServices(c, me.ownerId, t!.id, b.services ?? []);
      for (const m of b.members) await c.query(`INSERT INTO thanhvien_hopdong(owner_id,contract_id,tenant_id,relation,is_representative,joined_on) VALUES($1,$2,$3,$4,$5,$6)`, [me.ownerId, h.id, m.tenant_id, m.relation ?? null, m.is_representative, m.joined_on ?? b.start_date]);
      await this.hist(c, me, me.ownerId, h.id, 'lap', { terms_version_no: 1 });
      await this.audit.log(c, me, { action: 'contract.create', entity: 'hopdong', entityId: h.id, after: { ...h, members: b.members } });
      return h;
    }), OVERLAP + ' (hoặc mã hợp đồng đã tồn tại)');
  }

  patch(me: Principal, id: number, b: any) {
    return this.db.tx(async (c) => {
      const before = await this.lockContract(c, id, me.ownerId);
      if (before.cancelled_at || before.ended_at) throw new Conflict('CONTRACT_CLOSED', 'Hợp đồng đã hủy hoặc đã kết thúc, không thể sửa.');
      const r = await patchRow(c, 'hopdong', id, me.ownerId, b.version, { note: b.note });
      await this.hist(c, me, me.ownerId, id, 'sua_thong_tin', { details: { note: b.note } });
      await this.audit.log(c, me, { action: 'contract.update', entity: 'hopdong', entityId: id, before, after: r });
      return r;
    });
  }

  renew(me: Principal, id: number, b: any) {
    return guard(() => this.db.tx(async (c) => {
      const h0 = await c.one(`SELECT room_id FROM hopdong WHERE id=$1 AND owner_id=$2`, [id, me.ownerId]);
      if (!h0) throw new NotFound();
      await this.lockRoom(c, h0.room_id, me.ownerId); // thứ tự khóa: Phòng → Hợp đồng
      const h = await this.lockContract(c, id, me.ownerId);
      if (h.version !== b.version) throw new Conflict('VERSION_CONFLICT', 'Hợp đồng đã được thay đổi, vui lòng tải lại.');
      if (h.cancelled_at || h.ended_at) throw new Conflict('CONTRACT_CLOSED', 'Hợp đồng đã hủy hoặc đã kết thúc, không thể gia hạn.');
      const prevEnd = (await c.one(`SELECT to_char(end_date,'YYYY-MM-DD') d FROM hopdong WHERE id=$1`, [id]))!.d;
      if (b.new_end_date <= prevEnd) throw new Unprocessable('BAD_DATES', 'Ngày hết hạn mới phải sau ngày hết hạn cũ.', 'new_end_date');
      await this.overlap(c, h.room_id, me.ownerId, (await c.one(`SELECT to_char(start_date,'YYYY-MM-DD') d FROM hopdong WHERE id=$1`, [id]))!.d, b.new_end_date, id);
      const r = await c.one(`UPDATE hopdong SET end_date=$3, version=version+1, updated_at=now() WHERE id=$1 AND owner_id=$2 RETURNING *`, [id, me.ownerId, b.new_end_date]);
      await this.hist(c, me, me.ownerId, id, 'gia_han', { previous_end_date: prevEnd, new_end_date: b.new_end_date, reason: b.reason });
      const cur = await c.one(`SELECT * FROM dieukhoan_hopdong WHERE contract_id=$1 ORDER BY version_no DESC LIMIT 1`, [id]);
      if (b.monthly_rent != null && Number(b.monthly_rent) !== Number(cur!.monthly_rent)) {
        const eff = (await c.one(`SELECT to_char(GREATEST($1::date, $2::date + 1),'YYYY-MM-DD') d`, [this.clock.today(), cur!.effective_from]))!.d;
        const t = await c.one(`INSERT INTO dieukhoan_hopdong(owner_id,contract_id,version_no,effective_from,monthly_rent,deposit_agreed,payment_due_days,change_reason,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id,version_no`,
          [me.ownerId, id, cur!.version_no + 1, eff, b.monthly_rent, cur!.deposit_agreed, cur!.payment_due_days, b.reason, me.accountId]);
        await c.query(`INSERT INTO dieukhoan_dichvu(owner_id,terms_id,service_id,service_name,service_type,billing_method,unit,unit_price) SELECT owner_id,$2,service_id,service_name,service_type,billing_method,unit,unit_price FROM dieukhoan_dichvu WHERE terms_id=$1`, [cur!.id, t!.id]);
        await this.hist(c, me, me.ownerId, id, 'doi_dieu_khoan', { terms_version_no: t!.version_no, reason: b.reason, details: { monthly_rent: { from: Number(cur!.monthly_rent), to: b.monthly_rent }, effective_from: eff } });
      }
      await this.audit.log(c, me, { action: 'contract.renew', entity: 'hopdong', entityId: id, before: h, after: r, reason: b.reason });
      return r;
    }), OVERLAP);
  }

  cancel(me: Principal, id: number, b: any) {
    return guard(() => this.db.tx(async (c) => {
      const h0 = await c.one(`SELECT room_id FROM hopdong WHERE id=$1 AND owner_id=$2`, [id, me.ownerId]);
      if (!h0) throw new NotFound();
      await this.lockRoom(c, h0.room_id, me.ownerId);
      const h = await this.lockContract(c, id, me.ownerId);
      if (h.version !== b.version) throw new Conflict('VERSION_CONFLICT', 'Hợp đồng đã được thay đổi, vui lòng tải lại.');
      if (h.cancelled_at) throw new Conflict('ALREADY_CANCELLED', 'Hợp đồng đã được hủy trước đó.');
      if (h.ended_at) throw new Conflict('CONTRACT_ENDED', 'Hợp đồng đã trả phòng, không thể hủy.');
      const r = await c.one(`UPDATE hopdong SET cancelled_at=now(), cancelled_by=$3, cancel_reason=$4, version=version+1, updated_at=now() WHERE id=$1 AND owner_id=$2 RETURNING *`, [id, me.ownerId, me.accountId, b.reason.trim()]);
      await this.hist(c, me, me.ownerId, id, 'huy', { reason: b.reason.trim() });
      await this.audit.log(c, me, { action: 'contract.cancel', entity: 'hopdong', entityId: id, before: h, after: r, reason: b.reason });
      return r;
    }), 'Không thể hủy hợp đồng.');
  }

  addMember(me: Principal, id: number, b: any) {
    return guard(() => this.db.tx(async (c) => {
      const h0 = await c.one(`SELECT room_id FROM hopdong WHERE id=$1 AND owner_id=$2`, [id, me.ownerId]);
      if (!h0) throw new NotFound();
      const room = await this.lockRoom(c, h0.room_id, me.ownerId);
      const h = await this.lockContract(c, id, me.ownerId);
      if (h.cancelled_at || h.ended_at) throw new Conflict('CONTRACT_CLOSED', 'Hợp đồng đã hủy hoặc đã kết thúc.');
      if (b.is_representative) throw new Unprocessable('REP_CHANGE', 'Thành viên thêm vào không được là người đại diện; hợp đồng luôn có đúng một đại diện.', 'is_representative');
      if (!(await c.one(`SELECT 1 x FROM nguoithue WHERE id=$1 AND owner_id=$2 AND archived_at IS NULL`, [b.tenant_id, me.ownerId]))) throw new NotFound();
      const joined = b.joined_on ?? this.clock.today();
      const n = await c.one(`SELECT count(*)::int n FROM thanhvien_hopdong WHERE contract_id=$1 AND (left_on IS NULL OR left_on>$2::date)`, [id, joined]);
      if (n!.n + 1 > room.capacity) throw new Unprocessable('CAPACITY', `Số người vượt sức chứa của phòng (${room.capacity}).`, 'tenant_id');
      const m = await c.one(`INSERT INTO thanhvien_hopdong(owner_id,contract_id,tenant_id,relation,is_representative,joined_on) VALUES($1,$2,$3,$4,false,$5) RETURNING *`, [me.ownerId, id, b.tenant_id, b.relation ?? null, joined]);
      await this.hist(c, me, me.ownerId, id, 'doi_thanh_vien', { details: { added: b.tenant_id, joined_on: joined } });
      await this.audit.log(c, me, { action: 'contract.member.add', entity: 'thanhvien_hopdong', entityId: m.id, after: m });
      return m;
    }), 'Người này đã ở trong hợp đồng trong khoảng thời gian trùng.');
  }

  leave(me: Principal, id: number, mid: number, b: any) {
    return guard(() => this.db.tx(async (c) => {
      const h0 = await c.one(`SELECT room_id FROM hopdong WHERE id=$1 AND owner_id=$2`, [id, me.ownerId]);
      if (!h0) throw new NotFound();
      await this.lockRoom(c, h0.room_id, me.ownerId);
      const h = await this.lockContract(c, id, me.ownerId);
      if (h.cancelled_at || h.ended_at) throw new Conflict('CONTRACT_CLOSED', 'Hợp đồng đã hủy hoặc đã kết thúc.');
      const m = await c.one(`SELECT * FROM thanhvien_hopdong WHERE id=$1 AND contract_id=$2 AND owner_id=$3 FOR UPDATE`, [mid, id, me.ownerId]);
      if (!m) throw new NotFound();
      if (m.left_on) throw new Conflict('ALREADY_LEFT', 'Thành viên đã rời đi.');
      if (m.is_representative) throw new Unprocessable('REP_LEAVE', 'Người đại diện không thể rời đi khi hợp đồng còn hiệu lực.', 'left_on');
      if ((await c.one(`SELECT $1::date <= joined_on AS bad FROM thanhvien_hopdong WHERE id=$2`, [b.left_on, mid]))!.bad) throw new Unprocessable('BAD_DATES', 'Ngày rời đi phải sau ngày vào ở.', 'left_on');
      const r = await c.one(`UPDATE thanhvien_hopdong SET left_on=$2, version=version+1, updated_at=now() WHERE id=$1 RETURNING *`, [mid, b.left_on]);
      await this.hist(c, me, me.ownerId, id, 'doi_thanh_vien', { details: { left: m.tenant_id, left_on: b.left_on } });
      await this.audit.log(c, me, { action: 'contract.member.leave', entity: 'thanhvien_hopdong', entityId: mid, before: m, after: r });
      return r;
    }), 'Không thể ghi nhận thành viên rời đi.');
  }
}
