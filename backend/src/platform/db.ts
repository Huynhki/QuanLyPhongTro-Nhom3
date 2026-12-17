import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, PoolClient, types } from 'pg';
types.setTypeParser(20, v => Number(v));   // int8 -> number
types.setTypeParser(1082, v => v);          // date -> 'yyyy-MM-dd'
export interface Tx { query<T = any>(sql: string, params?: any[]): Promise<T[]>; one<T = any>(sql: string, params?: any[]): Promise<T | undefined> }
/** Lấy trước id kế tiếp để dựng mã theo mẫu dữ liệu mẫu (HD-2026-007, PT-000007, YC-0007); duy nhất vì id duy nhất. */
export const nextId = async (c: Tx, table: string) => +(await c.one<any>(`SELECT nextval(pg_get_serial_sequence('${table}','id')) AS id`))!.id;
const wrap = (c: PoolClient): Tx => ({
  query: async (sql, params) => (await c.query(sql, params)).rows,
  one: async (sql, params) => (await c.query(sql, params)).rows[0],
});
@Injectable()
export class Db implements OnModuleDestroy {
  readonly pool = new Pool({
    connectionString: process.env.DATABASE_URL ?? 'postgres://postgres:<MAT_KHAU_DB>@localhost:5544/qlpt',
    max: Number(process.env.DB_POOL_MAX ?? 10), options: '-c search_path=public',
  });
  async query<T = any>(sql: string, params?: any[]): Promise<T[]> { return (await this.pool.query(sql, params)).rows; }
  async tx<T>(fn: (c: Tx) => Promise<T>, opt?: { lockTimeoutMs?: number }): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(`SET LOCAL lock_timeout = ${Math.floor(opt?.lockTimeoutMs ?? 2000)}`);
        const r = await fn(wrap(client));
        await client.query('COMMIT');
        return r;
      } catch (e: any) {
        await client.query('ROLLBACK').catch(() => undefined);
        if (e?.code === '40P01' && attempt < 2) continue; // deadlock: thử lại tối đa 2 lần
        throw e;
      } finally { client.release(); }
    }
  }
  onModuleDestroy() { return this.pool.end(); }
}
