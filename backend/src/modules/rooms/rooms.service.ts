import { Injectable } from '@nestjs/common';
import { Db } from '../../platform/db';
import { Principal } from '../../platform/auth';
import { Audit } from '../../platform/audit';
import { Clock } from '../../platform/clock';
import { FileStore } from '../../platform/files';
import { ContractAccess } from '../../platform/access';
import { Conflict, NotFound, Unprocessable } from '../../platform/errors';
import { parsePage } from '../../platform/paging';
import { guard, patchRow } from '../_shared/sql';
import { CreateRoomDto, UpdateRoomDto } from './dto';

// shortcut: RESERVED = có hợp đồng sắp bắt đầu (chưa đọc bảng đặt cọc); nâng cấp khi dùng v_phong_trang_thai.
const STATUS = `CASE WHEN p.archived_at IS NOT NULL THEN 'ARCHIVED' WHEN p.under_maintenance THEN 'MAINTENANCE'
 WHEN EXISTS(SELECT 1 FROM hopdong h WHERE h.room_id=p.id AND h.owner_id=p.owner_id AND h.cancelled_at IS NULL AND h.ended_at IS NULL AND h.start_date<=$1::date AND coalesce(h.actual_end_date-1,h.end_date)>=$1::date) THEN 'OCCUPIED'
 WHEN EXISTS(SELECT 1 FROM hopdong h WHERE h.room_id=p.id AND h.owner_id=p.owner_id AND h.cancelled_at IS NULL AND h.ended_at IS NULL AND h.start_date>$1::date) THEN 'RESERVED'
 ELSE 'VACANT' END`;
const COUNT = `(SELECT count(*)::int FROM hopdong h JOIN thanhvien_hopdong t ON t.contract_id=h.id AND t.owner_id=h.owner_id
 WHERE h.room_id=p.id AND h.owner_id=p.owner_id AND h.cancelled_at IS NULL AND h.ended_at IS NULL AND h.start_date<=$1::date AND coalesce(h.actual_end_date-1,h.end_date)>=$1::date
 AND t.joined_on<=$1::date AND (t.left_on IS NULL OR t.left_on>$1::date))`;
const SEL = `SELECT p.*, d.name AS branch_name, d.code AS branch_code, ${STATUS} AS status, ${COUNT} AS tenant_count
 FROM phong p JOIN daytro d ON d.id=p.branch_id AND d.owner_id=p.owner_id`;

@Injectable()
export class RoomsService {
  constructor(private db: Db, private audit: Audit, private clock: Clock, private files: FileStore, private access: ContractAccess) {}

  async list(me: Principal, q: any) {
    const { page, size, offset } = parsePage(q);
    const base = `${SEL} WHERE p.owner_id=$2 AND p.archived_at IS ${q.archived === 'true' ? 'NOT NULL' : 'NULL'} AND ($3::bigint IS NULL OR p.branch_id=$3) AND (p.code ILIKE $4 OR d.name ILIKE $4)`;
    const args = [this.clock.today(), me.ownerId, q.branch_id ? Number(q.branch_id) : null, `%${q.q ?? ''}%`];
    const wrap = `SELECT * FROM (${base}) r WHERE ($5::text IS NULL OR r.status=$5)`;
    const st = q.status || null;
    const items = await this.db.query(`${wrap} ORDER BY branch_name, code, id LIMIT ${size} OFFSET ${offset}`, [...args, st]);
    const [t] = await this.db.query(`SELECT count(*)::int n FROM (${wrap}) z`, [...args, st]);
    return { items, total: t.n, page, size };
  }

  async get(me: Principal, id: number) {
    const [r] = await this.db.query(`${SEL} WHERE p.id=$2 AND p.owner_id=$3`, [this.clock.today(), id, me.ownerId]);
    if (!r) throw new NotFound();
    return r;
  }

  async create(me: Principal, d: CreateRoomDto) {
    const [b] = await this.db.query(`SELECT archived_at FROM daytro WHERE id=$1 AND owner_id=$2`, [d.branch_id, me.ownerId]);
    if (!b) throw new NotFound();
    if (b.archived_at) throw new Unprocessable('BRANCH_ARCHIVED', 'Dãy trọ đã lưu trữ, không thể thêm phòng.', 'branch_id');
    const id = await guard(() => this.db.tx(async (c) => {
      const [r] = await c.query(
        `INSERT INTO phong(owner_id,branch_id,code,floor_no,room_type,area_m2,list_price,capacity,description) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [me.ownerId, d.branch_id, d.code, d.floor_no ?? null, d.room_type ?? null, d.area_m2, d.list_price ?? 0, d.capacity, d.description ?? null]);
      await this.audit.log(c, me, { action: 'phong.tao', entity: 'phong', entityId: r.id, after: r });
      return r.id as number;
    }), 'Mã phòng đã tồn tại trong dãy này');
    return this.get(me, id);
  }

  async update(me: Principal, id: number, d: UpdateRoomDto) {
    await guard(() => this.db.tx(async (c) => {
      const [before] = await c.query(`SELECT * FROM phong WHERE id=$1 AND owner_id=$2`, [id, me.ownerId]);
      if (!before) throw new NotFound();
      const { version, ...f } = d;
      const after = await patchRow(c, 'phong', id, me.ownerId, version, f);
      await this.audit.log(c, me, { action: 'phong.sua', entity: 'phong', entityId: id, before, after });
    }), 'Mã phòng đã tồn tại trong dãy này');
    return this.get(me, id);
  }

  async archive(me: Principal, id: number, reason?: string) {
    await guard(() => this.db.tx(async (c) => {
      const [b] = await c.query(`SELECT * FROM phong WHERE id=$1 AND owner_id=$2 FOR UPDATE`, [id, me.ownerId]);
      if (!b) throw new NotFound();
      if (b.archived_at) return;
      const [n] = await c.query(`SELECT count(*)::int n FROM hopdong WHERE room_id=$1 AND owner_id=$2 AND cancelled_at IS NULL AND ended_at IS NULL AND coalesce(actual_end_date-1,end_date)>=$3::date`, [id, me.ownerId, this.clock.today()]);
      if (n.n > 0) throw new Conflict('ROOM_HAS_CONTRACT', 'Không thể lưu trữ phòng còn hợp đồng hiệu lực hoặc sắp bắt đầu.');
      const [a] = await c.query(`UPDATE phong SET archived_at=now(),version=version+1,updated_at=now() WHERE id=$1 AND owner_id=$2 RETURNING *`, [id, me.ownerId]);
      await this.audit.log(c, me, { action: 'phong.luu_tru', entity: 'phong', entityId: id, before: b, after: a, reason });
    }), 'Không thể lưu trữ phòng');
    return this.get(me, id);
  }

  /** Người thuê: phòng của các hợp đồng đã liên kết. */
  async myRooms(me: Principal) {
    const ids = await this.access.contractIds(me);
    if (!ids.length) return [];
    return this.db.query(
      `SELECT DISTINCT ON (p.id) p.id,p.code,p.floor_no,p.room_type,p.area_m2,p.capacity,p.description,d.name AS branch_name,d.address AS branch_address,h.id AS contract_id,
        ${STATUS} AS status
       FROM hopdong h JOIN phong p ON p.id=h.room_id AND p.owner_id=h.owner_id JOIN daytro d ON d.id=p.branch_id AND d.owner_id=p.owner_id
       WHERE h.id=ANY($2::bigint[]) AND h.owner_id=$3 ORDER BY p.id,h.start_date DESC`, [this.clock.today(), ids, me.ownerId]);
  }

  // ---- ảnh phòng ----
  async photos(me: Principal, roomId: number) {
    if (me.role === 'TENANT') {
      const ids = await this.access.contractIds(me);
      const [ok] = await this.db.query(`SELECT 1 FROM hopdong WHERE id=ANY($1::bigint[]) AND room_id=$2 AND owner_id=$3`, [ids, roomId, me.ownerId]);
      if (!ok) throw new NotFound();
    } else await this.get(me, roomId);
    return this.db.query(`SELECT a.id,a.room_id,a.file_id,a.slot_no,a.caption,a.version,f.original_name,f.media_type FROM anh_phong a JOIN tep_dinhkem f ON f.id=a.file_id
      WHERE a.room_id=$1 AND a.owner_id=$2 AND a.archived_at IS NULL ORDER BY a.slot_no`, [roomId, me.ownerId]);
  }

  async addPhoto(me: Principal, roomId: number, file: Express.Multer.File | undefined, caption?: string) {
    if (!file) throw new Unprocessable('NO_FILE', 'Chưa chọn tệp ảnh.', 'file');
    await this.get(me, roomId);
    return guard(() => this.db.tx(async (c) => {
      const used = (await c.query(`SELECT slot_no FROM anh_phong WHERE room_id=$1 AND owner_id=$2 AND archived_at IS NULL`, [roomId, me.ownerId])).map((r: any) => r.slot_no);
      const slot = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find((s) => !used.includes(s));
      if (!slot) throw new Conflict('PHOTO_LIMIT', 'Mỗi phòng tối đa 10 ảnh. Hãy gỡ bớt ảnh cũ.');
      const f = await this.files.save(c, me, file, 'anh_phong');
      await c.query(`UPDATE tep_dinhkem SET access_class='nguoi_thue_lien_ket' WHERE id=$1 AND owner_id=$2`, [f.id, me.ownerId]);
      const [a] = await c.query(`INSERT INTO anh_phong(owner_id,room_id,file_id,slot_no,caption,created_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,
        [me.ownerId, roomId, f.id, slot, caption?.slice(0, 200) ?? null, me.accountId]);
      await this.audit.log(c, me, { action: 'phong.them_anh', entity: 'anh_phong', entityId: a.id, after: a });
      return a;
    }), 'Ảnh đã được dùng ở nơi khác');
  }

  removePhoto(me: Principal, id: number) {
    return this.db.tx(async (c) => {
      const [a] = await c.query(`UPDATE anh_phong SET archived_at=now(),version=version+1,updated_at=now() WHERE id=$1 AND owner_id=$2 AND archived_at IS NULL RETURNING *`, [id, me.ownerId]);
      if (!a) throw new NotFound();
      await this.audit.log(c, me, { action: 'phong.go_anh', entity: 'anh_phong', entityId: id, after: a });
      return a;
    });
  }
}
