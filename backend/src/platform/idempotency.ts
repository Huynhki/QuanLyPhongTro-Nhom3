import { createHash } from 'node:crypto';
import { BadRequestException, createParamDecorator, ExecutionContext, Injectable } from '@nestjs/common';
import { Db, Tx } from './db';
import { Principal } from './auth';
import { BadRequest, Conflict, Unprocessable } from './errors';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const IdemKey = createParamDecorator((_d, ctx: ExecutionContext) => {
  const k = ctx.switchToHttp().getRequest().headers['idempotency-key'];
  if (!k || Array.isArray(k)) throw new BadRequest('Thiếu header Idempotency-Key', [{ field: 'Idempotency-Key', message: 'bắt buộc' }]);
  return k;
});
const stable = (v: any): any => Array.isArray(v) ? v.map(stable) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, stable(v[k])])) : v;
@Injectable()
export class Idempotency {
  constructor(private db: Db) {}
  /** Bảng 18: khóa mới -> chạy + lưu cùng giao dịch; cùng nội dung -> trả phản hồi cũ; khác nội dung -> 422; song song -> chờ khóa dòng (lock_timeout) rồi 409. */
  async run<T>(me: Principal, key: string | undefined, operation: string, body: any, fn: (c: Tx) => Promise<T>): Promise<T> {
    if (!key) throw new BadRequest('Thiếu header Idempotency-Key');
    if (!UUID.test(key)) throw new BadRequest('Idempotency-Key phải là UUID');
    const hash = createHash('sha256').update(JSON.stringify(stable(body ?? null))).digest();
    try {
      return await this.db.tx(async c => {
        await c.query(`DELETE FROM khoa_chongtrung WHERE owner_id=$1 AND operation=$2 AND idem_key=$3 AND expires_at < now()`, [me.ownerId, operation, key]);
        const ins = await c.one(`INSERT INTO khoa_chongtrung(owner_id,operation,idem_key,request_hash) VALUES($1,$2,$3,$4)
          ON CONFLICT (owner_id,operation,idem_key) DO NOTHING RETURNING id`, [me.ownerId, operation, key, hash]);
        if (!ins) {
          const row = await c.one(`SELECT request_hash,status,response_body FROM khoa_chongtrung WHERE owner_id=$1 AND operation=$2 AND idem_key=$3`, [me.ownerId, operation, key]);
          if (!row || !hash.equals(row.request_hash)) throw new Unprocessable('IDEMPOTENCY_KEY_REUSED', 'Idempotency-Key đã được dùng cho nội dung khác');
          if (row.status === 'hoan_tat') return row.response_body as T;
          throw new Conflict('IDEMPOTENCY_IN_PROGRESS', 'Yêu cầu đang được xử lý');
        }
        const result = await fn(c);
        const json = JSON.stringify(result ?? null);
        await c.query(`UPDATE khoa_chongtrung SET status='hoan_tat', response_status=200, response_body=$1::jsonb WHERE id=$2`, [json, ins.id]);
        return JSON.parse(json) as T;
      });
    } catch (e: any) {
      if (e?.code === '55P03') throw new Conflict('IDEMPOTENCY_IN_PROGRESS', 'Yêu cầu đang được xử lý, thử lại sau');
      throw e;
    }
  }
}
