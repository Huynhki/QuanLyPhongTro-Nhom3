import { Injectable } from '@nestjs/common';
import { Audit } from '../../platform/audit';
import { Principal } from '../../platform/auth';
import { Db } from '../../platform/db';
import { NotFound, Unprocessable } from '../../platform/errors';
import { parsePage } from '../../platform/paging';
import { guard, patchRow } from '../_shared/sql';

@Injectable()
export class ServicesService {
  constructor(private db: Db, private audit: Audit) {}

  async list(me: Principal, q: any) {
    const { page, size, offset } = parsePage(q);
    const p: any[] = [me.ownerId];
    let w = 'owner_id=$1';
    if (q.q) { p.push(`%${q.q}%`); w += ` AND name ILIKE $${p.length}`; }
    if (q.active === 'true') w += ' AND archived_at IS NULL';
    const total = Number((await this.db.query(`SELECT count(*)::int n FROM dichvu WHERE ${w}`, p))[0].n);
    const items = await this.db.query(`SELECT * FROM dichvu WHERE ${w} ORDER BY name, id LIMIT ${size} OFFSET ${offset}`, p);
    return { items, total, page, size };
  }

  create(me: Principal, b: any) {
    const ok = (b.service_type === 'khac') ? b.billing_method !== 'theo_chi_so' : b.billing_method === 'theo_chi_so';
    if (!ok) throw new Unprocessable('BAD_BILLING', 'Điện/nước phải tính theo chỉ số; dịch vụ khác tính theo phòng hoặc theo người.', 'billing_method');
    const unitOk = b.billing_method === 'theo_chi_so' ? (b.service_type === 'dien' ? 'kWh' : 'm³') : b.billing_method === 'theo_phong' ? 'phòng/kỳ' : 'người/kỳ';
    if (b.unit !== unitOk) throw new Unprocessable('BAD_UNIT', `Đơn vị phải là ${unitOk}.`, 'unit');
    return guard(() => this.db.tx(async (c) => {
      const r = await c.one(`INSERT INTO dichvu(owner_id,name,service_type,billing_method,unit) VALUES($1,$2,$3,$4,$5) RETURNING *`, [me.ownerId, b.name.trim(), b.service_type, b.billing_method, b.unit]);
      await this.audit.log(c, me, { action: 'service.create', entity: 'dichvu', entityId: r.id, after: r });
      return r;
    }), 'Tên dịch vụ đã tồn tại.');
  }

  patch(me: Principal, id: number, b: any) {
    return guard(() => this.db.tx(async (c) => {
      const before = await c.one(`SELECT * FROM dichvu WHERE id=$1 AND owner_id=$2`, [id, me.ownerId]);
      if (!before) throw new NotFound();
      const f: any = { name: b.name?.trim(), unit: b.unit };
      if (b.archived !== undefined) f.archived_at = b.archived ? new Date() : null;
      const r = await patchRow(c, 'dichvu', id, me.ownerId, b.version, f);
      await this.audit.log(c, me, { action: 'service.update', entity: 'dichvu', entityId: id, before, after: r });
      return r;
    }), 'Tên dịch vụ đã tồn tại.');
  }

  async prices(me: Principal, id: number) {
    if (!(await this.db.query(`SELECT 1 FROM dichvu WHERE id=$1 AND owner_id=$2`, [id, me.ownerId]))[0]) throw new NotFound();
    return this.db.query(`SELECT b.*, d.name branch_name FROM banggia_dichvu b JOIN daytro d ON d.id=b.branch_id AND d.owner_id=b.owner_id WHERE b.service_id=$1 AND b.owner_id=$2 ORDER BY b.branch_id, b.effective_from DESC`, [id, me.ownerId]);
  }

  /** Đổi giá = đóng khoảng cũ rồi thêm khoảng mới (BR-10). */
  addPrice(me: Principal, id: number, b: any) {
    return guard(() => this.db.tx(async (c) => {
      if (!(await c.one(`SELECT 1 x FROM dichvu WHERE id=$1 AND owner_id=$2`, [id, me.ownerId]))) throw new NotFound();
      if (!(await c.one(`SELECT 1 x FROM daytro WHERE id=$1 AND owner_id=$2`, [b.branch_id, me.ownerId]))) throw new NotFound();
      await c.query(`UPDATE banggia_dichvu SET effective_to=$4, version=version+1, updated_at=now() WHERE service_id=$1 AND branch_id=$2 AND owner_id=$3 AND effective_to IS NULL AND effective_from<$4`, [id, b.branch_id, me.ownerId, b.effective_from]);
      const r = await c.one(`INSERT INTO banggia_dichvu(owner_id,branch_id,service_id,unit_price,effective_from,note,created_by) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`, [me.ownerId, b.branch_id, id, b.unit_price, b.effective_from, b.note ?? null, me.accountId]);
      await this.audit.log(c, me, { action: 'service.price', entity: 'banggia_dichvu', entityId: r.id, after: r });
      return r;
    }), 'Khoảng hiệu lực giá bị trùng với khoảng đã có.');
  }
}
