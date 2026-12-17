import { Injectable } from '@nestjs/common';
import { Db } from '../../platform/db';
import { Principal } from '../../platform/auth';
import { Audit } from '../../platform/audit';
import { NotFound, Unprocessable } from '../../platform/errors';
import { guard, patchRow } from '../_shared/sql';
import { CreateAssetDto, CreateHandoverDto, UpdateAssetDto } from './dto';

@Injectable()
export class RoomAssetsService {
  constructor(private db: Db, private audit: Audit) {}

  private async room(me: Principal, id: number) {
    const [r] = await this.db.query(`SELECT id FROM phong WHERE id=$1 AND owner_id=$2`, [id, me.ownerId]);
    if (!r) throw new NotFound();
  }

  async list(me: Principal, roomId: number, all: boolean) {
    await this.room(me, roomId);
    return this.db.query(`SELECT * FROM taisan_phong WHERE room_id=$1 AND owner_id=$2 ${all ? '' : 'AND discontinued_at IS NULL'} ORDER BY name`, [roomId, me.ownerId]);
  }

  async create(me: Principal, roomId: number, d: CreateAssetDto) {
    await this.room(me, roomId);
    return guard(() => this.db.tx(async (c) => {
      const [a] = await c.query(
        `INSERT INTO taisan_phong(owner_id,room_id,name,quantity,condition_note,condition_noted_at,condition_noted_by)
         VALUES($1,$2,$3,$4,$5,CASE WHEN $5::text IS NULL THEN NULL ELSE now() END,CASE WHEN $5::text IS NULL THEN NULL ELSE $6::bigint END) RETURNING *`,
        [me.ownerId, roomId, d.name, d.quantity, d.condition_note ?? null, me.accountId]);
      await this.audit.log(c, me, { action: 'taisan.tao', entity: 'taisan_phong', entityId: a.id, after: a });
      return a;
    }), 'Tên tài sản đã có trong danh mục đang dùng của phòng');
  }

  update(me: Principal, id: number, d: UpdateAssetDto) {
    return guard(() => this.db.tx(async (c) => {
      const [before] = await c.query(`SELECT * FROM taisan_phong WHERE id=$1 AND owner_id=$2`, [id, me.ownerId]);
      if (!before) throw new NotFound();
      const f: Record<string, any> = { name: d.name, quantity: d.quantity };
      if (d.condition_note !== undefined) Object.assign(f, { condition_note: d.condition_note, condition_noted_at: new Date(), condition_noted_by: me.accountId });
      if (d.discontinued !== undefined) f.discontinued_at = d.discontinued ? new Date() : null;
      const after = await patchRow(c, 'taisan_phong', id, me.ownerId, d.version, f);
      await this.audit.log(c, me, { action: d.discontinued ? 'taisan.ngung_dung' : 'taisan.sua', entity: 'taisan_phong', entityId: id, before, after });
      return after;
    }), 'Tên tài sản đã có trong danh mục đang dùng của phòng');
  }

  async handovers(me: Principal, roomId: number) {
    await this.room(me, roomId);
    const rows = await this.db.query(
      `SELECT b.*, h.code AS contract_code FROM bienban_bangiao b JOIN hopdong h ON h.id=b.contract_id AND h.owner_id=b.owner_id
       WHERE b.room_id=$1 AND b.owner_id=$2 ORDER BY b.handover_date DESC, b.id DESC`, [roomId, me.ownerId]);
    for (const r of rows) r.items = await this.db.query(`SELECT line_no,asset_id,asset_name,quantity,condition_text FROM chitiet_bangiao WHERE record_id=$1 AND owner_id=$2 ORDER BY line_no`, [r.id, me.ownerId]);
    return rows;
  }

  async createHandover(me: Principal, roomId: number, d: CreateHandoverDto) {
    await this.room(me, roomId);
    const [h] = await this.db.query(`SELECT id FROM hopdong WHERE id=$1 AND room_id=$2 AND owner_id=$3`, [d.contract_id, roomId, me.ownerId]);
    if (!h) throw new Unprocessable('CONTRACT_NOT_IN_ROOM', 'Hợp đồng không thuộc phòng này.', 'contract_id');
    const id = await guard(() => this.db.tx(async (c) => {
      const confirmed = d.status === 'da_xac_nhan';
      const [b] = await c.query(
        `INSERT INTO bienban_bangiao(owner_id,contract_id,room_id,kind,handover_date,general_note,status,confirmed_at,confirmed_by,recorded_by)
         VALUES($1,$2,$3,$4,$5,$6,'nhap',NULL,NULL,$7) RETURNING *`,
        [me.ownerId, d.contract_id, roomId, d.kind, d.handover_date, d.general_note ?? null, me.accountId]);
      const items = d.items ?? (await c.query(
        `SELECT id AS asset_id,name AS asset_name,quantity,coalesce(condition_note,'Bình thường') AS condition_text FROM taisan_phong WHERE room_id=$1 AND owner_id=$2 AND discontinued_at IS NULL ORDER BY name`, [roomId, me.ownerId]));
      let n = 0;
      for (const it of items) {
        await c.query(`INSERT INTO chitiet_bangiao(owner_id,record_id,line_no,asset_id,asset_name,quantity,condition_text) VALUES($1,$2,$3,$4,$5,$6,$7)`,
          [me.ownerId, b.id, ++n, it.asset_id ?? null, it.asset_name, it.quantity, it.condition_text]);
      }
      // xác nhận sau khi đủ dòng: biên bản đã xác nhận là bất biến
      if (confirmed) await c.query(`UPDATE bienban_bangiao SET status='da_xac_nhan',confirmed_at=now(),confirmed_by=$3,version=version+1,updated_at=now() WHERE id=$1 AND owner_id=$2`, [b.id, me.ownerId, me.accountId]);
      await this.audit.log(c, me, { action: 'bienban.tao', entity: 'bienban_bangiao', entityId: b.id, after: { ...b, status: confirmed ? 'da_xac_nhan' : 'nhap', items } });
      return b.id as number;
    }), 'Hợp đồng này đã có biên bản cùng loại');
    return (await this.handovers(me, roomId)).find((x: any) => x.id === id);
  }
}
