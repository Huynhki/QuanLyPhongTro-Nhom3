import { Injectable } from '@nestjs/common';
import { Db, Tx } from '../../platform/db';
import { Principal } from '../../platform/auth';
import { Audit } from '../../platform/audit';
import { Conflict, NotFound } from '../../platform/errors';
import { parsePage } from '../../platform/paging';
import { guard, patchRow } from '../_shared/sql';
import { CreateBranchDto, UpdateBranchDto } from './dto';

@Injectable()
export class BranchesService {
  constructor(private db: Db, private audit: Audit) {}

  async list(me: Principal, q: any) {
    const { page, size, offset } = parsePage(q);
    const arch = q.archived === 'true';
    const args: any[] = [me.ownerId, `%${q.q ?? ''}%`];
    const where = `owner_id=$1 AND (code ILIKE $2 OR name ILIKE $2) AND archived_at IS ${arch ? 'NOT NULL' : 'NULL'}`;
    const items = await this.db.query(
      `SELECT d.*, (SELECT count(*)::int FROM phong p WHERE p.branch_id=d.id AND p.owner_id=d.owner_id AND p.archived_at IS NULL) AS room_count
       FROM daytro d WHERE ${where} ORDER BY is_default DESC, code LIMIT ${size} OFFSET ${offset}`, args);
    const t = await this.db.query(`SELECT count(*)::int n FROM daytro WHERE ${where}`, args);
    return { items, total: t[0].n, page, size };
  }

  async get(me: Principal, id: number) {
    const [b] = await this.db.query(`SELECT * FROM daytro WHERE id=$1 AND owner_id=$2`, [id, me.ownerId]);
    if (!b) throw new NotFound();
    b.amenities = await this.db.query(`SELECT id,name,description,version FROM tienich_day WHERE branch_id=$1 AND owner_id=$2 ORDER BY name`, [id, me.ownerId]);
    return b;
  }

  private async setAmenities(c: Tx, me: Principal, id: number, list: { name: string; description?: string }[]) {
    await c.query(`DELETE FROM tienich_day WHERE branch_id=$1 AND owner_id=$2`, [id, me.ownerId]);
    for (const a of list) await c.query(`INSERT INTO tienich_day(owner_id,branch_id,name,description) VALUES($1,$2,$3,$4)`, [me.ownerId, id, a.name, a.description ?? null]);
  }

  create(me: Principal, d: CreateBranchDto) {
    return guard(() => this.db.tx(async (c) => {
      if (d.is_default) await c.query(`UPDATE daytro SET is_default=false,version=version+1,updated_at=now() WHERE owner_id=$1 AND is_default`, [me.ownerId]);
      const [b] = await c.query(
        `INSERT INTO daytro(owner_id,code,name,address,contact_name,contact_phone,note,is_default) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [me.ownerId, d.code, d.name, d.address, d.contact_name ?? null, d.contact_phone ?? null, d.note ?? null, !!d.is_default]);
      if (d.amenities) await this.setAmenities(c, me, b.id, d.amenities);
      await this.audit.log(c, me, { action: 'daytro.tao', entity: 'daytro', entityId: b.id, after: b });
      return b;
    }), 'Mã dãy hoặc tên tiện ích đã tồn tại');
  }

  update(me: Principal, id: number, d: UpdateBranchDto) {
    return guard(() => this.db.tx(async (c) => {
      const [before] = await c.query(`SELECT * FROM daytro WHERE id=$1 AND owner_id=$2`, [id, me.ownerId]);
      if (!before) throw new NotFound();
      if (d.is_default) await c.query(`UPDATE daytro SET is_default=false,version=version+1,updated_at=now() WHERE owner_id=$1 AND is_default AND id<>$2`, [me.ownerId, id]);
      const { version, amenities, ...f } = d;
      const after = await patchRow(c, 'daytro', id, me.ownerId, version, f);
      if (amenities) await this.setAmenities(c, me, id, amenities);
      await this.audit.log(c, me, { action: 'daytro.sua', entity: 'daytro', entityId: id, before, after });
      return after;
    }), 'Mã dãy hoặc tên tiện ích đã tồn tại');
  }

  archive(me: Principal, id: number, reason?: string) {
    return this.db.tx(async (c) => {
      const [b] = await c.query(`SELECT * FROM daytro WHERE id=$1 AND owner_id=$2 FOR UPDATE`, [id, me.ownerId]);
      if (!b) throw new NotFound();
      if (b.archived_at) return b;
      const [n] = await c.query(`SELECT count(*)::int n FROM phong WHERE branch_id=$1 AND owner_id=$2 AND archived_at IS NULL`, [id, me.ownerId]);
      if (n.n > 0) throw new Conflict('BRANCH_HAS_ROOMS', 'Không thể lưu trữ dãy còn phòng. Hãy lưu trữ các phòng trước.');
      const [after] = await c.query(`UPDATE daytro SET archived_at=now(),is_default=false,version=version+1,updated_at=now() WHERE id=$1 AND owner_id=$2 RETURNING *`, [id, me.ownerId]);
      await this.audit.log(c, me, { action: 'daytro.luu_tru', entity: 'daytro', entityId: id, before: b, after, reason });
      return after;
    });
  }
}
