// Nạp schema.sql + seed.sql vào DATABASE_URL nếu CSDL còn trống (chưa có bảng taikhoan).
// Chạy trước API khi triển khai (Render + Neon). Không nạp roles.sql: app dùng user chính của CSDL.
// Dùng: node scripts/init-db.mjs [thư_mục_sql]   (mặc định ../database so với thư mục hiện tại)
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url) { console.error('[init-db] thiếu DATABASE_URL'); process.exit(1); }
const dir = path.resolve(process.argv[2] ?? '../database');
const c = new pg.Client({ connectionString: url });
await c.connect();
try {
  const has = (await c.query(`SELECT to_regclass('public.taikhoan') AS t`)).rows[0].t;
  if (has) { console.log('[init-db] CSDL đã có dữ liệu, bỏ qua'); }
  else {
    for (const f of ['schema.sql', 'seed.sql']) {
      process.stdout.write(`[init-db] nạp ${f} ... `);
      await c.query('BEGIN');
      await c.query(fs.readFileSync(path.join(dir, f), 'utf8'));
      await c.query('COMMIT');
      console.log('ok');
    }
  }
} catch (e) {
  await c.query('ROLLBACK').catch(() => {});
  console.error('[init-db] lỗi:', e.message);
  process.exitCode = 1;
} finally { await c.end(); }
