import { Tx } from '../../platform/db';
import { Conflict, NotFound } from '../../platform/errors';

/** UPDATE có khóa lạc quan; trả bản ghi mới. Ngoài phạm vi chủ → 404, lệch version → 409. */
export async function patchRow(c: Tx, table: string, id: number, ownerId: number, version: number, fields: Record<string, any>): Promise<any> {
  const keys = Object.keys(fields).filter((k) => fields[k] !== undefined);
  const sets = keys.map((k, i) => `${k}=$${i + 4}`).concat(['version=version+1', 'updated_at=now()']);
  const rows = await c.query(
    `UPDATE ${table} SET ${sets.join(',')} WHERE id=$1 AND owner_id=$2 AND version=$3 RETURNING *`,
    [id, ownerId, version, ...keys.map((k) => fields[k])],
  );
  if (rows[0]) return rows[0];
  const ex = await c.query(`SELECT 1 FROM ${table} WHERE id=$1 AND owner_id=$2`, [id, ownerId]);
  if (!ex[0]) throw new NotFound();
  throw new Conflict('VERSION_CONFLICT', 'Dữ liệu đã được người khác thay đổi, vui lòng tải lại rồi sửa lại.');
}

/** Dịch lỗi ràng buộc Postgres thành 409 tiếng Việt. */
export async function guard<T>(fn: () => Promise<T>, dupMsg: string): Promise<T> {
  try { return await fn(); } catch (e: any) {
    if (e?.code === '23505') throw new Conflict('DUPLICATE', dupMsg);
    if (e?.code === 'P0403' || e?.code === '23514' || e?.code === '23P01') throw new Conflict('RULE_VIOLATION', e.message);
    throw e;
  }
}

export const maskId = (s?: string | null) => (s ? '*'.repeat(Math.max(0, s.length - 3)) + s.slice(-3) : s ?? null);
