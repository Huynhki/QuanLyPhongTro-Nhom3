import { Injectable } from '@nestjs/common';
import { Db } from './db';
import { Clock } from './clock';
import { Principal } from './auth';
import { NotFound } from './errors';
@Injectable()
export class ContractAccess {
  constructor(private db: Db, private clock: Clock) {}
  /** Điều kiện thành viên còn hiệu lực ($today) cho người thuê; active=true (ghi): thêm hợp đồng chưa hủy, chưa kết thúc. Chủ trọ: không giới hạn. */
  private tenantSql(active: boolean) {
    return `FROM thanhvien_hopdong m JOIN hopdong h ON h.id=m.contract_id AND h.owner_id=m.owner_id WHERE m.owner_id=$1 AND m.tenant_id=$2 AND (m.left_on IS NULL OR m.left_on>$3::date)${active ? ' AND h.cancelled_at IS NULL AND h.ended_at IS NULL' : ''}`;
  }
  /** Chủ: mọi hợp đồng của mình. Người thuê: đọc = hợp đồng (kể cả đã kết thúc) còn tư cách thành viên (left_on chưa tới); active = chỉ hợp đồng đang hiệu lực (dùng cho thao tác ghi). */
  async contractIds(me: Principal, active = false): Promise<number[]> {
    const rows = me.role === 'OWNER'
      ? await this.db.query(`SELECT id FROM hopdong WHERE owner_id=$1`, [me.ownerId])
      : me.tenantId == null ? [] : await this.db.query(`SELECT DISTINCT m.contract_id AS id ${this.tenantSql(active)}`, [me.ownerId, me.tenantId, this.clock.today()]);
    return rows.map(r => r.id);
  }
  async assert(me: Principal, contractId: number, active = false): Promise<void> {
    const ok = me.role === 'OWNER'
      ? await this.db.query(`SELECT 1 FROM hopdong WHERE id=$1 AND owner_id=$2`, [contractId, me.ownerId])
      : me.tenantId == null ? [] : await this.db.query(`SELECT 1 ${this.tenantSql(active)} AND m.contract_id=$4`, [me.ownerId, me.tenantId, this.clock.today(), contractId]);
    if (!ok.length) throw new NotFound();
  }
}
