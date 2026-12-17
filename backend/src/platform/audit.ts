import { Injectable } from '@nestjs/common';
import { Tx } from './db';
import { Principal } from './auth';
import { reqCtx } from './ctx';
@Injectable()
export class Audit {
  async log(c: Tx, me: Principal | null, e: { action: string; entity: string; entityId: number; before?: any; after?: any; reason?: string; ownerId?: number | null; actorAccountId?: number | null }) {
    const rid = reqCtx.getStore()?.requestId ?? null;
    await c.query(
      `INSERT INTO nhatky(owner_id,actor_account_id,actor_role,action,entity_type,entity_id,before_data,after_data,reason,request_id)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [me?.ownerId ?? e.ownerId ?? null, me?.accountId ?? e.actorAccountId ?? null, me ? (me.role === 'OWNER' ? 'chu_tro' : 'nguoi_thue') : 'he_thong',
        e.action.toLowerCase(), e.entity, e.entityId ?? null, e.before == null ? null : JSON.stringify(e.before), e.after == null ? null : JSON.stringify(e.after), e.reason ?? null, rid]);
  }
}
