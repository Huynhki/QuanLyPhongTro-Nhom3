import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { Db } from '../../platform/db';
import { Principal } from '../../platform/auth';
import { Audit } from '../../platform/audit';
import { Clock } from '../../platform/clock';
import { BadRequest, Conflict, NotFound, Unprocessable } from '../../platform/errors';
import { parsePage } from '../../platform/paging';
import { guard, maskId, patchRow } from '../_shared/sql';
import { CreateTenantDto, UpdateTenantDto } from './dto';

const LINK = { da_moi: 'INVITED', cho_xac_nhan: 'PENDING', da_xac_nhan: 'CONFIRMED', thu_hoi: 'REVOKED' } as Record<string, string>;
const SEL = `SELECT n.*, l.id AS link_id, l.status AS link_raw, l.invite_expires_at,
  (SELECT count(*)::int FROM thanhvien_hopdong t JOIN hopdong h ON h.id=t.contract_id AND h.owner_id=t.owner_id
    WHERE t.tenant_id=n.id AND t.owner_id=n.owner_id AND t.left_on IS NULL AND h.cancelled_at IS NULL AND h.ended_at IS NULL) AS active_contracts
  FROM nguoithue n LEFT JOIN LATERAL (SELECT * FROM lienket_taikhoan x WHERE x.tenant_id=n.id AND x.owner_id=n.owner_id ORDER BY x.id DESC LIMIT 1) l ON true`;
const shape = (r: any, mask: boolean) => {
  const { link_raw, ...o } = r;
  return { ...o, id_number: mask ? maskId(r.id_number) : r.id_number, link_status: link_raw ? LINK[link_raw] : null };
};

@Injectable()
export class TenantsService {
  constructor(private db: Db, private audit: Audit, private clock: Clock) {}

  async list(me: Principal, q: any) {
    const { page, size, offset } = parsePage(q);
    const where = `n.owner_id=$1 AND n.archived_at IS ${q.archived === 'true' ? 'NOT NULL' : 'NULL'} AND (n.full_name ILIKE $2 OR n.phone ILIKE $2 OR n.id_number ILIKE $2)`;
    const args = [me.ownerId, `%${q.q ?? ''}%`];
    const rows = await this.db.query(`${SEL} WHERE ${where} ORDER BY n.full_name, n.id LIMIT ${size} OFFSET ${offset}`, args);
    const [t] = await this.db.query(`SELECT count(*)::int n FROM nguoithue n WHERE ${where}`, args);
    return { items: rows.map((r: any) => shape(r, true)), total: t.n, page, size };
  }

  private async load(me: Principal, id: number, mask = false) {
    const [r] = await this.db.query(`${SEL} WHERE n.id=$1 AND n.owner_id=$2`, [id, me.ownerId]);
    if (!r) throw new NotFound();
    return shape(r, mask);
  }
  get(me: Principal, id: number) { return this.load(me, id); }

  private check(d: Partial<CreateTenantDto>, idType?: string | null, idNumber?: string | null) {
    if (!!idType !== !!idNumber) throw new Unprocessable('ID_PAIR', 'Loại giấy tờ và số giấy tờ phải cùng có hoặc cùng bỏ trống.', 'id_number');
    if (idType === 'cccd' && !/^\d{12}$/.test(idNumber!)) throw new Unprocessable('CCCD_FORMAT', 'CCCD phải đủ 12 chữ số.', 'id_number');
  }

  async create(me: Principal, d: CreateTenantDto) {
    this.check(d, d.id_type, d.id_number);
    const id = await guard(() => this.db.tx(async (c) => {
      const [r] = await c.query(
        `INSERT INTO nguoithue(owner_id,full_name,date_of_birth,hometown,id_type,id_number,phone,email,relative_contact,note) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
        [me.ownerId, d.full_name, d.date_of_birth ?? null, d.hometown ?? null, d.id_type ?? null, d.id_number ?? null, d.phone ?? null, d.email ?? null, d.relative_contact ?? null, d.note ?? null]);
      await this.audit.log(c, me, { action: 'nguoithue.tao', entity: 'nguoithue', entityId: r.id, after: { ...r, id_number: maskId(r.id_number) } });
      return r.id as number;
    }), 'Giấy tờ định danh này đã có hồ sơ người thuê khác');
    return this.load(me, id);
  }

  async update(me: Principal, id: number, d: UpdateTenantDto) {
    await guard(() => this.db.tx(async (c) => {
      const [b] = await c.query(`SELECT * FROM nguoithue WHERE id=$1 AND owner_id=$2`, [id, me.ownerId]);
      if (!b) throw new NotFound();
      const { version, ...f } = d;
      this.check(f, f.id_type !== undefined ? f.id_type : b.id_type, f.id_number !== undefined ? f.id_number : b.id_number);
      const a = await patchRow(c, 'nguoithue', id, me.ownerId, version, f);
      const m = (x: any) => ({ ...x, id_number: maskId(x.id_number) });
      await this.audit.log(c, me, { action: 'nguoithue.sua', entity: 'nguoithue', entityId: id, before: m(b), after: m(a) });
    }), 'Giấy tờ định danh này đã có hồ sơ người thuê khác');
    return this.load(me, id);
  }

  async archive(me: Principal, id: number, reason?: string) {
    await this.db.tx(async (c) => {
      const [b] = await c.query(`SELECT * FROM nguoithue WHERE id=$1 AND owner_id=$2 FOR UPDATE`, [id, me.ownerId]);
      if (!b) throw new NotFound();
      if (b.archived_at) return;
      const [n] = await c.query(
        `SELECT count(*)::int n FROM thanhvien_hopdong t JOIN hopdong h ON h.id=t.contract_id AND h.owner_id=t.owner_id
         WHERE t.tenant_id=$1 AND t.owner_id=$2 AND (t.left_on IS NULL OR t.left_on>$3::date) AND h.cancelled_at IS NULL AND h.ended_at IS NULL`, [id, me.ownerId, this.clock.today()]);
      if (n.n > 0) throw new Conflict('TENANT_IN_CONTRACT', 'Người thuê còn nằm trong hợp đồng đang hoạt động, không thể lưu trữ.');
      const [a] = await c.query(`UPDATE nguoithue SET archived_at=now(),version=version+1,updated_at=now() WHERE id=$1 AND owner_id=$2 RETURNING *`, [id, me.ownerId]);
      await this.audit.log(c, me, { action: 'nguoithue.luu_tru', entity: 'nguoithue', entityId: id, before: { archived_at: null }, after: { archived_at: a.archived_at }, reason });
    });
    return this.load(me, id);
  }

  async invite(me: Principal, id: number) {
    return this.db.tx(async (c) => {
      const [t] = await c.query(`SELECT archived_at FROM nguoithue WHERE id=$1 AND owner_id=$2 FOR UPDATE`, [id, me.ownerId]);
      if (!t) throw new NotFound();
      if (t.archived_at) throw new Conflict('TENANT_ARCHIVED', 'Hồ sơ đã lưu trữ, không thể mời.');
      const [act] = await c.query(`SELECT id,status FROM lienket_taikhoan WHERE tenant_id=$1 AND owner_id=$2 AND status<>'thu_hoi'`, [id, me.ownerId]);
      if (act && act.status !== 'da_moi') throw new Conflict('LINK_ACTIVE', 'Hồ sơ này đã có liên kết đang chờ xác nhận hoặc đã xác nhận. Hãy thu hồi trước khi mời lại.');
      if (act) await c.query(`UPDATE lienket_taikhoan SET status='thu_hoi',revoked_at=now(),revoked_reason='Cấp lại mã mời',version=version+1,updated_at=now() WHERE id=$1`, [act.id]);
      const code = randomBytes(5).toString('hex').toUpperCase();
      const [l] = await c.query(
        `INSERT INTO lienket_taikhoan(owner_id,tenant_id,status,invite_code_hash,invite_expires_at) VALUES($1,$2,'da_moi',$3,now()+interval '7 days') RETURNING id,invite_expires_at`,
        [me.ownerId, id, createHash('sha256').update(code).digest()]);
      await this.audit.log(c, me, { action: 'lienket.moi', entity: 'lienket_taikhoan', entityId: l.id, after: { tenant_id: id, invite_expires_at: l.invite_expires_at } });
      return { invite_code: code, expires_at: l.invite_expires_at };
    });
  }

  async confirmLink(me: Principal, id: number) {
    await this.db.tx(async (c) => {
      await this.load(me, id);
      const [l] = await c.query(
        `UPDATE lienket_taikhoan SET status='da_xac_nhan',confirmed_at=now(),confirmed_by=$3,version=version+1,updated_at=now() WHERE tenant_id=$1 AND owner_id=$2 AND status='cho_xac_nhan' RETURNING id`, [id, me.ownerId, me.accountId]);
      if (!l) throw new Conflict('LINK_STATE', 'Không có liên kết nào đang chờ xác nhận cho hồ sơ này.');
      await this.audit.log(c, me, { action: 'lienket.xac_nhan', entity: 'lienket_taikhoan', entityId: l.id, after: { status: 'da_xac_nhan' } });
    });
    return this.load(me, id);
  }

  async revokeLink(me: Principal, id: number, reason?: string) {
    if (!reason || reason.trim().length < 3) throw new BadRequest('Phải nhập lý do thu hồi (tối thiểu 3 ký tự).', [{ field: 'reason', message: 'Lý do là bắt buộc' }]);
    await this.db.tx(async (c) => {
      await this.load(me, id);
      const [l] = await c.query(
        `UPDATE lienket_taikhoan SET status='thu_hoi',revoked_at=now(),revoked_reason=$3,version=version+1,updated_at=now() WHERE tenant_id=$1 AND owner_id=$2 AND status<>'thu_hoi' RETURNING id`, [id, me.ownerId, reason.trim()]);
      if (!l) throw new Conflict('LINK_STATE', 'Hồ sơ này không có liên kết nào để thu hồi.');
      await this.audit.log(c, me, { action: 'lienket.thu_hoi', entity: 'lienket_taikhoan', entityId: l.id, after: { status: 'thu_hoi' }, reason });
    });
    return this.load(me, id);
  }
}
